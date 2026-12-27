import { BULK_MEAL_LINE_LIMIT, draftRowName, type DraftMealRow } from "./bulk-meals";
import type { FavoriteMenu, FavoriteUse, MenuCategory } from "./meals";
import type { MealPeriod } from "./meal-slot";

export const FAVORITE_QUICK_LIMIT = 5;

export const FAVORITE_SORTS = [
  { id: "often", label: "回数が多い順" },
  { id: "recent", label: "最近使った順" },
  { id: "registered", label: "登録順" },
] as const;

export type FavoriteSortId = (typeof FAVORITE_SORTS)[number]["id"];

export function normalizeFavoriteName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

export function findFavoriteByName(favorites: FavoriteMenu[], name: string) {
  const normalized = normalizeFavoriteName(name);
  if (!normalized) {
    return null;
  }
  return favorites.find((favorite) => favorite.name === normalized) ?? null;
}

export function defaultFavoriteCategoryName(period: MealPeriod) {
  return period === "間食" ? "間食" : "その他";
}

export function defaultFavoriteCategoryId(
  categories: MenuCategory[],
  period: MealPeriod,
) {
  const preferred = defaultFavoriteCategoryName(period);
  return (
    categories.find((category) => category.name === preferred)?.id ??
    categories.find((category) => category.name === "その他")?.id ??
    categories[0]?.id ??
    ""
  );
}

export function sortFavorites(
  items: FavoriteMenu[],
  sort: FavoriteSortId,
  usage: Record<string, FavoriteUse>,
) {
  return [...items].sort((left, right) => {
    if (sort === "often") {
      const diff = (usage[right.id]?.count ?? 0) - (usage[left.id]?.count ?? 0);
      if (diff !== 0) {
        return diff;
      }
    } else if (sort === "recent") {
      const leftUsed = usage[left.id]?.lastUsedAt ?? "";
      const rightUsed = usage[right.id]?.lastUsedAt ?? "";
      if (leftUsed !== rightUsed) {
        return leftUsed < rightUsed ? 1 : -1;
      }
    } else if (left.createdAt !== right.createdAt) {
      return left.createdAt < right.createdAt ? -1 : 1;
    }
    return left.name.localeCompare(right.name, "ja");
  });
}

export function quickFavoriteMenus(
  favorites: FavoriteMenu[],
  usage: Record<string, FavoriteUse>,
) {
  return sortFavorites(favorites, "often", usage).slice(0, FAVORITE_QUICK_LIMIT);
}

export function mealKeptAfterUsualRemoved(meal: {
  name: string;
  kcal: number;
  favoriteId: string | null;
}) {
  return {
    name: meal.name,
    kcal: meal.kcal,
    favoriteId: null,
  };
}

export function placeFavoriteInRows(
  rows: DraftMealRow[],
  favorite: Pick<FavoriteMenu, "id" | "name" | "kcal">,
  key: string,
) {
  const emptyIndex = rows.findIndex((row) => draftRowName(row).length === 0);
  const filled = {
    name: favorite.name,
    kcal: String(favorite.kcal),
    favoriteId: favorite.id,
  };
  if (emptyIndex >= 0) {
    return rows.map((row, index) => (index === emptyIndex ? { ...row, ...filled } : row));
  }
  if (rows.length >= BULK_MEAL_LINE_LIMIT) {
    return rows;
  }
  return [...rows, { key, ...filled }];
}
