import type { DispatchScheduledSignalsUseCase } from "../../application/use-cases/dispatch-scheduled-signals.use-case.ts";
import { Instrument } from "../../domain/instrument/instrument.ts";
import { Ticker } from "../../domain/instrument/ticker.ts";
import { Timeframe } from "../../domain/instrument/timeframe.ts";

export class ScheduledSignalsHandler {
  constructor(private readonly dispatch: DispatchScheduledSignalsUseCase) {}

  async handle(): Promise<void> {
    const instrument = Instrument.of(Ticker.from("BTCUSDT"), Timeframe.from("1h"));
    await this.dispatch.execute(instrument);
  }
}
