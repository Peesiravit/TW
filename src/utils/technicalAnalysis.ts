import type {
  AiNewsAnalysis,
  Candle,
  IndicatorTag,
  RecommendedOrder,
} from '../types/forex';
import {
  formatPrice,
  getPairMeta,
  pipsToPriceDelta,
  priceDeltaToPips,
  roundToPricePrecision,
} from './forexMath';

export interface SeriesPoint {
  time: number;
  value: number;
}

export interface MacdPoint {
  time: number;
  macd: number;
  signal: number;
  histogram: number;
}

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
}

export interface VolumeBucket {
  low: number;
  high: number;
  mid: number;
  volume: number;
  isPoc: boolean;
}

export interface VolumeProfileData {
  buckets: VolumeBucket[];
  pocPrice: number;
  maxVolume: number;
}

export interface AutoSRLevel {
  kind: 'resistance' | 'support';
  price: number;
  label: string;
}

export interface SimpleSignal {
  id: string;
  type: 'BUY' | 'SELL';
  direction: 'LONG' | 'SHORT';
  time: number;
  dotPrice: number;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  reason: string;
}

export interface TechnicalAnalysisBundle {
  ema20: SeriesPoint[];
  ema50: SeriesPoint[];
  rsi14: SeriesPoint[];
  macd: MacdPoint[];
  bollinger: BollingerPoint[];
  atr14: SeriesPoint[];
  srLevels: AutoSRLevel[];
  signals: SimpleSignal[];
}

export function computeEMA(candles: Candle[], period: number): SeriesPoint[] {
  if (candles.length === 0) return [];
  const k = 2 / (period + 1);
  const result: SeriesPoint[] = [];
  let ema = candles[0].close;

  for (let i = 0; i < candles.length; i++) {
    const close = candles[i].close;
    if (i === 0) {
      ema = close;
    } else if (i < period) {
      let sum = 0;
      for (let j = 0; j <= i; j++) sum += candles[j].close;
      ema = sum / (i + 1);
    } else {
      ema = close * k + ema * (1 - k);
    }
    result.push({ time: candles[i].time, value: ema });
  }
  return result;
}

export function computeRSI(candles: Candle[], period = 14): SeriesPoint[] {
  if (candles.length === 0) return [];
  const result: SeriesPoint[] = [{ time: candles[0].time, value: 50 }];
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;

    if (i <= period) {
      avgGain += gain / period;
      avgLoss += loss / period;
      if (i < period) {
        const curAvgG = avgGain * (period / i);
        const curAvgL = avgLoss * (period / i);
        const rs = curAvgL === 0 ? 100 : curAvgG / curAvgL;
        result.push({
          time: candles[i].time,
          value: curAvgL === 0 ? (curAvgG === 0 ? 50 : 100) : 100 - 100 / (1 + rs),
        });
        continue;
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
    }

    const rsi =
      avgLoss === 0
        ? avgGain === 0
          ? 50
          : 100
        : 100 - 100 / (1 + avgGain / avgLoss);
    result.push({
      time: candles[i].time,
      value: Math.round(rsi * 100) / 100,
    });
  }
  return result;
}

export function computeMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): MacdPoint[] {
  if (candles.length === 0) return [];
  const emaFast = computeEMA(candles, fast);
  const emaSlow = computeEMA(candles, slow);

  const macdRaw = candles.map((c, i) => ({
    time: c.time,
    value: emaFast[i].value - emaSlow[i].value,
  }));

  const k = 2 / (signalPeriod + 1);
  let sig = macdRaw[0].value;
  return macdRaw.map((pt, i) => {
    sig = i === 0 ? pt.value : pt.value * k + sig * (1 - k);
    return {
      time: pt.time,
      macd: pt.value,
      signal: sig,
      histogram: pt.value - sig,
    };
  });
}

