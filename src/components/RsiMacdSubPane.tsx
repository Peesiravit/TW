import React, { useEffect, useRef } from 'react';
import {
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type Logical,
  type Time,
} from 'lightweight-charts';
import { X } from 'lucide-react';
import type { MacdPoint, SeriesPoint } from '../utils/technicalAnalysis';

interface RsiMacdSubPaneProps {
  rsiData: SeriesPoint[];
  macdData: MacdPoint[];
  atrPips: number;
  visibleRange: { from: number; to: number } | null;
  onSyncRange: (range: { from: number; to: number }) => void;
  onClose: () => void;
}

export const RsiMacdSubPane: React.FC<RsiMacdSubPaneProps> = ({
  rsiData,
  macdData,
  atrPips,
  visibleRange,
  onSyncRange,
  onClose,
}) => {
  const rsiContainerRef = useRef<HTMLDivElement>(null);
  const macdContainerRef = useRef<HTMLDivElement>(null);

  const rsiChartRef = useRef<IChartApi | null>(null);
  const macdChartRef = useRef<IChartApi | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdHistRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const macdLineRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdSigRef = useRef<ISeriesApi<'Line'> | null>(null);
  const isApplyingSyncRef = useRef(false);
  const onSyncRangeRef = useRef(onSyncRange);

  useEffect(() => {
    onSyncRangeRef.current = onSyncRange;
  }, [onSyncRange]);

  useEffect(() => {
    const rsiEl = rsiContainerRef.current;
    const macdEl = macdContainerRef.current;
    if (!rsiEl || !macdEl) return;

    const commonOpts = {
      layout: {
        background: { type: ColorType.Solid, color: '#0B0E14' },
        textColor: '#787B86',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.25)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.25)' },
      },
      rightPriceScale: {
        borderColor: '#2A2E39',
        minimumWidth: 68,
      },
      crosshair: {
        vertLine: { color: '#505666', width: 1 as const, style: LineStyle.Dashed },
        horzLine: { visible: false, labelVisible: false },
      },
    };

    const rsiChart = createChart(rsiEl, {
      ...commonOpts,
      timeScale: {
        borderColor: '#2A2E39',
        visible: false,
      },
    });

    const macdChart = createChart(macdEl, {
      ...commonOpts,
      timeScale: {
        borderColor: '#2A2E39',
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const rsiSeries = rsiChart.addSeries(LineSeries, {
      color: '#A855F7',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
    });
    rsiSeries.createPriceLine({
      price: 70,
      color: 'rgba(242, 54, 69, 0.5)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '70',
    });
    rsiSeries.createPriceLine({
      price: 30,
      color: 'rgba(8, 153, 129, 0.5)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '30',
    });

    const macdHist = macdChart.addSeries(HistogramSeries, {
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdLine = macdChart.addSeries(LineSeries, {
      color: '#2962FF',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const macdSig = macdChart.addSeries(LineSeries, {
      color: '#F59E0B',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    rsiChartRef.current = rsiChart;
    macdChartRef.current = macdChart;
    rsiSeriesRef.current = rsiSeries;
    macdHistRef.current = macdHist;
    macdLineRef.current = macdLine;
    macdSigRef.current = macdSig;

    const handleRsiRange = (r: { from: number; to: number } | null) => {
      if (!r || isApplyingSyncRef.current) return;
      onSyncRangeRef.current({ from: Number(r.from), to: Number(r.to) });
    };
    const handleMacdRange = (r: { from: number; to: number } | null) => {
      if (!r || isApplyingSyncRef.current) return;
      onSyncRangeRef.current({ from: Number(r.from), to: Number(r.to) });
    };

    rsiChart.timeScale().subscribeVisibleLogicalRangeChange(handleRsiRange);
    macdChart.timeScale().subscribeVisibleLogicalRangeChange(handleMacdRange);

    const ro = new ResizeObserver(() => {
      if (rsiEl.clientWidth > 0 && rsiEl.clientHeight > 0) {
        rsiChart.applyOptions({
          width: rsiEl.clientWidth,
          height: rsiEl.clientHeight,
        });
      }
      if (macdEl.clientWidth > 0 && macdEl.clientHeight > 0) {
        macdChart.applyOptions({
          width: macdEl.clientWidth,
          height: macdEl.clientHeight,
        });
      }
    });
    ro.observe(rsiEl);
    ro.observe(macdEl);

    return () => {
      ro.disconnect();
      rsiChart.timeScale().unsubscribeVisibleLogicalRangeChange(handleRsiRange);
      macdChart.timeScale().unsubscribeVisibleLogicalRangeChange(handleMacdRange);
      rsiChart.remove();
      macdChart.remove();
      rsiChartRef.current = null;
      macdChartRef.current = null;
      rsiSeriesRef.current = null;
      macdHistRef.current = null;
      macdLineRef.current = null;
      macdSigRef.current = null;
    };
  }, []);

  // Populate RSI & MACD data
  useEffect(() => {
    if (rsiData.length > 0 && rsiSeriesRef.current) {
      rsiSeriesRef.current.setData(
        rsiData.map((p) => ({ time: p.time as Time, value: p.value }))
      );
    }
    if (macdData.length > 0 && macdHistRef.current && macdLineRef.current && macdSigRef.current) {
      macdHistRef.current.setData(
        macdData.map((p) => ({
          time: p.time as Time,
          value: p.histogram,
          color: p.histogram >= 0 ? 'rgba(8, 153, 129, 0.55)' : 'rgba(242, 54, 69, 0.55)',
        }))
      );
      macdLineRef.current.setData(
        macdData.map((p) => ({ time: p.time as Time, value: p.macd }))
      );
      macdSigRef.current.setData(
        macdData.map((p) => ({ time: p.time as Time, value: p.signal }))
      );
    }
  }, [rsiData, macdData]);

  // Sync visible logical range from main chart
  useEffect(() => {
    if (!visibleRange) return;
    isApplyingSyncRef.current = true;
    try {
      const range = {
        from: visibleRange.from as Logical,
        to: visibleRange.to as Logical,
      };
      rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
      macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
    } finally {
      isApplyingSyncRef.current = false;
    }
  }, [visibleRange]);

  const latestRsi = rsiData[rsiData.length - 1]?.value ?? 50;
  const latestMacd = macdData[macdData.length - 1];

  return (
    <div className="h-[176px] border-t border-[#2A2E39] bg-[#0B0E14] flex flex-col shrink-0 select-none">
      <div className="h-6 px-3 bg-[#131722] border-b border-[#2A2E39] flex items-center justify-between text-[10.5px] font-mono-num shrink-0">
        <div className="flex items-center gap-4">
          <span>
            <span className="text-[#A855F7] font-semibold mr-1">RSI (14)</span>
            <span
              className={
                latestRsi > 70
                  ? 'text-[#F23645] font-bold'
                  : latestRsi < 30
                  ? 'text-[#089981] font-bold'
                  : 'text-white'
              }
            >
              {latestRsi.toFixed(1)}
            </span>
          </span>
          {latestMacd && (
            <span className="hidden sm:inline">
              <span className="text-[#2962FF] font-semibold mr-1">
                MACD (12,26,9)
              </span>
              <span className="text-[#D1D4DC]">
                {latestMacd.macd.toFixed(5)}
              </span>
              <span className="text-[#F59E0B] ml-2">
                Sig {latestMacd.signal.toFixed(5)}
              </span>
            </span>
          )}
          <span className="text-[#10B981]">
            ATR(14): <strong>{atrPips.toFixed(1)}p</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Collapse RSI & MACD Sub-Pane"
          className="text-[#787B86] hover:text-white p-0.5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 flex flex-col min-h-0">
        <div ref={rsiContainerRef} className="h-[68px] w-full border-b border-[#2A2E39]/60" />
        <div ref={macdContainerRef} className="flex-1 w-full min-h-0" />
      </div>
    </div>
  );
};
