import { SessionWindow } from "./session-window.ts";
import { SweepRoute } from "./sweep-route.ts";
import { SweepTouch } from "./sweep-touch.ts";

export class ChartSessions {
  static boxes(): SessionWindow[] {
    return [
      SessionWindow.define({
        title: "Tokyo",
        timeZone: "Asia/Tokyo",
        startHour: 9,
        startMinute: 0,
        endHour: 16,
        endMinute: 0,
      }),
      SessionWindow.define({
        title: "London",
        timeZone: "Europe/London",
        startHour: 8,
        startMinute: 0,
        endHour: 16,
        endMinute: 30,
      }),
      SessionWindow.define({
        title: "New York",
        timeZone: "America/New_York",
        startHour: 9,
        startMinute: 30,
        endHour: 16,
        endMinute: 0,
      }),
    ];
  }

  static sweepRoutes(): SweepRoute[] {
    return [SweepRoute.from("Tokyo").to("London", "New York").via(SweepTouch.Wick)];
  }
}
