import type { OutgoingDocument, TelegramGatewayPort } from "../../application/ports/telegram-gateway.port.ts";
import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";
import type { WorkerEnv } from "../../env.d.ts";

const DOCUMENT_CAPTION_LIMIT = 1024;
const TEXT_LIMIT = 4096;

type TelegramApiResponse = {
  ok: boolean;
  description?: string;
  result?: { message_id?: number };
};

export class TelegramHttpGateway implements TelegramGatewayPort {
  constructor(private readonly env: WorkerEnv) {}

  async sendDocument(message: OutgoingDocument): Promise<void> {
    await this.call("sendDocument", {
      chat_id: message.chatId.toString(),
      document: message.fileUrl,
      caption: clip(message.caption, DOCUMENT_CAPTION_LIMIT),
    });
  }

  async sendText(chatId: TelegramChatId, text: string): Promise<number> {
    return this.call("sendMessage", {
      chat_id: chatId.toString(),
      text: clip(text, TEXT_LIMIT),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });
  }

  async deleteMessage(chatId: TelegramChatId, messageId: number): Promise<void> {
    await this.call("deleteMessage", {
      chat_id: chatId.toString(),
      message_id: messageId,
    });
  }

  private async call(method: string, payload: Record<string, unknown>): Promise<number> {
    const response = await fetch(`https://api.telegram.org/bot${this.env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const body = (await response.json()) as TelegramApiResponse;
    if (!response.ok || !body.ok) {
      throw new Error(`Telegram ${method}: ${body.description ?? String(response.status)}`);
    }
    return body.result?.message_id ?? 0;
  }
}

function clip(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max);
}
