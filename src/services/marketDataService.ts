import { FOREX_PAIRS, PAIR_MAP, TIMEFRAME_SECONDS } from '../data/pairs';
import type { Candle, QuoteTick, Timeframe } from '../types/forex';
import { roundToPricePrecision } from '../utils/forexMath';

/**
 * Clean abstraction for market data providers.
 * Swap in Twelve Data, Finnhub, or OANDA WebSocket/REST adapters by implementing IMarketDataFeed.
 */
export interface IMarketDataFeed {
  getHistoricalCandles(
    symbol: string,
    timeframe: Timeframe,
    count?: number
  ): Promise<Candle[]>;
  subscribeQuotes(
    onQuote: (quotes: Record<string, QuoteTick>) => void
  ): () => void;
  subscribeCandleUpdates(
    symbol: string,
    timeframe: Timeframe,
    onCandle: (candle: Candle) => void
  ): () => void;
  getLatestQuotes(): Record<string, QuoteTick>;
  disconnect(): void;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class MockWebSocketFeed implements IMarketDataFeed {
  private quotes: Record<string, QuoteTick> = {};
  private anchorPrices: Record<string, number> = {};
  private candleCache: Map<string, Candle[]> = new Map();
  private quoteListeners: Set<(quotes: Record<string, QuoteTick>) => void> =
    new Set();
  private candleListeners: Map<string, Set<(candle: Candle) => void>> =
    new Map();
  private timerId: ReturnType<typeof setInterval> | null = null;
  private rng = createRng(20261209);

  constructor() {
    const now = Math.floor(Date.now() / 1000);
    for (const pair of FOREX_PAIRS) {
      const halfSpread = (pair.baseSpreadPips * pair.pipSize) / 2;
      const mid = pair.initialPrice;
      this.anchorPrices[pair.symbol] = mid;
      this.quotes[pair.symbol] = {
        symbol: pair.symbol,
        bid: roundToPricePrecision(mid - halfSpread, pair.symbol),
        ask: roundToPricePrecision(mid + halfSpread, pair.symbol),
        mid,
        spreadPips: pair.baseSpreadPips,
        changePct: 0,
        timestamp: now,
      };
    }
    this.startTickLoop();
  }

  private startTickLoop() {
    if (this.timerId) return;
    this.timerId = setInterval(() => {
      const nowSec = Math.floor(Date.now() / 1000);

      for (const pair of FOREX_PAIRS) {
        const prev = this.quotes[pair.symbol];
        const anchor = this.anchorPrices[pair.symbol];

        const noise = (this.rng() + this.rng() - 1) * pair.volatility * 0.25;
        const reversion = ((anchor - prev.mid) / anchor) * pair.volatility * 0.06;
        const nextMid = Math.max(pair.pipSize * 10, prev.mid + noise + reversion);

        const spreadJitter =
          (this.rng() - 0.5) * 0.3 * (pair.symbol === 'XAU/USD' ? 4 : 1);
        const spreadPips = Math.max(
          pair.baseSpreadPips * 0.7,
          Math.round((pair.baseSpreadPips + spreadJitter) * 10) / 10
        );
        const halfSpread = (spreadPips * pair.pipSize) / 2;

        this.quotes[pair.symbol] = {
          symbol: pair.symbol,
          bid: roundToPricePrecision(nextMid - halfSpread, pair.symbol),
          ask: roundToPricePrecision(nextMid + halfSpread, pair.symbol),
          mid: nextMid,
          spreadPips,
          changePct: ((nextMid - anchor) / anchor) * 100,
          timestamp: nowSec,
        };

        for (const [key, candles] of this.candleCache.entries()) {
          if (!key.startsWith(`${pair.symbol}::`)) continue;
          const tf = key.split('::')[1] as Timeframe;
          const stepSec = TIMEFRAME_SECONDS[tf];
          const barTime = Math.floor(nowSec / stepSec) * stepSec;
          const last = candles[candles.length - 1];
          if (!last) continue;

          const roundedMid = roundToPricePrecision(nextMid, pair.symbol);
          let updatedBar: Candle;

          if (barTime > last.time) {
            updatedBar = {
              time: barTime,
              open: last.close,
              high: Math.max(last.close, roundedMid),
              low: Math.min(last.close, roundedMid),
              close: roundedMid,
              volume: Math.floor(80 + this.rng() * 140),
            };
            candles.push(updatedBar);
          } else {
            updatedBar = {
              ...last,
              high: Math.max(last.high, roundedMid),
              low: Math.min(last.low, roundedMid),
              close: roundedMid,
              volume: last.volume + Math.floor(10 + this.rng() * 25),
            };
            candles[candles.length - 1] = updatedBar;
          }

          this.candleListeners.get(key)?.forEach((cb) => cb(updatedBar));
        }
      }

      const snapshot = { ...this.quotes };
      this.quoteListeners.forEach((cb) => cb(snapshot));
    }, 500);
  }

  async getHistoricalCandles(
    symbol: string,
    timeframe: Timeframe,
    count = 320
  ): Promise<Candle[]> {
    const key = `${symbol}::${timeframe}`;
    const existing = this.candleCache.get(key);
    if (existing && existing.length >= count) {
      return [...existing];
    }

    const pair = PAIR_MAP[symbol] ?? PAIR_MAP['EUR/USD'];
    const stepSec = TIMEFRAME_SECONDS[timeframe];
    const nowSec = Math.floor(Date.now() / 1000);
    const currentBarTime = Math.floor(nowSec / stepSec) * stepSec;
    const tfScale = Math.sqrt(stepSec / 3600);
    const barVol = pair.volatility * Math.max(0.45, tfScale);
    const rng = createRng(hashSeed(`${symbol}-${timeframe}`));

    const targetEndPrice = this.quotes[symbol]?.mid ?? pair.initialPrice;
    const closes: number[] = new Array(count);
    closes[count - 1] = targetEndPrice;

    let trendBias = (rng() - 0.5) * 0.2;
    for (let i = count - 2; i >= 0; i--) {
      if (i % 34 === 0) {
        trendBias = (rng() - 0.5) * 0.42;
      }
      const impulse = rng() < 0.06 ? (rng() - 0.5) * 2.8 : 0;
      const stepDelta = ((rng() - 0.5) * 1.45 + trendBias + impulse) * barVol;
      closes[i] = Math.max(pair.pipSize * 20, closes[i + 1] - stepDelta);
    }

    const candles: Candle[] = [];
    for (let i = 0; i < count; i++) {
      const time = currentBarTime - (count - 1 - i) * stepSec;
      const open =
        i === 0
          ? roundToPricePrecision(
              closes[0] - (rng() - 0.5) * barVol * 0.5,
              symbol
            )
          : candles[i - 1].close;
      const close = roundToPricePrecision(closes[i], symbol);
      const bodyMax = Math.max(open, close);
      const bodyMin = Math.min(open, close);
      const bodySize = Math.abs(close - open);
      const volWeight = 1 + Math.min(2.5, bodySize / Math.max(pair.pipSize, barVol));
      candles.push({
        time,
        open,
        high: roundToPricePrecision(bodyMax + rng() * barVol * 0.7, symbol),
        low: roundToPricePrecision(bodyMin - rng() * barVol * 0.7, symbol),
        close,
        volume: Math.floor((240 + rng() * 520) * volWeight),
      });
    }

    this.candleCache.set(key, candles);
    return [...candles];
  }

  subscribeQuotes(
    onQuote: (quotes: Record<string, QuoteTick>) => void
  ): () => void {
    this.quoteListeners.add(onQuote);
    onQuote({ ...this.quotes });
    return () => {
      this.quoteListeners.delete(onQuote);
    };
  }

  subscribeCandleUpdates(
    symbol: string,
    timeframe: Timeframe,
    onCandle: (candle: Candle) => void
  ): () => void {
    const key = `${symbol}::${timeframe}`;
    if (!this.candleListeners.has(key)) {
      this.candleListeners.set(key, new Set());
    }
    this.candleListeners.get(key)!.add(onCandle);
    return () => {
      this.candleListeners.get(key)?.delete(onCandle);
    };
  }

  getLatestQuotes(): Record<string, QuoteTick> {
    return { ...this.quotes };
  }

  disconnect(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

export const marketDataFeed: IMarketDataFeed = new MockWebSocketFeed();
