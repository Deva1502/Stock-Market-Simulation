import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import { useNavigate } from "react-router-dom";
import Page from "../../layout/Page";
import {
  CRYPTO_PAIRS,
  type CryptoTicker,
  fetchBinanceTickers,
  subscribeBinanceMiniTickers,
} from "../../../api/BinanceClient";
import { useTrading } from "../../../context/TradingContext";

function formatCryptoPrice(price: number): string {
  if (price >= 1000) return `$${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  return `$${price.toFixed(4)}`;
}

const CryptoDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { portfolio } = useTrading();
  const [tickers, setTickers] = useState<Record<string, CryptoTicker>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<"connecting" | "live" | "closed">("connecting");

  useEffect(() => {
    const symbols = CRYPTO_PAIRS.map((p) => p.symbol);
    let active = true;

    fetchBinanceTickers(symbols)
      .then((list) => {
        if (!active) return;
        const map: Record<string, CryptoTicker> = {};
        for (const item of list) map[item.symbol] = item;
        setTickers(map);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Binance tickers");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubscribe = subscribeBinanceMiniTickers(
      symbols,
      (u) => {
        setTickers((prev) => {
          const change = u.lastPrice - u.openPrice;
          const pct = u.openPrice > 0 ? (change / u.openPrice) * 100 : 0;
          return {
            ...prev,
            [u.symbol]: {
              symbol: u.symbol,
              lastPrice: u.lastPrice,
              priceChange: change,
              priceChangePercent: pct,
              highPrice: u.highPrice,
              lowPrice: u.lowPrice,
              quoteVolume: u.quoteVolume,
            },
          };
        });
      },
      setWsStatus
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return (
    <Page>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1.5 }}>
          <Box>
            <Typography variant="h5">Crypto Live Market (24/7)</Typography>
            <Typography variant="body2" color="text.secondary">
              Real-time Binance public WebSocket feed • Zero API key required
            </Typography>
          </Box>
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
            label={wsStatus === "live" ? "BINANCE WS LIVE" : wsStatus === "connecting" ? "CONNECTING..." : "RECONNECTING"}
            sx={{
              fontWeight: 700,
              fontSize: 11,
              backgroundColor: wsStatus === "live" ? "rgba(0,200,150,0.12)" : "rgba(245,176,65,0.12)",
              color: wsStatus === "live" ? "#00c896" : "#f5b041",
            }}
          />
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        {loading ? (
          <Box sx={{ py: 8, display: "flex", justifyContent: "center" }}>
            <CircularProgress />
          </Box>
        ) : (
          <Paper sx={{ overflow: "hidden" }}>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary" }}>Pair</TableCell>
                    <TableCell sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary" }}>Asset</TableCell>
                    <TableCell align="right" sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary" }}>Last Price</TableCell>
                    <TableCell align="right" sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary" }}>24h Δ</TableCell>
                    <TableCell align="right" sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary", display: { xs: "none", md: "table-cell" } }}>24h High / Low</TableCell>
                    <TableCell align="right" sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary", display: { xs: "none", sm: "table-cell" } }}>24h Vol (USDT)</TableCell>
                    <TableCell align="right" sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary" }}>Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {CRYPTO_PAIRS.map((meta) => {
                    const t = tickers[meta.symbol];
                    const positive = (t?.priceChangePercent ?? 0) >= 0;
                    const owned = portfolio.holdings[meta.symbol]?.shares ?? 0;
                    return (
                      <TableRow
                        key={meta.symbol}
                        hover
                        onClick={() => navigate(`/crypto/${meta.symbol}`)}
                        sx={{ cursor: "pointer", "&:hover": { backgroundColor: "rgba(79,140,255,0.06)" } }}
                      >
                        <TableCell>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            <Typography variant="body2" fontWeight={700}>
                              {meta.base}/USDT
                            </Typography>
                            {owned > 0 && (
                              <Chip
                                size="small"
                                label={`${owned}`}
                                sx={{ height: 18, fontSize: 10, backgroundColor: "rgba(79,140,255,0.16)", color: "#4f8cff" }}
                              />
                            )}
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary">
                            {meta.name}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight={700} sx={{ fontVariantNumeric: "tabular-nums" }}>
                            {t ? formatCryptoPrice(t.lastPrice) : "—"}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          {t ? (
                            <Chip
                              size="small"
                              label={`${positive ? "+" : ""}${t.priceChangePercent.toFixed(2)}%`}
                              sx={{
                                height: 22,
                                fontSize: 12,
                                fontWeight: 600,
                                fontVariantNumeric: "tabular-nums",
                                backgroundColor: positive ? "rgba(0,200,150,0.12)" : "rgba(255,91,110,0.12)",
                                color: positive ? "success.main" : "error.main",
                              }}
                            />
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ display: { xs: "none", md: "table-cell" } }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                            {t ? `${formatCryptoPrice(t.highPrice)} / ${formatCryptoPrice(t.lowPrice)}` : "—"}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                            {t ? `$${(t.quoteVolume / 1_000_000).toFixed(1)}M` : "—"}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/crypto/${meta.symbol}`);
                            }}
                            sx={{ py: 0.3, px: 1.4, fontSize: 12, borderColor: "#253044" }}
                          >
                            Chart
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}
      </Box>
    </Page>
  );
};

export default CryptoDashboard;
