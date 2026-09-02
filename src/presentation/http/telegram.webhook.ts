import type { WorkerEnv } from "../../env.d.ts";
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
  ) {}

  async handle(request: Request): Promise<Response> {
    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    if (secret !== this.env.TELEGRAM_WEBHOOK_SECRET) {
      return new Response("forbidden", { status: 403 });
    }

    const update = (await request.json()) as TelegramUpdate;
    const chatId = update.message?.chat?.id;
    const text = update.message?.text ?? "";
    if (chatId == null || !text.startsWith("/start")) {
      return new Response("ok");
    }

    const registered = await this.registerOrGetUser.execute(chatId);
    if (!registered.isOk) {
      return new Response("ok");
    }

    await this.subscribeToInstrument.execute({
      userId: registered.value.id,
      ticker: "BTCUSDT",
      timeframe: "1h",
    });
    await this.telegram.sendText(
      registered.value.telegramChatId,
      "Ты в деле. Подписал на BTCUSDT 1h — сигналы придут по крону.",
    );

    return new Response("ok");
  }
}
