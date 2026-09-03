import type { ChartPack } from "../../application/ports/chart-pack.ts";
import type { ChartAnalysis, LlmAnalyzerPort } from "../../application/ports/llm-analyzer.port.ts";
import { parseChartAnalysis } from "./parse-chart-analysis.ts";
import { SMC_SYSTEM_PROMPT } from "./smc-system-prompt.ts";

type GeminiEnv = {
  LLM_API_KEY: string;
  LLM_MODEL: string;
};

type GeminiErrorBody = { error?: { message?: string } };

type GeminiGenerateBody = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
};

export class GeminiAnalyzer implements LlmAnalyzerPort {
  constructor(private readonly env: GeminiEnv) {}

  async interpret(pack: ChartPack): Promise<ChartAnalysis> {
    const [daily, hourly, fiveMin] = await Promise.all([
      this.loadImage(pack.daily.imageUrl),
      this.loadImage(pack.hourly.imageUrl),
      this.loadImage(pack.fiveMin.imageUrl),
    ]);

    const asOf = pack.asOfUtc ?? new Date().toISOString();
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.env.LLM_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.env.LLM_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SMC_SYSTEM_PROMPT }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: [
                    `Тикер ${pack.symbol}.`,
                    `Последняя закрытая свеча (UTC): ${asOf}.`,
                    "Фото по порядку: 1 — 1D, 2 — 1H сессии+BSL/SSL, 3 — 5m зона входа.",
                  ].join(" "),
                },
                { text: "Фото 1 — 1D, старший тренд." },
                { inlineData: daily },
                { text: "Фото 2 — 1H, сессии и снятие ликвидности." },
                { inlineData: hourly },
                { text: "Фото 3 — 5m, модель входа." },
                { inlineData: fiveMin },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 2048,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: "MEDIUM" },
            responseSchema: {
              type: "OBJECT",
              properties: {
                verdict: { type: "STRING", enum: ["enter", "skip", "wait"] },
                direction: { type: "STRING", enum: ["long", "short", "neutral"] },
                score: { type: "INTEGER" },
                summary: { type: "STRING" },
                mainRisk: { type: "STRING" },
                entry: { type: "NUMBER", nullable: true },
                sl: { type: "NUMBER", nullable: true },
                tp: { type: "NUMBER", nullable: true },
                points: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      id: { type: "INTEGER" },
                      ok: { type: "BOOLEAN" },
                      why: { type: "STRING" },
                    },
                    required: ["id", "ok", "why"],
                  },
                },
              },
              required: ["verdict", "direction", "score", "summary", "mainRisk", "points"],
            },
          },
        }),
      },
    );

    const payload = (await response.json()) as GeminiGenerateBody & GeminiErrorBody;
    if (!response.ok) {
      throw new Error(`Gemini ${response.status}: ${payload.error?.message ?? "request failed"}`);
    }

    const text =
      payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    return parseChartAnalysis(text, "GeminiAnalyzer");
  }

  private async loadImage(imageUrl: string): Promise<{ mimeType: string; data: string }> {
    const response = await fetch(imageUrl);
    if (!response.ok) {
      throw new Error(`GeminiAnalyzer: image ${response.status} from ${imageUrl}`);
    }

    const mimeType = response.headers.get("content-type")?.split(";")[0] ?? "image/png";
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { mimeType, data: bytesToBase64(bytes) };
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
