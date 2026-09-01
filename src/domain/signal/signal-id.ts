import { ValueObject } from "@volium/shared-kernel";

type Props = { value: string };

export class SignalId extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static generate(): SignalId {
    return new SignalId({ value: crypto.randomUUID() });
  }

  static from(raw: string): SignalId {
    return new SignalId({ value: raw });
  }

  toString(): string {
    return this.props.value;
  }
}
