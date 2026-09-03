import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { RendererEventsClient } from "../src/infrastructure/charting/renderer-events.client.ts";
import { RendererKlinesClient } from "../src/infrastructure/charting/renderer-klines.client.ts";
import { Instrument } from "../src/domain/instrument/instrument.ts";
import { Ticker } from "../src/domain/instrument/ticker.ts";
import { Timeframe } from "../src/domain/instrument/timeframe.ts";

const instrument = Instrument.of(Ticker.from("BTCUSDT"), Timeframe.from("1h"));
const env = {
  RENDERER_BASE_URL: "https://renderer.test",
  RENDERER_SECRET: "dev-secret",
};
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("klines: биржа, символ, таймфрейм и Bearer", async () => {
  const seen: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    seen.push(`${init?.headers ? JSON.stringify(init.headers) : ""} ${String(input)}`);
    return Response.json({
      exchange: "bybit",
      symbol: "BTCUSDT",
      timeframe: "1h",
      candles: [{ openTime: 1, open: 2, high: 3, low: 1, close: 2, volume: 9 }],
    });
  }) as typeof fetch;

  const snapshot = await new RendererKlinesClient(env).loadSnapshot(instrument);
  assert.match(seen[0] ?? "", /https:\/\/renderer\.test\/klines\?/);
  assert.match(seen[0] ?? "", /exchange=bybit/);
  assert.match(seen[0] ?? "", /symbol=BTCUSDT/);
  assert.match(seen[0] ?? "", /timeframe=1h/);
  assert.match(seen[0] ?? "", /Bearer dev-secret/);
  assert.equal(snapshot.candles[0]?.high, 3);
});

test("klines 403 — ошибка, не пустой снимок", async () => {
  globalThis.fetch = (async () => new Response("forbidden", { status: 403 })) as typeof fetch;
  await assert.rejects(() => new RendererKlinesClient(env).loadSnapshot(instrument), /Renderer klines 403/);
});

test("events: now уходит в query, notices как есть", async () => {
  const seen: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    seen.push(String(input));
    return Response.json({
      candles: [{ openTime: 1, open: 2, high: 3, low: 1, close: 2, volume: 9 }],
      notices: [{ id: "session-open:BTCUSDT:London:1", text: "London открылась", kind: "open" }],
    });
  }) as typeof fetch;

  const snapshot = await new RendererEventsClient(env).load(instrument, 1788422700000);
  assert.match(seen[0] ?? "", /\/events\?/);
  assert.match(seen[0] ?? "", /now=1788422700000/);
  assert.equal(snapshot.notices[0]?.text, "London открылась");
  assert.equal(snapshot.candles.length, 1);
});

test("events: пустые свечи — тик не глотает", async () => {
  globalThis.fetch = (async () =>
    Response.json({ candles: [], notices: [] })) as typeof fetch;
  await assert.rejects(() => new RendererEventsClient(env).load(instrument, 1), /нет часовых свечей/);
});
