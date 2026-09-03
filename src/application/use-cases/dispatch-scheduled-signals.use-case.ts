import type { Candle } from "../ports/market-data.port.ts";
import type { ChartRendererPort } from "../ports/chart-renderer.port.ts";
import type { MarketDataPort } from "../ports/market-data-provider.port.ts";
import type { NoticeLedger } from "../ports/notice-ledger.port.ts";
import type { TelegramGatewayPort } from "../ports/telegram-gateway.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import { SessionNotices } from "../../domain/session/session-notices.ts";
import type { SessionClock } from "../../domain/session/session-clock.ts";
import { TradeProfile } from "../../domain/session/trade-profile.ts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { UserRepository } from "../../domain/user/user.repository.ts";
import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";

export class DispatchScheduledSignalsUseCase {
  private readonly notices: SessionNotices;

  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly users: UserRepository,
    private readonly marketData: MarketDataPort,
    private readonly charts: ChartRendererPort,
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

    const hourly = (await this.marketData.loadSnapshot(instrument)).candles;
    if (hourly.length === 0) {
      throw new Error("нет часовых свечей");
    }

    const pending = this.notices.list(instrument.ticker.toString(), profile, hourly, nowUtcMs);
    const symbol = instrument.ticker.toString();
    let sweepImageUrl: string | null | undefined;

    for (const notice of pending) {
      if (await this.ledger.exists(notice.id)) {
        continue;
      }

      let imageUrl: string | null = null;
      if (notice.id.startsWith("session-liquidity:")) {
        if (sweepImageUrl === undefined) {
          sweepImageUrl = await this.sweepChart(symbol, hourly);
        }
        imageUrl = sweepImageUrl;
      }

      for (const subscription of subscribers) {
        const user = await this.users.findById(subscription.userId);
        if (!user?.isActive) {
          continue;
        }
        await this.deliver(user.telegramChatId, notice.text, imageUrl);
      }

      await this.ledger.claim(notice.id);
    }
  }

  private async sweepChart(symbol: string, hourly: Candle[]): Promise<string | null> {
    if (hourly.length === 0) {
      return null;
    }
    try {
      const chart = await this.charts.render({
        requestId: crypto.randomUUID(),
        symbol,
        timeframe: "1h",
        candles: hourly,
        title: `${symbol} 1H`,
        layers: { sessions: true, sweeps: true },
      });
      return chart.imageUrl;
    } catch {
      return null;
    }
  }

  private deliver(chatId: TelegramChatId, text: string, imageUrl: string | null): Promise<void> {
    if (imageUrl == null) {
      return this.telegram.sendText(chatId, text);
    }
    return this.telegram.sendPhoto({ chatId, imageUrl, caption: text });
  }
}
