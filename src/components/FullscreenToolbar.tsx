import {
  Eye,
  EyeOff,
  GitBranch,
  Minimize2,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  PlusCircle,
  Redo2,
  Undo2,
} from 'lucide-react';
import { useTransitStore } from '../store/useTransitStore';
import { TRANSLATIONS } from '../i18n/translations';
import type { ToolMode } from '../types/transit';

export function FullscreenToolbar({ onExit }: { onExit: () => void }) {
  const language = useTransitStore((s) => s.language);
  const toolMode = useTransitStore((s) => s.toolMode);
  const showWaypoints = useTransitStore((s) => s.showWaypoints);
  const isPlaying = useTransitStore((s) => s.isPlaying);
  const fullscreenLinesOpen = useTransitStore((s) => s.fullscreenLinesOpen);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const canUndo = useTransitStore((s) => s.past.length > 0);
  const canRedo = useTransitStore((s) => s.future.length > 0);

  const setToolMode = useTransitStore((s) => s.setToolMode);
  const toggleShowWaypoints = useTransitStore((s) => s.toggleShowWaypoints);
  const togglePlaying = useTransitStore((s) => s.togglePlaying);
  const toggleFullscreenLines = useTransitStore((s) => s.toggleFullscreenLines);
  const toggleRightPanel = useTransitStore((s) => s.toggleRightPanel);
  const undo = useTransitStore((s) => s.undo);
  const redo = useTransitStore((s) => s.redo);

  const t = TRANSLATIONS[language];

  const tools: { id: ToolMode; label: string; icon: React.ReactNode }[] = [
    { id: 'select', label: t.tools.select, icon: <MousePointer2 size={15} /> },
    { id: 'draw', label: t.tools.draw, icon: <PlusCircle size={15} /> },
    { id: 'waypoint', label: t.tools.waypoint, icon: <GitBranch size={15} /> },
  ];

  return (
    <div className="mp-fs-toolbar" role="toolbar" aria-label="Fullscreen controls">
      <button
        type="button"
        className={`mp-icon-btn ${fullscreenLinesOpen ? 'is-on' : ''}`}
        onClick={toggleFullscreenLines}
        title={t.tools.toggleLinesDrawer}
      >
        <PanelLeft size={15} />
      </button>

      <div className="mp-fs-divider" />

      {tools.map((tool) => (
        <button
          key={tool.id}
          type="button"
          className={`mp-fs-tool ${toolMode === tool.id ? 'is-active' : ''}`}
          onClick={() => setToolMode(tool.id)}
          title={tool.label}
        >
          {tool.icon}
          <span className="mp-hide-md">{tool.label}</span>
        </button>
      ))}

      <div className="mp-fs-divider" />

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

      <button
        type="button"
        className={`mp-icon-btn ${isPlaying ? 'is-on' : ''}`}
        onClick={togglePlaying}
        title={isPlaying ? t.tools.pause : t.tools.play}
      >
        {isPlaying ? <Pause size={14} /> : <Play size={14} />}
      </button>

      <button
        type="button"
        className={`mp-icon-btn ${showWaypoints ? 'is-on' : ''}`}
        onClick={toggleShowWaypoints}
        title={showWaypoints ? t.tools.hideWaypoints : t.tools.showWaypoints}
      >
        {showWaypoints ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>

      <button
        type="button"
        className={`mp-icon-btn ${rightPanelOpen ? 'is-on' : ''}`}
        onClick={toggleRightPanel}
        title={t.tools.inspector}
      >
        <PanelRight size={15} />
      </button>

      <div className="mp-fs-divider" />

      <button
        type="button"
        className="mp-icon-btn mp-fs-exit"
        onClick={onExit}
        title={t.tools.exitFullscreen}
      >
        <Minimize2 size={15} />
        <span className="mp-hide-sm">{t.tools.exitFullscreen}</span>
      </button>
    </div>
  );
}
