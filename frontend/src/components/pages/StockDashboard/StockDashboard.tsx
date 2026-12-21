import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import { useNavigate, useParams } from "react-router-dom";
import Page from "../../layout/Page";
import CandlestickChart from "../../shared/CandlestickChart";
import { fetchFullStockByTicker } from "../../../api/StockClient";
import { fetchAlpacaBars, isAlpacaConfigured, subscribeAlpacaLiveBars } from "../../../api/AlpacaClient";
import type { StockFullDTO } from "../../../types/StockDTOs";
import type { Candle, Timeframe } from "../../../utils/indicators";
import { useTrading } from "../../../context/TradingContext";

const timeLabelFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function formatMarketDate(raw: string): string {
  const cleaned = raw.replace(/\[.*\]$/, "");
  const d = new Date(cleaned);
  return Number.isNaN(d.getTime()) ? raw : timeLabelFormatter.format(d);
}

function synthesizeCandlesFromPrices(prices: number[]): Candle[] {
  const nowSec = Math.floor(Date.now() / 1000);
  const step = 60;
  return prices.map((close, idx) => {
    const open = idx === 0 ? close * 0.999 : prices[idx - 1];
    const spread = Math.max(Math.abs(close - open) * 0.6, close * 0.0005);
    return {
      time: nowSec - (prices.length - idx) * step,
      open,
      high: Math.max(open, close) + spread,
      low: Math.min(open, close) - spread,
      close,
      volume: Math.round(1000 + Math.abs(close - open) * 5000),
    };
  });
}

