import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RequestChartPackUseCase } from "../application/use-cases/request-chart-pack.use-case.ts";
import { RenderChartClient } from "../infrastructure/charting/render-chart.client.ts";
import { GeminiAnalyzer } from "../infrastructure/llm/gemini-analyzer.ts";
import { BinanceMarketData } from "../infrastructure/market-data/binance-market-data.ts";
import { ActiveSessionGate } from "../domain/session/active-session-gate.ts";
import { TradeProfile } from "../domain/session/trade-profile.ts";
import { Ticker } from "../domain/instrument/ticker.ts";
import { LuxonSessionClock } from "../infrastructure/time/luxon-session.clock.ts";
import type { WorkerEnv } from "../env.d.ts";

const CRON_SECONDS = 5 * 60;
const SYMBOL = "BTCUSDT";

loadDevVars(join(dirname(fileURLToPath(import.meta.url)), "../../.dev.vars"));

const intervalSec = Number(process.argv[2] ?? CRON_SECONDS);
if (!Number.isFinite(intervalSec) || intervalSec <= 0) {
  throw new Error("usage: npx tsx src/scripts/local-cron.ts [intervalSec]");
}

const env = {
  RENDERER_BASE_URL: process.env.RENDERER_BASE_URL ?? "https://volium-render-api.onrender.com",
  RENDERER_SECRET: process.env.RENDERER_SECRET ?? "",
  LLM_API_KEY: process.env.LLM_API_KEY ?? "",
  LLM_MODEL: process.env.LLM_MODEL ?? "gemini-3.6-flash",
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN ?? "",
  TELEGRAM_WEBHOOK_SECRET: process.env.TELEGRAM_WEBHOOK_SECRET ?? "",
  TELEGRAM_LOG_CHAT_ID: "",
} as WorkerEnv;

if (env.LLM_API_KEY === "" || env.RENDERER_SECRET === "") {
  throw new Error("local-cron: LLM_API_KEY и RENDERER_SECRET нужны в .dev.vars");
}

const chartPack = new RequestChartPackUseCase(
  new BinanceMarketData(),
  new RenderChartClient(env),
);
const llm = new GeminiAnalyzer(env);
const sessionGate = new ActiveSessionGate(new LuxonSessionClock());
const profile = TradeProfile.for(Ticker.from(SYMBOL));
if (profile == null) {
  throw new Error(`local-cron: нет торгового профиля для ${SYMBOL}`);
}

console.log(`local-cron ${SYMBOL} каждые ${intervalSec}с · Ctrl+C стоп · Telegram не шлём`);

let round = 0;
for (;;) {
  round += 1;
  const started = Date.now();
  console.log(`\n—— раунд ${round} ${new Date().toISOString()} ——`);
  try {
    if (!sessionGate.contains(started, profile)) {
      console.log("вне указанной сессии — рендер и Gemini не запускаем");
    } else {
      const pack = await chartPack.execute(SYMBOL);
      const analysis = await llm.interpret(pack);
      console.log(analysis.summary);
      for (const point of analysis.points) {
        console.log(`  ${point.ok ? "ok" : "no"} ${point.id}. ${point.why}`);
      }
    }
  } catch (error) {
    console.error("раунд упал", error);
  }

  const waitMs = Math.max(0, intervalSec * 1000 - (Date.now() - started));
  console.log(`следующий раунд через ${Math.ceil(waitMs / 1000)}с`);
  await sleep(waitMs);
}

function loadDevVars(path: string): void {
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return;
  }

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq);
    if (process.env[key] == null || process.env[key] === "") {
      process.env[key] = trimmed.slice(eq + 1);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
