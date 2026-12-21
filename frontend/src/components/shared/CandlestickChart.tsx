import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  LineSeries,
  type UTCTimestamp,
} from "lightweight-charts";
import { Box, Button, ButtonGroup, Chip, Stack, TextField, Typography } from "@mui/material";
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  calculateSuperTrend,
  calculateVWAP,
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
  comparisonCandles?: Candle[];
  comparisonLabel?: string;
  stopLossPrice?: number;
  takeProfitPrice?: number;
  onStopLossChange?: (price: number) => void;
  onTakeProfitChange?: (price: number) => void;
  tradeMarkers?: Array<{ time: number; side: "BUY" | "SELL"; price: number; label?: string }>;
}

const CandlestickChart: React.FC<CandlestickChartProps> = ({
  candles,
  liveCandle,
  timeframe,
  onTimeframeChange,
  showTimeframes = true,
  height = 400,
  priceDecimals = 2,
  comparisonCandles = [],
  comparisonLabel,
  stopLossPrice,
  takeProfitPrice,
  onStopLossChange,
  onTakeProfitChange,
  tradeMarkers = [],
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
  const lineSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const areaSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const bollingerUpperRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bollingerMiddleRef = useRef<ISeriesApi<"Line"> | null>(null);
  const bollingerLowerRef = useRef<ISeriesApi<"Line"> | null>(null);
  const vwapRef = useRef<ISeriesApi<"Line"> | null>(null);
  const superTrendRef = useRef<ISeriesApi<"Line"> | null>(null);
  const comparisonRef = useRef<ISeriesApi<"Line"> | null>(null);

  type ChartType = "Candles" | "Hollow" | "Line" | "Area" | "Heikin-Ashi";
  const [chartType, setChartType] = useState<ChartType>("Candles");
  const [showBollinger, setShowBollinger] = useState(false);
  const [showVWAP, setShowVWAP] = useState(false);
  const [showSuperTrend, setShowSuperTrend] = useState(false);
  const [showMACD, setShowMACD] = useState(false);
  const [drawingPrice, setDrawingPrice] = useState("");

  const [showSMA, setShowSMA] = useState(true);
  const [showEMA20, setShowEMA20] = useState(true);
  const [showEMA50, setShowEMA50] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [showRSI, setShowRSI] = useState(true);

  const [hovered, setHovered] = useState<Candle | null>(null);
  const [trendStartText, setTrendStartText] = useState("");
  const [trendEndText, setTrendEndText] = useState("");
  const [draggingHandle, setDraggingHandle] = useState<"SL" | "TP" | null>(null);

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

    const lineSeries = chart.addSeries(LineSeries, { color: "#4f8cff", lineWidth: 2, visible: false, priceLineVisible: false });
    const areaSeries = chart.addSeries(AreaSeries, { lineColor: "#4f8cff", topColor: "rgba(79,140,255,0.35)", bottomColor: "rgba(79,140,255,0.02)", visible: false, priceLineVisible: false });
    const bollingerUpper = chart.addSeries(LineSeries, { color: "rgba(192,132,252,0.9)", lineWidth: 1, visible: false, priceLineVisible: false });
    const bollingerMiddle = chart.addSeries(LineSeries, { color: "rgba(245,176,65,0.7)", lineWidth: 1, visible: false, priceLineVisible: false });
    const bollingerLower = chart.addSeries(LineSeries, { color: "rgba(192,132,252,0.9)", lineWidth: 1, visible: false, priceLineVisible: false });
    const vwap = chart.addSeries(LineSeries, { color: "#ffb86b", lineWidth: 2, visible: false, priceLineVisible: false });
    const superTrend = chart.addSeries(LineSeries, { color: "#00c896", lineWidth: 2, visible: false, priceLineVisible: false });
    const comparison = chart.addSeries(LineSeries, { color: "#c084fc", lineWidth: 2, visible: false, priceLineVisible: false });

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
    lineSeriesRef.current = lineSeries;
    areaSeriesRef.current = areaSeries;
    bollingerUpperRef.current = bollingerUpper;
    bollingerMiddleRef.current = bollingerMiddle;
    bollingerLowerRef.current = bollingerLower;
    vwapRef.current = vwap;
    superTrendRef.current = superTrend;
    comparisonRef.current = comparison;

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
      lineSeriesRef.current = null;
      areaSeriesRef.current = null;
      bollingerUpperRef.current = null;
      bollingerMiddleRef.current = null;
      bollingerLowerRef.current = null;
      vwapRef.current = null;
      superTrendRef.current = null;
      comparisonRef.current = null;
    };
  }, [height, priceDecimals]);

  // Create/destroy RSI sub-chart when toggled
  useEffect(() => {
    if ((!showRSI && !showMACD) || !rsiContainerRef.current) return;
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
  }, [showRSI, candles, showMACD]);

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

    const chartCandles =
      chartType === "Heikin-Ashi"
        ? sorted.map((c, i) => {
            const previous = i > 0 ? sorted[i - 1] : c;
            const haClose = (c.open + c.high + c.low + c.close) / 4;
            const haOpen = i === 0 ? (c.open + c.close) / 2 : (previous.open + previous.close) / 2;
            return { ...c, open: haOpen, close: haClose, high: Math.max(c.high, haOpen, haClose), low: Math.min(c.low, haOpen, haClose) };
          })
        : sorted;

    candleSeriesRef.current.applyOptions({ visible: chartType !== "Line" && chartType !== "Area" });
    lineSeriesRef.current?.applyOptions({ visible: chartType === "Line" });
    areaSeriesRef.current?.applyOptions({ visible: chartType === "Area" });

    if (chartType === "Hollow") {
      candleSeriesRef.current.applyOptions({ borderVisible: true, borderUpColor: "#00c896", borderDownColor: "#ff5b6e", upColor: "rgba(0,200,150,0.05)", downColor: "rgba(255,91,110,0.35)" });
    } else {
      candleSeriesRef.current.applyOptions({ borderVisible: false, upColor: "#00c896", downColor: "#ff5b6e" });
    }

    candleSeriesRef.current.setData(chartCandles.map((c) => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));

    const closeLine = sorted.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }));
    lineSeriesRef.current?.setData(chartType === "Line" ? closeLine : []);
    areaSeriesRef.current?.setData(chartType === "Area" ? closeLine : []);

    const bollinger = calculateBollingerBands(sorted, 20, 2);
    bollingerUpperRef.current?.applyOptions({ visible: showBollinger });
    bollingerMiddleRef.current?.applyOptions({ visible: showBollinger });
    bollingerLowerRef.current?.applyOptions({ visible: showBollinger });
    bollingerUpperRef.current?.setData(showBollinger ? bollinger.map((p) => ({ time: p.time as UTCTimestamp, value: p.upper })) : []);
    bollingerMiddleRef.current?.setData(showBollinger ? bollinger.map((p) => ({ time: p.time as UTCTimestamp, value: p.middle })) : []);
    bollingerLowerRef.current?.setData(showBollinger ? bollinger.map((p) => ({ time: p.time as UTCTimestamp, value: p.lower })) : []);

    vwapRef.current?.applyOptions({ visible: showVWAP });
    vwapRef.current?.setData(showVWAP ? calculateVWAP(sorted).map((p) => ({ time: p.time as UTCTimestamp, value: p.value })) : []);

    superTrendRef.current?.applyOptions({ visible: showSuperTrend });
    superTrendRef.current?.setData(showSuperTrend ? calculateSuperTrend(sorted).map((p) => ({ time: p.time as UTCTimestamp, value: p.value })) : []);

    if (comparisonCandles.length > 0) {
      const base = comparisonCandles[0]?.close ?? 1;
      comparisonRef.current?.applyOptions({ visible: true });
      comparisonRef.current?.setData(comparisonCandles.map((c) => ({ time: c.time as UTCTimestamp, value: (c.close / base - 1) * 100 })));
    } else {
      comparisonRef.current?.applyOptions({ visible: false });
      comparisonRef.current?.setData([]);
    }
  }, [candles, showSMA, showEMA20, showEMA50, showVolume, showRSI, chartType, showBollinger, showVWAP, showSuperTrend, comparisonCandles, stopLossPrice, takeProfitPrice, tradeMarkers, priceDecimals]);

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
          {(["Candles", "Hollow", "Line", "Area", "Heikin-Ashi"] as ChartType[]).map((type) => (
            <Chip
              key={type}
              size="small"
              label={type}
              onClick={() => setChartType(type)}
              sx={{ fontSize: 10, cursor: "pointer", fontWeight: 700, backgroundColor: chartType === type ? "rgba(79,140,255,0.18)" : "transparent", color: chartType === type ? "#4f8cff" : "text.secondary", border: "1px solid #253044" }}
            />
          ))}
          <Chip size="small" label="BB" onClick={() => setShowBollinger((v) => !v)} sx={{ fontSize: 10, cursor: "pointer", backgroundColor: showBollinger ? "rgba(192,132,252,0.18)" : "transparent", color: showBollinger ? "#c084fc" : "text.secondary", border: "1px solid #253044" }} />
          <Chip size="small" label="VWAP" onClick={() => setShowVWAP((v) => !v)} sx={{ fontSize: 10, cursor: "pointer", backgroundColor: showVWAP ? "rgba(255,184,107,0.18)" : "transparent", color: showVWAP ? "#ffb86b" : "text.secondary", border: "1px solid #253044" }} />
          <Chip size="small" label="SuperTrend" onClick={() => setShowSuperTrend((v) => !v)} sx={{ fontSize: 10, cursor: "pointer", backgroundColor: showSuperTrend ? "rgba(0,200,150,0.18)" : "transparent", color: showSuperTrend ? "#00c896" : "text.secondary", border: "1px solid #253044" }} />
          <Chip size="small" label="MACD" onClick={() => setShowMACD((v) => !v)} sx={{ fontSize: 10, cursor: "pointer", backgroundColor: showMACD ? "rgba(79,140,255,0.18)" : "transparent", color: showMACD ? "#4f8cff" : "text.secondary", border: "1px solid #253044" }} />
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
        onPointerMove={(event) => {
          if (!draggingHandle || !mainContainerRef.current) return;
          const rect = mainContainerRef.current.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
          const highs = candles.map((candle) => candle.high);
          const lows = candles.map((candle) => candle.low);
          const max = highs.length ? Math.max(...highs.slice(-120)) : 1;
          const min = lows.length ? Math.min(...lows.slice(-120)) : 0;
          const price = max - ratio * (max - min);
          if (draggingHandle === "SL") onStopLossChange?.(Number(price.toFixed(priceDecimals)));
          if (draggingHandle === "TP") onTakeProfitChange?.(Number(price.toFixed(priceDecimals)));
        }}
        onPointerUp={() => setDraggingHandle(null)}
        onPointerLeave={() => setDraggingHandle(null)}
        sx={{ position: "relative", width: "100%", borderRadius: 2, overflow: "hidden", border: "1px solid #1e2736", touchAction: "none" }}
      >
        {stopLossPrice != null && candles.length > 0 && (() => {
          const max = Math.max(...candles.slice(-120).map((c) => c.high));
          const min = Math.min(...candles.slice(-120).map((c) => c.low));
          const top = max === min ? 50 : ((max - stopLossPrice) / (max - min)) * 100;
          return <Box onPointerDown={(event) => { event.stopPropagation(); setDraggingHandle("SL"); }} sx={{ position: "absolute", left: 0, right: 0, top: `${Math.max(2, Math.min(98, top))}%`, height: 8, marginTop: -4, zIndex: 5, cursor: "ns-resize", borderTop: "2px dashed #ff5b6e", pointerEvents: "auto", "& > span": { position: "absolute", right: 8, top: -10, px: 0.6, borderRadius: 1, backgroundColor: "#ff5b6e", color: "#111", fontSize: 9, fontWeight: 800 } }}><span>SL ${stopLossPrice.toFixed(priceDecimals)}</span></Box>;
        })()}
        {takeProfitPrice != null && candles.length > 0 && (() => {
          const max = Math.max(...candles.slice(-120).map((c) => c.high));
          const min = Math.min(...candles.slice(-120).map((c) => c.low));
          const top = max === min ? 50 : ((max - takeProfitPrice) / (max - min)) * 100;
          return <Box onPointerDown={(event) => { event.stopPropagation(); setDraggingHandle("TP"); }} sx={{ position: "absolute", left: 0, right: 0, top: `${Math.max(2, Math.min(98, top))}%`, height: 8, marginTop: -4, zIndex: 5, cursor: "ns-resize", borderTop: "2px dashed #00c896", pointerEvents: "auto", "& > span": { position: "absolute", right: 8, top: -10, px: 0.6, borderRadius: 1, backgroundColor: "#00c896", color: "#111", fontSize: 9, fontWeight: 800 } }}><span>TP ${takeProfitPrice.toFixed(priceDecimals)}</span></Box>;
        })()}
      </Box>

      {(showRSI || showMACD) && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ pl: 0.5 }}>
            {showMACD ? "MACD (12, 26, 9)" : "RSI (14) — Overbought 70 / Oversold 30"}
          </Typography>
          <Box
            ref={rsiContainerRef}
            sx={{ width: "100%", borderRadius: 2, overflow: "hidden", border: "1px solid #1e2736", mt: 0.4 }}
          />
        </Box>
      )}

      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ alignItems: "center" }}>
        <TextField size="small" type="number" label="Drawing Price" value={drawingPrice} onChange={(e) => setDrawingPrice(e.target.value)} sx={{ width: 150 }} />
        <Button size="small" variant="outlined" onClick={() => {
          const price = Number(drawingPrice);
          if (mainChartRef.current && Number.isFinite(price) && price > 0) {
            const series = candleSeriesRef.current;
            series?.createPriceLine({ price, color: "#00c896", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "Support" });
          }
        }}>Support</Button>
        <Button size="small" variant="outlined" onClick={() => {
          const price = Number(drawingPrice);
          if (mainChartRef.current && Number.isFinite(price) && price > 0) {
            candleSeriesRef.current?.createPriceLine({ price, color: "#ff5b6e", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "Resistance" });
          }
        }}>Resistance</Button>
        <TextField size="small" type="number" label="Trend Start" value={trendStartText} onChange={(e) => setTrendStartText(e.target.value)} sx={{ width: 120 }} />
        <TextField size="small" type="number" label="Trend End" value={trendEndText} onChange={(e) => setTrendEndText(e.target.value)} sx={{ width: 120 }} />
        <Button size="small" variant="outlined" onClick={() => {
          for (const value of [trendStartText, trendEndText]) {
            const price = Number(value);
            if (Number.isFinite(price) && price > 0) candleSeriesRef.current?.createPriceLine({ price, color: "#4f8cff", lineWidth: 1, lineStyle: 0, axisLabelVisible: true, title: "Trend" });
          }
        }}>Trendline</Button>
        {comparisonLabel && <Chip size="small" label={`Compare: ${comparisonLabel} (+%)`} sx={{ color: "#c084fc", border: "1px solid #4b3a66" }} />}
      </Stack>
    </Box>
  );
};

export default CandlestickChart;
