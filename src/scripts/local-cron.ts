import { ActiveSessionGate } from "../domain/session/active-session-gate.ts";
import { TradeProfile } from "../domain/session/trade-profile.ts";
import { Ticker } from "../domain/instrument/ticker.ts";
import { LuxonSessionClock } from "../infrastructure/time/luxon-session.clock.ts";

const CRON_SECONDS = 5 * 60;
const SYMBOL = "BTCUSDT";

const args = process.argv.slice(2);
const skipGate = args.includes("--no-gate");
const intervalRaw = args.find((arg) => arg !== "--no-gate");
const intervalSec = intervalRaw == null ? CRON_SECONDS : Number(intervalRaw);
if (!Number.isFinite(intervalSec) || intervalSec <= 0) {
  throw new Error("usage: npx tsx src/scripts/local-cron.ts [intervalSec] [--no-gate]");
}

const sessionGate = new ActiveSessionGate(new LuxonSessionClock());
const profile = TradeProfile.for(Ticker.from(SYMBOL));
if (profile == null) {
  throw new Error(`local-cron: нет торгового профиля для ${SYMBOL}`);
}

console.log(
  `local-cron ${SYMBOL} каждые ${intervalSec}с · Ctrl+C стоп · LLM выключен${skipGate ? " · гейт выключен" : ""}`,
);

let round = 0;
for (;;) {
  round += 1;
  const started = Date.now();
  console.log(`\n—— раунд ${round} ${new Date().toISOString()} ——`);
  try {
    if (!skipGate && !sessionGate.contains(started, profile)) {
      console.log("вне указанной сессии");
    } else {
      console.log("внутри сессии — рендер и LLM не вызываем");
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
