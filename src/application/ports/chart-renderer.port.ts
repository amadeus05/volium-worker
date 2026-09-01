import type { RenderChartRequest, RenderChartResponse } from "@volium/contracts";

export interface ChartRendererPort {
  render(request: RenderChartRequest): Promise<RenderChartResponse>;
}
