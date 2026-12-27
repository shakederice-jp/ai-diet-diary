"use server";

import { revalidatePath } from "next/cache";
import { parseManualKcal } from "@/lib/calories";
import { parseIsoDate } from "@/lib/calendar";
import { getAdvisor } from "@/lib/advisors";
import { getAdvisorPreference } from "@/lib/advisor-store";
import { pickReaction } from "@/lib/reactions";
import { refreshStreakSnapshot, syncDayEngagement } from "@/lib/engagement";
import { parseDistanceKm, parseSteps, saveManualSteps, updateManualSteps, deleteManualSteps } from "@/lib/steps";
import {
  mealPeriodForTokyoHour,
  parseMealPeriod,
  parseMealSource,
  tokyoHour,
  type KcalSource,
  type MealPeriod,
  type MealSource,
} from "@/lib/meal-slot";
import {
  BULK_MEAL_LINE_LIMIT,
  BULK_MEAL_LINE_MAX_LENGTH,
  bulkLineProblem,
  fillBulkEstimates,
  normalizeBulkLine,
  readDraftKcal,
} from "@/lib/bulk-meals";
import { classifyDishCategory, estimateDishKcal, estimateDishesKcal } from "@/lib/claude";
import { getAuthUserId } from "@/lib/supabase/server";
import {
  addCategory,
  deleteCategory,
  defaultCategoryForPeriod,
  deleteFavorite,
  deleteMeal,
  ensureDefaultCategories,
  getFavorite,
  getFavoriteByName,
  getMeal,
  insertFavorite,
  insertMeal,
  insertMeals,
  listFavorites,
  listMeals,
  renameCategory,
  updateFavorite,
  updateMeal,
  upsertFavorite,
} from "@/lib/meals";
import { findFavoriteByName, normalizeFavoriteName } from "@/lib/favorite-menu";
import {
  parseTokyoDateTimeLocal,
  parseWeightKg,
  tokyoDateFromInstant,
} from "@/lib/weight-format";
import {
  deleteManualWeight,
  insertManualWeight,
  updateManualWeight,
} from "@/lib/weights";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type MealFormState = {
  error: string | null;
  savedAt: number | null;
  reaction?: { advisorName: string; line: string } | null;
};

async function ensureUserId() {
  const userId = await getAuthUserId();
  if (!userId) {
    throw new Error("ログインしてください。");
  }
  return userId;
}

function refreshDay(date: string) {
  revalidatePath(`/days/${date}`);
  revalidatePath("/");
  revalidatePath("/mypage");
}

async function reactionFor(userId: string) {
  try {
    const advisorId = await getAdvisorPreference(userId);
    if (!advisorId) {
      return null;
    }
    return { advisorName: getAdvisor(advisorId).name, line: pickReaction(advisorId) };
  } catch {
    return null;
  }
}
async function rememberEngagement(userId: string, date: string) {
  try {
    await syncDayEngagement(userId, date);
  } catch {
    // The meal or weight row is already saved. The panel reports a missing table.
  }
  try {
    await refreshStreakSnapshot(userId);
  } catch {
    // Ranking uses the saved streak. The next mypage view writes it again.
  }
}

function failureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "記録に失敗しました";
  if (message.includes("ANTHROPIC_API_KEY") || message.includes("HEALTHPLANET_CLIENT_SECRET")) {
    return "APIキーの環境変数を設定してください。";
  }
  if (/weight_records/.test(message)) {
    return "体重のテーブルがありません。マイグレーションを適用してください。";
  }
  if (/meal_records|menu_categories|favorite_menus|meal_period|meal_source|kcal_source/.test(message)) {
    return "食事記録のテーブルがありません。マイグレーションを適用してください。";
  }
  if (/step_records/.test(message)) {
    return "歩数のテーブルがありません。マイグレーションを適用してください。";
  }
  return message.length > 180 ? `${message.slice(0, 180)}…` : message;
}

function readDate(formData: FormData) {
  const date = String(formData.get("date") ?? "");
  return parseIsoDate(date) ? date : null;
}

