import {
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  Moon,
  MousePointer2,
  PanelRight,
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

  const setLanguage = useTransitStore((s) => s.setLanguage);
  const toggleTheme = useTransitStore((s) => s.toggleTheme);
  const setToolMode = useTransitStore((s) => s.setToolMode);
  const toggleShowWaypoints = useTransitStore((s) => s.toggleShowWaypoints);
  const toggleRightPanel = useTransitStore((s) => s.toggleRightPanel);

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
            <span>{tool.label}</span>
          </button>
        ))}
      </div>

      <div className="mp-topbar-actions">
        <button
          type="button"
          className={`mp-icon-btn ${showWaypoints ? 'is-on' : ''}`}
          onClick={toggleShowWaypoints}
          title={showWaypoints ? t.tools.hideWaypoints : t.tools.showWaypoints}
        >
          {showWaypoints ? <Eye size={16} /> : <EyeOff size={16} />}
          <span className="mp-hide-sm">
            {showWaypoints ? t.tools.hideWaypoints : t.tools.showWaypoints}
          </span>
        </button>

        <button
          type="button"
          className={`mp-icon-btn ${rightPanelOpen ? 'is-on' : ''}`}
          onClick={toggleRightPanel}
          title={t.tools.inspector}
        >
          <PanelRight size={16} />
          <span className="mp-hide-sm">{t.tools.inspector}</span>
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
