import assert from "node:assert/strict";
import { test } from "node:test";
import { parseChartAnalysis } from "../src/infrastructure/llm/parse-chart-analysis.ts";

const valid = {
  verdict: "wait",
  direction: "short",
  score: 3,
  summary: "Sweep is there, 5m has no model.",
  mainRisk: "No confirmation yet.",
  entry: 79600,
  sl: 79800,
  tp: 79000,
  points: [
    { id: 1, ok: true, why: "HTF down" },
    { id: 2, ok: true, why: "Asia BSL swept" },
    { id: 3, ok: true, why: "London window" },
    { id: 4, ok: false, why: "RR unclear" },
    { id: 5, ok: false, why: "No engulfing" },
  ],
};

test("парсит JSON-вердикт", () => {
  const analysis = parseChartAnalysis(JSON.stringify(valid), "test");
  assert.equal(analysis.verdict, "wait");
  assert.equal(analysis.direction, "short");
  assert.equal(analysis.score, 3);
  assert.equal(analysis.summary, "Sweep is there, 5m has no model.");
  assert.equal(analysis.levels.entry, 79600);
  assert.equal(analysis.points.length, 5);
});

test("ломаный JSON — ошибка", () => {
  assert.throws(() => parseChartAnalysis("{", "test"), /invalid json/);
});

test("не 5 пунктов — дописывает пропуски", () => {
  const analysis = parseChartAnalysis(
    JSON.stringify({ ...valid, points: valid.points.slice(0, 4) }),
    "test",
  );
  assert.equal(analysis.points.length, 5);
  assert.equal(analysis.points[4]?.ok, false);
});

test("score строкой и Long — всё равно парсится", () => {
  const analysis = parseChartAnalysis(
    JSON.stringify({ ...valid, score: "4", direction: "Long", verdict: "WAIT" }),
    "test",
  );
  assert.equal(analysis.score, 4);
  assert.equal(analysis.direction, "long");
  assert.equal(analysis.verdict, "wait");
});
