"use client";

import { useEffect, useState } from "react";
import { saveDiary, type DiarySaveState } from "@/app/diary/actions";
import { DiarySnsPost } from "@/components/diary-sns-post";
import { ShareCardButton } from "@/components/share-card-button";
import { DIARY_BODY_LIMIT, DIARY_PRIVACY_NOTICE, type DiaryEntry } from "@/lib/diary-shared";
import { clipText, textLength } from "@/lib/diary-text";

export function DiaryCard({
  date,
  today,
  entry,
  error,
}: {
  date: string;
  today: string;
  entry: DiaryEntry | null;
  error: string | null;
}) {
  const [body, setBody] = useState(entry?.body ?? "");
  const [pending, setPending] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [formError, setFormError] = useState<string | null>(error);
  const future = date > today;

  useEffect(() => {
    if (!savedNotice) {
      return;
    }
    const timer = window.setTimeout(() => setSavedNotice(false), 3000);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  async function persistDiary(): Promise<DiarySaveState> {
    setPending(true);
    setSavedNotice(false);
    setFormError(null);
    const result = await saveDiary(date, body);
    setPending(false);
    if (!result.ok) {
      setFormError(result.error ?? "保存できませんでした。");
      return result;
    }
    setSavedNotice(true);
    return result;
  }

  async function onSave() {
    await persistDiary();
  }

  return (
    <section className="mt-4 rounded-2xl border border-[#D9CBB8] bg-[#EFE6D8] p-4 sm:p-5" aria-label="今日のひとこと">
      <h3 className="text-sm font-medium text-[#6B5344]">今日のひとこと</h3>
      {future ? (
        <p className="mt-3 text-sm leading-6 text-zinc-600">今日より先の日付には書けません。</p>
      ) : (
        <>
          <label className="mt-3 block">
            <span className="sr-only">今日のひとこと</span>
            <textarea
              value={body}
              onChange={(event) => setBody(clipText(event.target.value, DIARY_BODY_LIMIT))}
              maxLength={DIARY_BODY_LIMIT}
              rows={4}
              placeholder="今日あったこと、感じたことを自由に"
              className="w-full resize-y rounded-2xl border border-[#E4D7C6] bg-[#FBF6EE] px-3 py-3 text-base leading-7 break-words text-zinc-900 outline-none"
            />
          </label>
          <p className="mt-1 text-right text-xs tabular-nums text-zinc-600">
            {textLength(body)}/{DIARY_BODY_LIMIT}
          </p>
          <button
            type="button"
            className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#F5821F] px-4 text-sm font-medium text-white disabled:opacity-60"
            onClick={onSave}
            disabled={pending || !body.trim()}
          >
            {pending ? "保存しています…" : "日記を保存"}
          </button>
          {savedNotice ? (
            <p className="mt-3 text-sm leading-6 text-zinc-700" role="status">
              保存しました
            </p>
          ) : null}
          <DiarySnsPost body={body} disabled={future} pending={pending} onSave={persistDiary} />
          <p className="mt-3 text-xs leading-5 break-words text-zinc-700">{DIARY_PRIVACY_NOTICE}</p>
          <ShareCardButton date={date} />
        </>
      )}
      {formError ? <p className="mt-3 text-sm leading-6 text-red-800">{formError}</p> : null}
    </section>
  );
}
