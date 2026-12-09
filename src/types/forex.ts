export type Timeframe = 'M15' | 'H1' | 'H4' | 'D1';

export interface ForexPairMeta {
  symbol: string;
  base: string;
  quote: string;
  name: string;
  pipSize: number; // 0.0001 for standard, 0.01 for JPY & XAU/USD
  pipDecimals: number; // 4 for standard, 2 for JPY & XAU/USD
  priceDecimals: number; // 5 for standard, 3 for JPY, 2 for XAU/USD
  contractSize: number; // 100000 for FX, 100 for XAU/USD
  initialPrice: number;
  baseSpreadPips: number;
  volatility: number;
}

export interface Candle {
  time: number; // UTC unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface QuoteTick {
  symbol: string;
  bid: number;
  ask: number;
  mid: number;
  spreadPips: number;
  changePct: number;
  timestamp: number;
}

export interface TradePlan {
  symbol: string;
  direction: 'LONG' | 'SHORT';
  accountBalance: number;
  riskPercent: number;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  spreadPips: number;
}

export interface TradeCalculations {
  stopLossPips: number;
  takeProfitPips: number;
  pipValuePerLotUsd: number;
  recommendedLots: number;
  dollarRisk: number;
  potentialProfit: number;
  riskRewardRatio: number;
  breakEvenPrice: number;
  isValid: boolean;
  validationError?: string;
}

export type NewsImpact = 'High' | 'Medium';

export type AiNewsVerdict = 'BUY' | 'SELL' | 'WAIT';

export interface NewsEvent {
  id: string;
  title: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'JPY';
  impact: NewsImpact;
  timestamp: number; // UTC unix seconds
  actual?: string;
  forecast: string;
  previous: string;
  /** Positive means actual/forecast is bullish for the event's currency */
  currencyBias: 'bullish' | 'bearish' | 'neutral';
  thaiContext: {
    subject: string; // e.g., "ตัวเลขเงินเฟ้อสหรัฐฯ (Core CPI)"
    comparisonText: string; // e.g., "ต่ำกว่าคาด"
  };
}

export interface AiNewsAnalysis {
  event: NewsEvent;
  symbol: string;
  verdict: AiNewsVerdict;
  verdictLabel: string;
  thaiSummary: string;
  comparisonLabel: string;
  comparisonValues: string;
  timeFormatted: string;
}

export interface IndicatorTag {
  label: string;
  tone: 'bull' | 'bear' | 'neutral';
}

export interface IndicatorPreferences {
  ema: boolean;
  bollinger: boolean;
  volumeProfile: boolean;
  rsiMacdPane: boolean;
}

export interface RecommendedOrder {
  id: string;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  orderType: 'MARKET' | 'LIMIT';
  reason: string;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  atrPips: number;
  confidenceScore: number;
  indicatorTags: IndicatorTag[];
  createdAt: number;
}

export type UserOrderAction = 'taken' | 'skipped';

export type OrderOutcome = 'Open' | 'Win' | 'Loss';

export interface SignalHistoryItem {
  id: string;
  recommendedId: string;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  reason: string;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  lotSize: number;
  dollarRisk: number;
  potentialProfit: number;
  riskReward: number;
  userAction: UserOrderAction;
  outcome: OrderOutcome;
  pnlUsd: number;
  createdAt: number;
  closedAt?: number;
}
