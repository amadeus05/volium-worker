import { ValueObject } from "@volium/shared-kernel";
import type { ChartTimeframe } from "@volium/contracts";

type Props = { value: ChartTimeframe };

export class Timeframe extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static from(value: ChartTimeframe): Timeframe {
    return new Timeframe({ value });
  }

  toString(): ChartTimeframe {
    return this.props.value;
  }
}
