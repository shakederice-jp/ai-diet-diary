import { Suspense } from "react";
import { AdvisorNote } from "@/components/advisor-note";
import { DiaryCard } from "@/components/diary-card";
import { FavoriteMenuPanel } from "@/components/favorite-menu-panel";
import { MealEntryForm } from "@/components/meal-entry-form";
import { WeeklyLimitCard } from "@/components/weekly-limit-card";
import { StepRecordPanel } from "@/components/step-record-panel";
import { WeightRecordPanel } from "@/components/weight-record-panel";
import { loadAdvisorComment, type AdvisorCommentView } from "@/lib/advisor-comment";
import { tokyoToday, type WeekStart } from "@/lib/calendar";
import { getDiaryEntry, type DiaryEntry } from "@/lib/diary";
import { dailyCalorieGoalFromWeekly, getWeeklyCalorieGoal } from "@/lib/goals";
import { getCalorieGoal } from "@/lib/user-settings";
import { loadDayScreen, type FavoriteMenu, type FavoriteUse, type MenuCategory } from "@/lib/meals";
import { listStepOnDate, type StepDayRecord } from "@/lib/steps";
import { dateTimeLocalOnPageDate, type WeightDayRecord } from "@/lib/weight-format";
import { listWeightsOnDate } from "@/lib/weights";

type ScreenResult =
  | {
      ok: true;
      meals: Awaited<ReturnType<typeof loadDayScreen>>["meals"];
      categories: MenuCategory[];
      favorites: FavoriteMenu[];
      usage: Record<string, FavoriteUse>;
      weekTotal: number;
    }
  | { ok: false; error: string };

function mealErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /meal_records|menu_categories|favorite_menus|meal_period|meal_source|kcal_source/.test(message)
    ? "食事記録のテーブルがありません。マイグレーションを適用してください。"
    : "食事記録を読み込めませんでした。";
}

function weightErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /weight_records/.test(message)
    ? "体重のテーブルがありません。マイグレーションを適用してください。"
    : "体重を読み込めませんでした。";
}

function stepErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /step_records/.test(message)
    ? "歩数のテーブルがありません。マイグレーションを適用してください。"
    : "歩数を読み込めませんでした。";
}

async function DayComment({
  commentPromise,
}: {
  commentPromise: Promise<AdvisorCommentView | null>;
}) {
  const view = await commentPromise;
  if (!view) {
    return null;
  }
  return <AdvisorNote view={view} />;
}

async function DiarySection({ userId, date }: { userId: string; date: string }) {
  const entry = await getDiaryEntry(userId, date).then(
    (value) => ({ entry: value, error: null as string | null }),
    () => ({ entry: null as DiaryEntry | null, error: "日記を読み込めませんでした。" }),
  );
  return (
    <DiaryCard date={date} today={tokyoToday().date} entry={entry.entry} error={entry.error} />
  );
}

export async function DayBody({
  userId,
  date,
  weekStartsOn,
}: {
  userId: string;
  date: string;
  weekStartsOn: WeekStart;
}) {
  const goalPromise = getWeeklyCalorieGoal(userId);
  const storedGoalPromise = getCalorieGoal(userId).catch(() => null);
  const screenPromise: Promise<ScreenResult> = loadDayScreen(userId, date, weekStartsOn).then(
    (screen) => ({ ok: true as const, ...screen }),
    (error: unknown) => ({ ok: false as const, error: mealErrorMessage(error) }),
  );
  const weightsPromise: Promise<{ records: WeightDayRecord[]; error: string | null }> =
    listWeightsOnDate(userId, date).then(
      (records) => ({ records, error: null }),
      (error: unknown) => ({ records: [], error: weightErrorMessage(error) }),
    );
  const stepsPromise: Promise<{ record: StepDayRecord | null; error: string | null }> =
    listStepOnDate(userId, date).then(
      (record) => ({ record, error: null }),
      (error: unknown) => ({ record: null, error: stepErrorMessage(error) }),
    );
  const commentPromise: Promise<AdvisorCommentView | null> = Promise.all([
    screenPromise,
    goalPromise,
  ]).then(async ([screen, goal]) => {
    if (!screen.ok) {
      return null;
    }
    return loadAdvisorComment({
      userId,
      date,
      meals: screen.meals,
      dailyGoal: dailyCalorieGoalFromWeekly(goal),
    });
  });

  const [goal, storedGoal, screen, weights, steps] = await Promise.all([
    goalPromise,
    storedGoalPromise,
    screenPromise,
    weightsPromise,
    stepsPromise,
  ]);
  const weekTotal = screen.ok ? screen.weekTotal : 0;
  const meals = screen.ok ? screen.meals : [];
  const categories = screen.ok ? screen.categories : [];
  const favorites = screen.ok ? screen.favorites : [];
  const usage = screen.ok ? screen.usage : {};
  return (
    <>
      <WeightRecordPanel
        date={date}
        initialMeasuredAt={dateTimeLocalOnPageDate(date)}
        records={weights.records}
        loadError={weights.error}
      />

      <MealEntryForm date={date} meals={meals} dailyLimit={storedGoal?.dailyKcal ?? null} />
      <section className="mt-8 rounded-2xl border border-[#D9CBB8] bg-[#EFE6D8] p-5">
        <WeeklyLimitCard weekTotal={weekTotal} limit={goal} />
      </section>

      {screen.ok ? null : (
        <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{screen.error}</p>
      )}

      <section className="mt-8">
        <h2 className="text-sm font-medium text-[#6B5344] dark:text-zinc-50">この日の記録</h2>
        {screen.ok ? (
          <Suspense
            fallback={
              <p className="mt-4 rounded-2xl border border-[#D9CBB8] bg-[#EFE6D8] px-5 py-4 text-sm text-zinc-600">
                コメントをまとめています…
              </p>
            }
          >
            <DayComment commentPromise={commentPromise} />
          </Suspense>
        ) : null}
        <DiarySection userId={userId} date={date} />
      </section>

      <StepRecordPanel date={date} record={steps.record} loadError={steps.error} />

      {screen.ok ? (
        <FavoriteMenuPanel
          date={date}
          categories={categories}
          favorites={favorites}
          usage={usage}
        />
      ) : null}
    </>
  );
}
