import { AggregateRoot } from "@volium/shared-kernel";
import type { Instrument } from "../instrument/instrument.ts";
import { SignalEmitted } from "./signal-emitted.ts";
import type { SignalDirection } from "./signal-direction.ts";
import { SignalId } from "./signal-id.ts";

export class Signal extends AggregateRoot<SignalId> {
  private constructor(
    id: SignalId,
    private readonly instrument: Instrument,
    private readonly direction: SignalDirection,
    private readonly summary: string,
    private readonly emittedAt: Date,
  ) {
    super(id);
  }

  static emit(
    instrument: Instrument,
    direction: SignalDirection,
    summary: string,
  ): Signal {
    const signal = new Signal(
      SignalId.generate(),
      instrument,
      direction,
      summary,
      new Date(),
    );

    signal.record(new SignalEmitted(signal.id, instrument, direction));
    return signal;
  }

  static restore(
    id: SignalId,
    instrument: Instrument,
    direction: SignalDirection,
    summary: string,
    emittedAt: Date,
  ): Signal {
    return new Signal(id, instrument, direction, summary, emittedAt);
  }

  get market(): Instrument {
    return this.instrument;
  }

  get side(): SignalDirection {
    return this.direction;
  }

  get text(): string {
    return this.summary;
  }

  get createdAt(): Date {
    return this.emittedAt;
  }
}
