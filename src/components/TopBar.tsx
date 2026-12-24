import {
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  Moon,
  MousePointer2,
  PanelRight,
  Pause,
  Play,
  PlusCircle,
  Sun,
  TrainFront,
} from 'lucide-react';
import { useTransitStore } from '../store/useTransitStore';
import { TRANSLATIONS } from '../i18n/translations';
import type { ToolMode } from '../types/transit';

export function TopBar() {
  const language = useTransitStore((s) => s.language);
  const theme = useTransitStore((s) => s.theme);
  const toolMode = useTransitStore((s) => s.toolMode);
  const showWaypoints = useTransitStore((s) => s.showWaypoints);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const isPlaying = useTransitStore((s) => s.isPlaying);
  const simSpeed = useTransitStore((s) => s.simSpeed);

  const setLanguage = useTransitStore((s) => s.setLanguage);
  const toggleTheme = useTransitStore((s) => s.toggleTheme);
  const setToolMode = useTransitStore((s) => s.setToolMode);
  const toggleShowWaypoints = useTransitStore((s) => s.toggleShowWaypoints);
  const toggleRightPanel = useTransitStore((s) => s.toggleRightPanel);
  const togglePlaying = useTransitStore((s) => s.togglePlaying);
  const setSimSpeed = useTransitStore((s) => s.setSimSpeed);

  const t = TRANSLATIONS[language];

  const tools: { id: ToolMode; label: string; icon: React.ReactNode }[] = [
    { id: 'select', label: t.tools.select, icon: <MousePointer2 size={16} /> },
    { id: 'draw', label: t.tools.draw, icon: <PlusCircle size={16} /> },
    { id: 'waypoint', label: t.tools.waypoint, icon: <GitBranch size={16} /> },
  ];

  return (
    <header className="mp-topbar">
      <div className="mp-brand">
        <span className="mp-brand-icon">
          <TrainFront size={18} />
        </span>
        <div>
          <div className="mp-brand-title">{t.appName}</div>
          <div className="mp-brand-sub">{t.tagline}</div>
        </div>
      </div>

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
            <span className="mp-hide-md">{tool.label}</span>
          </button>
        ))}
      </div>

      <div className="mp-topbar-actions">
        <div className="mp-sim-control">
          <button
            type="button"
            className={`mp-icon-btn ${isPlaying ? 'is-on' : ''}`}
            onClick={togglePlaying}
            title={isPlaying ? t.tools.pause : t.tools.play}
          >
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <input
            type="range"
            className="mp-speed-slider mp-hide-sm"
            min={0.5}
            max={4}
            step={0.5}
            value={simSpeed}
            onChange={(e) => setSimSpeed(parseFloat(e.target.value))}
            title={`${t.tools.speed}: ${simSpeed}x`}
          />
          <span className="mp-speed-label mp-hide-sm">{simSpeed}x</span>
        </div>

        <button
          type="button"
          className={`mp-icon-btn ${showWaypoints ? 'is-on' : ''}`}
          onClick={toggleShowWaypoints}
          title={showWaypoints ? t.tools.hideWaypoints : t.tools.showWaypoints}
        >
          {showWaypoints ? <Eye size={16} /> : <EyeOff size={16} />}
        </button>

        <button
          type="button"
          className={`mp-icon-btn ${rightPanelOpen ? 'is-on' : ''}`}
          onClick={toggleRightPanel}
          title={t.tools.inspector}
        >
          <PanelRight size={16} />
        </button>

        <button
          type="button"
          className="mp-icon-btn"
          onClick={() => setLanguage(language === 'th' ? 'en' : 'th')}
          title="Switch language"
        >
          <Globe size={16} />
          <span>{language === 'th' ? 'TH' : 'EN'}</span>
        </button>

        <button
          type="button"
          className="mp-icon-btn"
          onClick={toggleTheme}
          title={theme === 'light' ? t.tools.darkMode : t.tools.lightMode}
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </div>
    </header>
  );
}
