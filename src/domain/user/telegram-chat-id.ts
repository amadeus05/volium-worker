import { ValueObject } from "@volium/shared-kernel";

type Props = { value: string };

export class TelegramChatId extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static from(raw: number | string): TelegramChatId {
    return new TelegramChatId({ value: String(raw) });
  }

  toString(): string {
    return this.props.value;
  }
}
