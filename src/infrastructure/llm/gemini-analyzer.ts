import type { LlmAnalyzerPort } from "../../application/ports/llm-analyzer.port.ts";
import type { ChartAnalysis } from "../../application/ports/llm-analyzer.port.ts";
import type { WorkerEnv } from "../../env.d.ts";

export class GeminiAnalyzer implements LlmAnalyzerPort {
  constructor(private readonly env: WorkerEnv) {}

  interpret(_imageUrl: string): Promise<ChartAnalysis> {
    void this.env;
    throw new Error("GeminiAnalyzer.interpret: not implemented");
  }
}
