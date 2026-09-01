import { ValueObject } from "@volium/shared-kernel";
import type { Ticker } from "./ticker.ts";
import type { Timeframe } from "./timeframe.ts";

type Props = {
  ticker: Ticker;
  timeframe: Timeframe;
};

export class Instrument extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static of(ticker: Ticker, timeframe: Timeframe): Instrument {
    return new Instrument({ ticker, timeframe });
  }

  get ticker(): Ticker {
    return this.props.ticker;
  }

  get timeframe(): Timeframe {
    return this.props.timeframe;
  }
}
