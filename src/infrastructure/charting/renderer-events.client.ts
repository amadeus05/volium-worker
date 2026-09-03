import { DEFAULT_RENDER_CANDLES, type SessionNoticeDto, type SessionNoticeKind } from "@volium/contracts";
import type { SessionEventsPort, SessionEventsSnapshot } from "../../application/ports/session-events.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import { rendererExchange, type RendererClientEnv } from "./renderer-env.ts";

const KINDS = new Set<SessionNoticeKind>(["open", "close", "liquidity"]);

export class RendererEventsClient implements SessionEventsPort {
  constructor(private readonly env: RendererClientEnv) {}

  async load(instrument: Instrument, nowUtcMs: number): Promise<SessionEventsSnapshot> {
    const url = new URL("/events", this.env.RENDERER_BASE_URL);
    url.searchParams.set("exchange", rendererExchange(this.env));
    url.searchParams.set("symbol", instrument.ticker.toString());
    url.searchParams.set("timeframe", instrument.timeframe.toString());
    url.searchParams.set("limit", String(DEFAULT_RENDER_CANDLES));
    url.searchParams.set("now", String(nowUtcMs));

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${this.env.RENDERER_SECRET}` },
    });
    if (!response.ok) {
      throw new Error(`Renderer events ${response.status}: ${await response.text()}`);
    }

    const payload = (await response.json()) as { notices?: unknown; imageUrl?: unknown };
    return { notices: asNotices(payload.notices), imageUrl: asImageUrl(payload.imageUrl) };
  }
}

function asNotices(raw: unknown): SessionNoticeDto[] {
  if (!Array.isArray(raw)) {
    throw new Error("Renderer events: нет notices");
  }
  return raw.map(asNotice);
}

function asNotice(row: unknown): SessionNoticeDto {
  if (row == null || typeof row !== "object") {
    throw new Error("Renderer events: битое notice");
  }
  const notice = row as Record<string, unknown>;
  const id = notice.id;
  const text = notice.text;
  const kind = notice.kind;
  if (typeof id !== "string" || typeof text !== "string" || !isKind(kind)) {
    throw new Error("Renderer events: битое notice");
  }
  return { id, text, kind };
}

function asImageUrl(value: unknown): string | null {
  if (value == null) {
    return null;
  }
  if (typeof value !== "string" || value === "") {
    throw new Error("Renderer events: битый imageUrl");
  }
  return value;
}

function isKind(value: unknown): value is SessionNoticeKind {
  return typeof value === "string" && KINDS.has(value as SessionNoticeKind);
}
