"use client";

import { useRef, useState } from "react";
import {
  createFavoriteCategory,
  removeFavoriteCategory,
  removeFavoriteMenuItem,
  renameFavoriteCategory,
  saveFavoriteMenuItem,
} from "@/app/mypage/actions";
import { formatKcal } from "@/lib/calendar";
import { FAVORITE_SORTS, sortFavorites, type FavoriteSortId } from "@/lib/favorite-menu";
import type { FavoriteMenu, FavoriteUse, MenuCategory } from "@/lib/meals";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[#F5821F]/40 bg-white px-3 text-base outline-none focus:border-[#F5821F]";
const quietButton =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-3 text-sm font-medium text-[#F5821F] hover:bg-[#E7DCC8] disabled:opacity-60";
const outlineButton =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-[#F5821F] bg-[#FBF6EE] px-4 text-sm font-medium text-[#F5821F] hover:bg-[#E7DCC8] disabled:opacity-60";

export function FavoriteMenuPanel({
  categories,
  favorites,
  usage,
}: {
  categories: MenuCategory[];
  favorites: FavoriteMenu[];
  usage: Record<string, FavoriteUse>;
}) {
  const [sort, setSort] = useState<FavoriteSortId>("often");
  const [openOverride, setOpenOverride] = useState<Record<string, boolean>>({});
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryConfirmId, setCategoryConfirmId] = useState<string | null>(null);
  const [editingFavoriteId, setEditingFavoriteId] = useState<string | null>(null);
  const [favoriteConfirmId, setFavoriteConfirmId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const locks = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  function isOpen(categoryId: string, count: number) {
    if (categoryId in openOverride) {
      return openOverride[categoryId];
    }
    return count > 0;
  }

  function toggleCategory(categoryId: string, count: number) {
    setOpenOverride((current) => ({
      ...current,
      [categoryId]: !isOpen(categoryId, count),
    }));
  }

  function begin(id: string) {
    if (locks.current.has(id)) {
      return false;
    }
    locks.current.add(id);
    setPendingIds((current) => [...current, id]);
    return true;
  }

  function finish(id: string) {
    locks.current.delete(id);
    setPendingIds((current) => current.filter((item) => item !== id));
  }

  async function addGroup() {
    if (!begin("new-category")) {
      return;
    }
    setError(null);
    try {
      const result = await createFavoriteCategory(categoryName);
      if (result.error) {
        setError(result.error);
        return;
      }
      setCategoryName("");
    } finally {
      finish("new-category");
    }
  }

  async function saveMenu(favorite: FavoriteMenu, formData: FormData) {
    if (!begin(favorite.id)) {
      return;
    }
    setError(null);
    try {
      const result = await saveFavoriteMenuItem(favorite.id, {
        name: String(formData.get("name") ?? ""),
        kcal: String(formData.get("kcal") ?? ""),
        categoryId: String(formData.get("categoryId") ?? ""),
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setEditingFavoriteId(null);
    } finally {
      finish(favorite.id);
    }
  }

  async function deleteMenu(favoriteId: string) {
    if (!begin(favoriteId)) {
      return;
    }
    setError(null);
    try {
      const result = await removeFavoriteMenuItem(favoriteId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setFavoriteConfirmId(null);
      setEditingFavoriteId(null);
    } finally {
      finish(favoriteId);
    }
  }

  async function saveGroup(categoryId: string, formData: FormData) {
    if (!begin(categoryId)) {
      return;
    }
    setError(null);
    try {
      const result = await renameFavoriteCategory(categoryId, String(formData.get("name") ?? ""));
      if (result.error) {
        setError(result.error);
        return;
      }
      setEditingCategoryId(null);
    } finally {
      finish(categoryId);
    }
  }

  async function deleteGroup(categoryId: string) {
    if (!begin(categoryId)) {
      return;
    }
    setError(null);
    try {
      const result = await removeFavoriteCategory(categoryId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setCategoryConfirmId(null);
      setEditingCategoryId(null);
    } finally {
      finish(categoryId);
    }
  }

  return (
    <section className="mt-8 border-t border-[#E4D7C6] pt-4">
      <h2 className="text-xs font-medium text-zinc-500">いつものメニュー</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-600">
        カテゴリーの追加と、品の編集・削除はここで行います。日付ページでは、品名の下のチェックか、登録した食事の「＋ いつものメニューに追加」から追加できます。
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="並び順">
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
                  ? "inline-flex min-h-11 items-center justify-center rounded-full bg-[#F5821F] px-3 text-sm font-medium text-white"
                  : "inline-flex min-h-11 items-center justify-center rounded-full border border-[#F5821F]/40 bg-[#FBF6EE] px-3 text-sm font-medium text-[#6B4A32]"
              }
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void addGroup();
        }}
      >
        <input
          name="name"
          maxLength={20}
          value={categoryName}
          onChange={(event) => setCategoryName(event.target.value)}
          placeholder="カテゴリーを追加"
          aria-label="新しいカテゴリー名"
          className="min-h-11 flex-1 rounded-xl border border-[#F5821F]/40 bg-white px-3 text-base outline-none focus:border-[#F5821F]"
        />
        <button
          type="submit"
          disabled={pendingIds.includes("new-category")}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#F5821F] px-4 text-sm font-medium text-[#F5821F] disabled:opacity-60"
        >
          {pendingIds.includes("new-category") ? "追加しています…" : "追加"}
        </button>
      </form>
      {error ? (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      {categories.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-600">
          料理を登録すると、和食や麺類などのカテゴリーに分類されます。
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {categories.map((category) => {
            const items = sortFavorites(
              favorites.filter((favorite) => favorite.categoryId === category.id),
              sort,
              usage,
            );
            const open = isOpen(category.id, items.length);
            const editing = editingCategoryId === category.id;
            return (
              <div key={category.id}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="flex min-h-11 min-w-0 flex-1 items-center text-left text-base font-medium text-[#F5821F]"
                    aria-expanded={open}
                    onClick={() => toggleCategory(category.id, items.length)}
                  >
                    <span className="min-w-0 break-words">
                      {category.name}
                      {items.length === 0 ? `(${items.length})` : ""}
                    </span>
                  </button>
                  {open ? (
                    <button
                      type="button"
                      className={quietButton}
                      onClick={() => {
                        setEditingCategoryId(editing ? null : category.id);
                        setCategoryConfirmId(null);
                      }}
                    >
                      編集
                    </button>
                  ) : null}
                </div>
                {open && editing ? (
                  <div className="mt-2 rounded-2xl bg-[#FBF6EE] p-3">
                    <form
                      className="flex flex-col gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveGroup(category.id, new FormData(event.currentTarget));
                      }}
                    >
                      <label className="text-sm text-[#6B4A32]" htmlFor={`category-${category.id}`}>
                        カテゴリー名
                      </label>
                      <input
                        id={`category-${category.id}`}
                        name="name"
                        defaultValue={category.name}
                        maxLength={20}
                        required
                        className={fieldClass}
                      />
                      <button
                        type="submit"
                        className={`${outlineButton} w-full`}
                        disabled={pendingIds.includes(category.id)}
                      >
                        保存
                      </button>
                    </form>
                    {category.name === "その他" ? null : categoryConfirmId === category.id ? (
                      <div className="mt-3">
                        <p className="text-sm leading-6 text-zinc-800">
                          中のメニューは『その他』に移します
                        </p>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            className={outlineButton}
                            disabled={pendingIds.includes(category.id)}
                            onClick={() => deleteGroup(category.id)}
                          >
                            はい
                          </button>
                          <button
                            type="button"
                            className={quietButton}
                            onClick={() => setCategoryConfirmId(null)}
                          >
                            いいえ
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={`${quietButton} mt-2 text-red-800`}
                        onClick={() => setCategoryConfirmId(category.id)}
                      >
                        削除
                      </button>
                    )}
                  </div>
                ) : null}
                {open && items.length === 0 ? (
                  <p className="mt-1 text-sm text-zinc-500">メニューはまだありません。</p>
                ) : null}
                {open && items.length > 0 ? (
                  <ul className="mt-1 space-y-2">
                    {items.map((favorite) => {
                      const menuOpen = editingFavoriteId === favorite.id;
                      const busy = pendingIds.includes(favorite.id);
                      return (
                        <li key={favorite.id} className="rounded-2xl bg-[#FBF6EE] px-3 py-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="flex min-h-11 min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-left"
                              aria-expanded={menuOpen}
                              onClick={() => {
                                setEditingFavoriteId(menuOpen ? null : favorite.id);
                                setFavoriteConfirmId(null);
                              }}
                            >
                              <span className="min-w-0 break-words text-base text-zinc-900">
                                {favorite.name}
                              </span>
                              <span className="text-sm text-[#8A7360]">{formatKcal(favorite.kcal)}</span>
                            </button>
                            <button
                              type="button"
                              className={quietButton}
                              onClick={() => {
                                setEditingFavoriteId(menuOpen ? null : favorite.id);
                                setFavoriteConfirmId(null);
                              }}
                            >
                              編集
                            </button>
                            <button
                              type="button"
                              className={`${quietButton} text-red-800`}
                              onClick={() => {
                                setEditingFavoriteId(favorite.id);
                                setFavoriteConfirmId(favorite.id);
                              }}
                            >
                              削除
                            </button>
                          </div>
                          {menuOpen ? (
                            <form
                              className="mt-2 flex flex-col gap-2"
                              onSubmit={(event) => {
                                event.preventDefault();
                                void saveMenu(favorite, new FormData(event.currentTarget));
                              }}
                            >
                              <label className="text-sm text-[#6B4A32]" htmlFor={`name-${favorite.id}`}>
                                名前
                              </label>
                              <input
                                id={`name-${favorite.id}`}
                                name="name"
                                defaultValue={favorite.name}
                                maxLength={80}
                                required
                                className={fieldClass}
                              />
                              <label className="text-sm text-[#6B4A32]" htmlFor={`kcal-${favorite.id}`}>
                                カロリー
                              </label>
                              <input
                                id={`kcal-${favorite.id}`}
                                name="kcal"
                                inputMode="numeric"
                                defaultValue={String(favorite.kcal)}
                                required
                                className={fieldClass}
                              />
                              <label className="text-sm text-[#6B4A32]" htmlFor={`group-${favorite.id}`}>
                                カテゴリー
                              </label>
                              <select
                                id={`group-${favorite.id}`}
                                name="categoryId"
                                defaultValue={favorite.categoryId}
                                className={fieldClass}
                              >
                                {categories.map((option) => (
                                  <option key={option.id} value={option.id}>
                                    {option.name}
                                  </option>
                                ))}
                              </select>
                              <button type="submit" className={`${outlineButton} w-full`} disabled={busy}>
                                保存
                              </button>
                              {favoriteConfirmId === favorite.id ? (
                                <div>
                                  <p className="text-sm leading-6 text-zinc-800">
                                    このメニューを削除しますか。過去の食事記録は消えません。
                                  </p>
                                  <div className="mt-2 flex gap-2">
                                    <button
                                      type="button"
                                      className={outlineButton}
                                      disabled={busy}
                                      onClick={() => deleteMenu(favorite.id)}
                                    >
                                      はい
                                    </button>
                                    <button
                                      type="button"
                                      className={quietButton}
                                      onClick={() => setFavoriteConfirmId(null)}
                                    >
                                      いいえ
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className={`${quietButton} text-red-800`}
                                  onClick={() => setFavoriteConfirmId(favorite.id)}
                                >
                                  削除
                                </button>
                              )}
                            </form>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
