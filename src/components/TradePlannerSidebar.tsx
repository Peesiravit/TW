import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RefreshCw,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { marketDataFeed } from '../services/marketDataService';
import { newsService } from '../services/newsService';
import { useTradingStore } from '../store/useTradingStore';
import type { OrderOutcome, RecommendedOrder } from '../types/forex';
import { calculateTradeMetrics, formatPrice } from '../utils/forexMath';
import {
  analyzeTechnicals,
  computeVolumeProfile,
  generateRecommendedOrders,
} from '../utils/technicalAnalysis';
import { GlossaryTooltip } from './GlossaryTooltip';

type HistoryFilter = 'all' | 'taken' | 'skipped';

export const TradePlannerSidebar: React.FC = () => {
  const {
    selectedSymbol,
    timeframe,
    accountBalance,
    riskPercent,
    rightTab,
    quotes,
    newsEvents,
    selectedNewsId,
    recommendedOrders,
    selectedOrderId,
    signalHistory,
    setAccountBalance,
    setRiskPercent,
    setRightTab,
    selectRecommendedOrder,
    actOnRecommendedOrder,
    updateHistoryOutcome,
    deleteHistoryItem,
    setSelectedNewsId,
    setRecommendedOrders,
  } = useTradingStore();

  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  const relevantNews = useMemo(
    () => newsService.getRelevantNewsForSymbol(selectedSymbol, newsEvents),
    [selectedSymbol, newsEvents]
  );

  const activeNewsIndex = useMemo(() => {
    if (relevantNews.length === 0) return -1;
    if (selectedNewsId) {
      const idx = relevantNews.findIndex((n) => n.id === selectedNewsId);
      if (idx !== -1) return idx;
    }
    return relevantNews.reduce((best, ev, i) => (ev.actual ? i : best), 0);
  }, [relevantNews, selectedNewsId]);

  const activeNewsAnalysis = useMemo(() => {
    if (activeNewsIndex < 0) return null;
    return newsService.analyzeNewsForPair(
      relevantNews[activeNewsIndex],
      selectedSymbol
    );
  }, [activeNewsIndex, relevantNews, selectedSymbol]);

  // Summary Stats for History Tab
  const historyStats = useMemo(() => {
    const closedAll = signalHistory.filter((h) => h.outcome !== 'Open');
    const winsAll = closedAll.filter((h) => h.outcome === 'Win');
    const signalWinRate =
      closedAll.length > 0 ? (winsAll.length / closedAll.length) * 100 : 0;

    // Realized P&L strictly from orders where user clicked "ตกลงลงออเดอร์นี้" (taken)
    const realizedPnl = signalHistory
      .filter((h) => h.userAction === 'taken' && h.outcome !== 'Open')
      .reduce((sum, h) => sum + h.pnlUsd, 0);

    const takenCount = signalHistory.filter(
      (h) => h.userAction === 'taken'
    ).length;

    return {
      signalWinRate,
      realizedPnl,
      takenCount,
      totalClosed: closedAll.length,
    };
  }, [signalHistory]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return signalHistory;
    return signalHistory.filter((h) => h.userAction === historyFilter);
  }, [signalHistory, historyFilter]);

  const handleRegenerateOrders = async () => {
    const candles = await marketDataFeed.getHistoricalCandles(
      selectedSymbol,
      timeframe,
      320
    );
    const ta = analyzeTechnicals(candles, selectedSymbol);
    const vp = computeVolumeProfile(candles.slice(-100));
    const q = quotes[selectedSymbol];
    const fresh = generateRecommendedOrders(
      candles,
      selectedSymbol,
      ta,
      vp,
      activeNewsAnalysis,
      q?.bid,
      q?.ask
    ).map((o) => ({
      ...o,
      id: `${o.id}-re-${Date.now().toString().slice(-4)}`,
    }));
    setRecommendedOrders(fresh);
  };

  const renderOrderMetrics = (order: RecommendedOrder) => {
    const spreadPips = quotes[order.symbol]?.spreadPips ?? 1.0;
    return calculateTradeMetrics(
      {
        symbol: order.symbol,
        direction: order.direction,
        accountBalance,
        riskPercent,
        entryPrice: order.entryPrice,
        stopLossPrice: order.stopLossPrice,
        takeProfitPrice: order.takeProfitPrice,
        spreadPips,
      },
      quotes
    );
  };

  return (
    <aside className="w-full lg:w-[350px] xl:w-[23%] xl:min-w-[330px] bg-[#131722] border-t lg:border-t-0 lg:border-l border-[#2A2E39] flex flex-col shrink-0 min-h-0">
      {/* 1. Compact Capital & Risk Bar (Persisted in localStorage) */}
      <div className="p-3 border-b border-[#2A2E39] bg-[#0B0E14]/50 space-y-2.5 shrink-0">
        <div className="grid grid-cols-2 gap-2">
          {/* Balance ($) */}
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] mb-1">
              Balance ($)
            </label>
            <div className="flex items-center rounded-md bg-[#0B0E14] border border-[#2A2E39] focus-within:border-[#2962FF] overflow-hidden">
              <button
                type="button"
                aria-label="Decrease balance"
                onClick={() => setAccountBalance(accountBalance - 500)}
                className="px-2 py-1.5 bg-[#1E222D]/60 hover:bg-[#2A2E39] text-[#D1D4DC] border-r border-[#2A2E39] cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={100}
                step={500}
                value={accountBalance}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) setAccountBalance(v);
                }}
                className="w-full min-w-0 px-1.5 py-1 bg-transparent text-center text-xs font-bold text-white font-mono-num focus:outline-none"
              />
              <button
                type="button"
                aria-label="Increase balance"
                onClick={() => setAccountBalance(accountBalance + 500)}
                className="px-2 py-1.5 bg-[#1E222D]/60 hover:bg-[#2A2E39] text-[#D1D4DC] border-l border-[#2A2E39] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Risk (%) */}
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#9CA3AF] mb-1">
              Risk (%)
            </label>
            <div className="flex items-center rounded-md bg-[#0B0E14] border border-[#2A2E39] focus-within:border-[#2962FF] overflow-hidden">
              <button
                type="button"
                aria-label="Decrease risk"
                onClick={() =>
                  setRiskPercent(Math.round((riskPercent - 0.25) * 100) / 100)
                }
                className="px-2 py-1.5 bg-[#1E222D]/60 hover:bg-[#2A2E39] text-[#D1D4DC] border-r border-[#2A2E39] cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={0.1}
                max={100}
                step={0.25}
                value={riskPercent}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) setRiskPercent(v);
                }}
                className="w-full min-w-0 px-1.5 py-1 bg-transparent text-center text-xs font-bold text-white font-mono-num focus:outline-none"
              />
              <button
                type="button"
                aria-label="Increase risk"
                onClick={() =>
                  setRiskPercent(Math.round((riskPercent + 0.25) * 100) / 100)
                }
                className="px-2 py-1.5 bg-[#1E222D]/60 hover:bg-[#2A2E39] text-[#D1D4DC] border-l border-[#2A2E39] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Compact AI News Signal Summary Banner */}
        {activeNewsAnalysis && (
          <div className="rounded-lg bg-[#0B0E14] border border-[#2A2E39] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3 h-3 text-[#F59E0B] shrink-0" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  AI News Signal
                </span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                    activeNewsAnalysis.verdict === 'BUY'
                      ? 'bg-[#089981]/20 text-[#10B981]'
                      : activeNewsAnalysis.verdict === 'SELL'
                      ? 'bg-[#F23645]/20 text-[#FF6B78]'
                      : 'bg-[#F59E0B]/20 text-[#FBBF24]'
                  }`}
                >
                  {activeNewsAnalysis.verdict}
                </span>
              </div>
              {relevantNews.length > 1 && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Previous news"
                    onClick={() => {
                      const prevIdx =
                        (activeNewsIndex - 1 + relevantNews.length) %
                        relevantNews.length;
                      setSelectedNewsId(relevantNews[prevIdx].id);
                    }}
                    className="p-0.5 rounded bg-[#1E222D] hover:bg-[#2A2E39] text-[#9CA3AF] hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <span className="text-[9.5px] font-mono-num text-[#787B86]">
                    {activeNewsIndex + 1}/{relevantNews.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next news"
                    onClick={() => {
                      const nextIdx =
                        (activeNewsIndex + 1) % relevantNews.length;
                      setSelectedNewsId(relevantNews[nextIdx].id);
                    }}
                    className="p-0.5 rounded bg-[#1E222D] hover:bg-[#2A2E39] text-[#9CA3AF] hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] font-semibold text-white gap-2">
              <span className="truncate">
                {activeNewsAnalysis.event.title} ·{' '}
                {activeNewsAnalysis.timeFormatted}
              </span>
              <span className="font-mono-num text-[10px] text-[#9CA3AF] shrink-0">
                {activeNewsAnalysis.comparisonValues}
              </span>
            </div>

            <p className="text-[10.5px] text-[#D1D4DC] leading-snug">
              {activeNewsAnalysis.thaiSummary}
            </p>
          </div>
        )}
      </div>

      {/* 2. 2-Tab Navigation */}
      <div className="grid grid-cols-2 border-b border-[#2A2E39] bg-[#0B0E14]/40 shrink-0">
        <button
          type="button"
          onClick={() => setRightTab('recommended')}
          className={`py-2.5 px-2 flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            rightTab === 'recommended'
              ? 'border-[#2962FF] text-white bg-[#131722]'
              : 'border-transparent text-[#787B86] hover:text-[#D1D4DC]'
          }`}
        >
          <span>🎯 ออเดอร์แนะนำ</span>
          <span className="px-1.5 py-0.2 rounded-full bg-[#1E222D] text-[10px] font-mono-num text-[#D1D4DC]">
            {recommendedOrders.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setRightTab('history')}
          className={`py-2.5 px-2 flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            rightTab === 'history'
              ? 'border-[#2962FF] text-white bg-[#131722]'
              : 'border-transparent text-[#787B86] hover:text-[#D1D4DC]'
          }`}
        >
          <span>📜 ประวัติทั้งหมด</span>
          <span className="px-1.5 py-0.2 rounded-full bg-[#1E222D] text-[10px] font-mono-num text-[#D1D4DC]">
            {signalHistory.length}
          </span>
        </button>
      </div>

      {/* 3. Tab Content */}
      <div className="flex-1 overflow-y-auto min-h-0 p-3 space-y-3">
        {rightTab === 'recommended' ? (
          recommendedOrders.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3 rounded-xl bg-[#0B0E14] border border-[#2A2E39]">
              <p className="text-xs font-medium text-[#D1D4DC]">
                ไม่มีออเดอร์แนะนำค้างอยู่สำหรับ {selectedSymbol}
              </p>
              <p className="text-[11px] text-[#787B86]">
                ออเดอร์ทั้งหมดถูกบันทึกลงในแท็บ "ประวัติทั้งหมด" แล้ว
              </p>
              <button
                type="button"
                onClick={handleRegenerateOrders}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>สร้างออเดอร์แนะนำใหม่</span>
              </button>
            </div>
          ) : (
            recommendedOrders.map((order) => {
              const isLong = order.direction === 'LONG';
              const isSelected = selectedOrderId === order.id;
              const calc = renderOrderMetrics(order);

              return (
                <div
                  key={order.id}
                  onClick={() => selectRecommendedOrder(order)}
                  className={`rounded-xl bg-[#0B0E14] border p-3 space-y-2.5 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#2962FF] ring-1 ring-[#2962FF]/40'
                      : 'border-[#2A2E39] hover:border-[#3A4050]'
                  }`}
                >
                  {/* Header: Direction + Pair + Type */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10.5px] ${
                            isLong
                              ? 'bg-[#089981]/20 text-[#10B981] border border-[#089981]/40'
                              : 'bg-[#F23645]/20 text-[#FF6B78] border border-[#F23645]/40'
                          }`}
                        >
                          {isLong ? 'BUY' : 'SELL'}
                        </span>
                        <span className="text-xs font-bold text-white">
                          {order.symbol}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-[#1E222D] text-[9.5px] font-mono-num text-[#9CA3AF]">
                          {order.orderType}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-[#2962FF]/15 text-[9.5px] font-mono-num font-bold text-[#5B9AFF]">
                          {order.confidenceScore}%
                        </span>
                      </div>
                      <div className="text-[11px] text-[#D1D4DC] leading-snug">
                        {order.reason}
                      </div>
                      {order.indicatorTags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {order.indicatorTags.map((tag, tIdx) => (
                            <span
                              key={`${order.id}-tag-${tIdx}`}
                              className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono-num font-semibold border ${
                                tag.tone === 'bull'
                                  ? 'bg-[#089981]/10 border-[#089981]/35 text-[#10B981]'
                                  : tag.tone === 'bear'
                                  ? 'bg-[#F23645]/10 border-[#F23645]/35 text-[#FF6B78]'
                                  : 'bg-[#131722] border-[#2A2E39] text-[#9CA3AF]'
                              }`}
                            >
                              {tag.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <span className="px-1.5 py-0.5 rounded bg-[#2962FF]/20 text-[#5B9AFF] text-[9.5px] font-semibold shrink-0">
                        On Chart
                      </span>
                    )}
                  </div>

                  {/* Levels & Risk Grid */}
                  <div className="grid grid-cols-3 gap-1.5 p-2 rounded-lg bg-[#131722] border border-[#2A2E39] font-mono-num text-[10.5px]">
                    <div>
                      <div className="text-[9.5px] text-[#787B86]">Entry</div>
                      <div className="font-bold text-white">
                        {formatPrice(order.entryPrice, order.symbol)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-[#F23645]">
                        <GlossaryTooltip termKey="SL" showIcon={false}>
                          SL
                        </GlossaryTooltip>
                      </div>
                      <div className="font-bold text-[#F23645]">
                        {formatPrice(order.stopLossPrice, order.symbol)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-[#089981]">
                        <GlossaryTooltip termKey="TP" showIcon={false}>
                          TP
                        </GlossaryTooltip>
                      </div>
                      <div className="font-bold text-[#089981]">
                        {formatPrice(order.takeProfitPrice, order.symbol)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono-num">
                    <div className="px-2 py-1 rounded bg-[#131722]/70 border border-[#2A2E39]/70">
                      <div className="text-[9px] text-[#787B86] font-sans">
                        <GlossaryTooltip termKey="LOT" showIcon={false}>
                          Auto Lot
                        </GlossaryTooltip>
                      </div>
                      <div className="font-bold text-white">
                        {calc.recommendedLots.toFixed(2)} L
                      </div>
                    </div>
                    <div className="px-2 py-1 rounded bg-[#131722]/70 border border-[#2A2E39]/70">
                      <div className="text-[9px] text-[#787B86] font-sans">
                        <GlossaryTooltip termKey="R:R" showIcon={false}>
                          R:R
                        </GlossaryTooltip>
                      </div>
                      <div className="font-bold text-[#5B9AFF]">
                        1:{calc.riskRewardRatio.toFixed(2)}
                      </div>
                    </div>
                    <div className="px-2 py-1 rounded bg-[#131722]/70 border border-[#2A2E39]/70">
                      <div className="text-[9px] text-[#787B86] font-sans">
                        Potential
                      </div>
                      <div className="font-bold text-[#089981]">
                        +${calc.potentialProfit.toFixed(0)}
                      </div>
                    </div>
                  </div>

                  {/* 2 Action Buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        actOnRecommendedOrder(order, 'taken');
                      }}
                      className="py-1.5 px-2 rounded-lg bg-[#089981] hover:bg-[#07826D] text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>✅</span>
                      <span>ตกลงลงออเดอร์นี้</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        actOnRecommendedOrder(order, 'skipped');
                      }}
                      className="py-1.5 px-2 rounded-lg bg-[#1E222D] hover:bg-[#2A2E39] border border-[#2A2E39] text-[#D1D4DC] text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <SkipForward className="w-3 h-3 text-[#9CA3AF]" />
                      <span>ไม่ได้ลงออเดอร์</span>
                    </button>
                  </div>
                </div>
              );
            })
          )
        ) : (
          /* Tab 2: Complete Signal History */
          <div className="space-y-3">
            {/* Summary Header */}
            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-[#0B0E14] border border-[#2A2E39]">
              <div>
                <div className="text-[10px] text-[#787B86]">
                  Signal Win Rate (ทั้งหมด)
                </div>
                <div
                  className={`text-base font-bold font-mono-num ${
                    historyStats.signalWinRate >= 50
                      ? 'text-[#089981]'
                      : 'text-[#F23645]'
                  }`}
                >
                  {historyStats.signalWinRate.toFixed(1)}%
                  <span className="text-[10px] font-normal text-[#787B86] ml-1">
                    ({historyStats.totalClosed})
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[#787B86]">
                  Realized P&L (ที่ลงจริง)
                </div>
                <div
                  className={`text-base font-bold font-mono-num ${
                    historyStats.realizedPnl >= 0
                      ? 'text-[#089981]'
                      : 'text-[#F23645]'
                  }`}
                >
                  {historyStats.realizedPnl >= 0 ? '+' : '-'}$
                  {Math.abs(historyStats.realizedPnl).toFixed(2)}
                </div>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1 bg-[#0B0E14] p-1 rounded-lg border border-[#2A2E39]">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'taken', label: 'เฉพาะที่ลงออเดอร์' },
                  { id: 'skipped', label: 'ไม่ได้ลง' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryFilter(f.id)}
                  className={`flex-1 py-1 px-1.5 rounded text-[10.5px] font-medium transition-colors cursor-pointer ${
                    historyFilter === f.id
                      ? 'bg-[#2962FF] text-white'
                      : 'text-[#787B86] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* History List */}
            {filteredHistory.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#787B86] rounded-xl bg-[#0B0E14] border border-[#2A2E39]">
                ยังไม่มีรายการในหมวดนี้
              </div>
            ) : (
              filteredHistory.map((item) => {
                const isLong = item.direction === 'LONG';
                const outcomeBadge =
                  item.outcome === 'Win'
                    ? '✅ สำเร็จ (Win)'
                    : item.outcome === 'Loss'
                    ? '❌ ขาดทุน (Loss)'
                    : '⏳ กำลังวิ่ง (Open)';
                const outcomeColor =
                  item.outcome === 'Win'
                    ? 'bg-[#089981]/15 text-[#10B981] border-[#089981]/40'
                    : item.outcome === 'Loss'
                    ? 'bg-[#F23645]/15 text-[#FF6B78] border-[#F23645]/40'
                    : 'bg-[#2962FF]/15 text-[#5B9AFF] border-[#2962FF]/40';

                const setOutcome = (next: OrderOutcome) =>
                  updateHistoryOutcome(item.id, next);

                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#0B0E14] border border-[#2A2E39] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                            isLong
                              ? 'bg-[#089981]/20 text-[#10B981]'
                              : 'bg-[#F23645]/20 text-[#FF6B78]'
                          }`}
                        >
                          {isLong ? 'BUY' : 'SELL'}
                        </span>
                        <span className="text-xs font-bold text-white">
                          {item.symbol}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold ${
                            item.userAction === 'taken'
                              ? 'bg-[#2962FF]/20 text-[#5B9AFF]'
                              : 'bg-[#1E222D] text-[#787B86]'
                          }`}
                        >
                          {item.userAction === 'taken' ? 'ลงออเดอร์' : 'ไม่ได้ลง'}
                        </span>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-full border text-[9.5px] font-semibold whitespace-nowrap ${outcomeColor}`}
                      >
                        {outcomeBadge}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#9CA3AF] leading-snug">
                      {item.reason}
                    </div>

                    <div className="grid grid-cols-4 gap-1 text-[10px] font-mono-num bg-[#131722] p-1.5 rounded border border-[#2A2E39]/70">
                      <div>
                        <span className="text-[#787B86] block text-[9px]">
                          Entry
                        </span>
                        <span className="text-white font-semibold">
                          {formatPrice(item.entryPrice, item.symbol)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#787B86] block text-[9px]">
                          SL
                        </span>
                        <span className="text-[#F23645] font-semibold">
                          {formatPrice(item.stopLossPrice, item.symbol)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#787B86] block text-[9px]">
                          TP
                        </span>
                        <span className="text-[#089981] font-semibold">
                          {formatPrice(item.takeProfitPrice, item.symbol)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[#787B86] block text-[9px]">
                          Lot / P&L
                        </span>
                        <span
                          className={`font-bold ${
                            item.userAction === 'skipped'
                              ? 'text-[#787B86]'
                              : item.pnlUsd > 0
                              ? 'text-[#089981]'
                              : item.pnlUsd < 0
                              ? 'text-[#F23645]'
                              : 'text-white'
                          }`}
                        >
                          {item.userAction === 'skipped'
                            ? `${item.lotSize.toFixed(2)}L`
                            : item.outcome === 'Open'
                            ? `${item.lotSize.toFixed(2)}L`
                            : `${item.pnlUsd >= 0 ? '+' : '-'}$${Math.abs(
                                item.pnlUsd
                              ).toFixed(0)}`}
                        </span>
                      </div>
                    </div>

                    {/* Manual Win / Loss Override Controls for Testing */}
                    <div className="flex items-center justify-between pt-0.5">
                      <div className="flex items-center gap-1">
                        <span className="text-[9.5px] text-[#787B86] mr-1">
                          Test:
                        </span>
                        <button
                          type="button"
                          onClick={() => setOutcome('Win')}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer ${
                            item.outcome === 'Win'
                              ? 'bg-[#089981] text-white'
                              : 'bg-[#1E222D] text-[#089981] hover:bg-[#089981]/20'
                          }`}
                        >
                          <Check className="w-2.5 h-2.5" />
                          Win
                        </button>
                        <button
                          type="button"
                          onClick={() => setOutcome('Loss')}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer ${
                            item.outcome === 'Loss'
                              ? 'bg-[#F23645] text-white'
                              : 'bg-[#1E222D] text-[#F23645] hover:bg-[#F23645]/20'
                          }`}
                        >
                          <X className="w-2.5 h-2.5" />
                          Loss
                        </button>
                        {item.outcome !== 'Open' && (
                          <button
                            type="button"
                            onClick={() => setOutcome('Open')}
                            className="px-1.5 py-0.5 rounded text-[10px] bg-[#1E222D] text-[#9CA3AF] hover:text-white cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-label="Delete history item"
                        onClick={() => deleteHistoryItem(item.id)}
                        className="p-1 rounded text-[#787B86] hover:text-[#F23645] hover:bg-[#F23645]/10 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
