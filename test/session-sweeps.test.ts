import assert from "node:assert/strict";
import { test } from "node:test";
import { DateTime } from "luxon";
import type { Candle } from "../src/application/ports/market-data.port.ts";
import { ChartSessions } from "../src/domain/session/chart-sessions.ts";
import { DetectLiquiditySweeps } from "../src/domain/session/detect-liquidity-sweeps.ts";
import { DetectSessionBoxes } from "../src/domain/session/detect-session-boxes.ts";
import { sessionSweepNotice } from "../src/domain/session/liquidity-sweep.ts";
import { LuxonSessionClock } from "../src/infrastructure/time/luxon-session.clock.ts";

const clock = new LuxonSessionClock();
const boxes = new DetectSessionBoxes(clock);
const sweeps = new DetectLiquiditySweeps();

test("SSL: лой Tokyo первый раз прокалывает London", () => {
  const candles = hours("2026-09-02", {
    "01:00": { high: 77372, low: 76718.48 },
    "03:00": { high: 77792, low: 77314.51 },
    "07:00": { high: 77765.99, low: 77473.84 },
    "09:00": { high: 77049.4, low: 76484.64 },
  });

  const found = detect(candles);
  assert.equal(found.length, 1);
  assert.equal(found[0]?.side, "low");
  assert.equal(found[0]?.fromSession, "Tokyo");
  assert.equal(found[0]?.toSession, "London");
  assert.equal(found[0]?.level, 76718.48);
  assert.equal(found[0]?.sweepBarTime, utc("2026-09-02T09:00:00Z"));
  assert.match(sessionSweepNotice(found[0]!), /SSL · Tokyo → London/);
});

test("BSL: хай Tokyo снимает первая свеча London", () => {
  const candles = hours("2026-09-02", {
    "01:00": { high: 77372, low: 76718 },
    "03:00": { high: 77792, low: 77314 },
    "07:00": { high: 77810, low: 77400 },
  });

  const found = detect(candles);
  assert.equal(found.length, 1);
  assert.equal(found[0]?.side, "high");
  assert.equal(found[0]?.toSession, "London");
  assert.equal(found[0]?.sweepBarTime, utc("2026-09-02T07:00:00Z"));
});

test("3 сентября: фитиль 07:00 UTC снимает хай Азии 77902, тело ниже", () => {
  const candles = hours("2026-09-03", {
    "02:00": { high: 77902, low: 77000 },
    "07:00": { open: 77600, high: 78175, low: 77500, close: 77700 },
  });

  const found = detect(candles);
  assert.equal(found.length, 1);
  assert.equal(found[0]?.fromSession, "Tokyo");
  assert.equal(found[0]?.toSession, "London");
  assert.equal(found[0]?.side, "high");
  assert.equal(found[0]?.level, 77902);
  assert.equal(found[0]?.fromBarTime, utc("2026-09-03T02:00:00Z"));
  assert.equal(found[0]?.sweepBarTime, utc("2026-09-03T07:00:00Z"));
  assert.match(sessionSweepNotice(found[0]!), /BSL · Tokyo → London/);
});

test("повторный прокол того же края не даёт второе снятие", () => {
  const candles = hours("2026-09-02", {
    "01:00": { high: 77372, low: 76718 },
    "03:00": { high: 77792, low: 77314 },
    "09:00": { high: 77000, low: 76400 },
    "10:00": { high: 76800, low: 76200 },
  });

  const found = detect(candles).filter((item) => item.side === "low");
  assert.equal(found.length, 1);
  assert.equal(found[0]?.sweepBarTime, utc("2026-09-02T09:00:00Z"));
});

test("прокол внутри Tokyo не снятие", () => {
  const candles = hours("2026-09-02", {
    "01:00": { high: 77372, low: 76718 },
    "03:00": { high: 77792, low: 77314 },
    "05:00": { high: 77600, low: 76600 },
    "07:00": { high: 77600, low: 76800 },
  });

  const found = detect(candles);
  assert.equal(found.length, 0);
});

test("если London не снял — может снять New York", () => {
  const candles = hours("2026-09-02", {
    "01:00": { high: 77372, low: 76718 },
    "03:00": { high: 77792, low: 77314 },
    "07:00": { high: 77600, low: 76800 },
    "17:00": { high: 77600, low: 76600 },
  });

  const found = detect(candles);
  assert.equal(found.length, 1);
  assert.equal(found[0]?.side, "low");
  assert.equal(found[0]?.toSession, "New York");
  assert.equal(found[0]?.sweepBarTime, utc("2026-09-02T17:00:00Z"));
});

function detect(candles: Candle[]) {
  return sweeps.detect(
    candles,
    boxes.detect(candles, ChartSessions.boxes()),
    ChartSessions.sweepRoutes(),
  );
}

function hours(
  day: string,
  overlay: Record<string, Partial<Candle>> = {},
): Candle[] {
  const candles: Candle[] = [];
  for (let hour = 0; hour < 20; hour += 1) {
    const openTime = DateTime.fromISO(`${day}T00:00:00Z`, { zone: "utc" })
      .plus({ hours: hour })
      .toMillis();
    const key = DateTime.fromMillis(openTime, { zone: "utc" }).toFormat("HH:mm");
    const marked = overlay[key] ?? {};
    candles.push({
      openTime,
      open: marked.open ?? 77000,
      high: marked.high ?? 77500,
      low: marked.low ?? 76800,
      close: marked.close ?? 77200,
      volume: 1,
    });
  }
  return candles;
}

function utc(iso: string): number {
  return DateTime.fromISO(iso, { zone: "utc" }).toMillis();
}
