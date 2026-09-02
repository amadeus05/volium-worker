import type { RequestChartPackUseCase } from "../../application/use-cases/request-chart-pack.use-case.ts";
import type { WorkerEnv } from "../../env.d.ts";

export class InternalRouter {
  constructor(
    private readonly env: WorkerEnv,
    private readonly chartPack: RequestChartPackUseCase,
  ) {}

  async handle(request: Request): Promise<Response> {
    const token = request.headers.get("Authorization");
    if (token !== `Bearer ${this.env.RENDERER_SECRET}`) {
      return new Response("forbidden", { status: 403 });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/internal/charts") {
      const symbol = url.searchParams.get("symbol")?.trim();
      if (symbol == null || symbol === "") {
        return new Response("symbol required", { status: 400 });
      }

      const pack = await this.chartPack.execute(symbol);
      return Response.json(pack);
    }

    return new Response("ok");
  }
}
