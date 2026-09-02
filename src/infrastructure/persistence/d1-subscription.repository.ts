import { isChartTimeframe } from "@volium/contracts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import { Subscription } from "../../domain/subscription/subscription.ts";
import { SubscriptionId } from "../../domain/subscription/subscription-id.ts";
import { Instrument } from "../../domain/instrument/instrument.ts";
import { Ticker } from "../../domain/instrument/ticker.ts";
import { Timeframe } from "../../domain/instrument/timeframe.ts";
import { UserId } from "../../domain/user/user-id.ts";
import type { WorkerEnv } from "../../env.d.ts";

type SubscriptionRow = {
  id: string;
  user_id: string;
  ticker: string;
  timeframe: string;
  enabled: number;
};

export class D1SubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly env: WorkerEnv) {}

  async save(subscription: Subscription): Promise<void> {
    await this.env.DB.prepare(
      `INSERT INTO subscriptions (id, user_id, ticker, timeframe, enabled)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, ticker, timeframe) DO UPDATE SET enabled = excluded.enabled`,
    )
      .bind(
        subscription.id.toString(),
        subscription.userId.toString(),
        subscription.market.ticker.toString(),
        subscription.market.timeframe.toString(),
        subscription.isEnabled ? 1 : 0,
      )
      .run();
  }

  async findActiveByInstrument(instrument: Instrument): Promise<Subscription[]> {
    const result = await this.env.DB.prepare(
      `SELECT id, user_id, ticker, timeframe, enabled
       FROM subscriptions
       WHERE ticker = ? AND timeframe = ? AND enabled = 1`,
    )
      .bind(instrument.ticker.toString(), instrument.timeframe.toString())
      .all<SubscriptionRow>();

    return (result.results ?? []).flatMap((row) => {
      const subscription = toSubscription(row);
      return subscription == null ? [] : [subscription];
    });
  }
}

function toSubscription(row: SubscriptionRow): Subscription | null {
  if (!isChartTimeframe(row.timeframe)) {
    return null;
  }

  return Subscription.restore(
    SubscriptionId.from(row.id),
    UserId.from(row.user_id),
    Instrument.of(Ticker.from(row.ticker), Timeframe.from(row.timeframe)),
    row.enabled === 1,
  );
}
