"use client";

import { useState, useSyncExternalStore } from "react";
import type { DiarySaveState } from "@/app/diary/actions";
import { SnsLogo } from "@/components/sns-logo";
import {
  FACEBOOK_COPY_NOTICE,
  SNS_IDS,
  SNS_LABELS,
  SNS_POST_LABELS,
  X_OVER_LIMIT_NOTICE,
  diarySnsPostText,
  diarySnsXOverLimit,
  readFavoriteSns,
  serverFavoriteSns,
  snsShareUrl,
  subscribeFavoriteSns,
  writeFavoriteSns,
  type SnsId,
} from "@/lib/favorite-sns";
import { SITE_URL } from "@/lib/site";

const bigButton =
  "inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#F5821F] px-5 text-base font-medium text-white disabled:opacity-60";
const iconButton =
  "inline-flex min-h-[52px] min-w-[52px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#E4D7C6] bg-[#FBF6EE] px-3 text-sm font-medium text-zinc-800 disabled:opacity-60";
const choiceButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-[#F5821F] px-4 text-sm font-medium text-[#F5821F] disabled:opacity-60";

export function DiarySnsPost({
  body,
  disabled,
  pending,
  onSave,
}: {
  body: string;
  disabled: boolean;
  pending: boolean;
  onSave: () => Promise<DiarySaveState>;
}) {
  const favorite = useSyncExternalStore(subscribeFavoriteSns, readFavoriteSns, serverFavoriteSns);
  const [choice, setChoice] = useState<SnsId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const empty = !body.trim();
  const blocked = disabled || pending || empty;

  async function post(sns: SnsId) {
    setError(null);
    setNotice(null);
    const text = diarySnsPostText(body, SITE_URL);
    if (sns === "x" && diarySnsXOverLimit(body, SITE_URL)) {
      const saved = await onSave();
      if (!saved.ok) {
        setError(saved.error ?? "保存できませんでした。");
        return;
      }
      setError(X_OVER_LIMIT_NOTICE);
      return;
    }

    const popup = window.open("about:blank", "_blank");
    if (sns === "facebook") {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        // コピーできなくても共有画面は開く。
      }
    }

    const saved = await onSave();
    if (!saved.ok) {
      popup?.close();
      setError(saved.error ?? "保存できませんでした。");
      return;
    }

    const url = snsShareUrl(sns, text, SITE_URL);
    if (popup) {
      popup.opener = null;
      popup.location.href = url;
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    if (sns === "facebook") {
      setNotice(FACEBOOK_COPY_NOTICE);
    }
    setChoice(null);
  }

  function onPick(sns: SnsId) {
    if (blocked) {
      return;
    }
    if (favorite === "none") {
      setChoice(sns);
      setError(null);
      setNotice(null);
      return;
    }
    void post(sns);
  }

  return (
    <div className="mt-4">
      {favorite === "none" ? (
        <div className="flex gap-2">
          {SNS_IDS.map((sns) => (
            <button
              key={sns}
              type="button"
              className={iconButton}
              disabled={blocked}
              onClick={() => onPick(sns)}
            >
              <SnsLogo sns={sns} />
              <span>{SNS_LABELS[sns]}</span>
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          className={bigButton}
          disabled={blocked}
          onClick={() => onPick(favorite)}
        >
          <SnsLogo sns={favorite} className="size-6" />
          {SNS_POST_LABELS[favorite]}
        </button>
      )}
      {choice ? (
        <div className="mt-3 rounded-2xl bg-[#FBF6EE] px-3 py-3">
          <p className="text-sm text-zinc-800">{SNS_LABELS[choice]}をよく使うSNSに登録しますか？</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={`${choiceButton} bg-[#F5821F] text-white`}
              disabled={blocked}
              onClick={() => {
                writeFavoriteSns(choice);
                void post(choice);
              }}
            >
              登録して投稿する
            </button>
            <button
              type="button"
              className={choiceButton}
              disabled={blocked}
              onClick={() => void post(choice)}
            >
              登録せず投稿する
            </button>
            <button type="button" className={choiceButton} onClick={() => setChoice(null)}>
              やめる
            </button>
          </div>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm leading-6 text-red-800">{error}</p> : null}
      {notice ? <p className="mt-2 text-sm leading-6 text-zinc-700">{notice}</p> : null}
    </div>
  );
}
