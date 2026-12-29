"use client";

import { useState } from "react";
import { RICE_SIZES, draftKcalProblem, type RiceSize } from "@/lib/bulk-meals";

export type ConfirmItem = {
  key: string;
  name: string;
  mealPeriod: string;
  estimate: number | null;
  rice: Record<RiceSize, number> | null;
};

type Entry = { kcal: string; size: RiceSize };

export function KcalConfirmDialog({
  items,
  otherCount,
  onCancel,
  onConfirm,
}: {
  items: ConfirmItem[];
  otherCount: number;
  onCancel: () => void;
  onConfirm: (values: Record<string, { kcal: string; fromEstimate: boolean }>) => void;
}) {
  const [entries, setEntries] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(
      items.map((item) => [
        item.key,
        { kcal: item.estimate == null ? "" : String(item.estimate), size: "regular" as RiceSize },
      ]),
    ),
  );

  const ready = items.every((item) => {
    const kcal = entries[item.key].kcal.trim();
    return kcal !== "" && !draftKcalProblem(kcal);
  });

  function confirm() {
    onConfirm(
      Object.fromEntries(
        items.map((item) => {
          const entry = entries[item.key];
          const kcal = entry.kcal.trim();
          const suggested = item.rice ? item.rice[entry.size] : item.estimate;
          return [item.key, { kcal, fromEstimate: suggested != null && Number(kcal) === suggested }];
        }),
      ),
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kcal-confirm-title"
    >
      <div className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-[#FFFCF7] px-4 py-5 sm:rounded-2xl">
        <h2 id="kcal-confirm-title" className="text-base font-bold text-zinc-950">
          カロリーの確認
        </h2>
        <p className="mt-1 text-xs leading-5 text-zinc-600">
          AIが推定した目安です。違うと感じたら、数字を書き換えてください。
        </p>
        <ul className="mt-3 flex flex-col gap-3">
          {items.map((item) => {
            const entry = entries[item.key];
            return (
              <li key={item.key} className="rounded-xl border border-[#E0D2C0] bg-white p-3">
                <p className="text-xs text-zinc-500">{item.mealPeriod}</p>
                <p className="break-words text-sm font-medium text-zinc-950">{item.name}</p>
                {item.rice ? (
                  <fieldset className="mt-2">
                    <legend className="text-xs text-zinc-600">ご飯のサイズ</legend>
                    <div className="mt-1 grid grid-cols-3 gap-2">
                      {RICE_SIZES.map((size) => (
                        <button
                          key={size.id}
                          type="button"
                          aria-pressed={entry.size === size.id}
                          className={`min-h-11 rounded-full border text-sm ${
                            entry.size === size.id
                              ? "border-[#F27A1A] bg-[#F27A1A] font-medium text-white"
                              : "border-[#E4D7C6] bg-[#FBF6EE] text-zinc-800"
                          }`}
                          onClick={() =>
                            setEntries((current) => ({
                              ...current,
                              [item.key]: { size: size.id, kcal: String(item.rice![size.id]) },
                            }))
                          }
                        >
                          {size.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ) : null}
                <label className="mt-2 flex items-center justify-end gap-2 text-sm text-zinc-800">
                  <input
                    value={entry.kcal}
                    inputMode="numeric"
                    maxLength={5}
                    aria-label={`${item.name}のカロリー`}
                    className="h-12 w-28 rounded-xl border border-[#E4D7C6] bg-[#FBF6EE] px-3 text-right text-lg tabular-nums outline-none focus:border-[#F27A1A]"
                    onChange={(event) =>
                      setEntries((current) => ({
                        ...current,
                        [item.key]: { ...current[item.key], kcal: event.target.value },
                      }))
                    }
                  />
                  kcal
                </label>
                {item.estimate == null ? (
                  <p className="mt-1 text-xs text-red-700">推定できませんでした。数字を入力してください。</p>
                ) : null}
                {draftKcalProblem(entry.kcal) ? (
                  <p className="mt-1 text-xs text-red-700" role="alert">
                    {draftKcalProblem(entry.kcal)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
        {otherCount > 0 ? (
          <p className="mt-3 text-xs text-zinc-600">ほかの{otherCount}品は、入力した数字でいっしょに登録します。</p>
        ) : null}
        <button
          type="button"
          className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#F27A1A] text-base font-medium text-white disabled:opacity-50"
          disabled={!ready}
          onClick={confirm}
        >
          この内容で登録
        </button>
        <button type="button" className="mt-2 min-h-11 w-full text-sm text-zinc-600 underline" onClick={onCancel}>
          入力に戻る
        </button>
      </div>
    </div>
  );
}
