import { useEffect } from 'react';
import { ChartCanvas } from './components/ChartCanvas';
import { GlossaryModal } from './components/GlossaryModal';
import { TopNav } from './components/TopNav';
import { TradePlannerSidebar } from './components/TradePlannerSidebar';
import { marketDataFeed } from './services/marketDataService';
import { useTradingStore } from './store/useTradingStore';

export function App() {
  const updateQuotes = useTradingStore((s) => s.updateQuotes);

  useEffect(() => {
    const unsub = marketDataFeed.subscribeQuotes((snapshot) => {
      updateQuotes(snapshot);
    });
    return () => {
      unsub();
    };
  }, [updateQuotes]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0E14] text-[#D1D4DC] overflow-hidden">
      {/* Slim Top Navigation Bar */}
      <TopNav />

      {/* Clean 2-Column Main Workspace (80% Chart / 20% Trade Planner) */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 min-w-0 overflow-hidden">
        <main className="flex-1 lg:w-4/5 min-w-0 min-h-0 relative">
          <ChartCanvas />
        </main>

        <TradePlannerSidebar />
      </div>

      {/* Searchable Thai Forex Glossary Popup Modal */}
      <GlossaryModal />
    </div>
  );
}

export default App;
