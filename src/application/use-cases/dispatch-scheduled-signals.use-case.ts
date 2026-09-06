import type { MediaStore } from "../ports/media-store.port.ts";
import type { NoticeLedger } from "../ports/notice-ledger.port.ts";
import type { SessionEventsPort } from "../ports/session-events.port.ts";
import type { TelegramGatewayPort } from "../ports/telegram-gateway.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import type { SubscriptionRepository } from "../../domain/subscription/subscription.repository.ts";
import type { UserRepository } from "../../domain/user/user.repository.ts";
import { formatLiquidityMessage } from "./format-liquidity-message.ts";

export class DispatchScheduledSignalsUseCase {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly users: UserRepository,
    private readonly events: SessionEventsPort,
    private readonly telegram: TelegramGatewayPort,
    private readonly ledger: NoticeLedger,
    private readonly media: MediaStore,
  ) {}

  async execute(instrument: Instrument, nowUtcMs = Date.now()): Promise<void> {
    const subscribers = await this.subscriptions.findActiveByInstrument(instrument);
    if (subscribers.length === 0) {
      return;
    }

    const snapshot = await this.events.load(instrument, nowUtcMs);

    for (const event of snapshot.events) {
      if (await this.ledger.exists(event.id)) {
        continue;
      }

      const text =
        event.kind === "liquidity"
          ? formatLiquidityMessage(
              event.text,
              instrument.ticker.toString(),
              await this.archiveScreenshot(event.id, snapshot.imageUrl, instrument),
            )
          : event.text;

      for (const subscription of subscribers) {
        const user = await this.users.findById(subscription.userId);
        if (!user?.isActive) {
          continue;
        }
        await this.telegram.sendText(user.telegramChatId, text);
      }

      await this.ledger.claim(event.id);
    }
  }

  private async archiveScreenshot(
    eventId: string,
    sourceUrl: string | null,
    instrument: Instrument,
  ): Promise<string | null> {
    if (sourceUrl == null || sourceUrl === "") {
      return null;
    }

    const file = await this.media.importFromUrl({
      ownerType: "signal",
      ownerId: eventId,
      collection: "pack",
      position: 1,
      url: sourceUrl,
      meta: {
        ticker: instrument.ticker.toString(),
        timeframe: instrument.timeframe.toString(),
      },
    });
    return file.publicUrl;
  }
}
