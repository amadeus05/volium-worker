import type { ChartPack } from "../ports/chart-pack.ts";
import type { ChartAnalysis } from "../ports/llm-analyzer.port.ts";

const MIN_RR = 2;
const CHASE_PCT = 0.0005;

export function riskReward(
  direction: ChartAnalysis["direction"],
  entry: number,
  sl: number,
  tp: number,
): number | null {
  if (direction === "long") {
    const risk = entry - sl;
    const reward = tp - entry;
    return risk > 0 && reward > 0 ? reward / risk : null;
  }
  if (direction === "short") {
    const risk = sl - entry;
    const reward = entry - tp;
    return risk > 0 && reward > 0 ? reward / risk : null;
  }
  return null;
}

/** В видео: если RR < 1:2 — двигают только вход. entry = (tp + 2·sl) / 3 для лонга. */
export function entryForOneToTwo(
  direction: ChartAnalysis["direction"],
  sl: number,
  tp: number,
): number | null {
  if (direction === "long" && tp > sl) {
    return (tp + 2 * sl) / 3;
  }
  if (direction === "short" && sl > tp) {
    return (tp + 2 * sl) / 3;
  }
  return null;
}

function isSamePrint(entry: number, lastPrice: number): boolean {
  return Math.abs(entry - lastPrice) <= Math.max(1, lastPrice * 0.00002);
}

export function isWorseThanLimit(
  direction: ChartAnalysis["direction"],
  lastPrice: number,
  limit: number,
): boolean {
  if (direction === "long") {
    return lastPrice > limit * (1 + CHASE_PCT);
  }
  if (direction === "short") {
    return lastPrice < limit * (1 - CHASE_PCT);
  }
  return false;
}

export function enforceChartAnalysis(analysis: ChartAnalysis, pack: ChartPack): ChartAnalysis {
  const sl = analysis.levels.sl;
  const tp = analysis.levels.tp;
  const required = sl != null && tp != null ? entryForOneToTwo(analysis.direction, sl, tp) : null;
  const entry = pickEntry(analysis.direction, analysis.levels.entry, required);
  const rr = entry != null && sl != null && tp != null ? riskReward(analysis.direction, entry, sl, tp) : null;
  const chasePrint =
    analysis.levels.entry != null &&
    pack.lastPrice != null &&
    isSamePrint(analysis.levels.entry, pack.lastPrice);
  const mustWaitFill =
    (entry != null && pack.lastPrice != null && isWorseThanLimit(analysis.direction, pack.lastPrice, entry)) ||
    chasePrint;

  const points = analysis.points.map((point) => {
    if (point.id !== 4) {
      return point;
    }
    if (required == null || rr == null || rr < MIN_RR) {
      return { ...point, ok: false, why: "Need 1:2 by moving only the entry — stop and take stay on the sweep / unswept magnet" };
    }
    if (mustWaitFill) {
      return {
        ...point,
        ok: false,
        why: `Last price is past the 1:2 limit ${roundPrice(entry)} — set the limit and wait; if it does not come back, skip`,
      };
    }
    return point;
  });

  const targetOk = points.find((point) => point.id === 4)?.ok === true;
  const shouldWait = analysis.verdict === "enter" && !targetOk;
  const score = points.filter((point) => point.ok).length;

  return {
    ...analysis,
    points,
    score,
    levels: { entry, sl, tp },
    verdict: shouldWait ? "wait" : analysis.verdict,
    summary: shouldWait ? prependWait(analysis.summary) : analysis.summary,
  };
}

function pickEntry(
  direction: ChartAnalysis["direction"],
  proposed: number | null,
  required: number | null,
): number | null {
  if (required == null) {
    return proposed;
  }
  if (proposed == null) {
    return required;
  }
  if (direction === "long") {
    return Math.min(proposed, required);
  }
  if (direction === "short") {
    return Math.max(proposed, required);
  }
  return required;
}

function prependWait(summary: string): string {
  if (/limit/i.test(summary) && /wait/i.test(summary)) {
    return summary;
  }
  return `Set a limit at the 1:2 entry and wait for the retrace. ${summary}`;
}

function roundPrice(value: number): number {
  return Math.round(value * 10) / 10;
}
