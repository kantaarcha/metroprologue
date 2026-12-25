import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BANGKOK_COLOR_PRESETS,
  formatSystemLabel,
  MODE_META,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import { getLineStationIds, useTransitStore } from '../store/useTransitStore';
import { TRANSLATIONS } from '../i18n/translations';
import { getActiveLineSpan } from '../utils/clock';
import { getLineBadgeStyle } from '../utils/color';
import { ALL_TRANSIT_MODES, ModeIcon } from './ModeIcon';
import { PipeText } from './PipeText';
import { SystemPicker } from './SystemPicker';

const MODES = ALL_TRANSIT_MODES;
const CORE_FILTER_MODES: TransitMode[] = ['train', 'metro', 'ferry', 'bus', 'tram'];
const OTHER_FILTER_MODES: TransitMode[] = MODES.filter((m) => !CORE_FILTER_MODES.includes(m));
const UNCATEGORIZED_KEY = '__uncategorized__';

export function LineSidebar() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const tracks = useTransitStore((s) => s.tracks);
  const stations = useTransitStore((s) => s.stations);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const activeLineId = useTransitStore((s) => s.activeLineId);
  const modeFilters = useTransitStore((s) => s.modeFilters);
  const createLine = useTransitStore((s) => s.createLine);
  const updateLine = useTransitStore((s) => s.updateLine);
  const deleteLine = useTransitStore((s) => s.deleteLine);
  const promoteLineToTrack = useTransitStore((s) => s.promoteLineToTrack);
  const updateTrack = useTransitStore((s) => s.updateTrack);
  const deleteTrack = useTransitStore((s) => s.deleteTrack);
  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const setToolMode = useTransitStore((s) => s.setToolMode);
  const toggleLineVisibility = useTransitStore((s) => s.toggleLineVisibility);
  const toggleModeFilter = useTransitStore((s) => s.toggleModeFilter);
  const reorderLines = useTransitStore((s) => s.reorderLines);
  const clearAll = useTransitStore((s) => s.clearAll);

  const t = TRANSLATIONS[language];
  const lineList = Object.values(lines);
  const trackList = Object.values(tracks);

  const [sidebarTab, setSidebarTab] = useState<'lines' | 'tracks'>('lines');
  const [isCreating, setIsCreating] = useState(false);
  const [mode, setMode] = useState<TransitMode>('metro');
  const [system, setSystem] = useState('');
  const [code, setCode] = useState('');
  const [routeNumber, setRouteNumber] = useState('');
  const [nameTh, setNameTh] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [color, setColor] = useState(MODE_META.metro.defaultColor);
  const [flagColor, setFlagColor] = useState(MODE_META.ferry.defaultColor);
  const [draggedLineId, setDraggedLineId] = useState<string | null>(null);
  const [dragOverLineId, setDragOverLineId] = useState<string | null>(null);
  const [dragOverGroupKey, setDragOverGroupKey] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showOtherFilters, setShowOtherFilters] = useState(false);

  const handleModePick = (nextMode: TransitMode) => {
    setMode(nextMode);
    setSystem('');
    setColor(MODE_META[nextMode].defaultColor);
    if (nextMode === 'ferry') {
      setFlagColor(MODE_META.ferry.defaultColor);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createLine({
      mode,
      system: system.trim() || undefined,
      code: code.trim(),
      routeNumber: routeNumber.trim() || undefined,
      nameTh: nameTh || nameEn || `${system.trim() || t.modes[mode]} ${lineList.length + 1}`,
      nameEn: nameEn || nameTh || `${system.trim() || TRANSLATIONS.en.modes[mode]} ${lineList.length + 1}`,
      color,
      flagColor: mode === 'ferry' ? flagColor : undefined,
    });
    setCode('');
    setRouteNumber('');
    setNameTh('');
    setNameEn('');
    setSystem('');
    setIsCreating(false);
  };

  return (
    <aside className="mp-sidebar">
      <div className="mp-sidebar-header">
        <h2>{sidebarTab === 'tracks' ? (language === 'th' ? 'รางกลาง' : 'Tracks') : t.sidebar.linesTitle}</h2>
        {sidebarTab === 'lines' && (
          <button
            type="button"
            className="mp-btn-primary"
            onClick={() => setIsCreating((v) => !v)}
          >
            <Plus size={15} />
            <span>{t.sidebar.newLine}</span>
          </button>
        )}
      </div>

      <div
        className="mp-seg-group"
        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: '0 12px 8px' }}
      >
        <button
          type="button"
          className={`mp-btn-ghost ${sidebarTab === 'lines' ? 'is-active' : ''}`}
          style={{
            justifyContent: 'center',
            fontWeight: sidebarTab === 'lines' ? 700 : 500,
            borderColor: sidebarTab === 'lines' ? 'var(--accent)' : undefined,
            color: sidebarTab === 'lines' ? 'var(--accent)' : undefined,
          }}
          onClick={() => setSidebarTab('lines')}
        >
          {language === 'th' ? `สาย (${lineList.length})` : `Lines (${lineList.length})`}
        </button>
        <button
          type="button"
          className={`mp-btn-ghost ${sidebarTab === 'tracks' ? 'is-active' : ''}`}
          style={{
            justifyContent: 'center',
            fontWeight: sidebarTab === 'tracks' ? 700 : 500,
            borderColor: sidebarTab === 'tracks' ? 'var(--accent)' : undefined,
            color: sidebarTab === 'tracks' ? 'var(--accent)' : undefined,
          }}
          onClick={() => {
            setIsCreating(false);
            setSidebarTab('tracks');
          }}
        >
          {language === 'th' ? `ราง (${trackList.length})` : `Tracks (${trackList.length})`}
        </button>
      </div>

      {sidebarTab === 'tracks' && (
        <div className="mp-line-list" style={{ padding: '0 12px 12px', gap: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {language === 'th'
              ? 'แก้หมุดที่รางกลางทีเดียว ทุกสายที่ผูกอยู่จะขยับตามอัตโนมัติ (ลบรางระบบจะเก็บหมุดเข้าสายเดิมให้ไม่หาย)'
              : 'Editing a shared track updates every linked line automatically. Deleting a track safely bakes its geometry into linked lines.'}
          </div>

          {trackList.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 0' }}>
              {language === 'th' ? 'ยังไม่มีรางกลาง — กดแปลงจากสายที่มีด้านล่างได้เลย' : 'No shared tracks yet — promote an existing line below.'}
            </div>
          ) : (
            trackList.map((tr) => {
              const linkedCount = lineList.filter((l) =>
                l.trackRefs?.some((r) => r.trackId === tr.id)
              ).length;
              return (
                <div
                  key={tr.id}
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderLeft: '3px solid var(--accent)',
                    borderRadius: 4,
                    padding: '8px 10px',
                    background: 'var(--bg-surface)',
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ModeIcon mode={tr.mode} size={14} />
                    <input
                      type="text"
                      className="mp-input"
                      style={{ flex: 1, padding: '4px 8px', fontSize: 12 }}
                      value={language === 'th' ? tr.nameTh : tr.nameEn}
                      onChange={(e) =>
                        updateTrack(
                          tr.id,
                          language === 'th' ? { nameTh: e.target.value } : { nameEn: e.target.value }
                        )
                      }
                    />
                    <button
                      type="button"
                      className="mp-icon-btn is-danger"
                      title={
                        language === 'th'
                          ? 'ลบราง (แปลงหมุดเก็บเข้าสายเดิมอัตโนมัติ)'
                          : 'Delete track (bakes geometry into linked lines)'
                      }
                      onClick={() => deleteTrack(tr.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>
                      {language === 'th' ? `${tr.segments.length} ช่วง` : `${tr.segments.length} segs`}
                    </span>
                    <span>
                      {language === 'th' ? `ผูกอยู่ ${linkedCount} สาย` : `${linkedCount} linked`}
                    </span>
                  </div>
                </div>
              );
            })
          )}

          {lineList.some((l) => l.segments.length > 0 && !l.trackRefs?.length) && (
            <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
              <span className="mp-label">
                {language === 'th' ? 'แปลงสายเดิมเป็นรางกลาง' : 'Promote existing line'}
              </span>
              {lineList
                .filter((l) => l.segments.length > 0 && !l.trackRefs?.length)
                .map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="mp-btn-ghost"
                    style={{ justifyContent: 'space-between', fontSize: 12, padding: '6px 10px' }}
                    onClick={() => promoteLineToTrack(l.id)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: l.color,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {(language === 'th' ? l.nameTh : l.nameEn) || l.code || l.id}
                      </span>
                    </span>
                    <span style={{ color: 'var(--accent)', fontWeight: 600, flexShrink: 0 }}>
                      {language === 'th' ? '+ แปลงเป็นราง' : '+ Promote'}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {sidebarTab === 'lines' && (
      <>
      <div className="mp-filter-bar">
        <span className="mp-label">{t.sidebar.filterTitle}</span>
        <div className="mp-mode-grid">
          {CORE_FILTER_MODES.map((m) => (
            <button
              key={m}
              type="button"
              className={`mp-filter-chip ${modeFilters[m] ? 'is-on' : 'is-off'}`}
              onClick={() => toggleModeFilter(m)}
              title={t.modes[m]}
            >
              <ModeIcon mode={m} size={13} />
              <span>{t.modes[m]}</span>
            </button>
          ))}
          <button
            type="button"
            className={`mp-filter-chip ${
              OTHER_FILTER_MODES.some((m) => modeFilters[m]) ? 'is-on' : 'is-off'
            }`}
            onClick={() => setShowOtherFilters((v) => !v)}
            aria-expanded={showOtherFilters}
            title={language === 'th' ? 'ประเภทอื่น ๆ' : 'Other modes'}
          >
            <Plus size={13} />
            <span>{language === 'th' ? 'อื่น ๆ' : 'Others'}</span>
          </button>
        </div>
        {showOtherFilters && (
          <div className="mp-mode-grid" style={{ marginTop: 6 }}>
            {OTHER_FILTER_MODES.map((m) => (
              <button
                key={m}
                type="button"
                className={`mp-filter-chip ${modeFilters[m] ? 'is-on' : 'is-off'}`}
                onClick={() => toggleModeFilter(m)}
                title={t.modes[m]}
              >
                <ModeIcon mode={m} size={13} />
                <span>{t.modes[m]}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {isCreating && (
        <form className="mp-create-form" onSubmit={handleSubmit}>
          <label className="mp-label">{t.sidebar.modeLabel}</label>
          <div className="mp-mode-grid">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                className={`mp-mode-chip ${mode === m ? 'is-selected' : ''}`}
                onClick={() => handleModePick(m)}
              >
                <ModeIcon mode={m} size={14} />
                <span>{t.modes[m]}</span>
              </button>
            ))}
          </div>

          <SystemPicker
            mode={mode}
            value={system}
            onChange={setSystem}
            label={t.sidebar.systemLabel}
            placeholder={t.sidebar.systemPlaceholder}
          />

          <div className="mp-field-grid">
            <input
              type="text"
              className="mp-input"
              placeholder={language === 'th' ? 'หมายเลขสาย (เช่น 4A, 7ก)' : 'Route no. (e.g. 4A)'}
              value={routeNumber}
              onChange={(e) => setRouteNumber(e.target.value.slice(0, 4))}
              maxLength={4}
            />
            <input
              type="text"
              className="mp-input"
              placeholder={t.sidebar.lineCode}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={8}
            />
          </div>
          <input
            type="text"
            className="mp-input"
            placeholder={t.sidebar.lineNameTh}
            value={nameTh}
            onChange={(e) => setNameTh(e.target.value)}
          />
          <input
            type="text"
            className="mp-input"
            placeholder={t.sidebar.lineNameEn}
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
          />

          <label className="mp-label">{t.sidebar.colorLabel}</label>
          <div className="mp-color-row">
            <input
              type="color"
              className="mp-color-wheel"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-label={t.sidebar.colorLabel}
            />
            <input
              type="text"
              className="mp-input mp-hex-input"
              value={color.toUpperCase()}
              onChange={(e) => {
                if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                  setColor(e.target.value);
                }
              }}
            />
          </div>

          <div className="mp-preset-row">
            {BANGKOK_COLOR_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`mp-swatch ${color.toLowerCase() === preset.toLowerCase() ? 'is-active' : ''}`}
                style={{ backgroundColor: preset }}
                onClick={() => setColor(preset)}
                title={preset}
              />
            ))}
          </div>

          {mode === 'ferry' && (
            <>
              <label className="mp-label">
                <Flag size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                {t.sidebar.flagColorLabel}
              </label>
              <div className="mp-color-row">
                <input
                  type="color"
                  className="mp-color-wheel"
                  value={flagColor}
                  onChange={(e) => setFlagColor(e.target.value)}
                  aria-label={t.sidebar.flagColorLabel}
                />
                <input
                  type="text"
                  className="mp-input mp-hex-input"
                  value={flagColor.toUpperCase()}
                  onChange={(e) => {
                    if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                      setFlagColor(e.target.value);
                    }
                  }}
                />
              </div>
            </>
          )}

          <div className="mp-form-actions">
            <button
              type="button"
              className="mp-btn-ghost"
              onClick={() => setIsCreating(false)}
            >
              {t.sidebar.cancel}
            </button>
            <button type="submit" className="mp-btn-primary">
              {t.sidebar.createLine}
            </button>
          </div>
        </form>
      )}

      {!isCreating && (
        <div className="mp-line-list">
          {lineList.length === 0 ? (
            <div className="mp-list-empty">{t.sidebar.noLinesYet}</div>
          ) : (
            (() => {
              const groups: Array<{ key: string; label: string; items: TransitLine[] }> = [];
              const groupMap = new Map<string, { key: string; label: string; items: TransitLine[] }>();
              lineList.forEach((line) => {
                const sys = line.system?.trim() || '';
                const key = sys || UNCATEGORIZED_KEY;
                const label = sys
                  ? formatSystemLabel(sys, language)
                  : language === 'th'
                    ? 'ไม่มีหมวดหมู่'
                    : 'Uncategorized';
                let grp = groupMap.get(key);
                if (!grp) {
                  grp = { key, label, items: [] };
                  groupMap.set(key, grp);
                  groups.push(grp);
                }
                grp.items.push(line);
              });

              return groups.map((grp) => {
                const isCollapsed = Boolean(collapsedGroups[grp.key]);
                const isGroupDragOver = dragOverGroupKey === grp.key;
                const targetSystem = grp.key === UNCATEGORIZED_KEY ? '' : grp.key;

                return (
                  <div key={grp.key} className="mp-cat-group">
                    <button
                      type="button"
                      className={`mp-cat-header ${isGroupDragOver ? 'is-drag-over' : ''}`}
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [grp.key]: !prev[grp.key],
                        }))
                      }
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverGroupKey !== grp.key) setDragOverGroupKey(grp.key);
                      }}
                      onDragLeave={() => {
                        if (dragOverGroupKey === grp.key) setDragOverGroupKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const fromId =
                          draggedLineId || e.dataTransfer.getData('text/plain');
                        if (fromId) {
                          updateLine(fromId, { system: targetSystem });
                        }
                        setDraggedLineId(null);
                        setDragOverLineId(null);
                        setDragOverGroupKey(null);
                      }}
                    >
                      <span className="mp-cat-title">
                        {isCollapsed ? (
                          <ChevronRight size={13} />
                        ) : (
                          <ChevronDown size={13} />
                        )}
                        <span>{grp.label}</span>
                      </span>
                      <span className="mp-cat-count">{grp.items.length}</span>
                    </button>

                    {!isCollapsed && (
                      <div className="mp-cat-items">
                        {grp.items.map((line) => {
                          const isActive = line.id === activeLineId;
                          const isDragging = draggedLineId === line.id;
                          const isDragOver =
                            dragOverLineId === line.id && draggedLineId !== line.id;
                          const stCount = new Set(getLineStationIds(line)).size;
                          return (
                            <div
                              key={line.id}
                              draggable
                              onDragStart={(e) => {
                                setDraggedLineId(line.id);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', line.id);
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverLineId !== line.id) {
                                  setDragOverLineId(line.id);
                                }
                              }}
                              onDragLeave={() => {
                                if (dragOverLineId === line.id) setDragOverLineId(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const fromId =
                                  draggedLineId || e.dataTransfer.getData('text/plain');
                                if (fromId && fromId !== line.id) {
                                  const fromLine = lines[fromId];
                                  const fromSys = fromLine?.system?.trim() || '';
                                  if (fromSys !== targetSystem) {
                                    updateLine(fromId, { system: targetSystem });
                                  }
                                  reorderLines(fromId, line.id);
                                }
                                setDraggedLineId(null);
                                setDragOverLineId(null);
                                setDragOverGroupKey(null);
                              }}
                              onDragEnd={() => {
                                setDraggedLineId(null);
                                setDragOverLineId(null);
                                setDragOverGroupKey(null);
                              }}
                              className={`mp-line-item ${isActive ? 'is-active' : ''} ${isDragging ? 'is-dragging' : ''} ${isDragOver ? 'is-drag-over' : ''} ${line.code ? 'has-code' : ''}`}
                              onClick={() => {
                                setActiveLineId(isActive ? null : line.id);
                                setToolMode('draw');
                              }}
                              title={
                                isActive
                                  ? language === 'th'
                                    ? 'คลิกซ้ำเพื่อยกเลิกเลือกสาย (วางสถานีอิสระ)'
                                    : 'Click again to deselect (place free stations)'
                                  : undefined
                              }
                            >
                              <span
                                className="mp-drag-handle"
                                title={
                                  language === 'th'
                                    ? 'ลากเพื่อจัดลำดับ / ย้ายหมวดหมู่'
                                    : 'Drag to reorder / move category'
                                }
                                onClick={(e) => e.stopPropagation()}
                              >
                                <GripVertical size={13} />
                              </span>
                              {line.routeNumber ? (
                                <span
                                  className="mp-line-num-circle"
                                  style={getLineBadgeStyle(line.color)}
                                >
                                  {line.routeNumber}
                                </span>
                              ) : (
                                <span
                                  className="mp-line-color-dot"
                                  style={{ backgroundColor: line.color }}
                                />
                              )}
                              <div className="mp-line-info">
                                <div className="mp-line-name">
                                  <PipeText
                                    text={
                                      language === 'th' ? line.nameTh : line.nameEn
                                    }
                                  />
                                </div>
                                <div className="mp-line-meta">
                                  <ModeIcon mode={line.mode} size={12} />
                                  <span>{t.modes[line.mode]}</span>
                                  {line.mode === 'ferry' && line.flagColor && (
                                    <span
                                      className="mp-flag-dot"
                                      style={{ backgroundColor: line.flagColor }}
                                      title={t.sidebar.flagColorLabel}
                                    />
                                  )}
                                  <span>·</span>
                                  <span>
                                    {stCount} {t.sidebar.stationsCount}
                                  </span>
                                  {(() => {
                                    if (stCount < 2) return null;
                                    const span = getActiveLineSpan(line, stations, clockMinutes);
                                    if (!span.canOperate) {
                                      return (
                                        <span className="mp-vline-closed-tag">
                                          {language === 'th' ? 'ปิดเส้นทาง' : 'Suspended'}
                                        </span>
                                      );
                                    }
                                    if (span.trimmedOrigin || span.trimmedDest) {
                                      return (
                                        <span
                                          className="mp-vline-closed-tag"
                                          style={{
                                            backgroundColor: 'rgba(245, 158, 11, 0.16)',
                                            color: '#b45309',
                                          }}
                                        >
                                          {language === 'th' ? 'ตัดช่วง' : 'Short-turn'}
                                        </span>
                                      );
                                    }
                                    return null;
                                  })()}
                                </div>
                              </div>
                              <div
                                className="mp-line-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  className="mp-mini-btn"
                                  onClick={() => toggleLineVisibility(line.id)}
                                  title={line.visible ? 'Hide' : 'Show'}
                                >
                                  {line.visible ? (
                                    <Eye size={14} />
                                  ) : (
                                    <EyeOff size={14} />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className="mp-mini-btn is-danger"
                                  onClick={() => {
                                    if (window.confirm(t.sidebar.confirmDeleteLine)) {
                                      deleteLine(line.id);
                                    }
                                  }}
                                  title={t.sidebar.deleteLine}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                              {line.code && (
                                <span
                                  className="mp-line-code-br"
                                  style={getLineBadgeStyle(line.color)}
                                >
                                  {line.code}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              });
            })()
          )}
        </div>
      )}

      {!isCreating && lineList.length > 0 && (
        <div className="mp-sidebar-footer">
          <button
            type="button"
            className="mp-btn-ghost is-danger"
            onClick={() => {
              if (window.confirm(t.sidebar.confirmClearAll)) {
                clearAll();
              }
            }}
          >
            <Trash2 size={14} />
            <span>{t.sidebar.clearAll}</span>
          </button>
        </div>
      )}
      </>
      )}
    </aside>
  );
}
