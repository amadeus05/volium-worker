import type { ChartPack } from "../ports/chart-pack.ts";
import type { ChartAnalysis } from "../ports/llm-analyzer.port.ts";

const LABELS = ["Trend", "Sweep", "Timing", "Target", "Model"] as const;

export function formatChartAnalysis(analysis: ChartAnalysis, pack: ChartPack): string {
  const verdict =
    analysis.verdict === "enter" ? "ENTER" : analysis.verdict === "wait" ? "WAIT" : "SKIP";
  const lines = [
    `<b>${verdict} · ${escapeHtml(analysis.direction)} · ${analysis.score}/5</b>`,
    "",
    escapeHtml(analysis.summary),
    "",
    ...analysis.points.map((point) => {
      const label = LABELS[point.id - 1] ?? `#${point.id}`;
      return `${point.ok ? "✅" : "❌"} <b>${label}</b> — ${escapeHtml(point.why)}`;
    }),
    "",
    `Risk: ${escapeHtml(analysis.mainRisk)}`,
  ];

  const levels = formatLevels(analysis);
  if (levels != null) {
    lines.push(levels);
  }

  lines.push(
    "",
    `🔗 <a href="${escapeAttr(pack.daily.imageUrl)}">1D</a> · <a href="${escapeAttr(pack.hourly.imageUrl)}">1H</a> · <a href="${escapeAttr(pack.fiveMin.imageUrl)}">5m</a>`,
  );
  return lines.join("\n");
}

function formatLevels(analysis: ChartAnalysis): string | null {
  const { entry, sl, tp } = analysis.levels;
  if (entry == null && sl == null && tp == null) {
    return null;
  }
  const parts = [
    entry == null ? null : `limit ${entry}`,
    sl == null ? null : `sl ${sl}`,
    tp == null ? null : `tp ${tp}`,
  ].filter((part): part is string => part != null);
  const rr =
    entry != null && sl != null && tp != null
      ? riskRewardLine(analysis.direction, entry, sl, tp)
      : null;
  const line = parts.join(" · ");
  return rr == null ? `${line}\nLimit at 1:2 — wait for the retrace` : `${line}\n${rr}`;
}

function riskRewardLine(
  direction: ChartAnalysis["direction"],
  entry: number,
  sl: number,
  tp: number,
): string | null {
  const risk = direction === "short" ? sl - entry : entry - sl;
  const reward = direction === "short" ? entry - tp : tp - entry;
  if (!(risk > 0) || !(reward > 0)) {
    return "RR n/a — move only the entry until 1:2";
  }
  return `RR 1:${(reward / risk).toFixed(1)} — limit; if price does not come back, skip`;
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replaceAll('"', "&quot;");
}
