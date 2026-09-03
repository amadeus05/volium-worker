import type { LlmAnalyzerPort } from "../ports/llm-analyzer.port.ts";
import type { TelegramGatewayPort } from "../ports/telegram-gateway.port.ts";
import { Signal } from "../../domain/signal/signal.ts";
import type { SignalRepository } from "../../domain/signal/signal.repository.ts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { UserRepository } from "../../domain/user/user.repository.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import { ActiveSessionGate } from "../../domain/session/active-session-gate.ts";
import { TradeProfile } from "../../domain/session/trade-profile.ts";
import type { RequestChartPackUseCase } from "./request-chart-pack.use-case.ts";

export class DispatchScheduledSignalsUseCase {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly users: UserRepository,
    private readonly signals: SignalRepository,
    private readonly sessionGate: ActiveSessionGate,
    private readonly chartPack: RequestChartPackUseCase,
    private readonly llm: LlmAnalyzerPort,
    private readonly telegram: TelegramGatewayPort,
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

    const pack = await this.chartPack.execute(instrument.ticker.toString());
    const analysis = await this.llm.interpret(pack);
    const signal = Signal.emit(instrument, analysis.direction, analysis.summary);
    await this.signals.save(signal);

    for (const subscription of subscribers) {
      const user = await this.users.findById(subscription.userId);
      if (!user?.isActive) {
        continue;
      }

      await this.telegram.sendPhoto({
        chatId: user.telegramChatId,
        imageUrl: pack.fiveMin.imageUrl,
        caption: analysis.summary,
      });
    }
  }
}
