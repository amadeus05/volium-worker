import { ValueObject } from "@volium/shared-kernel";

type Props = { value: string };

export class SubscriptionId extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static generate(): SubscriptionId {
    return new SubscriptionId({ value: crypto.randomUUID() });
  }

  static from(raw: string): SubscriptionId {
    return new SubscriptionId({ value: raw });
  }

  toString(): string {
    return this.props.value;
  }
}
