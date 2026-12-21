import React from "react";
import { Box, Chip, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import FastRewindIcon from "@mui/icons-material/FastRewind";
import FastForwardIcon from "@mui/icons-material/FastForward";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import { useTrading } from "../../../context/TradingContext";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const MarketUtilities: React.FC = () => {
  const { marketState, toggleMarket, changeInterval } = useTrading();

  const isValidDate = marketState && !Number.isNaN(marketState.date.getTime());
  const running = marketState?.running ?? false;
  const intervalSec = marketState ? (marketState.currentIntervalMs / 1000).toFixed(1) : "—";
  const trajectory = marketState?.trajectory ?? "NORMAL";

  return (
    <Box
      sx={{
        px: { xs: 2, md: 3 },
        py: 1.4,
        borderBottom: "1px solid #1e2736",
        backgroundColor: "#0e131c",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 1.5,
      }}
    >
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Chip
          size="small"
          icon={
            <FiberManualRecordIcon
              sx={{
                fontSize: "10px !important",
                color: running ? "#00c896 !important" : "#f5b041 !important",
              }}
            />
          }
          label={running ? "LIVE SIM" : "PAUSED"}
          sx={{
            fontWeight: 700,
            fontSize: 11,
            letterSpacing: "0.04em",
            backgroundColor: running ? "rgba(0,200,150,0.12)" : "rgba(245,176,65,0.12)",
            color: running ? "#00c896" : "#f5b041",
          }}
        />
        <Box>
          <Typography variant="body2" fontWeight={600} lineHeight={1.2}>
            {isValidDate ? `${dateFormatter.format(marketState.date)} • ${timeFormatter.format(marketState.date)}` : "Connecting to market..."}
          </Typography>
        </Box>
        <Chip
          size="small"
          label={`Trend: ${trajectory}`}
          variant="outlined"
          sx={{
            fontSize: 11,
            borderColor: "#253044",
            color: trajectory === "BULL" ? "#00c896" : trajectory === "BEAR" ? "#ff5b6e" : "text.secondary",
          }}
        />
      </Stack>

      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
          Tick: <b>{intervalSec}s</b>
        </Typography>
        <Tooltip title="Faster ticks (-0.5s)">
          <span>
            <IconButton
              size="small"
              disabled={!marketState || marketState.currentIntervalMs <= 500}
              onClick={() => marketState && changeInterval(marketState.currentIntervalMs - 500)}
              sx={{ border: "1px solid #1e2736", borderRadius: 1.5 }}
            >
              <FastForwardIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={running ? "Pause Market" : "Resume Market"}>
          <span>
            <IconButton
              size="small"
              disabled={!marketState}
              onClick={toggleMarket}
              sx={{
                backgroundColor: running ? "rgba(245,176,65,0.14)" : "rgba(0,200,150,0.14)",
                color: running ? "#f5b041" : "#00c896",
                border: "1px solid transparent",
                borderRadius: 1.5,
                "&:hover": {
                  backgroundColor: running ? "rgba(245,176,65,0.22)" : "rgba(0,200,150,0.22)",
                },
              }}
            >
              {running ? <PauseIcon fontSize="small" /> : <PlayArrowIcon fontSize="small" />}
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Slower ticks (+0.5s)">
          <span>
            <IconButton
              size="small"
              disabled={!marketState}
              onClick={() => marketState && changeInterval(marketState.currentIntervalMs + 500)}
              sx={{ border: "1px solid #1e2736", borderRadius: 1.5 }}
            >
              <FastRewindIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
    </Box>
  );
};

export default MarketUtilities;
