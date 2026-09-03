import assert from "node:assert/strict";
import { test } from "node:test";
import { DateTime } from "luxon";
import type { Candle } from "../src/application/ports/market-data.port.ts";
import { SessionNotices } from "../src/domain/session/session-notices.ts";
import { TradeProfile } from "../src/domain/session/trade-profile.ts";
import { LuxonSessionClock } from "../src/infrastructure/time/luxon-session.clock.ts";

const notices = new SessionNotices(new LuxonSessionClock());
const btc = TradeProfile.btc();

test("лето: London открылась в 07:00 UTC и закрылась в 11:00", () => {
  const open = notices.list("BTCUSDT", btc, [], utc("2026-09-02T07:00:00Z"));
  assert.deepEqual(
    open.map((item) => item.text),
    ["London открылась"],
  );

  const stillOpen = notices.list("BTCUSDT", btc, [], utc("2026-09-02T10:59:59Z"));
  assert.equal(stillOpen.some((item) => item.text === "London открылась"), true);
  assert.equal(stillOpen.some((item) => item.text.includes("закрылась")), false);

  const closed = notices.list("BTCUSDT", btc, [], utc("2026-09-02T11:00:00Z"));
  assert.deepEqual(
    closed.map((item) => item.text),
    ["London закрылась"],
  );
});

test("лето: New York открылась в 13:30 UTC", () => {
  const listed = notices.list("BTCUSDT", btc, [], utc("2026-09-02T13:30:00Z"));
  assert.equal(listed.some((item) => item.text === "New York открылась"), true);
  assert.equal(listed.some((item) => item.text === "London закрылась"), true);
});

test("зима: London 08:00 UTC, New York 14:30 UTC", () => {
  const london = notices.list("BTCUSDT", btc, [], utc("2026-01-15T08:00:00Z"));
  assert.deepEqual(
    london.map((item) => item.text),
    ["London открылась"],
  );
  const ny = notices.list("BTCUSDT", btc, [], utc("2026-01-15T14:30:00Z"));
  assert.equal(ny.some((item) => item.text === "New York открылась"), true);
});

test("снятие хая Азии лондоном висит 6 часов после бара снятия", () => {
  const candles = hours("2026-09-03", {
    "02:00": { high: 77902, low: 77000 },
    "07:00": { open: 77600, high: 78175, low: 77500, close: 77700 },
  });

  const atSweep = texts(candles, "2026-09-03T07:05:00Z");
  assert.equal(atSweep.includes("London открылась"), true);
  assert.equal(
    atSweep.some((item) => item.startsWith("Снятие сессионной ликвидности")),
    true,
  );
  assert.match(atSweep.find((item) => item.startsWith("Снятие")) ?? "", /BSL · Tokyo → London/);

  const almostExpired = texts(candles, "2026-09-03T12:59:59Z");
  assert.equal(
    almostExpired.some((item) => item.startsWith("Снятие сессионной ликвидности")),
    true,
  );

  const expired = texts(candles, "2026-09-03T13:00:00Z");
  assert.equal(
    expired.some((item) => item.startsWith("Снятие сессионной ликвидности")),
    false,
  );
});

function texts(candles: Candle[], iso: string): string[] {
  return notices.list("BTCUSDT", btc, candles, utc(iso)).map((item) => item.text);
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
