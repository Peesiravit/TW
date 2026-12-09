import { PAIR_MAP } from '../data/pairs';
import type { AiNewsAnalysis, AiNewsVerdict, NewsEvent } from '../types/forex';

/**
 * Clean abstraction for Economic News & AI Sentiment providers.
 * Implement INewsDataProvider to plug in Finnhub / ForexFactory calendar APIs
 * and an LLM sentiment endpoint later.
 */
export interface INewsDataProvider {
  getNewsEvents(nowSec?: number): NewsEvent[];
  getRelevantNewsForSymbol(symbol: string, events: NewsEvent[]): NewsEvent[];
  analyzeNewsForPair(event: NewsEvent, symbol: string): AiNewsAnalysis;
}

function createRealisticNewsDataset(nowSec: number): NewsEvent[] {
  const base = Math.floor(nowSec / 300) * 300;
  return [
    {
      id: 'news-us-cpi',
      title: 'US Core CPI (m/m)',
      currency: 'USD',
      impact: 'High',
      timestamp: base - 3600 * 14,
      actual: '0.2%',
      forecast: '0.3%',
      previous: '0.3%',
      currencyBias: 'bearish',
      thaiContext: {
        subject: 'ตัวเลขเงินเฟ้อสหรัฐฯ (Core CPI)',
        comparisonText: 'ต่ำกว่าคาด (0.2% vs 0.3%)',
      },
    },
    {
      id: 'news-eur-pmi',
      title: 'Eurozone Manufacturing PMI',
      currency: 'EUR',
      impact: 'Medium',
      timestamp: base - 3600 * 10,
      actual: '47.8',
      forecast: '46.5',
      previous: '46.0',
      currencyBias: 'bullish',
      thaiContext: {
        subject: 'ดัชนี PMI ภาคการผลิตยูโรโซน',
        comparisonText: 'ออกมาดีกว่าคาด (47.8 vs 46.5)',
      },
    },
    {
      id: 'news-gbp-gdp',
      title: 'UK Monthly GDP (m/m)',
      currency: 'GBP',
      impact: 'High',
      timestamp: base - 3600 * 7,
      actual: '0.4%',
      forecast: '0.2%',
      previous: '0.1%',
      currencyBias: 'bullish',
      thaiContext: {
        subject: 'ตัวเลข GDP อังกฤษ',
        comparisonText: 'ขยายตัวสูงกว่าคาด (0.4% vs 0.2%)',
      },
    },
    {
      id: 'news-jpy-tankan',
      title: 'BoJ Tankan Large Mfg Index',
      currency: 'JPY',
      impact: 'Medium',
      timestamp: base - 3600 * 5,
      actual: '14',
      forecast: '12',
      previous: '12',
      currencyBias: 'bullish',
      thaiContext: {
        subject: 'ดัชนีความเชื่อมั่นภาคอุตสาหกรรมญี่ปุ่น',
        comparisonText: 'ออกมาสูงกว่าคาด (14 vs 12)',
      },
    },
    {
      id: 'news-us-retail',
      title: 'US Retail Sales (m/m)',
      currency: 'USD',
      impact: 'Medium',
      timestamp: base - 3600 * 3,
      actual: '0.1%',
      forecast: '0.4%',
      previous: '0.5%',
      currencyBias: 'bearish',
      thaiContext: {
        subject: 'ยอดค้าปลีกสหรัฐฯ (Retail Sales)',
        comparisonText: 'ชะลอตัวต่ำกว่าคาด (0.1% vs 0.4%)',
      },
    },
    {
      id: 'news-us-nfp-upcoming',
      title: 'US Non-Farm Payrolls (NFP)',
      currency: 'USD',
      impact: 'High',
      timestamp: base + 1800,
      forecast: '185K',
      previous: '227K',
      currencyBias: 'neutral',
      thaiContext: {
        subject: 'การจ้างงานนอกภาคเกษตรสหรัฐฯ (NFP)',
        comparisonText: 'กำลังจะประกาศในอีกไม่นาน (คาด 185K vs ก่อนหน้า 227K)',
      },
    },
    {
      id: 'news-ecb-rate',
      title: 'ECB Interest Rate Decision',
      currency: 'EUR',
      impact: 'High',
      timestamp: base + 3600 * 3,
      forecast: '3.00%',
      previous: '3.25%',
      currencyBias: 'bearish',
      thaiContext: {
        subject: 'การประกาศอัตราดอกเบี้ย ECB',
        comparisonText: 'ตลาดคาดลดดอกเบี้ยลงเหลือ 3.00%',
      },
    },
    {
      id: 'news-boe-minutes',
      title: 'BoE MPC Rate Vote',
      currency: 'GBP',
      impact: 'Medium',
      timestamp: base + 3600 * 5,
      forecast: '4.75%',
      previous: '4.75%',
      currencyBias: 'neutral',
      thaiContext: {
        subject: 'มติคณะกรรมการนโยบายการเงินอังกฤษ (BoE)',
        comparisonText: 'คาดคงอัตราดอกเบี้ยที่ 4.75%',
      },
    },
  ];
}

