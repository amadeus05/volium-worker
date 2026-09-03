import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { BybitMarketData } from "../src/infrastructure/market-data/bybit-market-data.ts";
import { Instrument } from "../src/domain/instrument/instrument.ts";
import { Ticker } from "../src/domain/instrument/ticker.ts";
import { Timeframe } from "../src/domain/instrument/timeframe.ts";

const instrument = Instrument.of(Ticker.from("BTCUSDT"), Timeframe.from("1h"));
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("Bybit 1H: список с новых к старым, OHLC как в kline", async () => {
  const seen: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    seen.push(url);
    return Response.json({
      retCode: 0,
      retMsg: "OK",
      result: {
        list: [
          ["1788422400000", "77600", "78175", "77500", "77700", "12", "12"],
          ["1788404400000", "77000", "77902", "76800", "77100", "9", "9"],
        ],
      },
    });
  }) as typeof fetch;

  const snapshot = await new BybitMarketData().loadSnapshot(instrument);
  assert.match(seen[0] ?? "", /category=spot/);
  assert.match(seen[0] ?? "", /symbol=BTCUSDT/);
  assert.match(seen[0] ?? "", /interval=60/);
  assert.deepEqual(
    snapshot.candles.map((candle) => ({
      openTime: candle.openTime,
      high: candle.high,
      low: candle.low,
    })),
    [
      { openTime: 1788404400000, high: 77902, low: 76800 },
      { openTime: 1788422400000, high: 78175, low: 77500 },
    ],
  );
});

test("Bybit retCode не 0 — ошибка, не пустой снимок", async () => {
  globalThis.fetch = (async () =>
    Response.json({ retCode: 10001, retMsg: "params error" })) as typeof fetch;

  await assert.rejects(
    () => new BybitMarketData().loadSnapshot(instrument),
    /Bybit 10001/,
  );
});

test("Bybit пустой list — ошибка", async () => {
  globalThis.fetch = (async () =>
    Response.json({ retCode: 0, retMsg: "OK", result: { list: [] } })) as typeof fetch;

  await assert.rejects(
    () => new BybitMarketData().loadSnapshot(instrument),
    /пустой kline/,
  );
});

test("Bybit HTTP 403 — ошибка", async () => {
  globalThis.fetch = (async () =>
    new Response("forbidden", { status: 403 })) as typeof fetch;

  await assert.rejects(
    () => new BybitMarketData().loadSnapshot(instrument),
    /Bybit 403/,
  );
});
