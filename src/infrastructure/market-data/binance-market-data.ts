import type { MarketDataPort } from "../../application/ports/market-data-provider.port.ts";
import type { MarketSnapshot } from "../../application/ports/market-data.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";

export class BinanceMarketData implements MarketDataPort {
  loadSnapshot(_instrument: Instrument): Promise<MarketSnapshot> {
    throw new Error("BinanceMarketData.loadSnapshot: not implemented");
  }
}
