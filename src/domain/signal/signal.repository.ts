import type { Signal } from "./signal.ts";
import type { SignalId } from "./signal-id.ts";

export interface SignalRepository {
  save(signal: Signal): Promise<void>;
  findById(id: SignalId): Promise<Signal | null>;
}
