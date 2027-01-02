import type { MealPeriod } from "@/lib/meal-slot";

/** 月のまとめの「気をつけポイント」。料理名は言葉で判定するため、すべては拾えない。 */
export const WATCH_SNACK_KCAL = 300;
export const WATCH_MEAL_OVER_KCAL = 800;

export type WatchMeal = {
  recorded_on: string;
  name: string;
  kcal: number;
  meal_period: MealPeriod;
};

export type WatchItem = { id: "fried" | "ramen" | "sweet" | "snack" | "heavy"; label: string; count: number };

const FRIED = /揚げ|からあげ|唐あげ|から揚|唐揚|カツ|とんかつ|かつ丼|かつカレー|天ぷら|てんぷら|天麩羅|天丼|天重|フライ|コロッケ|ナゲット|春巻|チキン南蛮|ザンギ/;
const FRIED_SKIP = /カツオ|油揚げ|厚揚げ|フライパン/g;
const RAMEN = /ラーメン|らーめん|拉麺|つけ麺|つけめん|まぜそば|油そば|担々麺|担担麺|坦々麺|タンメン|チャーシュー麺|チャーシューメン/;
const SWEET_BREAD = /菓子パン|メロンパン|あんパン|あんぱん|アンパン|クリームパン|ジャムパン|チョコパン|チョココロネ|デニッシュ|シナモンロール|ドーナツ|ドーナッツ|蒸しパン/;
const SWEET_DRINK =
  /ジュース|コーラ|サイダー|クリームソーダ|メロンソーダ|ココア|ミルクティー|キャラメルマキアート|フラペチーノ|レモネード|スポーツドリンク|エナジードリンク|タピオカ|シェイク|スムージー|カルピス|乳酸菌飲料|加糖|微糖/;
/** 甘くない、または甘い飲み物として数えないもの。 */
const DRINK_SKIP = /ゼロ|無糖|ノンシュガー|野菜ジュース|トマトジュース|プロテイン|コーラル/;

export function isFriedName(name: string) {
  return FRIED.test(name.replace(FRIED_SKIP, ""));
}

export function isRamenName(name: string) {
  return RAMEN.test(name);
}

export function isSweetName(name: string) {
  if (SWEET_BREAD.test(name)) {
    return true;
  }
  return SWEET_DRINK.test(name) && !DRINK_SKIP.test(name);
}

/** 1回は「同じ日の同じ時間帯」。同じ食事に唐揚げが2品あっても1回と数える。 */
export function monthWatchItems(meals: readonly WatchMeal[]): WatchItem[] {
  const slots = new Map<string, { period: MealPeriod; kcal: number; names: string[] }>();
  for (const meal of meals) {
    const key = `${meal.recorded_on} ${meal.meal_period}`;
    const slot = slots.get(key) ?? { period: meal.meal_period, kcal: 0, names: [] };
    slot.kcal += meal.kcal;
    slot.names.push(meal.name);
    slots.set(key, slot);
  }
  const all = [...slots.values()];
  const withName = (test: (name: string) => boolean) => all.filter((slot) => slot.names.some(test)).length;
  return [
    { id: "fried", label: "揚げ物", count: withName(isFriedName) },
    { id: "ramen", label: "ラーメン", count: withName(isRamenName) },
    { id: "sweet", label: "甘いパン・甘い飲み物", count: withName(isSweetName) },
    {
      id: "snack",
      label: `${WATCH_SNACK_KCAL}kcal以上のおやつ`,
      count: all.filter((slot) => slot.period === "間食" && slot.kcal >= WATCH_SNACK_KCAL).length,
    },
    {
      id: "heavy",
      label: `1食${WATCH_MEAL_OVER_KCAL}kcal超え`,
      count: all.filter((slot) => slot.period !== "間食" && slot.kcal > WATCH_MEAL_OVER_KCAL).length,
    },
  ];
}
