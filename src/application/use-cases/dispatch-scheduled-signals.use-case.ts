import type { Candle } from "../ports/market-data.port.ts";
import type { MarketDataPort } from "../ports/market-data-provider.port.ts";
import type { NoticeLedger } from "../ports/notice-ledger.port.ts";
import type { TelegramGatewayPort } from "../ports/telegram-gateway.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import { SessionNotices } from "../../domain/session/session-notices.ts";
import type { SessionClock } from "../../domain/session/session-clock.ts";
import { TradeProfile } from "../../domain/session/trade-profile.ts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { UserRepository } from "../../domain/user/user.repository.ts";

export class DispatchScheduledSignalsUseCase {
  private readonly notices: SessionNotices;

  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly users: UserRepository,
    private readonly marketData: MarketDataPort,
    private readonly telegram: TelegramGatewayPort,
    private readonly ledger: NoticeLedger,
    clock: SessionClock,
  ) {
    this.notices = new SessionNotices(clock);
  }

  async execute(instrument: Instrument, nowUtcMs = Date.now()): Promise<void> {
    const subscribers = await this.subscriptions.findActiveByInstrument(instrument);
    if (subscribers.length === 0) {
      return;
    }

    const profile = TradeProfile.for(instrument.ticker);
    if (profile == null) {
      return;
    }

    let hourly: Candle[] = [];
    try {
      hourly = (await this.marketData.loadSnapshot(instrument)).candles;
    } catch {
      hourly = [];
    }
    const pending = this.notices.list(instrument.ticker.toString(), profile, hourly, nowUtcMs);

    for (const notice of pending) {
      if (!(await this.ledger.claim(notice.id))) {
        continue;
      }

      for (const subscription of subscribers) {
        const user = await this.users.findById(subscription.userId);
        if (!user?.isActive) {
          continue;
        }
        await this.telegram.sendText(user.telegramChatId, notice.text);
      }
    }
  }
}
