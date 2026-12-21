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
  const { stocksByTicker, portfolio, buyStock, sellStock } = useTrading();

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
    const result =
      side === "BUY" ? buyStock(ticker, name, qty, currentPrice) : sellStock(ticker, qty, currentPrice);
    setFeedback({ severity: result.ok ? "success" : "error", text: result.message });
  };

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

            <CandlestickChart
              candles={candles}
              liveCandle={usingRealData ? liveBar : null}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              showTimeframes={alpacaEnabled}
              height={370}
              priceDecimals={2}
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

            {feedback && (
              <Alert severity={feedback.severity} sx={{ mt: 1.8 }}>
                {feedback.text}
              </Alert>
            )}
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
