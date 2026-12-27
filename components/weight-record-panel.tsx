"use client";

import { useActionState, useEffect, useState } from "react";
import {
  addWeight,
  deleteWeightRecord,
  updateWeightRecord,
  type MealFormState,
} from "@/app/days/[date]/actions";
import { RecordReaction } from "@/components/record-reaction";
import {
  formatTokyoDateTime,
  formatWeightKg,
  tokyoDateTimeLocal,
  weightSourceLabel,
  type WeightDayRecord,
} from "@/lib/weight-format";

const initialState: MealFormState = { error: null, savedAt: null };
const fieldClass =
  "h-12 w-full rounded-xl border border-[#E4D7C6] bg-[#FBF6EE] px-3 text-sm outline-none focus:border-[#F27A1A]";
const compactFieldClass =
  "h-11 w-full rounded-xl border border-[#E4D7C6] bg-[#FBF6EE] px-3 text-sm outline-none focus:border-[#F27A1A]";
const outlineButton =
  "inline-flex h-11 min-w-16 items-center justify-center rounded-full border px-4 text-sm font-medium disabled:brightness-90";
const itemBox = "rounded-xl border border-[#E4D7C6] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(92,64,51,0.06)]";

export function WeightRecordPanel({
  date,
  initialMeasuredAt,
  records,
  loadError,
}: {
  date: string;
  initialMeasuredAt: string;
  records: WeightDayRecord[];
  loadError: string | null;
}) {
  const hasManual = records.some((record) => record.source === "manual");
  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-[#D5CBBE] bg-[#F7F3EC] shadow-[0_1px_3px_rgba(92,64,51,0.08)]">
      <div className="flex items-center justify-between gap-2 bg-[#D9D0C4] px-4 py-3">
        <h2 className="text-base font-bold text-zinc-950">体重</h2>
        {hasManual ? (
          <span className="rounded-full bg-[#6B6258] px-2.5 py-1 text-[12px] font-medium text-white">
            手入力あり
          </span>
        ) : null}
      </div>
      <div className="px-4 py-4">
        {loadError ? (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</p>
        ) : (
          <>
            {records.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {records.map((record) => (
                  <WeightRow key={record.id} date={date} record={record} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-600">この日の体重はまだありません。</p>
            )}
            {records.length > 0 ? <div className="my-4 border-t border-[#E4D7C6]" /> : <div className="mt-4" />}
            <WeightEntryForm
              date={date}
              initialMeasuredAt={initialMeasuredAt}
              compact={records.length > 0}
            />
          </>
        )}
      </div>
    </section>
  );
}

function WeightEntryForm({
  date,
  initialMeasuredAt,
  compact,
}: {
  date: string;
  initialMeasuredAt: string;
  compact: boolean;
}) {
  const [state, formAction, pending] = useActionState(addWeight, initialState);
  const [weight, setWeight] = useState("");
  const [measuredAt, setMeasuredAt] = useState(initialMeasuredAt);
  const [appliedSavedAt, setAppliedSavedAt] = useState(state.savedAt);
  const [notice, setNotice] = useState(false);
  const inputClass = compact ? compactFieldClass : fieldClass;

  if (state.savedAt && state.savedAt !== appliedSavedAt) {
    setAppliedSavedAt(state.savedAt);
    setWeight("");
    setNotice(true);
  }

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(false), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <form action={formAction}>
      <input type="hidden" name="date" value={date} />
      {compact ? <p className="mb-2 text-xs text-zinc-500">追加で記録する</p> : null}
      <div className={`flex flex-col gap-3 ${compact ? "" : "sm:flex-row sm:items-end"}`}>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-zinc-600">
          体重 (kg)
          <input
            name="weightKg"
            required
            inputMode="decimal"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
            placeholder="例: 62.5"
            aria-label="体重 (kg)"
            className={inputClass}
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-zinc-600">
          測定日時
          <input
            type="datetime-local"
            name="measuredAt"
            required
            value={measuredAt}
            onChange={(event) => setMeasuredAt(event.target.value)}
            aria-label="測定日時"
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className={`inline-flex items-center justify-center rounded-full bg-[#F27A1A] font-medium text-white disabled:brightness-90 ${
            compact ? "h-11 px-4 text-sm" : "h-12 px-5 text-sm"
          }`}
        >
          {pending ? "保存しています…" : "記録する"}
        </button>
      </div>
      {state.error ? (
        <p className="mt-2 text-sm text-red-700">{state.error}</p>
      ) : (
        <>
          {notice ? (
            <p className="mt-2 text-sm text-zinc-700" role="status">
              登録しました
            </p>
          ) : null}
          <RecordReaction reaction={state.reaction} />
        </>
      )}
    </form>
  );
}

function WeightRow({ date, record }: { date: string; record: WeightDayRecord }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const manual = record.source === "manual";
  const kgLabel = formatWeightKg(record.weightKg, record.source).replace(" kg", "kg");
  const label = `${kgLabel} ${formatTokyoDateTime(record.measuredAt)}`;

  if (mode === "edit" && manual) {
    return (
      <li>
        <WeightEditor date={date} record={record} onClose={() => setMode("view")} />
      </li>
    );
  }

  if (mode === "delete" && manual) {
    return (
      <li>
        <WeightDeleteConfirm date={date} record={record} onClose={() => setMode("view")} />
      </li>
    );
  }

  return (
    <li className={itemBox}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-medium text-zinc-950">✓ 体重 {kgLabel}</p>
        {manual ? (
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setMode("edit")}
              aria-label={`${label}を修正`}
              className={`${outlineButton} border-[#F27A1A] text-[#F27A1A]`}
            >
              修正する
            </button>
            <button
              type="button"
              onClick={() => setMode("delete")}
              aria-label={`${label}を削除`}
              className={`${outlineButton} border-red-300 text-red-800`}
            >
              削除
            </button>
          </div>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-zinc-700">{formatTokyoDateTime(record.measuredAt)}</p>
      <p className="mt-1 text-[11px] text-zinc-500">{weightSourceLabel(record.source)}</p>
    </li>
  );
}

function WeightEditor({
  date,
  record,
  onClose,
}: {
  date: string;
  record: WeightDayRecord;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState(updateWeightRecord, initialState);
  const [weight, setWeight] = useState(record.weightKg.toFixed(1));
  const [measuredAt, setMeasuredAt] = useState(tokyoDateTimeLocal(new Date(record.measuredAt)));

  useEffect(() => {
    if (state.savedAt) {
      onClose();
    }
  }, [state.savedAt, onClose]);

  return (
    <form action={formAction} className={`${itemBox} bg-[#FBF6EE]`}>
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="id" value={record.id} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-zinc-600">
          体重 (kg)
          <input
            name="weightKg"
            required
            inputMode="decimal"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
            aria-label="体重 (kg)"
            className={`${fieldClass} bg-white`}
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-zinc-600">
          測定日時
          <input
            type="datetime-local"
            name="measuredAt"
            required
            value={measuredAt}
            onChange={(event) => setMeasuredAt(event.target.value)}
            aria-label="測定日時"
            className={`${fieldClass} bg-white`}
          />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 items-center justify-center rounded-full bg-[#F27A1A] px-5 text-sm font-medium text-white disabled:brightness-90"
        >
          {pending ? "保存しています…" : "保存"}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          className={`${outlineButton} border-[#F27A1A] text-[#F27A1A]`}
        >
          キャンセル
        </button>
      </div>
      {state.error ? <p className="mt-2 text-sm text-red-700">{state.error}</p> : null}
    </form>
  );
}

function WeightDeleteConfirm({
  date,
  record,
  onClose,
}: {
  date: string;
  record: WeightDayRecord;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState(deleteWeightRecord, initialState);
  const kgLabel = formatWeightKg(record.weightKg, record.source).replace(" kg", "kg");

  return (
    <form action={formAction} className={`${itemBox} bg-[#FBF6EE]`}>
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="id" value={record.id} />
      <p className="text-sm text-zinc-800">{kgLabel} の記録を削除しますか？</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 items-center justify-center rounded-full bg-red-700 px-5 text-sm font-medium text-white disabled:brightness-90"
        >
          {pending ? "削除しています…" : "削除する"}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          className={`${outlineButton} border-[#F27A1A] text-[#F27A1A]`}
        >
          キャンセル
        </button>
      </div>
      {state.error ? <p className="mt-2 text-sm text-red-700">{state.error}</p> : null}
    </form>
  );
}
