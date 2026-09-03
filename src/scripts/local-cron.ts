import { Instrument } from "../domain/instrument/instrument.ts";
import { Ticker } from "../domain/instrument/ticker.ts";
import { Timeframe } from "../domain/instrument/timeframe.ts";
import { RendererEventsClient } from "../infrastructure/charting/renderer-events.client.ts";

const CRON_SECONDS = 5 * 60;
const SYMBOL = "BTCUSDT";

const args = process.argv.slice(2);
const intervalRaw = args.find((arg) => arg !== "--no-gate");
const intervalSec = intervalRaw == null ? CRON_SECONDS : Number(intervalRaw);
if (!Number.isFinite(intervalSec) || intervalSec <= 0) {
  throw new Error("usage: npx tsx src/scripts/local-cron.ts [intervalSec]");
}

const events = new RendererEventsClient({
  RENDERER_BASE_URL: process.env.RENDERER_BASE_URL ?? "http://localhost:8000",
  RENDERER_SECRET: process.env.RENDERER_SECRET ?? "dev-secret",
});
const instrument = Instrument.of(Ticker.from(SYMBOL), Timeframe.from("1h"));
const claimed = new Set<string>();

console.log(`local-cron ${SYMBOL} каждые ${intervalSec}с · Ctrl+C стоп · Telegram не шлём`);

let round = 0;
for (;;) {
  round += 1;
  const started = Date.now();
  console.log(`\n—— раунд ${round} ${new Date().toISOString()} ——`);
  try {
    const snapshot = await events.load(instrument, started);
    const fresh = snapshot.notices.filter((notice) => !claimed.has(notice.id));
    if (fresh.length === 0) {
      console.log("новых уведомлений нет");
    }
    for (const notice of fresh) {
      claimed.add(notice.id);
      console.log(notice.text);
      if (notice.kind === "liquidity" && snapshot.imageUrl != null) {
        console.log(snapshot.imageUrl);
      }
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
