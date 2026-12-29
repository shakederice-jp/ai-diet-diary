"use client";

import { formatKcal, formatKcalAmount } from "@/lib/calendar";
import { buildMealPeriodChart, type MealChartMeal } from "@/lib/meal-period-chart";

const ZONE_COLORS = {
  light: "#FCCB96",
  orange: "#F27A1A",
  red: "#DC2626",
  purple: "#7C3AED",
} as const;
const kcalFigure = "font-mono tabular-nums slashed-zero";
const labelGutter = "w-12 shrink-0";

export function DailyCalorieBand({
  meals,
  dailyLimit,
}: {
  meals: readonly MealChartMeal[];
  dailyLimit: number | null;
}) {
  const chart = buildMealPeriodChart(meals);
  const summary = chart.bars.map((bar) => `${bar.label} ${formatKcal(bar.kcal)}`).join("、");

  return (
    <figure className="mt-6 min-w-0">
      <figcaption className="text-sm font-medium text-zinc-950">朝昼晩の各カロリー</figcaption>
      <p className={`mt-2 text-3xl font-semibold text-[#F27A1A] ${kcalFigure}`}>
        合計 {formatKcalAmount(chart.totalKcal)}kcal
      </p>
      {dailyLimit != null && dailyLimit > 0 ? (
        <p className={`mt-1 text-xs text-zinc-600 ${kcalFigure}`}>1日の上限 {formatKcalAmount(dailyLimit)}kcal</p>
      ) : null}
      <div className="mt-3 flex min-w-0 gap-1">
        <div className={labelGutter} />
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5 sm:gap-3">
          {chart.bars.map((bar) => (
            <p
              key={`${bar.period}-label`}
              className="min-w-0 text-center text-[11px] font-medium leading-4 text-zinc-800 sm:text-sm"
            >
              {bar.label}
            </p>
          ))}
        </div>
        <div className={labelGutter} />
      </div>
      <div className="mt-0.5 flex min-w-0 gap-1">
        <div className={labelGutter} />
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5 sm:gap-3">
          {chart.bars.map((bar) => (
            <p
              key={`${bar.period}-kcal`}
              className={`min-w-0 text-center text-[10px] leading-4 text-zinc-700 sm:text-xs ${kcalFigure}`}
            >
              {formatKcalAmount(bar.kcal)}kcal
            </p>
          ))}
        </div>
        <div className={labelGutter} />
      </div>
      <div
        role="img"
        aria-label={`朝昼晩の各カロリー。合計 ${formatKcal(chart.totalKcal)}。${summary}`}
        className="relative mt-2 flex h-48 min-w-0 gap-1"
      >
        <div className={`relative ${labelGutter}`}>
          <span
            className={`absolute right-0 text-[10px] leading-none text-zinc-600 ${kcalFigure}`}
            style={{ top: `${chart.markRatio * 100}%`, transform: "translateY(-50%)" }}
          >
            500kcal
          </span>
          <span
            className={`absolute right-0 text-[10px] leading-none text-[#7C3AED] ${kcalFigure}`}
            style={{ top: `${chart.overRatio * 100}%`, transform: "translateY(-50%)" }}
          >
            1000kcal
          </span>
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="grid h-full grid-cols-4 gap-1.5 sm:gap-3">
            {chart.bars.map((bar) => (
              <div key={bar.period} className="relative h-full overflow-hidden rounded-md bg-[#FBF6EE]">
                <div
                  className="absolute inset-x-1 top-0 flex flex-col"
                  style={{ height: `${bar.heightRatio * 100}%` }}
                >
                  {bar.segments.map((segment) => (
                    <div
                      key={segment.zone}
                      className="min-h-0 w-full"
                      style={{ flexGrow: segment.kcal, backgroundColor: ZONE_COLORS[segment.zone] }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-zinc-500"
            style={{ top: `${chart.markRatio * 100}%` }}
          />
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dotted border-[#8A5A2B]"
            style={{ top: `${chart.guideRatio * 100}%` }}
          />
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#7C3AED]"
            style={{ top: `${chart.overRatio * 100}%` }}
          />
        </div>
        <div className={`relative ${labelGutter}`}>
          <span
            className={`absolute left-0 text-[10px] leading-none text-[#8A5A2B] ${kcalFigure}`}
            style={{ top: `${chart.guideRatio * 100}%`, transform: "translateY(-50%)" }}
          >
            800kcal
          </span>
        </div>
      </div>
    </figure>
  );
}
