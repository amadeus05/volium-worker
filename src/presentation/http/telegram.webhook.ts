import type { WorkerEnv } from "../../env.d.ts";
import type { RegisterOrGetUserUseCase } from "../../application/use-cases/register-or-get-user.use-case.ts";

export class TelegramWebhookHandler {
  constructor(
    private readonly env: WorkerEnv,
    private readonly registerOrGetUser: RegisterOrGetUserUseCase,
  ) {}

  async handle(request: Request): Promise<Response> {
    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    if (secret !== this.env.TELEGRAM_WEBHOOK_SECRET) {
      return new Response("forbidden", { status: 403 });
    }

    void this.registerOrGetUser;
    return new Response("ok");
  }
}
