"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ClipboardEvent, type KeyboardEvent } from "react";
import {
  previewBulkEstimates,
  registerBulkMeals,
  type BulkRegisterLineInput,
  type MealFormState,
} from "@/app/days/[date]/actions";
import { KcalConfirmDialog, type ConfirmItem } from "@/components/kcal-confirm-dialog";
import { DailyCalorieBand } from "@/components/daily-calorie-band";
import { ExclusiveChecks } from "@/components/exclusive-checks";
import { FavoriteQuickPicks } from "@/components/favorite-quick-picks";
import { GuideLinks } from "@/components/guide-links";
import type { MealRecordItem } from "@/components/meal-record-list";
import { RecordedMealCard } from "@/components/recorded-meal-card";
import { RecordReaction } from "@/components/record-reaction";
import {
  appendDraftRow,
  applyMultilinePaste,
  blankMealRow,
  bulkLineProblem,
  draftKcalProblem,
  draftRowName,
  insertRowBelow,
  namedDraftCount,
  pastedMealNames,
  placeVoiceName,
  removeDraftRow,
  speechInputAvailable,
  type DraftMealRow,
} from "@/lib/bulk-meals";
import { formatKcal } from "@/lib/calendar";
import { findFavoriteByName, placeFavoriteInRows } from "@/lib/favorite-menu";
import type { GuideLink } from "@/lib/guide-links";
import type { FavoriteMenu, FavoriteUse, MenuCategory } from "@/lib/meals";
import {
  MEAL_PERIODS,
  MEAL_SOURCES,
  bulkEntryPeriods,
  tokyoDateKey,
  tokyoHour,
  type MealPeriod,
  type MealSource,
} from "@/lib/meal-slot";

const DAY_GUIDE_LABELS: Partial<Record<GuideLink["href"], string>> = {
  "/eating-out": "外食メニューのカロリー目安を見る",
  "/sweets": "お菓子・スイーツのカロリー目安を見る",
};

const nameClass =
  "h-12 min-w-0 flex-1 rounded-xl border border-[#E4D7C6] bg-[#FBF6EE] px-3 text-base outline-none focus:border-[#F27A1A]";
const kcalClass =
  "h-12 w-[5.5rem] shrink-0 rounded-xl border border-[#E4D7C6] bg-[#FBF6EE] px-2 text-base tabular-nums outline-none focus:border-[#F27A1A]";
const primaryButton =
  "inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#F27A1A] px-6 text-base font-medium text-white hover:bg-[#E06E0C] disabled:brightness-90";

const PERIOD_HEADER: Record<MealPeriod, string> = {
  朝食: "bg-[#F8D7B0]",
  昼食: "bg-[#F0B56A]",
  夕食: "bg-[#E09A4A]",
  間食: "bg-[#E0D0B4]",
};

type SpeechResult = { isFinal: boolean; 0: { transcript: string }; length: number };
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type Clock = { today: string; hour: number };
type Drafts = Record<MealPeriod, DraftMealRow[]>;

const serverClock: Clock | null = null;
let clientClock: Clock | null = null;

function readClock(): Clock {
  if (!clientClock) {
    clientClock = { today: tokyoDateKey(), hour: tokyoHour() };
  }
  return clientClock;
}

function subscribeClock() {
  return () => undefined;
}

