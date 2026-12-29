import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MEAL_CHART_BASE_MAX, buildMealPeriodChart, mealChartBar, mealChartScaleMax } from "./meal-period-chart";

const parts = (kcal: number) =>
  mealChartBar(kcal, MEAL_CHART_BASE_MAX).segments.map((segment) => [segment.zone, segment.kcal]);

describe("meal period chart", () => {
  it("splits colors at 500, 800 and 1000kcal", () => {
    assert.deepEqual(parts(500), [["light", 500]]);
    assert.deepEqual(parts(501), [["light", 500], ["orange", 1]]);
    assert.deepEqual(parts(800), [["light", 500], ["orange", 300]]);
    assert.deepEqual(parts(801), [["light", 500], ["orange", 300], ["red", 1]]);
    assert.deepEqual(parts(1000), [["light", 500], ["orange", 300], ["red", 200]]);
    assert.deepEqual(parts(1001), [["light", 500], ["orange", 300], ["red", 200], ["purple", 1]]);
  });

  it("keeps room above 1000kcal and widens when needed", () => {
    assert.equal(mealChartScaleMax(0), 1200);
    assert.equal(mealChartScaleMax(1100), 1200);
    assert.equal(mealChartScaleMax(1600), 1600);
    const chart = buildMealPeriodChart([{ mealPeriod: "昼食", kcal: 320 }]);
    assert.equal(chart.overRatio, 1000 / 1200);
    assert.equal(chart.markRatio, 500 / 1200);
    assert.equal(chart.guideRatio, 800 / 1200);
    assert.equal(chart.totalKcal, 320);
    assert.deepEqual(chart.bars.map((bar) => bar.label), ["朝食", "昼食", "夕食", "おやつ"]);
    assert.equal(chart.bars[1]?.heightRatio, 320 / 1200);
  });
});
