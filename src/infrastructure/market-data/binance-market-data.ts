import { DEFAULT_RENDER_CANDLES } from "@volium/contracts";
import type { MarketDataPort } from "../../application/ports/market-data-provider.port.ts";
import type { Candle, MarketSnapshot } from "../../application/ports/market-data.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";

const BINANCE_KLINES = "https://api.binance.com/api/v3/klines";

type BinanceKline = [number, string, string, string, string, string, ...unknown[]];

export class BinanceMarketData implements MarketDataPort {
  async loadSnapshot(instrument: Instrument): Promise<MarketSnapshot> {
    const url = new URL(BINANCE_KLINES);
    url.searchParams.set("symbol", instrument.ticker.toString());
    url.searchParams.set("interval", instrument.timeframe.toString());
    url.searchParams.set("limit", String(DEFAULT_RENDER_CANDLES));

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Binance ${response.status}: ${await response.text()}`);
    }

    const rows = (await response.json()) as BinanceKline[];
    return { candles: rows.map(toCandle) };
  }
}

function toCandle(row: BinanceKline): Candle {
  return {
    openTime: row[0],
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
  };
}