class MockAiNewsService implements INewsDataProvider {
  getNewsEvents(nowSec = Math.floor(Date.now() / 1000)): NewsEvent[] {
    return createRealisticNewsDataset(nowSec);
  }

  getRelevantNewsForSymbol(symbol: string, events: NewsEvent[]): NewsEvent[] {
    const meta = PAIR_MAP[symbol] ?? PAIR_MAP['EUR/USD'];
    const currencies = new Set<string>([meta.base, meta.quote]);
    if (meta.base === 'XAU') currencies.add('USD');

    return events
      .filter((ev) => currencies.has(ev.currency))
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  analyzeNewsForPair(event: NewsEvent, symbol: string): AiNewsAnalysis {
    const meta = PAIR_MAP[symbol] ?? PAIR_MAP['EUR/USD'];
    const d = new Date(event.timestamp * 1000);
    const timeFormatted = `${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes()
    ).padStart(2, '0')}`;

    const isReleased = Boolean(event.actual);
    const comparisonLabel = isReleased
      ? 'Actual vs. Forecast'
      : 'Forecast vs. Previous';
    const comparisonValues = isReleased
      ? `${event.actual} vs ${event.forecast}`
      : `${event.forecast} vs ${event.previous}`;

    let verdict: AiNewsVerdict = 'WAIT';
    if (event.currencyBias !== 'neutral') {
      const isBase = event.currency === meta.base;
      const isQuote =
        event.currency === meta.quote ||
        (meta.base === 'XAU' && event.currency === 'USD');

      if (isBase) {
        verdict = event.currencyBias === 'bullish' ? 'BUY' : 'SELL';
      } else if (isQuote) {
        verdict = event.currencyBias === 'bullish' ? 'SELL' : 'BUY';
      }
    }

    // Upcoming high-impact events with neutral bias stay WAIT to protect against spike volatility
    if (!isReleased && event.impact === 'High' && event.currencyBias === 'neutral') {
      verdict = 'WAIT';
    }

    const verdictLabel =
      verdict === 'BUY'
        ? 'AI แนะนำ: BUY (ขาขึ้น)'
        : verdict === 'SELL'
        ? 'AI แนะนำ: SELL (ขาลง)'
        : 'AI แนะนำ: WAIT (รอดูความผันผวน)';

    let thaiSummary: string;
    if (verdict === 'WAIT') {
      thaiSummary = `${event.thaiContext.subject} ${event.thaiContext.comparisonText} อาจทำให้ ${symbol} ผันผวนรุนแรงช่วงประกาศข่าว แนะนำรอดูทิศทางที่ชัดเจนก่อนเข้าเทรด`;
    } else {
      const currencyEffect =
        event.currencyBias === 'bullish'
          ? `หนุนให้ ${event.currency} แข็งค่า`
          : `กดดันให้ ${event.currency} อ่อนค่า`;

      const pairEffect =
        verdict === 'BUY'
          ? symbol === 'XAU/USD'
            ? `หนุนราคาทองคำ (XAU/USD) ปรับตัวขึ้น แนะนำหาจังหวะเข้า BUY`
            : `ส่งผลบวกต่อ ${symbol} แนะนำหาจังหวะเข้า BUY`
          : symbol === 'XAU/USD'
          ? `กดดันราคาทองคำ (XAU/USD) ปรับตัวลง แนะนำหาจังหวะเข้า SELL`
          : `กดดันให้ ${symbol} ปรับตัวลง แนะนำหาจังหวะเข้า SELL`;

      thaiSummary = `${event.thaiContext.subject} ${event.thaiContext.comparisonText} ${currencyEffect} ${pairEffect}`;
    }

    return {
      event,
      symbol,
      verdict,
      verdictLabel,
      thaiSummary,
      comparisonLabel,
      comparisonValues,
      timeFormatted,
    };
  }
}

export const newsService: INewsDataProvider = new MockAiNewsService();
