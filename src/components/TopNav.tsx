import React, { useEffect, useRef, useState } from 'react';
import { Activity, ChevronDown } from 'lucide-react';
import { FOREX_PAIRS, TIMEFRAMES } from '../data/pairs';
import { useTradingStore } from '../store/useTradingStore';
import type { IndicatorPreferences } from '../types/forex';
import { formatPrice } from '../utils/forexMath';

const INDICATOR_MENU_ITEMS: {
  key: keyof IndicatorPreferences;
  label: string;
  hint: string;
  dotColor: string;
}[] = [
  {
    key: 'ema',
    label: 'EMA 20 / 50',
    hint: 'Trend Moving Averages + S/R',
    dotColor: '#F59E0B',
  },
  {
    key: 'bollinger',
    label: 'Bollinger Bands',
    hint: '20-period, 2 SD Volatility Bands',
    dotColor: '#38BDF8',
  },
  {
    key: 'volumeProfile',
    label: 'Volume Profile (Right Edge)',
    hint: 'Visible Range Volume + POC Line',
    dotColor: '#2962FF',
  },
  {
    key: 'rsiMacdPane',
    label: 'RSI & MACD Sub-Pane',
    hint: 'RSI (14) + MACD (12, 26, 9)',
    dotColor: '#A855F7',
  },
];

export const TopNav: React.FC = () => {
  const {
    selectedSymbol,
    timeframe,
    indicatorPrefs,
    quotes,
    setSelectedSymbol,
    setTimeframe,
    toggleIndicatorPref,
    openGlossary,
  } = useTradingStore();

  const [indMenuOpen, setIndMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIndMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const activeQuote = quotes[selectedSymbol];
  const isUp = (activeQuote?.changePct ?? 0) >= 0;
  const activeCount = Object.values(indicatorPrefs).filter(Boolean).length;

  return (
    <header className="h-12 bg-[#131722] border-b border-[#2A2E39] px-4 flex items-center justify-between gap-3 select-none shrink-0 z-30">
      {/* Left: Brand + Pair Selector + Live Quote + Timeframes */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 pr-3 border-r border-[#2A2E39]">
          <div className="w-7 h-7 rounded bg-gradient-to-br from-[#089981] to-[#2962FF] flex items-center justify-center">
            <Activity className="w-4 h-4 text-white" />
          </div>
          <span className="hidden sm:inline text-xs font-bold tracking-wider text-white">
            FXEDGE
          </span>
        </div>

        <select
          aria-label="Select Forex Pair"
          value={selectedSymbol}
          onChange={(e) => setSelectedSymbol(e.target.value)}
          className="px-2.5 py-1.5 rounded bg-[#1E222D] hover:bg-[#262B38] border border-[#2A2E39] text-sm font-semibold text-white focus:outline-none focus:border-[#2962FF] cursor-pointer"
        >
          {FOREX_PAIRS.map((pair) => (
            <option key={pair.symbol} value={pair.symbol}>
              {pair.symbol}
            </option>
          ))}
        </select>

        {activeQuote && (
          <div className="hidden md:flex items-center gap-2.5 px-2.5 py-1 rounded bg-[#0B0E14] border border-[#2A2E39] font-mono-num text-xs">
            <span className="text-[#F23645] font-semibold">
              {formatPrice(activeQuote.bid, selectedSymbol)}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#1E222D] text-[10px] text-[#D1D4DC]">
              {activeQuote.spreadPips.toFixed(1)}p
            </span>
            <span className="text-[#089981] font-semibold">
              {formatPrice(activeQuote.ask, selectedSymbol)}
            </span>
            <span
              className={`text-[11px] pl-1.5 border-l border-[#2A2E39] ${
                isUp ? 'text-[#089981]' : 'text-[#F23645]'
              }`}
            >
              {isUp ? '+' : ''}
              {activeQuote.changePct.toFixed(2)}%
            </span>
          </div>
        )}

        <div className="flex items-center bg-[#0B0E14] p-0.5 rounded border border-[#2A2E39]">
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf.label;
            return (
              <button
                key={tf.label}
                type="button"
                onClick={() => setTimeframe(tf.label)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2962FF] text-white'
                    : 'text-[#787B86] hover:text-white hover:bg-[#1E222D]'
                }`}
              >
                {tf.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Indicators Dropdown + Thai Glossary Button */}
      <div className="flex items-center gap-2.5">
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setIndMenuOpen((o) => !o)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
              activeCount > 0
                ? 'bg-[#2962FF]/15 border-[#2962FF]/50 text-white'
                : 'bg-[#0B0E14] border-[#2A2E39] text-[#9CA3AF] hover:text-white'
            }`}
          >
            <span>📊 Indicators</span>
            <span className="px-1.5 py-0.2 rounded-full bg-[#1E222D] text-[10px] font-mono-num text-[#D1D4DC]">
              {activeCount}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#787B86]" />
          </button>

          {indMenuOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-72 bg-[#131722] border border-[#2A2E39] rounded-xl shadow-2xl overflow-hidden z-50">
              <div className="px-3.5 py-2 border-b border-[#2A2E39] text-[10.5px] font-bold uppercase tracking-wider text-[#787B86]">
                Chart Overlays & Sub-Panes
              </div>
              <div className="p-1.5 space-y-1">
                {INDICATOR_MENU_ITEMS.map((item) => {
                  const enabled = indicatorPrefs[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleIndicatorPref(item.key)}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1E222D] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.dotColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">
                            {item.label}
                          </div>
                          <div className="text-[10px] text-[#787B86] truncate">
                            {item.hint}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                          enabled
                            ? 'bg-[#089981] justify-end'
                            : 'bg-[#2A2E39] justify-start'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => openGlossary('', 'all')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1E222D] hover:bg-[#2962FF]/20 border border-[#2A2E39] hover:border-[#2962FF]/50 text-xs font-medium text-[#D1D4DC] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
        >
          <span>📖</span>
          <span>คำศัพท์</span>
          <span className="hidden sm:inline text-[#787B86]">(Glossary)</span>
        </button>
      </div>
    </header>
  );
};
