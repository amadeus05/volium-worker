import type { UserRepository } from "../../domain/user/user.repository.ts";
import type { User } from "../../domain/user/user.ts";
import type { UserId } from "../../domain/user/user-id.ts";
import type { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";
import type { WorkerEnv } from "../../env.d.ts";

export class D1UserRepository implements UserRepository {
  constructor(private readonly env: WorkerEnv) {}

  findById(_id: UserId): Promise<User | null> {
    void this.env;
    throw new Error("D1UserRepository.findById: not implemented");
  }

  findByChatId(_chatId: TelegramChatId): Promise<User | null> {
    throw new Error("D1UserRepository.findByChatId: not implemented");
  }

  save(_user: User): Promise<void> {
    throw new Error("D1UserRepository.save: not implemented");
  }
}
