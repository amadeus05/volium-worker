import { AggregateRoot } from "@volium/shared-kernel";
import { TelegramChatId } from "./telegram-chat-id.ts";
import { UserId } from "./user-id.ts";

export class User extends AggregateRoot<UserId> {
  private constructor(
    id: UserId,
    private readonly chatId: TelegramChatId,
    private active: boolean,
  ) {
    super(id);
  }

  static register(chatId: TelegramChatId): User {
    return new User(UserId.generate(), chatId, true);
  }

  static restore(id: UserId, chatId: TelegramChatId, active: boolean): User {
    return new User(id, chatId, active);
  }

  get telegramChatId(): TelegramChatId {
    return this.chatId;
  }

  get isActive(): boolean {
    return this.active;
  }

  deactivate(): void {
    this.active = false;
  }
}
