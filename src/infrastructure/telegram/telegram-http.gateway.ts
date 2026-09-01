import type { TelegramGatewayPort } from "../../application/ports/telegram-gateway.port.ts";
import type { OutgoingPhoto } from "../../application/ports/telegram-gateway.port.ts";
import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";
import type { WorkerEnv } from "../../env.d.ts";

export class TelegramHttpGateway implements TelegramGatewayPort {
  constructor(private readonly env: WorkerEnv) {}

  sendPhoto(_message: OutgoingPhoto): Promise<void> {
    void this.env;
    throw new Error("TelegramHttpGateway.sendPhoto: not implemented");
  }

  sendText(_chatId: TelegramChatId, _text: string): Promise<void> {
    throw new Error("TelegramHttpGateway.sendText: not implemented");
  }
}
