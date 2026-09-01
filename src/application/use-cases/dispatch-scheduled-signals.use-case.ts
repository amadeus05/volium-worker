import type { ChartRendererPort } from "../ports/chart-renderer.port.ts";
import type { LlmAnalyzerPort } from "../ports/llm-analyzer.port.ts";
import type { MarketDataPort } from "../ports/market-data-provider.port.ts";
import type { TelegramGatewayPort } from "../ports/telegram-gateway.port.ts";
import { Signal } from "../../domain/signal/signal.ts";
import type { SignalRepository } from "../../domain/signal/signal.repository.ts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { UserRepository } from "../../domain/user/user.repository.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";

export class DispatchScheduledSignalsUseCase {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly users: UserRepository,
    private readonly signals: SignalRepository,
    private readonly marketData: MarketDataPort,
    private readonly charts: ChartRendererPort,
    private readonly llm: LlmAnalyzerPort,
    private readonly telegram: TelegramGatewayPort,
  ) {}

  async execute(instrument: Instrument): Promise<void> {
    const subscribers = await this.subscriptions.findActiveByInstrument(instrument);
    if (subscribers.length === 0) {
      return;
    }

    const snapshot = await this.marketData.loadSnapshot(instrument);
    const chart = await this.charts.render({
      requestId: crypto.randomUUID(),
      symbol: instrument.ticker.toString(),
      timeframe: instrument.timeframe.toString(),
      candles: snapshot.candles,
    });

    const analysis = await this.llm.interpret(chart.imageUrl);
    const signal = Signal.emit(instrument, analysis.direction, analysis.summary);
    await this.signals.save(signal);

    for (const subscription of subscribers) {
      const user = await this.users.findById(subscription.userId);
      if (!user?.isActive) {
        continue;
      }

      await this.telegram.sendPhoto({
        chatId: user.telegramChatId,
        imageUrl: chart.imageUrl,
        caption: analysis.summary,
      });
    }
  }
}
