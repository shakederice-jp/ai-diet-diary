import { Suspense } from "react";
import { cookies } from "next/headers";
import { signOut } from "@/app/login/actions";
import { InstantLink } from "@/components/instant-link";
import { SiteFooter } from "@/components/site-footer";
import { SubmitButton } from "@/components/submit-button";
import { AddToHomeButton } from "@/components/add-to-home-button";
import { AdvisorPicker } from "@/components/advisor-picker";
import { EngagementPanel } from "@/components/engagement-panel";
import { HealthPlanetSettings } from "@/components/health-planet-settings";
import { FavoriteMenuPanel } from "@/components/favorite-menu-panel";
import { FavoriteSnsForm } from "@/components/favorite-sns-form";
import { WeekStartForm } from "@/components/week-start-form";
import { WeightAxisForm } from "@/components/weight-axis-form";
import { WEEK_START_COOKIE, formatMonthParam, parseWeekStart, tokyoToday } from "@/lib/calendar";
import { formatWeightAxisKg } from "@/lib/weight-axis";
import { navPrimary, navQuiet, navSecondary } from "@/components/nav-styles";
import { ShareCardList } from "@/components/share-card-list";
import { getAdvisorPreference } from "@/lib/advisor-store";
import { ensureDefaultCategories, listFavoriteUsage, listFavorites } from "@/lib/meals";
import { listOwnShareCards } from "@/lib/share-store";
import { redirect } from "next/navigation";
import { GUIDE_LINKS } from "@/lib/guide-links";
import { pageMetadata } from "@/lib/site";
import { getAuthUserId } from "@/lib/supabase/server";
import { getWeightAxis, storageErrorMessage } from "@/lib/user-settings";
import type { AdvisorId } from "@/lib/advisors";

export const metadata = pageMetadata({
  title: "マイページ",
  path: "/mypage",
  index: false,
});

