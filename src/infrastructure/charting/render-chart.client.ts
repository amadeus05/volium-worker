import type { ChartRendererPort } from "../../application/ports/chart-renderer.port.ts";
import type { RenderChartRequest, RenderChartResponse } from "@volium/contracts";
import type { WorkerEnv } from "../../env.d.ts";

export class RenderChartClient implements ChartRendererPort {
  constructor(private readonly env: WorkerEnv) {}

  render(_request: RenderChartRequest): Promise<RenderChartResponse> {
    void this.env;
    throw new Error("RenderChartClient.render: not implemented");
  }
}