function readName(formData: FormData, field: string, maxLength: number) {
  return String(formData.get(field) ?? "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function readMealChoice(formData: FormData) {
  const mealPeriod = parseMealPeriod(String(formData.get("mealPeriod") ?? ""));
  if (!mealPeriod) {
    return { error: "時間帯を1つ選んでください。" as const };
  }
  const mealSource =
    mealPeriod === "間食" ? null : parseMealSource(String(formData.get("mealSource") ?? ""));
  if (mealPeriod !== "間食" && !mealSource) {
    return { error: "外食・内食・中食のいずれかを選んでください。" as const };
  }
  return { mealPeriod, mealSource };
}

function refreshMeasuredDay(pageDate: string, measuredAt: string) {
  refreshDay(pageDate);
  const measuredDate = tokyoDateFromInstant(measuredAt);
  if (measuredDate && measuredDate !== pageDate) {
    refreshDay(measuredDate);
  }
}

export async function addMeal(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const date = readDate(formData);
  const name = readName(formData, "name", 80);
  if (!date) {
    return { error: "日付が不正です。", savedAt: null };
  }
  if (!name) {
    return { error: "料理名を入力してください。", savedAt: null };
  }
  const choice = readMealChoice(formData);
  if ("error" in choice && choice.error) {
    return { error: choice.error, savedAt: null };
  }
  const rawKcal = String(formData.get("kcal") ?? "").trim();
  const manualKcal = rawKcal === "" ? null : parseManualKcal(rawKcal);
  if (rawKcal !== "" && manualKcal === null) {
    return { error: "カロリーは0〜10000の整数で入力してください。", savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    const kcal = manualKcal ?? (await estimateDishKcal(name));
    const kcalSource = manualKcal === null ? "ai" : "manual";
    let favoriteId: string | null = null;

    if (formData.get("saveFavorite") === "on") {
      const categories = await ensureDefaultCategories(userId);
      const names = categories.map((category) => category.name);
      const classified = await classifyDishCategory(name, names);
      const category =
        categories.find((item) => item.name === classified) ??
        categories.find((item) => item.name === "その他") ??
        categories[0];
      if (!category) {
        throw new Error("カテゴリーを用意できませんでした。");
      }
      favoriteId = await upsertFavorite({
        userId,
        name,
        kcal,
        categoryId: category.id,
      });
    }

    await insertMeal({
      userId,
      date,
      name,
      kcal,
      favoriteId,
      mealPeriod: choice.mealPeriod,
      mealSource: choice.mealSource,
      kcalSource,
    });
    await rememberEngagement(userId, date);
    refreshDay(date);
    return { error: null, savedAt: Date.now(), reaction: await reactionFor(userId) };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

export type BulkEstimateLine = {
  name: string;
  mealPeriod: MealPeriod;
  mealSource: MealSource | null;
  kcal: number | null;
  kcalSource: KcalSource;
};

export type BulkEstimateResult = {
  error: string | null;
  lines: BulkEstimateLine[];
};

function readBulkChoice(periodValue: string, sourceValue: string | null) {
  const mealPeriod = parseMealPeriod(periodValue);
  if (!mealPeriod) {
    return { error: "時間帯を1つ選んでください。" as const };
  }
  if (mealPeriod === "間食") {
    return { mealPeriod, mealSource: null };
  }
  const mealSource = parseMealSource(sourceValue ?? "");
  if (!mealSource) {
    return { error: "外食・内食・中食のいずれかを選んでください。" as const };
  }
  return { mealPeriod, mealSource };
}

export async function estimateBulkMeals(input: {
  date: string;
  lines: Array<{ name: string; mealPeriod: string; mealSource: string | null; kcal?: string | null }>;
}): Promise<BulkEstimateResult> {
  if (!parseIsoDate(input.date)) {
    return { error: "日付が不正です。", lines: [] };
  }
  const prepared: Array<{
    name: string;
    mealPeriod: MealPeriod;
    mealSource: MealSource | null;
    manualKcal: number | null;
  }> = [];
  for (const line of input.lines) {
    const name = normalizeBulkLine(line.name);
    if (!name) {
      continue;
    }
    const choice = readBulkChoice(line.mealPeriod, line.mealSource);
    if ("error" in choice && choice.error) {
      return { error: choice.error, lines: [] };
    }
    const kcal = readDraftKcal(line.kcal ?? "");
    if (!kcal.ok) {
      return { error: "カロリーは0〜10000の整数で入力してください。", lines: [] };
    }
    prepared.push({
      name,
      mealPeriod: choice.mealPeriod,
      mealSource: choice.mealSource,
      manualKcal: kcal.kcal,
    });
  }
  const problem = bulkLineProblem(prepared.map((line) => line.name));
  if (problem) {
    return { error: problem, lines: [] };
  }

  try {
    await ensureUserId();
    const filled = await fillBulkEstimates(prepared, estimateDishesKcal);
    return {
      error: null,
      lines: filled.map((line) => ({
        name: line.name,
        mealPeriod: line.mealPeriod,
        mealSource: line.mealSource,
        kcal: line.kcal,
        kcalSource: line.kcalSource,
      })),
    };
  } catch (error) {
    return { error: failureMessage(error), lines: [] };
  }
}

export async function saveBulkMeals(input: {
  date: string;
  lines: Array<{
    name: string;
    mealPeriod: string;
    mealSource: string | null;
    kcal: string;
    kcalSource: KcalSource;
  }>;
}): Promise<MealFormState> {
  if (!parseIsoDate(input.date)) {
    return { error: "日付が不正です。", savedAt: null };
  }
  const prepared: Array<{
    name: string;
    mealPeriod: MealPeriod;
    mealSource: MealSource | null;
    kcal: number;
    kcalSource: KcalSource;
  }> = [];
  for (const line of input.lines) {
    const name = normalizeBulkLine(line.name);
    if (!name) {
      continue;
    }
    const choice = readBulkChoice(line.mealPeriod, line.mealSource);
    if ("error" in choice && choice.error) {
      return { error: choice.error, savedAt: null };
    }
    const kcal = parseManualKcal(line.kcal);
    if (kcal === null) {
      return { error: "カロリーは0〜10000の整数で入力してください。", savedAt: null };
    }
    prepared.push({
      name,
      mealPeriod: choice.mealPeriod,
      mealSource: choice.mealSource,
      kcal,
      kcalSource: line.kcalSource === "manual" ? "manual" : "ai",
    });
  }
  const problem = bulkLineProblem(prepared.map((line) => line.name));
  if (problem) {
    return { error: problem, savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    await insertMeals(
      prepared.map((line) => ({
        userId,
        date: input.date,
        name: line.name,
        kcal: line.kcal,
        favoriteId: null,
        mealPeriod: line.mealPeriod,
        mealSource: line.mealSource,
        kcalSource: line.kcalSource,
      })),
    );
    await rememberEngagement(userId, input.date);
    refreshDay(input.date);
    return { error: null, savedAt: Date.now(), reaction: await reactionFor(userId) };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

export type BulkRegisterLineInput = {
  key: string;
  name: string;
  mealPeriod: string;
  mealSource: string | null;
  kcal?: string | null;
  saveUsual?: boolean;
};

export type BulkRegisterResult = {
  error: string | null;
  savedKeys: string[];
  lineErrors: Record<string, string>;
  savedAt: number | null;
  reaction?: MealFormState["reaction"];
  meals?: Array<{
    id: string;
    name: string;
    kcal: number;
    mealPeriod: MealPeriod;
    mealSource: MealSource | null;
    kcalSource: KcalSource;
  }>;
  favorites?: Array<{
    id: string;
    name: string;
    kcal: number;
    categoryId: string;
    createdAt: string;
  }>;
};

const ESTIMATE_KCAL_ERROR = "カロリーを推定できませんでした。kcalを入力してください。";

export async function registerBulkMeals(input: {
  date: string;
  lines: BulkRegisterLineInput[];
}): Promise<BulkRegisterResult> {
  const empty: BulkRegisterResult = {
    error: null,
    savedKeys: [],
    lineErrors: {},
    savedAt: null,
  };
  if (!parseIsoDate(input.date)) {
    return { ...empty, error: "日付が不正です。" };
  }

  const lineErrors: Record<string, string> = {};
  const prepared: Array<{
    key: string;
    name: string;
    mealPeriod: MealPeriod;
    mealSource: MealSource | null;
    manualKcal: number | null;
    saveUsual: boolean;
  }> = [];

  for (const line of input.lines) {
    const name = normalizeBulkLine(line.name);
    const rawKcal = String(line.kcal ?? "").trim();
    if (!name && !rawKcal) {
      continue;
    }
    if (!name) {
      lineErrors[line.key] = "品名を入力してください。";
      continue;
    }
    if (name.length > BULK_MEAL_LINE_MAX_LENGTH) {
      lineErrors[line.key] = "1行は100文字までです。";
      continue;
    }
    const choice = readBulkChoice(line.mealPeriod, line.mealSource);
    if ("error" in choice && choice.error) {
      lineErrors[line.key] = choice.error;
      continue;
    }
    const kcal = readDraftKcal(rawKcal);
    if (!kcal.ok) {
      lineErrors[line.key] = "カロリーは0〜10000の整数で入力してください。";
      continue;
    }
    prepared.push({
      key: line.key,
      name,
      mealPeriod: choice.mealPeriod,
      mealSource: choice.mealSource,
      manualKcal: kcal.kcal,
      saveUsual: line.saveUsual === true,
    });
  }

  if (prepared.length === 0) {
    return {
      ...empty,
      error: Object.keys(lineErrors).length > 0 ? null : "料理名を入力してください。",
      lineErrors,
    };
  }
  if (prepared.length > BULK_MEAL_LINE_LIMIT) {
    return { ...empty, error: "一度に登録できるのは30品までです。分けて登録してください。", lineErrors };
  }

  try {
    const userId = await ensureUserId();
    let filled: Array<(typeof prepared)[number] & { kcal: number | null; kcalSource: "manual" | "ai" }>;
    try {
      filled = await fillBulkEstimates(prepared, estimateDishesKcal);
    } catch {
      filled = [];
      for (const line of prepared) {
        if (line.manualKcal !== null) {
          filled.push({ ...line, kcal: line.manualKcal, kcalSource: "manual" });
          continue;
        }
        try {
          const kcal = await estimateDishKcal(line.name);
          filled.push({ ...line, kcal, kcalSource: "ai" });
        } catch {
          filled.push({ ...line, kcal: null, kcalSource: "ai" });
        }
      }
    }

    let favorites = await listFavorites(userId).catch(() => []);
    const savedKeys: string[] = [];
    for (const line of filled) {
      if (line.kcal === null) {
        lineErrors[line.key] = ESTIMATE_KCAL_ERROR;
        continue;
      }
      try {
        let favoriteId = findFavoriteByName(favorites, line.name)?.id ?? null;
        await insertMeal({
          userId,
          date: input.date,
          name: line.name,
          kcal: line.kcal,
          favoriteId,
          mealPeriod: line.mealPeriod,
          mealSource: line.mealSource,
          kcalSource: line.kcalSource,
        });
        savedKeys.push(line.key);
        if (line.saveUsual && !favoriteId) {
          try {
            const category = await defaultCategoryForPeriod(userId, line.mealPeriod);
            const savedFavorite = await insertFavorite({
              userId,
              name: line.name,
              kcal: line.kcal,
              categoryId: category.id,
            });
            favorites = [...favorites, savedFavorite];
          } catch (error) {
            const existing = await getFavoriteByName(userId, line.name).catch(() => null);
            if (existing) {
              favorites = favorites.some((item) => item.id === existing.id)
                ? favorites
                : [...favorites, existing];
            } else {
              lineErrors[line.key] = failureMessage(error);
            }
          }
        }
      } catch (error) {
        lineErrors[line.key] = failureMessage(error);
      }
    }

    if (savedKeys.length > 0) {
      await rememberEngagement(userId, input.date);
      refreshDay(input.date);
    }

    let meals: BulkRegisterResult["meals"];
    let nextFavorites: BulkRegisterResult["favorites"];
    if (savedKeys.length > 0) {
      try {
        meals = (await listMeals(userId, input.date)).map((meal) => ({
          id: meal.id,
          name: meal.name,
          kcal: meal.kcal,
          mealPeriod: meal.mealPeriod,
          mealSource: meal.mealSource,
          kcalSource: meal.kcalSource,
        }));
      } catch {
        meals = undefined;
      }
      try {
        nextFavorites = await listFavorites(userId);
      } catch {
        nextFavorites = favorites;
      }
    }

    return {
      error: null,
      savedKeys,
      lineErrors,
      savedAt: savedKeys.length > 0 ? Date.now() : null,
      reaction: savedKeys.length > 0 ? await reactionFor(userId) : null,
      meals,
      favorites: nextFavorites,
    };
  } catch (error) {
    return { ...empty, error: failureMessage(error), lineErrors };
  }
}

export async function rememberFavoriteFromMeal(input: {
  date: string;
  name: string;
  kcal: number;
  mealPeriod: string;
}) {
  if (!parseIsoDate(input.date)) {
    return { error: "日付が不正です。", favorite: null };
  }
  const mealPeriod = parseMealPeriod(input.mealPeriod);
  if (!mealPeriod) {
    return { error: "時間帯を1つ選んでください。", favorite: null };
  }
  const name = normalizeFavoriteName(input.name).slice(0, 80);
  const kcal = parseManualKcal(String(input.kcal));
  if (!name) {
    return { error: "料理名を入力してください。", favorite: null };
  }
  if (kcal === null) {
    return { error: "カロリーは0〜10000の整数で入力してください。", favorite: null };
  }

  try {
    const userId = await ensureUserId();
    const existing = await getFavoriteByName(userId, name);
    if (existing) {
      return { error: null, favorite: existing, already: true };
    }
    const category = await defaultCategoryForPeriod(userId, mealPeriod);
    const favorite = await insertFavorite({
      userId,
      name,
      kcal,
      categoryId: category.id,
    });
    refreshDay(input.date);
    return { error: null, favorite, already: false };
  } catch (error) {
    return { error: failureMessage(error), favorite: null };
  }
}

export async function forgetFavoriteMenu(date: string, favoriteId: string) {
  if (!parseIsoDate(date) || !UUID_PATTERN.test(favoriteId)) {
    return { error: "メニューが見つかりません。" };
  }

  try {
    const userId = await ensureUserId();
    await deleteFavorite(userId, favoriteId);
    refreshDay(date);
    return { error: null };
  } catch (error) {
    return { error: failureMessage(error) };
  }
}

export async function addFavoriteToDay(date: string, favoriteId: string) {
  if (!parseIsoDate(date) || !UUID_PATTERN.test(favoriteId)) {
    return { error: "メニューが見つかりません。" };
  }

  try {
    const userId = await ensureUserId();
    const favorite = await getFavorite(userId, favoriteId);
    if (!favorite) {
      return { error: "メニューが見つかりません。" };
    }
    const mealPeriod = mealPeriodForTokyoHour(tokyoHour());
    await insertMeal({
      userId,
      date,
      name: favorite.name,
      kcal: favorite.kcal,
      favoriteId,
      mealPeriod,
      mealSource: mealPeriod === "間食" ? null : "内食",
      kcalSource: "ai",
    });
    await rememberEngagement(userId, date);
    refreshDay(date);
    return { error: null };
  } catch (error) {
    return { error: failureMessage(error) };
  }
}

export async function saveFavoriteMenu(
  date: string,
  favoriteId: string,
  input: { name: string; kcal: string; categoryId: string },
) {
  if (!parseIsoDate(date) || !UUID_PATTERN.test(favoriteId)) {
    return { error: "メニューが見つかりません。" };
  }
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 80);
  const kcal = parseManualKcal(input.kcal);
  if (!name) {
    return { error: "料理名を入力してください。" };
  }
  if (kcal === null) {
    return { error: "カロリーは0〜10000の整数で入力してください。" };
  }
  if (!UUID_PATTERN.test(input.categoryId)) {
    return { error: "カテゴリーを選んでください。" };
  }

  try {
    const userId = await ensureUserId();
    await updateFavorite({
      userId,
      favoriteId,
      name,
      kcal,
      categoryId: input.categoryId,
    });
    refreshDay(date);
    return { error: null };
  } catch (error) {
    return { error: failureMessage(error) };
  }
}

export async function removeFavoriteMenu(date: string, favoriteId: string) {
  if (!parseIsoDate(date) || !UUID_PATTERN.test(favoriteId)) {
    return { error: "メニューが見つかりません。" };
  }

  try {
    const userId = await ensureUserId();
    await deleteFavorite(userId, favoriteId);
    refreshDay(date);
    return { error: null };
  } catch (error) {
    return { error: failureMessage(error) };
  }
}

export async function removeCategory(date: string, categoryId: string) {
  if (!parseIsoDate(date) || !UUID_PATTERN.test(categoryId)) {
    return { error: "カテゴリーが見つかりません。" };
  }

  try {
    const userId = await ensureUserId();
    await deleteCategory(userId, categoryId);
    refreshDay(date);
    return { error: null };
  } catch (error) {
    return { error: failureMessage(error) };
  }
}

export async function createCategory(formData: FormData) {
  const date = readDate(formData);
  const name = readName(formData, "name", 20);
  if (!date || !name) {
    return;
  }

  const userId = await ensureUserId();
  await ensureDefaultCategories(userId);
  await addCategory(userId, name);
  refreshDay(date);
}

export async function renameMenuCategory(date: string, categoryId: string, name: string) {
  if (!parseIsoDate(date) || !UUID_PATTERN.test(categoryId)) {
    return { error: "カテゴリーが見つかりません。" };
  }
  const nextName = name.trim().replace(/\s+/g, " ").slice(0, 20);
  if (!nextName) {
    return { error: "カテゴリー名を入力してください。" };
  }

  try {
    const userId = await ensureUserId();
    await renameCategory(userId, categoryId, nextName);
    refreshDay(date);
    return { error: null };
  } catch (error) {
    return { error: failureMessage(error) };
  }
}

export async function updateMealRecord(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const date = readDate(formData);
  const id = String(formData.get("id") ?? "");
  const name = readName(formData, "name", 80);
  const kcal = parseManualKcal(String(formData.get("kcal") ?? ""));
  if (!date || !UUID_PATTERN.test(id)) {
    return { error: "記録が見つかりません。", savedAt: null };
  }
  if (!name) {
    return { error: "料理名を入力してください。", savedAt: null };
  }
  if (kcal === null) {
    return { error: "カロリーは0〜10000の整数で入力してください。", savedAt: null };
  }
  const choice = readMealChoice(formData);
  if ("error" in choice && choice.error) {
    return { error: choice.error, savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    const existing = await getMeal(userId, id);
    if (!existing || existing.recordedOn !== date) {
      return { error: "記録が見つかりません。", savedAt: null };
    }
    await updateMeal({
      userId,
      id,
      name,
      kcal,
      mealPeriod: choice.mealPeriod,
      mealSource: choice.mealSource,
      kcalSource: kcal === existing.kcal ? existing.kcalSource : "manual",
    });
    refreshDay(date);
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

export async function deleteMealRecord(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const date = readDate(formData);
  const id = String(formData.get("id") ?? "");
  if (!date || !UUID_PATTERN.test(id)) {
    return { error: "記録が見つかりません。", savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    const existing = await getMeal(userId, id);
    if (!existing || existing.recordedOn !== date) {
      return { error: "記録が見つかりません。", savedAt: null };
    }
    await deleteMeal(userId, id);
    await rememberEngagement(userId, date);
    refreshDay(date);
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

function readWeightFields(formData: FormData) {
  const date = readDate(formData);
  const weightKg = parseWeightKg(String(formData.get("weightKg") ?? ""));
  const measuredAt = parseTokyoDateTimeLocal(String(formData.get("measuredAt") ?? ""));
  if (!date) {
    return { error: "日付が不正です。" as const };
  }
  if (weightKg === null) {
    return { error: "体重は20〜300kgで、小数第1位まで入力してください。" as const };
  }
  if (!measuredAt) {
    return { error: "測定日時が不正です。" as const };
  }
  return { date, weightKg, measuredAt };
}

export async function addWeight(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const fields = readWeightFields(formData);
  if ("error" in fields && fields.error) {
    return { error: fields.error, savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    await insertManualWeight({
      userId,
      measuredAt: fields.measuredAt,
      weightKg: fields.weightKg,
    });
    await rememberEngagement(userId, tokyoDateFromInstant(fields.measuredAt) ?? fields.date);
    refreshMeasuredDay(fields.date, fields.measuredAt);
    return { error: null, savedAt: Date.now(), reaction: await reactionFor(userId) };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

export async function updateWeightRecord(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const id = String(formData.get("id") ?? "");
  const fields = readWeightFields(formData);
  if (!UUID_PATTERN.test(id)) {
    return { error: "記録が見つかりません。", savedAt: null };
  }
  if ("error" in fields && fields.error) {
    return { error: fields.error, savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    await updateManualWeight({
      userId,
      id,
      measuredAt: fields.measuredAt,
      weightKg: fields.weightKg,
    });
    await rememberEngagement(userId, fields.date);
    const measuredDate = tokyoDateFromInstant(fields.measuredAt);
    if (measuredDate && measuredDate !== fields.date) {
      await rememberEngagement(userId, measuredDate);
    }
    refreshMeasuredDay(fields.date, fields.measuredAt);
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

export async function deleteWeightRecord(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const date = readDate(formData);
  const id = String(formData.get("id") ?? "");
  if (!date || !UUID_PATTERN.test(id)) {
    return { error: "記録が見つかりません。", savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    await deleteManualWeight(userId, id);
    await rememberEngagement(userId, date);
    refreshDay(date);
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

function readStepInput(formData: FormData):
  | { error: string }
  | { date: string; steps: number; distanceKm: number | null } {
  const date = readDate(formData);
  if (!date) {
    return { error: "日付が不正です。" as const };
  }
  const steps = parseSteps(String(formData.get("steps") ?? ""));
  if (steps === null) {
    return { error: "歩数は0〜200000の整数で入力してください。" as const };
  }
  const distance = parseDistanceKm(String(formData.get("distanceKm") ?? ""));
  if (!distance.ok) {
    return { error: distance.error };
  }
  return { date, steps, distanceKm: distance.distanceKm };
}

export async function addSteps(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const fields = readStepInput(formData);
  if ("error" in fields) {
    return { error: fields.error, savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    await saveManualSteps({
      userId,
      date: fields.date,
      steps: fields.steps,
      distanceKm: fields.distanceKm,
    });
    refreshDay(fields.date);
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

export async function updateSteps(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const id = String(formData.get("id") ?? "");
  const fields = readStepInput(formData);
  if (!UUID_PATTERN.test(id)) {
    return { error: "記録が見つかりません。", savedAt: null };
  }
  if ("error" in fields) {
    return { error: fields.error, savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    await updateManualSteps({
      userId,
      id,
      steps: fields.steps,
      distanceKm: fields.distanceKm,
    });
    refreshDay(fields.date);
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}

export async function deleteSteps(
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> {
  const date = readDate(formData);
  const id = String(formData.get("id") ?? "");
  if (!date || !UUID_PATTERN.test(id)) {
    return { error: "記録が見つかりません。", savedAt: null };
  }

  try {
    const userId = await ensureUserId();
    await deleteManualSteps(userId, id);
    refreshDay(date);
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return { error: failureMessage(error), savedAt: null };
  }
}
