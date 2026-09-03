import assert from "node:assert/strict";
import { test } from "node:test";
import { DateTime } from "luxon";
import type { Candle } from "../src/application/ports/market-data.port.ts";
import type { ChartRendererPort } from "../src/application/ports/chart-renderer.port.ts";
import type { MarketDataPort } from "../src/application/ports/market-data-provider.port.ts";
import type { NoticeLedger } from "../src/application/ports/notice-ledger.port.ts";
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
import { LuxonSessionClock } from "../src/infrastructure/time/luxon-session.clock.ts";

const clock = new LuxonSessionClock();
const instrument = Instrument.of(Ticker.from("BTCUSDT"), Timeframe.from("1h"));
const now = utc("2026-09-03T07:05:00Z");

test("свечи с Bybit обязательны: ошибка рынка — тик падает, Telegram молчит", async () => {
  const inbox = new Inbox();
  const ledger = new MemoryLedger();
  const dispatch = makeDispatch({
    market: {
      loadSnapshot: async () => {
        throw new Error("Bybit 403");
      },
    },
    inbox,
    ledger,
  });

  await assert.rejects(() => dispatch.execute(instrument, now), /Bybit 403/);
  assert.deepEqual(inbox.texts, []);
  assert.deepEqual(inbox.photos, []);
  assert.equal(ledger.size, 0);
});

test("пустой снимок часовика — тик падает, открытие не claim'ится", async () => {
  const inbox = new Inbox();
  const ledger = new MemoryLedger();
  const dispatch = makeDispatch({
    market: { loadSnapshot: async () => ({ candles: [] }) },
    inbox,
    ledger,
  });

  await assert.rejects(() => dispatch.execute(instrument, now), /нет часовых свечей/);
  assert.deepEqual(inbox.texts, []);
  assert.equal(ledger.size, 0);
});

test("открытие London и BSL Азии уходят вместе, повторный тик молчит", async () => {
  const inbox = new Inbox();
  const dispatch = makeDispatch({ inbox });

  await dispatch.execute(instrument, now);
  await dispatch.execute(instrument, now);

  assert.deepEqual(inbox.texts, ["London открылась"]);
  assert.equal(inbox.photos.length, 1);
  assert.equal(inbox.photos[0]?.imageUrl, "https://img/1h.png");
  assert.match(inbox.photos[0]?.caption ?? "", /BSL · Tokyo → London/);
  assert.equal(inbox.renders, 1);
});

test("рендер упал — снятие всё равно уходит текстом", async () => {
  const inbox = new Inbox();
  const dispatch = makeDispatch({
    charts: {
      render: async () => {
        throw new Error("renderer 503");
      },
    },
    inbox,
  });

  await dispatch.execute(instrument, now);
  assert.equal(inbox.photos.length, 0);
  assert.equal(inbox.texts.includes("London открылась"), true);
  assert.equal(
    inbox.texts.some((item) => item.startsWith("Снятие сессионной ликвидности")),
    true,
  );
});

test("Telegram упал на фото: открытие уже ушло, снятие уйдёт следующим тиком", async () => {
  const inbox = new Inbox();
  let photoFails = 1;
  const dispatch = makeDispatch({
    telegram: {
      sendPhoto: async (message) => {
        if (photoFails > 0) {
          photoFails -= 1;
          throw new Error("Telegram sendPhoto: timeout");
        }
        inbox.photos.push({ caption: message.caption, imageUrl: message.imageUrl });
      },
      sendText: async (_chat, text) => {
        inbox.texts.push(text);
      },
    },
    inbox,
  });

  await assert.rejects(() => dispatch.execute(instrument, now), /sendPhoto/);
  assert.deepEqual(inbox.texts, ["London открылась"]);
  assert.equal(inbox.photos.length, 0);

  await dispatch.execute(instrument, now);
  assert.equal(inbox.photos.length, 1);
  assert.match(inbox.photos[0]?.caption ?? "", /BSL · Tokyo → London/);
  assert.deepEqual(inbox.texts, ["London открылась"]);
});

function makeDispatch(opts: {
  market?: MarketDataPort;
  charts?: ChartRendererPort;
  telegram?: TelegramGatewayPort;
  inbox?: Inbox;
  ledger?: MemoryLedger;
}): DispatchScheduledSignalsUseCase {
  const inbox = opts.inbox ?? new Inbox();
  const user = User.register(TelegramChatId.from("1"));
  return new DispatchScheduledSignalsUseCase(
    new StaticSubscriptions([Subscription.open(user.id, instrument)]),
    new StaticUsers([user]),
    opts.market ?? { loadSnapshot: async () => ({ candles: asiaSweptByLondon() }) },
    opts.charts ?? {
      render: async (request) => {
        inbox.renders += 1;
        assert.equal(request.timeframe, "1h");
        assert.equal(request.layers?.sweeps, true);
        return { requestId: request.requestId, imageUrl: "https://img/1h.png", contentType: "image/png" };
      },
    },
    opts.telegram ?? inbox,
    opts.ledger ?? new MemoryLedger(),
    clock,
  );
}

function asiaSweptByLondon(): Candle[] {
  return hours("2026-09-03", {
    "02:00": { high: 77902, low: 77000 },
    "07:00": { open: 77600, high: 78175, low: 77500, close: 77700 },
  });
}

function hours(day: string, overlay: Record<string, Partial<Candle>> = {}): Candle[] {
  const candles: Candle[] = [];
  for (let hour = 0; hour < 20; hour += 1) {
    const openTime = DateTime.fromISO(`${day}T00:00:00Z`, { zone: "utc" })
      .plus({ hours: hour })
      .toMillis();
    const key = DateTime.fromMillis(openTime, { zone: "utc" }).toFormat("HH:mm");
    const marked = overlay[key] ?? {};
    candles.push({
      openTime,
      open: marked.open ?? 77000,
      high: marked.high ?? 77500,
      low: marked.low ?? 76800,
      close: marked.close ?? 77200,
      volume: 1,
    });
  }
  return candles;
}

function utc(iso: string): number {
  return DateTime.fromISO(iso, { zone: "utc" }).toMillis();
}

class Inbox implements TelegramGatewayPort {
  texts: string[] = [];
  photos: Array<{ caption: string; imageUrl: string }> = [];
  renders = 0;

  async sendPhoto(message: { caption: string; imageUrl: string }): Promise<void> {
    this.photos.push({ caption: message.caption, imageUrl: message.imageUrl });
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
