import type { ChartAnalysis } from "../../application/ports/llm-analyzer.port.ts";

type AnalysisJson = {
  verdict?: string;
  direction?: string;
  score?: number;
  summary?: string;
  mainRisk?: string;
  entry?: number | null;
  sl?: number | null;
  tp?: number | null;
  points?: Array<{ id?: number; ok?: boolean; why?: string }>;
};

function isDirection(value: unknown): value is ChartAnalysis["direction"] {
  return value === "long" || value === "short" || value === "neutral";
}

function isVerdict(value: unknown): value is ChartAnalysis["verdict"] {
  return value === "enter" || value === "skip" || value === "wait";
}

export function parseChartAnalysis(text: string, source: string): ChartAnalysis {
  let parsed: AnalysisJson;
  try {
    parsed = JSON.parse(extractJson(text)) as AnalysisJson;
  } catch {
    throw new Error(`${source}: invalid json`);
  }

  const direction = parsed.direction;
  const verdict = parsed.verdict;
  if (typeof parsed.summary !== "string" || parsed.summary.trim() === "") {
    throw new Error(`${source}: empty summary`);
  }
  if (!isDirection(direction)) {
    throw new Error(`${source}: invalid direction`);
  }
  if (!isVerdict(verdict)) {
    throw new Error(`${source}: invalid verdict`);
  }
  if (typeof parsed.score !== "number" || parsed.score < 0 || parsed.score > 5) {
    throw new Error(`${source}: invalid score`);
  }
  if (typeof parsed.mainRisk !== "string" || parsed.mainRisk.trim() === "") {
    throw new Error(`${source}: empty mainRisk`);
  }

  const points = (parsed.points ?? []).map((point) => {
    if (
      typeof point.id !== "number" ||
      typeof point.ok !== "boolean" ||
      typeof point.why !== "string" ||
      point.why.trim() === ""
    ) {
      throw new Error(`${source}: invalid checklist point`);
    }

    return { id: point.id, ok: point.ok, why: point.why.trim() };
  });
  if (points.length !== 5) {
    throw new Error(`${source}: expected 5 checklist points`);
  }

  const verdictLabel =
    verdict === "enter" ? "ВХОДИТЬ" : verdict === "wait" ? "ЖДАТЬ ПОДТВЕРЖДЕНИЯ" : "ПРОПУСТИТЬ";

  return {
    direction,
    verdict,
    score: parsed.score,
    points,
    mainRisk: parsed.mainRisk.trim(),
    levels: {
      entry: nullableNumber(parsed.entry),
      sl: nullableNumber(parsed.sl),
      tp: nullableNumber(parsed.tp),
    },
    summary: `${verdictLabel} · ${direction} · ${parsed.score}/5\n${parsed.summary.trim()}\nРиск: ${parsed.mainRisk.trim()}`,
  };
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  return fenced?.[1]?.trim() ?? trimmed;
}

function nullableNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
