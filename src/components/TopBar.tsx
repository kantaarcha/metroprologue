import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Clock,
  Cloud,
  Download,
  FolderDown,
  GitBranch,
  ImageDown,
  Layers,
  Maximize2,
  MousePointer2,
  PanelRight,
  Pause,
  Play,
  PlusCircle,
  Redo2,
  Search,
  Settings,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useTransitStore } from '../store/useTransitStore';
import { TRANSLATIONS } from '../i18n/translations';
import { APP_VERSION, CURRENT_PATCH } from '../constants/changelog';
import { exportMapToPng } from '../utils/exportPng';
import { getMapInstance } from '../utils/mapBridge';
import { DAY_LABELS_SHORT, formatClockHHMM } from '../utils/clock';
import type { CloudSyncState } from './CloudSyncModal';
import type { MapStyle, ToolMode, TransitProjectData } from '../types/transit';

export function TopBar({
  onEnterFullscreen,
  onOpenSearch,
  onOpenCloudSync,
  cloudSyncStatus = 'idle',
}: {
  onEnterFullscreen?: () => void;
  onOpenSearch?: () => void;
  onOpenCloudSync?: () => void;
  cloudSyncStatus?: CloudSyncState;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);

  const language = useTransitStore((s) => s.language);
  const mapStyle = useTransitStore((s) => s.mapStyle);
  const toolMode = useTransitStore((s) => s.toolMode);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const isPlaying = useTransitStore((s) => s.isPlaying);
  const simSpeed = useTransitStore((s) => s.simSpeed);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const dayOfWeek = useTransitStore((s) => s.dayOfWeek);
  const canUndo = useTransitStore((s) => s.past.length > 0);
  const canRedo = useTransitStore((s) => s.future.length > 0);

  const setMapStyle = useTransitStore((s) => s.setMapStyle);
  const setToolMode = useTransitStore((s) => s.setToolMode);
  const toggleRightPanel = useTransitStore((s) => s.toggleRightPanel);
  const togglePlaying = useTransitStore((s) => s.togglePlaying);
  const setSimSpeed = useTransitStore((s) => s.setSimSpeed);
  const setClockMinutes = useTransitStore((s) => s.setClockMinutes);
  const setDayOfWeek = useTransitStore((s) => s.setDayOfWeek);
  const setSettingsOpen = useTransitStore((s) => s.setSettingsOpen);
  const setChangelogOpen = useTransitStore((s) => s.setChangelogOpen);
  const importProjectData = useTransitStore((s) => s.importProjectData);
  const undo = useTransitStore((s) => s.undo);
  const redo = useTransitStore((s) => s.redo);

  const t = TRANSLATIONS[language];

  useEffect(() => {
    if (!menuOpen && !clockOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
      if (clockRef.current && !clockRef.current.contains(ev.target as Node)) {
        setClockOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [menuOpen, clockOpen]);

  const tools: { id: ToolMode; label: string; icon: React.ReactNode }[] = [
    { id: 'select', label: t.tools.select, icon: <MousePointer2 size={14} /> },
    { id: 'draw', label: t.tools.draw, icon: <PlusCircle size={14} /> },
    { id: 'waypoint', label: t.tools.waypoint, icon: <GitBranch size={14} /> },
  ];

  const handleExportPng = () => {
    setMenuOpen(false);
    const map = getMapInstance();
    if (!map) return;
    const state = useTransitStore.getState();
    exportMapToPng({
      map,
      lines: state.lines,
      stations: state.stations,
      modeFilters: state.modeFilters,
      theme: state.theme,
    });
  };

  const handleExportJson = () => {
    setMenuOpen(false);
    const state = useTransitStore.getState();
    const payload: TransitProjectData = {
      schemaVersion: 1,
      stations: state.stations,
      lines: state.lines,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'metroprologue-network.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setMenuOpen(false);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const ok = importProjectData(parsed);
      if (!ok) window.alert(t.tools.importError);
    } catch {
      window.alert(t.tools.importError);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <header className="mp-topbar">
      {/* Left: Brand + Version pill */}
      <div className="mp-brand">
        <img src="/logo.svg" alt="Metroprologue" className="mp-brand-logo" />
        <div className="mp-brand-row">
          <span className="mp-brand-title">{t.appName}</span>
          <button
            type="button"
            className="mp-ver-pill"
            onClick={() => setChangelogOpen(true)}
            title={CURRENT_PATCH}
          >
            {APP_VERSION}
          </button>
        </div>
      </div>

      {/* Center: Compact Tool Switcher */}
      <div className="mp-tool-group" role="group" aria-label="Map tools">
        {tools.map((tool) => (
          <button
            key={tool.id}
            type="button"
            className={`mp-tool-btn ${toolMode === tool.id ? 'is-active' : ''}`}
            onClick={() => setToolMode(tool.id)}
            title={tool.label}
          >
            {tool.icon}
            <span>{tool.label}</span>
          </button>
        ))}
      </div>

      {/* Right: Streamlined Uniform Controls */}
      <div className="mp-topbar-actions">
        <div className="mp-city-select-wrap" title={t.tools.mapStyleLabel}>
          <Layers size={13} />
          <select
            className="mp-city-select"
            value={mapStyle}
            onChange={(e) => setMapStyle(e.target.value as MapStyle)}
            aria-label={t.tools.mapStyleLabel}
          >
            <option value="light">{t.tools.lightMode}</option>
            <option value="dark">{t.tools.darkMode}</option>
            <option value="satellite">{t.tools.satelliteMode}</option>
          </select>
        </div>

        <div className="mp-tb-divider mp-hide-sm" />

        <button
          type="button"
          className={`mp-icon-btn ${isPlaying ? 'is-on' : ''}`}
          onClick={togglePlaying}
          title={isPlaying ? t.tools.pause : t.tools.play}
        >
          {isPlaying ? <Pause size={14} /> : <Play size={14} />}
        </button>

        <div className="mp-dropdown-wrap" ref={clockRef}>
          <button
            type="button"
            className={`mp-icon-btn mp-clock-btn ${clockOpen ? 'is-on' : ''}`}
            onClick={() => setClockOpen((v) => !v)}
            title={t.clock.title}
          >
            <Clock size={13} />
            <span className="mp-clock-text">
              {DAY_LABELS_SHORT[language][dayOfWeek]} {formatClockHHMM(clockMinutes)}
            </span>
          </button>
          {clockOpen && (() => {
            const isMobile = typeof window !== 'undefined' && window.innerWidth <= 640;
            const popBody = (
              <div
                className="mp-dropdown-menu mp-clock-popover"
                onClick={(e) => e.stopPropagation()}
                style={
                  isMobile
                    ? {
                        position: 'fixed',
                        top: 'max(96px, calc(env(safe-area-inset-top, 0px) + 88px))',
                        left: 16,
                        right: 16,
                        width: 'auto',
                        maxWidth: 360,
                        margin: '0 auto',
                        zIndex: 9995,
                        display: 'flex',
                        flexDirection: 'column',
                        padding: '14px 16px',
                        borderRadius: 16,
                        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.4)',
                      }
                    : undefined
                }
              >
                <div className="mp-clock-pop-head" style={{ alignItems: 'center' }}>
                  <span>
                    {DAY_LABELS_SHORT[language][dayOfWeek]} ·{' '}
                    {dayOfWeek === 0 || dayOfWeek === 6
                      ? language === 'th'
                        ? 'วันหยุด'
                        : 'Weekend'
                      : language === 'th'
                        ? 'วันธรรมดา'
                        : 'Weekday'}
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <strong>{formatClockHHMM(clockMinutes)}</strong>
                    {isMobile && (
                      <button
                        type="button"
                        onClick={() => setClockOpen(false)}
                        aria-label={language === 'th' ? 'ปิด' : 'Close'}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 24,
                          height: 24,
                          borderRadius: 999,
                          border: '1px solid var(--border)',
                          background: 'transparent',
                          color: 'var(--text-secondary)',
                          padding: 0,
                        }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="mp-clock-days" role="group" aria-label="Day of week">
                  {DAY_LABELS_SHORT[language].map((lbl, idx) => {
                    const isWeekend = idx === 0 || idx === 6;
                    return (
                      <button
                        key={idx}
                        type="button"
                        className={`mp-clock-day-btn ${dayOfWeek === idx ? 'is-active' : ''} ${
                          isWeekend ? 'is-weekend' : ''
                        }`}
                        onClick={() => setDayOfWeek(idx)}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="range"
                  min={0}
                  max={1439}
                  step={5}
                  value={Math.floor(clockMinutes)}
                  onChange={(e) => setClockMinutes(parseInt(e.target.value, 10))}
                  className="mp-clock-slider"
                />
                <div className="mp-clock-ticks">
                  <button type="button" onClick={() => setClockMinutes(0)}>00:00</button>
                  <button type="button" onClick={() => setClockMinutes(360)}>06:00</button>
                  <button type="button" onClick={() => setClockMinutes(480)}>08:00</button>
                  <button type="button" onClick={() => setClockMinutes(720)}>12:00</button>
                  <button type="button" onClick={() => setClockMinutes(1080)}>18:00</button>
                  <button type="button" onClick={() => setClockMinutes(1380)}>23:00</button>
                </div>
                <div className="mp-clock-speed-row">
                  <span>{t.tools.speed}</span>
                  <input
                    type="range"
                    className="mp-speed-slider"
                    min={0.5}
                    max={4}
                    step={0.5}
                    value={simSpeed}
                    onChange={(e) => setSimSpeed(parseFloat(e.target.value))}
                  />
                  <strong>{simSpeed}x</strong>
                </div>
              </div>
            );
            if (isMobile) {
              return createPortal(
                <div
                  role="dialog"
                  aria-label={t.clock.title}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => setClockOpen(false)}
                  style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 9990,
                    background: 'rgba(2, 6, 23, 0.38)',
                    backdropFilter: 'blur(2px)',
                  }}
                >
                  {popBody}
                </div>,
                document.body
              );
            }
            return popBody;
          })()}
        </div>

        <div className="mp-tb-divider mp-hide-sm" />

        {onOpenCloudSync && (
          <button
            type="button"
            className={`mp-topbar-sync-btn ${
              cloudSyncStatus === 'synced'
                ? 'is-synced'
                : cloudSyncStatus === 'syncing'
                  ? 'is-syncing'
                  : cloudSyncStatus === 'error'
                    ? 'is-error'
                    : ''
            }`}
            onClick={onOpenCloudSync}
            title={
              language === 'th'
                ? 'ซิงก์โครงข่ายขึ้น Cloud (PC/Mac ↔ iPad)'
                : 'Cloud Sync (PC/Mac ↔ iPad)'
            }
          >
            <Cloud size={13} />
            <span className="mp-topbar-sync-label">
              {cloudSyncStatus === 'synced'
                ? language === 'th'
                  ? 'ซิงก์แล้ว'
                  : 'Synced'
                : cloudSyncStatus === 'syncing'
                  ? language === 'th'
                    ? 'กำลังซิงก์'
                    : 'Syncing'
                  : 'Cloud'}
            </span>
          </button>
        )}

        {onOpenSearch && (
          <button
            type="button"
            className="mp-icon-btn"
            onClick={onOpenSearch}
            title={
              language === 'th'
                ? 'ค้นหาสถานีหรือสาย (Ctrl+K)'
                : 'Quick search stations or lines (Ctrl+K)'
            }
          >
            <Search size={14} />
          </button>
        )}

        <button
          type="button"
          className="mp-icon-btn"
          onClick={undo}
          disabled={!canUndo}
          title={t.tools.undo}
        >
          <Undo2 size={14} />
        </button>

        <button
          type="button"
          className="mp-icon-btn"
          onClick={redo}
          disabled={!canRedo}
          title={t.tools.redo}
        >
          <Redo2 size={14} />
        </button>

        <div className="mp-dropdown-wrap" ref={menuRef}>
          <button
            type="button"
            className={`mp-icon-btn ${menuOpen ? 'is-on' : ''}`}
            onClick={() => setMenuOpen((v) => !v)}
            title={t.tools.fileMenu}
          >
            <FolderDown size={14} />
            <ChevronDown size={12} />
          </button>
          {menuOpen && (
            <div className="mp-dropdown-menu">
              <button type="button" onClick={handleExportPng}>
                <ImageDown size={14} />
                <span>{t.tools.exportPng}</span>
              </button>
              <button type="button" onClick={handleExportJson}>
                <Download size={14} />
                <span>{t.tools.exportJson}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                <span>{t.tools.importJson}</span>
              </button>
            </div>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={handleImportJson}
        />

        <button
          type="button"
          className={`mp-icon-btn mp-panel-toggle-btn ${rightPanelOpen ? 'is-on' : ''}`}
          onClick={toggleRightPanel}
          title={t.tools.inspector}
        >
          <PanelRight size={14} />
        </button>

        {onEnterFullscreen && (
          <button
            type="button"
            className="mp-icon-btn"
            onClick={onEnterFullscreen}
            title={t.tools.enterFullscreen}
          >
            <Maximize2 size={14} />
          </button>
        )}

        <button
          type="button"
          className="mp-icon-btn"
          onClick={() => setSettingsOpen(true)}
          title={t.tools.settings}
        >
          <Settings size={14} />
        </button>
      </div>
    </header>
  );
}
