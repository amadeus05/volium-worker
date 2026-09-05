import type { SessionEventDto } from "@volium/contracts";
import type { Instrument } from "../../domain/instrument/instrument.ts";

export type SessionEventsSnapshot = {
  events: SessionEventDto[];
  imageUrl: string | null;
};

export interface SessionEventsPort {
  load(instrument: Instrument, nowUtcMs: number): Promise<SessionEventsSnapshot>;
}
