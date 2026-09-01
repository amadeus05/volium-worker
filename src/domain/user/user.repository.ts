import type { User } from "./user.ts";
import type { TelegramChatId } from "./telegram-chat-id.ts";
import type { UserId } from "./user-id.ts";

export interface UserRepository {
  findById(id: UserId): Promise<User | null>;
  findByChatId(chatId: TelegramChatId): Promise<User | null>;
  save(user: User): Promise<void>;
}
