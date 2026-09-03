export type RendererClientEnv = {
  RENDERER_BASE_URL: string;
  RENDERER_SECRET: string;
  MARKET_EXCHANGE?: string;
};

export function rendererExchange(env: RendererClientEnv): "bybit" | "binance" {
  return env.MARKET_EXCHANGE === "binance" ? "binance" : "bybit";
}
