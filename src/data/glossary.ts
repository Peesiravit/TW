export type GlossaryCategory = 'all' | 'order_risk' | 'indicators';

export interface GlossaryEntry {
  id: string;
  term: string;
  aliases: string[];
  fullName: string;
  category: Exclude<GlossaryCategory, 'all'>;
  thaiMeaning: string;
  accentColor: string;
}

export const GLOSSARY_CATEGORIES: {
  id: GlossaryCategory;
  label: string;
}[] = [
  { id: 'all', label: 'ทั้งหมด (All)' },
  { id: 'order_risk', label: 'คำสั่งซื้อขาย & ความเสี่ยง (Order & Risk)' },
  { id: 'indicators', label: 'อินดิเคเตอร์ & สัญญาณ (Indicators & Signals)' },
];

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    id: 'sl',
    term: 'SL',
    aliases: ['SL', 'STOP LOSS'],
    fullName: 'Stop Loss',
    category: 'order_risk',
    thaiMeaning:
      'จุดตัดขาดทุนอัตโนมัติ เพื่อจำกัดความเสียหายเมื่อราคาวิ่งผิดทาง',
    accentColor: '#F23645',
  },
  {
    id: 'tp',
    term: 'TP',
    aliases: ['TP', 'TAKE PROFIT'],
    fullName: 'Take Profit',
    category: 'order_risk',
    thaiMeaning:
      'จุดปิดทำกำไรอัตโนมัติ เมื่อราคาวิ่งไปถึงเป้าหมายที่วางแผนไว้',
    accentColor: '#089981',
  },
  {
    id: 'rr',
    term: 'R:R',
    aliases: ['R:R', 'RR', 'RISK-TO-REWARD'],
    fullName: 'Risk-to-Reward Ratio',
    category: 'order_risk',
    thaiMeaning:
      'อัตราส่วนความเสี่ยงต่อผลตอบแทน เช่น 1:2.5 หมายถึงยอมเสี่ยง 1 ส่วน เพื่อหวังกำไร 2.5 ส่วน',
    accentColor: '#2962FF',
  },
  {
    id: 'lot',
    term: 'Lot Size',
    aliases: ['LOT', 'LOT SIZE', 'LOTS'],
    fullName: 'Position Lot Size',
    category: 'order_risk',
    thaiMeaning:
      'ขนาดสัญญาการซื้อขายในตลาด Forex (1.00 Standard Lot ≈ $10 ต่อ 1 Pip สำหรับคู่เงินหลัก)',
    accentColor: '#D1D4DC',
  },
  {
    id: 'pip',
    term: 'Pip',
    aliases: ['PIP', 'PIPS', 'PIP VALUE'],
    fullName: 'Percentage in Point',
    category: 'order_risk',
    thaiMeaning:
      'หน่วยวัดระยะการเคลื่อนที่ของราคา (ทศนิยมตำแหน่งที่ 4 สำหรับ EUR/USD, GBP/USD และตำแหน่งที่ 2 สำหรับ USD/JPY, XAU/USD)',
    accentColor: '#5B9AFF',
  },
  {
    id: 'spread',
    term: 'Spread',
    aliases: ['SPREAD', 'SPD'],
    fullName: 'Bid-Ask Spread',
    category: 'order_risk',
    thaiMeaning:
      'ส่วนต่างระหว่างราคาซื้อ (Ask) และราคาขาย (Bid) ซึ่งเป็นต้นทุนในการเปิดออเดอร์',
    accentColor: '#F59E0B',
  },
  {
    id: 'breakeven',
    term: 'Break-Even',
    aliases: ['BREAK-EVEN', 'TRUE BREAK-EVEN', 'BE'],
    fullName: 'Break-Even Price (incl. Spread)',
    category: 'order_risk',
    thaiMeaning:
      'ราคาจุดคุ้มทุนที่แท้จริงเมื่อคำนวณรวมค่า Spread เข้าไปแล้ว',
    accentColor: '#5B9AFF',
  },
  {
    id: 'ema',
    term: 'EMA 20 / 50',
    aliases: ['EMA', 'EMA 20', 'EMA 50', 'EMA 20 / 50'],
    fullName: 'Exponential Moving Average',
    category: 'indicators',
    thaiMeaning:
      'เส้นค่าเฉลี่ยเคลื่อนที่ ใช้ดูทิศทางเทรนด์ระยะสั้น (EMA 20 สีเหลือง) และระยะกลาง (EMA 50 สีม่วง)',
    accentColor: '#F59E0B',
  },
  {
    id: 'sr',
    term: 'Support / Resistance',
    aliases: ['SUPPORT', 'RESISTANCE', 'S/R', 'SUPPORT / RESISTANCE'],
    fullName: 'Horizontal Support & Resistance',
    category: 'indicators',
    thaiMeaning:
      'แนวรับ (Support) คือระดับราคาที่มักมีแรงซื้อพยุง และแนวต้าน (Resistance) คือระดับราคาที่มักมีแรงขายกดดัน',
    accentColor: '#E5E7EB',
  },
  {
    id: 'signals',
    term: 'BUY / SELL',
    aliases: ['BUY', 'SELL', 'BUY / SELL'],
    fullName: 'Swing Signal Badge',
    category: 'indicators',
    thaiMeaning:
      'สัญญาณจุดกลับตัวตามโครงสร้าง Swing ร่วมกับอินดิเคเตอร์ — คลิกที่ป้ายบนกราฟเพื่อส่งค่า Entry, SL และ TP ไปยัง Trade Planner ทันที',
    accentColor: '#089981',
  },
  {
    id: 'rsi',
    term: 'RSI (14)',
    aliases: ['RSI', 'RSI 14', 'RELATIVE STRENGTH INDEX'],
    fullName: 'Relative Strength Index',
    category: 'indicators',
    thaiMeaning:
      'ดัชนีวัดความแข็งแกร่งและโมเมนตัมของราคา (0–100): ค่ามากกว่า 70 คือซื้อมากเกินไป (Overbought) เสี่ยงย่อตัว, ค่าน้อยกว่า 30 คือขายมากเกินไป (Oversold) มีโอกาสเด้งขึ้น',
    accentColor: '#A855F7',
  },
  {
    id: 'macd',
    term: 'MACD (12,26,9)',
    aliases: ['MACD', 'SIGNAL LINE', 'HISTOGRAM'],
    fullName: 'Moving Average Convergence Divergence',
    category: 'indicators',
    thaiMeaning:
      'อินดิเคเตอร์วัดทิศทางและแรงส่งของเทรนด์: เมื่อเส้น MACD ตัดขึ้นเหนือเส้น Signal เป็นสัญญาณขาขึ้น (Bullish Cross) และเมื่อตัดลงเป็นสัญญาณขาลง (Bearish Cross)',
    accentColor: '#2962FF',
  },
  {
    id: 'bb',
    term: 'Bollinger Bands',
    aliases: ['BB', 'BOLLINGER', 'BOLLINGER BANDS'],
    fullName: 'Bollinger Bands (20, 2)',
    category: 'indicators',
    thaiMeaning:
      'กรอบความผันผวนของราคาประกอบด้วยเส้นกลาง (SMA 20) และขอบบน/ล่าง (2 SD) ใช้ดูจุดเด้งกลับเมื่อราคาชนขอบกรอบ หรือช่วงบีบตัว (Squeeze) ก่อนพุ่งแรง',
    accentColor: '#38BDF8',
  },
  {
    id: 'vp-poc',
    term: 'Volume Profile (POC)',
    aliases: ['VOLUME PROFILE', 'POC', 'POINT OF CONTROL'],
    fullName: 'Visible Range Volume Profile & Point of Control',
    category: 'indicators',
    thaiMeaning:
      'แถบปริมาณการซื้อขายตามระดับราคาด้านขวาของกราฟ โดยเส้น POC (Point of Control) คือระดับราคาที่มีวอลุ่มเทรดหนาแน่นที่สุด มักทำหน้าที่เป็นแนวรับ-แนวต้านสำคัญ',
    accentColor: '#F59E0B',
  },
  {
    id: 'atr',
    term: 'ATR (14)',
    aliases: ['ATR', 'ATR 14', 'AVERAGE TRUE RANGE'],
    fullName: 'Average True Range',
    category: 'indicators',
    thaiMeaning:
      'ค่าวัดความผันผวนเฉลี่ยของแท่งเทียน ใช้คำนวณระยะ Stop Loss (เช่น 1.5 × ATR) และ Take Profit (3.0 × ATR) ให้เหมาะกับสภาพตลาดจริง',
    accentColor: '#10B981',
  },
];

const ENTRY_BY_KEY = new Map<string, GlossaryEntry>();
for (const entry of GLOSSARY_ENTRIES) {
  ENTRY_BY_KEY.set(entry.id.toUpperCase(), entry);
  ENTRY_BY_KEY.set(entry.term.toUpperCase(), entry);
  for (const alias of entry.aliases) {
    ENTRY_BY_KEY.set(alias.toUpperCase(), entry);
  }
}

export function lookupGlossaryTerm(key: string): GlossaryEntry | undefined {
  return ENTRY_BY_KEY.get(key.trim().toUpperCase());
}
