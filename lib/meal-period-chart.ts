import type { MealPeriod } from "@/lib/meal-slot";

/** 1000kcal を超えた分（紫）が見えるように、余白を持たせる。 */
export const MEAL_CHART_BASE_MAX = 1200;
export const MEAL_CHART_OVER_KCAL = 1000;
export const MEAL_CHART_MARK_KCAL = 500;
export const MEAL_CHART_GUIDE_KCAL = 800;

export const MEAL_CHART_COLUMNS = [
  { period: "朝食", label: "朝食" },
  { period: "昼食", label: "昼食" },
  { period: "夕食", label: "夕食" },
  { period: "間食", label: "おやつ" },
] as const;

export type MealChartMeal = {
  kcal: number;
  mealPeriod: MealPeriod;
};

export type MealChartZone = "light" | "orange" | "red" | "purple";

export type MealChartSegment = { zone: MealChartZone; kcal: number };

export type MealChartBar = {
  period: MealPeriod;
  label: string;
  kcal: number;
  segments: MealChartSegment[];
  heightRatio: number;
};

export type MealPeriodChart = {
  bars: MealChartBar[];
  totalKcal: number;
  scaleMax: number;
  markRatio: number;
  guideRatio: number;
  overRatio: number;
};

export function mealPeriodTotals(meals: readonly MealChartMeal[]) {
  const totals: Record<MealPeriod, number> = {
    朝食: 0,
    昼食: 0,
    夕食: 0,
    間食: 0,
  };
  for (const meal of meals) {
    if (!Number.isFinite(meal.kcal) || meal.kcal <= 0) {
      continue;
    }
    totals[meal.mealPeriod] += meal.kcal;
  }
  return totals;
}

export function mealChartScaleMax(peakKcal: number) {
  const peak = Number.isFinite(peakKcal) && peakKcal > 0 ? peakKcal : 0;
  return peak > MEAL_CHART_BASE_MAX ? peak : MEAL_CHART_BASE_MAX;
}

const ZONES: ReadonlyArray<{ zone: MealChartZone; from: number; to: number }> = [
  { zone: "light", from: 0, to: MEAL_CHART_MARK_KCAL },
  { zone: "orange", from: MEAL_CHART_MARK_KCAL, to: MEAL_CHART_GUIDE_KCAL },
  { zone: "red", from: MEAL_CHART_GUIDE_KCAL, to: MEAL_CHART_OVER_KCAL },
  { zone: "purple", from: MEAL_CHART_OVER_KCAL, to: Number.POSITIVE_INFINITY },
];

export function mealChartBar(kcal: number, scaleMax: number): Omit<MealChartBar, "period" | "label"> {
  const safe = Number.isFinite(kcal) && kcal > 0 ? kcal : 0;
  const max = scaleMax > 0 ? scaleMax : MEAL_CHART_BASE_MAX;
  const segments = ZONES.map(({ zone, from, to }) => ({
    zone,
    kcal: Math.max(Math.min(safe, to) - from, 0),
  })).filter((segment) => segment.kcal > 0);
  return { kcal: safe, segments, heightRatio: safe / max };
}

export function buildMealPeriodChart(meals: readonly MealChartMeal[]): MealPeriodChart {
  const totals = mealPeriodTotals(meals);
  const peak = Math.max(...MEAL_CHART_COLUMNS.map((column) => totals[column.period]));
  const scaleMax = mealChartScaleMax(peak);
  const bars = MEAL_CHART_COLUMNS.map((column) => ({
    period: column.period,
    label: column.label,
    ...mealChartBar(totals[column.period], scaleMax),
  }));
  return {
    bars,
    totalKcal: bars.reduce((sum, bar) => sum + bar.kcal, 0),
    scaleMax,
    markRatio: MEAL_CHART_MARK_KCAL / scaleMax,
    guideRatio: MEAL_CHART_GUIDE_KCAL / scaleMax,
    overRatio: MEAL_CHART_OVER_KCAL / scaleMax,
  };
}
