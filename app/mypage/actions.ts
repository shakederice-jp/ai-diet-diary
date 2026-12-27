"use server";

import { revalidatePath } from "next/cache";
import { isAdvisorId } from "@/lib/advisors";
import { upsertAdvisorPreference } from "@/lib/advisor-store";
import { parseManualKcal } from "@/lib/calories";
import { saveCompareEnabled } from "@/lib/engagement";
import {
  addCategory,
  deleteCategory,
  deleteFavorite,
  ensureDefaultCategories,
  renameCategory,
  updateFavorite,
} from "@/lib/meals";
import { getAuthUserId } from "@/lib/supabase/server";
import { saveWeightAxis, storageErrorMessage } from "@/lib/user-settings";
import { formatWeightAxisKg, parseWeightAxisFields } from "@/lib/weight-axis";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type AdvisorFormState = {
  error: string | null;
  savedAt: number | null;
};

export async function saveAdvisor(
  _state: AdvisorFormState,
  formData: FormData,
): Promise<AdvisorFormState> {
  const advisorId = formData.get("advisorId");
  if (typeof advisorId !== "string" || !isAdvisorId(advisorId)) {
    return { error: "アドバイザーを選んでください。", savedAt: null };
  }

  try {
    const userId = await getAuthUserId();
    if (!userId) {
      return { error: "ログインしてください。", savedAt: null };
    }
    await upsertAdvisorPreference(userId, advisorId);
    revalidatePath("/mypage");
    revalidatePath("/", "layout");
    return { error: null, savedAt: Date.now() };
  } catch (error) {
    return {
      error: storageErrorMessage(error, "保存に失敗しました。"),
      savedAt: null,
    };
  }
}

export type WeightAxisFormState = {
  error: string | null;
  notice: string | null;
  savedAt: number | null;
  minKg: string;
  maxKg: string;
};

function weightAxisErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/schema cache|does not exist|Could not find the table|Could not find the '.+' column/i.test(message)) {
    return "この設定は、まだ保存できない状態です。グラフは自動の範囲のままです。";
  }
  if (/check constraint|weight_axis_preferences_range_check/i.test(message)) {
    return "上限と下限の組み合わせを、もう一度確認してください。";
  }
  if (/ログインしてください/.test(message)) {
    return "ログインしてください。";
  }
  return "保存できませんでした。しばらくしてから、もう一度試してください。";
}

export async function saveWeightAxisForm(
  _state: WeightAxisFormState,
  formData: FormData,
): Promise<WeightAxisFormState> {
  const minKg = String(formData.get("minKg") ?? "");
  const maxKg = String(formData.get("maxKg") ?? "");
  const intent = String(formData.get("intent") ?? "save");
  const keep = { minKg, maxKg, savedAt: null };

  try {
    const userId = await getAuthUserId();
    if (!userId) {
      return { ...keep, error: "ログインしてください。", notice: null };
    }

    const parsed =
      intent === "auto" ? ({ ok: true, range: null } as const) : parseWeightAxisFields(minKg, maxKg);
    if (!parsed.ok) {
      return { ...keep, error: parsed.message, notice: null };
    }

    await saveWeightAxis(userId, parsed.range);
    revalidatePath("/mypage");
    revalidatePath("/");
    return {
      error: null,
      notice: parsed.range ? "保存しました。カレンダーの体重グラフに反映されます。" : "自動の範囲に戻しました。",
      savedAt: Date.now(),
      minKg: parsed.range ? formatWeightAxisKg(parsed.range.minKg) : "",
      maxKg: parsed.range ? formatWeightAxisKg(parsed.range.maxKg) : "",
    };
  } catch (error) {
    return { ...keep, error: weightAxisErrorMessage(error), notice: null };
  }
}

export async function setRankingVisible(enabled: boolean) {
  if (typeof enabled !== "boolean") {
    return { error: "設定を保存できませんでした。" };
  }

  try {
    const userId = await getAuthUserId();
    if (!userId) {
      return { error: "ログインしてください。" };
    }
    await saveCompareEnabled(userId, enabled);
    revalidatePath("/mypage");
    revalidatePath("/");
    return { error: null };
  } catch (error) {
    return { error: storageErrorMessage(error, "比較表示の保存に失敗しました。") };
  }
}

async function ensureUserId() {
  const userId = await getAuthUserId();
  if (!userId) {
    throw new Error("ログインしてください。");
  }
  return userId;
}

function refreshMenus() {
  revalidatePath("/mypage");
  revalidatePath("/");
}

function favoriteFailureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "記録に失敗しました";
  if (/meal_records|menu_categories|favorite_menus|meal_period|meal_source|kcal_source/.test(message)) {
    return "食事記録のテーブルがありません。マイグレーションを適用してください。";
  }
  return message.length > 180 ? `${message.slice(0, 180)}…` : message;
}

export async function createFavoriteCategory(name: string) {
  const nextName = name.trim().replace(/\s+/g, " ").slice(0, 20);
  if (!nextName) {
    return { error: "カテゴリー名を入力してください。" };
  }

  try {
    const userId = await ensureUserId();
    await ensureDefaultCategories(userId);
    await addCategory(userId, nextName);
    refreshMenus();
    return { error: null };
  } catch (error) {
    return { error: favoriteFailureMessage(error) };
  }
}

export async function saveFavoriteMenuItem(
  favoriteId: string,
  input: { name: string; kcal: string; categoryId: string },
) {
  if (!UUID_PATTERN.test(favoriteId)) {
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
    refreshMenus();
    return { error: null };
  } catch (error) {
    return { error: favoriteFailureMessage(error) };
  }
}

export async function removeFavoriteMenuItem(favoriteId: string) {
  if (!UUID_PATTERN.test(favoriteId)) {
    return { error: "メニューが見つかりません。" };
  }

  try {
    const userId = await ensureUserId();
    await deleteFavorite(userId, favoriteId);
    refreshMenus();
    return { error: null };
  } catch (error) {
    return { error: favoriteFailureMessage(error) };
  }
}

export async function removeFavoriteCategory(categoryId: string) {
  if (!UUID_PATTERN.test(categoryId)) {
    return { error: "カテゴリーが見つかりません。" };
  }

  try {
    const userId = await ensureUserId();
    await deleteCategory(userId, categoryId);
    refreshMenus();
    return { error: null };
  } catch (error) {
    return { error: favoriteFailureMessage(error) };
  }
}

export async function renameFavoriteCategory(categoryId: string, name: string) {
  if (!UUID_PATTERN.test(categoryId)) {
    return { error: "カテゴリーが見つかりません。" };
  }
  const nextName = name.trim().replace(/\s+/g, " ").slice(0, 20);
  if (!nextName) {
    return { error: "カテゴリー名を入力してください。" };
  }

  try {
    const userId = await ensureUserId();
    await renameCategory(userId, categoryId, nextName);
    refreshMenus();
    return { error: null };
  } catch (error) {
    return { error: favoriteFailureMessage(error) };
  }
}
