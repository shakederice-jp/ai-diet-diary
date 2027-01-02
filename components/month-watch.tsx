import type { WatchItem } from "@/lib/month-watch";

/** 目盛りは5回ごとに15回まで。15回を超えても伸びるように右側に余白を持たせる。 */
const TICKS = [0, 5, 10, 15] as const;
const BASE_MAX = 17;

/** 棒は区間で塗り分ける。5回を超えた分は赤、10回を超えた分は紫。 */
const ZONES = [
  { from: 0, to: 5, color: "#F27A1A" },
  { from: 5, to: 10, color: "#DC2626" },
  { from: 10, to: Number.POSITIVE_INFINITY, color: "#B40068" },
] as const;

/** 回数を横向きの棒で見せる。 */
export function MonthWatch({ items, title }: { items: WatchItem[]; title: string }) {
  const max = Math.max(BASE_MAX, ...items.map((item) => item.count));
  const left = (value: number) => `${(value / max) * 100}%`;
  return (
    <section className="mt-4 rounded-2xl bg-[#E7DCC8] p-4">
      <h2 className="text-sm font-medium text-zinc-950">{title}</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id}>
            <p className="flex items-baseline justify-between gap-3 text-sm text-zinc-800">
              <span>{item.label}</span>
              <span className="shrink-0 font-mono text-base font-bold tabular-nums text-zinc-950">{item.count}回</span>
            </p>
            <div className="relative mt-1 h-4 bg-[#FBF6EE]" aria-hidden="true">
              {ZONES.filter((zone) => item.count > zone.from).map((zone) => (
                <div
                  key={zone.from}
                  className="absolute inset-y-0"
                  style={{
                    left: left(zone.from),
                    width: left(Math.min(item.count, zone.to) - zone.from),
                    backgroundColor: zone.color,
                  }}
                />
              ))}
              {TICKS.map((tick) => (
                <div key={tick} className="absolute inset-y-0 w-px bg-[#8A7360]/60" style={{ left: left(tick) }} />
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div className="relative mt-1 h-4 text-[11px] leading-4 text-[#6B4A32]" aria-hidden="true">
        {TICKS.map((tick) => (
          <span
            key={tick}
            className={`absolute whitespace-nowrap ${tick === 0 ? "" : "-translate-x-1/2"}`}
            style={{ left: left(tick) }}
          >
            {tick}回
          </span>
        ))}
      </div>
      <p className="mt-3 flex gap-1 text-xs leading-5 text-zinc-600">
        <span aria-hidden="true">＊</span>
        <span>上の3つは料理名から数えた目安です。名前の書き方によっては数えないことがあります。</span>
      </p>
    </section>
  );
}
