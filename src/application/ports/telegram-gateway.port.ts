import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";

export type OutgoingDocument = {
  chatId: TelegramChatId;
  fileUrl: string;
  caption: string;
};

export interface TelegramGatewayPort {
  sendDocument(message: OutgoingDocument): Promise<void>;
  sendText(chatId: TelegramChatId, text: string): Promise<number>;
  deleteMessage(chatId: TelegramChatId, messageId: number): Promise<void>;
}
