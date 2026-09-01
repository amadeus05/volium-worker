import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";

export type OutgoingPhoto = {
  chatId: TelegramChatId;
  imageUrl: string;
  caption: string;
};

export interface TelegramGatewayPort {
  sendPhoto(message: OutgoingPhoto): Promise<void>;
  sendText(chatId: TelegramChatId, text: string): Promise<void>;
}
