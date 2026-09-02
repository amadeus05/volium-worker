import type { UserRepository } from "../../domain/user/user.repository.ts";
import { User } from "../../domain/user/user.ts";
import { UserId } from "../../domain/user/user-id.ts";
import { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";
import type { WorkerEnv } from "../../env.d.ts";

type UserRow = {
  id: string;
  telegram_chat_id: string;
  active: number;
};

export class D1UserRepository implements UserRepository {
  constructor(private readonly env: WorkerEnv) {}

  async findById(id: UserId): Promise<User | null> {
    const row = await this.env.DB.prepare("SELECT id, telegram_chat_id, active FROM users WHERE id = ?")
      .bind(id.toString())
      .first<UserRow>();
    return row == null ? null : toUser(row);
  }

  async findByChatId(chatId: TelegramChatId): Promise<User | null> {
    const row = await this.env.DB.prepare(
      "SELECT id, telegram_chat_id, active FROM users WHERE telegram_chat_id = ?",
    )
      .bind(chatId.toString())
      .first<UserRow>();
    return row == null ? null : toUser(row);
  }

  async save(user: User): Promise<void> {
    await this.env.DB.prepare(
      `INSERT INTO users (id, telegram_chat_id, active)
       VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         telegram_chat_id = excluded.telegram_chat_id,
         active = excluded.active`,
    )
      .bind(user.id.toString(), user.telegramChatId.toString(), user.isActive ? 1 : 0)
      .run();
  }
}

function toUser(row: UserRow): User {
  return User.restore(UserId.from(row.id), TelegramChatId.from(row.telegram_chat_id), row.active === 1);
}