export function computeBollingerBands(
  candles: Candle[],
  period = 20,
  mult = 2
): BollingerPoint[] {
  if (candles.length === 0) return [];
  const result: BollingerPoint[] = [];

  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = candles.slice(start, i + 1);
    const n = slice.length;
    let sum = 0;
    for (const c of slice) sum += c.close;
    const middle = sum / n;

    let sqSum = 0;
    for (const c of slice) {
      const diff = c.close - middle;
      sqSum += diff * diff;
    }
    const std = Math.sqrt(sqSum / n);
    const upper = middle + mult * std;
    const lower = middle - mult * std;
    const bandwidth = middle > 0 ? (upper - lower) / middle : 0;

    result.push({
      time: candles[i].time,
      upper,
      middle,
      lower,
      bandwidth,
    });
  }
  return result;
}

export function computeATR(candles: Candle[], period = 14): SeriesPoint[] {
  if (candles.length === 0) return [];
  const result: SeriesPoint[] = [
    { time: candles[0].time, value: candles[0].high - candles[0].low },
  ];
  let atr = candles[0].high - candles[0].low;

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    if (i < period) {
      atr = (atr * i + tr) / (i + 1);
    } else {
      atr = (atr * (period - 1) + tr) / period;
    }
    result.push({ time: c.time, value: atr });
  }
  return result;
}

export function computeVolumeProfile(
  candles: Candle[],
  bucketCount = 26
): VolumeProfileData | null {
  if (candles.length < 5) return null;

  let minLow = Infinity;
  let maxHigh = -Infinity;
  for (const c of candles) {
    if (c.low < minLow) minLow = c.low;
    if (c.high > maxHigh) maxHigh = c.high;
  }

  const span = maxHigh - minLow;
  if (span <= 0) return null;

  const step = span / bucketCount;
  const volumes = new Array<number>(bucketCount).fill(0);

  for (const c of candles) {
    const startB = Math.max(
      0,
      Math.min(bucketCount - 1, Math.floor((c.low - minLow) / step))
    );
    const endB = Math.max(
      0,
      Math.min(bucketCount - 1, Math.floor((c.high - minLow) / step))
    );
    const touched = endB - startB + 1;
    const share = (c.volume || 100) / touched;
    for (let b = startB; b <= endB; b++) {
      volumes[b] += share;
    }
  }

  let pocIdx = 0;
  let maxVolume = 0;
  for (let b = 0; b < bucketCount; b++) {
    if (volumes[b] > maxVolume) {
      maxVolume = volumes[b];
      pocIdx = b;
    }
  }

  const buckets: VolumeBucket[] = volumes.map((vol, b) => {
    const low = minLow + b * step;
    const high = low + step;
    return {
      low,
      high,
      mid: (low + high) / 2,
      volume: vol,
      isPoc: b === pocIdx,
    };
  });

  return {
    buckets,
    pocPrice: buckets[pocIdx].mid,
    maxVolume,
  };
}

function detectSupportResistance(
  candles: Candle[],
  symbol: string
): AutoSRLevel[] {
  if (candles.length < 30) return [];
  const lookback = candles.slice(-140);
  const lastPrice = lookback[lookback.length - 1].close;
  const meta = getPairMeta(symbol);

  const swingHighs: number[] = [];
  const swingLows: number[] = [];

  for (let i = 4; i < lookback.length - 4; i++) {
    const c = lookback[i];
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= 4; k++) {
      if (lookback[i - k].high > c.high || lookback[i + k].high > c.high) {
        isHigh = false;
      }
      if (lookback[i - k].low < c.low || lookback[i + k].low < c.low) {
        isLow = false;
      }
    }
    if (isHigh) swingHighs.push(c.high);
    if (isLow) swingLows.push(c.low);
  }

  const resAbove = swingHighs
    .filter((p) => p > lastPrice + meta.pipSize * 6)
    .sort((a, b) => a - b);
  const supBelow = swingLows
    .filter((p) => p < lastPrice - meta.pipSize * 6)
    .sort((a, b) => b - a);

  const rawRes =
    resAbove[0] ?? Math.max(...lookback.slice(-60).map((c) => c.high));
  const rawSup =
    supBelow[0] ?? Math.min(...lookback.slice(-60).map((c) => c.low));

  const resPrice = roundToPricePrecision(rawRes, symbol);
  const supPrice = roundToPricePrecision(rawSup, symbol);

  return [
    {
      kind: 'resistance',
      price: resPrice,
      label: `Resistance ${resPrice.toFixed(meta.pipDecimals)}`,
    },
    {
      kind: 'support',
      price: supPrice,
      label: `Support ${supPrice.toFixed(meta.pipDecimals)}`,
    },
  ];
}

