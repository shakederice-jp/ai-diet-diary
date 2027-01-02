import { AppBrand } from "@/components/app-brand";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { InstantLink } from "@/components/instant-link";
import { SiteFooter } from "@/components/site-footer";
import { APP_NAME } from "@/lib/app-title";
import { APP_DISCLAIMER, pageMetadata } from "@/lib/site";

const TITLE = "入力の仕方";

export const metadata = pageMetadata({
  title: "食事の入力の仕方｜手入力とAI推定｜メモレバ",
  description: "メモレバの食事入力の手順です。カロリーを手入力する方法とAIに推定してもらう方法を説明します。",
  path: "/input-guide",
  index: true,
  absoluteTitle: true,
});

const PATTERNS = [
  {
    heading: "空欄にする → AIが記載",
    body: "料理名だけを入れて「登録」を押します。AIがおよそのカロリーを入れた確認画面が出ます。",
  },
  {
    heading: "数字を入れる → 手入力",
    body: "料理名とカロリーを入れて「登録」を押します。確認画面は出ずに入れた数字で保存します。",
  },
] as const;

type Step = { text: string; note?: string };
type Section = { heading: string; steps?: readonly Step[]; notes?: readonly string[] };

/** 順番のある操作は steps（オレンジの丸に白抜き数字）、注意点は note / notes（＊）に書く。 */
const SECTIONS: readonly Section[] = [
  {
    heading: "入力の手順",
    steps: [
      { text: "カレンダーで記録したい日を押します。" },
      {
        text: "朝食・昼食・夕食などの欄に料理名を入れます。",
        note: "欄がない時間帯は「昼食も入力する」などを押すと出ます。",
      },
      { text: "カロリーがわかるときはkcalの欄に数字を入れます。わからないときは空欄のままにします。" },
      { text: "下の「登録」を押します。", note: "複数の欄をまとめて登録できます。" },
    ],
  },
  {
    heading: "AIの数字を直す（確認画面）",
    steps: [
      { text: "AIが入れたカロリーを確かめます。" },
      {
        text: "ご飯ものは「大盛り・ふつう・小盛り」を選びます。",
        note: "定食や丼などで表示される場合があります。選ぶと数字が変わります。",
      },
      { text: "違うと感じたら数字を書き換えます。", note: "ご飯のサイズは書き換える前に選んでください。" },
      { text: "「この内容で登録」を押すと保存します。", note: "料理名を直したいときは「入力に戻る」を押します。" },
    ],
  },
  {
    heading: "記録の見分け方",
    notes: [
      "AIの数字のまま登録すると「AI推定」と出ます。",
      "自分で入れた数字や書き換えた数字は「手入力」と出ます。",
      "登録したあとも「修正する」から料理名やカロリーを直せます。",
    ],
  },
  {
    heading: "知っておくと便利なこと",
    notes: [
      "パッケージやお店の表示がわかるときは手入力が向いています。",
      "AIの数字は料理名から考えた目安です。実際の量や作り方で変わります。",
      "よく食べる品は「いつものメニュー」に残すと次から押すだけで入力できます。",
    ],
  },
];

function Note({ text }: { text: string }) {
  return (
    <p className="flex gap-1 text-sm leading-6 text-zinc-600">
      <span aria-hidden="true">＊</span>
      <span className="min-w-0">{text}</span>
    </p>
  );
}

export default function InputGuidePage() {
  return (
    <div className="flex flex-1 flex-col items-center bg-[#E6D9C8] px-4 py-10 font-sans">
      <main className="w-full max-w-2xl break-words rounded-3xl bg-[#F3EBDD] p-6 shadow-sm sm:p-8">
        <AppBrand size="label" />
        <Breadcrumbs
          items={[
            { label: APP_NAME, href: "/" },
            { label: TITLE, href: "/input-guide" },
          ]}
          className="mt-4"
        />
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">{TITLE}</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-700">
          <span className="inline-block">カロリーの欄は</span>
          <span className="inline-block">空欄でも大丈夫です。</span>
        </p>
        <div className="mt-6 flex flex-col gap-3">
          {PATTERNS.map((pattern) => (
            <section key={pattern.heading} className="rounded-2xl border border-[#E0D2C0] bg-white p-4">
              <h2 className="text-base font-bold text-[#F5821F]">{pattern.heading}</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-800">{pattern.body}</p>
            </section>
          ))}
        </div>
        <div className="mt-8 flex flex-col gap-8">
          {SECTIONS.map((section) => (
            <section key={section.heading}>
              <h2 className="text-base font-medium text-[#F5821F]">{section.heading}</h2>
              {section.steps ? (
                <ol className="mt-3 flex flex-col gap-3">
                  {section.steps.map((step, index) => (
                    <li key={step.text} className="flex gap-2 text-sm leading-6 text-zinc-800">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#F27A1A] text-xs font-bold leading-none text-white"
                      >
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p>{step.text}</p>
                        {step.note ? <Note text={step.note} /> : null}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : null}
              {section.notes ? (
                <div className="mt-3 flex flex-col gap-2 text-zinc-800">
                  {section.notes.map((note) => (
                    <Note key={note} text={note} />
                  ))}
                </div>
              ) : null}
            </section>
          ))}
        </div>
        <InstantLink
          href="/"
          className="mt-10 flex min-h-[52px] items-center justify-center rounded-full bg-[#F27A1A] text-base font-medium text-white"
        >
          カレンダーにもどる
        </InstantLink>
        <InstantLink
          href="/howto"
          className="mt-2 flex min-h-11 items-center justify-center text-sm text-[#F5821F] underline underline-offset-4"
        >
          ほかの使い方を見る
        </InstantLink>
        <p className="mt-10 text-xs leading-5 text-zinc-500">{APP_DISCLAIMER}</p>
        <SiteFooter className="mt-6" />
      </main>
    </div>
  );
}
