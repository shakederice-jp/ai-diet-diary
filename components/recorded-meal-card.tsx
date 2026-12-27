"use client";

import { useState } from "react";
import {
  deleteMealRecord,
  forgetFavoriteMenu,
  rememberFavoriteFromMeal,
  updateMealRecord,
  type MealFormState,
} from "@/app/days/[date]/actions";
import { ExclusiveChecks } from "@/components/exclusive-checks";
import type { MealRecordItem } from "@/components/meal-record-list";
import { formatKcal } from "@/lib/calendar";
import { MANUAL_KCAL_ERROR } from "@/lib/bulk-meals";
import { findFavoriteByName } from "@/lib/favorite-menu";
import { parseManualKcal } from "@/lib/manual-kcal";
import type { FavoriteMenu } from "@/lib/meals";
import {
  MEAL_SOURCES,
  kcalSourceLabel,
  type MealPeriod,
  type MealSource,
} from "@/lib/meal-slot";

const kcalFigure = "font-mono tabular-nums slashed-zero";
const idleState: MealFormState = { error: null, savedAt: null };
const nameClass =
  "h-11 min-w-0 flex-1 rounded-xl border border-[#E4D7C6] bg-white px-3 text-base outline-none focus:border-[#F27A1A]";
const kcalClass =
  "h-11 w-[5.5rem] shrink-0 rounded-xl border border-[#E4D7C6] bg-white px-2 text-base tabular-nums outline-none focus:border-[#F27A1A]";
const itemBox = "rounded-xl border border-[#E4D7C6] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(92,64,51,0.06)]";

