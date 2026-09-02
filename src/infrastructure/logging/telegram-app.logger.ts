import { TelegramChatId } from "../../domain/user/telegram-chat-id.ts";
import type { TelegramGatewayPort } from "../../application/ports/telegram-gateway.port.ts";
import {
  LogLevel,
  type AppLogger,
  type LogContext,
  type LogLevel as LogLevelName,
} from "../../application/ports/app-logger.port.ts";

const RANK: Record<LogLevelName, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const LABEL: Record<LogLevelName, string> = {
  debug: "DEBUG",
  info: "INFO",
  warn: "WARN",
  error: "ERROR",
};

const TG_LIMIT = 4096;

export class TelegramAppLogger implements AppLogger {
  private readonly chatId: TelegramChatId | null;
  private readonly minRank: number;

  constructor(
    private readonly telegram: TelegramGatewayPort,
    chatId: string | undefined,
    minLevel: LogLevelName = LogLevel.Info,
  ) {
    const trimmed = chatId?.trim() ?? "";
    this.chatId = trimmed === "" ? null : TelegramChatId.from(trimmed);
    this.minRank = RANK[minLevel];
  }

  debug(message: string, context?: LogContext): Promise<void> {
    return this.write(LogLevel.Debug, message, context);
  }

  info(message: string, context?: LogContext): Promise<void> {
    return this.write(LogLevel.Info, message, context);
  }

  warn(message: string, context?: LogContext): Promise<void> {
    return this.write(LogLevel.Warn, message, context);
  }

  error(message: string, context?: LogContext): Promise<void> {
    return this.write(LogLevel.Error, message, context);
  }

  private async write(level: LogLevelName, message: string, context?: LogContext): Promise<void> {
    const text = format(level, message, context);
    if (level === "error") {
      console.error(text);
    } else if (level === "warn") {
      console.warn(text);
    } else {
      console.log(text);
    }

    if (this.chatId == null || RANK[level] < this.minRank) {
      return;
    }

    try {
      for (const part of split(text, TG_LIMIT)) {
        await this.telegram.sendText(this.chatId, part);
      }
    } catch (error) {
      console.error("TelegramAppLogger: drop", error);
    }
  }
}

function format(level: LogLevelName, message: string, context?: LogContext): string {
  const when = new Date().toISOString().replace(".000Z", "Z");
  const scope = context?.scope == null || context.scope === "" ? "" : `  ${context.scope}`;
  const lines = [`${LABEL[level]}${scope}`, when, message.trim() === "" ? "(empty)" : message.trim()];
  const details = formatError(context?.error);
  if (details != null) {
    lines.push("", details);
  }

  return lines.join("\n");
}

function formatError(error: unknown): string | null {
  if (error == null) {
    return null;
  }

  if (error instanceof Error) {
    return error.stack == null || error.stack === ""
      ? `${error.name}: ${error.message}`
      : error.stack;
  }

  if (typeof error === "string") {
    return error;
  }

  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function split(text: string, max: number): string[] {
  if (text.length <= max) {
    return [text];
  }

  const parts: string[] = [];
  for (let index = 0; index < text.length; index += max) {
    parts.push(text.slice(index, index + max));
  }

  return parts;
}
