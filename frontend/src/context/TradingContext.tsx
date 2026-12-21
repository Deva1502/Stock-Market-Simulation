import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fetchMarketState, fetchPauseMarket, fetchResumeMarket, fetchUpdateInterval } from "../api/MarketClient";
import { fetchAllStocks } from "../api/StockClient";
import { fetchAllFunds } from "../api/FundClient";
import { fetchAlpacaSnapshots, isAlpacaConfigured } from "../api/AlpacaClient";
import { CRYPTO_PAIRS, fetchBinanceTickers } from "../api/BinanceClient";
import { mapDTO, type MarketState } from "../types/MarketDTOs";
import type { LiveStock } from "../types/StockDTOs";
import type { IndexFundDTO } from "../types/FundDTOs";

export interface Holding {
  ticker: string;
  companyName: string;
  shares: number;
  avgCost: number;
}

export interface TradeRecord {
  id: string;
  timestamp: string;
  marketDate: string;
  side: "BUY" | "SELL";
  ticker: string;
  shares: number;
  price: number;
  total: number;
}

interface PortfolioState {
  cash: number;
  holdings: Record<string, Holding>;
  trades: TradeRecord[];
}

const STARTING_CASH = 100_000;
const PORTFOLIO_STORAGE_KEY = "pulsetrade_portfolio_v1";
const MAX_HISTORY_POINTS = 60;

function loadPortfolio(): PortfolioState {
  try {
    const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return { cash: STARTING_CASH, holdings: {}, trades: [] };
    const parsed = JSON.parse(raw) as PortfolioState;
    if (typeof parsed.cash !== "number" || !parsed.holdings || !Array.isArray(parsed.trades)) {
      return { cash: STARTING_CASH, holdings: {}, trades: [] };
    }
    return parsed;
  } catch {
    return { cash: STARTING_CASH, holdings: {}, trades: [] };
  }
}

interface TradeResult {
  ok: boolean;
  message: string;
}

interface TradingContextValue {
  marketState: MarketState | null;
  stocks: LiveStock[];
  stocksByTicker: Record<string, LiveStock>;
  cryptoPrices: Record<string, number>;
  funds: IndexFundDTO[];
  dataMode: "alpaca" | "sim";
  alpacaError: string | null;
  loading: boolean;
  error: string | null;
  portfolio: PortfolioState;
  holdingsValue: number;
  netWorth: number;
  totalPnL: number;
  totalPnLPct: number;
  toggleMarket: () => Promise<void>;
  changeInterval: (nextMs: number) => Promise<void>;
  buyStock: (ticker: string, companyName: string, shares: number, price: number) => TradeResult;
  sellStock: (ticker: string, shares: number, price: number) => TradeResult;
  undoTrade: (tradeId: string) => TradeResult;
  resetPortfolio: () => void;
  refreshNow: () => Promise<void>;
}

const TradingContext = createContext<TradingContextValue | undefined>(undefined);

