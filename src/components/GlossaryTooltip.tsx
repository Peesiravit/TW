import React, { useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { lookupGlossaryTerm } from '../data/glossary';
import { useTradingStore } from '../store/useTradingStore';

interface GlossaryTooltipProps {
  termKey: string;
  children?: React.ReactNode;
  showIcon?: boolean;
  className?: string;
}

export const GlossaryTooltip: React.FC<GlossaryTooltipProps> = ({
  termKey,
  children,
  showIcon = true,
  className = '',
}) => {
  const entry = lookupGlossaryTerm(termKey);
  const openGlossary = useTradingStore((s) => s.openGlossary);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null
  );

  if (!entry) {
    return <span className={className}>{children ?? termKey}</span>;
  }

  const handleEnter = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipW = 264;
    const left = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - tooltipW - 12)
    );
    const placeBelow = rect.top < 140;
    const top = placeBelow ? rect.bottom + 6 : rect.top - 6;
    setCoords({ top, left });
  };

  return (
    <span
      ref={triggerRef}
      onMouseEnter={handleEnter}
      onMouseLeave={() => setCoords(null)}
      onClick={(e) => {
        e.stopPropagation();
        openGlossary(entry.term, 'all');
      }}
      className={`inline-flex items-center gap-1 cursor-help border-b border-dotted border-[#505666] hover:border-[#5B9AFF] transition-colors ${className}`}
    >
      {children}
      {showIcon && (
        <HelpCircle className="w-3 h-3 text-[#787B86] hover:text-[#5B9AFF] shrink-0" />
      )}

      {coords && (
        <div
          style={{
            position: 'fixed',
            left: `${coords.left}px`,
            top: `${coords.top}px`,
            transform: coords.top < 140 ? 'none' : 'translateY(-100%)',
          }}
          className="z-[70] w-[264px] p-2.5 rounded-lg bg-[#131722] border border-[#2A2E39] shadow-2xl pointer-events-none text-left normal-case tracking-normal"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span
              className="px-1.5 py-0.5 rounded bg-[#1E222D] font-mono-num text-[10px] font-bold"
              style={{ color: entry.accentColor }}
            >
              {entry.term}
            </span>
            <span className="text-[10px] text-[#787B86] truncate">
              {entry.fullName}
            </span>
          </div>
          <p className="text-[11px] text-[#D1D4DC] leading-relaxed font-normal">
            {entry.thaiMeaning}
          </p>
          <div className="mt-1.5 text-[9.5px] text-[#5B9AFF] font-medium">
            คลิกเพื่อเปิดดูในหน้าคำศัพท์ →
          </div>
        </div>
      )}
    </span>
  );
};
