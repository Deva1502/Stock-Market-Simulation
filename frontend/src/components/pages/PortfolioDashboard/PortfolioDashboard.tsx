import React, { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import CloseIcon from "@mui/icons-material/Close";
import UndoIcon from "@mui/icons-material/Undo";
import { useNavigate } from "react-router-dom";
import Page from "../../layout/Page";
import { useTrading } from "../../../context/TradingContext";
import { CRYPTO_PAIRS } from "../../../api/BinanceClient";

const cryptoSet = new Set(CRYPTO_PAIRS.map((p) => p.symbol));

const PortfolioDashboard: React.FC = () => {
  const {
    portfolio,
    stocksByTicker,
    cryptoPrices,
    holdingsValue,
    netWorth,
    totalPnL,
    totalPnLPct,
    sellStock,
    undoTrade,
    resetPortfolio,
  } = useTrading();
  const navigate = useNavigate();
  const [feedback, setFeedback] = useState<{ severity: "success" | "error"; text: string } | null>(null);

  const holdings = Object.values(portfolio.holdings);
  const pnlUp = totalPnL >= 0;

  const openAsset = (ticker: string) => {
    if (cryptoSet.has(ticker)) {
      navigate(`/crypto/${encodeURIComponent(ticker)}`);
    } else {
      navigate(`/stocks/${encodeURIComponent(ticker)}`);
    }
  };

  return (
    <Page>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1.5 }}>
          <Box>
            <Typography variant="h5">Paper Trading Portfolio</Typography>
            <Typography variant="body2" color="text.secondary">
              Saved locally in your browser • Starts with $100,000 virtual cash
            </Typography>
          </Box>
          <Button
            variant="outlined"
            color="warning"
            startIcon={<RestartAltIcon />}
            onClick={() => {
              resetPortfolio();
              setFeedback({ severity: "success", text: "Portfolio reset to $100,000 virtual cash." });
            }}
          >
            Reset Portfolio
          </Button>
        </Box>

        {feedback && (
          <Alert severity={feedback.severity} onClose={() => setFeedback(null)}>
            {feedback.text}
          </Alert>
        )}

        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
          <Paper sx={{ p: 2.2, flex: 1, minWidth: 190 }}>
            <Typography variant="caption" color="text.secondary">Net Worth</Typography>
            <Typography variant="h5" sx={{ mt: 0.5 }}>
              ${netWorth.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Typography>
          </Paper>
          <Paper sx={{ p: 2.2, flex: 1, minWidth: 190 }}>
            <Typography variant="caption" color="text.secondary">Available Cash</Typography>
            <Typography variant="h5" sx={{ mt: 0.5 }}>
              ${portfolio.cash.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Typography>
          </Paper>
          <Paper sx={{ p: 2.2, flex: 1, minWidth: 190 }}>
            <Typography variant="caption" color="text.secondary">Invested Value</Typography>
            <Typography variant="h5" sx={{ mt: 0.5 }}>
              ${holdingsValue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Typography>
          </Paper>
          <Paper sx={{ p: 2.2, flex: 1, minWidth: 190 }}>
            <Typography variant="caption" color="text.secondary">Total P&L</Typography>
            <Typography variant="h5" sx={{ mt: 0.5, color: pnlUp ? "success.main" : "error.main" }}>
              {pnlUp ? "+" : ""}${totalPnL.toFixed(2)} ({pnlUp ? "+" : ""}{totalPnLPct.toFixed(2)}%)
            </Typography>
          </Paper>
        </Box>

        <Paper sx={{ overflow: "hidden" }}>
          <Box sx={{ p: 2, borderBottom: "1px solid #1e2736" }}>
            <Typography variant="h6">Open Positions ({holdings.length})</Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ color: "text.secondary" }}>Symbol</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>Qty</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>Avg Cost</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>Live Price</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>Market Value</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>Unrealized P&L</TableCell>
                  <TableCell align="right" sx={{ color: "text.secondary" }}>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {holdings.map((h) => {
                  const live = cryptoPrices[h.ticker] ?? stocksByTicker[h.ticker]?.price ?? h.avgCost;
                  const value = live * h.shares;
                  const pnl = (live - h.avgCost) * h.shares;
                  const pct = h.avgCost > 0 ? ((live - h.avgCost) / h.avgCost) * 100 : 0;
                  const up = pnl >= 0;
                  return (
                    <TableRow
                      key={h.ticker}
                      hover
                      onClick={() => openAsset(h.ticker)}
                      sx={{ cursor: "pointer" }}
                    >
                      <TableCell>
                        <Typography variant="body2" fontWeight={700}>{h.ticker}</Typography>
                        <Typography variant="caption" color="text.secondary">{h.companyName}</Typography>
                      </TableCell>
                      <TableCell align="right">{h.shares}</TableCell>
                      <TableCell align="right">${h.avgCost.toFixed(2)}</TableCell>
                      <TableCell align="right">${live.toFixed(2)}</TableCell>
                      <TableCell align="right">${value.toFixed(2)}</TableCell>
                      <TableCell align="right" sx={{ color: up ? "success.main" : "error.main", fontWeight: 600 }}>
                        {up ? "+" : ""}${pnl.toFixed(2)} ({up ? "+" : ""}{pct.toFixed(2)}%)
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          startIcon={<CloseIcon sx={{ fontSize: 14 }} />}
                          onClick={(e) => {
                            e.stopPropagation();
                            const res = sellStock(h.ticker, h.shares, live);
                            setFeedback({ severity: res.ok ? "success" : "error", text: res.message });
                          }}
                          sx={{ py: 0.25, px: 1.2, fontSize: 11 }}
                        >
                          Close
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {holdings.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                      <Typography color="text.secondary" sx={{ mb: 1 }}>
                        No open positions yet.
                      </Typography>
                      <Button variant="contained" size="small" onClick={() => navigate("/")}>
                        Browse Stocks
                      </Button>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>

        <Paper sx={{ overflow: "hidden" }}>
          <Box sx={{ p: 2, borderBottom: "1px solid #1e2736" }}>
            <Typography variant="h6">Trade History ({portfolio.trades.length})</Typography>
          </Box>
          <TableContainer sx={{ maxHeight: 340 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ backgroundColor: "#141a26", color: "text.secondary" }}>Side</TableCell>
                  <TableCell sx={{ backgroundColor: "#141a26", color: "text.secondary" }}>Symbol</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: "#141a26", color: "text.secondary" }}>Qty</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: "#141a26", color: "text.secondary" }}>Price</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: "#141a26", color: "text.secondary" }}>Total</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: "#141a26", color: "text.secondary" }}>Cancel</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {portfolio.trades.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <Chip
                        size="small"
                        label={t.side}
                        sx={{
                          height: 20,
                          fontSize: 10,
                          fontWeight: 700,
                          backgroundColor: t.side === "BUY" ? "rgba(0,200,150,0.14)" : "rgba(255,91,110,0.14)",
                          color: t.side === "BUY" ? "success.main" : "error.main",
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{t.ticker}</TableCell>
                    <TableCell align="right">{t.shares}</TableCell>
                    <TableCell align="right">${t.price.toFixed(2)}</TableCell>
                    <TableCell align="right">${t.total.toFixed(2)}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="text"
                        color="warning"
                        startIcon={<UndoIcon sx={{ fontSize: 14 }} />}
                        onClick={() => {
                          const res = undoTrade(t.id);
                          setFeedback({ severity: res.ok ? "success" : "error", text: res.message });
                        }}
                        sx={{ py: 0.2, px: 1, fontSize: 11 }}
                      >
                        Undo
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {portfolio.trades.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                      <Typography color="text.secondary">No trades executed yet.</Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      </Box>
    </Page>
  );
};

export default PortfolioDashboard;
