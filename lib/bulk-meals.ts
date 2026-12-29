import { parseManualKcal } from "./manual-kcal";

export const BULK_MEAL_LINE_LIMIT = 30;
export const BULK_MEAL_LINE_MAX_LENGTH = 100;
export const MANUAL_KCAL_ERROR = "カロリーは0〜10000の整数で入力してください。";

export type DraftMealRow = {
  key: string;
  name: string;
  kcal: string;
  favoriteId?: string | null;
  saveUsual?: boolean;
};

export type BulkKcalLine = {
  name: string;
  manualKcal: number | null;
  /** 確認画面で、AIの推定値のまま登録する行。 */
  fromEstimate?: boolean;
};

export function normalizeBulkLine(line: string) {
  return line.trim().replace(/\s+/g, " ");
}

export function parseBulkLines(text: string) {
  return text
    .split(/\r?\n/)
    .map(normalizeBulkLine)
    .filter((line) => line.length > 0);
}

export function appendVoiceLine(current: string, addition: string) {
  const next = normalizeBulkLine(addition);
  if (!next) {
    return current;
  }
  if (!current.trim()) {
    return next;
  }
  return `${current.replace(/\s+$/, "")}\n${next}`;
}

export function bulkLineProblem(lines: string[]) {
  if (lines.length === 0) {
    return "料理名を入力してください。";
  }
  if (lines.length > BULK_MEAL_LINE_LIMIT) {
    return "一度に登録できるのは30品までです。分けて登録してください。";
  }
  if (lines.some((line) => line.length > BULK_MEAL_LINE_MAX_LENGTH)) {
    return "1行は100文字までです。";
  }
  return null;
}

export function blankMealRow(key: string): DraftMealRow {
  return { key, name: "", kcal: "", saveUsual: false };
}

export function draftRowName(row: DraftMealRow) {
  return normalizeBulkLine(row.name);
}

export function namedDraftCount(rows: DraftMealRow[]) {
  return rows.filter((row) => draftRowName(row).length > 0).length;
}

export function pastedMealNames(text: string) {
  if (!/[\r\n]/.test(text)) {
    return null;
  }
  return parseBulkLines(text);
}

export function applyMultilinePaste(input: {
  rows: DraftMealRow[];
  index: number;
  lines: string[];
  namedElsewhere: number;
  keys: string[];
}): { rows: DraftMealRow[]; focusKey: string } {
  const current = input.rows[input.index];
  if (!current || input.lines.length === 0) {
    return { rows: input.rows, focusKey: current?.key ?? "" };
  }
  const before = input.rows.slice(0, input.index);
  const after = input.rows.slice(input.index + 1);
  const room = BULK_MEAL_LINE_LIMIT - input.namedElsewhere - namedDraftCount(before) - namedDraftCount(after);
  const accepted = room > 0 ? input.lines.slice(0, room) : [];
  if (accepted.length === 0) {
    return { rows: input.rows, focusKey: current.key };
  }
  const [first, ...rest] = accepted;
  const inserted: DraftMealRow[] = [
    { ...current, name: first ?? "" },
    ...rest.map((name, offset) => ({
      key: input.keys[offset] ?? `${current.key}-paste-${offset}`,
      name,
      kcal: "",
    })),
  ];
  return {
    rows: [...before, ...inserted, ...after],
    focusKey: inserted[inserted.length - 1]?.key ?? current.key,
  };
}

export function insertRowBelow(rows: DraftMealRow[], index: number, key: string) {
  const last = rows[rows.length - 1];
  if (!last || draftRowName(last).length === 0) {
    return null;
  }
  const next = rows.slice();
  next.splice(index + 1, 0, blankMealRow(key));
  return next;
}

export function appendDraftRow(rows: DraftMealRow[], key: string) {
  if (rows.length >= BULK_MEAL_LINE_LIMIT) {
    return rows;
  }
  return [...rows, blankMealRow(key)];
}

