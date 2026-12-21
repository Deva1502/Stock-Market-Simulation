import {
  type Candle,
  type Timeframe,
  timeframeLookbackDays,
  timeframeToAlpacaTimeframe,
} from "../utils/indicators";

function getCredentials(): { key: string; secret: string } | null {
  const key = (import.meta.env.VITE_ALPACA_API_KEY ?? "").trim();
  const secret = (import.meta.env.VITE_ALPACA_SECRET_KEY ?? "").trim();
  if (
    !key ||
    !secret ||
    key === "your_alpaca_paper_key_id_here" ||
    secret === "your_alpaca_paper_secret_key_here"
  ) {
    return null;
  }
  return { key, secret };
}

export function isAlpacaConfigured(): boolean {
  return getCredentials() !== null;
}

function authHeaders(): HeadersInit {
  const creds = getCredentials();
  if (!creds) throw new Error("Alpaca API keys not configured in frontend/.env.local");
  return {
    "APCA-API-KEY-ID": creds.key,
    "APCA-API-SECRET-KEY": creds.secret,
  };
}

export interface AlpacaSnapshotQuote {
  symbol: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  volume: number;
}

interface AlpacaSnapshotResponse {
  [symbol: string]: {
    latestTrade?: { p: number };
    dailyBar?: { c: number; v: number };
    prevDailyBar?: { c: number };
  };
}

export async function fetchAlpacaSnapshots(symbols: string[]): Promise<Record<string, AlpacaSnapshotQuote>> {
  if (symbols.length === 0) return {};
  const joined = encodeURIComponent(symbols.join(","));
  const res = await fetch(`/alpaca-data/v2/stocks/snapshots?symbols=${joined}&feed=iex`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(`Alpaca snapshots error: HTTP ${res.status}`);
  const data = (await res.json()) as AlpacaSnapshotResponse;
  const out: Record<string, AlpacaSnapshotQuote> = {};
  for (const [symbol, snap] of Object.entries(data)) {
    const price = snap.latestTrade?.p ?? snap.dailyBar?.c ?? snap.prevDailyBar?.c ?? 0;
    const prevClose = snap.prevDailyBar?.c ?? price;
    const change = price - prevClose;
    const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;
    out[symbol] = {
      symbol,
      price,
      prevClose,
      change,
      changePct,
      volume: snap.dailyBar?.v ?? 0,
    };
  }
  return out;
}

export async function fetchAlpacaBars(
  symbol: string,
  timeframe: Timeframe,
  limit = 200
): Promise<Candle[]> {
  const tf = timeframeToAlpacaTimeframe(timeframe);
  const start = new Date(Date.now() - timeframeLookbackDays(timeframe) * 24 * 60 * 60 * 1000).toISOString();
  const url = `/alpaca-data/v2/stocks/${encodeURIComponent(
    symbol.toUpperCase()
  )}/bars?timeframe=${tf}&start=${encodeURIComponent(start)}&limit=${limit}&adjustment=split&feed=iex&sort=desc`;
  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) throw new Error(`Alpaca bars error: HTTP ${res.status}`);
  const json = (await res.json()) as {
    bars?: Array<{ t: string; o: number; h: number; l: number; c: number; v: number }>;
  };
  const bars = (json.bars ?? []).slice().reverse();
  return bars.map((b) => ({
    time: Math.floor(new Date(b.t).getTime() / 1000),
    open: b.o,
    high: b.h,
    low: b.l,
    close: b.c,
    volume: b.v,
  }));
}

export function subscribeAlpacaLiveBars(
  symbols: string[],
  onBar: (symbol: string, candle: Candle) => void,
  onStatus?: (status: "connecting" | "live" | "closed" | "error") => void
): () => void {
  const creds = getCredentials();
  if (!creds || symbols.length === 0) {
    onStatus?.("closed");
    return () => {};
  }

  const ws = new WebSocket("wss://stream.data.alpaca.markets/v2/iex");
  onStatus?.("connecting");

  ws.onopen = () => {
    ws.send(JSON.stringify({ action: "auth", key: creds.key, secret: creds.secret }));
  };

  ws.onmessage = (event) => {
    try {
      const messages = JSON.parse(event.data as string) as Array<Record<string, unknown>>;
      for (const msg of messages) {
        if (msg.T === "success" && msg.msg === "authenticated") {
          onStatus?.("live");
          ws.send(JSON.stringify({ action: "subscribe", bars: symbols, trades: symbols }));
        } else if (msg.T === "error") {
          onStatus?.("error");
        } else if (msg.T === "b") {
          const sym = String(msg.S);
          const timeSec = Math.floor(new Date(String(msg.t)).getTime() / 1000);
          onBar(sym, {
            time: timeSec,
            open: Number(msg.o),
            high: Number(msg.h),
            low: Number(msg.l),
            close: Number(msg.c),
            volume: Number(msg.v),
          });
        }
      }
    } catch {
      // ignore malformed frames
    }
  };

  ws.onerror = () => onStatus?.("error");
  ws.onclose = () => onStatus?.("closed");

  return () => {
    ws.onclose = null;
    ws.close();
  };
}
