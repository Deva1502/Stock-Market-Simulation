import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fetchMarketState, fetchPauseMarket, fetchResumeMarket, fetchUpdateInterval } from "../api/MarketClient";
import { fetchAllStocks } from "../api/StockClient";
import { fetchAllFunds } from "../api/FundClient";
import { fetchAlpacaSnapshots, isAlpacaConfigured } from "../api/AlpacaClient";
import { CRYPTO_PAIRS, fetchBinanceTickers } from "../api/BinanceClient";
import { mapDTO, type MarketState } from "../types/MarketDTOs";
import type { LiveStock } from "../types/StockDTOs";
import type { IndexFundDTO } from "../types/FundDTOs";
import { subscribeMarketStream } from "../api/MarketStreamClient";

export type TradingOrderType =
  | "LIMIT_BUY"
  | "LIMIT_SELL"
  | "STOP_LOSS"
  | "TAKE_PROFIT"
  | "BRACKET"
  | "TRAILING_STOP"
  | "OCO";

export type TimeInForce = "GTC" | "DAY";

export interface TradingOrder {
  id: string;
  ticker: string;
  companyName: string;
  side: "BUY" | "SELL";
  orderType: TradingOrderType;
  shares: number;
  triggerPrice: number;
  createdAt: string;
  marketDate: string;
  timeInForce: TimeInForce;
  expiresAt?: string;
  stopPrice?: number;
  targetPrice?: number;
  trailingPercent?: number;
  ocoGroupId?: string;
  filledShares: number;
  status: "OPEN" | "PARTIALLY_FILLED" | "FILLED" | "CANCELLED" | "EXPIRED";
}

export interface Holding {
  ticker: string;
  companyName: string;
  shares: number;
  avgCost: number;
}

export interface ShortPosition {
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
  shortPositions: Record<string, ShortPosition>;
  trades: TradeRecord[];
  orders: TradingOrder[];
  watchlist: string[];
}

const STARTING_CASH = 100_000;
const PORTFOLIO_STORAGE_KEY = "pulsetrade_portfolio_v1";
const MAX_HISTORY_POINTS = 60;

