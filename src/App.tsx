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
