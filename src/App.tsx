import { useCallback, useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { LineSidebar } from './components/LineSidebar';
import { TransitMap } from './components/TransitMap';
import { RouteInspector } from './components/RouteInspector';
import { StationCard } from './components/StationCard';
import { NetworkLegend } from './components/NetworkLegend';
import { MultiSelectBar } from './components/MultiSelectBar';
import { SettingsModal } from './components/SettingsModal';
import { FullscreenToolbar } from './components/FullscreenToolbar';
import { TimetableModal } from './components/TimetableModal';
import { ChangelogModal } from './components/ChangelogModal';
import { useTransitStore } from './store/useTransitStore';
import { getMapInstance } from './utils/mapBridge';
import { resolveAppearanceColors } from './constants/appearance';

export function App() {
  const theme = useTransitStore((s) => s.theme);
  const uiScale = useTransitStore((s) => s.uiScale);
  const appearancePreset = useTransitStore((s) => s.appearancePreset);
  const customPrimaryColor = useTransitStore((s) => s.customPrimaryColor);
  const customAccentColor = useTransitStore((s) => s.customAccentColor);
  const isFullscreen = useTransitStore((s) => s.isFullscreen);
  const fullscreenLinesOpen = useTransitStore((s) => s.fullscreenLinesOpen);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const setIsFullscreen = useTransitStore((s) => s.setIsFullscreen);

  const triggerMapResize = useCallback(() => {
    window.setTimeout(() => {
      getMapInstance()?.resize();
    }, 60);
  }, []);

  const enterFullscreen = useCallback(async () => {
    setIsFullscreen(true);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fall back gracefully to in-app full-viewport layout
    }
    triggerMapResize();
  }, [setIsFullscreen, triggerMapResize]);

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore exit errors
    }
    triggerMapResize();
  }, [setIsFullscreen, triggerMapResize]);

  useEffect(() => {
    document.documentElement.style.setProperty('--mp-ui-scale', String(uiScale / 100));
    triggerMapResize();
  }, [uiScale, triggerMapResize]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    const { primary, accent, accentHover } = resolveAppearanceColors(
      appearancePreset,
      theme,
      customPrimaryColor,
      customAccentColor
    );
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-hover', accentHover);
    root.style.setProperty('--bg-app', primary);
    root.style.setProperty(
      '--mp-gradient',
      `linear-gradient(135deg, ${accent}, ${primary})`
    );
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', accent);
  }, [theme, appearancePreset, customPrimaryColor, customAccentColor]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const s = useTransitStore.getState();
      if (s.isPlaying) {
        s.advanceClock(s.simSpeed);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && useTransitStore.getState().isFullscreen) {
        useTransitStore.getState().setIsFullscreen(false);
        triggerMapResize();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [triggerMapResize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const s = useTransitStore.getState();
        if (s.changelogOpen) {
          s.setChangelogOpen(false);
          return;
        }
        if (s.timetableOpen) {
          s.closeTimetable();
          return;
        }
        if (s.isFullscreen) {
          exitFullscreen();
          return;
        }
      }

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
  }, [exitFullscreen]);

  return (
    <div
      className={`mp-app theme-${theme} ${isFullscreen ? 'is-fullscreen' : ''} ${
        isFullscreen && fullscreenLinesOpen ? 'has-fs-left-open' : ''
      } ${isFullscreen && rightPanelOpen ? 'has-fs-right-open' : ''}`}
    >
      {!isFullscreen && <TopBar onEnterFullscreen={enterFullscreen} />}
      <main className="mp-workspace">
        {(!isFullscreen || fullscreenLinesOpen) && (
          <div className={isFullscreen ? 'mp-fs-drawer is-left' : 'mp-panel-slot'}>
            <LineSidebar />
          </div>
        )}
        <div className="mp-center-stage">
          <TransitMap />
          {isFullscreen && <FullscreenToolbar onExit={exitFullscreen} />}
          <NetworkLegend />
          <MultiSelectBar />
          <StationCard />
        </div>
        {(!isFullscreen || rightPanelOpen) && (
          <div className={isFullscreen ? 'mp-fs-drawer is-right' : 'mp-panel-slot'}>
            <RouteInspector />
          </div>
        )}
      </main>
      <SettingsModal />
      <TimetableModal />
      <ChangelogModal />
    </div>
  );
}

export default App;
