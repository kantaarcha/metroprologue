import { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { LineSidebar } from './components/LineSidebar';
import { TransitMap } from './components/TransitMap';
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
        <TransitMap />
      </main>
    </div>
  );
}

export default App;
