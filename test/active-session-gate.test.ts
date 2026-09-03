import assert from "node:assert/strict";
import { test } from "node:test";
import { DateTime } from "luxon";
import { ActiveSessionGate } from "../src/domain/session/active-session-gate.ts";
import { SessionWindow } from "../src/domain/session/session-window.ts";
import { TradeProfile } from "../src/domain/session/trade-profile.ts";
import { Ticker } from "../src/domain/instrument/ticker.ts";
import { LuxonSessionClock } from "../src/infrastructure/time/luxon-session.clock.ts";

const clock = new LuxonSessionClock();
const gate = new ActiveSessionGate(clock);
const btc = TradeProfile.btc();

const tokyo = SessionWindow.define({
  title: "Tokyo",
  timeZone: "Asia/Tokyo",
  startHour: 9,
  startMinute: 0,
  endHour: 16,
  endMinute: 0,
});

const preLondon = SessionWindow.define({
  title: "pre-London",
  timeZone: "Europe/Berlin",
  startHour: 8,
  startMinute: 0,
  endHour: 9,
  endMinute: 0,
});

function utc(iso: string): number {
  return DateTime.fromISO(iso, { zone: "utc" }).toMillis();
}

test("профиль есть только у BTCUSDT", () => {
  assert.ok(TradeProfile.for(Ticker.from("BTCUSDT")));
  assert.equal(TradeProfile.for(Ticker.from("ETHUSDT")), null);
});

test("лето: старт и конец London", () => {
  assert.equal(gate.contains(utc("2026-09-02T06:59:59"), btc), false);
  assert.equal(gate.contains(utc("2026-09-02T07:00:00"), btc), true);
  assert.equal(gate.contains(utc("2026-09-02T10:59:59"), btc), true);
  assert.equal(gate.contains(utc("2026-09-02T11:00:00"), btc), false);
});

test("зима: старт и конец London", () => {
  assert.equal(gate.contains(utc("2026-01-15T07:59:59"), btc), false);
  assert.equal(gate.contains(utc("2026-01-15T08:00:00"), btc), true);
  assert.equal(gate.contains(utc("2026-01-15T11:59:59"), btc), true);
  assert.equal(gate.contains(utc("2026-01-15T12:00:00"), btc), false);
});

test("лето: мёртвая зона между London и New York", () => {
  assert.equal(gate.contains(utc("2026-09-02T11:00:00"), btc), false);
  assert.equal(gate.contains(utc("2026-09-02T13:29:59"), btc), false);
});

test("зима: мёртвая зона между London и New York", () => {
  assert.equal(gate.contains(utc("2026-01-15T12:00:00"), btc), false);
  assert.equal(gate.contains(utc("2026-01-15T14:29:59"), btc), false);
});

test("лето: старт и конец New York", () => {
  assert.equal(gate.contains(utc("2026-09-02T13:29:59"), btc), false);
  assert.equal(gate.contains(utc("2026-09-02T13:30:00"), btc), true);
  assert.equal(gate.contains(utc("2026-09-02T15:29:59"), btc), true);
  assert.equal(gate.contains(utc("2026-09-02T15:30:00"), btc), false);
});

test("зима: старт и конец New York", () => {
  assert.equal(gate.contains(utc("2026-01-15T14:29:59"), btc), false);
  assert.equal(gate.contains(utc("2026-01-15T14:30:00"), btc), true);
  assert.equal(gate.contains(utc("2026-01-15T16:29:59"), btc), true);
  assert.equal(gate.contains(utc("2026-01-15T16:30:00"), btc), false);
});

test("Tokyo и pre-London не открывают цепочку BTC", () => {
  const tokyoSummer = utc("2026-09-02T03:00:00");
  const tokyoWinter = utc("2026-01-15T03:00:00");
  const preLondonSummer = utc("2026-09-02T06:30:00");
  const preLondonWinter = utc("2026-01-15T07:30:00");

  assert.equal(tokyo.contains(clock, tokyoSummer), true);
  assert.equal(tokyo.contains(clock, tokyoWinter), true);
  assert.equal(preLondon.contains(clock, preLondonSummer), true);
  assert.equal(preLondon.contains(clock, preLondonWinter), true);

  assert.equal(gate.contains(tokyoSummer, btc), false);
  assert.equal(gate.contains(tokyoWinter, btc), false);
  assert.equal(gate.contains(preLondonSummer, btc), false);
  assert.equal(gate.contains(preLondonWinter, btc), false);
});
