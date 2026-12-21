import { type Candle, type Timeframe, timeframeToBinanceInterval } from "../utils/indicators";

export interface CryptoPairMeta {
  symbol: string;
  base: string;
  name: string;
}

export const CRYPTO_PAIRS: CryptoPairMeta[] = [
  { symbol: "BTCUSDT", base: "BTC", name: "Bitcoin" },
  { symbol: "ETHUSDT", base: "ETH", name: "Ethereum" },
  { symbol: "SOLUSDT", base: "SOL", name: "Solana" },
  { symbol: "BNBUSDT", base: "BNB", name: "BNB" },
  { symbol: "XRPUSDT", base: "XRP", name: "XRP" },
  { symbol: "DOGEUSDT", base: "DOGE", name: "Dogecoin" },
  { symbol: "ADAUSDT", base: "ADA", name: "Cardano" },
  { symbol: "AVAXUSDT", base: "AVAX", name: "Avalanche" },
  { symbol: "LINKUSDT", base: "LINK", name: "Chainlink" },
  { symbol: "DOTUSDT", base: "DOT", name: "Polkadot" },
  { symbol: "LTCUSDT", base: "LTC", name: "Litecoin" },
  { symbol: "SUIUSDT", base: "SUI", name: "Sui" },
];

export interface CryptoTicker {
  symbol: string;
  lastPrice: number;
  priceChange: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  quoteVolume: number;
}

export async function fetchBinanceTickers(symbols: string[]): Promise<CryptoTicker[]> {
  const param = encodeURIComponent(JSON.stringify(symbols));
  const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${param}`);
  if (!res.ok) throw new Error(`Binance ticker error: HTTP ${res.status}`);
  const data = (await res.json()) as Array<Record<string, string>>;
  return data.map((item) => ({
    symbol: item.symbol,
    lastPrice: Number(item.lastPrice),
    priceChange: Number(item.priceChange),
    priceChangePercent: Number(item.priceChangePercent),
    highPrice: Number(item.highPrice),
    lowPrice: Number(item.lowPrice),
    quoteVolume: Number(item.quoteVolume),
  }));
}

export async function fetchBinanceKlines(
  symbol: string,
  timeframe: Timeframe,
  limit = 200
): Promise<Candle[]> {
  const interval = timeframeToBinanceInterval(timeframe);
  const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
    symbol.toUpperCase()
  )}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance klines error: HTTP ${res.status}`);
  const rows = (await res.json()) as Array<[number, string, string, string, string, string]>;
  return rows.map((r) => ({
    time: Math.floor(r[0] / 1000),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));
}

export function subscribeBinanceKline(
  symbol: string,
  timeframe: Timeframe,
  onCandle: (candle: Candle) => void,
  onStatus?: (status: "connecting" | "live" | "closed") => void
): () => void {
  const interval = timeframeToBinanceInterval(timeframe);
  const stream = `${symbol.toLowerCase()}@kline_${interval}`;
  const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${stream}`);

  onStatus?.("connecting");
  ws.onopen = () => onStatus?.("live");
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data as string) as {
        k?: { t: number; o: string; h: string; l: string; c: string; v: string };
      };
      if (!msg.k) return;
      onCandle({
        time: Math.floor(msg.k.t / 1000),
        open: Number(msg.k.o),
        high: Number(msg.k.h),
        low: Number(msg.k.l),
        close: Number(msg.k.c),
        volume: Number(msg.k.v),
      });
    } catch {
      // ignore malformed frames
    }
  };
  ws.onclose = () => onStatus?.("closed");
  ws.onerror = () => onStatus?.("closed");

  return () => {
    ws.onclose = null;
    ws.close();
  };
}

export interface OrderBookLevel {
  price: number;
  qty: number;
}

export interface OrderBookSnapshot {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
}

export interface LiveTradeTick {
  id: number;
  price: number;
  qty: number;
  time: number;
  isBuyerMaker: boolean;
}

export function subscribeBinanceOrderBook(
  symbol: string,
  onDepth: (book: OrderBookSnapshot) => void
): () => void {
  const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@depth10@500ms`);
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data as string) as {
        bids?: Array<[string, string]>;
        asks?: Array<[string, string]>;
      };
      if (!msg.bids || !msg.asks) return;
      onDepth({
        bids: msg.bids.map(([p, q]) => ({ price: Number(p), qty: Number(q) })),
        asks: msg.asks.map(([p, q]) => ({ price: Number(p), qty: Number(q) })),
      });
    } catch {
      // ignore malformed frames
    }
  };
  return () => {
    ws.onclose = null;
    ws.close();
  };
}

export function subscribeBinanceTrades(
  symbol: string,
  onTrade: (trade: LiveTradeTick) => void
): () => void {
  const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@trade`);
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data as string) as {
        t: number;
        p: string;
        q: string;
        T: number;
        m: boolean;
      };
      if (msg.p == null) return;
      onTrade({
        id: msg.t,
        price: Number(msg.p),
        qty: Number(msg.q),
        time: msg.T,
        isBuyerMaker: msg.m,
      });
    } catch {
      // ignore malformed frames
    }
  };
  return () => {
    ws.onclose = null;
    ws.close();
  };
}

export function subscribeBinanceMiniTickers(
  symbols: string[],
  onTick: (update: {
    symbol: string;
    lastPrice: number;
    openPrice: number;
    highPrice: number;
    lowPrice: number;
    quoteVolume: number;
  }) => void,
  onStatus?: (status: "connecting" | "live" | "closed") => void
): () => void {
  const streams = symbols.map((s) => `${s.toLowerCase()}@miniTicker`).join("/");
  const ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);

  onStatus?.("connecting");
  ws.onopen = () => onStatus?.("live");
  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data as string) as {
        data?: { s: string; c: string; o: string; h: string; l: string; q: string };
      };
      const d = payload.data;
      if (!d) return;
      onTick({
        symbol: d.s,
        lastPrice: Number(d.c),
        openPrice: Number(d.o),
        highPrice: Number(d.h),
        lowPrice: Number(d.l),
        quoteVolume: Number(d.q),
      });
    } catch {
      // ignore malformed frames
    }
  };
  ws.onclose = () => onStatus?.("closed");
  ws.onerror = () => onStatus?.("closed");

  return () => {
    ws.onclose = null;
    ws.close();
  };
}

