"use client";

import { useState } from "react";
import { withBase } from "@/lib/base-path";
import { SNS_LOGO_CANDIDATES, type SnsId } from "@/lib/favorite-sns";

export function SnsLogo({ sns, className }: { sns: SnsId; className?: string }) {
  const candidates = SNS_LOGO_CANDIDATES[sns];
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const src = candidates[index];

  if (!src) {
    return null;
  }

  return (
    <img
      src={withBase(src)}
      alt=""
      width={28}
      height={28}
      className={loaded ? (className ?? "size-7") : "hidden"}
      onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false);
        setIndex((current) => current + 1);
      }}
    />
  );
}
