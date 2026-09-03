import type { Candle } from "../../application/ports/market-data.port.ts";
import type { SessionClock } from "./session-clock.ts";
import type { SessionBox } from "./session-box.ts";
import type { SessionWindow } from "./session-window.ts";

export class DetectSessionBoxes {
  constructor(private readonly clock: SessionClock) {}

  detect(candles: Candle[], windows: SessionWindow[]): SessionBox[] {
    return windows.flatMap((window) => this.walk(candles, window));
  }

  private walk(candles: Candle[], window: SessionWindow): SessionBox[] {
    const boxes: SessionBox[] = [];
    let live = false;
    let winStart = Number.NaN;
    let hi = 0;
    let lo = 0;
    let highTime = 0;
    let lowTime = 0;
    let lastBarTime = 0;

    const commit = (): void => {
      boxes.push({
        title: window.title,
        winStart,
        lastBarTime,
        high: hi,
        low: lo,
        highTime,
        lowTime,
      });
    };

    let boundKey = "";
    let start = Number.NaN;
    let end = Number.NaN;

    for (const candle of candles) {
      const t = candle.openTime;
      const ymd = this.clock.localYmd(t, window.timeZone);
      const key = `${ymd.year}-${ymd.month}-${ymd.day}`;
      if (key !== boundKey) {
        const bounds = window.bounds(this.clock, t);
        start = bounds.start;
        end = bounds.end;
        boundKey = key;
      }
      const inside = t >= start && t < end;

      if (inside) {
        const newWindow = !live || winStart !== start;
        if (newWindow) {
          if (live) {
            commit();
          }
          live = true;
          winStart = start;
          hi = candle.high;
          lo = candle.low;
          highTime = t;
          lowTime = t;
          lastBarTime = t;
        } else {
          if (candle.high > hi) {
            hi = candle.high;
            highTime = t;
          }
          if (candle.low < lo) {
            lo = candle.low;
            lowTime = t;
          }
          lastBarTime = t;
        }
      } else if (live) {
        commit();
        live = false;
      }
    }

    if (live) {
      commit();
    }

    return boxes;
  }
}
