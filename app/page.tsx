import { Suspense } from "react";
import { cookies } from "next/headers";
import { EngagementPanel } from "@/components/engagement-panel";
import { GuideBanners } from "@/components/guide-banners";
import {
  HomeCalendar,
  HomeCalendarFallback,
  HomeFreezeFallback,
  HomeGraphFallback,
  HomeHealth,
  HomeHealthFallback,
  HomeMonthTrend,
} from "@/components/home-sections";
import { AddToHomeButton } from "@/components/add-to-home-button";
import { SiteFooter } from "@/components/site-footer";
import { LandingPage } from "@/components/landing-page";
import {
  WEEK_START_COOKIE,
  parseMonthParam,
  parseWeekStart,
  tokyoToday,
} from "@/lib/calendar";
import { logHomeTiming } from "@/lib/home-timing";
import { pageMetadata, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/site";
import { getAuthUserId } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export async function generateMetadata() {
  const userId = await getAuthUserId();
  if (!userId) {
    return pageMetadata({
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      path: "/",
      index: true,
      absoluteTitle: true,
    });
  }
  return {
    robots: { index: false, follow: false },
  };
}

type HomeSearchParams = Promise<{
  month?: string;
  login?: string;
  claim?: string;
  error?: string;
}>;

export default async function Home({
  searchParams,
}: {
  searchParams: HomeSearchParams;
}) {
  const authStartedAt = Date.now();
  const params = await searchParams;
  const userId = await getAuthUserId();
  logHomeTiming("auth", authStartedAt);
  if (!userId) {
    if (params.login === "error" || params.error === "link") {
      redirect("/login?error=link");
    }
    return <LandingPage />;
  }

  const today = tokyoToday();
  const month = parseMonthParam(params.month, today);
  const store = await cookies();
  const weekStartsOn = parseWeekStart(store.get(WEEK_START_COOKIE)?.value);

  return (
    <div className="flex flex-1 flex-col items-center bg-[#E6D9C8] px-4 py-10 font-sans sm:px-6">
      <main className="flex w-full max-w-4xl flex-col gap-8 lg:max-w-[76rem] lg:flex-row lg:items-start">
        <div className="flex min-w-0 w-full flex-1 flex-col gap-8">
          {params.claim === "error" ? (
            <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
              ログインはできましたが、以前の記録の引き継ぎに失敗しました。
            </p>
          ) : null}
          <Suspense fallback={<HomeCalendarFallback />}>
            <HomeCalendar
              userId={userId}
              year={month.year}
              month={month.month}
              weekStartsOn={weekStartsOn}
              today={today}
            />
          </Suspense>
          <Suspense fallback={<HomeFreezeFallback />}>
            <EngagementPanel surface="home" />
          </Suspense>
          <Suspense fallback={<HomeGraphFallback />}>
            <HomeMonthTrend
              userId={userId}
              year={month.year}
              month={month.month}
              today={today.date}
            />
          </Suspense>
          <Suspense fallback={<HomeHealthFallback />}>
            <HomeHealth userId={userId} />
          </Suspense>
          <GuideBanners idPrefix="home-guide-compact" className="lg:hidden" />
          <SiteFooter />
          <AddToHomeButton />
        </div>
        <aside aria-label="ガイド" className="home-guide-column hidden w-[280px] shrink-0 lg:block">
          <GuideBanners idPrefix="home-guide" />
        </aside>
      </main>
    </div>
  );
}
