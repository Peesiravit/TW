import { create } from 'zustand';
import type { GlossaryCategory } from '../data/glossary';
import { PAIR_MAP } from '../data/pairs';
import { marketDataFeed } from '../services/marketDataService';
import { newsService } from '../services/newsService';
import type {
  IndicatorPreferences,
  NewsEvent,
  OrderOutcome,
  QuoteTick,
  RecommendedOrder,
  SignalHistoryItem,
  Timeframe,
  TradePlan,
  UserOrderAction,
} from '../types/forex';
import {
  calculateTradeMetrics,
  pipsToPriceDelta,
  roundToPricePrecision,
} from '../utils/forexMath';
import type { SimpleSignal } from '../utils/technicalAnalysis';

const SETTINGS_STORAGE_KEY = 'fxedge_account_settings_v1';
const HISTORY_STORAGE_KEY = 'fxedge_signal_history_v1';
const INDICATOR_PREFS_KEY = 'fxedge_indicator_prefs_v1';

const DEFAULT_INDICATOR_PREFS: IndicatorPreferences = {
  ema: true,
  bollinger: true,
  volumeProfile: true,
  rsiMacdPane: false,
};

function loadIndicatorPrefs(): IndicatorPreferences {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(INDICATOR_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ema: typeof parsed.ema === 'boolean' ? parsed.ema : true,
          bollinger:
            typeof parsed.bollinger === 'boolean' ? parsed.bollinger : true,
          volumeProfile:
            typeof parsed.volumeProfile === 'boolean'
              ? parsed.volumeProfile
              : true,
          rsiMacdPane:
            typeof parsed.rsiMacdPane === 'boolean'
              ? parsed.rsiMacdPane
              : false,
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_INDICATOR_PREFS };
}

function saveIndicatorPrefs(prefs: IndicatorPreferences) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(INDICATOR_PREFS_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Ignore storage write errors
  }
}

export type RightSidebarTab = 'recommended' | 'history';

function loadAccountSettings(): {
  accountBalance: number;
  riskPercent: number;
} {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          typeof parsed.accountBalance === 'number' &&
          parsed.accountBalance > 0 &&
          typeof parsed.riskPercent === 'number' &&
          parsed.riskPercent > 0
        ) {
          return {
            accountBalance: parsed.accountBalance,
            riskPercent: parsed.riskPercent,
          };
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return { accountBalance: 10000, riskPercent: 1.0 };
}

function saveAccountSettings(accountBalance: number, riskPercent: number) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({ accountBalance, riskPercent })
      );
    }
  } catch {
    // Ignore storage write errors
  }
}

function createSeedHistory(nowSec: number): SignalHistoryItem[] {
  return [
    {
      id: 'hist-seed-1',
      recommendedId: 'seed-eurusd-1',
      symbol: 'EUR/USD',
      direction: 'LONG',
      reason: 'EMA 20 Reclaim + Support Bounce',
      entryPrice: 1.0812,
      stopLossPrice: 1.0792,
      takeProfitPrice: 1.0862,
      lotSize: 0.5,
      dollarRisk: 100.0,
      potentialProfit: 246.0,
      riskReward: 2.5,
      userAction: 'taken',
      outcome: 'Win',
      pnlUsd: 246.0,
      createdAt: nowSec - 3600 * 18,
      closedAt: nowSec - 3600 * 11,
    },
    {
      id: 'hist-seed-2',
      recommendedId: 'seed-gbpusd-2',
      symbol: 'GBP/USD',
      direction: 'SHORT',
      reason: 'Key Resistance Rejection + EMA 50',
      entryPrice: 1.2725,
      stopLossPrice: 1.2745,
      takeProfitPrice: 1.2675,
      lotSize: 0.5,
      dollarRisk: 100.0,
      potentialProfit: 244.5,
      riskReward: 2.5,
      userAction: 'skipped',
      outcome: 'Win',
      pnlUsd: 0,
      createdAt: nowSec - 3600 * 10,
      closedAt: nowSec - 3600 * 4,
    },
    {
      id: 'hist-seed-3',
      recommendedId: 'seed-usdjpy-3',
      symbol: 'USD/JPY',
      direction: 'LONG',
      reason: 'AI News Pullback + EMA 20 Support',
      entryPrice: 151.55,
      stopLossPrice: 151.3,
      takeProfitPrice: 152.18,
      lotSize: 0.61,
      dollarRisk: 100.5,
      potentialProfit: 249.0,
      riskReward: 2.52,
      userAction: 'taken',
      outcome: 'Open',
      pnlUsd: 0,
      createdAt: nowSec - 3600 * 2,
    },
  ];
}

