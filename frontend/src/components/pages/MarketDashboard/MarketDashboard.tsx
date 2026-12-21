import React, { useMemo } from "react";
import { Alert, Box, Button, Chip, CircularProgress, Paper, Typography } from "@mui/material";
import CurrencyBitcoinIcon from "@mui/icons-material/CurrencyBitcoin";
import { useNavigate } from "react-router-dom";
import Page from "../../layout/Page";
import StockDisplay from "./StockDisplay";
import { useTrading } from "../../../context/TradingContext";
import { isAlpacaConfigured } from "../../../api/AlpacaClient";

const StatCard: React.FC<{ label: string; value: string; sub?: string; color?: string }> = ({
  label,
  value,
  sub,
  color,
}) => (
  <Paper sx={{ p: 2.2, flex: 1, minWidth: 190 }}>
    <Typography variant="caption" color="text.secondary" fontWeight={500}>
      {label}
    </Typography>
    <Typography variant="h5" sx={{ mt: 0.6, color: color ?? "text.primary", fontVariantNumeric: "tabular-nums" }}>
      {value}
    </Typography>
    {sub && (
      <Typography variant="caption" sx={{ color: color ?? "text.secondary", fontWeight: 600 }}>
        {sub}
      </Typography>
    )}
  </Paper>
);

const MarketDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { stocks, funds, dataMode, alpacaError, loading, error, portfolio, netWorth, totalPnL, totalPnLPct } =
    useTrading();

  const totalMarketFund = useMemo(
    () => funds.find((f) => f.name.toLowerCase().includes("total market")),
    [funds]
  );
  const gainersCount = useMemo(() => stocks.filter((s) => s.change >= 0).length, [stocks]);
  const topGainer = useMemo(
    () => (stocks.length ? [...stocks].sort((a, b) => b.changePct - a.changePct)[0] : null),
    [stocks]
  );
  const pnlUp = totalPnL >= 0;
  const alpacaReady = isAlpacaConfigured();

  return (
    <Page>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1.5 }}>
          <Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.2 }}>
              <Typography variant="h5">US Stocks</Typography>
              <Chip
                size="small"
                label={dataMode === "alpaca" ? "LIVE • ALPACA IEX" : "LOCAL SIMULATOR"}
                sx={{
                  fontSize: 10,
                  fontWeight: 700,
                  backgroundColor: dataMode === "alpaca" ? "rgba(0,200,150,0.14)" : "rgba(245,176,65,0.14)",
                  color: dataMode === "alpaca" ? "#00c896" : "#f5b041",
                }}
              />
            </Box>
            <Typography variant="body2" color="text.secondary">
              {dataMode === "alpaca"
                ? "Real-time US stock prices powered by Alpaca IEX feed"
                : "Simulated prices from local backend — add free Alpaca keys in frontend/.env.local for real prices"}
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<CurrencyBitcoinIcon />}
            onClick={() => navigate("/crypto")}
            sx={{ borderColor: "#253044", color: "#00c896" }}
          >
            Open Live 24/7 Crypto Candles
          </Button>
        </Box>

        {!alpacaReady && (
          <Alert severity="info" sx={{ backgroundColor: "rgba(79,140,255,0.1)", border: "1px solid rgba(79,140,255,0.3)" }}>
            <b>Live US Stock Prices enable karne ke liye:</b> Free Paper account banao at{" "}
            <b>alpaca.markets</b> → copy <code>frontend/.env.example</code> to <code>frontend/.env.local</code> → add
            your <code>VITE_ALPACA_API_KEY</code> &amp; <code>VITE_ALPACA_SECRET_KEY</code> → restart Vite. Tab tak{" "}
            <b>Crypto</b> tab pe 24/7 real-time Binance candles bina key ke live chal rahe hain!
          </Alert>
        )}

        {alpacaError && <Alert severity="warning">Alpaca fallback to simulator: {alpacaError}</Alert>}
        {error && <Alert severity="error">Backend connection issue: {error}</Alert>}

        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
          <StatCard
            label="Total Market ETF"
            value={totalMarketFund ? `$${totalMarketFund.price.toFixed(2)}` : "—"}
            sub={`${gainersCount}/${stocks.length} stocks positive`}
          />
          <StatCard
            label="Virtual Cash"
            value={`$${portfolio.cash.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            sub="Available to trade"
          />
          <StatCard
            label="Portfolio Net Worth"
            value={`$${netWorth.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            sub={`${pnlUp ? "+" : ""}$${totalPnL.toFixed(2)} (${pnlUp ? "+" : ""}${totalPnLPct.toFixed(2)}%)`}
            color={pnlUp ? "#00c896" : "#ff5b6e"}
          />
          <StatCard
            label="Top Mover"
            value={topGainer ? topGainer.ticker : "—"}
            sub={
              topGainer
                ? `${topGainer.changePct >= 0 ? "+" : ""}${topGainer.changePct.toFixed(2)}% ($${topGainer.price.toFixed(2)})`
                : undefined
            }
            color={topGainer && topGainer.changePct >= 0 ? "#00c896" : "#ff5b6e"}
          />
        </Box>

        {loading && stocks.length === 0 ? (
          <Box sx={{ py: 8, display: "flex", justifyContent: "center" }}>
            <CircularProgress />
          </Box>
        ) : (
          <StockDisplay />
        )}
      </Box>
    </Page>
  );
};

export default MarketDashboard;
