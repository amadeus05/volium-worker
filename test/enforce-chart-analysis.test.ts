import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChartPack } from "../src/application/ports/chart-pack.ts";
import type { ChartAnalysis } from "../src/application/ports/llm-analyzer.port.ts";
import { enforceChartAnalysis } from "../src/application/use-cases/enforce-chart-analysis.ts";

const pack: ChartPack = {
  symbol: "BTCUSDT",
  daily: { requestId: "d", imageUrl: "https://img/1d.png" },
  hourly: { requestId: "h", imageUrl: "https://img/1h.png" },
  fiveMin: { requestId: "m", imageUrl: "https://img/5m.png" },
  lastPrice: 79895.6,
};

test("вход по последней цене — wait и лимит", () => {
  const enforced = enforceChartAnalysis(
    base({
      verdict: "enter",
      score: 5,
      levels: { entry: 79895.6, sl: 79660, tp: 80380 },
    }),
    pack,
  );
  assert.equal(enforced.verdict, "wait");
  assert.equal(enforced.points.find((point) => point.id === 4)?.ok, false);
  assert.match(enforced.summary, /limit/i);
});

test("RR ниже 1:2 — wait", () => {
  const enforced = enforceChartAnalysis(
    base({
      verdict: "enter",
      score: 5,
      levels: { entry: 79700, sl: 79600, tp: 79800 },
    }),
    { ...pack, lastPrice: 80000 },
  );
  assert.equal(enforced.verdict, "wait");
  assert.equal(enforced.points.find((point) => point.id === 4)?.ok, false);
  assert.match(enforced.points.find((point) => point.id === 4)?.why ?? "", /1:2/);
});

test("лимит с RR 1:2 и цена ещё на уровне — enter остаётся", () => {
  const enforced = enforceChartAnalysis(
    base({
      verdict: "enter",
      score: 5,
      levels: { entry: 79680, sl: 79560, tp: 79920 },
    }),
    { ...pack, lastPrice: 79670 },
  );
  assert.equal(enforced.verdict, "enter");
  assert.equal(enforced.points.find((point) => point.id === 4)?.ok, true);
  assert.equal(enforced.levels.entry, 79680);
});

function base(partial: Partial<ChartAnalysis>): ChartAnalysis {
  return {
    verdict: "enter",
    direction: "long",
    score: 5,
    summary: "Clean long.",
    mainRisk: "Resistance.",
    points: [
      { id: 1, ok: true, why: "Trend up" },
      { id: 2, ok: true, why: "SSL swept" },
      { id: 3, ok: true, why: "London" },
      { id: 4, ok: true, why: "RR ok" },
      { id: 5, ok: true, why: "Engulfing" },
    ],
    levels: { entry: null, sl: null, tp: null },
    ...partial,
  };
}