function loadSignalHistory(nowSec: number): SignalHistoryItem[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return createSeedHistory(nowSec);
}

function saveSignalHistory(history: SignalHistoryItem[]) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    }
  } catch {
    // Ignore storage write errors
  }
}

interface TradingState {
  selectedSymbol: string;
  timeframe: Timeframe;
  indicatorPrefs: IndicatorPreferences;

  accountBalance: number;
  riskPercent: number;
  rightTab: RightSidebarTab;

  quotes: Record<string, QuoteTick>;
  newsEvents: NewsEvent[];
  selectedNewsId: string | null;

  tradePlan: TradePlan;
  recommendedOrders: RecommendedOrder[];
  selectedOrderId: string | null;
  activeSignalId: string | null;
  signalHistory: SignalHistoryItem[];

  glossaryOpen: boolean;
  glossarySearchQuery: string;
  glossaryCategory: GlossaryCategory;

  setSelectedSymbol: (symbol: string) => void;
  setTimeframe: (tf: Timeframe) => void;
  toggleIndicatorPref: (key: keyof IndicatorPreferences) => void;
  setRightTab: (tab: RightSidebarTab) => void;
  setAccountBalance: (balance: number) => void;
  setRiskPercent: (riskPercent: number) => void;

  updateQuotes: (quotes: Record<string, QuoteTick>) => void;
  setRecommendedOrders: (orders: RecommendedOrder[]) => void;
  selectRecommendedOrder: (order: RecommendedOrder) => void;
  actOnRecommendedOrder: (
    order: RecommendedOrder,
    userAction: UserOrderAction
  ) => void;
  applySignalToPlanner: (symbol: string, signal: SimpleSignal) => void;
  updateHistoryOutcome: (id: string, outcome: OrderOutcome) => void;
  deleteHistoryItem: (id: string) => void;
  setSelectedNewsId: (id: string | null) => void;

  openGlossary: (initialQuery?: string, category?: GlossaryCategory) => void;
  closeGlossary: () => void;
  setGlossarySearchQuery: (query: string) => void;
  setGlossaryCategory: (category: GlossaryCategory) => void;
}

function buildDefaultPlan(
  symbol: string,
  quotes: Record<string, QuoteTick>,
  accountBalance: number,
  riskPercent: number
): TradePlan {
  const meta = PAIR_MAP[symbol] ?? PAIR_MAP['EUR/USD'];
  const q = quotes[symbol];
  const entry = roundToPricePrecision(q?.mid ?? meta.initialPrice, symbol);
  const slPips = symbol === 'XAU/USD' ? 350 : 20;
  const tpPips = symbol === 'XAU/USD' ? 875 : 50;

  return {
    symbol,
    direction: 'LONG',
    accountBalance,
    riskPercent,
    entryPrice: entry,
    stopLossPrice: roundToPricePrecision(
      entry - pipsToPriceDelta(slPips, symbol),
      symbol
    ),
    takeProfitPrice: roundToPricePrecision(
      entry + pipsToPriceDelta(tpPips, symbol),
      symbol
    ),
    spreadPips: q?.spreadPips ?? meta.baseSpreadPips,
  };
}

const initialNowSec = Math.floor(Date.now() / 1000);
const initialQuotes = marketDataFeed.getLatestQuotes();
const initialNews = newsService.getNewsEvents(initialNowSec);
const initialSettings = loadAccountSettings();
const initialHistory = loadSignalHistory(initialNowSec);
const initialIndicatorPrefs = loadIndicatorPrefs();

