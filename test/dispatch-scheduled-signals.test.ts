import assert from "node:assert/strict";
import { test } from "node:test";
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
  const dispatch = makeDispatch({ inbox });

  await dispatch.execute(instrument, now);
  await dispatch.execute(instrument, now);

  assert.deepEqual(inbox.texts, ["London открылась"]);
  assert.equal(inbox.documents.length, 1);
  assert.equal(inbox.documents[0]?.fileUrl, "https://img/1h.png");
  assert.match(inbox.documents[0]?.caption ?? "", /BSL · Tokyo → London/);
});

test("картинки нет — снятие всё равно уходит текстом", async () => {
  const inbox = new Inbox();
  const dispatch = makeDispatch({
    events: { load: async () => ({ notices: londonOpenAndSweep(), imageUrl: null }) },
    inbox,
  });

  await dispatch.execute(instrument, now);
  assert.equal(inbox.documents.length, 0);
  assert.equal(inbox.texts.includes("London открылась"), true);
  assert.equal(
    inbox.texts.some((item) => item.startsWith("Снятие сессионной ликвидности")),
    true,
  );
});

test("Telegram упал на файле: открытие уже ушло, снятие уйдёт следующим тиком", async () => {
  const inbox = new Inbox();
  let fileFails = 1;
  const dispatch = makeDispatch({
    telegram: {
      sendDocument: async (message) => {
        if (fileFails > 0) {
          fileFails -= 1;
          throw new Error("Telegram sendDocument: timeout");
        }
        inbox.documents.push({ caption: message.caption, fileUrl: message.fileUrl });
      },
      sendText: async (_chat, text) => {
        inbox.texts.push(text);
      },
    },
    inbox,
  });

  await assert.rejects(() => dispatch.execute(instrument, now), /sendDocument/);
  assert.deepEqual(inbox.texts, ["London открылась"]);
  assert.equal(inbox.documents.length, 0);

  await dispatch.execute(instrument, now);
  assert.equal(inbox.documents.length, 1);
  assert.match(inbox.documents[0]?.caption ?? "", /BSL · Tokyo → London/);
  assert.deepEqual(inbox.texts, ["London открылась"]);
});

function makeDispatch(opts: {
  events?: SessionEventsPort;
  telegram?: TelegramGatewayPort;
  inbox?: Inbox;
  ledger?: MemoryLedger;
}): DispatchScheduledSignalsUseCase {
  const inbox = opts.inbox ?? new Inbox();
  const user = User.register(TelegramChatId.from("1"));
  return new DispatchScheduledSignalsUseCase(
    new StaticSubscriptions([Subscription.open(user.id, instrument)]),
    new StaticUsers([user]),
    opts.events ?? { load: async () => londonSweptSnapshot() },
    opts.telegram ?? inbox,
    opts.ledger ?? new MemoryLedger(),
  );
}

function londonSweptSnapshot(): SessionEventsSnapshot {
  return {
    notices: londonOpenAndSweep(),
    imageUrl: "https://img/1h.png",
  };
}

function londonOpenAndSweep(): SessionEventsSnapshot["notices"] {
  return [
    { id: "session-open:BTCUSDT:London:1", text: "London открылась", kind: "open" },
    {
      id: "session-liquidity:BTCUSDT:1:high",
      text: "Снятие сессионной ликвидности\nBSL · Tokyo → London\nснят хай 77902 на 2026-09-03T07:00 UTC",
      kind: "liquidity",
    },
  ];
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
