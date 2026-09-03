export interface WorkerEnv extends Env {
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_LOG_CHAT_ID: string;
  RENDERER_SECRET: string;
  LLM_API_KEY: string;
  LLM_MODEL: string;
  MARKET_EXCHANGE?: string;
}
