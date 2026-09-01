import type { Instrument } from "../instrument/instrument.ts";
import type { Subscription } from "./subscription.ts";

export interface SubscriptionRepository {
  save(subscription: Subscription): Promise<void>;
  findActiveByInstrument(instrument: Instrument): Promise<Subscription[]>;
}
