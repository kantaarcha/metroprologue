import { useCallback, useEffect, useState } from 'react';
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
import { SearchModal } from './components/SearchModal';
import { VehicleFollowCard } from './components/VehicleFollowCard';
import { MobileBottomNav, type MobileSheetMode } from './components/MobileBottomNav';
import { CloudSyncModal, type CloudSyncState } from './components/CloudSyncModal';
import { LandingScreen } from './components/LandingScreen';
import { useFollowStore } from './store/useFollowStore';
import { useTransitStore } from './store/useTransitStore';
import { getMapInstance } from './utils/mapBridge';
import { resolveAppearanceColors } from './constants/appearance';
import { saveAutoBackup } from './utils/backup';

export function App() {
  const theme = useTransitStore((s) => s.theme);
  const uiScale = useTransitStore((s) => s.uiScale);
  const appearancePreset = useTransitStore((s) => s.appearancePreset);
  const customPrimaryColor = useTransitStore((s) => s.customPrimaryColor);
  const customAccentColor = useTransitStore((s) => s.customAccentColor);
  const isFullscreen = useTransitStore((s) => s.isFullscreen);
  const fullscreenLinesOpen = useTransitStore((s) => s.fullscreenLinesOpen);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const transfers = useTransitStore((s) => s.transfers);
  const setIsFullscreen = useTransitStore((s) => s.setIsFullscreen);

  const [landingOpen, setLandingOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncState>('idle');
  const [mobileSheet, setMobileSheet] = useState<MobileSheetMode>('none');

  const handleToggleMobileSheet = useCallback(
    (mode: Exclude<MobileSheetMode, 'none'>) => {
      setMobileSheet((prev) => {
        const next = prev === mode ? 'none' : mode;
        if (next === 'details' && !useTransitStore.getState().rightPanelOpen) {
          useTransitStore.getState().toggleRightPanel();
        }
        return next;
      });
    },
    []
  );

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
    if (window.innerWidth <= 640 && useTransitStore.getState().toolMode !== 'select') {
      useTransitStore.getState().setToolMode('select');
    }
    try {
      const ori = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
      if (window.innerWidth <= 640 && ori?.lock) {
        ori.lock('portrait').catch(() => {});
      }
    } catch {
      // Orientation lock unsupported in this browser
    }
  }, []);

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

  // Throttled localStorage auto-backup snapshot when user has network data
  useEffect(() => {
    if (Object.keys(lines).length === 0 && Object.keys(stations).length === 0) return;
    const timer = window.setTimeout(() => {
      saveAutoBackup({
        schemaVersion: 1,
        stations,
        lines,
        transfers,
      });
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [lines, stations, transfers]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (cloudOpen) {
          setCloudOpen(false);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        const s = useTransitStore.getState();
        if (s.changelogOpen) {
          s.setChangelogOpen(false);
          return;
        }
        if (s.timetableOpen) {
          s.closeTimetable();
          return;
        }
        if (useFollowStore.getState().followedVehicleKey) {
          useFollowStore.getState().stopFollowing();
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
  }, [exitFullscreen, searchOpen, cloudOpen]);

  return (
    <div
      className={`mp-app theme-${theme} ${isFullscreen ? 'is-fullscreen' : ''} ${
        isFullscreen && fullscreenLinesOpen ? 'has-fs-left-open' : ''
      } ${isFullscreen && rightPanelOpen ? 'has-fs-right-open' : ''} ${
        mobileSheet === 'lines' ? 'is-mobile-lines-open' : ''
      } ${mobileSheet === 'details' ? 'is-mobile-details-open' : ''}`}
    >
      {!isFullscreen && (
        <TopBar
          onEnterFullscreen={enterFullscreen}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenCloudSync={() => setCloudOpen(true)}
          cloudSyncStatus={cloudSyncStatus}
        />
      )}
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
          <VehicleFollowCard />
          <StationCard />
        </div>
        {(!isFullscreen || rightPanelOpen || mobileSheet === 'details') && (
          <div className={isFullscreen ? 'mp-fs-drawer is-right' : 'mp-panel-slot'}>
            <RouteInspector />
          </div>
        )}
      </main>
      {!isFullscreen && (
        <MobileBottomNav
          activeSheet={mobileSheet}
          onToggleSheet={handleToggleMobileSheet}
          onOpenSearch={() => {
            setMobileSheet('none');
            setSearchOpen(true);
          }}
          onOpenCloudSync={() => {
            setMobileSheet('none');
            setCloudOpen(true);
          }}
          cloudSyncStatus={cloudSyncStatus}
        />
      )}
      <SettingsModal
        onOpenCloudSync={() => setCloudOpen(true)}
        onOpenLanding={() => setLandingOpen(true)}
      />
      <TimetableModal />
      <ChangelogModal />
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <LandingScreen
        open={landingOpen}
        onStart={() => {
          setLandingOpen(false);
          triggerMapResize();
        }}
        onOpenCloudSync={() => setCloudOpen(true)}
      />
      <CloudSyncModal
        open={cloudOpen}
        onClose={() => setCloudOpen(false)}
        onStatusChange={setCloudSyncStatus}
      />
      <div className="mp-rotate-guard" role="dialog" aria-live="polite">
        <div className="mp-rotate-card">
          <div className="mp-rotate-icon" aria-hidden="true">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="2" width="16" height="20" rx="2.5" />
              <line x1="12" y1="18" x2="12.01" y2="18" />
            </svg>
          </div>
          <h2>กรุณาหมุนหน้าจอเป็นแนวตั้ง</h2>
          <p>
            Metroprologue บนโทรศัพท์มือถือออกแบบสำหรับการใช้งานในแนวตั้งเท่านั้น
            เพื่อให้ปุ่มและแผนที่แสดงผลได้ครบถ้วนโดยไม่ซ้อนทับ
          </p>
          <span className="mp-rotate-en">Please rotate your device to portrait mode</span>
        </div>
      </div>
    </div>
  );
}

export default App;
