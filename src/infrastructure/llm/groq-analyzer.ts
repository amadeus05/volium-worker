import type { ChartPack } from "../../application/ports/chart-pack.ts";
import type { ChartAnalysis, LlmAnalyzerPort } from "../../application/ports/llm-analyzer.port.ts";
import type { AppLogger } from "../../application/ports/app-logger.port.ts";
import type { WorkerEnv } from "../../env.d.ts";
import { SMC_SYSTEM_PROMPT } from "./smc-system-prompt.ts";

const GROQ_CHAT = "https://api.groq.com/openai/v1/chat/completions";
export const DEFAULT_GROQ_MODEL = "qwen/qwen3.8-27b";

type GroqChatResponse = {
  error?: { message?: string };
  choices?: Array<{
    message?: { content?: string | null };
  }>;
};

type GroqEnv = WorkerEnv & {
  LLM_FALLBACK_API_KEY?: string;
  LLM_FALLBACK_MODEL?: string;
};

export class GroqAnalyzer implements LlmAnalyzerPort {
  constructor(
    private readonly env: GroqEnv,
    private readonly logger: AppLogger | null = null,
  ) {}

  async interpret(pack: ChartPack): Promise<ChartAnalysis> {
    try {
      return await this.run(pack);
    } catch (error) {
      await this.logger?.error(`Groq отвалился · ${pack.symbol}`, { scope: "llm", error });
      throw error;
    }
  }

  private async run(pack: ChartPack): Promise<ChartAnalysis> {
    const model = this.env.LLM_FALLBACK_MODEL?.trim() || DEFAULT_GROQ_MODEL;
    const [daily, hourly, fiveMin] = await Promise.all([
      this.loadImage(pack.daily.imageUrl),
      this.loadImage(pack.hourly.imageUrl),
      this.loadImage(pack.fiveMin.imageUrl),
    ]);

    const asOf = packAsOf(pack);
    const response = await fetch(GROQ_CHAT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.env.LLM_FALLBACK_API_KEY ?? ""}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_completion_tokens: 2048,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SMC_SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: [
                  `Тикер ${pack.symbol}.`,
                  `Последняя закрытая свеча (UTC): ${asOf}.`,
                  "Фото по порядку: 1 — 1D, 2 — 1H сессии+BSL/SSL, 3 — 5m зона входа.",
                  "points — ровно 5 объектов {id: number, ok: boolean, why: string}. Не используй status и text.",
                ].join(" "),
              },
              { type: "text", text: "Фото 1 — 1D, старший тренд." },
              { type: "image_url", image_url: { url: daily } },
              { type: "text", text: "Фото 2 — 1H, сессии и снятие ликвидности." },
              { type: "image_url", image_url: { url: hourly } },
              { type: "text", text: "Фото 3 — 5m, модель входа." },
              { type: "image_url", image_url: { url: fiveMin } },
            ],
          },
        ],
      }),
    });

    const payload = (await response.json()) as GroqChatResponse;
    if (!response.ok) {
      throw new Error(`Groq ${response.status}: ${payload.error?.message ?? "request failed"}`);
    }

    const text = payload.choices?.[0]?.message?.content;
    if (typeof text !== "string" || text.trim() === "") {
      throw new Error("GroqAnalyzer: empty content");
    }

    try {
      return parseGroqAnalysis(normalizeGroqJson(text));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(reason);
    }
  }

  private async loadImage(imageUrl: string): Promise<string> {
    if (imageUrl.startsWith("data:")) {
      return imageUrl;
    }

    const response = await fetch(imageUrl);
    if (!response.ok) {
      throw new Error(`GroqAnalyzer: image ${response.status} from ${imageUrl}`);
    }

    const mimeType = response.headers.get("content-type")?.split(";")[0] ?? "image/png";
    const bytes = new Uint8Array(await response.arrayBuffer());
    return `data:${mimeType};base64,${bytesToBase64(bytes)}`;
  }
}

function packAsOf(pack: ChartPack): string {
  const extra = pack as ChartPack & { asOfUtc?: string };
  return extra.asOfUtc ?? new Date().toISOString();
}

function parseGroqAnalysis(text: string): ChartAnalysis {
  const parsed = JSON.parse(text) as {
    direction?: string;
    verdict?: string;
    score?: number;
    summary?: string;
    mainRisk?: string;
  };
  if (typeof parsed.summary !== "string" || parsed.summary.trim() === "") {
    throw new Error("GroqAnalyzer: empty summary");
  }
  if (parsed.direction !== "long" && parsed.direction !== "short" && parsed.direction !== "neutral") {
    throw new Error("GroqAnalyzer: invalid direction");
  }

  const verdictLabel =
    parsed.verdict === "enter"
      ? "ВХОДИТЬ"
      : parsed.verdict === "wait"
        ? "ЖДАТЬ ПОДТВЕРЖДЕНИЯ"
        : parsed.verdict === "skip"
          ? "ПРОПУСТИТЬ"
          : null;
  const score = typeof parsed.score === "number" ? `${parsed.score}/5` : null;
  const risk = typeof parsed.mainRisk === "string" ? parsed.mainRisk.trim() : "";
  const headline = [verdictLabel, parsed.direction, score].filter(Boolean).join(" · ");

  return {
    direction: parsed.direction,
    summary: `${headline}\n${parsed.summary.trim()}${risk === "" ? "" : `\nРиск: ${risk}`}`,
  } as ChartAnalysis;
}

type LoosePoint = {
  id?: number | string;
  ok?: boolean;
  why?: string;
  text?: string;
  status?: string;
};

function normalizeGroqJson(text: string): string {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "")) as Record<
      string,
      unknown
    >;
  } catch {
    return text;
  }

  if (!Array.isArray(parsed.points)) {
    return JSON.stringify(parsed);
  }

  parsed.points = (parsed.points as LoosePoint[]).map((point, index) => ({
    id: typeof point.id === "number" ? point.id : Number(point.id) || index + 1,
    ok:
      typeof point.ok === "boolean"
        ? point.ok
        : point.status === "green" || point.status === "ok" || point.status === "yes",
    why:
      typeof point.why === "string" && point.why.trim() !== ""
        ? point.why
        : typeof point.text === "string"
          ? point.text
          : "",
  }));

  return JSON.stringify(parsed);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
