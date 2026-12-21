import React, { useEffect, useState } from "react";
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
import { CRYPTO_PAIRS, fetchBinanceKlines, subscribeBinanceKline } from "../../../api/BinanceClient";
import type { Candle, Timeframe } from "../../../utils/indicators";
import { useTrading } from "../../../context/TradingContext";

const CryptoDetailPage: React.FC = () => {
  const { symbol = "BTCUSDT" } = useParams();
  const upperSymbol = symbol.toUpperCase();
  const navigate = useNavigate();
  const { portfolio, buyStock, sellStock } = useTrading();

  const meta = CRYPTO_PAIRS.find((p) => p.symbol === upperSymbol) ?? {
    symbol: upperSymbol,
    base: upperSymbol.replace(/USDT$/, ""),
    name: upperSymbol,
  };

  const [timeframe, setTimeframe] = useState<Timeframe>("1m");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [liveCandle, setLiveCandle] = useState<Candle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<"connecting" | "live" | "closed">("connecting");

  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qtyText, setQtyText] = useState("0.1");
  const [feedback, setFeedback] = useState<{ severity: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLiveCandle(null);

    fetchBinanceKlines(upperSymbol, timeframe, 220)
      .then((rows) => {
        if (!active) return;
        setCandles(rows);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Binance candles");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubscribe = subscribeBinanceKline(
      upperSymbol,
      timeframe,
      (bar) => {
        setLiveCandle(bar);
      },
      setWsStatus
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [upperSymbol, timeframe]);

  const currentPrice = liveCandle?.close ?? (candles.length ? candles[candles.length - 1].close : 0);
  const firstOpen = candles.length ? candles[0].open : currentPrice;
  const change = currentPrice - firstOpen;
  const changePct = firstOpen > 0 ? (change / firstOpen) * 100 : 0;
  const decimals = currentPrice >= 1 ? 2 : 4;

  const holding = portfolio.holdings[upperSymbol];
  const qty = Number(qtyText);
  const estTotal = Number.isFinite(qty) && qty > 0 ? qty * currentPrice : 0;
  const maxBuyQty = currentPrice > 0 ? Number((portfolio.cash / currentPrice).toFixed(4)) : 0;

  const handleSubmitOrder = () => {
    const res =
      side === "BUY"
        ? buyStock(upperSymbol, `${meta.name} (Crypto)`, qty, currentPrice)
        : sellStock(upperSymbol, qty, currentPrice);
    setFeedback({ severity: res.ok ? "success" : "error", text: res.message });
  };

  return (
    <Page>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/crypto")} sx={{ color: "text.secondary" }}>
            Back to Crypto
          </Button>
          <Chip
            size="small"
            icon={
              <FiberManualRecordIcon
                sx={{
                  fontSize: "10px !important",
                  color: wsStatus === "live" ? "#00c896 !important" : "#f5b041 !important",
                }}
              />
            }
            label={wsStatus === "live" ? "LIVE • BINANCE WS" : "CONNECTING..."}
            sx={{
              fontWeight: 700,
              fontSize: 11,
              backgroundColor: wsStatus === "live" ? "rgba(0,200,150,0.12)" : "rgba(245,176,65,0.12)",
              color: wsStatus === "live" ? "#00c896" : "#f5b041",
            }}
          />
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2.5, alignItems: "flex-start" }}>
          <Paper sx={{ flex: "1 1 600px", p: 2.5 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 2, mb: 2 }}>
              <Box>
                <Typography variant="h4">{meta.base}/USDT</Typography>
                <Typography variant="body2" color="text.secondary">
                  {meta.name} • Live Spot Candlesticks
                </Typography>
              </Box>
              <Box sx={{ textAlign: { xs: "left", sm: "right" } }}>
                <Typography variant="h4" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  ${currentPrice.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
                </Typography>
                <Typography
                  variant="body2"
                  fontWeight={600}
                  sx={{ color: change >= 0 ? "success.main" : "error.main" }}
                >
                  {change >= 0 ? "+" : ""}
                  {change.toFixed(decimals)} ({change >= 0 ? "+" : ""}
                  {changePct.toFixed(2)}%) over window
                </Typography>
              </Box>
            </Box>

            {loading ? (
              <Box sx={{ height: 420, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <CircularProgress />
              </Box>
            ) : (
              <CandlestickChart
                candles={candles}
                liveCandle={liveCandle}
                timeframe={timeframe}
                onTimeframeChange={setTimeframe}
                height={380}
                priceDecimals={decimals}
              />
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
              Quantity ({meta.base})
            </Typography>
            <TextField
              fullWidth
              type="number"
              size="small"
              value={qtyText}
              onChange={(e) => setQtyText(e.target.value)}
              inputProps={{ min: 0.0001, step: "any" }}
              sx={{ mt: 0.5, mb: 1.5 }}
            />

            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              {[0.05, 0.1, 0.5, 1].map((preset) => (
                <Button
                  key={preset}
                  size="small"
                  variant="outlined"
                  onClick={() => setQtyText(String(preset))}
                  sx={{ flex: 1, borderColor: "#253044", fontSize: 11, px: 0.5 }}
                >
                  {preset}
                </Button>
              ))}
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQtyText(String(side === "BUY" ? maxBuyQty : holding?.shares ?? 0))}
                sx={{ flex: 1, borderColor: "#253044", fontSize: 11, px: 0.5 }}
              >
                Max
              </Button>
            </Stack>

            <Divider sx={{ my: 1.5 }} />

            <Stack spacing={1} sx={{ mb: 2 }}>
              <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                <Typography variant="body2" color="text.secondary">Live Price</Typography>
                <Typography variant="body2" fontWeight={600}>
                  ${currentPrice.toFixed(decimals)}
                </Typography>
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                <Typography variant="body2" color="text.secondary">
                  Est. {side === "BUY" ? "Cost" : "Proceeds"}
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
                <Typography variant="body2" color="text.secondary">{meta.base} Owned</Typography>
                <Typography variant="body2" fontWeight={600}>
                  {holding?.shares ?? 0}
                </Typography>
              </Box>
            </Stack>

            <Button
              fullWidth
              variant="contained"
              disabled={currentPrice <= 0}
              onClick={handleSubmitOrder}
              sx={{
                py: 1.2,
                backgroundColor: side === "BUY" ? "#00c896" : "#ff5b6e",
                color: "#0b0e14",
                fontWeight: 700,
                "&:hover": { backgroundColor: side === "BUY" ? "#00b085" : "#e84a5d" },
              }}
            >
              {side} {meta.base}
            </Button>

            {feedback && (
              <Alert severity={feedback.severity} sx={{ mt: 1.8 }}>
                {feedback.text}
              </Alert>
            )}
          </Paper>
        </Box>
      </Box>
    </Page>
  );
};

export default CryptoDetailPage;
