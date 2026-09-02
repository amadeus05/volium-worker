import { isChartTimeframe } from "@volium/contracts";
import type { SignalRepository } from "../../domain/signal/signal.repository.ts";
import { Signal } from "../../domain/signal/signal.ts";
import { SignalId } from "../../domain/signal/signal-id.ts";
import { SignalDirection } from "../../domain/signal/signal-direction.ts";
import { Instrument } from "../../domain/instrument/instrument.ts";
import { Ticker } from "../../domain/instrument/ticker.ts";
import { Timeframe } from "../../domain/instrument/timeframe.ts";
import type { WorkerEnv } from "../../env.d.ts";

type SignalRow = {
  id: string;
  ticker: string;
  timeframe: string;
  direction: string;
  summary: string;
  emitted_at: number;
};

export class D1SignalRepository implements SignalRepository {
  constructor(private readonly env: WorkerEnv) {}

  async save(signal: Signal): Promise<void> {
    await this.env.DB.prepare(
      `INSERT INTO signals (id, ticker, timeframe, direction, summary, emitted_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         ticker = excluded.ticker,
         timeframe = excluded.timeframe,
         direction = excluded.direction,
         summary = excluded.summary,
         emitted_at = excluded.emitted_at`,
    )
      .bind(
        signal.id.toString(),
        signal.market.ticker.toString(),
        signal.market.timeframe.toString(),
        signal.side,
        signal.text,
        signal.createdAt.getTime(),
      )
      .run();
  }

  async findById(id: SignalId): Promise<Signal | null> {
    const row = await this.env.DB.prepare(
      `SELECT id, ticker, timeframe, direction, summary, emitted_at FROM signals WHERE id = ?`,
    )
      .bind(id.toString())
      .first<SignalRow>();
    return row == null ? null : toSignal(row);
  }
}

function toSignal(row: SignalRow): Signal | null {
  if (!isChartTimeframe(row.timeframe) || !isDirection(row.direction)) {
    return null;
  }

  return Signal.restore(
    SignalId.from(row.id),
    Instrument.of(Ticker.from(row.ticker), Timeframe.from(row.timeframe)),
    row.direction,
    row.summary,
    new Date(row.emitted_at),
  );
}

function isDirection(value: string): value is SignalDirection {
  return (
    value === SignalDirection.Long ||
    value === SignalDirection.Short ||
    value === SignalDirection.Neutral
  );
}
