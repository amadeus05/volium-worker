import { RequestChartPackUseCase } from "../application/use-cases/request-chart-pack.use-case.ts";
import { RenderChartClient } from "../infrastructure/charting/render-chart.client.ts";
import { RendererKlinesClient } from "../infrastructure/charting/renderer-klines.client.ts";

const env = {
  RENDERER_BASE_URL: process.env.RENDERER_BASE_URL ?? "http://localhost:8000",
  RENDERER_SECRET: process.env.RENDERER_SECRET ?? "dev-secret",
};

const symbol = process.argv[2] ?? "BTCUSDT";
const pack = await new RequestChartPackUseCase(
  new RendererKlinesClient(env),
  new RenderChartClient(env),
).execute(symbol);

console.log(JSON.stringify(pack, null, 2));
