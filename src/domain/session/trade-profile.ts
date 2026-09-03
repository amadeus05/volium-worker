import type { Ticker } from "../instrument/ticker.ts";
import { SessionWindow } from "./session-window.ts";

export class TradeProfile {
  private constructor(private readonly windows: readonly SessionWindow[]) {}

  static for(ticker: Ticker): TradeProfile | null {
    if (ticker.toString() === "BTCUSDT") {
      return TradeProfile.btc();
    }
    return null;
  }

  static btc(): TradeProfile {
    return new TradeProfile([
      SessionWindow.define({
        title: "London",
        timeZone: "Europe/London",
        startHour: 8,
        startMinute: 0,
        endHour: 12,
        endMinute: 0,
      }),
      SessionWindow.define({
        title: "New York",
        timeZone: "America/New_York",
        startHour: 9,
        startMinute: 30,
        endHour: 11,
        endMinute: 30,
      }),
    ]);
  }

  get sessionWindows(): readonly SessionWindow[] {
    return this.windows;
  }
}
