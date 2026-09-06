import type { WorkerEnv } from "../../env.d.ts";
import type { AnalyzeCurrentChartsUseCase } from "../../application/use-cases/analyze-current-charts.use-case.ts";
import type { RegisterOrGetUserUseCase } from "../../application/use-cases/register-or-get-user.use-case.ts";
import type { SubscribeToInstrumentUseCase } from "../../application/use-cases/subscribe-to-instrument.use-case.ts";
import type { TelegramGatewayPort } from "../../application/ports/telegram-gateway.port.ts";

type TelegramUpdate = {
  message?: {
    chat?: { id?: number };
    text?: string;
  };
};

export class TelegramWebhookHandler {
  constructor(
    private readonly env: WorkerEnv,
    private readonly registerOrGetUser: RegisterOrGetUserUseCase,
    private readonly subscribeToInstrument: SubscribeToInstrumentUseCase,
    private readonly telegram: TelegramGatewayPort,
    private readonly analyzeCharts: AnalyzeCurrentChartsUseCase,
  ) {}

  async handle(request: Request): Promise<Response> {
    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    if (secret !== this.env.TELEGRAM_WEBHOOK_SECRET) {
      return new Response("forbidden", { status: 403 });
    }

    const update = (await request.json()) as TelegramUpdate;
    const chatId = update.message?.chat?.id;
    const command = commandName(update.message?.text ?? "");
    if (chatId == null || (command !== "/start" && command !== "/analyze")) {
      return new Response("ok");
    }

    if (command === "/analyze") {
      // Не waitUntil: у HTTP-вызова ~30 с после ответа, а пак + Gemini обычно дольше.
      // Пока Telegram держит вебхук, воркер живёт и успевает заменить статус.
      await this.runAnalyze(chatId);
      return new Response("ok");
    }

    await this.start(chatId);
    return new Response("ok");
  }

  private async start(chatId: number): Promise<void> {
    const registered = await this.registerOrGetUser.execute(chatId);
    if (!registered.isOk) {
      return;
    }

    await this.subscribeToInstrument.execute({
      userId: registered.value.id,
      ticker: "BTCUSDT",
      timeframe: "1h",
    });
    await this.telegram.sendText(
      registered.value.telegramChatId,
      "You're in. Subscribed to BTCUSDT 1h — signals come on the cron. /analyze — current 1D / 1H / 5m + AI.",
    );
  }

  private async runAnalyze(chatId: number): Promise<void> {
    const registered = await this.registerOrGetUser.execute(chatId);
    if (!registered.isOk) {
      return;
    }
    await this.analyzeCharts.execute(registered.value.telegramChatId);
  }
}

function commandName(text: string): string {
  const raw = text.trim().split(/\s+/)[0] ?? "";
  return raw.split("@")[0] ?? "";
}
