import { DEFAULT_RENDER_CANDLES, type SessionEventDto, type SessionEventKind } from "@volium/contracts";
import type { SessionEventsPort, SessionEventsSnapshot } from "../../application/ports/session-events.port.ts";
import type { Instrument } from "../../domain/instrument/instrument.ts";
import { rendererExchange, type RendererClientEnv } from "./renderer-env.ts";

const KINDS = new Set<SessionEventKind>(["open", "close", "liquidity"]);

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

    const payload = (await response.json()) as { events?: unknown; notices?: unknown; imageUrl?: unknown };
    return { events: asEvents(payload.events ?? payload.notices), imageUrl: asImageUrl(payload.imageUrl) };
  }
}

function asEvents(raw: unknown): SessionEventDto[] {
  if (!Array.isArray(raw)) {
    throw new Error("Renderer events: нет events");
  }
  return raw.map(asEvent);
}

function asEvent(row: unknown): SessionEventDto {
  if (row == null || typeof row !== "object") {
    throw new Error("Renderer events: битое event");
  }
  const event = row as Record<string, unknown>;
  const id = event.id;
  const text = event.text;
  const kind = event.kind;
  if (typeof id !== "string" || typeof text !== "string" || !isKind(kind)) {
    throw new Error("Renderer events: битое event");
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

function isKind(value: unknown): value is SessionEventKind {
  return typeof value === "string" && KINDS.has(value as SessionEventKind);
}
