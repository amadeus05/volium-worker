import type { ChartPack } from "../ports/chart-pack.ts";
import type { LlmAnalyzerPort } from "../ports/llm-analyzer.port.ts";
import type { TelegramGatewayPort } from "../ports/telegram-gateway.port.ts";
import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";
import { enforceChartAnalysis } from "./enforce-chart-analysis.ts";
import { formatChartAnalysis } from "./format-chart-analysis.ts";

export type ChartPackLoader = {
  execute(symbol: string): Promise<ChartPack>;
};

const STATUS = "Analyzing charts…";
const FAIL = "Analysis failed.";
const DEADLINE_MS = 55_000;

export class AnalyzeCurrentChartsUseCase {
  constructor(
    private readonly charts: ChartPackLoader,
    private readonly llm: LlmAnalyzerPort,
    private readonly telegram: TelegramGatewayPort,
    private readonly deadlineMs = DEADLINE_MS,
  ) {}

  async execute(chatId: TelegramChatId, symbol = "BTCUSDT"): Promise<void> {
    const statusId = await this.telegram.sendText(chatId, STATUS);
    try {
      await withTimeout(this.run(chatId, statusId, symbol), this.deadlineMs);
    } catch (error) {
      console.error("analyze", error);
      await this.replaceStatus(chatId, statusId, failText(error));
    }
  }

  private async run(chatId: TelegramChatId, statusId: number, symbol: string): Promise<void> {
    const pack = await this.charts.execute(symbol);
    console.log("analyze pack", pack.symbol, pack.lastPrice);
    const analysis = enforceChartAnalysis(await this.llm.interpret(pack), pack);
    console.log("analyze verdict", analysis.verdict, analysis.direction, analysis.score);
    await this.replaceStatus(chatId, statusId, formatChartAnalysis(analysis, pack));
  }

  private async replaceStatus(chatId: TelegramChatId, statusId: number, text: string): Promise<void> {
    try {
      await this.telegram.deleteMessage(chatId, statusId);
    } catch {
      // статус мог уже исчезнуть — всё равно пишем итог
    }
    await this.telegram.sendText(chatId, text);
  }
}

function failText(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("timeout") || message.includes("aborted") || message.includes("AbortError")) {
    return `${FAIL} timeout`;
  }
  if (message.startsWith("Renderer") || message.includes("Renderer") || /image \d{3}/.test(message)) {
    return `${FAIL} renderer`;
  }
  if (message.includes("empty reply") || message.includes("invalid json")) {
    return `${FAIL} empty model reply`;
  }
  if (message.startsWith("Gemini") || message.includes("GeminiAnalyzer")) {
    const reason = clipReason(message);
    return reason == null ? `${FAIL} model` : `${FAIL} model — ${reason}`;
  }
  return FAIL;
}

function clipReason(message: string): string | null {
  const cleaned = message
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^Gemini(?:Analyzer)?[:\s]*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned === "" ? null : cleaned.slice(0, 90);
}

function withTimeout(promise: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Analysis timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
