export interface WorkerEnv extends Env {
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  RENDERER_SECRET: string;
  LLM_API_KEY: string;
  LLM_MODEL: string;
  MARKET_EXCHANGE?: string;
  MEDIA: R2Bucket;
  MEDIA_PUBLIC_BASE_URL: string;
}
