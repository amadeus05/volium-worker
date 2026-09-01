import { Result } from "@volium/shared-kernel";
import { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";
import { User } from "../../domain/user/user.ts";
import type { UserRepository } from "../../domain/user/user.repository.ts";

export class RegisterOrGetUserUseCase {
  constructor(private readonly users: UserRepository) {}

  async execute(rawChatId: number | string): Promise<Result<User>> {
    const chatId = TelegramChatId.from(rawChatId);
    const existing = await this.users.findByChatId(chatId);

    if (existing) {
      return Result.ok(existing);
    }

    const user = User.register(chatId);
    await this.users.save(user);
    return Result.ok(user);
  }
}
