import { AppBrand } from "@/components/app-brand";
import { GuideLinks } from "@/components/guide-links";
import { SiteFooter } from "@/components/site-footer";
import { GUIDE_PAGES } from "@/lib/guide-links";
import { InstantLink } from "@/components/instant-link";
import { authSubmitClass } from "@/components/auth-styles";
import { APP_NAME, APP_NAME_EN, APP_SUBTITLE } from "@/lib/app-title";
import { JsonLd } from "@/components/json-ld";
import { LANDING_FAQS } from "@/lib/faq";
import { landingGraph } from "@/lib/structured-data";
import {
  APP_DISCLAIMER,
  publicContactEmail,
} from "@/lib/site";

const CATCH = ["食べたものをメモして", "自分のペースで続ける。"] as const;
const SUBLINE = "AIの推定でカロリーを残せる無料の食事記録アプリ";
const INTRO = `${APP_NAME}（${APP_SUBTITLE}）は食事名を入れるとAIがカロリーを推定する無料のダイエット記録アプリです。選んだAIアドバイザーがその日の記録にコメントします。`;

const FEATURES = [
  {
    title: "食事名からカロリーを推定",
    body: "食事名を入れるとAIがカロリーを推定します。推定の数字は確認画面で直してから登録できます。自分で数字を入れることもできます。",
  },
  {
    title: "朝昼晩の各カロリー",
    body: "朝食・昼食・夕食・おやつのカロリーを色分けした棒グラフで見られます。",
  },
  {
    title: "タニタのHealth Planetと連携",
    body: "Health Planetと連携すると体重を自動で取り込めます。",
  },
  {
    title: "カレンダーとグラフ",
    body: "カレンダーと日別・週別・月別のグラフで体重とカロリーの変化を確認できます。",
  },
  {
    title: "5人のAIアドバイザー",
    body: "ツンデレ猫・10年後のあなた・あなたの一番のファン・昔気質の武士・関西のおかんから1人を選べます。その日のページを開くと記録にコメントします。最後はあたたかい一言で締めます。",
  },
  {
    title: "季節に合った自炊メニュー",
    body: "マイページから頼むと直近の食事記録をもとにAIが自炊メニューを提案します。季節に合うカロリー控えめで食べごたえを意識した料理です。",
  },
  {
    title: "1週間単位のカロリーの目安",
    body: "1日の上限の7倍が1週間の目安です。月のまとめで週の合計を振り返れます。",
  },
  {
    title: "連続記録のおやすみ",
    body: "記録できない日があっても月2回までのおやすみで連続記録を守れることがあります。",
  },
] as const;

const textLinkClass =
  "inline-flex min-h-[52px] w-full items-center text-base font-medium text-[#F5821F] underline decoration-[#F5821F]/40 underline-offset-4 hover:text-[#E06E0C]";

export function LandingPage() {
  const email = publicContactEmail();

  return (
    <div className="box-border flex w-full min-w-0 flex-1 flex-col items-center bg-[#E6D9C8] px-4 py-10 font-sans sm:px-6">
      <JsonLd data={landingGraph({ description: INTRO, faqs: LANDING_FAQS })} />
      <main className="w-full min-w-0 max-w-2xl break-words rounded-3xl bg-[#F3EBDD] p-6 shadow-sm sm:p-8">
        <AppBrand heading size="hero" />
        <p className="mt-4 text-lg font-medium leading-7 text-balance text-zinc-800">
          {CATCH.map((part) => (
            <span key={part} className="inline-block">
              {part}
            </span>
          ))}
        </p>
        <p className="mt-2 text-sm leading-6 text-zinc-600">{SUBLINE}</p>
        <p className="mt-6 text-base leading-7 text-zinc-800">
          {INTRO}
        </p>
        <div className="mt-8 flex flex-col gap-1">
          <InstantLink href="/signup" className={authSubmitClass}>
            無料で始める
          </InstantLink>
          <InstantLink href="/login" className={`${textLinkClass} justify-center`}>
            ログイン
          </InstantLink>
          <InstantLink
            href="/howto"
            className="inline-flex min-h-11 items-center self-start gap-1 text-sm text-zinc-600 underline decoration-zinc-400 underline-offset-4 hover:text-[#F5821F]"
          >
            使い方を見る
            <span aria-hidden="true">→</span>
          </InstantLink>
        </div>
        <section className="mt-10" aria-labelledby="features-heading">
          <h2 id="features-heading" className="text-lg font-medium text-[#F5821F]">
            特徴
          </h2>
          <div className="mt-6 flex flex-col gap-6">
            {FEATURES.map((feature) => (
              <section key={feature.title}>
                <h3 className="text-base font-medium text-zinc-950">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-zinc-700">{feature.body}</p>
              </section>
            ))}
          </div>
        </section>
        <InstantLink href="/howto" className={`mt-10 ${textLinkClass} justify-start`}>
          使い方を見る
        </InstantLink>
        <GuideLinks className="mt-1" />
        <section className="mt-10" aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-lg font-medium text-[#F5821F]">
            よくある質問
          </h2>
          <div className="mt-6 flex flex-col gap-6">
            {LANDING_FAQS.map((item) => (
              <section key={item.question}>
                <h3 className="text-base font-medium text-zinc-950">{item.question}</h3>
                <p className="mt-2 text-sm leading-6 text-zinc-700">{item.answer}</p>
              </section>
            ))}
          </div>
        </section>
        <p className="mt-10 text-xs leading-5 text-zinc-500">{APP_DISCLAIMER}</p>
        <footer className="mt-6 border-t border-[#E4D7C6] pt-6">
          <nav aria-label="ガイド" className="mb-4 flex flex-col">
            {GUIDE_PAGES.map((page) => (
              <InstantLink
                key={page.href}
                href={page.href}
                className="inline-flex min-h-11 items-center text-sm text-[#F5821F] underline decoration-[#F5821F]/40 underline-offset-4 hover:text-[#E06E0C]"
              >
                {page.label}
              </InstantLink>
            ))}
          </nav>
          <SiteFooter />
          {email ? (
            <p className="mt-2 text-sm text-zinc-700">
              お問い合わせ:{" "}
              <a
                href={`mailto:${email}`}
                className="text-[#F5821F] underline decoration-[#F5821F]/40 underline-offset-4 hover:text-[#E06E0C]"
              >
                {email}
              </a>
            </p>
          ) : null}
          <p className="mt-4 text-xs text-zinc-400">{APP_NAME_EN}</p>
        </footer>
      </main>
    </div>
  );
}