export function analyzeTechnicals(
  candles: Candle[],
  symbol: string
): TechnicalAnalysisBundle {
  const ema20 = computeEMA(candles, 20);
  const ema50 = computeEMA(candles, 50);
  const rsi14 = computeRSI(candles, 14);
  const macd = computeMACD(candles, 12, 26, 9);
  const bollinger = computeBollingerBands(candles, 20, 2);
  const atr14 = computeATR(candles, 14);

  if (candles.length < 30) {
    return {
      ema20,
      ema50,
      rsi14,
      macd,
      bollinger,
      atr14,
      srLevels: [],
      signals: [],
    };
  }

  const srLevels = detectSupportResistance(candles, symbol);
  const scanStart = Math.max(26, candles.length - 95);
  const signals: SimpleSignal[] = [];
  let lastIdx = -999;

  for (let i = scanStart; i < candles.length - 3; i++) {
    if (i - lastIdx < 14) continue;

    const c = candles[i];
    const next = candles[i + 1];
    const atr = Math.max(
      atr14[i].value,
      pipsToPriceDelta(symbol === 'XAU/USD' ? 150 : 8, symbol)
    );
    const slDelta = atr * 1.5;
    const tpDelta = atr * 3.0;

    const rsi = rsi14[i].value;
    const bb = bollinger[i];
    const mCurr = macd[i];
    const mPrev = macd[i - 1];

    let isSwingLow = true;
    let isSwingHigh = true;
    for (let k = 1; k <= 3; k++) {
      if (candles[i - k].low < c.low || candles[i + k].low < c.low) {
        isSwingLow = false;
      }
      if (candles[i - k].high > c.high || candles[i + k].high > c.high) {
        isSwingHigh = false;
      }
    }

    const bullConfirm =
      rsi < 42 ||
      c.low <= bb.lower + atr * 0.25 ||
      (mPrev.histogram <= 0 && mCurr.histogram > 0) ||
      next.close > ema20[i + 1].value;

    if (isSwingLow && bullConfirm) {
      const entry = roundToPricePrecision(next.close, symbol);
      signals.push({
        id: `buy-${c.time}`,
        type: 'BUY',
        direction: 'LONG',
        time: c.time,
        dotPrice: c.low,
        entryPrice: entry,
        stopLossPrice: roundToPricePrecision(entry - slDelta, symbol),
        takeProfitPrice: roundToPricePrecision(entry + tpDelta, symbol),
        reason: 'Swing Low + Multi-Indicator Turn',
      });
      lastIdx = i;
      continue;
    }

    const bearConfirm =
      rsi > 58 ||
      c.high >= bb.upper - atr * 0.25 ||
      (mPrev.histogram >= 0 && mCurr.histogram < 0) ||
      next.close < ema20[i + 1].value;

    if (isSwingHigh && bearConfirm) {
      const entry = roundToPricePrecision(next.close, symbol);
      signals.push({
        id: `sell-${c.time}`,
        type: 'SELL',
        direction: 'SHORT',
        time: c.time,
        dotPrice: c.high,
        entryPrice: entry,
        stopLossPrice: roundToPricePrecision(entry + slDelta, symbol),
        takeProfitPrice: roundToPricePrecision(entry - tpDelta, symbol),
        reason: 'Swing High + Multi-Indicator Turn',
      });
      lastIdx = i;
    }
  }

  return {
    ema20,
    ema50,
    rsi14,
    macd,
    bollinger,
    atr14,
    srLevels,
    signals: signals.slice(-5),
  };
}

