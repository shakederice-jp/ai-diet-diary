import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MEAL_CHART_BASE_MAX,
  MEAL_CHART_GUIDE_KCAL,
  MEAL_CHART_MARK_KCAL,
  buildMealPeriodChart,
  mealChartBar,
  mealChartScaleMax,
} from "./meal-period-chart";

describe("meal period chart", () => {
  it("keeps 499kcal orange and shorter than the 500 line", () => {
    const bar = mealChartBar(499, MEAL_CHART_BASE_MAX);
    assert.equal(bar.orangeKcal, 499);
    assert.equal(bar.redKcal, 0);
    assert.equal(bar.overMark, false);
    assert.equal(bar.heightRatio, 499 / 1000);
    assert.equal(bar.orangeRatio, 499 / 1000);
    assert.equal(bar.redRatio, 0);
  });

  it("keeps exactly 500kcal orange with no red", () => {
    const bar = mealChartBar(500, MEAL_CHART_BASE_MAX);
    assert.equal(bar.orangeKcal, 500);
    assert.equal(bar.redKcal, 0);
    assert.equal(bar.overMark, false);
    assert.equal(bar.heightRatio, 0.5);
    assert.equal(bar.orangeRatio, 0.5);
    assert.equal(bar.redRatio, 0);
  });

  it("paints only the amount over 500kcal red", () => {
    const bar = mealChartBar(501, MEAL_CHART_BASE_MAX);
    assert.equal(bar.orangeKcal, 500);
    assert.equal(bar.redKcal, 1);
    assert.equal(bar.overMark, true);
    assert.equal(bar.heightRatio, 501 / 1000);
    assert.equal(bar.orangeRatio, 0.5);
    assert.equal(bar.redRatio, 1 / 1000);
  });

  it("widens the shared scale when a bar is 1200kcal", () => {
    const chart = buildMealPeriodChart([
      { mealPeriod: "朝食", kcal: 1200 },
      { mealPeriod: "昼食", kcal: 500 },
      { mealPeriod: "夕食", kcal: 499 },
      { mealPeriod: "間食", kcal: 501 },
    ]);
    assert.equal(chart.scaleMax, 1200);
    assert.equal(chart.markRatio, MEAL_CHART_MARK_KCAL / 1200);
    assert.equal(chart.totalKcal, 2700);
    assert.equal(chart.bars[0]?.label, "朝食");
    assert.equal(chart.bars[3]?.label, "おやつ");
    assert.equal(chart.bars[0]?.heightRatio, 1);
    assert.equal(chart.bars[0]?.orangeKcal, 500);
    assert.equal(chart.bars[0]?.redKcal, 700);
    assert.equal(chart.bars[0]?.orangeRatio, 500 / 1200);
    assert.equal(chart.bars[0]?.redRatio, 700 / 1200);
    assert.equal(chart.bars[0]?.overMark, true);
    assert.equal(chart.bars[1]?.overMark, false);
    assert.equal(chart.bars[1]?.heightRatio, 500 / 1200);
    assert.equal(chart.bars[2]?.overMark, false);
    assert.equal(chart.bars[2]?.heightRatio, 499 / 1200);
    assert.equal(chart.bars[3]?.overMark, true);
    assert.equal(chart.bars[3]?.redKcal, 1);
    assert.equal(mealChartScaleMax(1000), 1000);
    assert.equal(mealChartScaleMax(1001), 1001);
  });

  it("shows 0kcal when a meal has no record", () => {
    const chart = buildMealPeriodChart([{ mealPeriod: "昼食", kcal: 320 }]);
    assert.deepEqual(
      chart.bars.map((bar) => [bar.label, bar.kcal]),
      [
        ["朝食", 0],
        ["昼食", 320],
        ["夕食", 0],
        ["おやつ", 0],
      ],
    );
    assert.equal(chart.scaleMax, 1000);
    assert.equal(chart.totalKcal, 320);
    assert.equal(chart.markRatio, 0.5);
    assert.equal(chart.guideRatio, MEAL_CHART_GUIDE_KCAL / 1000);
  });

  it("keeps the 500kcal red split when a bar is 800kcal", () => {
    const bar = mealChartBar(800, MEAL_CHART_BASE_MAX);
    assert.equal(bar.orangeKcal, 500);
    assert.equal(bar.redKcal, 300);
    assert.equal(bar.overMark, true);
    assert.equal(bar.heightRatio, 0.8);
    const chart = buildMealPeriodChart([{ mealPeriod: "夕食", kcal: 800 }]);
    assert.equal(chart.guideRatio, 0.8);
    assert.equal(chart.bars[2]?.redKcal, 300);
  });
});
