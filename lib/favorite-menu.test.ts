import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { blankMealRow } from "./bulk-meals";
import {
  FAVORITE_SORTS,
  defaultFavoriteCategoryId,
  defaultFavoriteCategoryName,
  findFavoriteByName,
  mealKeptAfterUsualRemoved,
  placeFavoriteInRows,
  quickFavoriteMenus,
  sortFavorites,
} from "./favorite-menu";
import type { FavoriteMenu, FavoriteUse, MenuCategory } from "./meals";

const favorites: FavoriteMenu[] = [
  { id: "a", name: "ご飯", kcal: 250, categoryId: "washoku", createdAt: "2026-12-01T00:00:00.000Z" },
  { id: "b", name: "味噌汁", kcal: 40, categoryId: "washoku", createdAt: "2026-12-02T00:00:00.000Z" },
  { id: "c", name: "バナナ", kcal: 90, categoryId: "snack", createdAt: "2026-12-03T00:00:00.000Z" },
  { id: "d", name: "ヨーグルト", kcal: 80, categoryId: "snack", createdAt: "2026-12-04T00:00:00.000Z" },
  { id: "e", name: "サラダ", kcal: 50, categoryId: "other", createdAt: "2026-12-05T00:00:00.000Z" },
  { id: "f", name: "納豆", kcal: 100, categoryId: "washoku", createdAt: "2026-12-06T00:00:00.000Z" },
];

const usage: Record<string, FavoriteUse> = {
  a: { count: 2, lastUsedAt: "2026-12-20T00:00:00.000Z" },
  b: { count: 5, lastUsedAt: "2026-12-10T00:00:00.000Z" },
  c: { count: 5, lastUsedAt: "2026-12-26T00:00:00.000Z" },
  d: { count: 1, lastUsedAt: "2026-12-25T00:00:00.000Z" },
  e: { count: 0, lastUsedAt: null },
  f: { count: 3, lastUsedAt: "2026-12-21T00:00:00.000Z" },
};

const categories: MenuCategory[] = [
  { id: "washoku", name: "和食" },
  { id: "snack", name: "間食" },
  { id: "other", name: "その他" },
];

describe("favorite menus", () => {
  it("sorts by use count, then recent use, then registration order", () => {
    assert.deepEqual(
      sortFavorites(favorites, "often", usage).map((item) => item.id),
      ["c", "b", "f", "a", "d", "e"],
    );
    assert.deepEqual(
      sortFavorites(favorites, "recent", usage).map((item) => item.id),
      ["c", "d", "f", "a", "b", "e"],
    );
    assert.deepEqual(
      sortFavorites(favorites, "registered", usage).map((item) => item.id),
      ["a", "b", "c", "d", "e", "f"],
    );
  });

  it("keeps the five most used items for the meal card", () => {
    assert.deepEqual(
      quickFavoriteMenus(favorites, usage).map((item) => item.name),
      ["バナナ", "味噌汁", "納豆", "ご飯", "ヨーグルト"],
    );
  });

  it("fills the first empty row, then adds a row", () => {
    const first = placeFavoriteInRows(
      [blankMealRow("one"), { key: "two", name: "卵", kcal: "80" }],
      favorites[0]!,
      "new",
    );
    assert.deepEqual(first, [
      { key: "one", name: "ご飯", kcal: "250", favoriteId: "a", saveUsual: false },
      { key: "two", name: "卵", kcal: "80" },
    ]);

    const added = placeFavoriteInRows(first, favorites[1]!, "three");
    assert.equal(added.length, 3);
    assert.deepEqual(added[2], { key: "three", name: "味噌汁", kcal: "40", favoriteId: "b" });
  });

  it("treats a saved name as already registered and picks the default category", () => {
    assert.equal(findFavoriteByName(favorites, " ご飯 ")?.id, "a");
    assert.equal(findFavoriteByName(favorites, "パン"), null);
    assert.equal(defaultFavoriteCategoryName("朝食"), "その他");
    assert.equal(defaultFavoriteCategoryName("間食"), "間食");
    assert.equal(defaultFavoriteCategoryId(categories, "昼食"), "other");
    assert.equal(defaultFavoriteCategoryId(categories, "間食"), "snack");
    assert.equal(FAVORITE_SORTS[0]?.label, "回数が多い順");
  });

  it("keeps the meal name and kcal when an usual menu is removed", () => {
    const kept = mealKeptAfterUsualRemoved({
      name: "ご飯",
      kcal: 250,
      favoriteId: "a",
    });
    assert.deepEqual(kept, { name: "ご飯", kcal: 250, favoriteId: null });

    const mealsSource = readFileSync(new URL("./meals.ts", import.meta.url), "utf8");
    const deleteFavorite = mealsSource.slice(mealsSource.indexOf("export async function deleteFavorite"));
    const deleteBody = deleteFavorite.slice(0, deleteFavorite.indexOf("export async function defaultCategoryForPeriod"));
    assert.match(deleteBody, /\.from\("favorite_menus"\)/);
    assert.match(deleteBody, /\.delete\(\)/);
    assert.equal(deleteBody.includes("meal_records"), false);
    assert.equal(deleteBody.includes("kcal"), false);

    const migration = readFileSync(
      new URL("../supabase/migrations/20260927230000_meal_records.sql", import.meta.url),
      "utf8",
    );
    assert.match(migration, /favorite_id uuid references public\.favorite_menus \(id\) on delete set null/);
  });
});
