import { PAIR_MAP } from '../data/pairs';
import type {
  ForexPairMeta,
  QuoteTick,
  TradeCalculations,
  TradePlan,
} from '../types/forex';

export function getPairMeta(symbol: string): ForexPairMeta {
  return PAIR_MAP[symbol] ?? PAIR_MAP['EUR/USD'];
}

export function formatPrice(
  price: number,
  symbol: string,
  usePipPrecision = false
): string {
  const meta = getPairMeta(symbol);
  const decimals = usePipPrecision ? meta.pipDecimals : meta.priceDecimals;
  return price.toFixed(decimals);
}

export function roundToPricePrecision(price: number, symbol: string): number {
  const meta = getPairMeta(symbol);
  const factor = Math.pow(10, meta.priceDecimals);
  return Math.round(price * factor) / factor;
}

export function priceDeltaToPips(delta: number, symbol: string): number {
  const meta = getPairMeta(symbol);
  return delta / meta.pipSize;
}

export function pipsToPriceDelta(pips: number, symbol: string): number {
  const meta = getPairMeta(symbol);
  return pips * meta.pipSize;
}

export function getPipValuePerStandardLotUsd(
  symbol: string,
  quotes: Record<string, QuoteTick>
): number {
  const meta = getPairMeta(symbol);
  const currentMid = quotes[symbol]?.mid ?? meta.initialPrice;

  if (meta.quote === 'USD') {
    return meta.contractSize * meta.pipSize;
  }

  if (meta.base === 'USD') {
    const safeMid = currentMid > 0 ? currentMid : meta.initialPrice;
    return (meta.contractSize * meta.pipSize) / safeMid;
  }

  return 10;
}

export function calculateTradeMetrics(
  plan: TradePlan,
  quotes: Record<string, QuoteTick>
): TradeCalculations {
  const meta = getPairMeta(plan.symbol);
  const pipSize = meta.pipSize;
  const isLong = plan.direction === 'LONG';

  const slDiff = isLong
    ? plan.entryPrice - plan.stopLossPrice
    : plan.stopLossPrice - plan.entryPrice;

  const tpDiff = isLong
    ? plan.takeProfitPrice - plan.entryPrice
    : plan.entryPrice - plan.takeProfitPrice;

  const stopLossPips = slDiff / pipSize;
  const takeProfitPips = tpDiff / pipSize;
  const pipValuePerLotUsd = getPipValuePerStandardLotUsd(plan.symbol, quotes);

  let validationError: string | undefined;
  if (!Number.isFinite(plan.accountBalance) || plan.accountBalance <= 0) {
    validationError = 'Account Balance must be greater than $0';
  } else if (
    !Number.isFinite(plan.riskPercent) ||
    plan.riskPercent <= 0 ||
    plan.riskPercent > 100
  ) {
    validationError = 'Risk (%) must be between 0.1% and 100%';
  } else if (!Number.isFinite(stopLossPips) || stopLossPips <= 0.1) {
    validationError = isLong
      ? 'Stop Loss must be below Entry for LONG'
      : 'Stop Loss must be above Entry for SHORT';
  } else if (!Number.isFinite(takeProfitPips) || takeProfitPips <= 0) {
    validationError = isLong
      ? 'Take Profit must be above Entry for LONG'
      : 'Take Profit must be below Entry for SHORT';
  }

  const targetRiskUsd = Math.max(0, (plan.accountBalance * plan.riskPercent) / 100);
  const rawLots =
    pipValuePerLotUsd > 0 && stopLossPips > 0.1
      ? targetRiskUsd / (stopLossPips * pipValuePerLotUsd)
      : 0;

  const recommendedLots =
    rawLots > 0 && !validationError
      ? Math.max(0.01, Math.round(rawLots * 100) / 100)
      : 0;

  const dollarRisk = validationError
    ? 0
    : recommendedLots * stopLossPips * pipValuePerLotUsd;
  const netTpPips = Math.max(0, takeProfitPips - Math.max(0, plan.spreadPips));
  const potentialProfit = validationError
    ? 0
    : recommendedLots * netTpPips * pipValuePerLotUsd;
  const riskRewardRatio =
    !validationError && stopLossPips > 0 ? takeProfitPips / stopLossPips : 0;

  const spreadDelta = Math.max(0, plan.spreadPips) * pipSize;
  const breakEvenPrice = roundToPricePrecision(
    isLong ? plan.entryPrice + spreadDelta : plan.entryPrice - spreadDelta,
    plan.symbol
  );

  return {
    stopLossPips: Math.max(0, stopLossPips),
    takeProfitPips: Math.max(0, takeProfitPips),
    pipValuePerLotUsd,
    recommendedLots,
    dollarRisk,
    potentialProfit,
    riskRewardRatio,
    breakEvenPrice,
    isValid: !validationError,
    validationError,
  };
}
