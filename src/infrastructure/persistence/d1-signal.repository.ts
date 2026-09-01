import type { SignalRepository } from "../../domain/signal/signal.repository.ts";
import type { Signal } from "../../domain/signal/signal.ts";
import type { SignalId } from "../../domain/signal/signal-id.ts";
import type { WorkerEnv } from "../../env.d.ts";

export class D1SignalRepository implements SignalRepository {
  constructor(private readonly env: WorkerEnv) {}

  save(_signal: Signal): Promise<void> {
    void this.env;
    throw new Error("D1SignalRepository.save: not implemented");
  }

  findById(_id: SignalId): Promise<Signal | null> {
    throw new Error("D1SignalRepository.findById: not implemented");
  }
}