export const useTradingStore = create<TradingState>((set) => ({
  selectedSymbol: 'EUR/USD',
  timeframe: 'H1',
  indicatorPrefs: initialIndicatorPrefs,

  accountBalance: initialSettings.accountBalance,
  riskPercent: initialSettings.riskPercent,
  rightTab: 'recommended',

  quotes: initialQuotes,
  newsEvents: initialNews,
  selectedNewsId: null,

  tradePlan: buildDefaultPlan(
    'EUR/USD',
    initialQuotes,
    initialSettings.accountBalance,
    initialSettings.riskPercent
  ),
  recommendedOrders: [],
  selectedOrderId: null,
  activeSignalId: null,
  signalHistory: initialHistory,

  glossaryOpen: false,
  glossarySearchQuery: '',
  glossaryCategory: 'all',

  setSelectedSymbol: (symbol) =>
    set((state) => ({
      selectedSymbol: symbol,
      activeSignalId: null,
      selectedNewsId: null,
      selectedOrderId: null,
      tradePlan: buildDefaultPlan(
        symbol,
        state.quotes,
        state.accountBalance,
        state.riskPercent
      ),
    })),

  setTimeframe: (timeframe) =>
    set({ timeframe, activeSignalId: null, selectedOrderId: null }),

  toggleIndicatorPref: (key) =>
    set((state) => {
      const next: IndicatorPreferences = {
        ...state.indicatorPrefs,
        [key]: !state.indicatorPrefs[key],
      };
      saveIndicatorPrefs(next);
      return { indicatorPrefs: next };
    }),

  setRightTab: (rightTab) => set({ rightTab }),

  setAccountBalance: (accountBalance) =>
    set((state) => {
      const safeBal = Math.max(100, accountBalance);
      saveAccountSettings(safeBal, state.riskPercent);
      return {
        accountBalance: safeBal,
        tradePlan: { ...state.tradePlan, accountBalance: safeBal },
      };
    }),

  setRiskPercent: (riskPercent) =>
    set((state) => {
      const safeRisk = Math.max(0.1, Math.min(100, riskPercent));
      saveAccountSettings(state.accountBalance, safeRisk);
      return {
        riskPercent: safeRisk,
        tradePlan: { ...state.tradePlan, riskPercent: safeRisk },
      };
    }),

  updateQuotes: (quotes) =>
    set((state) => {
      const nowSec = Math.floor(Date.now() / 1000);
      let historyChanged = false;

      // Live outcome tracking for Open history items against incoming ticks
      const nextHistory = state.signalHistory.map((item) => {
        if (item.outcome !== 'Open') return item;
        const q = quotes[item.symbol];
        if (!q) return item;

        const isLong = item.direction === 'LONG';
        const hitTp = isLong
          ? q.bid >= item.takeProfitPrice
          : q.ask <= item.takeProfitPrice;
        const hitSl = isLong
          ? q.bid <= item.stopLossPrice
          : q.ask >= item.stopLossPrice;

        if (!hitTp && !hitSl) return item;
        historyChanged = true;
        const nextOutcome: OrderOutcome = hitTp ? 'Win' : 'Loss';
        const pnlUsd =
          item.userAction === 'taken'
            ? hitTp
              ? Math.round(item.potentialProfit * 100) / 100
              : -Math.round(item.dollarRisk * 100) / 100
            : 0;

        return {
          ...item,
          outcome: nextOutcome,
          pnlUsd,
          closedAt: nowSec,
        };
      });

      if (historyChanged) {
        saveSignalHistory(nextHistory);
      }

      return {
        quotes,
        signalHistory: historyChanged ? nextHistory : state.signalHistory,
        tradePlan: {
          ...state.tradePlan,
          spreadPips:
            quotes[state.tradePlan.symbol]?.spreadPips ??
            state.tradePlan.spreadPips,
        },
      };
    }),

  setRecommendedOrders: (orders) =>
    set((state) => {
      const actedIds = new Set(
        state.signalHistory.map((h) => h.recommendedId)
      );
      const available = orders.filter((o) => !actedIds.has(o.id));
      const stillSelected = available.find(
        (o) => o.id === state.selectedOrderId
      );
      const nextSelected = stillSelected ?? available[0] ?? null;

      return {
        recommendedOrders: available,
        selectedOrderId: nextSelected?.id ?? null,
        tradePlan:
          nextSelected && !state.activeSignalId
            ? {
                ...state.tradePlan,
                symbol: nextSelected.symbol,
                direction: nextSelected.direction,
                entryPrice: nextSelected.entryPrice,
                stopLossPrice: nextSelected.stopLossPrice,
                takeProfitPrice: nextSelected.takeProfitPrice,
              }
            : state.tradePlan,
      };
    }),

  selectRecommendedOrder: (order) =>
    set((state) => ({
      selectedOrderId: order.id,
      activeSignalId: null,
      tradePlan: {
        ...state.tradePlan,
        symbol: order.symbol,
        direction: order.direction,
        entryPrice: order.entryPrice,
        stopLossPrice: order.stopLossPrice,
        takeProfitPrice: order.takeProfitPrice,
      },
    })),

  actOnRecommendedOrder: (order, userAction) =>
    set((state) => {
      const spreadPips =
        state.quotes[order.symbol]?.spreadPips ??
        PAIR_MAP[order.symbol]?.baseSpreadPips ??
        1.0;

      const calc = calculateTradeMetrics(
        {
          symbol: order.symbol,
          direction: order.direction,
          accountBalance: state.accountBalance,
          riskPercent: state.riskPercent,
          entryPrice: order.entryPrice,
          stopLossPrice: order.stopLossPrice,
          takeProfitPrice: order.takeProfitPrice,
          spreadPips,
        },
        state.quotes
      );

      const newEntry: SignalHistoryItem = {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recommendedId: order.id,
        symbol: order.symbol,
        direction: order.direction,
        reason: order.reason,
        entryPrice: order.entryPrice,
        stopLossPrice: order.stopLossPrice,
        takeProfitPrice: order.takeProfitPrice,
        lotSize: calc.recommendedLots,
        dollarRisk: Math.round(calc.dollarRisk * 100) / 100,
        potentialProfit: Math.round(calc.potentialProfit * 100) / 100,
        riskReward: Math.round(calc.riskRewardRatio * 100) / 100,
        userAction,
        outcome: 'Open',
        pnlUsd: 0,
        createdAt: Math.floor(Date.now() / 1000),
      };

      const nextHistory = [newEntry, ...state.signalHistory];
      saveSignalHistory(nextHistory);

      const remaining = state.recommendedOrders.filter(
        (o) => o.id !== order.id
      );
      const nextSelected =
        state.selectedOrderId === order.id
          ? remaining[0] ?? null
          : state.recommendedOrders.find((o) => o.id === state.selectedOrderId) ??
            null;

      return {
        signalHistory: nextHistory,
        recommendedOrders: remaining,
        selectedOrderId: nextSelected?.id ?? null,
        tradePlan: nextSelected
          ? {
              ...state.tradePlan,
              symbol: nextSelected.symbol,
              direction: nextSelected.direction,
              entryPrice: nextSelected.entryPrice,
              stopLossPrice: nextSelected.stopLossPrice,
              takeProfitPrice: nextSelected.takeProfitPrice,
            }
          : state.tradePlan,
      };
    }),

  applySignalToPlanner: (symbol, signal) =>
    set((state) => ({
      activeSignalId: signal.id,
      selectedOrderId: null,
      tradePlan: {
        ...state.tradePlan,
        symbol,
        direction: signal.direction,
        entryPrice: signal.entryPrice,
        stopLossPrice: signal.stopLossPrice,
        takeProfitPrice: signal.takeProfitPrice,
      },
    })),

  updateHistoryOutcome: (id, outcome) =>
    set((state) => {
      const nowSec = Math.floor(Date.now() / 1000);
      const nextHistory = state.signalHistory.map((item) => {
        if (item.id !== id) return item;
        const pnlUsd =
          item.userAction === 'taken'
            ? outcome === 'Win'
              ? Math.round(item.potentialProfit * 100) / 100
              : outcome === 'Loss'
              ? -Math.round(item.dollarRisk * 100) / 100
              : 0
            : 0;
        return {
          ...item,
          outcome,
          pnlUsd,
          closedAt: outcome === 'Open' ? undefined : nowSec,
        };
      });
      saveSignalHistory(nextHistory);
      return { signalHistory: nextHistory };
    }),

  deleteHistoryItem: (id) =>
    set((state) => {
      const nextHistory = state.signalHistory.filter((h) => h.id !== id);
      saveSignalHistory(nextHistory);
      return { signalHistory: nextHistory };
    }),

  setSelectedNewsId: (selectedNewsId) => set({ selectedNewsId }),

  openGlossary: (initialQuery = '', category = 'all') =>
    set({
      glossaryOpen: true,
      glossarySearchQuery: initialQuery,
      glossaryCategory: category,
    }),
  closeGlossary: () => set({ glossaryOpen: false }),
  setGlossarySearchQuery: (glossarySearchQuery) => set({ glossarySearchQuery }),
  setGlossaryCategory: (glossaryCategory) => set({ glossaryCategory }),
}));