function speechConstructor() {
  if (typeof window === "undefined") {
    return null;
  }
  const host = window as Window & {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

function browserSpeechAvailable() {
  if (typeof window === "undefined") {
    return false;
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const ios =
    /iPad|iPhone|iPod/.test(window.navigator.userAgent) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
  return speechInputAvailable({
    hasApi: speechConstructor() !== null,
    ios,
    standalone,
  });
}

function emptyDrafts(): Drafts {
  return {
    朝食: [blankMealRow("init-breakfast")],
    昼食: [blankMealRow("init-lunch")],
    夕食: [blankMealRow("init-dinner")],
    間食: [blankMealRow("init-snack")],
  };
}

function focusName(key: string) {
  requestAnimationFrame(() => {
    document.getElementById(`bulk-name-${key}`)?.focus();
  });
}

export function MealEntryForm({
  date,
  meals,
  dailyLimit,
  categories,
  favorites,
  usage,
}: {
  date: string;
  meals: MealRecordItem[];
  dailyLimit: number | null;
  categories: MenuCategory[];
  favorites: FavoriteMenu[];
  usage: Record<string, FavoriteUse>;
}) {
  const clock = useSyncExternalStore(subscribeClock, readClock, () => serverClock);
  const speechOk = useSyncExternalStore(subscribeClock, browserSpeechAvailable, () => null as boolean | null);
  const [recorded, setRecorded] = useState(meals);
  const [savedFavorites, setSavedFavorites] = useState(favorites);
  const [favoriteUsage, setFavoriteUsage] = useState(usage);
  const [drafts, setDrafts] = useState<Drafts>(emptyDrafts);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<Exclude<MealPeriod, "間食">, MealSource>>({
    朝食: "内食",
    昼食: "内食",
    夕食: "内食",
  });
  const [revealed, setRevealed] = useState<MealPeriod[]>([]);
  const [phase, setPhase] = useState<"edit" | "estimating" | "saving">("edit");
  const [confirm, setConfirm] = useState<{ items: ConfirmItem[]; otherCount: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [listening, setListening] = useState<MealPeriod | null>(null);
  const [reaction, setReaction] = useState<MealFormState["reaction"]>(null);
  const [notice, setNotice] = useState(false);
  const busy = useRef(false);
  const chartRef = useRef<HTMLDivElement | null>(null);
  const pendingLines = useRef<BulkRegisterLineInput[]>([]);
  const pendingErrors = useRef<Record<string, string>>({});
  const [scrollRequest, setScrollRequest] = useState(0);
  const recognition = useRef<SpeechRec | null>(null);
  const lineKey = useRef(0);

  useEffect(() => {
    return () => {
      const active = recognition.current;
      recognition.current = null;
      try {
        active?.abort();
      } catch {
        // すでに止まっている。
      }
    };
  }, []);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(false), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    setRecorded(meals);
  }, [meals]);

  useEffect(() => {
    setSavedFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    setFavoriteUsage(usage);
  }, [usage]);

  // 登録できたら、棒グラフの位置へ移動する。
  useEffect(() => {
    if (scrollRequest === 0) {
      return;
    }
    chartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [scrollRequest]);

  function nextRowKey() {
    lineKey.current += 1;
    return `row-${lineKey.current}`;
  }

  const basePeriods = clock ? bulkEntryPeriods(date, clock.today, clock.hour) : [...MEAL_PERIODS];
  const shown = MEAL_PERIODS.filter(
    (period) =>
      basePeriods.includes(period) ||
      revealed.includes(period) ||
      recorded.some((meal) => meal.mealPeriod === period),
  );
  const hiddenLinks = (["昼食", "夕食"] as const).filter((period) => !shown.includes(period));

  function clearRowError(key: string) {
    setRowErrors((current) => {
      if (!current[key]) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updateRow(
    period: MealPeriod,
    key: string,
    patch: Partial<Pick<DraftMealRow, "name" | "kcal" | "saveUsual">>,
  ) {
    setDrafts((current) => ({
      ...current,
      [period]: current[period].map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }));
    clearRowError(key);
  }

  function stopListening() {
    const active = recognition.current;
    recognition.current = null;
    setListening(null);
    if (!active) {
      return;
    }
    active.onresult = null;
    active.onerror = null;
    active.onend = null;
    try {
      active.abort();
    } catch {
      try {
        active.stop();
      } catch {
        // すでに止まっている。
      }
    }
  }

  function toggleListening(period: MealPeriod) {
    if (listening === period) {
      const active = recognition.current;
      if (active) {
        try {
          active.stop();
        } catch {
          stopListening();
        }
      }
      return;
    }
    const Ctor = speechConstructor();
    if (!Ctor) {
      return;
    }
    stopListening();
    const next = new Ctor();
    next.lang = "ja-JP";
    next.continuous = true;
    next.interimResults = false;
    next.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (!result?.isFinal) {
          continue;
        }
        const transcript = result[0]?.transcript ?? "";
        const key = nextRowKey();
        setDrafts((current) => ({
          ...current,
          [period]: placeVoiceName(current[period], transcript, key),
        }));
      }
    };
    next.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setMicError("マイクの使用が許可されていません。キーボードのマイクボタンをお使いください");
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        setMicError("音声を認識できませんでした。キーボードから入力してください。");
      }
      setListening(null);
    };
    next.onend = () => {
      if (recognition.current === next) {
        recognition.current = null;
        setListening(null);
      }
    };
    recognition.current = next;
    try {
      next.start();
      setListening(period);
      setMicError(null);
    } catch {
      stopListening();
      setMicError("音声を認識できませんでした。キーボードから入力してください。");
    }
  }

  function onNameKeyDown(period: MealPeriod, index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    event.preventDefault();
    const rows = drafts[period];
    const last = rows[rows.length - 1];
    if (!last || draftRowName(last).length === 0) {
      if (last && rows[index]?.key !== last.key) {
        focusName(last.key);
      }
      return;
    }
    const key = nextRowKey();
    const next = insertRowBelow(rows, index, key);
    if (!next) {
      return;
    }
    setDrafts((current) => ({ ...current, [period]: next }));
    focusName(key);
  }

  function onNamePaste(period: MealPeriod, index: number, event: ClipboardEvent<HTMLInputElement>) {
    const lines = pastedMealNames(event.clipboardData.getData("text"));
    if (!lines) {
      return;
    }
    event.preventDefault();
    const keys = lines.slice(1).map(() => nextRowKey());
    let focusKey = "";
    setDrafts((current) => {
      const namedElsewhere = MEAL_PERIODS.filter((item) => item !== period).reduce(
        (sum, item) => sum + namedDraftCount(current[item]),
        0,
      );
      const applied = applyMultilinePaste({
        rows: current[period],
        index,
        lines,
        namedElsewhere,
        keys,
      });
      focusKey = applied.focusKey;
      return { ...current, [period]: applied.rows };
    });
    if (focusKey) {
      focusName(focusKey);
    }
  }

  function applyFavorite(period: MealPeriod, favorite: FavoriteMenu) {
    const key = nextRowKey();
    setDrafts((current) => ({
      ...current,
      [period]: placeFavoriteInRows(current[period], favorite, key),
    }));
  }

  function addRow(period: MealPeriod) {
    const key = nextRowKey();
    let focusKey = key;
    setDrafts((current) => {
      const appended = appendDraftRow(current[period], key);
      focusKey = appended[appended.length - 1]?.key ?? key;
      return { ...current, [period]: appended };
    });
    focusName(focusKey);
  }

  function deleteRow(period: MealPeriod, key: string) {
    const blankKey = nextRowKey();
    setDrafts((current) => ({
      ...current,
      [period]: removeDraftRow(current[period], key, blankKey),
    }));
    clearRowError(key);
  }

  function collectLines() {
    const errors: Record<string, string> = {};
    const lines: Array<{
      key: string;
      name: string;
      mealPeriod: MealPeriod;
      mealSource: MealSource | null;
      kcal: string;
      saveUsual: boolean;
    }> = [];
    for (const period of shown) {
      for (const row of drafts[period]) {
        const name = draftRowName(row);
        const kcal = row.kcal.trim();
        if (!name && !kcal) {
          continue;
        }
        if (!name) {
          errors[row.key] = "品名を入力してください。";
          continue;
        }
        const kcalProblem = draftKcalProblem(row.kcal);
        if (kcalProblem) {
          errors[row.key] = kcalProblem;
          continue;
        }
        lines.push({
          key: row.key,
          name,
          mealPeriod: period,
          mealSource: period === "間食" ? null : sources[period],
          kcal,
          saveUsual: row.saveUsual === true,
        });
      }
    }
    return { errors, lines };
  }

  async function register() {
    if (busy.current) {
      return;
    }
    const { errors, lines } = collectLines();
    setRowErrors(errors);
    if (lines.length === 0) {
      setError(Object.keys(errors).length > 0 ? null : "料理名を入力してください。");
      return;
    }
    const problem = bulkLineProblem(lines.map((line) => line.name));
    if (problem) {
      setError(problem);
      return;
    }
    stopListening();
    setError(null);
    setReaction(null);
    setNotice(false);
    const unknown = lines.filter((line) => line.kcal === "");
    if (unknown.length === 0) {
      await save(lines, errors);
      return;
    }

    // kcal が空の品があるときだけ、推定して確認画面を出す。
    busy.current = true;
    setPhase("estimating");
    try {
      const result = await previewBulkEstimates({
        lines: unknown.map((line) => ({ key: line.key, name: line.name })),
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      pendingLines.current = lines;
      pendingErrors.current = errors;
      setConfirm({
        otherCount: lines.length - unknown.length,
        items: unknown.map((line) => {
          const estimate = result.estimates.find((item) => item.key === line.key);
          return {
            key: line.key,
            name: line.name,
            mealPeriod: line.mealPeriod,
            estimate: estimate?.kcal ?? null,
            rice: estimate?.rice ?? null,
          };
        }),
      });
    } catch {
      setError("通信に失敗しました。入力内容はそのままです。もう一度お試しください。");
    } finally {
      setPhase("edit");
      busy.current = false;
    }
  }

  async function confirmSave(values: Record<string, { kcal: string; fromEstimate: boolean }>) {
    const lines = pendingLines.current.map((line) => {
      const value = values[line.key];
      return value ? { ...line, kcal: value.kcal, fromEstimate: value.fromEstimate } : line;
    });
    setConfirm(null);
    await save(lines, pendingErrors.current);
  }

  async function save(lines: BulkRegisterLineInput[], errors: Record<string, string>) {
    if (busy.current) {
      return;
    }
    busy.current = true;
    setError(null);
    setPhase("saving");
    try {
      const result = await registerBulkMeals({ date, lines });
      if (result.error) {
        setError(result.error);
        setRowErrors((current) => ({ ...current, ...result.lineErrors }));
        setPhase("edit");
        return;
      }
      const saved = new Set(result.savedKeys);
      setDrafts((current) => {
        const next = { ...current };
        for (const period of MEAL_PERIODS) {
          const remaining = current[period].filter((row) => !saved.has(row.key));
          next[period] = remaining.length > 0 ? remaining : [blankMealRow(`reset-${period}-${Date.now()}`)];
        }
        return next;
      });
      const remainingErrors = { ...errors, ...result.lineErrors };
      setRowErrors(remainingErrors);
      if (result.savedKeys.length > 0) {
        if (result.meals) {
          setRecorded(result.meals);
        }
        if (result.favorites) {
          setSavedFavorites(result.favorites);
        }
        const savedAt = new Date().toISOString();
        setFavoriteUsage((current) => {
          const next = { ...current };
          for (const line of lines) {
            if (!saved.has(line.key)) {
              continue;
            }
            const favorite = findFavoriteByName(savedFavorites, line.name);
            if (!favorite) {
              continue;
            }
            const previous = next[favorite.id] ?? { count: 0, lastUsedAt: null };
            next[favorite.id] = {
              count: previous.count + 1,
              lastUsedAt: savedAt,
            };
          }
          return next;
        });
        setReaction(result.reaction ?? null);
        setNotice(true);
        // 登録できなかった品があるときは、その場にとどまってエラーを見せる。
        if (Object.keys(remainingErrors).length === 0) {
          setScrollRequest((current) => current + 1);
        }
      }
      setPhase("edit");
    } catch {
      setError("通信に失敗しました。入力内容はそのままです。もう一度お試しください。");
      setPhase("edit");
    } finally {
      busy.current = false;
    }
  }

  return (
    <div className="mt-6 min-w-0">
      <div ref={chartRef} className="scroll-mt-4">
        <DailyCalorieBand meals={recorded} dailyLimit={dailyLimit} />
        {notice ? (
          <p className="mt-3 text-sm font-medium text-[#F27A1A]" role="status">
            登録しました
          </p>
        ) : null}
      </div>
      <p className="mt-3 text-xs leading-5 text-zinc-500">
        カロリーが分かるときは、kcalの欄に入れると、AIの推定を使わずにその数字を登録します
      </p>
      {speechOk === false ? (
        <p className="mt-2 text-xs leading-5 text-zinc-500">キーボードのマイクボタンでも音声入力できます</p>
      ) : null}
      {micError ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {micError}
        </p>
      ) : null}
      <div className="mt-4 flex flex-col gap-8">
        {shown.map((period) => (
          <PeriodField
            key={period}
            period={period}
            rows={drafts[period]}
            rowErrors={rowErrors}
            date={date}
            recordedMeals={recorded.filter((meal) => meal.mealPeriod === period)}
            categories={categories}
            favorites={savedFavorites}
            usage={favoriteUsage}
            onFavorite={(favorite) => applyFavorite(period, favorite)}
            onFavoriteSaved={(favorite) => {
              setSavedFavorites((current) =>
                current.some((item) => item.id === favorite.id || item.name === favorite.name)
                  ? current
                  : [...current, favorite],
              );
            }}
            onFavoriteRemoved={(favoriteId) => {
              setSavedFavorites((current) => current.filter((item) => item.id !== favoriteId));
            }}
            onMealChanged={(meal) => {
              setRecorded((current) => current.map((item) => (item.id === meal.id ? meal : item)));
            }}
            onMealDeleted={(id) => {
              setRecorded((current) => current.filter((item) => item.id !== id));
            }}
            source={period === "間食" ? null : sources[period]}
            onSource={(source) => {
              if (period === "間食") {
                return;
              }
              setSources((current) => ({ ...current, [period]: source }));
            }}
            onName={(key, name) => updateRow(period, key, { name })}
            onKcal={(key, kcal) => updateRow(period, key, { kcal })}
            onSaveUsual={(key, saveUsual) => updateRow(period, key, { saveUsual })}
            onNameKeyDown={(index, event) => onNameKeyDown(period, index, event)}
            onNamePaste={(index, event) => onNamePaste(period, index, event)}
            onAdd={() => addRow(period)}
            onDelete={(key) => deleteRow(period, key)}
            speechOk={speechOk === true}
            listening={listening === period}
            onMic={() => toggleListening(period)}
            disabled={phase !== "edit"}
          />
        ))}
      </div>
      {hiddenLinks.length > 0 ? (
        <div className="mt-3 flex flex-col">
          {hiddenLinks.map((period) => (
            <button
              key={period}
              type="button"
              className="inline-flex min-h-11 items-center self-start text-sm text-[#F27A1A] underline decoration-[#F27A1A]/40 underline-offset-4"
              disabled={phase !== "edit"}
              onClick={() => setRevealed((current) => (current.includes(period) ? current : [...current, period]))}
            >
              {period}も入力する
            </button>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        className={`${primaryButton} mt-6`}
        disabled={phase !== "edit"}
        onClick={register}
      >
        {phase === "estimating" ? "カロリーを計算しています…" : phase === "saving" ? "登録しています…" : "登録"}
      </button>
      {confirm ? (
        <KcalConfirmDialog
          items={confirm.items}
          otherCount={confirm.otherCount}
          onCancel={() => setConfirm(null)}
          onConfirm={confirmSave}
        />
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : (
        <RecordReaction reaction={reaction} />
      )}
      <GuideLinks className="mt-3" newTab labelFor={(link) => DAY_GUIDE_LABELS[link.href] ?? link.label} />
    </div>
  );
}

function MicIcon({ listening }: { listening: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`size-5 ${listening ? "animate-pulse text-red-600" : "text-[#F27A1A]"}`}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"
      />
    </svg>
  );
}

function PeriodField({
  period,
  rows,
  rowErrors,
  date,
  recordedMeals,
  categories,
  favorites,
  usage,
  onFavorite,
  onFavoriteSaved,
  onFavoriteRemoved,
  onMealChanged,
  onMealDeleted,
  source,
  onSource,
  onName,
  onKcal,
  onSaveUsual,
  onNameKeyDown,
  onNamePaste,
  onAdd,
  onDelete,
  speechOk,
  listening,
  onMic,
  disabled,
}: {
  period: MealPeriod;
  rows: DraftMealRow[];
  rowErrors: Record<string, string>;
  date: string;
  recordedMeals: MealRecordItem[];
  categories: MenuCategory[];
  favorites: FavoriteMenu[];
  usage: Record<string, FavoriteUse>;
  onFavorite: (favorite: FavoriteMenu) => void;
  onFavoriteSaved: (favorite: FavoriteMenu) => void;
  onFavoriteRemoved: (favoriteId: string) => void;
  onMealChanged: (meal: MealRecordItem) => void;
  onMealDeleted: (id: string) => void;
  source: MealSource | null;
  onSource: (source: MealSource) => void;
  onName: (key: string, name: string) => void;
  onKcal: (key: string, kcal: string) => void;
  onSaveUsual: (key: string, saveUsual: boolean) => void;
  onNameKeyDown: (index: number, event: KeyboardEvent<HTMLInputElement>) => void;
  onNamePaste: (index: number, event: ClipboardEvent<HTMLInputElement>) => void;
  onAdd: () => void;
  onDelete: (key: string) => void;
  speechOk: boolean;
  listening: boolean;
  onMic: () => void;
  disabled: boolean;
}) {
  const first = rows[0];
  const recordedKcal = recordedMeals.reduce((sum, meal) => sum + meal.kcal, 0);
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E0D2C0] bg-[#FFFCF7] shadow-[0_1px_3px_rgba(92,64,51,0.08)]">
      <div className={`flex min-w-0 flex-nowrap items-center gap-1.5 px-3 py-2.5 ${PERIOD_HEADER[period]}`}>
        <h2 className="shrink-0 text-base font-bold text-zinc-950">
          {first ? <label htmlFor={`bulk-name-${first.key}`}>{period}</label> : period}
        </h2>
        {recordedMeals.length > 0 ? (
          <span className="inline-flex min-w-0 flex-col items-start rounded-full bg-[#F27A1A] px-2.5 py-1 text-[15px] leading-tight font-bold text-white min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-1">
            <span className="whitespace-nowrap">✓ 登録済み</span>
            <span className="whitespace-nowrap tabular-nums">{formatKcal(recordedKcal)}</span>
          </span>
        ) : null}
        {speechOk ? (
          <button
            type="button"
            className={`ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-full border ${
              listening ? "border-red-500 bg-red-50" : "border-[#E4D7C6] bg-[#FBF6EE]"
            }`}
            aria-pressed={listening}
            aria-label={listening ? `${period}の音声入力を止める` : `${period}の音声入力を始める`}
            disabled={disabled}
            onClick={onMic}
          >
            <MicIcon listening={listening} />
          </button>
        ) : null}
      </div>
      <div className="px-3 py-3">
        {recordedMeals.length > 0 ? (
          <>
            <RecordedMealCard
              date={date}
              period={period}
              meals={recordedMeals}
              favorites={favorites}
              onChanged={onMealChanged}
              onDeleted={onMealDeleted}
              onFavoriteSaved={onFavoriteSaved}
              onFavoriteRemoved={onFavoriteRemoved}
            />
            <div className="my-3 border-t border-[#E8DCCB]" />
          </>
        ) : null}
        {recordedMeals.length > 0 ? (
          <p className="text-xs text-zinc-500">追加で登録する</p>
        ) : null}
        <div className={recordedMeals.length > 0 ? "mt-2" : ""}>
          <FavoriteQuickPicks
            date={date}
            period={period}
            favorites={favorites}
            usage={usage}
            categories={categories}
            disabled={disabled}
            onPick={onFavorite}
            onRemoved={onFavoriteRemoved}
          />
        </div>
        <div className="mt-2 flex flex-col gap-2">
          {rows.map((row, index) => {
            const problem = rowErrors[row.key];
            return (
              <div key={row.key} className="min-w-0">
                <div className="flex min-w-0 flex-nowrap items-center gap-1">
                  <input
                    id={`bulk-name-${row.key}`}
                    value={row.name}
                    onChange={(event) => onName(row.key, event.target.value)}
                    onKeyDown={(event) => onNameKeyDown(index, event)}
                    onPaste={(event) => onNamePaste(index, event)}
                    disabled={disabled}
                    placeholder="品名"
                    aria-label={`${period}の品名`}
                    enterKeyHint="next"
                    className={nameClass}
                  />
                  <input
                    value={row.kcal}
                    onChange={(event) => onKcal(row.key, event.target.value)}
                    disabled={disabled}
                    inputMode="numeric"
                    maxLength={5}
                    placeholder="kcal"
                    aria-label={`${period}のカロリー`}
                    aria-invalid={problem ? true : undefined}
                    className={kcalClass}
                  />
                  <button
                    type="button"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl leading-none text-zinc-500 hover:bg-[#E7DCC8] hover:text-zinc-800"
                    aria-label={`${period}の${index + 1}行目を削除`}
                    disabled={disabled}
                    onClick={() => onDelete(row.key)}
                  >
                    ×
                  </button>
                </div>
                <label className="mt-1 flex min-h-11 min-w-0 items-center gap-2 text-xs text-[#6B4A32]">
                  <input
                    type="checkbox"
                    checked={row.saveUsual === true}
                    disabled={disabled}
                    onChange={(event) => onSaveUsual(row.key, event.target.checked)}
                    className="size-4 shrink-0 accent-[#F27A1A]"
                  />
                  <span className="min-w-0 break-words">いつものメニューに追加</span>
                </label>
                {problem ? (
                  <p className="mt-1 text-xs text-red-700" role="alert">
                    {problem}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="mt-1 inline-flex min-h-11 items-center text-sm text-[#F27A1A]"
          disabled={disabled}
          onClick={onAdd}
        >
          ＋ 1品追加
        </button>
        {period === "間食" ? null : (
          <>
            <div className="my-3 border-t border-[#E8DCCB]" />
            <ExclusiveChecks
              name={`mealSource-${period}`}
              legend={`${period}の種類`}
              options={MEAL_SOURCES}
              value={source}
              onChange={onSource}
              disabled={disabled}
              idPrefix={`${period}-`}
            />
          </>
        )}
      </div>
    </section>
  );
}
