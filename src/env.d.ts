export interface WorkerEnv extends Env {
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  RENDERER_SECRET: string;
  MARKET_EXCHANGE?: string;
}
