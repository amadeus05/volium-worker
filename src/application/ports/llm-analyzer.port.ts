import type { ChartPack } from "./chart-pack.ts";

export const AnalysisVerdict = {
  Enter: "enter",
  Skip: "skip",
  Wait: "wait",
} as const;

export type AnalysisVerdict = (typeof AnalysisVerdict)[keyof typeof AnalysisVerdict];

export type ChecklistPoint = {
  id: number;
  ok: boolean;
  why: string;
};

export type ChartAnalysis = {
  summary: string;
  direction: "long" | "short" | "neutral";
  verdict: AnalysisVerdict;
  score: number;
  points: ChecklistPoint[];
  mainRisk: string;
  levels: {
    entry: number | null;
    sl: number | null;
    tp: number | null;
  };
};

export interface LlmAnalyzerPort {
  interpret(pack: ChartPack): Promise<ChartAnalysis>;
}
