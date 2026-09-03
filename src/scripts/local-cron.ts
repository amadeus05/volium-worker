import { BinanceMarketData } from "../infrastructure/market-data/binance-market-data.ts";
import { Instrument } from "../domain/instrument/instrument.ts";
import { Ticker } from "../domain/instrument/ticker.ts";
import { Timeframe } from "../domain/instrument/timeframe.ts";
import { SessionNotices } from "../domain/session/session-notices.ts";
import { TradeProfile } from "../domain/session/trade-profile.ts";
import { LuxonSessionClock } from "../infrastructure/time/luxon-session.clock.ts";

const CRON_SECONDS = 5 * 60;
const SYMBOL = "BTCUSDT";

const args = process.argv.slice(2);
const intervalRaw = args.find((arg) => arg !== "--no-gate");
const intervalSec = intervalRaw == null ? CRON_SECONDS : Number(intervalRaw);
if (!Number.isFinite(intervalSec) || intervalSec <= 0) {
  throw new Error("usage: npx tsx src/scripts/local-cron.ts [intervalSec]");
}

const clock = new LuxonSessionClock();
const notices = new SessionNotices(clock);
const marketData = new BinanceMarketData();
const instrument = Instrument.of(Ticker.from(SYMBOL), Timeframe.from("1h"));
const profile = TradeProfile.for(instrument.ticker);
if (profile == null) {
  throw new Error(`local-cron: нет торгового профиля для ${SYMBOL}`);
}

const claimed = new Set<string>();

console.log(`local-cron ${SYMBOL} каждые ${intervalSec}с · Ctrl+C стоп · Telegram не шлём`);

let round = 0;
for (;;) {
  round += 1;
  const started = Date.now();
  console.log(`\n—— раунд ${round} ${new Date().toISOString()} ——`);
  try {
    const hourly = (await marketData.loadSnapshot(instrument)).candles;
    const pending = notices.list(SYMBOL, profile, hourly, started);
    const fresh = pending.filter((notice) => !claimed.has(notice.id));
    if (fresh.length === 0) {
      console.log("новых уведомлений нет");
    }
    for (const notice of fresh) {
      claimed.add(notice.id);
      console.log(notice.text);
      console.log("---");
    }
  } catch (error) {
    console.error("раунд упал", error);
  }

  const waitMs = Math.max(0, intervalSec * 1000 - (Date.now() - started));
  console.log(`следующий раунд через ${Math.ceil(waitMs / 1000)}с`);
  await sleep(waitMs);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
