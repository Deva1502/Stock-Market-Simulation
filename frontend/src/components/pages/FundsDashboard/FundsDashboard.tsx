import React from "react";
import { Box, Chip, CircularProgress, Paper, Typography } from "@mui/material";
import Page from "../../layout/Page";
import { useTrading } from "../../../context/TradingContext";

const FundsDashboard: React.FC = () => {
  const { funds, loading } = useTrading();

  const totalMarket = funds.filter((f) => !f.marketCap && !f.sector);
  const capFunds = funds.filter((f) => Boolean(f.marketCap));
  const sectorFunds = funds.filter((f) => Boolean(f.sector));

  return (
    <Page>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <Box>
          <Typography variant="h5">Index Funds & ETFs</Typography>
          <Typography variant="body2" color="text.secondary">
            Live averaged indices calculated from the simulated market
          </Typography>
        </Box>

        {loading && funds.length === 0 ? (
          <Box sx={{ py: 8, display: "flex", justifyContent: "center" }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {totalMarket.map((fund) => (
              <Paper
                key={fund.name}
                sx={{
                  p: 3,
                  background: "linear-gradient(135deg, rgba(79,140,255,0.14) 0%, rgba(0,200,150,0.08) 100%)",
                }}
              >
                <Chip label="MARKET BENCHMARK" size="small" sx={{ mb: 1, fontSize: 10, fontWeight: 700 }} />
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap" }}>
                  <Typography variant="h5">{fund.name}</Typography>
                  <Typography variant="h4" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    ${fund.price.toFixed(2)}
                  </Typography>
                </Box>
              </Paper>
            ))}

            {capFunds.length > 0 && (
              <Box>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  By Market Cap
                </Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 2 }}>
                  {capFunds.map((fund) => (
                    <Paper key={fund.name} sx={{ p: 2.2 }}>
                      <Chip size="small" label={fund.marketCap} sx={{ mb: 1, fontSize: 10 }} />
                      <Typography variant="subtitle1" fontWeight={600}>
                        {fund.name}
                      </Typography>
                      <Typography variant="h5" sx={{ mt: 1, fontVariantNumeric: "tabular-nums" }}>
                        ${fund.price.toFixed(2)}
                      </Typography>
                    </Paper>
                  ))}
                </Box>
              </Box>
            )}

            {sectorFunds.length > 0 && (
              <Box>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  By Sector
                </Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 2 }}>
                  {sectorFunds.map((fund) => (
                    <Paper key={fund.name} sx={{ p: 2.2 }}>
                      <Chip size="small" label={fund.sector} variant="outlined" sx={{ mb: 1, fontSize: 10 }} />
                      <Typography variant="subtitle1" fontWeight={600}>
                        {fund.name}
                      </Typography>
                      <Typography variant="h5" sx={{ mt: 1, fontVariantNumeric: "tabular-nums" }}>
                        ${fund.price.toFixed(2)}
                      </Typography>
                    </Paper>
                  ))}
                </Box>
              </Box>
            )}
          </>
        )}
      </Box>
    </Page>
  );
};

export default FundsDashboard;