export function RecordedMealCard({
  date,
  period,
  meals,
  favorites,
  onChanged,
  onDeleted,
  onFavoriteSaved,
  onFavoriteRemoved,
}: {
  date: string;
  period: MealPeriod;
  meals: MealRecordItem[];
  favorites: FavoriteMenu[];
  onChanged?: (meal: MealRecordItem) => void;
  onDeleted?: (id: string) => void;
  onFavoriteSaved?: (favorite: FavoriteMenu) => void;
  onFavoriteRemoved?: (favoriteId: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {meals.map((meal) => (
        <RecordedMealItem
          key={meal.id}
          date={date}
          period={period}
          meal={meal}
          favorites={favorites}
          onChanged={onChanged}
          onDeleted={onDeleted}
          onFavoriteSaved={onFavoriteSaved}
          onFavoriteRemoved={onFavoriteRemoved}
        />
      ))}
    </ul>
  );
}

function RecordedMealItem({
  date,
  period,
  meal,
  favorites,
  onChanged,
  onDeleted,
  onFavoriteSaved,
  onFavoriteRemoved,
}: {
  date: string;
  period: MealPeriod;
  meal: MealRecordItem;
  favorites: FavoriteMenu[];
  onChanged?: (meal: MealRecordItem) => void;
  onDeleted?: (id: string) => void;
  onFavoriteSaved?: (favorite: FavoriteMenu) => void;
  onFavoriteRemoved?: (favoriteId: string) => void;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [name, setName] = useState(meal.name);
  const [kcalText, setKcalText] = useState(String(meal.kcal));
  const [source, setSource] = useState<MealSource>(meal.mealSource ?? "内食");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [removingFavorite, setRemovingFavorite] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const registeredFavorite = findFavoriteByName(favorites, meal.name);
  const registered = registeredFavorite !== null;

  async function saveFavorite() {
    if (savingFavorite || registered) {
      return;
    }
    setSavingFavorite(true);
    setFavoriteError(null);
    const result = await rememberFavoriteFromMeal({
      date,
      name: meal.name,
      kcal: meal.kcal,
      mealPeriod: period,
    });
    setSavingFavorite(false);
    if (result.error || !result.favorite) {
      setFavoriteError(result.error ?? "メニューを保存できませんでした。");
      return;
    }
    onFavoriteSaved?.(result.favorite);
  }

  async function removeFavorite() {
    if (!registeredFavorite || removingFavorite) {
      return;
    }
    setRemovingFavorite(true);
    setFavoriteError(null);
    const result = await forgetFavoriteMenu(date, registeredFavorite.id);
    setRemovingFavorite(false);
    if (result.error) {
      setFavoriteError(result.error);
      return;
    }
    setConfirmRemove(false);
    onFavoriteRemoved?.(registeredFavorite.id);
  }

  function beginEdit() {
    setName(meal.name);
    setKcalText(String(meal.kcal));
    setSource(meal.mealSource ?? "内食");
    setError(null);
    setRowError(null);
    setMode("edit");
  }

  function cancel() {
    if (pending) {
      return;
    }
    setError(null);
    setRowError(null);
    setMode("view");
  }

  async function save() {
    if (pending) {
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      setRowError("料理名を入力してください。");
      return;
    }
    const kcal = parseManualKcal(kcalText);
    if (kcal === null) {
      setRowError(MANUAL_KCAL_ERROR);
      return;
    }
    setRowError(null);
    setPending(true);
    setError(null);
    const nextSource = period === "間食" ? null : source;
    const body = new FormData();
    body.set("date", date);
    body.set("id", meal.id);
    body.set("name", trimmed);
    body.set("kcal", String(kcal));
    body.set("mealPeriod", period);
    if (nextSource) {
      body.set("mealSource", nextSource);
    }
    const result = await updateMealRecord(idleState, body);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onChanged?.({
      ...meal,
      name: trimmed,
      kcal,
      mealSource: nextSource,
      kcalSource: kcal === meal.kcal ? meal.kcalSource : "manual",
    });
    setMode("view");
  }

  async function remove() {
    if (pending) {
      return;
    }
    setPending(true);
    setError(null);
    const body = new FormData();
    body.set("date", date);
    body.set("id", meal.id);
    const result = await deleteMealRecord(idleState, body);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onDeleted?.(meal.id);
    setMode("view");
  }

  if (mode === "delete") {
    return (
      <li className={itemBox}>
        <p className="text-sm text-zinc-800">「{meal.name}」を削除しますか？</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => remove()}
            className="inline-flex h-11 items-center justify-center rounded-full bg-red-700 px-5 text-sm font-medium text-white disabled:brightness-90"
          >
            {pending ? "削除しています…" : "削除する"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={cancel}
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#F27A1A] px-4 text-sm font-medium text-[#F27A1A]"
          >
            キャンセル
          </button>
        </div>
        {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      </li>
    );
  }

  if (mode === "edit") {
    return (
      <li className={itemBox}>
        {period === "間食" ? null : (
          <ExclusiveChecks
            name={`recorded-source-${meal.id}`}
            legend="食事の種類"
            options={MEAL_SOURCES}
            value={source}
            onChange={setSource}
            disabled={pending}
            idPrefix={`recorded-${meal.id}-`}
          />
        )}
        <div className={`flex min-w-0 items-center gap-1 ${period === "間食" ? "" : "mt-3"}`}>
          <input
            value={name}
            maxLength={80}
            disabled={pending}
            aria-label={`${period}の${meal.name}の品名`}
            onChange={(event) => setName(event.target.value)}
            className={nameClass}
          />
          <input
            value={kcalText}
            inputMode="numeric"
            maxLength={5}
            disabled={pending}
            aria-label={`${period}の${meal.name}のカロリー`}
            onChange={(event) => setKcalText(event.target.value)}
            className={kcalClass}
          />
        </div>
        {rowError ? <p className="mt-1 text-xs text-red-700">{rowError}</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => save()}
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#F27A1A] px-5 text-sm font-medium text-white disabled:brightness-90"
          >
            {pending ? "保存しています…" : "保存する"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setMode("delete")}
            className="inline-flex h-11 items-center justify-center rounded-full border border-red-300 px-4 text-sm font-medium text-red-800"
          >
            削除
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={cancel}
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#F27A1A] bg-transparent px-4 text-sm font-medium text-[#F27A1A]"
          >
            キャンセル
          </button>
        </div>
        {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      </li>
    );
  }

  return (
    <li className={itemBox}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words text-sm font-medium text-zinc-950">{meal.name}</p>
        <button
          type="button"
          onClick={beginEdit}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-[#F27A1A] px-3 text-sm font-medium whitespace-nowrap text-[#F27A1A]"
        >
          修正する
        </button>
      </div>
      <p className="mt-1 flex flex-wrap items-baseline gap-2">
        <span className={`text-sm font-medium text-zinc-800 ${kcalFigure}`}>{formatKcal(meal.kcal)}</span>
        <span className="text-[11px] text-zinc-500">{kcalSourceLabel(meal.kcalSource)}</span>
        {period === "間食" || !meal.mealSource ? null : (
          <span className="text-[11px] text-zinc-500">{meal.mealSource}</span>
        )}
      </p>
      <div className="mt-2">
        {registered ? (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="text-xs font-medium text-[#8A7360]">✓ いつものメニュー</p>
            {confirmRemove ? (
              <div className="w-full rounded-xl border border-[#E4D7C6] bg-[#FBF6EE] px-3 py-2">
                <p className="text-xs leading-5 text-zinc-800">
                  いつものメニューからはずしますか？（食事の記録は残ります）
                </p>
                <div className="mt-2 flex min-w-0 flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={removingFavorite}
                    onClick={() => removeFavorite()}
                    className="inline-flex min-h-9 items-center rounded-full bg-[#F27A1A] px-3 text-xs font-medium text-white disabled:brightness-90"
                  >
                    {removingFavorite ? "はずしています…" : "はずす"}
                  </button>
                  <button
                    type="button"
                    disabled={removingFavorite}
                    onClick={() => setConfirmRemove(false)}
                    className="inline-flex min-h-9 items-center rounded-full border border-[#F27A1A] px-3 text-xs font-medium text-[#F27A1A]"
                  >
                    キャンセル
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFavoriteError(null);
                  setConfirmRemove(true);
                }}
                className="inline-flex min-h-9 items-center text-xs font-medium text-[#F27A1A]"
              >
                はずす
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={savingFavorite}
            onClick={() => saveFavorite()}
            className="inline-flex min-h-11 max-w-full items-center justify-center rounded-full border border-[#F27A1A] px-3 text-sm font-medium text-[#F27A1A] disabled:opacity-60"
          >
            {savingFavorite ? "追加しています…" : "＋ いつものメニューに追加"}
          </button>
        )}
        {favoriteError ? <p className="mt-1 text-xs text-red-700">{favoriteError}</p> : null}
      </div>
    </li>
  );
}
