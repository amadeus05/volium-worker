import type { ChartPack } from "./chart-pack.ts";

export type ChartAnalysis = {
  summary: string;
  direction: "long" | "short" | "neutral";
};

export interface LlmAnalyzerPort {
  interpret(pack: ChartPack): Promise<ChartAnalysis>;
}
