export type ChartShot = {
  requestId: string;
  imageUrl: string;
};

export type ChartPack = {
  symbol: string;
  daily: ChartShot;
  hourly: ChartShot;
  fiveMin: ChartShot;
  asOfUtc?: string;
  lastPrice?: number;
};
