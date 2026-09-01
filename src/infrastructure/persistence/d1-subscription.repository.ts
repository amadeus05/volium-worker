import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { Subscription } from "../../domain/subscription/subscription.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import type { WorkerEnv } from "../../env.d.ts";

export class D1SubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly env: WorkerEnv) {}

  save(_subscription: Subscription): Promise<void> {
    void this.env;
    throw new Error("D1SubscriptionRepository.save: not implemented");
  }

  findActiveByInstrument(_instrument: Instrument): Promise<Subscription[]> {
    throw new Error("D1SubscriptionRepository.findActiveByInstrument: not implemented");
  }
}
