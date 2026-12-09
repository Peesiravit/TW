import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Logical,
  type Time,
} from 'lightweight-charts';
import { TIMEFRAME_SECONDS } from '../data/pairs';
import { marketDataFeed } from '../services/marketDataService';
import { newsService } from '../services/newsService';
import { useTradingStore } from '../store/useTradingStore';
import type { AiNewsAnalysis, Candle } from '../types/forex';
import { formatPrice, getPairMeta, priceDeltaToPips } from '../utils/forexMath';
import {
  analyzeTechnicals,
  computeBollingerBands,
  computeEMA,
  computeVolumeProfile,
  generateRecommendedOrders,
  type SimpleSignal,
} from '../utils/technicalAnalysis';
import { GlossaryTooltip } from './GlossaryTooltip';
import { RsiMacdSubPane } from './RsiMacdSubPane';

function mapTimeToX(
  time: number,
  candles: Candle[],
  chart: IChartApi | null,
  stepSec: number
): number | null {
  if (!chart || candles.length === 0) return null;
  const ts = chart.timeScale();
  const direct = ts.timeToCoordinate(time as Time);
  if (direct !== null) return direct;

  const first = candles[0].time;
  const lastIdx = candles.length - 1;
  const last = candles[lastIdx].time;

  let logical: number;
  if (time <= first) {
    logical = (time - first) / stepSec;
  } else if (time >= last) {
    logical = lastIdx + (time - last) / stepSec;
  } else {
    let lo = 0;
    let hi = lastIdx;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time === time) {
        return ts.logicalToCoordinate(mid as Logical);
      }
      if (candles[mid].time < time) lo = mid + 1;
      else hi = mid - 1;
    }
    const i0 = Math.max(0, hi);
    const i1 = Math.min(lastIdx, i0 + 1);
    const span = Math.max(1, candles[i1].time - candles[i0].time);
    logical = i0 + (time - candles[i0].time) / span;
  }

  return ts.logicalToCoordinate(logical as Logical);
}

