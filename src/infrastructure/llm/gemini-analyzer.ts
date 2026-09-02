import type { ChartPack } from "../../application/ports/chart-pack.ts";
import type { ChartAnalysis, LlmAnalyzerPort } from "../../application/ports/llm-analyzer.port.ts";
import type { WorkerEnv } from "../../env.d.ts";

const DIRECTIONS = new Set<ChartAnalysis["direction"]>(["long", "short", "neutral"]);

type GeminiErrorBody = { error?: { message?: string } };

type GeminiGenerateBody = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
};

export class GeminiAnalyzer implements LlmAnalyzerPort {
  constructor(private readonly env: WorkerEnv) {}

  async interpret(pack: ChartPack): Promise<ChartAnalysis> {
    const [daily, hourly, fiveMin] = await Promise.all([
      this.loadImage(pack.daily.imageUrl),
      this.loadImage(pack.hourly.imageUrl),
      this.loadImage(pack.fiveMin.imageUrl),
    ]);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.env.LLM_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.env.LLM_API_KEY,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: [
                    `Тикер ${pack.symbol}. Три скрина:`,
                    "1) 1D без слоёв — старший контекст.",
                    "2) 1H сессии + BSL/SSL.",
                    "3) 5m сессии — зона входа.",
                    "Ты аналитик SMC/ICT. Верни JSON: direction (long|short|neutral) и summary — 1-2 предложения на русском.",
                  ].join(" "),
                },
                { inlineData: daily },
                { inlineData: hourly },
                { inlineData: fiveMin },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 1024,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: "MINIMAL" },
            responseSchema: {
              type: "OBJECT",
              properties: {
                summary: { type: "STRING" },
                direction: { type: "STRING", enum: ["long", "short", "neutral"] },
              },
              required: ["summary", "direction"],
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
    return parseAnalysis(text);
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

function parseAnalysis(text: string): ChartAnalysis {
  const parsed = JSON.parse(text) as Partial<ChartAnalysis>;
  const direction = parsed.direction;
  if (typeof parsed.summary !== "string" || parsed.summary.trim() === "") {
    throw new Error("GeminiAnalyzer: empty summary");
  }
  if (direction === undefined || !DIRECTIONS.has(direction)) {
    throw new Error("GeminiAnalyzer: invalid direction");
  }

  return { summary: parsed.summary.trim(), direction };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
