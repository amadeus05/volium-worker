import type { Instrument } from "../../domain/instrument/instrument.ts";
import type { MarketSnapshot } from "./market-data.port.ts";

export interface MarketDataPort {
  loadSnapshot(instrument: Instrument): Promise<MarketSnapshot>;
}
