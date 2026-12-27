"use server";

import { revalidatePath } from "next/cache";
import { parseIsoDate, tokyoToday } from "@/lib/calendar";
import { saveDiaryBody } from "@/lib/diary";
import { DIARY_BODY_LIMIT } from "@/lib/diary-shared";
import { clipText, textLength } from "@/lib/diary-text";
import { getAuthUserId } from "@/lib/supabase/server";

export type DiarySaveState = {
  ok: boolean;
  error?: string;
  message?: string;
  body?: string;
};

function refreshDiary(date: string) {
  revalidatePath(`/days/${date}`);
  revalidatePath(`/months/${date.slice(0, 7)}`);
  revalidatePath("/");
}

export async function saveDiary(date: string, body: string): Promise<DiarySaveState> {
  const userId = await getAuthUserId();
  if (!userId) {
    return { ok: false, error: "ログインしてください。" };
  }
  if (!parseIsoDate(date)) {
    return { ok: false, error: "日付を確認できませんでした。" };
  }
  if (date > tokyoToday().date) {
    return { ok: false, error: "今日までの日付に書けます。" };
  }
  const text = clipText(body, DIARY_BODY_LIMIT);
  if (!text.trim() || textLength(text) > DIARY_BODY_LIMIT) {
    return { ok: false, error: "ひとことを、500文字以内で書いてください。" };
  }

  try {
    await saveDiaryBody(userId, date, text);
  } catch {
    return { ok: false, error: "日記を保存できませんでした。" };
  }

  refreshDiary(date);
  return { ok: true, body: text, message: "保存しました" };
}
