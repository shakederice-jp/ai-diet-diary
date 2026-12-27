import { cache } from "react";
import { getMealCalorieRecords, type DailyCalorieRecord } from "@/lib/calories";
import { listStepsInMonth } from "@/lib/steps";
import { getCalorieGoal, getWeightAxis, type StoredCalorieGoal } from "@/lib/user-settings";
import { listWeightsInMonth, weightExtent } from "@/lib/weights";

export const loadHomeGoal = cache(async (userId: string): Promise<StoredCalorieGoal | null> => {
  if (!userId || userId === "local") {
    return null;
  }
  try {
    return await getCalorieGoal(userId);
  } catch {
    return null;
  }
});

export const loadHomeMonthMeals = cache(
  async (userId: string, year: number, month: number): Promise<DailyCalorieRecord[]> => {
    try {
      return await getMealCalorieRecords(userId, year, month);
    } catch {
      return [];
    }
  },
);

export const loadHomeMonthSteps = cache(async (userId: string, year: number, month: number) => {
  try {
    return await listStepsInMonth(userId, year, month);
  } catch {
    return [];
  }
});

export const loadHomeMonthWeights = cache(async (userId: string, year: number, month: number) => {
  try {
    return await listWeightsInMonth(userId, year, month);
  } catch {
    return [];
  }
});

export const loadHomeWeightAxis = cache(async (userId: string) => {
  try {
    return await getWeightAxis(userId);
  } catch {
    return null;
  }
});

export const loadHomeWeightExtent = cache(async (userId: string) => {
  try {
    return await weightExtent(userId);
  } catch {
    return null;
  }
});
