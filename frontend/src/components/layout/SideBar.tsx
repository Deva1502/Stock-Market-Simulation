import React from "react";
import {
  Box,
  Chip,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import ShowChartIcon from "@mui/icons-material/ShowChart";
import CurrencyBitcoinIcon from "@mui/icons-material/CurrencyBitcoin";
import PieChartOutlineIcon from "@mui/icons-material/PieChartOutline";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import StarIcon from "@mui/icons-material/Star";
import { useLocation, useNavigate } from "react-router-dom";
import { useTrading } from "../../context/TradingContext";
import { isAlpacaConfigured } from "../../api/AlpacaClient";

const navItems = [
  {
    label: "US Stocks",
    path: "/",
    icon: <ShowChartIcon fontSize="small" />,
    badge: isAlpacaConfigured() ? "LIVE" : "SIM",
  },
  {
    label: "Crypto",
    path: "/crypto",
    icon: <CurrencyBitcoinIcon fontSize="small" />,
    badge: "24/7",
  },
  {
    label: "Index Funds",
    path: "/funds",
    icon: <PieChartOutlineIcon fontSize="small" />,
  },
  {
    label: "Portfolio",
    path: "/portfolio",
    icon: <AccountBalanceWalletOutlinedIcon fontSize="small" />,
  },
];

const SideBar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { netWorth, totalPnL, totalPnLPct, portfolio, stocksByTicker, cryptoPrices } = useTrading();
  const isUp = totalPnL >= 0;

  return (
    <Box
      sx={{
        width: { xs: 72, md: 235 },
        flexShrink: 0,
        height: "100%",
        backgroundColor: "#0e131c",
        borderRight: "1px solid #1e2736",
        display: "flex",
        flexDirection: "column",
        p: { xs: 1, md: 2 },
      }}
    >
      <Box
        onClick={() => navigate("/")}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.2,
          px: 1,
          py: 1,
          mb: 3,
          cursor: "pointer",
        }}
      >
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: "10px",
            background: "linear-gradient(135deg, #4f8cff 0%, #00c896 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <TrendingUpIcon sx={{ color: "#0b0e14", fontSize: 20 }} />
        </Box>
        <Box sx={{ display: { xs: "none", md: "block" } }}>
          <Typography
            variant="subtitle1"
            fontWeight={700}
            lineHeight={1.1}
          >
            PulseTrade
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Live Trading Terminal
          </Typography>
        </Box>
      </Box>

      <List
        sx={{
          p: 0,
          display: "flex",
          flexDirection: "column",
          gap: 0.7,
        }}
      >
        {navItems.map((item) => {
          const active =
            item.path === "/"
              ? location.pathname === "/" || location.pathname.startsWith("/stocks/")
              : item.path === "/crypto"
              ? location.pathname === "/crypto" || location.pathname.startsWith("/crypto/")
              : location.pathname === item.path;
          return (
            <ListItemButton
              key={item.path}
              onClick={() => navigate(item.path)}
              sx={{
                borderRadius: 2,
                px: { xs: 1.5, md: 1.6 },
                py: 1.1,
                justifyContent: { xs: "center", md: "flex-start" },
                backgroundColor: active
                  ? "rgba(79, 140, 255, 0.14)"
                  : "transparent",
                color: active ? "#4f8cff" : "text.secondary",
                "&:hover": {
                  backgroundColor: active
                    ? "rgba(79, 140, 255, 0.2)"
                    : "rgba(255,255,255,0.04)",
                  color: active ? "#4f8cff" : "text.primary",
                },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: { xs: 0, md: 32 },
                  color: "inherit",
                  justifyContent: "center",
                }}
              >
                {item.icon}
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{
                  fontSize: 14,
                  fontWeight: active ? 600 : 500,
                }}
                sx={{ display: { xs: "none", md: "block" } }}
              />
              {item.badge && (
                <Chip
                  size="small"
                  label={item.badge}
                  sx={{
                    display: { xs: "none", md: "inline-flex" },
                    height: 18,
                    fontSize: 9,
                    fontWeight: 700,
                    backgroundColor:
                      item.badge === "24/7" || item.badge === "LIVE"
                        ? "rgba(0,200,150,0.16)"
                        : "rgba(245,176,65,0.14)",
                    color:
                      item.badge === "24/7" || item.badge === "LIVE"
                        ? "#00c896"
                        : "#f5b041",
                  }}
                />
              )}
            </ListItemButton>
          );
        })}
      </List>

      {portfolio.watchlist.length > 0 && (
        <Box sx={{ display: { xs: "none", md: "block" }, mb: 1.5 }}>
          <Typography variant="caption" color="text.secondary" sx={{ px: 1, mb: 0.6, display: "block", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Watchlist
          </Typography>
          <List sx={{ p: 0 }}>
            {portfolio.watchlist.slice(0, 8).map((ticker) => {
              const price = cryptoPrices[ticker] ?? stocksByTicker[ticker]?.price;
              const changePct = stocksByTicker[ticker]?.changePct;
              return (
                <ListItemButton
                  key={ticker}
                  onClick={() => navigate(ticker.includes("-") ? `/crypto/${ticker.toLowerCase()}` : `/stocks/${ticker}`)}
                  sx={{ borderRadius: 1.5, px: 1, py: 0.65 }}
                >
                  <ListItemIcon sx={{ minWidth: 28, color: "#f5b041" }}><StarIcon fontSize="small" /></ListItemIcon>
                  <ListItemText
                    primary={ticker}
                    secondary={price != null ? `$${price.toFixed(2)}${changePct != null ? ` • ${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%` : ""}` : "Loading"}
                    primaryTypographyProps={{ fontSize: 12, fontWeight: 700 }}
                    secondaryTypographyProps={{ fontSize: 10, color: changePct != null && changePct < 0 ? "error.main" : "text.secondary" }}
                  />
                </ListItemButton>
              );
            })}
          </List>
        </Box>
      )}

      <Box
        onClick={() => navigate("/portfolio")}
        sx={{
          mt: "auto",
          p: 1.8,
          borderRadius: 2.5,
          backgroundColor: "#121721",
          border: "1px solid #1e2736",
          cursor: "pointer",
          display: { xs: "none", md: "block" },
          "&:hover": { borderColor: "#2d3b52" },
        }}
      >
        <Typography variant="caption" color="text.secondary">
          Virtual Net Worth
        </Typography>
        <Typography
          variant="h6"
          fontWeight={700}
          sx={{ mt: 0.3 }}
        >
          ${netWorth.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </Typography>
        <Typography
          variant="caption"
          fontWeight={600}
          sx={{ color: isUp ? "success.main" : "error.main" }}
        >
          {isUp ? "+" : ""}
          ${totalPnL.toFixed(2)} ({isUp ? "+" : ""}
          {totalPnLPct.toFixed(2)}%)
        </Typography>
      </Box>
    </Box>
  );
};

export default SideBar;