export default async function MyPage({
  searchParams,
}: {
  searchParams: Promise<{ healthplanet?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const userId = await getAuthUserId();
  if (!userId) {
    redirect("/login");
  }
  const store = await cookies();
  const weekStartsOn = parseWeekStart(store.get(WEEK_START_COOKIE)?.value);
  const weightAxis = await loadWeightAxis(userId);

  return (
    <div className="flex flex-1 flex-col items-center bg-[#FFF8F3] px-4 py-10 font-sans">
      <main className="w-full max-w-2xl rounded-3xl bg-[#F3EBDD] p-6 shadow-sm sm:p-8">
        <InstantLink href="/" className={navQuiet}>
          カレンダーに戻る
        </InstantLink>
        <p className="mt-6 text-sm font-medium text-[#F5821F]">マイページ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">設定</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          プロフィールとカロリーの上限をここから開きます。
        </p>
        <InstantLink
          href="/howto"
          className="mt-4 inline-flex min-h-11 items-center gap-1 text-base text-[#F5821F] underline decoration-[#F5821F]/40 underline-offset-4 hover:text-[#E06E0C]"
        >
          このサイトの使い方
          <span aria-hidden="true">→</span>
        </InstantLink>
        <InstantLink
          href={`/months/${formatMonthParam(tokyoToday().year, tokyoToday().month)}`}
          className="mt-2 inline-flex min-h-11 items-center gap-1 text-base text-[#F5821F] underline decoration-[#F5821F]/40 underline-offset-4 hover:text-[#E06E0C]"
        >
          過去の記録・月のまとめ
          <span aria-hidden="true">→</span>
        </InstantLink>
        <div className="mt-6 flex flex-col gap-4 sm:flex-row">
          <InstantLink href="/settings" className={navPrimary}>
            プロフィール
          </InstantLink>
          <InstantLink href="/goals" className={navSecondary}>
            目標設定
          </InstantLink>
        </div>
        <InstantLink
          href="/recipes"
          className="mt-4 flex min-h-[52px] w-full items-center rounded-2xl px-3 text-base text-[#F5821F] underline decoration-[#F5821F]/40 underline-offset-4 hover:bg-[#E7DCC8]"
        >
          自炊メニューを提案してもらう
        </InstantLink>
        {GUIDE_LINKS.filter((link) => link.href !== "/howto").map((link) => (
          <InstantLink
            key={link.href}
            href={link.href}
            className="flex min-h-[52px] w-full items-center rounded-2xl px-3 text-sm text-[#6B4A32] underline decoration-[#C4B39A] underline-offset-4 hover:bg-[#E7DCC8]"
          >
            {link.label}
          </InstantLink>
        ))}
        <div className="mt-6">
          <Suspense
            fallback={<p className="text-sm text-zinc-600">連続記録を読み込んでいます…</p>}
          >
            <EngagementPanel surface="mypage" />
          </Suspense>
        </div>
        <Suspense fallback={<p className="mt-6 text-sm text-zinc-600">アドバイザーを読み込んでいます…</p>}>
          <AdvisorSection userId={userId} />
        </Suspense>
        <Suspense fallback={null}>
          <OwnShareCards userId={userId} />
        </Suspense>
        <WeightAxisForm
          initialMinKg={weightAxis.minKg}
          initialMaxKg={weightAxis.maxKg}
          loadError={weightAxis.loadError}
        />
        <form action={signOut} className="mt-8">
          <SubmitButton
            pendingLabel="ログアウトしています…"
            className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-[#E4D7C6] bg-[#FBF6EE] px-6 text-base font-medium text-zinc-700 hover:bg-[#E7DCC8]"
          >
            ログアウト
          </SubmitButton>
        </form>
        <HealthPlanetSettings userId={userId} status={params.healthplanet} reason={params.reason} />
        <Suspense fallback={<p className="mt-8 text-sm text-zinc-600">いつものメニューを読み込んでいます…</p>}>
          <FavoriteMenus userId={userId} />
        </Suspense>
        <FavoriteSnsForm />
        <WeekStartForm weekStartsOn={weekStartsOn} />
        <AddToHomeButton className="mt-10" />
        <SiteFooter className="mt-10" />
      </main>
    </div>
  );
}

async function loadWeightAxis(userId: string) {
  try {
    const axis = await getWeightAxis(userId);
    return {
      minKg: axis ? formatWeightAxisKg(axis.minKg) : "",
      maxKg: axis ? formatWeightAxisKg(axis.maxKg) : "",
      loadError: null,
    };
  } catch {
    return {
      minKg: "",
      maxKg: "",
      loadError: "縦軸の設定を読み込めませんでした。グラフは自動の範囲のままです。",
    };
  }
}

async function FavoriteMenus({ userId }: { userId: string }) {
  try {
    const categories = await ensureDefaultCategories(userId);
    const favorites = await listFavorites(userId);
    const usage = await listFavoriteUsage(userId, favorites);
    return <FavoriteMenuPanel categories={categories} favorites={favorites} usage={usage} />;
  } catch {
    return (
      <p className="mt-8 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
        いつものメニューを読み込めませんでした。
      </p>
    );
  }
}

async function OwnShareCards({ userId }: { userId: string }) {
  const cards = await loadOwnShareCards(userId);
  if (!cards) {
    return null;
  }
  return <ShareCardList cards={cards} />;
}

async function loadOwnShareCards(userId: string) {
  try {
    return await listOwnShareCards(userId);
  } catch {
    return null;
  }
}

async function AdvisorSection({ userId }: { userId: string }) {
  let advisorId: AdvisorId | null = null;
  let loadError: string | null = null;
  try {
    advisorId = await getAdvisorPreference(userId);
  } catch (error) {
    loadError = storageErrorMessage(error, "アドバイザーを読み込めませんでした。");
  }

  if (loadError) {
    return <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</p>;
  }
  return (
    <div className="mt-6">
      <AdvisorPicker initialId={advisorId} />
    </div>
  );
}
