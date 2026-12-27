import { SITE_URL } from "@/lib/site";
import { X_POST_LIMIT, xWeightedLength } from "@/lib/share-post";

export const FAVORITE_SNS_KEY = "memolever-favorite-sns";
export const SNS_IDS = ["x", "facebook", "line"] as const;
export type SnsId = (typeof SNS_IDS)[number];
export type FavoriteSnsSetting = SnsId | "none";

export const SNS_LABELS: Record<SnsId, string> = {
  x: "X",
  facebook: "Facebook",
  line: "LINE",
};

export const SNS_POST_LABELS: Record<SnsId, string> = {
  x: "Xに投稿する",
  facebook: "Facebookに投稿する",
  line: "LINEに投稿する",
};

export const SNS_PRIVACY_NOTICE =
  "投稿すると公開されます。個人が分かることは書かないでください";

export const FACEBOOK_COPY_NOTICE = "文章をコピーしました。貼り付けてください";

export const X_OVER_LIMIT_NOTICE =
  "Xの投稿は280までです。ひとことを短くしてから、もう一度押してください。文章は切っていません。";

const listeners = new Set<() => void>();

export function isSnsId(value: string): value is SnsId {
  return (SNS_IDS as readonly string[]).includes(value);
}

export function parseFavoriteSns(value: string | null): FavoriteSnsSetting {
  if (value === "none" || (value !== null && isSnsId(value))) {
    return value;
  }
  return "none";
}

export function readFavoriteSns(): FavoriteSnsSetting {
  try {
    return parseFavoriteSns(localStorage.getItem(FAVORITE_SNS_KEY));
  } catch {
    return "none";
  }
}

export function writeFavoriteSns(value: FavoriteSnsSetting) {
  try {
    localStorage.setItem(FAVORITE_SNS_KEY, value);
  } catch {
    return;
  }
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeFavoriteSns(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === FAVORITE_SNS_KEY || event.key === null) {
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export function serverFavoriteSns(): FavoriteSnsSetting {
  return "none";
}

/** 投稿文は、書いたひとこととメモレバのリンクだけ。 */
export function diarySnsPostText(body: string, url = SITE_URL) {
  return `${body.trim()}\n${url}`;
}

export function diarySnsXWeight(body: string, url = SITE_URL) {
  return xWeightedLength(diarySnsPostText(body, url));
}

export function diarySnsXOverLimit(body: string, url = SITE_URL) {
  return diarySnsXWeight(body, url) > X_POST_LIMIT;
}

export function snsShareUrl(sns: SnsId, text: string, pageUrl = SITE_URL) {
  if (sns === "x") {
    return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  }
  if (sns === "line") {
    return `https://line.me/R/share?text=${encodeURIComponent(text)}`;
  }
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`;
}

export const SNS_LOGO_CANDIDATES: Record<SnsId, string[]> = {
  x: ["/brands/x.svg", "/brands/x.png"],
  facebook: ["/brands/facebook.svg", "/brands/facebook.png"],
  line: ["/brands/line.svg", "/brands/line.png"],
};
