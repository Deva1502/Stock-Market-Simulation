import type { Candle, Timeframe } from "../utils/indicators";

export interface IndianStockMeta {
  symbol: string;
  ticker: string;
  name: string;
  sector: string;
}

export const INDIAN_INDICES: IndianStockMeta[] = [
  { symbol: "^NSEI", ticker: "NIFTY 50", name: "NSE Nifty 50 Index", sector: "Index" },
  { symbol: "^BSESN", ticker: "SENSEX", name: "BSE Sensex Index", sector: "Index" },
  { symbol: "^NSEBANK", ticker: "BANK NIFTY", name: "NSE Bank Index", sector: "Index" },
];

export const INDIAN_STOCKS: IndianStockMeta[] = [
  { symbol: "RELIANCE.NS", ticker: "RELIANCE", name: "Reliance Industries", sector: "Energy" },
  { symbol: "TCS.NS", ticker: "TCS", name: "Tata Consultancy Services", sector: "IT" },
  { symbol: "HDFCBANK.NS", ticker: "HDFCBANK", name: "HDFC Bank", sector: "Banking" },
  { symbol: "INFY.NS", ticker: "INFY", name: "Infosys", sector: "IT" },
  { symbol: "ICICIBANK.NS", ticker: "ICICIBANK", name: "ICICI Bank", sector: "Banking" },
  { symbol: "SBIN.NS", ticker: "SBIN", name: "State Bank of India", sector: "Banking" },
  { symbol: "BHARTIARTL.NS", ticker: "BHARTIARTL", name: "Bharti Airtel", sector: "Telecom" },
  { symbol: "ITC.NS", ticker: "ITC", name: "ITC Limited", sector: "FMCG" },
  { symbol: "LT.NS", ticker: "LT", name: "Larsen & Toubro", sector: "Infra" },
  { symbol: "KOTAKBANK.NS", ticker: "KOTAKBANK", name: "Kotak Mahindra Bank", sector: "Banking" },
  { symbol: "AXISBANK.NS", ticker: "AXISBANK", name: "Axis Bank", sector: "Banking" },
  { symbol: "WIPRO.NS", ticker: "WIPRO", name: "Wipro Limited", sector: "IT" },
  { symbol: "MARUTI.NS", ticker: "MARUTI", name: "Maruti Suzuki India", sector: "Auto" },
  { symbol: "SUNPHARMA.NS", ticker: "SUNPHARMA", name: "Sun Pharmaceutical", sector: "Pharma" },
  { symbol: "TATASTEEL.NS", ticker: "TATASTEEL", name: "Tata Steel", sector: "Metals" },
];

export interface IndianQuote {
  symbol: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  currency: string;
  marketState?: string;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta: {
        symbol: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        currency?: string;
        marketState?: string;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

function yahooIntervalAndRange(tf: Timeframe): { interval: string; range: string } {
  switch (tf) {
    case "1m":
      return { interval: "1m", range: "1d" };
    case "5m":
      return { interval: "5m", range: "5d" };
    case "15m":
      return { interval: "15m", range: "5d" };
    case "1h":
      return { interval: "60m", range: "1mo" };
    case "1D":
      return { interval: "1d", range: "1y" };
  }
}

export async function fetchYahooQuote(symbol: string): Promise<IndianQuote | null> {
  const res = await fetch(
    `/yahoo-api/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`
  );
  if (!res.ok) return null;
  const json = (await res.json()) as YahooChartResponse;
  const result = json.chart?.result?.[0];
  if (!result?.meta?.regularMarketPrice) return null;

  const price = result.meta.regularMarketPrice;
  const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
    (c): c is number => typeof c === "number" && Number.isFinite(c)
  );
  const prevClose =
    closes.length >= 2
      ? closes[closes.length - 2]
      : result.meta.chartPreviousClose ?? result.meta.previousClose ?? price;
  const change = price - prevClose;
  const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

  return {
    symbol,
    price,
    prevClose,
    change,
    changePct,
    currency: result.meta.currency ?? "INR",
    marketState: result.meta.marketState,
  };
}

export async function fetchUsdInrRate(): Promise<number> {
  try {
    const q = await fetchYahooQuote("USDINR=X");
    return q?.price && q.price > 50 ? q.price : 84;
  } catch {
    return 84;
  }
}

export async function fetchYahooCandles(symbol: string, tf: Timeframe): Promise<Candle[]> {
  const { interval, range } = yahooIntervalAndRange(tf);
  const res = await fetch(
    `/yahoo-api/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`
  );
  if (!res.ok) throw new Error(`Yahoo Finance error: HTTP ${res.status}`);
  const json = (await res.json()) as YahooChartResponse;
  const result = json.chart?.result?.[0];
  if (!result?.timestamp || !result.indicators?.quote?.[0]) return [];

  const q = result.indicators.quote[0];
  const candles: Candle[] = [];
  for (let i = 0; i < result.timestamp.length; i++) {
    const open = q.open?.[i];
    const high = q.high?.[i];
    const low = q.low?.[i];
    const close = q.close?.[i];
    if (
      typeof open === "number" &&
      typeof high === "number" &&
      typeof low === "number" &&
      typeof close === "number"
    ) {
      candles.push({
        time: result.timestamp[i],
        open,
        high,
        low,
        close,
        volume: q.volume?.[i] ?? 0,
      });
    }
  }
  return candles;
}
