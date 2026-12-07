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

test("events: now уходит в query, events и imageUrl", async () => {
  const seen: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    seen.push(String(input));
    return Response.json({
      events: [{ id: "session-open:BTCUSDT:London:1", text: "London открылась", kind: "open" }],
      imageUrl: null,
    });
  }) as typeof fetch;

  const snapshot = await new RendererEventsClient(env).load(instrument, 1788422700000);
  assert.match(seen[0] ?? "", /\/events\?/);
  assert.match(seen[0] ?? "", /now=1788422700000/);
  assert.equal(snapshot.events[0]?.text, "London открылась");
  assert.equal(snapshot.imageUrl, null);
});

test("events: снятие несёт imageUrl, свечей в клиенте нет", async () => {
  globalThis.fetch = (async () =>
    Response.json({
      events: [
        {
          id: "session-liquidity:BTCUSDT:1:high",
          text: "Снятие сессионной ликвидности",
          kind: "liquidity",
        },
      ],
      imageUrl: "https://img/1h.png",
    })) as typeof fetch;

  const snapshot = await new RendererEventsClient(env).load(instrument, 1);
  assert.equal(snapshot.imageUrl, "https://img/1h.png");
  assert.equal("candles" in snapshot, false);
});

test("events: прод-рендерер ещё отдаёт notices — крон не молчит", async () => {
  globalThis.fetch = (async () =>
    Response.json({
      notices: [{ id: "session-open:BTCUSDT:London:1", text: "London открылась", kind: "open" }],
      imageUrl: null,
    })) as typeof fetch;

  const snapshot = await new RendererEventsClient(env).load(instrument, 1);
  assert.equal(snapshot.events[0]?.text, "London открылась");
});

test("events: нет events — ошибка", async () => {
  globalThis.fetch = (async () => Response.json({ imageUrl: null })) as typeof fetch;
  await assert.rejects(() => new RendererEventsClient(env).load(instrument, 1), /нет events/);
});
