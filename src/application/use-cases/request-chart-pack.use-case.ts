import type { ChartTimeframe } from "@volium/contracts";
import type { ChartPack } from "../ports/chart-pack.ts";
import type { ChartRendererPort } from "../ports/chart-renderer.port.ts";
import type { MarketDataPort } from "../ports/market-data-provider.port.ts";
import type { Candle } from "../ports/market-data.port.ts";
import { Instrument } from "../../domain/instrument/instrument.ts";
import { Ticker } from "../../domain/instrument/ticker.ts";
import { Timeframe } from "../../domain/instrument/timeframe.ts";

export class RequestChartPackUseCase {
  constructor(
    private readonly marketData: MarketDataPort,
    private readonly charts: ChartRendererPort,
  ) {}

  async execute(symbol: string): Promise<ChartPack> {
    const ticker = Ticker.from(symbol);
    const [daily, hourly, fiveMin] = await Promise.all([
      this.load("1d", ticker),
      this.load("1h", ticker),
      this.load("5m", ticker),
    ]);

    const [dailyChart, hourlyChart, fiveMinChart] = await Promise.all([
      this.charts.render({
        requestId: crypto.randomUUID(),
        symbol: ticker.toString(),
        timeframe: "1d",
        candles: daily,
        title: `${ticker.toString()} 1D`,
      }),
      this.charts.render({
        requestId: crypto.randomUUID(),
        symbol: ticker.toString(),
        timeframe: "1h",
        candles: hourly,
        title: `${ticker.toString()} 1H`,
        layers: { sessions: true, sweeps: true },
      }),
      this.charts.render({
        requestId: crypto.randomUUID(),
        symbol: ticker.toString(),
        timeframe: "5m",
        candles: fiveMin,
        title: `${ticker.toString()} 5m`,
        layers: { sessions: true, sweeps: false },
      }),
    ]);

    return {
      symbol: ticker.toString(),
      daily: { requestId: dailyChart.requestId, imageUrl: dailyChart.imageUrl },
      hourly: { requestId: hourlyChart.requestId, imageUrl: hourlyChart.imageUrl },
      fiveMin: { requestId: fiveMinChart.requestId, imageUrl: fiveMinChart.imageUrl },
      asOfUtc: lastClosedUtc(hourly) ?? lastClosedUtc(fiveMin) ?? new Date().toISOString(),
      lastPrice: lastClose(hourly) ?? lastClose(fiveMin),
    };
  }

  private async load(timeframe: ChartTimeframe, ticker: Ticker): Promise<Candle[]> {
    const snapshot = await this.marketData.loadSnapshot(
      Instrument.of(ticker, Timeframe.from(timeframe)),
    );
    return snapshot.candles;
  }
}

function lastClosedUtc(candles: Candle[]): string | undefined {
  const last = candles.at(-1);
  return last == null ? undefined : new Date(last.openTime).toISOString();
}

function lastClose(candles: Candle[]): number | undefined {
  return candles.at(-1)?.close;
}
