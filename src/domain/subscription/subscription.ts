import { AggregateRoot } from "@volium/shared-kernel";
import type { Instrument } from "../instrument/instrument.ts";
import type { UserId } from "../user/user-id.ts";
import { SubscriptionId } from "./subscription-id.ts";

export class Subscription extends AggregateRoot<SubscriptionId> {
  private constructor(
    id: SubscriptionId,
    private readonly ownerId: UserId,
    private readonly instrument: Instrument,
    private enabled: boolean,
  ) {
    super(id);
  }

  static open(ownerId: UserId, instrument: Instrument): Subscription {
    return new Subscription(SubscriptionId.generate(), ownerId, instrument, true);
  }

  static restore(
    id: SubscriptionId,
    ownerId: UserId,
    instrument: Instrument,
    enabled: boolean,
  ): Subscription {
    return new Subscription(id, ownerId, instrument, enabled);
  }

  get userId(): UserId {
    return this.ownerId;
  }

  get market(): Instrument {
    return this.instrument;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  mute(): void {
    this.enabled = false;
  }
}
