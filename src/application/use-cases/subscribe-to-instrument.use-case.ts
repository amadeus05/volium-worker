import { Result } from "@volium/shared-kernel";
import { Instrument } from "../../domain/instrument/instrument.ts";
import { Ticker } from "../../domain/instrument/ticker.ts";
import { Timeframe } from "../../domain/instrument/timeframe.ts";
import { Subscription } from "../../domain/subscription/subscription.ts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { UserId } from "../../domain/user/user-id.ts";
import type { ChartTimeframe } from "@volium/contracts";

type Input = {
  userId: UserId;
  ticker: string;
  timeframe: ChartTimeframe;
};

export class SubscribeToInstrumentUseCase {
  constructor(private readonly subscriptions: SubscriptionRepository) {}

  async execute(input: Input): Promise<Result<Subscription>> {
    const instrument = Instrument.of(
      Ticker.from(input.ticker),
      Timeframe.from(input.timeframe),
    );
    const subscription = Subscription.open(input.userId, instrument);
    await this.subscriptions.save(subscription);
    return Result.ok(subscription);
  }
}
