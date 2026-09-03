import assert from "node:assert/strict";
import { test } from "node:test";
import { DateTime } from "luxon";
import type { Candle } from "../src/application/ports/market-data.port.ts";
import type { NoticeLedger } from "../src/application/ports/notice-ledger.port.ts";
import type { TelegramGatewayPort } from "../src/application/ports/telegram-gateway.port.ts";
import { DispatchScheduledSignalsUseCase } from "../src/application/use-cases/dispatch-scheduled-signals.use-case.ts";
import { Instrument } from "../src/domain/instrument/instrument.ts";
import { Ticker } from "../src/domain/instrument/ticker.ts";
import { Timeframe } from "../src/domain/instrument/timeframe.ts";
import { SessionNotices } from "../src/domain/session/session-notices.ts";
import { TradeProfile } from "../src/domain/session/trade-profile.ts";
import { Subscription } from "../src/domain/subscription/subscription.ts";
import { User } from "../src/domain/user/user.ts";
import { TelegramChatId } from "../src/domain/user/telegram-chat-id.ts";
import type { UserRepository } from "../src/domain/user/user.repository.ts";
import type { SubscriptionRepository } from "../src/domain/subscription/subscription.repository.ts";
import { LuxonSessionClock } from "../src/infrastructure/time/luxon-session.clock.ts";

const clock = new LuxonSessionClock();
const notices = new SessionNotices(clock);
const btc = TradeProfile.btc();
const instrument = Instrument.of(Ticker.from("BTCUSDT"), Timeframe.from("1h"));

function utc(iso: string): number {
  return DateTime.fromISO(iso, { zone: "utc" }).toMillis();
}

test("лето: London открылась в 07:00 UTC и закрылась в 11:00", () => {
  const open = notices.list("BTCUSDT", btc, [], utc("2026-09-02T07:00:00Z"));
  assert.deepEqual(
    open.map((item) => item.text),
    ["London открылась"],
  );

  const stillOpen = notices.list("BTCUSDT", btc, [], utc("2026-09-02T10:59:59Z"));
  assert.equal(stillOpen.some((item) => item.text === "London открылась"), true);
  assert.equal(stillOpen.some((item) => item.text.includes("закрылась")), false);

  const closed = notices.list("BTCUSDT", btc, [], utc("2026-09-02T11:00:00Z"));
  assert.deepEqual(
    closed.map((item) => item.text),
    ["London закрылась"],
  );
});

test("лето: New York открылась в 13:30 UTC", () => {
  const listed = notices.list("BTCUSDT", btc, [], utc("2026-09-02T13:30:00Z"));
  assert.equal(listed.some((item) => item.text === "New York открылась"), true);
  assert.equal(listed.some((item) => item.text === "London закрылась"), true);
});

test("зима: London 08:00 UTC, New York 14:30 UTC", () => {
  const london = notices.list("BTCUSDT", btc, [], utc("2026-01-15T08:00:00Z"));
  assert.deepEqual(
    london.map((item) => item.text),
    ["London открылась"],
  );
  const ny = notices.list("BTCUSDT", btc, [], utc("2026-01-15T14:30:00Z"));
  assert.equal(ny.some((item) => item.text === "New York открылась"), true);
});

test("снятие сессионной ликвидности только из lookback", () => {
  const candles = hours("2026-09-02", {
    "01:00": { high: 77372, low: 76718.48 },
    "03:00": { high: 77792, low: 77314.51 },
    "09:00": { high: 77049.4, low: 76484.64 },
  });

  const atSweep = notices.list("BTCUSDT", btc, candles, utc("2026-09-02T09:05:00Z"));
  assert.equal(
    atSweep.some((item) => item.text.startsWith("Снятие сессионной ликвидности")),
    true,
  );

  const later = notices.list("BTCUSDT", btc, candles, utc("2026-09-02T12:00:00Z"));
  assert.equal(
    later.some((item) => item.text.startsWith("Снятие сессионной ликвидности")),
    false,
  );
});

test("крон шлёт открытие один раз", async () => {
  const user = User.register(TelegramChatId.from("1"));
  const sent: string[] = [];
  const renders: string[] = [];
  const ledger = new MemoryLedger();
  const dispatch = new DispatchScheduledSignalsUseCase(
    new StaticSubscriptions([Subscription.open(user.id, instrument)]),
    new StaticUsers([user]),
    { loadSnapshot: async () => ({ candles: [] }) },
    {
      render: async (request) => {
        renders.push(request.timeframe);
        return { requestId: request.requestId, imageUrl: "https://img/1h.png", contentType: "image/png" };
      },
    },
    {
      sendPhoto: async () => undefined,
      sendText: async (_chat, text) => {
        sent.push(text);
      },
    } satisfies TelegramGatewayPort,
    ledger,
    clock,
  );

  const now = utc("2026-09-02T07:00:00Z");
  await dispatch.execute(instrument, now);
  await dispatch.execute(instrument, now);
  assert.deepEqual(sent, ["London открылась"]);
  assert.deepEqual(renders, []);
});

test("снятие сессионной ликвидности уходит фото 1H", async () => {
  const user = User.register(TelegramChatId.from("1"));
  const photos: Array<{ caption: string; imageUrl: string }> = [];
  const texts: string[] = [];
  const dispatch = new DispatchScheduledSignalsUseCase(
    new StaticSubscriptions([Subscription.open(user.id, instrument)]),
    new StaticUsers([user]),
    { loadSnapshot: async () => ({ candles: hours("2026-09-02", {
      "01:00": { high: 77372, low: 76718.48 },
      "03:00": { high: 77792, low: 77314.51 },
      "09:00": { high: 77049.4, low: 76484.64 },
    }) }) },
    {
      render: async (request) => {
        assert.equal(request.timeframe, "1h");
        assert.equal(request.layers?.sweeps, true);
        return { requestId: request.requestId, imageUrl: "https://img/1h.png", contentType: "image/png" };
      },
    },
    {
      sendPhoto: async (message) => {
        photos.push({ caption: message.caption, imageUrl: message.imageUrl });
      },
      sendText: async (_chat, text) => {
        texts.push(text);
      },
    } satisfies TelegramGatewayPort,
    new MemoryLedger(),
    clock,
  );

  await dispatch.execute(instrument, utc("2026-09-02T09:05:00Z"));
  assert.deepEqual(texts, ["London открылась"]);
  assert.equal(photos.length, 1);
  assert.equal(photos[0]?.imageUrl, "https://img/1h.png");
  assert.match(photos[0]?.caption ?? "", /Снятие сессионной ликвидности/);
});

function hours(day: string, overlay: Record<string, { high: number; low: number }>): Candle[] {
  const candles: Candle[] = [];
  for (let hour = 0; hour < 20; hour += 1) {
    const openTime = DateTime.fromISO(`${day}T00:00:00Z`, { zone: "utc" })
      .plus({ hours: hour })
      .toMillis();
    const key = DateTime.fromMillis(openTime, { zone: "utc" }).toFormat("HH:mm");
    const marked = overlay[key];
    candles.push({
      openTime,
      open: 77000,
      high: marked?.high ?? 77500,
      low: marked?.low ?? 76800,
      close: 77200,
      volume: 1,
    });
  }
  return candles;
}

class MemoryLedger implements NoticeLedger {
  private readonly seen = new Set<string>();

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
