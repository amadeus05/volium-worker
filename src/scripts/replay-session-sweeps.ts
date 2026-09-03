import { DateTime } from "luxon";
import type { Candle } from "../application/ports/market-data.port.ts";
import { ChartSessions } from "../domain/session/chart-sessions.ts";
import { DetectLiquiditySweeps } from "../domain/session/detect-liquidity-sweeps.ts";
import { DetectSessionBoxes } from "../domain/session/detect-session-boxes.ts";
import type { LiquiditySweep } from "../domain/session/liquidity-sweep.ts";
import type { SessionBox } from "../domain/session/session-box.ts";
import { sessionSweepNotice } from "../domain/session/liquidity-sweep.ts";
import { LuxonSessionClock } from "../infrastructure/time/luxon-session.clock.ts";

const SYMBOL = "BTCUSDT";
const clock = new LuxonSessionClock();
const boxDetector = new DetectSessionBoxes(clock);
const sweepDetector = new DetectLiquiditySweeps();

const to = DateTime.utc();
const from = to.minus({ months: 6 }).startOf("day");

const candles = await loadHourly(from.toMillis(), to.toMillis());
const boxes = boxDetector.detect(candles, ChartSessions.boxes());
const sweeps = sweepDetector.detect(candles, boxes, ChartSessions.sweepRoutes());
const expected = oracle(candles, boxes);
const mismatches = diff(sweeps, expected);
const propertyErrors = checkProperties(candles, boxes, sweeps);

const tokyo = boxes.filter((box) => box.title === "Tokyo");
const bySide = countBy(sweeps, (item) => item.side);
const byTo = countBy(sweeps, (item) => item.toSession);
const bothSides = tokyo.filter((box) => {
  const related = sweeps.filter((item) => item.fromBarTime === box.highTime || item.fromBarTime === box.lowTime);
  const sides = new Set(related.map((item) => item.side));
  return sides.has("high") && sides.has("low");
}).length;

console.log(`BTCUSDT 1H ${from.toISODate()} … ${to.toISODate()}  свечей=${candles.length}`);
console.log(`коробки Tokyo=${tokyo.length}  London=${boxes.filter((b) => b.title === "London").length}  NY=${boxes.filter((b) => b.title === "New York").length}`);
console.log(`снятий=${sweeps.length}  BSL=${bySide.high ?? 0}  SSL=${bySide.low ?? 0}  в London=${byTo.London ?? 0}  в NY=${byTo["New York"] ?? 0}`);
console.log(`дней с обоими краями=${bothSides}  расхождений с оракулом=${mismatches.length}  свойств=${propertyErrors.length}`);

if (mismatches.length > 0 || propertyErrors.length > 0) {
  for (const row of [...mismatches, ...propertyErrors].slice(0, 20)) {
    console.log(`  fail ${row}`);
  }
  throw new Error(`проверка не прошла: oracle=${mismatches.length} props=${propertyErrors.length}`);
}

const sep2 = sweeps.filter((item) => DateTime.fromMillis(item.sweepBarTime, { zone: "utc" }).toISODate() === "2026-09-02");
console.log("");
console.log("контроль 2026-09-02:");
if (sep2.length === 0) {
  console.log("  снятий нет");
} else {
  for (const item of sep2) {
    const bar = candles.find((candle) => candle.openTime === item.sweepBarTime);
    console.log(`  ${sessionSweepNotice(item)}`);
    if (bar != null) {
      console.log(`    свеча O=${bar.open} H=${bar.high} L=${bar.low} C=${bar.close}`);
    }
  }
}

console.log("");
console.log("все снятия (UTC):");
for (const item of sweeps) {
  const bar = candles.find((candle) => candle.openTime === item.sweepBarTime);
  const kind = item.side === "high" ? "BSL" : "SSL";
  const when = DateTime.fromMillis(item.sweepBarTime, { zone: "utc" }).toFormat("yyyy-LL-dd HH:mm");
  const wick = bar == null ? "" : item.side === "high" ? `H=${bar.high}` : `L=${bar.low}`;
  console.log(`${when}  ${kind}  ${item.fromSession}→${item.toSession}  lvl=${item.level}  ${wick}`);
}

