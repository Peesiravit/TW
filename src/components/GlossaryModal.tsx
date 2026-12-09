import React, { useEffect, useMemo, useRef } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  type GlossaryCategory,
} from '../data/glossary';
import { useTradingStore } from '../store/useTradingStore';

const CATEGORY_BADGE_LABELS: Record<
  Exclude<GlossaryCategory, 'all'>,
  string
> = {
  order_risk: 'Order & Risk',
  indicators: 'Indicators & Signals',
};

export const GlossaryModal: React.FC = () => {
  const {
    glossaryOpen,
    glossarySearchQuery,
    glossaryCategory,
    closeGlossary,
    setGlossarySearchQuery,
    setGlossaryCategory,
  } = useTradingStore();

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (glossaryOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [glossaryOpen]);

  useEffect(() => {
    if (!glossaryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeGlossary();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [glossaryOpen, closeGlossary]);

  const filteredEntries = useMemo(() => {
    const q = glossarySearchQuery.trim().toLowerCase();
    return GLOSSARY_ENTRIES.filter((entry) => {
      if (glossaryCategory !== 'all' && entry.category !== glossaryCategory) {
        return false;
      }
      if (!q) return true;
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.fullName.toLowerCase().includes(q) ||
        entry.thaiMeaning.toLowerCase().includes(q) ||
        entry.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [glossarySearchQuery, glossaryCategory]);

  if (!glossaryOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={closeGlossary}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[82vh] bg-[#131722] border border-[#2A2E39] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#2A2E39] flex items-center justify-between bg-[#0B0E14]/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#2962FF]/20 border border-[#2962FF]/40 flex items-center justify-center text-[#5B9AFF]">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                คำศัพท์และตัวย่อ Forex (Glossary)
              </h2>
              <p className="text-[11px] text-[#787B86]">
                คำอธิบายตัวย่อการคำนวณความเสี่ยง อินดิเคเตอร์ และสัญญาณบนกราฟ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeGlossary}
            className="p-1.5 rounded-lg text-[#787B86] hover:text-white hover:bg-[#1E222D] transition-colors"
            aria-label="Close Glossary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#2A2E39] space-y-3 bg-[#131722] shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#787B86] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={glossarySearchQuery}
              onChange={(e) => setGlossarySearchQuery(e.target.value)}
              placeholder='ค้นหาคำศัพท์ เช่น "SL", "Lot", "EMA", "แนวรับ"...'
              className="w-full pl-9 pr-9 py-2 rounded-lg bg-[#0B0E14] border border-[#2A2E39] text-xs text-white placeholder:text-[#505666] focus:outline-none focus:border-[#2962FF]"
            />
            {glossarySearchQuery && (
              <button
                type="button"
                onClick={() => setGlossarySearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#787B86] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {GLOSSARY_CATEGORIES.map((cat) => {
              const active = glossaryCategory === cat.id;
              const count =
                cat.id === 'all'
                  ? GLOSSARY_ENTRIES.length
                  : GLOSSARY_ENTRIES.filter((e) => e.category === cat.id)
                      .length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setGlossaryCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#2962FF] text-white border-[#2962FF]'
                      : 'bg-[#0B0E14] text-[#9CA3AF] border-[#2A2E39] hover:text-white hover:border-[#363A45]'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono-num ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#1E222D] text-[#787B86]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {filteredEntries.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-[#D1D4DC]">
                ไม่พบคำศัพท์ที่ตรงกับ "{glossarySearchQuery}"
              </p>
              <p className="text-xs text-[#787B86]">
                ลองค้นหาคำว่า SL, TP, R:R, Lot, Pip, EMA หรือ แนวรับ
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg bg-[#0B0E14] border border-[#2A2E39] p-3.5 space-y-2 relative overflow-hidden"
                >
                  <div
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{ backgroundColor: entry.accentColor }}
                  />
                  <div className="pl-1.5 flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="px-2 py-0.5 rounded text-xs font-bold font-mono-num bg-[#1E222D] border border-[#2A2E39]"
                        style={{ color: entry.accentColor }}
                      >
                        {entry.term}
                      </span>
                      <span className="text-xs font-semibold text-white">
                        {entry.fullName}
                      </span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-[#131722] border border-[#2A2E39] text-[10px] text-[#787B86] whitespace-nowrap shrink-0">
                      {CATEGORY_BADGE_LABELS[entry.category]}
                    </span>
                  </div>
                  <p className="pl-1.5 text-xs text-[#D1D4DC] leading-relaxed">
                    {entry.thaiMeaning}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
