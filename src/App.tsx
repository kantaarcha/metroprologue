import { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { LineSidebar } from './components/LineSidebar';
import { TransitMap } from './components/TransitMap';
import { RouteInspector } from './components/RouteInspector';
import { StationCard } from './components/StationCard';
import { NetworkLegend } from './components/NetworkLegend';
import { MultiSelectBar } from './components/MultiSelectBar';
import { SettingsModal } from './components/SettingsModal';
import { useTransitStore } from './store/useTransitStore';

export function App() {
  const theme = useTransitStore((s) => s.theme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        useTransitStore.getState().undo();
      } else if (
        (e.key.toLowerCase() === 'z' && e.shiftKey) ||
        e.key.toLowerCase() === 'y'
      ) {
        e.preventDefault();
        useTransitStore.getState().redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className={`mp-app theme-${theme}`}>
      <TopBar />
      <main className="mp-workspace">
        <LineSidebar />
        <div className="mp-center-stage">
          <TransitMap />
          <NetworkLegend />
          <MultiSelectBar />
          <StationCard />
        </div>
        <RouteInspector />
      </main>
      <SettingsModal />
    </div>
  );
}

export default App;