/**
 * Multi-Indicator Scoring Engine combining RSI(14), MACD(12,26,9),
 * Bollinger Bands(20,2), Volume Profile POC, EMA 20/50, ATR(14) SL/TP, and AI News Bias.
 */
export function generateRecommendedOrders(
  candles: Candle[],
  symbol: string,
  ta: TechnicalAnalysisBundle,
  volumeProfile: VolumeProfileData | null,
  newsAnalysis: AiNewsAnalysis | null,
  currentBid?: number,
  currentAsk?: number
): RecommendedOrder[] {
  if (
    candles.length < 30 ||
    ta.ema20.length === 0 ||
    ta.atr14.length === 0 ||
    ta.rsi14.length === 0
  ) {
    return [];
  }

  const lastIdx = candles.length - 1;
  const last = candles[lastIdx];
  const prev = candles[lastIdx - 1];
  const lastE20 = ta.ema20[lastIdx].value;
  const lastE50 = ta.ema50[lastIdx].value;
  const lastRsi = ta.rsi14[lastIdx].value;
  const lastMacd = ta.macd[lastIdx];
  const prevMacd = ta.macd[lastIdx - 1];
  const lastBB = ta.bollinger[lastIdx];
  const rawAtr = ta.atr14[lastIdx].value;

  const minAtrFloor = pipsToPriceDelta(symbol === 'XAU/USD' ? 160 : 8, symbol);
  const atr = Math.max(rawAtr, minAtrFloor);
  const slDelta = atr * 1.5;
  const tpDelta = atr * 3.0;
  const atrPips = Math.round(priceDeltaToPips(atr, symbol) * 10) / 10;
  const slPips = Math.round(priceDeltaToPips(slDelta, symbol) * 10) / 10;

  const res = ta.srLevels.find((l) => l.kind === 'resistance');
  const sup = ta.srLevels.find((l) => l.kind === 'support');
  const pocPrice = volumeProfile
    ? roundToPricePrecision(volumeProfile.pocPrice, symbol)
    : null;

  const liveBuy = roundToPricePrecision(currentAsk ?? last.close, symbol);
  const liveSell = roundToPricePrecision(currentBid ?? last.close, symbol);
  const nowSec = Math.floor(Date.now() / 1000);

  const macdBullCross =
    prevMacd.macd <= prevMacd.signal && lastMacd.macd > lastMacd.signal;
  const macdBearCross =
    prevMacd.macd >= prevMacd.signal && lastMacd.macd < lastMacd.signal;
  const macdBullMom = lastMacd.histogram > prevMacd.histogram;
  const macdBearMom = lastMacd.histogram < prevMacd.histogram;

  const rsiOversold = lastRsi < 35;
  const rsiOverbought = lastRsi > 65;

  const nearLowerBB =
    last.low <= lastBB.lower + atr * 0.45 ||
    prev.low <= lastBB.lower + atr * 0.45;
  const nearUpperBB =
    last.high >= lastBB.upper - atr * 0.45 ||
    prev.high >= lastBB.upper - atr * 0.45;

  const bbTightSqueeze =
    ta.bollinger.length > 40 &&
    lastBB.bandwidth <
      ta.bollinger
        .slice(-40)
        .reduce((s, b) => s + b.bandwidth, 0) /
        40 *
        0.85;

  const orders: RecommendedOrder[] = [];

  // 1. Primary Multi-Indicator Live Market Signal (Scored across 5 indicators)
  let bullScore = 50;
  let bearScore = 50;
  if (lastE20 >= lastE50) bullScore += 10;
  else bearScore += 10;
  if (rsiOversold) bullScore += 16;
  else if (lastRsi < 48) bullScore += 7;
  if (rsiOverbought) bearScore += 16;
  else if (lastRsi > 52) bearScore += 7;
  if (macdBullCross) bullScore += 16;
  else if (macdBullMom) bullScore += 8;
  if (macdBearCross) bearScore += 16;
  else if (macdBearMom) bearScore += 8;
  if (nearLowerBB) bullScore += 12;
  if (nearUpperBB) bearScore += 12;
  if (newsAnalysis?.verdict === 'BUY') bullScore += 10;
  if (newsAnalysis?.verdict === 'SELL') bearScore += 10;

  const primaryIsLong = bullScore >= bearScore;
  const primaryEntry = primaryIsLong ? liveBuy : liveSell;
  const primaryTags: IndicatorTag[] = [
    {
      label: `RSI: ${lastRsi.toFixed(0)} (${
        lastRsi > 70
          ? 'Overbought'
          : lastRsi < 30
          ? 'Oversold'
          : lastRsi >= 50
          ? 'Bullish'
          : 'Bearish'
      })`,
      tone: lastRsi < 35 ? 'bull' : lastRsi > 65 ? 'bear' : 'neutral',
    },
    {
      label: primaryIsLong
        ? macdBullCross
          ? 'MACD: Bullish Cross'
          : macdBullMom
          ? 'MACD: Rising Hist'
          : 'MACD: Momentum'
        : macdBearCross
        ? 'MACD: Bearish Cross'
        : macdBearMom
        ? 'MACD: Falling Hist'
        : 'MACD: Momentum',
      tone: primaryIsLong ? 'bull' : 'bear',
    },
    {
      label: bbTightSqueeze
        ? 'BB: Squeeze Breakout'
        : primaryIsLong && nearLowerBB
        ? 'BB: Lower Bounce'
        : !primaryIsLong && nearUpperBB
        ? 'BB: Upper Reject'
        : 'BB: Mid-Band Flow',
      tone: primaryIsLong ? 'bull' : 'bear',
    },
    {
      label: `ATR SL: ${slPips}p (1.5x)`,
      tone: 'neutral',
    },
  ];

  orders.push({
    id: `rec-${symbol}-multi-${primaryIsLong ? 'buy' : 'sell'}-${last.time}`,
    symbol,
    direction: primaryIsLong ? 'LONG' : 'SHORT',
    orderType: 'MARKET',
    reason: primaryIsLong
      ? nearLowerBB || rsiOversold
        ? 'BB Lower Bounce + RSI/MACD Bullish Confluence'
        : 'EMA 20/50 Trend + MACD Bullish Momentum'
      : nearUpperBB || rsiOverbought
      ? 'BB Upper Rejection + RSI/MACD Bearish Confluence'
      : 'EMA 20/50 Downtrend + MACD Bearish Momentum',
    entryPrice: primaryEntry,
    stopLossPrice: roundToPricePrecision(
      primaryIsLong ? primaryEntry - slDelta : primaryEntry + slDelta,
      symbol
    ),
    takeProfitPrice: roundToPricePrecision(
      primaryIsLong ? primaryEntry + tpDelta : primaryEntry - tpDelta,
      symbol
    ),
    atrPips,
    confidenceScore: Math.min(95, Math.max(62, primaryIsLong ? bullScore : bearScore)),
    indicatorTags: primaryTags,
    createdAt: nowSec,
  });

  // 2. Bollinger Band / Support Limit Buy Setup
  const bbLowerEntry = roundToPricePrecision(
    sup ? Math.min(lastBB.lower, sup.price) : lastBB.lower,
    symbol
  );
  if (bbLowerEntry < liveBuy - atr * 0.2) {
    orders.push({
      id: `rec-${symbol}-bb-sup-${bbLowerEntry}`,
      symbol,
      direction: 'LONG',
      orderType: 'LIMIT',
      reason: 'Lower Bollinger Band + Support Limit Bounce',
      entryPrice: bbLowerEntry,
      stopLossPrice: roundToPricePrecision(bbLowerEntry - slDelta, symbol),
      takeProfitPrice: roundToPricePrecision(bbLowerEntry + tpDelta, symbol),
      atrPips,
      confidenceScore: Math.min(92, 68 + (rsiOversold ? 14 : 6)),
      indicatorTags: [
        { label: 'BB: Lower Band', tone: 'bull' },
        {
          label: `RSI: ${lastRsi.toFixed(0)} (${rsiOversold ? 'Oversold' : 'Pullback'})`,
          tone: rsiOversold ? 'bull' : 'neutral',
        },
        { label: `ATR SL: ${slPips}p`, tone: 'neutral' },
      ],
      createdAt: nowSec,
    });
  }

  // 3. Volume Profile POC Institutional Level Setup
  if (pocPrice !== null) {
    const pocIsSupport = pocPrice <= last.close;
    const pocEntry = pocPrice;
    const pocTags: IndicatorTag[] = [
      {
        label: `POC: ${formatPrice(pocPrice, symbol, true)}`,
        tone: pocIsSupport ? 'bull' : 'bear',
      },
      {
        label: pocIsSupport ? 'Vol Profile: High Demand' : 'Vol Profile: Supply Wall',
        tone: pocIsSupport ? 'bull' : 'bear',
      },
      { label: `ATR TP: ${(slPips * 2).toFixed(1)}p`, tone: 'neutral' },
    ];

    orders.push({
      id: `rec-${symbol}-poc-${pocIsSupport ? 'buy' : 'sell'}-${pocEntry}`,
      symbol,
      direction: pocIsSupport ? 'LONG' : 'SHORT',
      orderType: 'LIMIT',
      reason: pocIsSupport
        ? 'Volume Profile POC Support Retest'
        : 'Volume Profile POC Resistance Rejection',
      entryPrice: pocEntry,
      stopLossPrice: roundToPricePrecision(
        pocIsSupport ? pocEntry - slDelta : pocEntry + slDelta,
        symbol
      ),
      takeProfitPrice: roundToPricePrecision(
        pocIsSupport ? pocEntry + tpDelta : pocEntry - tpDelta,
        symbol
      ),
      atrPips,
      confidenceScore: 78,
      indicatorTags: pocTags,
      createdAt: nowSec,
    });
  }

  // 4. Upper Bollinger Band / Resistance Limit Sell Setup
  const bbUpperEntry = roundToPricePrecision(
    res ? Math.max(lastBB.upper, res.price) : lastBB.upper,
    symbol
  );
  if (bbUpperEntry > liveSell + atr * 0.2) {
    orders.push({
      id: `rec-${symbol}-bb-res-${bbUpperEntry}`,
      symbol,
      direction: 'SHORT',
      orderType: 'LIMIT',
      reason: 'Upper Bollinger Band + Resistance Limit Fade',
      entryPrice: bbUpperEntry,
      stopLossPrice: roundToPricePrecision(bbUpperEntry + slDelta, symbol),
      takeProfitPrice: roundToPricePrecision(bbUpperEntry - tpDelta, symbol),
      atrPips,
      confidenceScore: Math.min(92, 68 + (rsiOverbought ? 14 : 6)),
      indicatorTags: [
        { label: 'BB: Upper Band', tone: 'bear' },
        {
          label: `RSI: ${lastRsi.toFixed(0)} (${rsiOverbought ? 'Overbought' : 'Rally'})`,
          tone: rsiOverbought ? 'bear' : 'neutral',
        },
        { label: `ATR SL: ${slPips}p`, tone: 'neutral' },
      ],
      createdAt: nowSec,
    });
  }

  // Sort by highest confidence score first
  return orders.sort((a, b) => b.confidenceScore - a.confidenceScore);
}
