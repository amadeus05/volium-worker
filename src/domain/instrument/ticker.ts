import { ValueObject } from "@volium/shared-kernel";

type Props = { value: string };

export class Ticker extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static from(raw: string): Ticker {
    return new Ticker({ value: raw.toUpperCase() });
  }

  toString(): string {
    return this.props.value;
  }
}