export const TradingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [marketState, setMarketState] = useState<MarketState | null>(null);
  const [stocks, setStocks] = useState<LiveStock[]>([]);
  const [cryptoPrices, setCryptoPrices] = useState<Record<string, number>>({});
  const [funds, setFunds] = useState<IndexFundDTO[]>([]);
  const [dataMode, setDataMode] = useState<"alpaca" | "sim">(isAlpacaConfigured() ? "alpaca" : "sim");
  const [alpacaError, setAlpacaError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioState>(loadPortfolio);

  const openPricesRef = useRef<Record<string, number>>({});
  const historyRef = useRef<Record<string, number[]>>({});
  const prevPricesRef = useRef<Record<string, number>>({});
  const lastAlpacaFetchRef = useRef<number>(0);
  const alpacaCacheRef = useRef<Record<string, { price: number; prevClose: number; change: number; changePct: number }>>({});

  useEffect(() => {
    try {
      localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(portfolio));
    } catch {
      // ignore storage quota errors
    }
  }, [portfolio]);

  // Periodically sync crypto prices for accurate Portfolio P&L
  useEffect(() => {
    const syncCrypto = () => {
      fetchBinanceTickers(CRYPTO_PAIRS.map((p) => p.symbol))
        .then((list) => {
          const map: Record<string, number> = {};
          for (const t of list) map[t.symbol] = t.lastPrice;
          setCryptoPrices(map);
        })
        .catch(() => {});
    };
    syncCrypto();
    const id = setInterval(syncCrypto, 10000);
    return () => clearInterval(id);
  }, []);

  const pollAll = useCallback(async () => {
    try {
      const [marketDto, stockDtos, fundDtos] = await Promise.all([
        fetchMarketState(),
        fetchAllStocks(),
        fetchAllFunds().catch(() => [] as IndexFundDTO[]),
      ]);

      setMarketState(mapDTO(marketDto));
      setFunds(fundDtos);

      const alpacaEnabled = isAlpacaConfigured();
      if (alpacaEnabled && Date.now() - lastAlpacaFetchRef.current > 12000) {
        lastAlpacaFetchRef.current = Date.now();
        const symbols = stockDtos.map((d) => d.ticker).filter((t) => !t.includes("."));
        try {
          const snaps = await fetchAlpacaSnapshots(symbols);
          if (Object.keys(snaps).length > 0) {
            alpacaCacheRef.current = snaps;
            setDataMode("alpaca");
            setAlpacaError(null);
          }
        } catch (err) {
          setAlpacaError(err instanceof Error ? err.message : "Alpaca API request failed");
          setDataMode("sim");
        }
      }

      const liveStocks: LiveStock[] = stockDtos.map((dto) => {
        const ticker = dto.ticker;
        const alpaca = alpacaEnabled ? alpacaCacheRef.current[ticker] : undefined;
        const price = alpaca ? alpaca.price : Number(dto.price);

        if (openPricesRef.current[ticker] == null) {
          openPricesRef.current[ticker] = alpaca ? alpaca.prevClose : price;
        }
        const openPrice = alpaca ? alpaca.prevClose : openPricesRef.current[ticker];
        const prevPrice = prevPricesRef.current[ticker] ?? price;
        prevPricesRef.current[ticker] = price;

        const existingHistory = historyRef.current[ticker] ?? [];
        const updatedHistory =
          existingHistory.length === 0 || existingHistory[existingHistory.length - 1] !== price
            ? [...existingHistory, price].slice(-MAX_HISTORY_POINTS)
            : existingHistory;
        historyRef.current[ticker] = updatedHistory;

        const change = alpaca ? alpaca.change : price - openPrice;
        const changePct = alpaca ? alpaca.changePct : openPrice > 0 ? (change / openPrice) * 100 : 0;

        return {
          ticker,
          companyName: dto.companyName,
          price,
          openPrice,
          prevPrice,
          change,
          changePct,
          history: updatedHistory,
        };
      });

      setStocks(liveStocks);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect to market backend");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    pollAll();
  }, [pollAll]);

  useEffect(() => {
    const intervalMs = Math.max(1000, Math.min(marketState?.currentIntervalMs ?? 5000, 10000));
    const pollMs = Math.min(intervalMs, 2500);
    const id = setInterval(pollAll, pollMs);
    return () => clearInterval(id);
  }, [marketState?.currentIntervalMs, pollAll]);

  const toggleMarket = useCallback(async () => {
    if (!marketState) return;
    try {
      const updated = marketState.running ? await fetchPauseMarket() : await fetchResumeMarket();
      setMarketState(mapDTO(updated));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle market");
    }
  }, [marketState]);

  const changeInterval = useCallback(async (nextMs: number) => {
    const clamped = Math.max(500, Math.min(20000, nextMs));
    try {
      const updated = await fetchUpdateInterval(clamped);
      setMarketState(mapDTO(updated));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update speed");
    }
  }, []);

  const buyStock = useCallback(
    (ticker: string, companyName: string, shares: number, price: number): TradeResult => {
      if (!Number.isFinite(shares) || shares <= 0) {
        return { ok: false, message: "Enter a valid quantity." };
      }
      const total = shares * price;
      if (total > portfolio.cash) {
        return { ok: false, message: "Insufficient virtual cash balance." };
      }

      setPortfolio((prev) => {
        if (total > prev.cash) return prev;
        const current = prev.holdings[ticker];
        const newShares = Number(((current?.shares ?? 0) + shares).toFixed(6));
        const newAvgCost = current ? (current.shares * current.avgCost + total) / newShares : price;

        const record: TradeRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
          marketDate: marketState?.date ? marketState.date.toISOString() : new Date().toISOString(),
          side: "BUY",
          ticker,
          shares,
          price,
          total,
        };

        return {
          cash: prev.cash - total,
          holdings: {
            ...prev.holdings,
            [ticker]: { ticker, companyName, shares: newShares, avgCost: newAvgCost },
          },
          trades: [record, ...prev.trades].slice(0, 100),
        };
      });

      return { ok: true, message: `Bought ${shares} ${ticker} @ $${price.toFixed(2)}` };
    },
    [portfolio.cash, marketState?.date]
  );

  const sellStock = useCallback(
    (ticker: string, shares: number, price: number): TradeResult => {
      if (!Number.isFinite(shares) || shares <= 0) {
        return { ok: false, message: "Enter a valid quantity." };
      }
      const owned = portfolio.holdings[ticker]?.shares ?? 0;
      if (shares > owned) {
        return { ok: false, message: `You only own ${owned} of ${ticker}.` };
      }
      const total = shares * price;

      setPortfolio((prev) => {
        const current = prev.holdings[ticker];
        if (!current || shares > current.shares) return prev;
        const remaining = Number((current.shares - shares).toFixed(6));
        const nextHoldings = { ...prev.holdings };
        if (remaining <= 0) {
          delete nextHoldings[ticker];
        } else {
          nextHoldings[ticker] = { ...current, shares: remaining };
        }

        const record: TradeRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
          marketDate: marketState?.date ? marketState.date.toISOString() : new Date().toISOString(),
          side: "SELL",
          ticker,
          shares,
          price,
          total,
        };

        return {
          cash: prev.cash + total,
          holdings: nextHoldings,
          trades: [record, ...prev.trades].slice(0, 100),
        };
      });

      return { ok: true, message: `Sold ${shares} ${ticker} @ $${price.toFixed(2)}` };
    },
    [portfolio.holdings, marketState?.date]
  );

  const undoTrade = useCallback(
    (tradeId: string): TradeResult => {
      const target = portfolio.trades.find((t) => t.id === tradeId);
      if (!target) {
        return { ok: false, message: "Trade not found." };
      }

      if (target.side === "BUY") {
        const owned = portfolio.holdings[target.ticker]?.shares ?? 0;
        if (owned + 1e-9 < target.shares) {
          return { ok: false, message: `Cannot undo BUY: only ${owned} ${target.ticker} left in holdings.` };
        }
        setPortfolio((prev) => {
          const cur = prev.holdings[target.ticker];
          if (!cur || cur.shares + 1e-9 < target.shares) return prev;
          const remaining = Number((cur.shares - target.shares).toFixed(6));
          const nextHoldings = { ...prev.holdings };
          if (remaining <= 0) {
            delete nextHoldings[target.ticker];
          } else {
            const totalCostLeft = Math.max(0, cur.shares * cur.avgCost - target.total);
            nextHoldings[target.ticker] = {
              ...cur,
              shares: remaining,
              avgCost: remaining > 0 ? totalCostLeft / remaining : cur.avgCost,
            };
          }
          return {
            cash: prev.cash + target.total,
            holdings: nextHoldings,
            trades: prev.trades.filter((t) => t.id !== tradeId),
          };
        });
        return { ok: true, message: `Cancelled BUY ${target.shares} ${target.ticker} — refunded $${target.total.toFixed(2)}` };
      }

      if (portfolio.cash < target.total) {
        return { ok: false, message: "Insufficient cash to reverse this SELL trade." };
      }
      setPortfolio((prev) => {
        if (prev.cash < target.total) return prev;
        const cur = prev.holdings[target.ticker];
        const newShares = Number(((cur?.shares ?? 0) + target.shares).toFixed(6));
        const newAvg = cur ? (cur.shares * cur.avgCost + target.total) / newShares : target.price;
        return {
          cash: prev.cash - target.total,
          holdings: {
            ...prev.holdings,
            [target.ticker]: {
              ticker: target.ticker,
              companyName: cur?.companyName ?? target.ticker,
              shares: newShares,
              avgCost: newAvg,
            },
          },
          trades: prev.trades.filter((t) => t.id !== tradeId),
        };
      });
      return { ok: true, message: `Cancelled SELL ${target.shares} ${target.ticker} — restored position.` };
    },
    [portfolio.trades, portfolio.holdings, portfolio.cash]
  );

  const resetPortfolio = useCallback(() => {
    setPortfolio({ cash: STARTING_CASH, holdings: {}, trades: [] });
  }, []);

  const stocksByTicker = useMemo(() => {
    const map: Record<string, LiveStock> = {};
    for (const s of stocks) map[s.ticker] = s;
    for (const [sym, p] of Object.entries(cryptoPrices)) {
      map[sym] = {
        ticker: sym,
        companyName: sym,
        price: p,
        openPrice: p,
        prevPrice: p,
        change: 0,
        changePct: 0,
        history: [p],
      };
    }
    return map;
  }, [stocks, cryptoPrices]);

  const holdingsValue = useMemo(() => {
    return Object.values(portfolio.holdings).reduce((sum, h) => {
      const livePrice = cryptoPrices[h.ticker] ?? stocksByTicker[h.ticker]?.price ?? h.avgCost;
      return sum + h.shares * livePrice;
    }, 0);
  }, [portfolio.holdings, stocksByTicker, cryptoPrices]);

  const netWorth = portfolio.cash + holdingsValue;
  const totalPnL = netWorth - STARTING_CASH;
  const totalPnLPct = (totalPnL / STARTING_CASH) * 100;

  const value = useMemo<TradingContextValue>(
    () => ({
      marketState,
      stocks,
      stocksByTicker,
      cryptoPrices,
      funds,
      dataMode,
      alpacaError,
      loading,
      error,
      portfolio,
      holdingsValue,
      netWorth,
      totalPnL,
      totalPnLPct,
      toggleMarket,
      changeInterval,
      buyStock,
      sellStock,
      undoTrade,
      resetPortfolio,
      refreshNow: pollAll,
    }),
    [
      marketState,
      stocks,
      stocksByTicker,
      cryptoPrices,
      funds,
      dataMode,
      alpacaError,
      loading,
      error,
      portfolio,
      holdingsValue,
      netWorth,
      totalPnL,
      totalPnLPct,
      toggleMarket,
      changeInterval,
      buyStock,
      sellStock,
      undoTrade,
      resetPortfolio,
      pollAll,
    ]
  );

  return <TradingContext.Provider value={value}>{children}</TradingContext.Provider>;
};

export function useTrading(): TradingContextValue {
  const ctx = useContext(TradingContext);
  if (!ctx) throw new Error("useTrading must be used inside TradingProvider");
  return ctx;
}
