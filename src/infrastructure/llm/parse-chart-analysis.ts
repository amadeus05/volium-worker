import type { ChartAnalysis } from "../../application/ports/llm-analyzer.port.ts";

type AnalysisJson = {
  verdict?: unknown;
  direction?: unknown;
  score?: unknown;
  summary?: unknown;
  mainRisk?: unknown;
  entry?: unknown;
  sl?: unknown;
  tp?: unknown;
  points?: unknown;
};

const FALLBACK_WHY = [
  "Trend not stated",
  "Sweep not stated",
  "Timing not stated",
  "Target not stated",
  "Model not stated",
] as const;

export function parseChartAnalysis(text: string, source: string): ChartAnalysis {
  let parsed: AnalysisJson;
  try {
    parsed = JSON.parse(extractJson(text)) as AnalysisJson;
  } catch {
    throw new Error(`${source}: invalid json`);
  }

  const direction = asDirection(parsed.direction);
  const verdict = asVerdict(parsed.verdict);
  const summary = asText(parsed.summary);
  if (direction == null) {
    throw new Error(`${source}: invalid direction`);
  }
  if (verdict == null) {
    throw new Error(`${source}: invalid verdict`);
  }
  if (summary == null) {
    throw new Error(`${source}: empty summary`);
  }

  const points = asPoints(parsed.points);
  const score = asScore(parsed.score, points);
  const mainRisk = asText(parsed.mainRisk) ?? "Model did not name the main risk.";

  return {
    direction,
    verdict,
    score,
    points,
    mainRisk,
    levels: {
      entry: nullableNumber(parsed.entry),
      sl: nullableNumber(parsed.sl),
      tp: nullableNumber(parsed.tp),
    },
    summary,
  };
}

function asDirection(value: unknown): ChartAnalysis["direction"] | null {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  return raw === "long" || raw === "short" || raw === "neutral" ? raw : null;
}

function asVerdict(value: unknown): ChartAnalysis["verdict"] | null {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  return raw === "enter" || raw === "skip" || raw === "wait" ? raw : null;
}

function asText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  return text === "" ? null : text;
}

function asScore(value: unknown, points: ChartAnalysis["points"]): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(parsed)) {
    return Math.min(5, Math.max(0, Math.round(parsed)));
  }
  return points.filter((point) => point.ok).length;
}

function asPoints(raw: unknown): ChartAnalysis["points"] {
  const rows = Array.isArray(raw) ? raw : [];
  const byId = new Map<number, ChartAnalysis["points"][number]>();
  for (const row of rows) {
    if (row == null || typeof row !== "object") {
      continue;
    }
    const point = row as { id?: unknown; ok?: unknown; why?: unknown };
    const id = Math.round(Number(point.id));
    if (id < 1 || id > 5) {
      continue;
    }
    byId.set(id, {
      id,
      ok: point.ok === true || point.ok === "true",
      why: asText(point.why) ?? FALLBACK_WHY[id - 1],
    });
  }

  return [1, 2, 3, 4, 5].map((id) => byId.get(id) ?? { id, ok: false, why: FALLBACK_WHY[id - 1] });
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1]?.trim() ?? trimmed;
  if (body.startsWith("{") && body.endsWith("}")) {
    return body;
  }
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return body.slice(start, end + 1);
  }
  return body;
}

function nullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
