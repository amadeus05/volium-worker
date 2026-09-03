import type { Candle } from "../../application/ports/market-data.port.ts";
import { ChartSessions } from "./chart-sessions.ts";
import { DetectLiquiditySweeps } from "./detect-liquidity-sweeps.ts";
import { DetectSessionBoxes } from "./detect-session-boxes.ts";
import { sessionSweepNotice } from "./liquidity-sweep.ts";
import type { SessionClock } from "./session-clock.ts";
import type { TradeProfile } from "./trade-profile.ts";

export const SESSION_CLOSE_GRACE_MS = 6 * 60 * 60 * 1000;
export const SESSION_SWEEP_LOOKBACK_MS = SESSION_CLOSE_GRACE_MS;

export type SessionNotice = {
  id: string;
  text: string;
};

export class SessionNotices {
  private readonly boxes: DetectSessionBoxes;
  private readonly sweeps = new DetectLiquiditySweeps();

  constructor(private readonly clock: SessionClock) {
    this.boxes = new DetectSessionBoxes(clock);
  }

  list(symbol: string, profile: TradeProfile, hourly: Candle[], nowUtcMs: number): SessionNotice[] {
    const notices: SessionNotice[] = [];

    for (const window of profile.sessionWindows) {
      const { start, end } = window.bounds(this.clock, nowUtcMs);
      if (nowUtcMs >= start && nowUtcMs < end) {
        notices.push({
          id: `session-open:${symbol}:${window.title}:${start}`,
          text: `${window.title} открылась`,
        });
      } else if (nowUtcMs >= end && nowUtcMs < end + SESSION_CLOSE_GRACE_MS) {
        notices.push({
          id: `session-close:${symbol}:${window.title}:${start}`,
          text: `${window.title} закрылась`,
        });
      }
    }

    const since = nowUtcMs - SESSION_SWEEP_LOOKBACK_MS;
    const found = this.sweeps.detect(
      hourly,
      this.boxes.detect(hourly, ChartSessions.boxes()),
      ChartSessions.sweepRoutes(),
    );
    for (const sweep of found) {
      if (sweep.sweepBarTime <= since) {
        continue;
      }
      notices.push({
        id: `session-liquidity:${symbol}:${sweep.fromBarTime}:${sweep.side}`,
        text: sessionSweepNotice(sweep),
      });
    }

    return notices;
  }
}