const StockDashboard: React.FC = () => {
  const { ticker = "" } = useParams();
  const navigate = useNavigate();
  const { stocksByTicker, portfolio, buyStock, sellStock, shortStock, coverShort, placeOrder, cancelOrder, toggleWatchlist } = useTrading();

  const [details, setDetails] = useState<StockFullDTO | null>(null);
  const [timeframe, setTimeframe] = useState<Timeframe>("5m");
  const [alpacaBars, setAlpacaBars] = useState<Candle[]>([]);
  const [liveBar, setLiveBar] = useState<Candle | null>(null);
  const [alpacaStatus, setAlpacaStatus] = useState<"connecting" | "live" | "closed" | "error">("closed");
  const [alpacaError, setAlpacaError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qtyText, setQtyText] = useState("10");
  const [feedback, setFeedback] = useState<{ severity: "success" | "error"; text: string } | null>(null);
  const [orderMode, setOrderMode] = useState<"MARKET" | "LIMIT" | "STOP" | "PROFIT" | "BRACKET" | "TRAILING" | "OCO">("MARKET");
  const [triggerPriceText, setTriggerPriceText] = useState("");

  const [compareTicker, setCompareTicker] = useState("");
  const [comparisonCandles, setComparisonCandles] = useState<Candle[]>([]);

  const [stopLossPrice, setStopLossPrice] = useState<number>();
  const [takeProfitPrice, setTakeProfitPrice] = useState<number>();

  const [timeInForce, setTimeInForce] = useState<"GTC" | "DAY">("GTC");

  const alpacaEnabled = isAlpacaConfigured();
  const liveStock = stocksByTicker[ticker];
  const holding = portfolio.holdings[ticker];

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchFullStockByTicker(ticker)
      .then((res) => {
        if (active) setDetails(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ticker]);

  // Fetch real Alpaca OHLC candles + live WebSocket when keys are configured
  useEffect(() => {
    if (!alpacaEnabled || !ticker) return;
    let active = true;
    setLiveBar(null);

    fetchAlpacaBars(ticker, timeframe, 220)
      .then((bars) => {
        if (!active) return;
        setAlpacaBars(bars);
        setAlpacaError(null);
      })
      .catch((err) => {
        if (active) setAlpacaError(err instanceof Error ? err.message : "Failed to load Alpaca bars");
      });

    const unsub = subscribeAlpacaLiveBars(
      [ticker],
      (_sym, bar) => {
        if (timeframe === "1m") setLiveBar(bar);
      },
      setAlpacaStatus
    );

    return () => {
      active = false;
      unsub();
    };
  }, [alpacaEnabled, ticker, timeframe]);

  // Fetch comparison stock bars when an Alpaca-enabled comparison ticker is entered.
  useEffect(() => {
    const symbol = compareTicker.trim().toUpperCase();
    if (!alpacaEnabled || !symbol) {
      setComparisonCandles([]);
      return;
    }
    let active = true;
    fetchAlpacaBars(symbol, timeframe, 220)
      .then((bars) => { if (active) setComparisonCandles(bars); })
      .catch(() => { if (active) setComparisonCandles([]); });
    return () => { active = false; };
  }, [alpacaEnabled, compareTicker, timeframe]);

  const candles = useMemo(() => {
    if (alpacaEnabled && alpacaBars.length > 0) return alpacaBars;
    const hist = liveStock?.history ?? (details?.price ? [details.price] : []);
    return synthesizeCandlesFromPrices(hist);
  }, [alpacaEnabled, alpacaBars, liveStock?.history, details?.price]);

  const usingRealData = alpacaEnabled && alpacaBars.length > 0;
  const currentPrice =
    (usingRealData ? liveBar?.close ?? alpacaBars[alpacaBars.length - 1].close : undefined) ??
    liveStock?.price ??
    details?.price ??
    0;

  const qty = Number(qtyText);
  const estTotal = Number.isFinite(qty) && qty > 0 ? qty * currentPrice : 0;
  const maxBuyShares = currentPrice > 0 ? Math.floor(portfolio.cash / currentPrice) : 0;

  const handleSubmitOrder = () => {
    const name = details?.companyName ?? liveStock?.companyName ?? ticker;
    if (orderMode !== "MARKET") {
      const triggerPrice = Number(triggerPriceText);
      const orderType = orderMode === "LIMIT"
        ? (side === "BUY" ? "LIMIT_BUY" : "LIMIT_SELL")
        : orderMode === "STOP"
          ? "STOP_LOSS"
          : orderMode === "PROFIT"
            ? "TAKE_PROFIT"
            : orderMode === "TRAILING"
              ? "TRAILING_STOP"
              : orderMode === "BRACKET"
                ? "BRACKET"
                : "OCO";
      const result = placeOrder({
        ticker,
        companyName: name,
        side,
        orderType,
        shares: qty,
        triggerPrice,
        stopPrice: stopLossPrice,
        targetPrice: takeProfitPrice,
        trailingPercent: orderMode === "TRAILING" ? 5 : undefined,
        ocoGroupId: orderMode === "OCO" ? `${ticker}-${Date.now()}` : undefined,
        timeInForce: "GTC",
      });
      setFeedback({ severity: result.ok ? "success" : "error", text: result.message });
      return;
    }

    const result = side === "BUY"
      ? buyStock(ticker, name, qty, currentPrice)
      : sellStock(ticker, qty, currentPrice);
    setFeedback({ severity: result.ok ? "success" : "error", text: result.message });

    if (orderMode === "MARKET" && side === "BUY") {
      if (stopLossPrice != null) placeOrder({ ticker, companyName: name, side: "SELL", orderType: "STOP_LOSS", shares: qty, triggerPrice: stopLossPrice, stopPrice: stopLossPrice, timeInForce: "GTC" });
      if (takeProfitPrice != null) placeOrder({ ticker, companyName: name, side: "SELL", orderType: "TAKE_PROFIT", shares: qty, triggerPrice: takeProfitPrice, targetPrice: takeProfitPrice, timeInForce: "GTC" });
    }
  };

  useEffect(() => {
    if (currentPrice > 0 && stopLossPrice == null) setStopLossPrice(Number((currentPrice * 0.95).toFixed(2)));
    if (currentPrice > 0 && takeProfitPrice == null) setTakeProfitPrice(Number((currentPrice * 1.05).toFixed(2)));
  }, [ticker, currentPrice, stopLossPrice, takeProfitPrice]);

  if (loading && !liveStock && !details && alpacaBars.length === 0) {
    return (
      <Page>
        <Box sx={{ py: 10, display: "flex", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      </Page>
    );
  }

  return (
    <Page>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/")} sx={{ color: "text.secondary" }}>
            Back to US Stocks
          </Button>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button
              size="small"
              variant="outlined"
              startIcon={portfolio.watchlist.includes(ticker) ? <StarIcon /> : <StarBorderIcon />}
              onClick={() => toggleWatchlist(ticker)}
              sx={{ borderColor: "#253044", color: portfolio.watchlist.includes(ticker) ? "#f5b041" : "text.secondary" }}
            >
              {portfolio.watchlist.includes(ticker) ? "Watchlisted" : "Watchlist"}
            </Button>
            <Chip
              size="small"
              icon={
                <FiberManualRecordIcon
                  sx={{
                    fontSize: "10px !important",
                    color: usingRealData ? "#00c896 !important" : "#f5b041 !important",
                  }}
                />
              }
              label={
                usingRealData
                  ? alpacaStatus === "live"
                    ? "LIVE • ALPACA WS"
                    : "ALPACA IEX BARS"
                  : "SIMULATED CANDLES (Add Alpaca keys for live)"
              }
              sx={{
                fontWeight: 700,
                fontSize: 11,
                backgroundColor: usingRealData ? "rgba(0,200,150,0.12)" : "rgba(245,176,65,0.12)",
                color: usingRealData ? "#00c896" : "#f5b041",
              }}
            />
          </Stack>
        </Box>

        {alpacaError && <Alert severity="warning">{alpacaError}</Alert>}

        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2.5, alignItems: "flex-start" }}>
          <Paper sx={{ flex: "1 1 600px", p: 2.5 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 2 }}>
              <Box>
                <Typography variant="h4">{ticker}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {details?.companyName ?? liveStock?.companyName}
                </Typography>
              </Box>
              <Box sx={{ textAlign: { xs: "left", sm: "right" } }}>
                <Typography variant="h4" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  ${currentPrice.toFixed(2)}
                </Typography>
                {liveStock && (
                  <Typography
                    variant="body2"
                    fontWeight={600}
                    sx={{ color: liveStock.change >= 0 ? "success.main" : "error.main" }}
                  >
                    {liveStock.change >= 0 ? "+" : ""}
                    ${liveStock.change.toFixed(2)} ({liveStock.changePct >= 0 ? "+" : ""}
                    {liveStock.changePct.toFixed(2)}%)
                  </Typography>
                )}
              </Box>
            </Box>

            <TextField
              size="small"
              label="Compare Stock (e.g. NVDA)"
              value={compareTicker}
              onChange={(event) => setCompareTicker(event.target.value)}
              sx={{ mb: 1.5, maxWidth: 220 }}
            />

            <CandlestickChart
              candles={candles}
              liveCandle={usingRealData ? liveBar : null}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              showTimeframes={alpacaEnabled}
              height={370}
              priceDecimals={2}
              comparisonCandles={comparisonCandles}
              comparisonLabel={compareTicker.trim().toUpperCase() || undefined}
              stopLossPrice={stopLossPrice}
              takeProfitPrice={takeProfitPrice}
              onStopLossChange={setStopLossPrice}
              onTakeProfitChange={setTakeProfitPrice}
              tradeMarkers={portfolio.trades
                .filter((trade) => trade.ticker === ticker)
                .slice(0, 30)
                .map((trade) => ({ time: Math.floor(new Date(trade.timestamp).getTime() / 1000), side: trade.side, price: trade.price }))}
            />

            {details && (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2.5 }}>
                <Chip label={`Sector: ${details.sector}`} size="small" variant="outlined" />
                <Chip label={`Cap: ${details.marketCap}`} size="small" variant="outlined" />
                <Chip label={`Volatility: ${details.volatility}`} size="small" variant="outlined" />
                <Chip
                  label={`Rating: ${details.investorRating}`}
                  size="small"
                  sx={{ backgroundColor: "rgba(79,140,255,0.14)", color: "#4f8cff", fontWeight: 600 }}
                />
              </Stack>
            )}
          </Paper>

          <Paper sx={{ flex: "0 1 320px", width: "100%", p: 2.5 }}>
            <Tabs
              value={side}
              onChange={(_, v) => {
                setSide(v as "BUY" | "SELL");
                setFeedback(null);
              }}
              variant="fullWidth"
              sx={{
                mb: 2,
                "& .MuiTabs-indicator": { backgroundColor: side === "BUY" ? "#00c896" : "#ff5b6e" },
              }}
            >
              <Tab value="BUY" label="Buy" sx={{ fontWeight: 700 }} />
              <Tab value="SELL" label="Sell" sx={{ fontWeight: 700 }} />
            </Tabs>

            <Typography variant="caption" color="text.secondary">
              Shares
            </Typography>
            <TextField
              fullWidth
              type="number"
              size="small"
              value={qtyText}
              onChange={(e) => setQtyText(e.target.value)}
              inputProps={{ min: 1, step: 1 }}
              sx={{ mt: 0.5, mb: 1.5 }}
            />

            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              {(side === "BUY" ? [1, 5, 10, 25] : [1, 5, 10]).map((preset) => (
                <Button
                  key={preset}
                  size="small"
                  variant="outlined"
                  onClick={() => setQtyText(String(preset))}
                  sx={{ flex: 1, borderColor: "#253044", fontSize: 12 }}
                >
                  {preset}
                </Button>
              ))}
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQtyText(String(side === "BUY" ? maxBuyShares : holding?.shares ?? 0))}
                sx={{ flex: 1, borderColor: "#253044", fontSize: 12 }}
              >
                Max
              </Button>
            </Stack>

            <Divider sx={{ my: 1.5 }} />

            <Stack direction="row" spacing={0.8} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
              {(["MARKET", "LIMIT", "STOP", "PROFIT", "BRACKET", "TRAILING", "OCO"] as const).map((mode) => (
                <Chip
                  key={mode}
                  size="small"
                  label={mode === "PROFIT" ? "TAKE PROFIT" : mode}
                  onClick={() => setOrderMode(mode)}
                  sx={{ cursor: "pointer", fontWeight: 700, fontSize: 10, backgroundColor: orderMode === mode ? "rgba(79,140,255,0.18)" : "transparent", color: orderMode === mode ? "#4f8cff" : "text.secondary", border: "1px solid #253044" }}
                />
              ))}
            </Stack>

            {orderMode !== "MARKET" && (
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Trigger Price"
                value={triggerPriceText}
                onChange={(event) => setTriggerPriceText(event.target.value)}
                inputProps={{ min: 0.01, step: 0.01 }}
                sx={{ mb: 1.5 }}
              />
            )}

            <Stack spacing={1} sx={{ mb: 2 }}>
              <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                <Typography variant="body2" color="text.secondary">Market Price</Typography>
                <Typography variant="body2" fontWeight={600}>${currentPrice.toFixed(2)}</Typography>
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                <Typography variant="body2" color="text.secondary">
                  Estimated {side === "BUY" ? "Cost" : "Proceeds"}
                </Typography>
                <Typography variant="body2" fontWeight={700}>
                  ${estTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </Typography>
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                <Typography variant="body2" color="text.secondary">Available Cash</Typography>
                <Typography variant="body2">
                  ${portfolio.cash.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </Typography>
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                <Typography variant="body2" color="text.secondary">Shares Owned</Typography>
                <Typography variant="body2" fontWeight={600}>{holding?.shares ?? 0}</Typography>
              </Box>
            </Stack>

            <Button
              fullWidth
              variant="contained"
              onClick={handleSubmitOrder}
              sx={{
                py: 1.2,
                backgroundColor: side === "BUY" ? "#00c896" : "#ff5b6e",
                color: "#0b0e14",
                fontWeight: 700,
                "&:hover": { backgroundColor: side === "BUY" ? "#00b085" : "#e84a5d" },
              }}
            >
              {side} {ticker}
            </Button>

            <Stack direction="row" spacing={1} sx={{ mb: 1.2 }}>
              <Button
                fullWidth
                size="small"
                variant="outlined"
                onClick={() => {
                  const result = shortStock(ticker, details?.companyName ?? liveStock?.companyName ?? ticker, qty, currentPrice);
                  setFeedback({ severity: result.ok ? "success" : "error", text: result.message });
                }}
                sx={{ borderColor: "#ff5b6e", color: "#ff5b6e", fontWeight: 700 }}
              >
                Short
              </Button>
              <Button
                fullWidth
                size="small"
                variant="outlined"
                onClick={() => {
                  const result = coverShort(ticker, qty, currentPrice);
                  setFeedback({ severity: result.ok ? "success" : "error", text: result.message });
                }}
                sx={{ borderColor: "#00c896", color: "#00c896", fontWeight: 700 }}
              >
                Cover
              </Button>
            </Stack>

            {portfolio.orders.filter((order) => order.ticker === ticker).length > 0 && (
              <Stack spacing={0.8} sx={{ mt: 1.5 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Pending Orders</Typography>
                {portfolio.orders.filter((order) => order.ticker === ticker).map((order) => (
                  <Box key={order.id} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 1, borderRadius: 1.5, border: "1px solid #253044" }}>
                    <Typography variant="caption">
                      {order.orderType.replace("_", " ")} • {order.shares} @ ${order.triggerPrice.toFixed(2)}
                    </Typography>
                    <Button size="small" color="error" onClick={() => cancelOrder(order.id)}>Cancel</Button>
                  </Box>
                ))}
              </Stack>
            )}

            {feedback && (
              <Alert severity={feedback.severity} sx={{ mt: 1.8 }}>
                {feedback.text}
              </Alert>
            )}

            <Stack direction="row" spacing={0.8} sx={{ mb: 1.2 }}>
              {(["GTC", "DAY"] as const).map((mode) => (
                <Chip
                  key={mode}
                  size="small"
                  label={mode === "GTC" ? "Good Till Cancelled" : "Day Only"}
                  onClick={() => setTimeInForce(mode)}
                  sx={{ cursor: "pointer", fontWeight: 700, fontSize: 10, backgroundColor: timeInForce === mode ? "rgba(245,176,65,0.18)" : "transparent", color: timeInForce === mode ? "#f5b041" : "text.secondary", border: "1px solid #253044" }}
                />
              ))}
            </Stack>
          </Paper>
        </Box>

        <Paper sx={{ p: 2.5 }}>
          <Typography variant="h6" sx={{ mb: 1.5 }}>
            Recent News Releases
          </Typography>
          {details?.newsReleases && details.newsReleases.length > 0 ? (
            <Stack spacing={1.2}>
              {details.newsReleases.slice(0, 8).map((item, idx) => (
                <Box
                  key={idx}
                  sx={{ p: 1.5, borderRadius: 2, backgroundColor: "#0e131c", border: "1px solid #1e2736" }}
                >
                  <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.4 }}>
                    <Chip size="small" label={item.eventType} sx={{ height: 20, fontSize: 11 }} />
                    <Typography variant="caption" color="text.secondary">
                      {formatMarketDate(item.dateReleased)}
                    </Typography>
                  </Box>
                  <Typography variant="body2">{item.template}</Typography>
                </Box>
              ))}
            </Stack>
          ) : (
            <Typography variant="body2" color="text.secondary">
              No news events released for {ticker} yet.
            </Typography>
          )}
        </Paper>
      </Box>
    </Page>
  );
};

export default StockDashboard;
