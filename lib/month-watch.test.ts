import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isFriedName, isRamenName, isSweetName, monthWatchItems } from "./month-watch";

describe("month watch points", () => {
  it("judges dish names", () => {
    for (const name of ["唐揚げ定食", "ロースかつ丼", "エビフライ", "天ぷらそば"]) assert.ok(isFriedName(name), name);
    for (const name of ["カツオのたたき", "油揚げの味噌汁", "焼き魚"]) assert.ok(!isFriedName(name), name);
    assert.ok(isRamenName("味噌ラーメン"));
    assert.ok(!isRamenName("ざるそば"));
    for (const name of ["メロンパン", "コーラ", "オレンジジュース"]) assert.ok(isSweetName(name), name);
    for (const name of ["ゼロコーラ", "無糖コーヒー", "野菜ジュース", "食パン"]) assert.ok(!isSweetName(name), name);
  });

  it("counts by day and meal period with the thresholds", () => {
    const items = monthWatchItems([
      { recorded_on: "2027-01-01", meal_period: "昼食", name: "唐揚げ", kcal: 500 },
      { recorded_on: "2027-01-01", meal_period: "昼食", name: "コロッケ", kcal: 301 },
      { recorded_on: "2027-01-01", meal_period: "夕食", name: "ラーメン", kcal: 800 },
      { recorded_on: "2027-01-01", meal_period: "間食", name: "ケーキ", kcal: 300 },
      { recorded_on: "2027-01-02", meal_period: "間食", name: "りんご", kcal: 299 },
    ]);
    assert.deepEqual(items.map((item) => item.count), [1, 1, 0, 1, 1]);
  });
});
