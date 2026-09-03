import type { SessionNoticeDto } from "@volium/contracts";
import type { Candle } from "./market-data.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";

export type SessionEventsSnapshot = {
  candles: Candle[];
  notices: SessionNoticeDto[];
};

export interface SessionEventsPort {
  load(instrument: Instrument, nowUtcMs: number): Promise<SessionEventsSnapshot>;
}
