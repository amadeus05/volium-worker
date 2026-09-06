import { DEFAULT_RENDER_CANDLES } from "@volium/contracts";
import type { MarketDataPort } from "../../application/ports/market-data-provider.port.ts";
import type { Candle, MarketSnapshot } from "../../application/ports/market-data.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import { rendererExchange, type RendererClientEnv } from "./renderer-env.ts";

export class RendererKlinesClient implements MarketDataPort {
  constructor(private readonly env: RendererClientEnv) {}

  async loadSnapshot(instrument: Instrument): Promise<MarketSnapshot> {
    const url = new URL("/klines", this.env.RENDERER_BASE_URL);
    url.searchParams.set("exchange", rendererExchange(this.env));
    url.searchParams.set("symbol", instrument.ticker.toString());
    url.searchParams.set("timeframe", instrument.timeframe.toString());
    url.searchParams.set("limit", String(DEFAULT_RENDER_CANDLES));

    const response = await fetch(url, {
      signal: AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${this.env.RENDERER_SECRET}` },
    });
    if (!response.ok) {
      throw new Error(`Renderer klines ${response.status}: ${await response.text()}`);
    }

    const payload = (await response.json()) as { candles?: unknown };
    const candles = asCandles(payload.candles);
    if (candles.length === 0) {
      throw new Error("Renderer klines: нет свечей");
    }
    return { candles };
  }
}

export function asCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) {
    throw new Error("Renderer: нет candles");
  }
  return raw.map(asCandle);
}

function asCandle(row: unknown): Candle {
  if (row == null || typeof row !== "object") {
    throw new Error("Renderer: битая свеча");
  }
  const candle = row as Record<string, unknown>;
  const openTime = Number(candle.openTime);
  const open = Number(candle.open);
  const high = Number(candle.high);
  const low = Number(candle.low);
  const close = Number(candle.close);
  const volume = Number(candle.volume);
  if (![openTime, open, high, low, close, volume].every(Number.isFinite)) {
    throw new Error("Renderer: битая свеча");
  }
  return { openTime, open, high, low, close, volume };
}
