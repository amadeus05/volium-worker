import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChartPack } from "../src/application/ports/chart-pack.ts";
import type { ChartAnalysis, LlmAnalyzerPort } from "../src/application/ports/llm-analyzer.port.ts";
import type { TelegramGatewayPort } from "../src/application/ports/telegram-gateway.port.ts";
import { AnalyzeCurrentChartsUseCase } from "../src/application/use-cases/analyze-current-charts.use-case.ts";
import { TelegramChatId } from "../src/domain/user/telegram-chat-id.ts";

const pack: ChartPack = {
  symbol: "BTCUSDT",
  daily: { requestId: "d", imageUrl: "https://img/1d.png" },
  hourly: { requestId: "h", imageUrl: "https://img/1h.png" },
  fiveMin: { requestId: "m", imageUrl: "https://img/5m.png" },
  asOfUtc: "2026-09-06T09:00:00.000Z",
};

const analysis: ChartAnalysis = {
  verdict: "wait",
  direction: "short",
  score: 3,
  summary: "Sweep is there, 5m has no model.",
  mainRisk: "No confirmation yet.",
  points: [
    { id: 1, ok: true, why: "HTF down" },
    { id: 2, ok: true, why: "Asia BSL swept" },
    { id: 3, ok: true, why: "London window" },
    { id: 4, ok: false, why: "RR unclear" },
    { id: 5, ok: false, why: "No engulfing" },
  ],
  levels: { entry: 79600, sl: 79800, tp: 79000 },
};

test("статус удаляется, остаётся вердикт и ссылки на три скрина", async () => {
  const inbox = new Inbox();
  const llm = new FixedLlm(analysis);
  const analyze = new AnalyzeCurrentChartsUseCase({ execute: async () => pack }, llm, inbox);

  await analyze.execute(TelegramChatId.from("1"));

  assert.deepEqual(inbox.deleted, [1]);
  assert.equal(inbox.texts.includes("Analyzing charts…"), false);
  assert.match(inbox.texts[0] ?? "", /<b>WAIT · short · 3\/5<\/b>/);
  assert.match(inbox.texts[0] ?? "", /limit 79600/);
  assert.match(inbox.texts[0] ?? "", /RR 1:3\.0/);
  assert.match(inbox.texts[0] ?? "", /Sweep is there/);
  assert.match(inbox.texts[0] ?? "", /https:\/\/img\/1d\.png/);
  assert.match(inbox.texts[0] ?? "", /https:\/\/img\/1h\.png/);
  assert.match(inbox.texts[0] ?? "", /https:\/\/img\/5m\.png/);
  assert.equal(llm.seen?.symbol, "BTCUSDT");
});

test("рендер упал — статус уходит, в чат короткая ошибка", async () => {
  const inbox = new Inbox();
  const analyze = new AnalyzeCurrentChartsUseCase(
    {
      execute: async () => {
        throw new Error("Renderer 502");
      },
    },
    new FixedLlm(analysis),
    inbox,
  );

  await analyze.execute(TelegramChatId.from("1"));
  assert.deepEqual(inbox.deleted, [1]);
  assert.deepEqual(inbox.texts, ["Analysis failed. renderer"]);
});

test("таймаут анализа — статус уходит, в чат timeout", async () => {
  const inbox = new Inbox();
  const analyze = new AnalyzeCurrentChartsUseCase(
    {
      execute: () => new Promise(() => {}),
    },
    new FixedLlm(analysis),
    inbox,
    20,
  );

  await analyze.execute(TelegramChatId.from("1"));
  assert.deepEqual(inbox.texts, ["Analysis failed. timeout"]);
});

class Inbox implements TelegramGatewayPort {
  texts: string[] = [];
  deleted: number[] = [];
  private nextId = 1;

  async sendDocument(): Promise<void> {}

  async sendText(_chat: TelegramChatId, text: string): Promise<number> {
    this.texts.push(text);
    return this.nextId++;
  }

  async deleteMessage(_chat: TelegramChatId, messageId: number): Promise<void> {
    this.deleted.push(messageId);
    this.texts = this.texts.filter((item) => item !== "Analyzing charts…");
  }
}

class FixedLlm implements LlmAnalyzerPort {
  seen: ChartPack | undefined;

  constructor(private readonly result: ChartAnalysis) {}

  async interpret(pack: ChartPack): Promise<ChartAnalysis> {
    this.seen = pack;
    return this.result;
  }
}