export function removeDraftRow(rows: DraftMealRow[], key: string, blankKey: string) {
  const next = rows.filter((row) => row.key !== key);
  if (next.length === 0) {
    return [blankMealRow(blankKey)];
  }
  return next;
}

export function placeVoiceName(rows: DraftMealRow[], addition: string, key: string) {
  const name = normalizeBulkLine(addition);
  if (!name) {
    return rows;
  }
  const emptyIndex = rows.findIndex((row) => draftRowName(row).length === 0);
  if (emptyIndex >= 0) {
    return rows.map((row, index) => (index === emptyIndex ? { ...row, name } : row));
  }
  if (rows.length >= BULK_MEAL_LINE_LIMIT) {
    return rows;
  }
  return [...rows, { key, name, kcal: "" }];
}

export function draftKcalProblem(kcal: string) {
  return readDraftKcal(kcal).ok ? null : MANUAL_KCAL_ERROR;
}

export function readDraftKcal(kcal: string): { ok: true; kcal: number | null } | { ok: false } {
  const trimmed = kcal.trim();
  if (!trimmed) {
    return { ok: true, kcal: null };
  }
  const parsed = parseManualKcal(trimmed);
  if (parsed === null) {
    return { ok: false };
  }
  return { ok: true, kcal: parsed };
}

export async function fillBulkEstimates<T extends BulkKcalLine>(
  lines: T[],
  estimate: (names: string[]) => Promise<Array<number | null>>,
): Promise<Array<T & { kcal: number | null; kcalSource: "manual" | "ai" }>> {
  const names = lines.filter((line) => line.manualKcal === null).map((line) => line.name);
  const estimates = names.length === 0 ? [] : await estimate(names);
  let cursor = 0;
  return lines.map((line) => {
    if (line.manualKcal !== null) {
      const kcalSource: "manual" | "ai" = line.fromEstimate ? "ai" : "manual";
      return { ...line, kcal: line.manualKcal, kcalSource };
    }
    const kcal = estimates[cursor] ?? null;
    cursor += 1;
    return { ...line, kcal, kcalSource: "ai" as const };
  });
}

export function speechInputAvailable(input: {
  hasApi: boolean;
  ios: boolean;
  standalone: boolean;
}) {
  if (!input.hasApi) {
    return false;
  }
  if (input.ios && input.standalone) {
    return false;
  }
  return true;
}

export type RiceSize = "large" | "regular" | "small";

export const RICE_SIZES: ReadonlyArray<{ id: RiceSize; label: string }> = [
  { id: "large", label: "大盛り" },
  { id: "regular", label: "ふつう" },
  { id: "small", label: "小盛り" },
];

export type DishEstimate = {
  kcal: number | null;
  /** ご飯の量を選べる料理だけ入る。 */
  rice: Record<RiceSize, number> | null;
};

function estimatedKcal(value: unknown) {
  const kcal = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isInteger(kcal) && kcal >= 1 && kcal <= 9999 ? kcal : null;
}

export function parseDishEstimates(text: string, count: number): DishEstimate[] {
  const none = (): DishEstimate[] => Array.from({ length: count }, () => ({ kcal: null, rice: null }));
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) {
    return none();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return none();
  }
  if (!Array.isArray(parsed)) {
    return none();
  }
  return Array.from({ length: count }, (_, index) => {
    const value: unknown = parsed[index];
    if (!value || typeof value !== "object") {
      return { kcal: estimatedKcal(value), rice: null };
    }
    const item = value as { kcal?: unknown; large?: unknown; small?: unknown };
    const kcal = estimatedKcal(item.kcal);
    const large = estimatedKcal(item.large);
    const small = estimatedKcal(item.small);
    const rice =
      kcal !== null && large !== null && small !== null && large > kcal && small < kcal
        ? { large, regular: kcal, small }
        : null;
    return { kcal, rice };
  });
}
