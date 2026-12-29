import { parseDishEstimates } from "@/lib/bulk-meals";
import { getAnthropicApiKey } from "@/lib/env";

const CLAUDE_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-5-5";

type ClaudeResponse = {
  content?: Array<{ type?: string; text?: string }>;
  error?: { message?: string };
};

export function parseKcal(text: string) {
  const match = text.trim().match(/\d{1,5}/);
  if (!match) {
    return null;
  }

  const value = Number(match[0]);
  if (!Number.isInteger(value) || value < 1 || value > 9999) {
    return null;
  }
  return value;
}

export function matchCategory(response: string, names: string[]) {
  const cleaned = response
    .trim()
    .replace(/^["「『]|["」』]$/g, "")
    .trim();
  return (
    names.find((name) => name === cleaned) ??
    names.find((name) => cleaned.includes(name)) ??
    null
  );
}

async function askClaude(prompt: string, maxTokens: number, system?: string) {
  const response = await fetch(CLAUDE_MESSAGES_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": getAnthropicApiKey(),
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: maxTokens,
      // Haiku 5.5 は思考が既定でオンで、思考トークンも max_tokens に含まれる。
      // 短い返答では思考を切り、出力が増えないようにする。
      thinking: { type: "disabled" },
      ...(system ? { system } : {}),
      messages: [{ role: "user", content: prompt }],
    }),
    cache: "no-store",
  });

  const text = await response.text();
  let payload: ClaudeResponse = {};
  try {
    payload = JSON.parse(text) as ClaudeResponse;
  } catch {
    throw new Error(`Claude API failed (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `Claude API failed (${response.status})`);
  }

  return (payload.content ?? [])
    .filter((block) => block.type === "text" && block.text)
    .map((block) => block.text)
    .join("");
}

export async function estimateDishKcal(dishName: string) {
  const text = await askClaude(
    `一般的な日本の料理${dishName}の標準的なカロリーをkcalで1つの数値だけ返してください`,
    32,
  );
  const kcal = parseKcal(text);
  if (kcal === null) {
    throw new Error("カロリーの数値を読み取れませんでした。もう一度記録してください。");
  }
  return kcal;
}

export function parseEstimatedKcalList(text: string, count: number): Array<number | null> {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) {
    return Array.from({ length: count }, () => null);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return Array.from({ length: count }, () => null);
  }
  if (!Array.isArray(parsed)) {
    return Array.from({ length: count }, () => null);
  }
  return Array.from({ length: count }, (_, index) => {
    const value = parsed[index];
    const kcal =
      typeof value === "number"
        ? value
        : typeof value === "string"
          ? Number(value)
          : Number.NaN;
    if (!Number.isInteger(kcal) || kcal < 1 || kcal > 9999) {
      return null;
    }
    return kcal;
  });
}

export async function estimateDishesKcal(dishNames: string[]) {
  if (dishNames.length === 0) {
    return [];
  }
  const numbered = dishNames.map((name, index) => `${index + 1}. ${name}`).join("\n");
  const text = await askClaude(
    `次の料理について、一般的な日本の1人前のカロリーをkcalの整数で推定してください。出力はJSONの配列だけにしてください。入力と同じ個数、同じ順番にしてください。説明は付けないでください。\n${numbered}`,
    Math.min(1024, 80 + dishNames.length * 16),
  );
  return parseEstimatedKcalList(text, dishNames.length);
}

/** 確認画面用。ご飯の量を選べる料理は、大盛り・小盛りの数値も返す。 */
export async function estimateDishesWithRice(dishNames: string[]) {
  if (dishNames.length === 0) {
    return [];
  }
  const numbered = dishNames.map((name, index) => `${index + 1}. ${name}`).join("\n");
  const text = await askClaude(
    `次の料理について、一般的な日本の1人前のカロリーをkcalの整数で推定してください。出力はJSONの配列だけにしてください。入力と同じ個数、同じ順番にしてください。説明は付けないでください。
各要素の形は次のどちらかです。
・ご飯（白米など）が付く定食、丼、カレー、チャーハン、ご飯そのものなど、ご飯の量を選べる料理: {"kcal":ご飯ふつう盛りの値,"large":ご飯大盛りの値,"small":ご飯小盛りの値}
・それ以外の料理、または料理名にご飯の量（大盛り、小盛り、〇gなど）がすでに書かれている場合: 数値だけ
料理:
${numbered}`,
    Math.min(2048, 120 + dishNames.length * 48),
  );
  return parseDishEstimates(text, dishNames.length);
}

export async function generateAdvisorComment(prompt: string, maxTokens = 400) {
  const text = (await askClaude(prompt, maxTokens))
    .replace(/^(?:#+\s.*\n+)+/, "")
    .trim();
  if (!text) {
    throw new Error("コメントを読み取れませんでした。");
  }
  return text.slice(0, 500);
}

export async function completeClaudeText(input: {
  system: string;
  prompt: string;
  maxTokens: number;
}) {
  const text = (await askClaude(input.prompt, input.maxTokens, input.system)).trim();
  if (!text) {
    throw new Error("Claude returned an empty response");
  }
  return text;
}

export async function classifyDishCategory(dishName: string, categoryNames: string[]) {
  if (categoryNames.length === 0) {
    return null;
  }

  const text = await askClaude(
    `次の料理を、指定したカテゴリー名のいずれか1つだけに分類してください。カテゴリー名以外は返さないでください。\nカテゴリー: ${categoryNames.join("、")}\n料理: ${dishName}`,
    32,
  );
  return matchCategory(text, categoryNames);
}
