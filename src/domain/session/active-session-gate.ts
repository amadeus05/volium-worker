import type { SessionClock } from "./session-clock.ts";
import type { TradeProfile } from "./trade-profile.ts";

export class ActiveSessionGate {
  constructor(private readonly clock: SessionClock) {}

  contains(nowUtcMs: number, profile: TradeProfile): boolean {
    return profile.sessionWindows.some((window) => window.contains(this.clock, nowUtcMs));
  }
}