function checkProperties(series: Candle[], sessionBoxes: SessionBox[], found: LiquiditySweep[]): string[] {
  const errors: string[] = [];
  const byTime = new Map(series.map((candle) => [candle.openTime, candle]));

  for (const item of found) {
    const bar = byTime.get(item.sweepBarTime);
    if (bar == null) {
      errors.push(`нет свечи ${item.sweepBarTime}`);
      continue;
    }
    if (item.fromSession !== "Tokyo" || (item.toSession !== "London" && item.toSession !== "New York")) {
      errors.push(`маршрут ${item.fromSession}→${item.toSession}`);
    }
    if (item.side === "high" && !(bar.high > item.level)) {
      errors.push(`${item.sweepBarTime} BSL без прокола H=${bar.high} lvl=${item.level}`);
    }
    if (item.side === "low" && !(bar.low < item.level)) {
      errors.push(`${item.sweepBarTime} SSL без прокола L=${bar.low} lvl=${item.level}`);
    }

    const tokyoBox = sessionBoxes.find(
      (box) =>
        box.title === "Tokyo" &&
        ((item.side === "high" && box.highTime === item.fromBarTime && box.high === item.level) ||
          (item.side === "low" && box.lowTime === item.fromBarTime && box.low === item.level)),
    );
    if (tokyoBox == null) {
      errors.push(`нет коробки Tokyo для ${item.sweepBarTime} ${item.side}`);
      continue;
    }
    if (item.sweepBarTime <= tokyoBox.lastBarTime) {
      errors.push(`снятие внутри Tokyo ${item.sweepBarTime}`);
    }

    const earlier = series.find((candle) => {
      if (candle.openTime <= tokyoBox.lastBarTime || candle.openTime >= item.sweepBarTime) {
        return false;
      }
      const inside = sessionBoxes.some(
        (box) =>
          (box.title === "London" || box.title === "New York") &&
          box.winStart > tokyoBox.winStart &&
          candle.openTime >= box.winStart &&
          candle.openTime <= box.lastBarTime,
      );
      if (!inside) {
        return false;
      }
      return item.side === "high" ? candle.high > item.level : candle.low < item.level;
    });
    if (earlier != null) {
      errors.push(`не первый тач ${item.side} ${item.sweepBarTime}, раньше ${earlier.openTime}`);
    }
  }

  return errors;
}

function oracle(series: Candle[], sessionBoxes: SessionBox[]): LiquiditySweep[] {
  const found: LiquiditySweep[] = [];
  const sources = sessionBoxes
    .filter((box) => box.title === "Tokyo")
    .sort((a, b) => a.winStart - b.winStart);

  for (const tokyoBox of sources) {
    const targets = ["London", "New York"].flatMap((title) => {
      const next = sessionBoxes
        .filter((box) => box.title === title && box.winStart > tokyoBox.winStart)
        .sort((a, b) => a.winStart - b.winStart)[0];
      return next == null ? [] : [next];
    });

    let tookHigh = false;
    let tookLow = false;
    for (const candle of series) {
      if (candle.openTime <= tokyoBox.lastBarTime) {
        continue;
      }
      const toBox = targets.find(
        (box) => candle.openTime >= box.winStart && candle.openTime <= box.lastBarTime,
      );
      if (toBox == null) {
        continue;
      }
      if (!tookHigh && candle.high > tokyoBox.high) {
        found.push({
          fromSession: "Tokyo",
          toSession: toBox.title,
          side: "high",
          level: tokyoBox.high,
          fromBarTime: tokyoBox.highTime,
          sweepBarTime: candle.openTime,
        });
        tookHigh = true;
      }
      if (!tookLow && candle.low < tokyoBox.low) {
        found.push({
          fromSession: "Tokyo",
          toSession: toBox.title,
          side: "low",
          level: tokyoBox.low,
          fromBarTime: tokyoBox.lowTime,
          sweepBarTime: candle.openTime,
        });
        tookLow = true;
      }
      if (tookHigh && tookLow) {
        break;
      }
    }
  }
  return found;
}

function diff(actual: LiquiditySweep[], expected: LiquiditySweep[]): string[] {
  const key = (item: LiquiditySweep) =>
    `${item.sweepBarTime}:${item.side}:${item.toSession}:${item.level}`;
  const a = new Set(actual.map(key));
  const e = new Set(expected.map(key));
  const extra = [...a].filter((item) => !e.has(item)).map((item) => `extra ${item}`);
  const missing = [...e].filter((item) => !a.has(item)).map((item) => `missing ${item}`);
  return [...extra, ...missing];
}

function countBy<T>(items: T[], pick: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const key = pick(item);
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

async function loadHourly(fromMs: number, toMs: number): Promise<Candle[]> {
  const rows: Candle[] = [];
  let startTime = fromMs;
  for (let page = 0; page < 12; page += 1) {
    const url = new URL("https://api.binance.com/api/v3/klines");
    url.searchParams.set("symbol", SYMBOL);
    url.searchParams.set("interval", "1h");
    url.searchParams.set("startTime", String(startTime));
    url.searchParams.set("endTime", String(toMs));
    url.searchParams.set("limit", "1000");
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Binance ${response.status}: ${await response.text()}`);
    }
    const batch = (await response.json()) as [number, string, string, string, string, string, ...unknown[]][];
    if (batch.length === 0) {
      break;
    }
    for (const row of batch) {
      if (row[0] < fromMs || row[0] >= toMs) {
        continue;
      }
      rows.push({
        openTime: row[0],
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
      });
    }
    const newest = batch[batch.length - 1]?.[0];
    if (newest == null || batch.length < 1000) {
      break;
    }
    startTime = newest + 1;
    if (startTime >= toMs) {
      break;
    }
  }
  return rows;
}
