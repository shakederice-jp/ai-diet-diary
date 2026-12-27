"use client";

import { useSyncExternalStore } from "react";
import {
  SNS_IDS,
  SNS_LABELS,
  readFavoriteSns,
  serverFavoriteSns,
  subscribeFavoriteSns,
  writeFavoriteSns,
  type FavoriteSnsSetting,
} from "@/lib/favorite-sns";

const idle =
  "inline-flex min-h-[52px] items-center justify-center rounded-full border border-[#F5821F] bg-[#FBF6EE] px-5 text-base font-medium text-[#F5821F] hover:bg-[#E7DCC8]";
const selected =
  "inline-flex min-h-[52px] items-center justify-center rounded-full bg-[#F5821F] px-5 text-base font-medium text-white";

const OPTIONS: Array<{ id: FavoriteSnsSetting; label: string }> = [
  ...SNS_IDS.map((id) => ({ id, label: SNS_LABELS[id] })),
  { id: "none", label: "登録しない" },
];

export function FavoriteSnsForm() {
  const value = useSyncExternalStore(subscribeFavoriteSns, readFavoriteSns, serverFavoriteSns);

  return (
    <section className="mt-8 border-t border-[#E4D7C6] pt-4">
      <h2 className="text-xs font-medium text-zinc-500">よく使うSNS</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-600">
        今日のひとことの下に、選んだSNSの投稿ボタンを出します。この端末のブラウザにだけ保存します。
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        {OPTIONS.map((option) => {
          const pressed = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={pressed}
              className={pressed ? selected : idle}
              onClick={() => writeFavoriteSns(option.id)}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