export const ChartCanvas: React.FC = () => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbMiddleRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null);

  const candlesRef = useRef<Candle[]>([]);
  const srPriceLinesRef = useRef<IPriceLine[]>([]);
  const pocPriceLineRef = useRef<IPriceLine | null>(null);
  const planPriceLinesRef = useRef<IPriceLine[]>([]);
  const isSyncingSubRangeRef = useRef(false);

  const {
    selectedSymbol,
    timeframe,
    indicatorPrefs,
    quotes,
    newsEvents,
    selectedNewsId,
    tradePlan,
    activeSignalId,
    toggleIndicatorPref,
    applySignalToPlanner,
    setSelectedNewsId,
    setRecommendedOrders,
  } = useTradingStore();

  const [chartInstance, setChartInstance] = useState<IChartApi | null>(null);
  const [seriesInstance, setSeriesInstance] =
    useState<ISeriesApi<'Candlestick'> | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);
  const [hoveredNewsId, setHoveredNewsId] = useState<string | null>(null);
  const [chartSize, setChartSize] = useState({ width: 0, height: 0 });
  const [visibleRange, setVisibleRange] = useState<{
    from: number;
    to: number;
  } | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  const stepSec = TIMEFRAME_SECONDS[timeframe];
  const pairMeta = getPairMeta(selectedSymbol);

  const forceOverlayUpdate = useCallback(() => {
    setRenderTick((t) => (t + 1) % 1000000);
  }, []);

  // Initialize lightweight-charts v5 instance
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: '#0B0E14' },
        textColor: '#787B86',
        fontFamily: "'JetBrains Mono', 'Inter', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.35)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.35)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#505666',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2962FF',
        },
        horzLine: {
          color: '#505666',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2962FF',
        },
      },
      rightPriceScale: {
        borderColor: '#2A2E39',
        minimumWidth: 68,
        scaleMargins: { top: 0.14, bottom: 0.14 },
      },
      timeScale: {
        borderColor: '#2A2E39',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 12,
        barSpacing: 9,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#089981',
      downColor: '#F23645',
      borderVisible: false,
      wickUpColor: '#089981',
      wickDownColor: '#F23645',
      priceFormat: {
        type: 'price',
        precision: pairMeta.priceDecimals,
        minMove: 1 / Math.pow(10, pairMeta.priceDecimals),
      },
    });

    const prefsNow = useTradingStore.getState().indicatorPrefs;

    const ema20Series = chart.addSeries(LineSeries, {
      color: '#F59E0B',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: prefsNow.ema,
    });
    const ema50Series = chart.addSeries(LineSeries, {
      color: '#A855F7',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: prefsNow.ema,
    });

    const bbUpper = chart.addSeries(LineSeries, {
      color: 'rgba(56, 189, 248, 0.5)',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: prefsNow.bollinger,
    });
    const bbMiddle = chart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.45)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: prefsNow.bollinger,
    });
    const bbLower = chart.addSeries(LineSeries, {
      color: 'rgba(56, 189, 248, 0.5)',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      visible: prefsNow.bollinger,
    });

    chartRef.current = chart;
    seriesRef.current = candleSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;
    bbUpperRef.current = bbUpper;
    bbMiddleRef.current = bbMiddle;
    bbLowerRef.current = bbLower;
    setChartInstance(chart);
    setSeriesInstance(candleSeries);

    const onRangeChange = (r: { from: number; to: number } | null) => {
      if (r && !isSyncingSubRangeRef.current) {
        setVisibleRange({ from: Number(r.from), to: Number(r.to) });
      }
      forceOverlayUpdate();
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRangeChange);

    chart.subscribeCrosshairMove((param) => {
      if (param.time && param.seriesData) {
        const bar = param.seriesData.get(candleSeries) as Candle | undefined;
        setHoveredCandle(bar ?? null);
      } else {
        setHoveredCandle(null);
      }
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
          setChartSize({ width, height });
          forceOverlayUpdate();
        }
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRangeChange);
      srPriceLinesRef.current = [];
      pocPriceLineRef.current = null;
      planPriceLinesRef.current = [];
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
      bbUpperRef.current = null;
      bbMiddleRef.current = null;
      bbLowerRef.current = null;
      setChartInstance(null);
      setSeriesInstance(null);
    };
  }, [selectedSymbol, timeframe, pairMeta.priceDecimals, forceOverlayUpdate]);

  // Toggle overlay line visibility cleanly
  useEffect(() => {
    ema20SeriesRef.current?.applyOptions({ visible: indicatorPrefs.ema });
    ema50SeriesRef.current?.applyOptions({ visible: indicatorPrefs.ema });
    bbUpperRef.current?.applyOptions({ visible: indicatorPrefs.bollinger });
    bbMiddleRef.current?.applyOptions({ visible: indicatorPrefs.bollinger });
    bbLowerRef.current?.applyOptions({ visible: indicatorPrefs.bollinger });
  }, [indicatorPrefs.ema, indicatorPrefs.bollinger]);

  // Load 320 historical candles & subscribe to live 500ms candle ticks
  useEffect(() => {
    let active = true;

    marketDataFeed
      .getHistoricalCandles(selectedSymbol, timeframe, 320)
      .then((hist) => {
        if (!active || !seriesRef.current || !chartRef.current) return;
        candlesRef.current = hist;
        setCandles(hist);

        seriesRef.current.setData(
          hist.map((c) => ({
            time: c.time as Time,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
          }))
        );

        const e20 = computeEMA(hist, 20);
        const e50 = computeEMA(hist, 50);
        const bb = computeBollingerBands(hist, 20, 2);

        ema20SeriesRef.current?.setData(
          e20.map((p) => ({ time: p.time as Time, value: p.value }))
        );
        ema50SeriesRef.current?.setData(
          e50.map((p) => ({ time: p.time as Time, value: p.value }))
        );
        bbUpperRef.current?.setData(
          bb.map((p) => ({ time: p.time as Time, value: p.upper }))
        );
        bbMiddleRef.current?.setData(
          bb.map((p) => ({ time: p.time as Time, value: p.middle }))
        );
        bbLowerRef.current?.setData(
          bb.map((p) => ({ time: p.time as Time, value: p.lower }))
        );

        const total = hist.length;
        const initRange = {
          from: Math.max(0, total - 95),
          to: total + 8,
        };
        chartRef.current.timeScale().setVisibleLogicalRange({
          from: initRange.from as Logical,
          to: initRange.to as Logical,
        });
        setVisibleRange(initRange);
        forceOverlayUpdate();
      });

    const unsub = marketDataFeed.subscribeCandleUpdates(
      selectedSymbol,
      timeframe,
      (updatedBar) => {
        if (!active || !seriesRef.current) return;
        const curr = candlesRef.current;
        const last = curr[curr.length - 1];
        if (last && updatedBar.time === last.time) {
          curr[curr.length - 1] = updatedBar;
        } else if (!last || updatedBar.time > last.time) {
          curr.push(updatedBar);
        }

        seriesRef.current.update({
          time: updatedBar.time as Time,
          open: updatedBar.open,
          high: updatedBar.high,
          low: updatedBar.low,
          close: updatedBar.close,
        });

        if (curr.length >= 20) {
          const e20 = computeEMA(curr, 20);
          const e50 = computeEMA(curr, 50);
          const bb = computeBollingerBands(curr, 20, 2);
          const p20 = e20[e20.length - 1];
          const p50 = e50[e50.length - 1];
          const pbb = bb[bb.length - 1];

          if (p20)
            ema20SeriesRef.current?.update({
              time: p20.time as Time,
              value: p20.value,
            });
          if (p50)
            ema50SeriesRef.current?.update({
              time: p50.time as Time,
              value: p50.value,
            });
          if (pbb) {
            bbUpperRef.current?.update({
              time: pbb.time as Time,
              value: pbb.upper,
            });
            bbMiddleRef.current?.update({
              time: pbb.time as Time,
              value: pbb.middle,
            });
            bbLowerRef.current?.update({
              time: pbb.time as Time,
              value: pbb.lower,
            });
          }
        }

        forceOverlayUpdate();
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [selectedSymbol, timeframe, forceOverlayUpdate]);

  const techBundle = useMemo(
    () => analyzeTechnicals(candles, selectedSymbol),
    [candles, selectedSymbol]
  );

  // Visible Range Volume Profile & POC calculation
  const volumeProfile = useMemo(() => {
    if (candles.length < 10) return null;
    const fromIdx = visibleRange
      ? Math.max(0, Math.floor(visibleRange.from))
      : Math.max(0, candles.length - 100);
    const toIdx = visibleRange
      ? Math.min(candles.length - 1, Math.ceil(visibleRange.to))
      : candles.length - 1;
    const slice = candles.slice(fromIdx, toIdx + 1);
    return computeVolumeProfile(slice.length >= 10 ? slice : candles.slice(-95));
  }, [candles, visibleRange]);

  // Native S/R lines + POC line
  useEffect(() => {
    const series = seriesInstance;
    if (!series) return;

    for (const line of srPriceLinesRef.current) {
      series.removePriceLine(line);
    }
    srPriceLinesRef.current = [];

    if (pocPriceLineRef.current) {
      series.removePriceLine(pocPriceLineRef.current);
      pocPriceLineRef.current = null;
    }

    if (indicatorPrefs.ema) {
      for (const lvl of techBundle.srLevels) {
        const priceLine = series.createPriceLine({
          price: lvl.price,
          color: 'rgba(229, 231, 235, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: lvl.kind === 'resistance' ? 'Res' : 'Sup',
        });
        srPriceLinesRef.current.push(priceLine);
      }
    }

    if (indicatorPrefs.volumeProfile && volumeProfile) {
      pocPriceLineRef.current = series.createPriceLine({
        price: volumeProfile.pocPrice,
        color: '#F59E0B',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'POC',
      });
    }
  }, [
    seriesInstance,
    indicatorPrefs.ema,
    indicatorPrefs.volumeProfile,
    techBundle.srLevels,
    volumeProfile,
  ]);

  // Native Trade Planner Entry / SL / TP horizontal price lines
  useEffect(() => {
    const series = seriesInstance;
    if (!series) return;

    for (const line of planPriceLinesRef.current) {
      series.removePriceLine(line);
    }
    planPriceLinesRef.current = [];

    if (tradePlan.symbol !== selectedSymbol) return;

    const entryLine = series.createPriceLine({
      price: tradePlan.entryPrice,
      color: '#2962FF',
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: `ENTRY (${tradePlan.direction})`,
    });
    const slLine = series.createPriceLine({
      price: tradePlan.stopLossPrice,
      color: '#F23645',
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: 'SL',
    });
    const tpLine = series.createPriceLine({
      price: tradePlan.takeProfitPrice,
      color: '#089981',
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: 'TP',
    });

    planPriceLinesRef.current = [entryLine, slLine, tpLine];
  }, [
    seriesInstance,
    selectedSymbol,
    tradePlan.symbol,
    tradePlan.direction,
    tradePlan.entryPrice,
    tradePlan.stopLossPrice,
    tradePlan.takeProfitPrice,
  ]);

  const relevantNews = useMemo(
    () => newsService.getRelevantNewsForSymbol(selectedSymbol, newsEvents),
    [selectedSymbol, newsEvents]
  );

  // Generate Multi-Indicator ATR-based Recommended Orders
  const lastCandleTime = candles[candles.length - 1]?.time ?? 0;
  useEffect(() => {
    if (candles.length < 30) return;
    const primaryNews =
      relevantNews.find((n) => n.id === selectedNewsId) ??
      relevantNews.find((n) => Boolean(n.actual)) ??
      relevantNews[0] ??
      null;
    const newsAnalysis = primaryNews
      ? newsService.analyzeNewsForPair(primaryNews, selectedSymbol)
      : null;
    const q = useTradingStore.getState().quotes[selectedSymbol];
    const generated = generateRecommendedOrders(
      candles,
      selectedSymbol,
      techBundle,
      volumeProfile,
      newsAnalysis,
      q?.bid,
      q?.ask
    );
    setRecommendedOrders(generated);
  }, [
    lastCandleTime,
    candles,
    selectedSymbol,
    techBundle,
    volumeProfile,
    relevantNews,
    selectedNewsId,
    setRecommendedOrders,
  ]);

  const handleSyncFromSubPane = useCallback(
    (range: { from: number; to: number }) => {
      if (!chartRef.current) return;
      isSyncingSubRangeRef.current = true;
      try {
        chartRef.current.timeScale().setVisibleLogicalRange({
          from: range.from as Logical,
          to: range.to as Logical,
        });
        setVisibleRange(range);
      } finally {
        isApplyingTimeoutReset();
      }
    },
    []
  );

  function isApplyingTimeoutReset() {
    isSyncingSubRangeRef.current = false;
  }

  void renderTick;
  const plotRightEdge = Math.max(0, chartSize.width - 68);

  // Stagger BUY / SELL badges cleanly so labels never overlap candles or each other
  const positionedSignals: {
    signal: SimpleSignal;
    x: number;
    dotY: number;
    badgeTop: number;
    badgeLeft: number;
    leaderEndY: number;
  }[] = (() => {
    if (
      !indicatorPrefs.ema ||
      chartSize.height < 140 ||
      plotRightEdge < 100 ||
      !chartInstance ||
      !seriesInstance
    ) {
      return [];
    }

    const minTop = 74;
    const maxTop = chartSize.height - 54;
    const badgeWidth = 56;
    const badgeHeight = 22;
    const placed: { left: number; right: number; top: number; bottom: number }[] =
      [];

    const results: {
      signal: SimpleSignal;
      x: number;
      dotY: number;
      badgeTop: number;
      badgeLeft: number;
      leaderEndY: number;
    }[] = [];

    for (const sig of techBundle.signals) {
      const cx = mapTimeToX(sig.time, candles, chartInstance, stepSec);
      const cy = seriesInstance.priceToCoordinate(sig.dotPrice);
      if (cx === null || cy === null) continue;
      const dotY = Number(cy);
      if (cx < 18 || cx > plotRightEdge - 18) continue;

      const isBuy = sig.direction === 'LONG';
      const badgeLeft = Math.max(
        10,
        Math.min(cx - badgeWidth / 2, plotRightEdge - badgeWidth - 10)
      );

      let candidateTop = isBuy
        ? Math.min(maxTop, Math.max(minTop, dotY + 24))
        : Math.max(minTop, Math.min(maxTop, dotY - 46));

      const step = isBuy ? 26 : -26;
      for (let attempt = 0; attempt < 5; attempt++) {
        const collides = placed.some(
          (b) =>
            badgeLeft < b.right + 8 &&
            badgeLeft + badgeWidth > b.left - 8 &&
            candidateTop < b.bottom + 4 &&
            candidateTop + badgeHeight > b.top - 4
        );
        if (!collides) break;
        const next = candidateTop + step;
        if (next >= minTop && next <= maxTop) {
          candidateTop = next;
        }
      }

      placed.push({
        left: badgeLeft,
        right: badgeLeft + badgeWidth,
        top: candidateTop,
        bottom: candidateTop + badgeHeight,
      });

      const leaderEndY =
        candidateTop > dotY ? candidateTop : candidateTop + badgeHeight;

      results.push({
        signal: sig,
        x: cx,
        dotY,
        badgeTop: candidateTop,
        badgeLeft,
        leaderEndY,
      });
    }

    return results;
  })();

  // Timeline news strips along bottom time axis
  const timelineNewsBars: {
    analysis: AiNewsAnalysis;
    x: number;
    left: number;
    width: number;
  }[] = (() => {
    if (!chartInstance || candles.length === 0 || plotRightEdge < 80) {
      return [];
    }
    const barWidth = 22;
    const items: {
      analysis: AiNewsAnalysis;
      x: number;
      left: number;
      width: number;
    }[] = [];

    for (const ev of relevantNews) {
      const x = mapTimeToX(ev.timestamp, candles, chartInstance, stepSec);
      if (x === null || x < 8 || x > plotRightEdge - 8) continue;
      items.push({
        analysis: newsService.analyzeNewsForPair(ev, selectedSymbol),
        x,
        left: Math.max(
          4,
          Math.min(x - barWidth / 2, plotRightEdge - barWidth - 4)
        ),
        width: barWidth,
      });
    }
    return items;
  })();

  const activeHoveredBar =
    timelineNewsBars.find((b) => b.analysis.event.id === hoveredNewsId) ?? null;

  const latestCandle = candles[candles.length - 1];
  const displayCandle = hoveredCandle ?? latestCandle;
  const isBull = displayCandle
    ? displayCandle.close >= displayCandle.open
    : true;
  const activeQuote = quotes[selectedSymbol];
  const latestAtrRaw = techBundle.atr14[techBundle.atr14.length - 1]?.value ?? 0;
  const latestAtrPips = priceDeltaToPips(latestAtrRaw, selectedSymbol);

  return (
    <div className="w-full h-full flex flex-col bg-[#0B0E14] overflow-hidden select-none">
      {/* Main Candlestick Canvas */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {/* Top-Left Legend */}
        <div className="absolute top-2.5 left-3 z-20 flex flex-col items-start gap-1.5 pointer-events-none">
          <div className="flex flex-wrap items-center gap-2">
            <div className="px-2.5 py-1 rounded bg-[#131722]/90 border border-[#2A2E39] text-xs flex items-center gap-2">
              <span className="font-bold text-white">{selectedSymbol}</span>
              <span className="text-[#2962FF] font-semibold">{timeframe}</span>
            </div>

            {displayCandle && (
              <div className="hidden sm:flex items-center gap-2.5 px-2.5 py-1 rounded bg-[#131722]/85 border border-[#2A2E39]/80 font-mono-num text-[11px]">
                <span>
                  <span className="text-[#787B86] mr-1">O</span>
                  <span className={isBull ? 'text-[#089981]' : 'text-[#F23645]'}>
                    {formatPrice(displayCandle.open, selectedSymbol)}
                  </span>
                </span>
                <span>
                  <span className="text-[#787B86] mr-1">H</span>
                  <span className={isBull ? 'text-[#089981]' : 'text-[#F23645]'}>
                    {formatPrice(displayCandle.high, selectedSymbol)}
                  </span>
                </span>
                <span>
                  <span className="text-[#787B86] mr-1">L</span>
                  <span className={isBull ? 'text-[#089981]' : 'text-[#F23645]'}>
                    {formatPrice(displayCandle.low, selectedSymbol)}
                  </span>
                </span>
                <span>
                  <span className="text-[#787B86] mr-1">C</span>
                  <span className={isBull ? 'text-[#089981]' : 'text-[#F23645]'}>
                    {formatPrice(displayCandle.close, selectedSymbol)}
                  </span>
                </span>
                {activeQuote && (
                  <span className="text-[#787B86] border-l border-[#2A2E39] pl-2">
                    Spread{' '}
                    <span className="text-[#D1D4DC]">
                      {activeQuote.spreadPips.toFixed(1)}p
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>

          {(indicatorPrefs.ema ||
            indicatorPrefs.bollinger ||
            indicatorPrefs.volumeProfile) && (
            <div className="pointer-events-auto flex flex-wrap items-center gap-3 px-2.5 py-1 rounded bg-[#131722]/85 border border-[#2A2E39]/80 text-[10.5px] font-medium">
              {indicatorPrefs.ema && (
                <>
                  <GlossaryTooltip
                    termKey="EMA"
                    showIcon={false}
                    className="border-none"
                  >
                    <span className="flex items-center gap-1.5 text-[#D1D4DC]">
                      <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                      EMA 20
                    </span>
                  </GlossaryTooltip>
                  <GlossaryTooltip
                    termKey="EMA"
                    showIcon={false}
                    className="border-none"
                  >
                    <span className="flex items-center gap-1.5 text-[#D1D4DC]">
                      <span className="w-2 h-2 rounded-full bg-[#A855F7]" />
                      EMA 50
                    </span>
                  </GlossaryTooltip>
                </>
              )}
              {indicatorPrefs.bollinger && (
                <GlossaryTooltip
                  termKey="BB"
                  showIcon={false}
                  className="border-none"
                >
                  <span className="flex items-center gap-1.5 text-[#D1D4DC]">
                    <span className="w-2.5 h-0.5 bg-[#38BDF8]" />
                    BB (20,2)
                  </span>
                </GlossaryTooltip>
              )}
              {indicatorPrefs.volumeProfile && (
                <GlossaryTooltip
                  termKey="POC"
                  showIcon={false}
                  className="border-none"
                >
                  <span className="flex items-center gap-1.5 text-[#D1D4DC]">
                    <span className="w-2.5 h-1.5 rounded-xs bg-[#F59E0B]/70" />
                    Vol Profile (POC)
                  </span>
                </GlossaryTooltip>
              )}
              <GlossaryTooltip
                termKey="ATR"
                showIcon={false}
                className="border-none"
              >
                <span className="text-[#10B981] font-mono-num">
                  ATR(14): {latestAtrPips.toFixed(1)}p
                </span>
              </GlossaryTooltip>
            </div>
          )}
        </div>

        {/* Lightweight-Charts Mount */}
        <div ref={chartContainerRef} className="w-full h-full" />

        {/* SVG Overlay: Volume Profile (Right Edge) + BUY/SELL Signal Leaders */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          width={chartSize.width}
          height={chartSize.height}
        >
          {/* Visible Range Volume Profile along Right Edge */}
          {indicatorPrefs.volumeProfile &&
            volumeProfile &&
            seriesInstance &&
            plotRightEdge > 80 &&
            volumeProfile.buckets.map((bucket, idx) => {
              const yTop = seriesInstance.priceToCoordinate(bucket.high);
              const yBot = seriesInstance.priceToCoordinate(bucket.low);
              if (yTop === null || yBot === null) return null;
              const top = Math.min(Number(yTop), Number(yBot));
              const h = Math.max(2, Math.abs(Number(yBot) - Number(yTop)) - 1);
              const ratio =
                volumeProfile.maxVolume > 0
                  ? bucket.volume / volumeProfile.maxVolume
                  : 0;
              const barW = Math.max(4, ratio * 66);

              return (
                <rect
                  key={`vp-${idx}`}
                  x={plotRightEdge - barW}
                  y={top}
                  width={barW}
                  height={h}
                  rx={1.5}
                  fill={
                    bucket.isPoc
                      ? 'rgba(245, 158, 11, 0.38)'
                      : 'rgba(41, 98, 255, 0.18)'
                  }
                />
              );
            })}

          {/* Dotted Leader Lines & Dots for BUY / SELL Signals */}
          {indicatorPrefs.ema &&
            positionedSignals.map(({ signal, x, dotY, leaderEndY }) => {
              const color = signal.type === 'BUY' ? '#089981' : '#F23645';
              return (
                <g key={`leader-${signal.id}`}>
                  <line
                    x1={x}
                    y1={dotY}
                    x2={x}
                    y2={leaderEndY}
                    stroke={color}
                    strokeWidth={1.3}
                    strokeDasharray="2 3"
                    opacity={0.85}
                  />
                  <circle cx={x} cy={dotY} r={6.5} fill={color} opacity={0.25} />
                  <circle
                    cx={x}
                    cy={dotY}
                    r={3.2}
                    fill={color}
                    stroke="#0B0E14"
                    strokeWidth={1.2}
                  />
                </g>
              );
            })}
        </svg>

        {/* Clickable Non-Overlapping BUY / SELL Signal Badges */}
        {indicatorPrefs.ema &&
          positionedSignals.map(({ signal, badgeTop, badgeLeft }) => {
            const isBuy = signal.type === 'BUY';
            const isSelected = activeSignalId === signal.id;
            return (
              <button
                key={signal.id}
                type="button"
                onClick={() => applySignalToPlanner(selectedSymbol, signal)}
                title={`${signal.reason} | Entry ${formatPrice(
                  signal.entryPrice,
                  selectedSymbol
                )} — คลิกเพื่อดูกรอบบนกราฟ`}
                style={{
                  top: `${badgeTop}px`,
                  left: `${badgeLeft}px`,
                  width: '56px',
                }}
                className={`absolute z-20 h-[22px] rounded-full flex items-center justify-center font-mono-num text-[10px] font-bold tracking-wide transition-transform hover:scale-105 cursor-pointer shadow-md ${
                  isBuy
                    ? isSelected
                      ? 'bg-[#089981] text-white border border-white'
                      : 'bg-[#0B0E14]/95 text-[#10B981] border-[1.5px] border-[#089981]'
                    : isSelected
                    ? 'bg-[#F23645] text-white border border-white'
                    : 'bg-[#0B0E14]/95 text-[#FF6B78] border-[1.5px] border-[#F23645]'
                }`}
              >
                {signal.type}
              </button>
            );
          })}

        {/* Timeline News Color Strips along the Bottom Time Axis */}
        {timelineNewsBars.map(({ analysis, left, width }) => {
          const { event } = analysis;
          const isHigh = event.impact === 'High';
          const isSelected = selectedNewsId === event.id;
          const isHovered = hoveredNewsId === event.id;
          const barColor = isHigh ? '#F23645' : '#F59E0B';
          const glow = isHigh
            ? '0 0 10px rgba(242, 54, 69, 0.95)'
            : '0 0 10px rgba(245, 158, 11, 0.95)';

          return (
            <button
              key={event.id}
              type="button"
              aria-label={`${event.title} (${event.impact} Impact)`}
              onMouseEnter={() => setHoveredNewsId(event.id)}
              onMouseLeave={() => setHoveredNewsId(null)}
              onClick={() => setSelectedNewsId(event.id)}
              style={{
                left: `${left}px`,
                width: `${width}px`,
                bottom: '22px',
              }}
              className="absolute z-20 h-5 flex items-center justify-center cursor-pointer"
            >
              <span
                style={{
                  backgroundColor: barColor,
                  boxShadow: glow,
                  height: isSelected || isHovered ? '6px' : '4px',
                }}
                className="w-full rounded-full transition-all duration-150"
              />
            </button>
          );
        })}

        {/* Hover AI News Sentiment & Trade Bias Card */}
        {activeHoveredBar &&
          (() => {
            const { analysis, x } = activeHoveredBar;
            const { event, verdict, verdictLabel, thaiSummary } = analysis;
            const cardWidth = 310;
            const cardLeft = Math.max(
              12,
              Math.min(
                x - cardWidth / 2,
                Math.max(12, plotRightEdge - cardWidth - 12)
              )
            );

            return (
              <div
                style={{
                  left: `${cardLeft}px`,
                  bottom: '48px',
                  width: `${cardWidth}px`,
                }}
                className="absolute z-30 rounded-xl bg-[#131722]/98 border border-[#2A2E39] p-3.5 shadow-2xl space-y-2.5 pointer-events-none backdrop-blur-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                          event.impact === 'High'
                            ? 'bg-[#F23645]/20 text-[#F23645]'
                            : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                        }`}
                      >
                        {event.impact}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#9CA3AF]">
                        {event.currency}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-white">
                      {event.title} · {analysis.timeFormatted}
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="text-[9.5px] text-[#787B86]">
                      {analysis.comparisonLabel}
                    </div>
                    <div className="text-[11px] font-bold text-white">
                      {analysis.comparisonValues}
                    </div>
                  </div>
                </div>

                <div
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold text-center border ${
                    verdict === 'BUY'
                      ? 'bg-[#089981]/20 border-[#089981]/50 text-[#10B981]'
                      : verdict === 'SELL'
                      ? 'bg-[#F23645]/20 border-[#F23645]/50 text-[#FF6B78]'
                      : 'bg-[#F59E0B]/20 border-[#F59E0B]/50 text-[#FBBF24]'
                  }`}
                >
                  {verdictLabel}
                </div>

                <p className="text-[11.5px] text-[#D1D4DC] leading-relaxed">
                  {thaiSummary}
                </p>
              </div>
            );
          })()}
      </div>

      {/* Collapsible Bottom Sub-Pane: RSI (14) + MACD (12, 26, 9) */}
      {indicatorPrefs.rsiMacdPane && (
        <RsiMacdSubPane
          rsiData={techBundle.rsi14}
          macdData={techBundle.macd}
          atrPips={latestAtrPips}
          visibleRange={visibleRange}
          onSyncRange={handleSyncFromSubPane}
          onClose={() => toggleIndicatorPref('rsiMacdPane')}
        />
      )}
    </div>
  );
};
