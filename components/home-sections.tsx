import { headers } from "next/headers";
import { after } from "next/server";
import { InstantLink } from "@/components/instant-link";
import { navSecondary } from "@/components/nav-styles";
import { MonthCalendar } from "@/components/month-calendar";
import { TrendChartSwitch } from "@/components/trend-chart-switch";
import { TREND_CHART_HEIGHT } from "@/components/month-trend-chart";
import {
  buildMonthCalendar,
  formatMonthParam,
  type WeekStart,
} from "@/lib/calendar";
import { DEFAULT_WEEKLY_KCAL_GOAL } from "@/lib/goals";
import {
  loadHomeGoal,
  loadHomeMonthMeals,
  loadHomeMonthSteps,
  loadHomeMonthWeights,
  loadHomeWeightAxis,
  loadHomeWeightExtent,
} from "@/lib/home-data";
import { logHomeTiming } from "@/lib/home-timing";
import { buildMonthTrend, sharedWeightScale } from "@/lib/month-trend";
import { getHealthPlanetToken } from "@/lib/supabase/admin";
import { type StoredCalorieGoal } from "@/lib/user-settings";
import { syncHealthPlanetWeights } from "@/lib/weight-sync";

const FRESH_SYNC_MS = 15 * 60 * 1000;

function weightSyncIsDue(syncedAtIso: string | null) {
  const syncedAt = syncedAtIso ? new Date(syncedAtIso).getTime() : 0;
  return !(Number.isFinite(syncedAt) && Date.now() - syncedAt < FRESH_SYNC_MS);
}

function weeklyGoalFromStored(goal: StoredCalorieGoal | null) {
  if (!goal || goal.weeklyKcal <= 0) {
    return DEFAULT_WEEKLY_KCAL_GOAL;
  }
  return goal.weeklyKcal;
}

async function requestOrigin() {
  const headerList = await headers();
  const host = (headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "")
    .split(",")[0]
    .trim();
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  if (!host) {
    return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  }
  return `${proto}://${host}`;
}

export function HomeCalendarFallback() {
  return (
    <div
      className="h-80 animate-pulse rounded-3xl bg-[#F3EBDD]"
      aria-busy="true"
      aria-label="カレンダーを読み込んでいます"
    />
  );
}

export function HomeFreezeFallback() {
  return (
    <div
      className="min-h-[8.5rem] animate-pulse rounded-2xl bg-[#F3EBDD]"
      aria-busy="true"
      aria-label="フリーズの確認を読み込んでいます"
    />
  );
}

export function HomeGraphFallback() {
  return (
    <section
      className="w-full rounded-3xl bg-[#F3EBDD] p-3 shadow-sm sm:p-6"
      aria-busy="true"
      aria-label="グラフを読み込んでいます"
    >
      <h2 className="text-sm font-medium text-[#F5821F]">体重とカロリー</h2>
      <p className="mt-1 text-[11px] leading-4 text-[#8A7360]">上段 体重（kg） / 下段 摂取カロリー</p>
      <div className="mt-2" style={{ height: TREND_CHART_HEIGHT }} />
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="min-h-11 rounded-full bg-[#E7DCC8]" />
        <div className="min-h-11 rounded-full bg-[#E7DCC8]" />
        <div className="min-h-11 rounded-full bg-[#E7DCC8]" />
      </div>
      <div className="mt-2 min-h-11" />
    </section>
  );
}

export function HomeHealthFallback() {
  return (
    <div
      className="min-h-[52px] animate-pulse rounded-full bg-[#F3EBDD]"
      aria-busy="true"
      aria-label="体重の自動取り込みを確認しています"
    />
  );
}

export async function HomeCalendar({
  userId,
  year,
  month,
  weekStartsOn,
  today,
}: {
  userId: string;
  year: number;
  month: number;
  weekStartsOn: WeekStart;
  today: { year: number; month: number; date: string };
}) {
  const startedAt = Date.now();
  const [goal, calorieRecords, stepRecords] = await Promise.all([
    loadHomeGoal(userId),
    loadHomeMonthMeals(userId, year, month),
    loadHomeMonthSteps(userId, year, month),
  ]);
  const calendar = buildMonthCalendar({
    year,
    month,
    weekStartsOn,
    records: calorieRecords,
    steps: stepRecords,
    today,
  });
  logHomeTiming("calendar", startedAt);

  return (
    <div className="flex w-full flex-col gap-8">
      <MonthCalendar
        model={calendar}
        weeklyGoal={weeklyGoalFromStored(goal)}
        today={today}
      />
      <div className="flex flex-col gap-2">
        <InstantLink href="/input-guide" className="flex h-10 w-full items-center justify-center whitespace-nowrap rounded-full bg-[#F27A1A] text-sm font-medium text-white">
          初めての方へ（入力の仕方はこちら）→
        </InstantLink>
        <InstantLink
          href={`/months/${formatMonthParam(year, month)}`}
          className="flex h-10 w-full items-center justify-center whitespace-nowrap rounded-full bg-[#F27A1A] text-sm font-medium text-white"
        >
          この月のまとめを見る →
        </InstantLink>
      </div>
    </div>
  );
}

export async function HomeMonthTrend({
  userId,
  year,
  month,
  today,
}: {
  userId: string;
  year: number;
  month: number;
  today: string;
}) {
  const startedAt = Date.now();
  const [goal, calories, weights, axis, extent] = await Promise.all([
    loadHomeGoal(userId),
    loadHomeMonthMeals(userId, year, month),
    loadHomeMonthWeights(userId, year, month),
    loadHomeWeightAxis(userId),
    loadHomeWeightExtent(userId),
  ]);
  const weightScale = sharedWeightScale(extent, axis);
  const model = buildMonthTrend({
    year,
    month,
    calories,
    weights,
    goal: goal
      ? {
          currentWeightKg: goal.currentWeightKg,
          targetWeightKg: goal.targetWeightKg,
          weeklyKcal: goal.weeklyKcal,
        }
      : null,
    today,
    axis,
    ...(weightScale ? { weightScale } : {}),
  });
  logHomeTiming("graph", startedAt);
  return (
    <>
      <TrendChartSwitch model={model} />
      <InstantLink href="/mypage#weight-axis" className="inline-flex min-h-11 items-center text-sm text-[#F5821F]">
        縦軸の範囲を変える →
      </InstantLink>
    </>
  );
}

export async function HomeHealth({ userId }: { userId: string }) {
  const startedAt = Date.now();
  const configured = Boolean(
    process.env.HEALTHPLANET_CLIENT_ID &&
      process.env.HEALTHPLANET_CLIENT_SECRET &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  let connected = false;

  if (configured) {
    try {
      const stored = await getHealthPlanetToken(userId);
      connected = Boolean(stored);
      if (stored) {
        if (weightSyncIsDue(stored.weight_synced_at)) {
          const origin = await requestOrigin();
          after(() => syncHealthPlanetWeights(userId, origin).catch(() => undefined));
        }
      }
    } catch {
      connected = true;
    }
  }

  logHomeTiming("health", startedAt);

  if (connected) {
    return null;
  }

  return (
    <InstantLink href="/mypage" className={navSecondary}>
      体重の自動取り込みを設定する
    </InstantLink>
  );
}
