import assert from "node:assert/strict";
import { test } from "node:test";
import { DateTime } from "luxon";
import type { Candle } from "../src/application/ports/market-data.port.ts";
import { ChartSessions } from "../src/domain/session/chart-sessions.ts";
import { DetectSessionBoxes } from "../src/domain/session/detect-session-boxes.ts";
import { LuxonSessionClock } from "../src/infrastructure/time/luxon-session.clock.ts";

const boxes = new DetectSessionBoxes(new LuxonSessionClock());

test("лето 1H: Tokyo до 06:00 UTC, London с 07:00, New York с 14:00", () => {
  const candles = hours("2026-09-03");
  const found = boxes.detect(candles, ChartSessions.boxes());
  const tokyo = found.filter((box) => box.title === "Tokyo").at(-1);
  const london = found.filter((box) => box.title === "London").at(-1);
  const ny = found.filter((box) => box.title === "New York").at(-1);

  assert.equal(tokyo?.lastBarTime, utc("2026-09-03T06:00:00Z"));
  assert.equal(london?.winStart, utc("2026-09-03T07:00:00Z"));
  assert.equal(london?.lastBarTime, utc("2026-09-03T15:00:00Z"));
  assert.equal(ny?.winStart, utc("2026-09-03T13:30:00Z"));
  assert.equal(ny?.lastBarTime, utc("2026-09-03T19:00:00Z"));
});

test("хай и лой коробки — по фитилям, не по телу", () => {
  const candles = hours("2026-09-03", {
    "02:00": { open: 77000, high: 77902, low: 76800, close: 77100 },
    "04:00": { open: 77100, high: 77200, low: 76500, close: 77000 },
  });
  const tokyo = boxes
    .detect(candles, ChartSessions.boxes())
    .filter((box) => box.title === "Tokyo")
    .at(-1);

  assert.equal(tokyo?.high, 77902);
  assert.equal(tokyo?.highTime, utc("2026-09-03T02:00:00Z"));
  assert.equal(tokyo?.low, 76500);
  assert.equal(tokyo?.lowTime, utc("2026-09-03T04:00:00Z"));
});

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
