import assert from "node:assert/strict";
import { test } from "node:test";
import type { ImportMedia, MediaFile, MediaStore } from "../src/application/ports/media-store.port.ts";
import type { NoticeLedger } from "../src/application/ports/notice-ledger.port.ts";
import type { SessionEventsPort, SessionEventsSnapshot } from "../src/application/ports/session-events.port.ts";
import type { TelegramGatewayPort } from "../src/application/ports/telegram-gateway.port.ts";
import { DispatchScheduledSignalsUseCase } from "../src/application/use-cases/dispatch-scheduled-signals.use-case.ts";
import { Instrument } from "../src/domain/instrument/instrument.ts";
import { Ticker } from "../src/domain/instrument/ticker.ts";
import { Timeframe } from "../src/domain/instrument/timeframe.ts";
import { Subscription } from "../src/domain/subscription/subscription.ts";
import { User } from "../src/domain/user/user.ts";
import { TelegramChatId } from "../src/domain/user/telegram-chat-id.ts";
import type { UserRepository } from "../src/domain/user/user.repository.ts";
import type { SubscriptionRepository } from "../src/domain/subscription/subscription.repository.ts";

const instrument = Instrument.of(Ticker.from("BTCUSDT"), Timeframe.from("1h"));
const now = Date.parse("2026-09-03T07:05:00Z");

test("ошибка рендерера — тик падает, Telegram молчит", async () => {
  const inbox = new Inbox();
  const ledger = new MemoryLedger();
  const dispatch = makeDispatch({
    events: {
      load: async () => {
        throw new Error("Renderer events 502: Bybit 403");
      },
    },
    inbox,
    ledger,
  });

  await assert.rejects(() => dispatch.execute(instrument, now), /Renderer events 502/);
  assert.deepEqual(inbox.texts, []);
  assert.deepEqual(inbox.documents, []);
  assert.equal(ledger.size, 0);
});

test("открытие London и BSL Азии уходят вместе, повторный тик молчит", async () => {
  const inbox = new Inbox();
  const media = new MemoryMedia();
  const dispatch = makeDispatch({ inbox, media });

  await dispatch.execute(instrument, now);
  await dispatch.execute(instrument, now);

  assert.equal(inbox.texts[0], "London открылась");
  assert.match(inbox.texts[1] ?? "", /<b>Session liquidity sweep<\/b>/);
  assert.match(inbox.texts[1] ?? "", /🔺 <b>BSL<\/b> · Tokyo → London/);
  assert.match(inbox.texts[1] ?? "", /Swept high · <code>77,902<\/code> · 07:00 UTC/);
  assert.match(inbox.texts[1] ?? "", /TradingView/);
  assert.match(inbox.texts[1] ?? "", /BINANCE:BTCUSDT\.P/);
  assert.match(inbox.texts[1] ?? "", /Binance/);
  assert.match(inbox.texts[1] ?? "", /Bybit/);
  assert.match(inbox.texts[1] ?? "", /Open annotated screenshot/);
  assert.match(inbox.texts[1] ?? "", /https:\/\/media.test\/media\/22222222-2222-2222-2222-222222222222/);
  assert.equal(inbox.texts[1]?.includes("https://img/1h.png"), false);
  assert.equal(inbox.documents.length, 0);
  assert.deepEqual(media.imports, [
    {
      ownerType: "signal",
      ownerId: "session-liquidity:BTCUSDT:1:high",
      collection: "pack",
      position: 1,
      url: "https://img/1h.png",
      meta: { ticker: "BTCUSDT", timeframe: "1h" },
    },
  ]);
});

test("картинки нет — снятие всё равно уходит текстом", async () => {
  const inbox = new Inbox();
  const media = new MemoryMedia();
  const dispatch = makeDispatch({
    events: { load: async () => ({ events: londonOpenAndSweep(), imageUrl: null }) },
    inbox,
    media,
  });

  await dispatch.execute(instrument, now);
  assert.equal(inbox.documents.length, 0);
  assert.equal(inbox.texts.includes("London открылась"), true);
  assert.equal(
    inbox.texts.some((item) => item.includes("<b>Session liquidity sweep</b>")),
    true,
  );
  assert.equal(inbox.texts.some((item) => item.includes("Open annotated screenshot")), false);
  assert.deepEqual(media.imports, []);
});

