const TITLES: Record<string, string> = {
  "Снятие сессионной ликвидности": "Session liquidity sweep",
  "Снятие внутренней ликвидности": "Internal liquidity sweep",
};

export function formatLiquidityMessage(text: string, symbol: string, imageUrl: string | null): string {
  const [title, route, detail] = text.split("\n");
  const lines = [
    `<b>${escapeHtml(TITLES[title ?? ""] ?? title ?? "Session liquidity sweep")}</b>`,
    "",
    formatRoute(route ?? ""),
    formatDetail(detail ?? ""),
    "",
    `📈 <a href="${tradingView(symbol)}">TradingView</a>`,
    `🟡 <a href="${binanceFutures(symbol)}">Binance</a>`,
    `🟠 <a href="${bybitFutures(symbol)}">Bybit</a>`,
  ];
  if (imageUrl != null && imageUrl !== "") {
    lines.push("", `🔗 <a href="${escapeAttr(imageUrl)}">Open annotated screenshot</a>`);
  }
  return lines.join("\n");
}

function formatRoute(route: string): string {
  const match = route.match(/^(SSL|BSL) · (.+)$/);
  if (match == null) {
    return escapeHtml(route);
  }
  const mark = match[1] === "SSL" ? "🔻" : "🔺";
  return `${mark} <b>${match[1]}</b> · ${escapeHtml(match[2]!)}`;
}

function formatDetail(detail: string): string {
  const match = detail.match(/^снят (хай|лой) (.+) на (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}) UTC$/i);
  if (match == null) {
    return escapeHtml(detail);
  }
  const edge = match[1]!.toLowerCase() === "хай" ? "high" : "low";
  return `Swept ${edge} · <code>${escapeHtml(formatPrice(match[2]!))}</code> · ${match[3]!.slice(11)} UTC`;
}

function formatPrice(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value;
  }
  return amount.toLocaleString("en-US");
}

function tradingView(symbol: string): string {
  return `https://www.tradingview.com/chart/?symbol=BINANCE:${encodeURIComponent(symbol)}.P`;
}

function binanceFutures(symbol: string): string {
  return `https://www.binance.com/en/futures/${encodeURIComponent(symbol)}`;
}

function bybitFutures(symbol: string): string {
  return `https://www.bybit.com/trade/usdt/${encodeURIComponent(symbol)}`;
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replaceAll('"', "&quot;");
}
