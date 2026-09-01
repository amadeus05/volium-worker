export type ChartAnalysis = {
  summary: string;
  direction: "long" | "short" | "neutral";
};

export interface LlmAnalyzerPort {
  interpret(imageUrl: string): Promise<ChartAnalysis>;
}
