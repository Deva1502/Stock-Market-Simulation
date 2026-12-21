import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  LineSeries,
  type UTCTimestamp,
} from "lightweight-charts";
import { Box, Button, ButtonGroup, Chip, Stack, Typography } from "@mui/material";
import {
  calculateEMA,
  calculateRSI,
  calculateSMA,
  type Candle,
  type Timeframe,
  TIMEFRAMES,
} from "../../utils/indicators";

interface CandlestickChartProps {
  candles: Candle[];
  liveCandle?: Candle | null;
  timeframe: Timeframe;
  onTimeframeChange?: (tf: Timeframe) => void;
  showTimeframes?: boolean;
  height?: number;
  priceDecimals?: number;
}

const CandlestickChart: React.FC<CandlestickChartProps> = ({
  candles,
  liveCandle,
  timeframe,
  onTimeframeChange,
  showTimeframes = true,
  height = 400,
  priceDecimals = 2,
}) => {
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const rsiContainerRef = useRef<HTMLDivElement | null>(null);

  const mainChartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);

  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const smaSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  const [showSMA, setShowSMA] = useState(true);
  const [showEMA20, setShowEMA20] = useState(true);
  const [showEMA50, setShowEMA50] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRSI, setShowRSI] = useState(true);

  const [hovered, setHovered] = useState<Candle | null>(null);

  const latestCandle = useMemo(
    () => hovered ?? liveCandle ?? (candles.length ? candles[candles.length - 1] : null),
    [hovered, liveCandle, candles]
  );

  // Create main chart once
  useEffect(() => {
    if (!mainContainerRef.current) return;
    const container = mainContainerRef.current;

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "#121721" },
        textColor: "#8b97a8",
        fontFamily: "'Inter', sans-serif",
      },
      grid: {
        vertLines: { color: "rgba(139, 151, 168, 0.07)" },
        horzLines: { color: "rgba(139, 151, 168, 0.07)" },
      },
      crosshair: {
        vertLine: { color: "rgba(79, 140, 255, 0.45)", labelBackgroundColor: "#253044" },
        horzLine: { color: "rgba(79, 140, 255, 0.45)", labelBackgroundColor: "#253044" },
      },
      rightPriceScale: {
        borderColor: "#1e2736",
      },
      timeScale: {
        borderColor: "#1e2736",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#00c896",
      downColor: "#ff5b6e",
      borderVisible: false,
      wickUpColor: "#00c896",
      wickDownColor: "#ff5b6e",
      priceFormat: {
        type: "price",
        precision: priceDecimals,
        minMove: Number((1 / Math.pow(10, priceDecimals)).toFixed(priceDecimals)),
      },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
      color: "rgba(0, 200, 150, 0.35)",
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
    });

    const smaSeries = chart.addSeries(LineSeries, {
      color: "#f5b041",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const ema20Series = chart.addSeries(LineSeries, {
      color: "#4f8cff",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const ema50Series = chart.addSeries(LineSeries, {
      color: "#c084fc",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHovered(null);
        return;
      }
      const data = param.seriesData.get(candleSeries) as
        | { time: number; open: number; high: number; low: number; close: number }
        | undefined;
      if (data) {
        setHovered({
          time: data.time,
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
        });
      }
    });

    mainChartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    smaSeriesRef.current = smaSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: entry.contentRect.width });
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
      mainChartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      smaSeriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
    };
  }, [height, priceDecimals]);

  // Create/destroy RSI sub-chart when toggled
  useEffect(() => {
    if (!showRSI || !rsiContainerRef.current) return;
    const container = rsiContainerRef.current;

    const rsiChart = createChart(container, {
      width: container.clientWidth,
      height: 120,
      layout: {
        background: { type: ColorType.Solid, color: "#121721" },
        textColor: "#8b97a8",
        fontFamily: "'Inter', sans-serif",
      },
      grid: {
        vertLines: { color: "rgba(139, 151, 168, 0.06)" },
        horzLines: { color: "rgba(139, 151, 168, 0.06)" },
      },
      rightPriceScale: { borderColor: "#1e2736" },
      timeScale: { borderColor: "#1e2736", timeVisible: true, secondsVisible: false },
    });

    const rsiSeries = rsiChart.addSeries(LineSeries, {
      color: "#a78bfa",
      lineWidth: 2,
      priceLineVisible: false,
    });
    rsiSeries.createPriceLine({ price: 70, color: "rgba(255,91,110,0.5)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "" });
    rsiSeries.createPriceLine({ price: 30, color: "rgba(0,200,150,0.5)", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "" });

    rsiChartRef.current = rsiChart;
    rsiSeriesRef.current = rsiSeries;

    const rsiPoints = calculateRSI(candles, 14);
    rsiSeries.setData(rsiPoints.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        rsiChart.applyOptions({ width: entry.contentRect.width });
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      rsiChart.remove();
      rsiChartRef.current = null;
      rsiSeriesRef.current = null;
    };
  }, [showRSI, candles]);

  // Populate historical candles & indicators
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;
    if (candles.length === 0) {
      candleSeriesRef.current.setData([]);
      volumeSeriesRef.current.setData([]);
      smaSeriesRef.current?.setData([]);
      ema20SeriesRef.current?.setData([]);
      ema50SeriesRef.current?.setData([]);
      return;
    }

    const dedupedMap = new Map<number, Candle>();
    for (const c of candles) dedupedMap.set(c.time, c);
    const sorted = Array.from(dedupedMap.values()).sort((a, b) => a.time - b.time);

    candleSeriesRef.current.setData(
      sorted.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    if (showVolume) {
      volumeSeriesRef.current.setData(
        sorted.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume ?? 0,
          color: c.close >= c.open ? "rgba(0, 200, 150, 0.35)" : "rgba(255, 91, 110, 0.35)",
        }))
      );
    } else {
      volumeSeriesRef.current.setData([]);
    }

    smaSeriesRef.current?.setData(
      showSMA
        ? calculateSMA(sorted, 20).map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        : []
    );
    ema20SeriesRef.current?.setData(
      showEMA20
        ? calculateEMA(sorted, 20).map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        : []
    );
    ema50SeriesRef.current?.setData(
      showEMA50
        ? calculateEMA(sorted, 50).map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
        : []
    );

    if (showRSI && rsiSeriesRef.current) {
      rsiSeriesRef.current.setData(
        calculateRSI(sorted, 14).map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
    }
  }, [candles, showSMA, showEMA20, showEMA50, showVolume, showRSI]);

  // Smooth live WebSocket candle update without resetting zoom
  useEffect(() => {
    if (!liveCandle || !candleSeriesRef.current || !volumeSeriesRef.current) return;
    try {
      candleSeriesRef.current.update({
        time: liveCandle.time as UTCTimestamp,
        open: liveCandle.open,
        high: liveCandle.high,
        low: liveCandle.low,
        close: liveCandle.close,
      });
      if (showVolume && liveCandle.volume != null) {
        volumeSeriesRef.current.update({
          time: liveCandle.time as UTCTimestamp,
          value: liveCandle.volume,
          color:
            liveCandle.close >= liveCandle.open
              ? "rgba(0, 200, 150, 0.35)"
              : "rgba(255, 91, 110, 0.35)",
        });
      }
    } catch {
      // ignore out-of-order candle during timeframe switch
    }
  }, [liveCandle, showVolume]);

  const formatP = (v: number) => v.toFixed(priceDecimals);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.2 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
        {showTimeframes && onTimeframeChange ? (
          <ButtonGroup size="small" variant="outlined">
            {TIMEFRAMES.map((tf) => (
              <Button
                key={tf}
                onClick={() => onTimeframeChange(tf)}
                variant={tf === timeframe ? "contained" : "outlined"}
                sx={{
                  px: 1.3,
                  py: 0.3,
                  fontSize: 12,
                  borderColor: "#253044",
                }}
              >
                {tf}
              </Button>
            ))}
          </ButtonGroup>
        ) : (
          <Box />
        )}

        <Stack direction="row" spacing={0.8} flexWrap="wrap" useFlexGap>
          <Chip
            size="small"
            label="SMA 20"
            onClick={() => setShowSMA((v) => !v)}
            sx={{
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              backgroundColor: showSMA ? "rgba(245,176,65,0.18)" : "transparent",
              color: showSMA ? "#f5b041" : "text.secondary",
              border: "1px solid #253044",
            }}
          />
          <Chip
            size="small"
            label="EMA 20"
            onClick={() => setShowEMA20((v) => !v)}
            sx={{
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              backgroundColor: showEMA20 ? "rgba(79,140,255,0.18)" : "transparent",
              color: showEMA20 ? "#4f8cff" : "text.secondary",
              border: "1px solid #253044",
            }}
          />
          <Chip
            size="small"
            label="EMA 50"
            onClick={() => setShowEMA50((v) => !v)}
            sx={{
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              backgroundColor: showEMA50 ? "rgba(192,132,252,0.18)" : "transparent",
              color: showEMA50 ? "#c084fc" : "text.secondary",
              border: "1px solid #253044",
            }}
          />
          <Chip
            size="small"
            label="VOL"
            onClick={() => setShowVolume((v) => !v)}
            sx={{
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              backgroundColor: showVolume ? "rgba(0,200,150,0.15)" : "transparent",
              color: showVolume ? "#00c896" : "text.secondary",
              border: "1px solid #253044",
            }}
          />
          <Chip
            size="small"
            label="RSI 14"
            onClick={() => setShowRSI((v) => !v)}
            sx={{
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              backgroundColor: showRSI ? "rgba(167,139,250,0.18)" : "transparent",
              color: showRSI ? "#a78bfa" : "text.secondary",
              border: "1px solid #253044",
            }}
          />
        </Stack>
      </Box>

      {latestCandle && (
        <Stack direction="row" spacing={2} flexWrap="wrap" sx={{ px: 0.5 }}>
          <Typography variant="caption" color="text.secondary">
            O: <b style={{ color: "#e6edf3" }}>{formatP(latestCandle.open)}</b>
          </Typography>
          <Typography variant="caption" color="text.secondary">
            H: <b style={{ color: "#00c896" }}>{formatP(latestCandle.high)}</b>
          </Typography>
          <Typography variant="caption" color="text.secondary">
            L: <b style={{ color: "#ff5b6e" }}>{formatP(latestCandle.low)}</b>
          </Typography>
          <Typography variant="caption" color="text.secondary">
            C:{" "}
            <b style={{ color: latestCandle.close >= latestCandle.open ? "#00c896" : "#ff5b6e" }}>
              {formatP(latestCandle.close)}
            </b>
          </Typography>
          {latestCandle.volume != null && (
            <Typography variant="caption" color="text.secondary">
              V: <b style={{ color: "#e6edf3" }}>{latestCandle.volume.toLocaleString("en-US", { maximumFractionDigits: 2 })}</b>
            </Typography>
          )}
        </Stack>
      )}

      <Box
        ref={mainContainerRef}
        sx={{ width: "100%", borderRadius: 2, overflow: "hidden", border: "1px solid #1e2736" }}
      />

      {showRSI && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ pl: 0.5 }}>
            RSI (14) — Overbought 70 / Oversold 30
          </Typography>
          <Box
            ref={rsiContainerRef}
            sx={{ width: "100%", borderRadius: 2, overflow: "hidden", border: "1px solid #1e2736", mt: 0.4 }}
          />
        </Box>
      )}
    </Box>
  );
};

export default CandlestickChart;
