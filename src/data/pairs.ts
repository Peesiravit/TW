import type { ForexPairMeta, Timeframe } from '../types/forex';

export const FOREX_PAIRS: ForexPairMeta[] = [
  {
    symbol: 'EUR/USD',
    base: 'EUR',
    quote: 'USD',
    name: 'Euro / US Dollar',
    pipSize: 0.0001,
    pipDecimals: 4,
    priceDecimals: 5,
    contractSize: 100000,
    initialPrice: 1.0846,
    baseSpreadPips: 0.8,
    volatility: 0.00075,
  },
  {
    symbol: 'GBP/USD',
    base: 'GBP',
    quote: 'USD',
    name: 'British Pound / US Dollar',
    pipSize: 0.0001,
    pipDecimals: 4,
    priceDecimals: 5,
    contractSize: 100000,
    initialPrice: 1.2684,
    baseSpreadPips: 1.1,
    volatility: 0.00095,
  },
  {
    symbol: 'USD/JPY',
    base: 'USD',
    quote: 'JPY',
    name: 'US Dollar / Japanese Yen',
    pipSize: 0.01,
    pipDecimals: 2,
    priceDecimals: 3,
    contractSize: 100000,
    initialPrice: 151.62,
    baseSpreadPips: 1.0,
    volatility: 0.11,
  },
  {
    symbol: 'XAU/USD',
    base: 'XAU',
    quote: 'USD',
    name: 'Gold Spot / US Dollar',
    pipSize: 0.01,
    pipDecimals: 2,
    priceDecimals: 2,
    contractSize: 100,
    initialPrice: 2648.5,
    baseSpreadPips: 18.0,
    volatility: 2.35,
  },
];

export const PAIR_MAP: Record<string, ForexPairMeta> = Object.fromEntries(
  FOREX_PAIRS.map((p) => [p.symbol, p])
);

export const TIMEFRAMES: { label: Timeframe; seconds: number }[] = [
  { label: 'M15', seconds: 900 },
  { label: 'H1', seconds: 3600 },
  { label: 'H4', seconds: 14400 },
  { label: 'D1', seconds: 86400 },
];

export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  M15: 900,
  H1: 3600,
  H4: 14400,
  D1: 86400,
};
