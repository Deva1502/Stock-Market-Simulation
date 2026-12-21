export interface Candle {
  time: number; // UNIX timestamp in seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface IndicatorPoint {
  time: number;
  value: number;
}

export function calculateSMA(candles: Candle[], period: number): IndicatorPoint[] {
  if (candles.length < period) return [];
  const result: IndicatorPoint[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      result.push({ time: candles[i].time, value: sum / period });
    }
  }
  return result;
}

export function calculateEMA(candles: Candle[], period: number): IndicatorPoint[] {
  if (candles.length < period) return [];
  const result: IndicatorPoint[] = [];
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  result.push({ time: candles[period - 1].time, value: ema });
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push({ time: candles[i].time, value: ema });
  }
  return result;
}

export function calculateRSI(candles: Candle[], period = 14): IndicatorPoint[] {
  if (candles.length <= period) return [];
  const result: IndicatorPoint[] = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  const firstRs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({
    time: candles[period].time,
    value: avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRs),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result.push({
      time: candles[i].time,
      value: avgLoss === 0 ? 100 : 100 - 100 / (1 + rs),
    });
  }

  return result;
}

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

export function calculateBollingerBands(
  candles: Candle[],
  period = 20,
  stdDevMult = 2
): BollingerPoint[] {
  if (candles.length < period) return [];
  const result: BollingerPoint[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += candles[j].close;
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = candles[j].close - mean;
      sq += d * d;
    }
    const std = Math.sqrt(sq / period);
    result.push({
      time: candles[i].time,
      upper: mean + stdDevMult * std,
      middle: mean,
      lower: mean - stdDevMult * std,
    });
  }
  return result;
}

export interface MACDPoint {
  time: number;
  macd: number;
  signal: number;
  histogram: number;
}

export function calculateMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): MACDPoint[] {
  const fastEma = calculateEMA(candles, fast);
  const slowEma = calculateEMA(candles, slow);
  if (slowEma.length === 0) return [];

  const fastMap = new Map<number, number>();
  for (const p of fastEma) fastMap.set(p.time, p.value);

  const macdLine: IndicatorPoint[] = [];
  for (const s of slowEma) {
    const f = fastMap.get(s.time);
    if (f != null) {
      macdLine.push({ time: s.time, value: f - s.value });
    }
  }
  if (macdLine.length < signalPeriod) return [];

  const k = 2 / (signalPeriod + 1);
  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) sum += macdLine[i].value;
  let signal = sum / signalPeriod;

  const result: MACDPoint[] = [
    {
      time: macdLine[signalPeriod - 1].time,
      macd: macdLine[signalPeriod - 1].value,
      signal,
      histogram: macdLine[signalPeriod - 1].value - signal,
    },
  ];
  for (let i = signalPeriod; i < macdLine.length; i++) {
    signal = macdLine[i].value * k + signal * (1 - k);
    result.push({
      time: macdLine[i].time,
      macd: macdLine[i].value,
      signal,
      histogram: macdLine[i].value - signal,
    });
  }
  return result;
}

export function calculateVWAP(candles: Candle[]): IndicatorPoint[] {
  let cumulativePV = 0;
  let cumulativeVolume = 0;
  const result: IndicatorPoint[] = [];
  for (const candle of candles) {
    const volume = candle.volume ?? 1;
    const typicalPrice = (candle.high + candle.low + candle.close) / 3;
    cumulativePV += typicalPrice * volume;
    cumulativeVolume += volume;
    if (cumulativeVolume > 0) result.push({ time: candle.time, value: cumulativePV / cumulativeVolume });
  }
  return result;
}

export interface SuperTrendPoint {
  time: number;
  value: number;
  trend: 1 | -1;
}

export function calculateSuperTrend(candles: Candle[], period = 10, multiplier = 3): SuperTrendPoint[] {
  if (candles.length === 0) return [];
  const tr: number[] = [];
  const atr: number[] = [];
  const upper: number[] = [];
  const lower: number[] = [];
  const finalUpper: number[] = [];
  const finalLower: number[] = [];
  const superTrend: number[] = [];
  const trends: Array<1 | -1> = [];

  for (let i = 0; i < candles.length; i++) {
    const prevClose = i > 0 ? candles[i - 1].close : candles[i].close;
    tr.push(Math.max(candles[i].high - candles[i].low, Math.abs(candles[i].high - prevClose), Math.abs(candles[i].low - prevClose)));
    if (i === 0) atr.push(tr[i]);
    else atr.push((atr[i - 1] * (period - 1) + tr[i]) / period);

    const midpoint = (candles[i].high + candles[i].low) / 2;
    upper.push(midpoint + multiplier * atr[i]);
    lower.push(midpoint - multiplier * atr[i]);
    if (i === 0) {
      finalUpper.push(upper[i]);
      finalLower.push(lower[i]);
      superTrend.push(finalLower[i]);
      trends.push(1);
    } else {
      finalUpper.push(upper[i] < finalUpper[i - 1] || candles[i - 1].close > finalUpper[i - 1] ? upper[i] : finalUpper[i - 1]);
      finalLower.push(lower[i] > finalLower[i - 1] || candles[i - 1].close < finalLower[i - 1] ? lower[i] : finalLower[i - 1]);
      if (superTrend[i - 1] === finalUpper[i - 1]) trends.push(candles[i].close > finalUpper[i] ? 1 : -1);
      else trends.push(candles[i].close < finalLower[i] ? -1 : 1);
      superTrend.push(trends[i] === 1 ? finalLower[i] : finalUpper[i]);
    }
  }

  return candles.map((candle, i) => ({ time: candle.time, value: superTrend[i], trend: trends[i] }));
}

export type Timeframe = "1m" | "5m" | "15m" | "1h" | "1D";

export const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "1D"];

export function timeframeToBinanceInterval(tf: Timeframe): string {
  switch (tf) {
    case "1m":
      return "1m";
    case "5m":
      return "5m";
    case "15m":
      return "15m";
    case "1h":
      return "1h";
    case "1D":
      return "1d";
  }
}

export function timeframeToAlpacaTimeframe(tf: Timeframe): string {
  switch (tf) {
    case "1m":
      return "1Min";
    case "5m":
      return "5Min";
    case "15m":
      return "15Min";
    case "1h":
      return "1Hour";
    case "1D":
      return "1Day";
  }
}

export function timeframeLookbackDays(tf: Timeframe): number {
  switch (tf) {
    case "1m":
      return 3;
    case "5m":
      return 7;
    case "15m":
      return 14;
    case "1h":
      return 30;
    case "1D":
      return 365;
  }
}
