import type { NoticeLedger } from "../ports/notice-ledger.port.ts";
import type { SessionEventsPort } from "../ports/session-events.port.ts";
import type { TelegramGatewayPort } from "../ports/telegram-gateway.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { UserRepository } from "../../domain/user/user.repository.ts";
import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";

export class DispatchScheduledSignalsUseCase {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly users: UserRepository,
    private readonly events: SessionEventsPort,
    private readonly telegram: TelegramGatewayPort,
    private readonly ledger: NoticeLedger,
  ) {}

  async execute(instrument: Instrument, nowUtcMs = Date.now()): Promise<void> {
    const subscribers = await this.subscriptions.findActiveByInstrument(instrument);
    if (subscribers.length === 0) {
      return;
    }

    const snapshot = await this.events.load(instrument, nowUtcMs);

    for (const notice of snapshot.notices) {
      if (await this.ledger.exists(notice.id)) {
        continue;
      }

      const imageUrl = notice.kind === "liquidity" ? snapshot.imageUrl : null;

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

  private deliver(chatId: TelegramChatId, text: string, imageUrl: string | null): Promise<void> {
    if (imageUrl == null) {
      return this.telegram.sendText(chatId, text);
    }
    return this.telegram.sendPhoto({ chatId, imageUrl, caption: text });
  }
}