test("Telegram упал на снятии: открытие уже ушло, карточка уйдёт следующим тиком", async () => {
  const inbox = new Inbox();
  let sweepFails = 1;
  const dispatch = makeDispatch({
    telegram: {
      sendDocument: async () => {
        throw new Error("sendDocument не должен вызываться");
      },
      sendText: async (_chat, text) => {
        if (text.includes("Session liquidity sweep") && sweepFails > 0) {
          sweepFails -= 1;
          throw new Error("Telegram sendMessage: timeout");
        }
        inbox.texts.push(text);
      },
    },
    inbox,
  });

  await assert.rejects(() => dispatch.execute(instrument, now), /sendMessage/);
  assert.deepEqual(inbox.texts, ["London открылась"]);
  assert.equal(inbox.documents.length, 0);

  await dispatch.execute(instrument, now);
  assert.equal(inbox.documents.length, 0);
  assert.equal(inbox.texts[0], "London открылась");
  assert.match(inbox.texts[1] ?? "", /<b>Session liquidity sweep<\/b>/);
});

function makeDispatch(opts: {
  events?: SessionEventsPort;
  telegram?: TelegramGatewayPort;
  inbox?: Inbox;
  ledger?: MemoryLedger;
  media?: MemoryMedia;
}): DispatchScheduledSignalsUseCase {
  const inbox = opts.inbox ?? new Inbox();
  const user = User.register(TelegramChatId.from("1"));
  return new DispatchScheduledSignalsUseCase(
    new StaticSubscriptions([Subscription.open(user.id, instrument)]),
    new StaticUsers([user]),
    opts.events ?? { load: async () => londonSweptSnapshot() },
    opts.telegram ?? inbox,
    opts.ledger ?? new MemoryLedger(),
    opts.media ?? new MemoryMedia(),
  );
}

function londonSweptSnapshot(): SessionEventsSnapshot {
  return {
    events: londonOpenAndSweep(),
    imageUrl: "https://img/1h.png",
  };
}

function londonOpenAndSweep(): SessionEventsSnapshot["events"] {
  return [
    { id: "session-open:BTCUSDT:London:1", text: "London открылась", kind: "open" },
    {
      id: "session-liquidity:BTCUSDT:1:high",
      text: "Снятие сессионной ликвидности\nBSL · Tokyo → London\nснят хай 77902 на 2026-09-03T07:00 UTC",
      kind: "liquidity",
    },
  ];
}

class MemoryMedia implements MediaStore {
  imports: ImportMedia[] = [];

  async importFromUrl(input: ImportMedia): Promise<MediaFile> {
    this.imports.push(input);
    return {
      id: "22222222-2222-2222-2222-222222222222",
      ownerType: input.ownerType,
      ownerId: input.ownerId,
      collection: input.collection,
      position: input.position,
      r2Key: "media/22222222-2222-2222-2222-222222222222",
      contentType: "image/png",
      publicUrl: "https://media.test/media/22222222-2222-2222-2222-222222222222",
      createdAt: 1,
      meta: input.meta ?? {},
    };
  }

  async getById(): Promise<{ file: MediaFile; body: Uint8Array } | null> {
    return null;
  }
}

class Inbox implements TelegramGatewayPort {
  texts: string[] = [];
  documents: Array<{ caption: string; fileUrl: string }> = [];

  async sendDocument(message: { caption: string; fileUrl: string }): Promise<void> {
    this.documents.push({ caption: message.caption, fileUrl: message.fileUrl });
  }

  async sendText(_chat: TelegramChatId, text: string): Promise<void> {
    this.texts.push(text);
  }
}

class MemoryLedger implements NoticeLedger {
  private readonly seen = new Set<string>();

  get size(): number {
    return this.seen.size;
  }

  async exists(id: string): Promise<boolean> {
    return this.seen.has(id);
  }

  async claim(id: string): Promise<boolean> {
    if (this.seen.has(id)) {
      return false;
    }
    this.seen.add(id);
    return true;
  }
}

class StaticSubscriptions implements SubscriptionRepository {
  constructor(private readonly items: Subscription[]) {}

  async save(): Promise<void> {}

  async findActiveByInstrument(): Promise<Subscription[]> {
    return this.items;
  }
}

class StaticUsers implements UserRepository {
  constructor(private readonly items: User[]) {}

  async findById(id: User["id"]): Promise<User | null> {
    return this.items.find((item) => item.id.equals(id)) ?? null;
  }

  async findByChatId(): Promise<User | null> {
    return this.items[0] ?? null;
  }

  async save(): Promise<void> {}
}