function loadPortfolio(): PortfolioState {
  try {
    const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return { cash: STARTING_CASH, holdings: {}, shortPositions: {}, trades: [], orders: [], watchlist: [] };
    const parsed = JSON.parse(raw) as Partial<PortfolioState>;
    return {
      cash: typeof parsed.cash === "number" ? parsed.cash : STARTING_CASH,
      holdings: parsed.holdings && typeof parsed.holdings === "object" ? parsed.holdings : {},
      shortPositions: parsed.shortPositions && typeof parsed.shortPositions === "object" ? parsed.shortPositions : {},
      trades: Array.isArray(parsed.trades) ? parsed.trades : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
    };
  } catch {
    return { cash: STARTING_CASH, holdings: {}, shortPositions: {}, trades: [], orders: [], watchlist: [] };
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
  shortStock: (ticker: string, companyName: string, shares: number, price: number) => TradeResult;
  coverShort: (ticker: string, shares: number, price: number) => TradeResult;
  placeOrder: (order: Omit<TradingOrder, "id" | "createdAt" | "marketDate" | "filledShares" | "status"> & Partial<Pick<TradingOrder, "timeInForce" | "expiresAt" | "stopPrice" | "targetPrice" | "trailingPercent" | "ocoGroupId">>) => TradeResult;
  cancelOrder: (orderId: string) => TradeResult;
  toggleWatchlist: (ticker: string) => void;
  undoTrade: (tradeId: string) => TradeResult;
  resetPortfolio: () => void;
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
          ...prev,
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
          ...prev,
          cash: prev.cash + total,
          holdings: nextHoldings,
          trades: [record, ...prev.trades].slice(0, 100),
        };
      });

      return { ok: true, message: `Sold ${shares} ${ticker} @ $${price.toFixed(2)}` };
    },
    [portfolio.holdings, marketState?.date]
  );

  const shortStock = useCallback(
    (ticker: string, companyName: string, shares: number, price: number): TradeResult => {
      if (!Number.isFinite(shares) || shares <= 0) return { ok: false, message: "Enter a valid quantity." };
      const marginRequired = shares * price;
      if (marginRequired > portfolio.cash) return { ok: false, message: "Insufficient virtual cash for margin requirement." };
      setPortfolio((prev) => {
        const current = prev.shortPositions[ticker];
        const newShares = Number(((current?.shares ?? 0) + shares).toFixed(6));
        const totalReceived = shares * price;
        const newAvgCost = current
          ? (current.shares * current.avgCost + totalReceived) / newShares
          : price;
        const record: TradeRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
          marketDate: marketState?.date ? marketState.date.toISOString() : new Date().toISOString(),
          side: "SELL",
          ticker,
          shares,
          price,
          total: totalReceived,
        };
        return {
          ...prev,
          cash: prev.cash + totalReceived,
          shortPositions: {
            ...prev.shortPositions,
            [ticker]: { ticker, companyName, shares: newShares, avgCost: newAvgCost },
          },
          trades: [record, ...prev.trades].slice(0, 100),
        };
      });
      return { ok: true, message: `Shorted ${shares} ${ticker} @ $${price.toFixed(2)}` };
    },
    [portfolio.cash, marketState?.date]
  );

  const coverShort = useCallback(
    (ticker: string, shares: number, price: number): TradeResult => {
      if (!Number.isFinite(shares) || shares <= 0) return { ok: false, message: "Enter a valid quantity." };
      const current = portfolio.shortPositions[ticker];
      if (!current || shares > current.shares) return { ok: false, message: `You have no sufficient ${ticker} short position.` };
      const buybackCost = shares * price;
      if (buybackCost > portfolio.cash) return { ok: false, message: "Insufficient virtual cash to cover short position." };
      setPortfolio((prev) => {
        const position = prev.shortPositions[ticker];
        if (!position || shares > position.shares) return prev;
        const remaining = Number((position.shares - shares).toFixed(6));
        const next = { ...prev.shortPositions };
        if (remaining <= 0) delete next[ticker];
        else next[ticker] = { ...position, shares: remaining };
        const record: TradeRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
          marketDate: marketState?.date ? marketState.date.toISOString() : new Date().toISOString(),
          side: "BUY",
          ticker,
          shares,
          price,
          total: buybackCost,
        };
        return { ...prev, cash: prev.cash - buybackCost, shortPositions: next, trades: [record, ...prev.trades].slice(0, 100) };
      });
      return { ok: true, message: `Covered ${shares} ${ticker} @ $${price.toFixed(2)}` };
    },
    [portfolio.cash, portfolio.shortPositions, marketState?.date]
  );

  const placeOrder = useCallback(
    (order: Omit<TradingOrder, "id" | "createdAt" | "marketDate" | "filledShares" | "status"> & Partial<Pick<TradingOrder, "timeInForce" | "expiresAt" | "stopPrice" | "targetPrice" | "trailingPercent" | "ocoGroupId">>): TradeResult => {
      if (!Number.isFinite(order.shares) || order.shares <= 0 || !Number.isFinite(order.triggerPrice) || order.triggerPrice <= 0) {
        return { ok: false, message: "Enter a valid quantity and trigger price." };
      }
      const estimatedCost = order.shares * order.triggerPrice;
      if (order.side === "BUY" && estimatedCost > portfolio.cash) {
        return { ok: false, message: "Insufficient virtual cash for this pending order." };
      }
      if (order.side === "SELL") {
        const available = portfolio.holdings[order.ticker]?.shares ?? portfolio.shortPositions[order.ticker]?.shares ?? 0;
        if (order.shares > available) return { ok: false, message: `Pending sell exceeds available ${order.ticker} quantity.` };
      }
      const tradingOrder: TradingOrder = {
        ...order,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        marketDate: marketState?.date ? marketState.date.toISOString() : new Date().toISOString(),
        timeInForce: order.timeInForce ?? "GTC",
        expiresAt: order.expiresAt,
        stopPrice: order.stopPrice,
        targetPrice: order.targetPrice,
        trailingPercent: order.trailingPercent,
        ocoGroupId: order.ocoGroupId,
        filledShares: 0,
        status: "OPEN",
      };
      setPortfolio((prev) => ({ ...prev, orders: [tradingOrder, ...prev.orders].slice(0, 50) }));
      return { ok: true, message: `${order.orderType.replace("_", " ")} order placed for ${order.shares} ${order.ticker} @ $${order.triggerPrice.toFixed(2)}` };
    },
    [portfolio.cash, portfolio.holdings, portfolio.shortPositions, marketState?.date]
  );

  const cancelOrder = useCallback((orderId: string): TradeResult => {
    const exists = portfolio.orders.some((order) => order.id === orderId);
    if (!exists) return { ok: false, message: "Pending order not found." };
    setPortfolio((prev) => ({ ...prev, orders: prev.orders.filter((order) => order.id !== orderId) }));
    return { ok: true, message: "Pending order cancelled." };
  }, [portfolio.orders]);

  const toggleWatchlist = useCallback((ticker: string) => {
    setPortfolio((prev) => {
      const exists = prev.watchlist.includes(ticker);
      return {
        ...prev,
        watchlist: exists ? prev.watchlist.filter((item) => item !== ticker) : [...prev.watchlist, ticker],
      };
    });
  }, []);

  const undoTrade = useCallback(
    (tradeId: string): TradeResult => {
      const target = portfolio.trades.find((trade) => trade.id === tradeId);
      if (!target) return { ok: false, message: "Trade not found." };

      if (target.side === "BUY") {
        setPortfolio((prev) => {
          const holding = prev.holdings[target.ticker];
          if (holding && holding.shares >= target.shares) {
            const remaining = Number((holding.shares - target.shares).toFixed(6));
            const nextHoldings = { ...prev.holdings };
            if (remaining <= 0) delete nextHoldings[target.ticker];
            else nextHoldings[target.ticker] = { ...holding, shares: remaining };
            return { ...prev, cash: prev.cash + target.total, holdings: nextHoldings, trades: prev.trades.filter((trade) => trade.id !== tradeId) };
          }
          const short = prev.shortPositions[target.ticker];
          if (short && short.shares >= target.shares) {
            const remaining = Number((short.shares - target.shares).toFixed(6));
            const nextShort = { ...prev.shortPositions };
            if (remaining <= 0) delete nextShort[target.ticker];
            else nextShort[target.ticker] = { ...short, shares: remaining };
            return { ...prev, cash: prev.cash + target.total, shortPositions: nextShort, trades: prev.trades.filter((trade) => trade.id !== tradeId) };
          }
          return prev;
        });
        return { ok: true, message: `Cancelled BUY ${target.shares} ${target.ticker}.` };
      }

      setPortfolio((prev) => {
        if (prev.cash < target.total) return prev;
        const holding = prev.holdings[target.ticker];
        const shares = Number(((holding?.shares ?? 0) + target.shares).toFixed(6));
        return {
          ...prev,
          cash: prev.cash - target.total,
          holdings: { ...prev.holdings, [target.ticker]: { ticker: target.ticker, companyName: holding?.companyName ?? target.ticker, shares, avgCost: target.price } },
          trades: prev.trades.filter((trade) => trade.id !== tradeId),
        };
      });
      return { ok: true, message: `Cancelled SELL ${target.shares} ${target.ticker}.` };
    },
    [portfolio.trades]
  );

  const resetPortfolio = useCallback(() => {
    setPortfolio({ cash: STARTING_CASH, holdings: {}, shortPositions: {}, trades: [], orders: [], watchlist: [] });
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
    const longValue = Object.values(portfolio.holdings).reduce((sum, h) => {
      const livePrice = cryptoPrices[h.ticker] ?? stocksByTicker[h.ticker]?.price ?? h.avgCost;
      return sum + h.shares * livePrice;
    }, 0);
    const shortLiability = Object.values(portfolio.shortPositions).reduce((sum, position) => {
      const livePrice = cryptoPrices[position.ticker] ?? stocksByTicker[position.ticker]?.price ?? position.avgCost;
      return sum + position.shares * livePrice;
    }, 0);
    return longValue - shortLiability;
  }, [portfolio.holdings, portfolio.shortPositions, stocksByTicker, cryptoPrices]);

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
      shortStock,
      coverShort,
      placeOrder,
      cancelOrder,
      toggleWatchlist,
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
      shortStock,
      coverShort,
      placeOrder,
      cancelOrder,
      toggleWatchlist,
      undoTrade,
      resetPortfolio,
      pollAll,
    ]
  );

  useEffect(() => {
    if (portfolio.orders.length === 0) return;

    const now = Date.now();
    const expired = portfolio.orders.filter((order) => {
      if (order.timeInForce === "DAY") {
        const created = new Date(order.createdAt).getTime();
        return now - created > 24 * 60 * 60 * 1000;
      }
      return order.expiresAt != null && new Date(order.expiresAt).getTime() <= now;
    });

    if (expired.length > 0) {
      const expiredIds = new Set(expired.map((order) => order.id));
      setPortfolio((prev) => ({
        ...prev,
        orders: prev.orders
          .filter((order) => !expiredIds.has(order.id))
          .map((order) => order),
      }));
    }

    for (const order of portfolio.orders) {
      if (order.orderType !== "TRAILING_STOP" || order.trailingPercent == null) continue;
      const livePrice = stocksByTicker[order.ticker]?.price ?? cryptoPrices[order.ticker];
      if (livePrice == null) continue;
      const trailingTrigger = livePrice * (1 - order.trailingPercent / 100);
      if (trailingTrigger > order.triggerPrice) {
        setPortfolio((prev) => ({
          ...prev,
          orders: prev.orders.map((item) => item.id === order.id ? { ...item, triggerPrice: trailingTrigger } : item),
        }));
      }
    }

    const executed = portfolio.orders.filter((order) => {
      const livePrice = stocksByTicker[order.ticker]?.price ?? cryptoPrices[order.ticker];
      if (livePrice == null || expired.some((item) => item.id === order.id)) return false;
      if (order.orderType === "LIMIT_BUY") return livePrice <= order.triggerPrice;
      if (order.orderType === "LIMIT_SELL") return livePrice >= order.triggerPrice;
      if (order.orderType === "STOP_LOSS") return livePrice <= order.triggerPrice;
      if (order.orderType === "TAKE_PROFIT") return livePrice >= order.triggerPrice;
      if (order.orderType === "TRAILING_STOP") return livePrice <= order.triggerPrice;
      if (order.orderType === "BRACKET") return livePrice <= (order.stopPrice ?? order.triggerPrice) || livePrice >= (order.targetPrice ?? order.triggerPrice);
      if (order.orderType === "OCO") return livePrice <= (order.stopPrice ?? order.triggerPrice) || livePrice >= (order.targetPrice ?? order.triggerPrice);
      return false;
    });

    if (executed.length === 0) return;

    for (const order of executed) {
      const livePrice = stocksByTicker[order.ticker]?.price ?? cryptoPrices[order.ticker] ?? order.triggerPrice;
      const remainingBeforeFill = order.shares - order.filledShares;
      const fillShares = remainingBeforeFill <= 1 ? remainingBeforeFill : Math.max(1, Math.ceil(remainingBeforeFill * 0.25));
      if (order.side === "BUY") buyStock(order.ticker, order.companyName, fillShares, livePrice);
      else sellStock(order.ticker, fillShares, livePrice);

      setPortfolio((prev) => {
        const nextFilled = order.filledShares + fillShares;
        const complete = nextFilled >= order.shares;
        const siblingIds = order.ocoGroupId
          ? new Set(prev.orders.filter((item) => item.ocoGroupId === order.ocoGroupId && item.id !== order.id).map((item) => item.id))
          : new Set<string>();
        return {
          ...prev,
          orders: prev.orders
            .filter((item) => !siblingIds.has(item.id))
            .map((item) => item.id === order.id
              ? complete
                ? { ...item, filledShares: nextFilled, status: "FILLED" as const }
                : { ...item, filledShares: nextFilled, status: "PARTIALLY_FILLED" as const }
              : item)
            .filter((item) => item.status !== "FILLED"),
        };
      });
    }
  }, [stocksByTicker, cryptoPrices, portfolio.orders, buyStock, sellStock]);

  useEffect(() => {
    const unsubscribe = subscribeMarketStream(
      (payload) => {
        setMarketState(mapDTO(payload.market));
        setStocks((existing) => {
          const existingMap = new Map(existing.map((stock) => [stock.ticker, stock]));
          return payload.stocks.map((dto) => {
            const previous = existingMap.get(dto.ticker);
            const openPrice = previous?.openPrice ?? dto.price;
            const prevPrice = previous?.price ?? dto.price;
            const history = [...(previous?.history ?? []), dto.price].slice(-MAX_HISTORY_POINTS);
            const change = dto.price - openPrice;
            return {
              ticker: dto.ticker,
              companyName: dto.companyName,
              price: dto.price,
              openPrice,
              prevPrice,
              change,
              changePct: openPrice > 0 ? (change / openPrice) * 100 : 0,
              history,
            };
          });
        });
        setError(null);
      },
      () => setError("Live market stream disconnected. Retrying automatically.")
    );
    return unsubscribe;
  }, []);

  return <TradingContext.Provider value={value}>{children}</TradingContext.Provider>;
};

export function useTrading(): TradingContextValue {
  const ctx = useContext(TradingContext);
  if (!ctx) throw new Error("useTrading must be used inside TradingProvider");
  return ctx;
}
