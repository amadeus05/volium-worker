import { DomainEvent } from "@volium/shared-kernel";
import type { Instrument } from "../instrument/instrument.ts";
import type { SignalDirection } from "./signal-direction.ts";
import type { SignalId } from "./signal-id.ts";

export class SignalEmitted extends DomainEvent {
  constructor(
    public readonly signalId: SignalId,
    public readonly instrument: Instrument,
    public readonly direction: SignalDirection,
  ) {
    super();
  }
}
