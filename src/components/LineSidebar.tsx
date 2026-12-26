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
  const stations = useTransitStore((s) => s.stations);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const activeLineId = useTransitStore((s) => s.activeLineId);
  const modeFilters = useTransitStore((s) => s.modeFilters);
  const createLine = useTransitStore((s) => s.createLine);
  const updateLine = useTransitStore((s) => s.updateLine);
  const deleteLine = useTransitStore((s) => s.deleteLine);
  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const setToolMode = useTransitStore((s) => s.setToolMode);
  const toggleLineVisibility = useTransitStore((s) => s.toggleLineVisibility);
  const toggleModeFilter = useTransitStore((s) => s.toggleModeFilter);
  const reorderLines = useTransitStore((s) => s.reorderLines);
  const reorderGroups = useTransitStore((s) => s.reorderGroups);
  const clearAll = useTransitStore((s) => s.clearAll);

  const t = TRANSLATIONS[language];
  const lineList = Object.values(lines);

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
  const [draggedGroupKey, setDraggedGroupKey] = useState<string | null>(null);
  const [dragOverLineId, setDragOverLineId] = useState<string | null>(null);
  const [dragOverGroupKey, setDragOverGroupKey] = useState<string | null>(null);
  const [collapsedBranches, setCollapsedBranches] = useState<Record<string, boolean>>({});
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
        <h2>{t.sidebar.linesTitle}</h2>
        <button
          type="button"
          className="mp-btn-primary"
          onClick={() => setIsCreating((v) => !v)}
        >
          <Plus size={15} />
          <span>{t.sidebar.newLine}</span>
        </button>
      </div>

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
              const filteredLines = lineList.filter((line) => modeFilters[line.mode] !== false);
              if (filteredLines.length === 0) {
                return (
                  <div className="mp-list-empty">
                    {language === 'th'
                      ? 'ไม่มีสายในประเภทที่กรองอยู่'
                      : 'No lines match the active mode filters'}
                  </div>
                );
              }
              const groups: Array<{ key: string; label: string; items: TransitLine[] }> = [];
              const groupMap = new Map<string, { key: string; label: string; items: TransitLine[] }>();
              filteredLines.forEach((line) => {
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
                const allHidden = grp.items.every((l) => !l.visible);

                return (
                  <div key={grp.key} className="mp-cat-group">
                    <div
                      role="button"
                      tabIndex={0}
                      draggable
                      className={`mp-cat-header ${isGroupDragOver ? 'is-drag-over' : ''}`}
                      onDragStart={(e) => {
                        setDraggedGroupKey(grp.key);
                        setDraggedLineId(null);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/x-mp-group', grp.key);
                      }}
                      onDragEnd={() => {
                        setDraggedGroupKey(null);
                        setDragOverGroupKey(null);
                      }}
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [grp.key]: !prev[grp.key],
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCollapsedGroups((prev) => ({
                            ...prev,
                            [grp.key]: !prev[grp.key],
                          }));
                        }
                      }}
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
                        const fromGroup =
                          draggedGroupKey || e.dataTransfer.getData('text/x-mp-group');
                        if (fromGroup) {
                          if (fromGroup !== grp.key) {
                            reorderGroups(fromGroup, grp.key);
                          }
                        } else {
                          const fromId =
                            draggedLineId || e.dataTransfer.getData('text/plain');
                          if (fromId) {
                            updateLine(fromId, { system: targetSystem });
                          }
                        }
                        setDraggedGroupKey(null);
                        setDraggedLineId(null);
                        setDragOverLineId(null);
                        setDragOverGroupKey(null);
                      }}
                    >
                      <span className="mp-cat-title">
                        <GripVertical size={12} style={{ opacity: 0.45, flexShrink: 0 }} />
                        {isCollapsed ? (
                          <ChevronRight size={13} />
                        ) : (
                          <ChevronDown size={13} />
                        )}
                        <span>{grp.label}</span>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span className="mp-cat-count">{grp.items.length}</span>
                        <button
                          type="button"
                          className={`mp-mini-btn ${allHidden ? 'is-muted' : ''}`}
                          style={{ width: 20, height: 20, padding: 0 }}
                          title={
                            allHidden
                              ? language === 'th'
                                ? 'แสดงทุกสายในหมวดนี้'
                                : 'Show all lines in group'
                              : language === 'th'
                                ? 'ซ่อนทุกสายในหมวดนี้'
                                : 'Hide all lines in group'
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            grp.items.forEach((l) => {
                              if (allHidden ? !l.visible : l.visible) {
                                toggleLineVisibility(l.id);
                              }
                            });
                          }}
                        >
                          {allHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                      </span>
                    </div>

                    {!isCollapsed && (
                      <div className="mp-cat-items">
                        {(() => {
                          const byId = new Map(grp.items.map((l) => [l.id, l]));
                          const branchCounts = new Map<string, number>();
                          grp.items.forEach((l) => {
                            if (l.parentLineId && byId.has(l.parentLineId)) {
                              branchCounts.set(
                                l.parentLineId,
                                (branchCounts.get(l.parentLineId) ?? 0) + 1
                              );
                            }
                          });
                          const ordered: Array<{ line: typeof grp.items[number]; branchCount: number }> = [];
                          const used = new Set<string>();
                          grp.items.forEach((l) => {
                            if (used.has(l.id)) return;
                            if (l.parentLineId && byId.has(l.parentLineId)) return;
                            const bc = branchCounts.get(l.id) ?? 0;
                            ordered.push({ line: l, branchCount: bc });
                            used.add(l.id);
                            if (!collapsedBranches[l.id]) {
                              grp.items.forEach((c) => {
                                if (!used.has(c.id) && c.parentLineId === l.id) {
                                  ordered.push({ line: c, branchCount: 0 });
                                  used.add(c.id);
                                }
                              });
                            }
                          });
                          grp.items.forEach((l) => {
                            if (!used.has(l.id) && !(l.parentLineId && collapsedBranches[l.parentLineId])) {
                              ordered.push({ line: l, branchCount: 0 });
                            }
                          });
                          return ordered;
                        })().map(({ line, branchCount }) => {
                          const isActive = line.id === activeLineId;
                          const isDragging = draggedLineId === line.id;
                          const isDragOver =
                            dragOverLineId === line.id && draggedLineId !== line.id;
                          const isBranch = Boolean(line.parentLineId && lines[line.parentLineId]);
                          const isBranchesHidden = Boolean(collapsedBranches[line.id]);
                          const skippedSet = new Set(line.skippedStationIds ?? []);
                          const stCount = new Set(
                            getLineStationIds(line).filter((id) => !skippedSet.has(id))
                          ).size;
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
                              className={`mp-line-item ${isActive ? 'is-active' : ''} ${isDragging ? 'is-dragging' : ''} ${isDragOver ? 'is-drag-over' : ''} ${isBranch ? 'is-branch' : ''} ${line.code ? 'has-code' : ''}`}
                              style={
                                isBranch
                                  ? ({ '--branch-color': line.color } as React.CSSProperties)
                                  : undefined
                              }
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
                                  {isBranch && line.branchLabel && (
                                    <span className="mp-branch-pill">
                                      {line.branchLabel}
                                    </span>
                                  )}
                                  {!isBranch && branchCount > 0 && (
                                    <button
                                      type="button"
                                      className="mp-branch-toggle-btn"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCollapsedBranches((prev) => ({
                                          ...prev,
                                          [line.id]: !prev[line.id],
                                        }));
                                      }}
                                      title={
                                        isBranchesHidden
                                          ? language === 'th'
                                            ? 'แสดงสาขาย่อย'
                                            : 'Show branches'
                                          : language === 'th'
                                            ? 'ซ่อนสาขาย่อย'
                                            : 'Hide branches'
                                      }
                                    >
                                      {isBranchesHidden ? (
                                        <ChevronRight size={10} />
                                      ) : (
                                        <ChevronDown size={10} />
                                      )}
                                      <span>{branchCount}</span>
                                    </button>
                                  )}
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
    </aside>
  );
}
