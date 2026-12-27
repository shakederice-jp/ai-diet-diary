"use client";

import { useState } from "react";
import { forgetFavoriteMenu } from "@/app/days/[date]/actions";
import { formatKcal } from "@/lib/calendar";
import {
  FAVORITE_SORTS,
  quickFavoriteMenus,
  sortFavorites,
  type FavoriteSortId,
} from "@/lib/favorite-menu";
import type { FavoriteMenu, FavoriteUse, MenuCategory } from "@/lib/meals";

const chipClass =
  "inline-flex max-w-full min-h-9 min-w-0 items-center gap-1 rounded-full border border-[#F27A1A]/40 bg-[#FBF6EE] px-2.5 py-1 text-left text-xs font-medium text-[#6B4A32] hover:bg-[#E7DCC8] disabled:opacity-60";

export function FavoriteQuickPicks({
  date,
  period,
  favorites,
  usage,
  categories,
  disabled,
  onPick,
  onRemoved,
}: {
  date: string;
  period: string;
  favorites: FavoriteMenu[];
  usage: Record<string, FavoriteUse>;
  categories: MenuCategory[];
  disabled: boolean;
  onPick: (favorite: FavoriteMenu) => void;
  onRemoved: (favoriteId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [sort, setSort] = useState<FavoriteSortId>("often");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const quick = quickFavoriteMenus(favorites, usage);

  async function removeFavorite(favoriteId: string) {
    if (pendingId) {
      return;
    }
    setPendingId(favoriteId);
    setError(null);
    const result = await forgetFavoriteMenu(date, favoriteId);
    setPendingId(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setConfirmId(null);
    onRemoved(favoriteId);
  }

  if (favorites.length === 0) {
    return (
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#6B4A32]">いつものメニュー（押すと下の欄に入ります）</p>
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          品名の下の「いつものメニューに追加」か、登録した食事の「＋ いつものメニューに追加」で追加できます
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-medium leading-5 text-[#6B4A32]">
          いつものメニュー（押すと下の欄に入ります）
        </p>
        <button
          type="button"
          className="inline-flex min-h-9 shrink-0 items-center rounded-full px-2 text-xs font-medium text-[#F27A1A] disabled:opacity-60"
          disabled={disabled}
          onClick={() => {
            setOrganizing((current) => !current);
            setConfirmId(null);
            setError(null);
          }}
        >
          {organizing ? "完了" : "整理する"}
        </button>
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
        {quick.map((favorite) => (
          <FavoriteChip
            key={favorite.id}
            favorite={favorite}
            organizing={organizing}
            disabled={disabled || pendingId === favorite.id}
            onPick={onPick}
            onAskRemove={() => setConfirmId(favorite.id)}
          />
        ))}
        <button
          type="button"
          className="inline-flex min-h-9 shrink-0 items-center rounded-full px-2.5 text-xs font-medium text-[#F27A1A] underline decoration-[#F27A1A]/40 underline-offset-4 disabled:opacity-60"
          disabled={disabled}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          もっと見る
        </button>
      </div>
      {confirmId ? (
        <RemoveConfirm
          pending={pendingId === confirmId}
          onConfirm={() => removeFavorite(confirmId)}
          onCancel={() => setConfirmId(null)}
        />
      ) : null}
      {error ? (
        <p className="mt-2 text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {open ? (
        <div className="mt-2 min-w-0 rounded-2xl border border-[#E4D7C6] bg-[#FBF6EE] p-3">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <p className="text-sm font-medium text-zinc-950">{period}に入れる</p>
            <button
              type="button"
              className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-medium text-[#F27A1A]"
              onClick={() => setOpen(false)}
            >
              閉じる
            </button>
          </div>
          <div className="mt-2 flex min-w-0 flex-wrap gap-2" role="radiogroup" aria-label={`${period}の並び順`}>
            {FAVORITE_SORTS.map((option) => {
              const selected = sort === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSort(option.id)}
                  className={
                    selected
                      ? "inline-flex min-h-9 items-center justify-center rounded-full bg-[#F27A1A] px-3 text-xs font-medium text-white"
                      : "inline-flex min-h-9 items-center justify-center rounded-full border border-[#F27A1A]/40 bg-white px-3 text-xs font-medium text-[#6B4A32]"
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-col gap-3">
            {categories.map((category) => {
              const items = sortFavorites(
                favorites.filter((favorite) => favorite.categoryId === category.id),
                sort,
                usage,
              );
              if (items.length === 0) {
                return null;
              }
              return (
                <div key={category.id} className="min-w-0">
                  <p className="text-xs font-medium text-[#6B4A32]">{category.name}</p>
                  <div className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
                    {items.map((favorite) => (
                      <FavoriteChip
                        key={favorite.id}
                        favorite={favorite}
                        organizing={organizing}
                        disabled={disabled || pendingId === favorite.id}
                        onPick={onPick}
                        onAskRemove={() => setConfirmId(favorite.id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FavoriteChip({
  favorite,
  organizing,
  disabled,
  onPick,
  onAskRemove,
}: {
  favorite: FavoriteMenu;
  organizing: boolean;
  disabled: boolean;
  onPick: (favorite: FavoriteMenu) => void;
  onAskRemove: () => void;
}) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-0.5">
      <button
        type="button"
        className={chipClass}
        disabled={disabled || organizing}
        onClick={() => onPick(favorite)}
      >
        <span className="min-w-0 break-words">{favorite.name}</span>
        <span className="shrink-0 tabular-nums text-[#8A7360]">{formatKcal(favorite.kcal)}</span>
      </button>
      {organizing ? (
        <button
          type="button"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-base text-red-800 hover:bg-[#E7DCC8] disabled:opacity-60"
          aria-label={`${favorite.name}をいつものメニューからはずす`}
          disabled={disabled}
          onClick={onAskRemove}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

function RemoveConfirm({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="mt-2 rounded-xl border border-[#E4D7C6] bg-white px-3 py-2">
      <p className="text-xs leading-5 text-zinc-800">いつものメニューからはずしますか？（食事の記録は残ります）</p>
      <div className="mt-2 flex min-w-0 flex-wrap gap-2">
        <button
          type="button"
          className="inline-flex min-h-9 items-center rounded-full bg-[#F27A1A] px-3 text-xs font-medium text-white disabled:brightness-90"
          disabled={pending}
          onClick={onConfirm}
        >
          {pending ? "はずしています…" : "はずす"}
        </button>
        <button
          type="button"
          className="inline-flex min-h-9 items-center rounded-full border border-[#F27A1A] px-3 text-xs font-medium text-[#F27A1A]"
          disabled={pending}
          onClick={onCancel}
        >
          キャンセル
        </button>
      </div>
    </div>
  );
}
