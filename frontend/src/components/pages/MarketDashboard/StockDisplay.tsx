import React, { useMemo, useState } from "react";
import {
  Box,
  Button,
  Chip,
  InputAdornment,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { useNavigate } from "react-router-dom";
import { useTrading } from "../../../context/TradingContext";
import Sparkline from "../../shared/Sparkline";

type FilterTab = "all" | "gainers" | "losers" | "owned";
type SortKey = "ticker" | "price" | "changePct";

const StockDisplay: React.FC = () => {
  const { stocks, portfolio } = useTrading();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<FilterTab>("all");
  const [sortBy, setSortBy] = useState<SortKey>("ticker");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const handleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "ticker" ? "asc" : "desc");
    }
  };

  const filteredStocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = stocks.filter((s) => {
      if (tab === "gainers" && s.change < 0) return false;
      if (tab === "losers" && s.change >= 0) return false;
      if (tab === "owned" && !portfolio.holdings[s.ticker]) return false;
      if (q && !s.ticker.toLowerCase().includes(q) && !s.companyName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      const mul = sortDir === "asc" ? 1 : -1;
      if (sortBy === "ticker") return a.ticker.localeCompare(b.ticker) * mul;
      return (a[sortBy] - b[sortBy]) * mul;
    });

    return list;
  }, [stocks, search, tab, sortBy, sortDir, portfolio.holdings]);

  return (
    <Paper sx={{ overflow: "hidden" }}>
      <Box
        sx={{
          p: 2,
          borderBottom: "1px solid #1e2736",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.5,
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v as FilterTab)}
          sx={{
            minHeight: 36,
            "& .MuiTab-root": { minHeight: 36, py: 0.5, px: 2, fontSize: 13, fontWeight: 600 },
          }}
        >
          <Tab value="all" label={`All (${stocks.length})`} />
          <Tab value="gainers" label="Gainers" />
          <Tab value="losers" label="Losers" />
          <Tab value="owned" label={`Owned (${Object.keys(portfolio.holdings).length})`} />
        </Tabs>

        <TextField
          size="small"
          placeholder="Search ticker or company..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: { xs: "100%", sm: 260 } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" sx={{ color: "text.secondary" }} />
              </InputAdornment>
            ),
          }}
        />
      </Box>

      <TableContainer sx={{ maxHeight: 540 }}>
        <Table stickyHeader size="small">
          <TableHead>
            <TableRow>
              <TableCell
                onClick={() => handleSort("ticker")}
                sx={{ backgroundColor: "#141a26", cursor: "pointer", fontWeight: 600, color: "text.secondary" }}
              >
                Symbol {sortBy === "ticker" ? (sortDir === "asc" ? "↑" : "↓") : ""}
              </TableCell>
              <TableCell sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary" }}>
                Company
              </TableCell>
              <TableCell
                align="right"
                onClick={() => handleSort("price")}
                sx={{ backgroundColor: "#141a26", cursor: "pointer", fontWeight: 600, color: "text.secondary" }}
              >
                Price {sortBy === "price" ? (sortDir === "asc" ? "↑" : "↓") : ""}
              </TableCell>
              <TableCell
                align="right"
                onClick={() => handleSort("changePct")}
                sx={{ backgroundColor: "#141a26", cursor: "pointer", fontWeight: 600, color: "text.secondary" }}
              >
                Session Δ {sortBy === "changePct" ? (sortDir === "asc" ? "↑" : "↓") : ""}
              </TableCell>
              <TableCell
                align="center"
                sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary", display: { xs: "none", md: "table-cell" } }}
              >
                Trend
              </TableCell>
              <TableCell align="right" sx={{ backgroundColor: "#141a26", fontWeight: 600, color: "text.secondary" }}>
                Action
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredStocks.map((stock) => {
              const positive = stock.change >= 0;
              const ownedQty = portfolio.holdings[stock.ticker]?.shares ?? 0;
              return (
                <TableRow
                  key={stock.ticker}
                  hover
                  onClick={() => navigate(`/stocks/${encodeURIComponent(stock.ticker)}`)}
                  sx={{ cursor: "pointer", "&:hover": { backgroundColor: "rgba(79,140,255,0.06)" } }}
                >
                  <TableCell>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography variant="body2" fontWeight={700}>
                        {stock.ticker}
                      </Typography>
                      {ownedQty > 0 && (
                        <Chip
                          size="small"
                          label={`${ownedQty} sh`}
                          sx={{ height: 18, fontSize: 10, backgroundColor: "rgba(79,140,255,0.16)", color: "#4f8cff" }}
                        />
                      )}
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 240 }}>
                      {stock.companyName}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" fontWeight={600} sx={{ fontVariantNumeric: "tabular-nums" }}>
                      ${stock.price.toFixed(2)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Chip
                      size="small"
                      label={`${positive ? "+" : ""}${stock.changePct.toFixed(2)}%`}
                      sx={{
                        height: 22,
                        fontSize: 12,
                        fontWeight: 600,
                        fontVariantNumeric: "tabular-nums",
                        backgroundColor: positive ? "rgba(0,200,150,0.12)" : "rgba(255,91,110,0.12)",
                        color: positive ? "success.main" : "error.main",
                      }}
                    />
                  </TableCell>
                  <TableCell align="center" sx={{ display: { xs: "none", md: "table-cell" } }}>
                    <Box sx={{ display: "flex", justifyContent: "center" }}>
                      <Sparkline values={stock.history} positive={positive} />
                    </Box>
                  </TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/stocks/${encodeURIComponent(stock.ticker)}`);
                      }}
                      sx={{ py: 0.3, px: 1.4, fontSize: 12, borderColor: "#253044" }}
                    >
                      Trade
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {filteredStocks.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">
                    {tab === "owned"
                      ? "You don't own any stocks yet. Click Trade on any stock to buy!"
                      : "No matching stocks found."}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
};

export default StockDisplay;
