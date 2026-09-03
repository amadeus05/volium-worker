import { ValueObject } from "@volium/shared-kernel";
import type { SessionClock } from "./session-clock.ts";

type Props = {
  title: string;
  timeZone: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
};

export class SessionWindow extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  static define(props: Props): SessionWindow {
    return new SessionWindow(props);
  }

  get title(): string {
    return this.props.title;
  }

  get timeZone(): string {
    return this.props.timeZone;
  }

  get startHour(): number {
    return this.props.startHour;
  }

  get startMinute(): number {
    return this.props.startMinute;
  }

  get endHour(): number {
    return this.props.endHour;
  }

  get endMinute(): number {
    return this.props.endMinute;
  }

  contains(clock: SessionClock, utcMs: number): boolean {
    const ymd = clock.localYmd(utcMs, this.timeZone);
    const start = clock.at(
      this.timeZone,
      ymd.year,
      ymd.month,
      ymd.day,
      this.startHour,
      this.startMinute,
    );
    const end = clock.at(
      this.timeZone,
      ymd.year,
      ymd.month,
      ymd.day,
      this.endHour,
      this.endMinute,
    );
    return utcMs >= start && utcMs < end;
  }
}
