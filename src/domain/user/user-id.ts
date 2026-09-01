import { ValueObject } from "@volium/shared-kernel";

type Props = { value: string };

export class UserId extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static generate(): UserId {
    return new UserId({ value: crypto.randomUUID() });
  }

  static from(raw: string): UserId {
    return new UserId({ value: raw });
  }

  toString(): string {
    return this.props.value;
  }
}
