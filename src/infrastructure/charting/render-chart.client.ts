import type { RenderChartRequest, RenderChartResponse } from "@volium/contracts";
import type { ChartRendererPort } from "../../application/ports/chart-renderer.port.ts";

type RendererEnv = {
  RENDERER_BASE_URL: string;
  RENDERER_SECRET: string;
};

export class RenderChartClient implements ChartRendererPort {
  constructor(private readonly env: RendererEnv) {}

  async render(request: RenderChartRequest): Promise<RenderChartResponse> {
    const response = await fetch(new URL("/render", this.env.RENDERER_BASE_URL), {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.env.RENDERER_SECRET}`,
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`Renderer ${response.status}: ${await response.text()}`);
    }

    const payload = (await response.json()) as Partial<RenderChartResponse>;
    if (
      typeof payload.requestId !== "string" ||
      typeof payload.imageUrl !== "string" ||
      payload.contentType !== "image/png"
    ) {
      throw new Error("Renderer: unexpected response");
    }

    return {
      requestId: payload.requestId,
      imageUrl: payload.imageUrl,
      contentType: "image/png",
    };
  }
}
