import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import { ActiveSessionGate } from "../../domain/session/active-session-gate.ts";
import { TradeProfile } from "../../domain/session/trade-profile.ts";

export class DispatchScheduledSignalsUseCase {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly sessionGate: ActiveSessionGate,
  ) {}

  async execute(instrument: Instrument): Promise<void> {
    const subscribers = await this.subscriptions.findActiveByInstrument(instrument);
    if (subscribers.length === 0) {
      return;
    }

    const profile = TradeProfile.for(instrument.ticker);
    if (profile == null || !this.sessionGate.contains(Date.now(), profile)) {
      return;
    }
  }
}
