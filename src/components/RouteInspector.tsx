import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Flag,
  Layers,
} from 'lucide-react';
import {
  getLineStationIds,
  getLinesPassingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { lineDistanceKm, polylineDistanceKm } from '../utils/geometry';
import {
  formatDistanceValue,
  formatSpeed,
  getDistanceUnitLabel,
} from '../utils/units';
import { TRANSLATIONS } from '../i18n/translations';
import {
  MODE_META,
  type TrackGrade,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import { AnimatedNumber } from './AnimatedNumber';
import { ALL_TRANSIT_MODES, ModeIcon } from './ModeIcon';
import { PipeText } from './PipeText';
import { SystemPicker } from './SystemPicker';

const GRADES: TrackGrade[] = ['elevated', 'at-grade', 'underground'];

export function RouteInspector() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const activeLineId = useTransitStore((s) => s.activeLineId);
  const defaultGrade = useTransitStore((s) => s.defaultGrade);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const speedUnit = useTransitStore((s) => s.speedUnit);

  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const setSelectedStationId = useTransitStore((s) => s.setSelectedStationId);
  const setDefaultGrade = useTransitStore((s) => s.setDefaultGrade);
  const setSegmentGrade = useTransitStore((s) => s.setSegmentGrade);
  const setSegmentGradeRange = useTransitStore((s) => s.setSegmentGradeRange);
  const updateLine = useTransitStore((s) => s.updateLine);
  const updateLineColor = useTransitStore((s) => s.updateLineColor);
  const updateLineFlagColor = useTransitStore((s) => s.updateLineFlagColor);
  const updateLineVehicleCount = useTransitStore((s) => s.updateLineVehicleCount);
  const updateLineStyle = useTransitStore((s) => s.updateLineStyle);
  const openTimetable = useTransitStore((s) => s.openTimetable);

  const [rangeFromId, setRangeFromId] = useState('');
  const [rangeToId, setRangeToId] = useState('');
  const [rangeGrade, setRangeGrade] = useState<TrackGrade>('elevated');
  const [showPerSegment, setShowPerSegment] = useState(false);
  const [reverseDiagram, setReverseDiagram] = useState(false);

  const activeLineForEffect = activeLineId ? lines[activeLineId] : undefined;
  const activeStationIdsKey = activeLineForEffect
    ? getLineStationIds(activeLineForEffect).join('|')
    : '';

  useEffect(() => {
    if (!activeLineForEffect) {
      setRangeFromId('');
      setRangeToId('');
      return;
    }
    const ids = getLineStationIds(activeLineForEffect);
    if (ids.length >= 2) {
      if (!ids.includes(rangeFromId)) setRangeFromId(ids[0]);
      if (!ids.includes(rangeToId)) setRangeToId(ids[ids.length - 1]);
    } else {
      setRangeFromId(ids[0] ?? '');
      setRangeToId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLineId, activeStationIdsKey]);

  const t = TRANSLATIONS[language];
  if (!rightPanelOpen) return null;

  const lineList = Object.values(lines);
  const activeLine: TransitLine | undefined = activeLineId
    ? lines[activeLineId]
    : undefined;
  const distUnitLabel = getDistanceUnitLabel(distanceUnit, language);

  const computeLineDistance = (line: TransitLine): number =>
    formatDistanceValue(lineDistanceKm(line, stations), distanceUnit);

  const renderActiveLineAnalytics = (line: TransitLine) => {
    const rawStationIds = getLineStationIds(line);
    const uniqueCount = new Set(rawStationIds).size;
    const orderedIds = reverseDiagram ? [...rawStationIds].reverse() : rawStationIds;
    const originSt = orderedIds[0] ? stations[orderedIds[0]] : undefined;
    const destSt =
      orderedIds.length > 1
        ? stations[orderedIds[orderedIds.length - 1]]
        : undefined;

    const totalKm = lineDistanceKm(line, stations);
    const speedKmh = MODE_META[line.mode].defaultSpeedKmh;
    const travelMin = totalKm > 0 ? Math.max(1, Math.round((totalKm / speedKmh) * 60)) : 0;
    const vehicles = line.vehicleCount ?? 2;
    const roundTripMin = Math.max(6, ((Math.max(1, totalKm) * 2) / speedKmh) * 60);
    const headwayMin = vehicles > 0 ? Math.max(2, Math.round(roundTripMin / vehicles)) : 0;
    const hubsOnLine = Array.from(new Set(rawStationIds)).filter(
      (id) => getLinesPassingStation(lines, id).length >= 2
    ).length;
    const realSegs = line.segments.filter((s) => s.fromStationId !== s.toStationId);
    const totalWaypoints = realSegs.reduce((s, seg) => s + seg.waypoints.length, 0);
    const elCount = realSegs.filter((s) => s.grade === 'elevated').length;
    const agCount = realSegs.filter((s) => s.grade === 'at-grade').length;
    const ugCount = realSegs.filter((s) => s.grade === 'underground').length;
    const segTotal = Math.max(1, realSegs.length);

    return (
      <div className="mp-control-block mp-analytics-card">
        <div className="mp-analytics-grid">
          <div className="mp-stat-box">
            <span className="mp-stat-num">{uniqueCount}</span>
            <span className="mp-stat-lbl">{t.sidebar.stationsCount}</span>
          </div>
          <div className="mp-stat-box">
            <span className="mp-stat-num">{hubsOnLine}</span>
            <span className="mp-stat-lbl">{t.legend.hubs}</span>
          </div>
          <div className="mp-stat-box">
            <span className="mp-stat-num">{travelMin > 0 ? `${travelMin}m` : '—'}</span>
            <span className="mp-stat-lbl">{language === 'th' ? 'เวลาเดินทาง' : 'Travel'}</span>
          </div>
          <div className="mp-stat-box">
            <span className="mp-stat-num">{headwayMin > 0 ? `${headwayMin}m` : '—'}</span>
            <span className="mp-stat-lbl">{language === 'th' ? 'ความถี่' : 'Headway'}</span>
          </div>
        </div>

        {realSegs.length > 0 && (
          <div
            className="mp-grade-bar-visual"
            title={`Elevated ${elCount} · At-grade ${agCount} · Underground ${ugCount}`}
          >
            {elCount > 0 && (
              <span className="mp-gb-el" style={{ width: `${(elCount / segTotal) * 100}%` }} />
            )}
            {agCount > 0 && (
              <span className="mp-gb-ag" style={{ width: `${(agCount / segTotal) * 100}%` }} />
            )}
            {ugCount > 0 && (
              <span className="mp-gb-ug" style={{ width: `${(ugCount / segTotal) * 100}%` }} />
            )}
          </div>
        )}

        <div className="mp-analytics-meta-row">
          <span>
            {totalWaypoints} {t.inspector.waypointsCount}
          </span>
          {originSt && destSt && (
            <button
              type="button"
              className="mp-link-btn mp-dir-swap-btn"
              onClick={() => setReverseDiagram((v) => !v)}
              title={language === 'th' ? 'สลับทิศทาง ขาไป / ขากลับ' : 'Reverse direction'}
            >
              <ArrowLeftRight size={12} />
              <span>{reverseDiagram ? (language === 'th' ? 'ขากลับ' : 'Return') : (language === 'th' ? 'ขาไป' : 'Outbound')}</span>
            </button>
          )}
        </div>

        {orderedIds.length > 0 && (
          <div className="mp-vline-wrap">
            {originSt && destSt && (
              <div className="mp-vline-terminus-bar">
                <span>
                  {originSt.code} ({language === 'th' ? originSt.nameTh : originSt.nameEn})
                </span>
                <strong>→</strong>
                <span>
                  {destSt.code} ({language === 'th' ? destSt.nameTh : destSt.nameEn})
                </span>
              </div>
            )}

            <div className="mp-vline-list">
              {orderedIds.map((sid, idx) => {
                const st = stations[sid];
                if (!st) return null;
                const isFirst = idx === 0;
                const isLast = idx === orderedIds.length - 1;
                const passing = getLinesPassingStation(lines, sid);
                const isHub = passing.length >= 2;

                return (
                  <button
                    key={`${sid}-${idx}`}
                    type="button"
                    className="mp-vline-row"
                    onClick={() => setSelectedStationId(sid)}
                  >
                    <span className="mp-vline-track">
                      {!isFirst && (
                        <i
                          className="mp-vline-seg is-top"
                          style={{ backgroundColor: line.color }}
                        />
                      )}
                      {!isLast && (
                        <i
                          className="mp-vline-seg is-bottom"
                          style={{ backgroundColor: line.color }}
                        />
                      )}
                      <span
                        className={`mp-vline-dot ${isHub ? 'is-hub' : ''} ${isFirst || isLast ? 'is-end' : ''}`}
                        style={{
                          borderColor: line.color,
                          backgroundColor: isFirst || isLast ? line.color : undefined,
                        }}
                      />
                    </span>

                    <span className="mp-vline-content">
                      <span className="mp-vline-code">{st.code}</span>
                      <span className="mp-vline-name">
                        {language === 'th' ? st.nameTh : st.nameEn}
                      </span>
                      {(isFirst || isLast) && orderedIds.length >= 2 && (
                        <span className="mp-vline-tag">
                          {isFirst
                            ? language === 'th'
                              ? 'ต้นทาง'
                              : 'Origin'
                            : language === 'th'
                              ? 'ปลายทาง'
                              : 'Dest.'}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="mp-inspector">
      <div className="mp-inspector-header">
        <div className="mp-inspector-title">
          <Layers size={15} />
          <h2>{t.inspector.title}</h2>
        </div>
        {activeLine && (
          <button
            type="button"
            className="mp-link-btn"
            onClick={() => setActiveLineId(null)}
          >
            <ArrowLeft size={13} />
            <span>{t.inspector.backToList}</span>
          </button>
        )}
      </div>

      <div className="mp-grade-bar">
        <span className="mp-label">{t.inspector.defaultGrade}</span>
        <div className="mp-grade-pills">
          {GRADES.map((g) => (
            <button
              key={g}
              type="button"
              className={`mp-grade-pill ${defaultGrade === g ? 'is-active' : ''}`}
              onClick={() => setDefaultGrade(g)}
            >
              {t.grades[g]}
            </button>
          ))}
        </div>
      </div>

      <div className="mp-inspector-body">
        {lineList.length === 0 ? (
          <div className="mp-list-empty">{t.inspector.empty}</div>
        ) : activeLine ? (
          <div className="mp-detail-view">
            <div className="mp-detail-head">
              <span
                className="mp-line-badge"
                style={{ backgroundColor: activeLine.color }}
              >
                {activeLine.code}
              </span>
              <div className="mp-line-info">
                <div className="mp-line-name">
                  <PipeText text={language === 'th' ? activeLine.nameTh : activeLine.nameEn} />
                </div>
                <div className="mp-line-meta">
                  <ModeIcon mode={activeLine.mode} size={12} />
                  <span>{t.modes[activeLine.mode]}</span>
                  {activeLine.system && (
                    <span className="mp-system-tag">{activeLine.system}</span>
                  )}
                  <span>·</span>
                  <span>
                    <AnimatedNumber value={computeLineDistance(activeLine)} decimals={2} />{' '}
                    {distUnitLabel}
                  </span>
                  <span>·</span>
                  <span>
                    {formatSpeed(MODE_META[activeLine.mode].defaultSpeedKmh, speedUnit, language)}
                  </span>
                </div>
              </div>
            </div>

            {renderActiveLineAnalytics(activeLine)}

            <button
              type="button"
              className="mp-btn-ghost mp-tt-trigger"
              onClick={() => openTimetable(activeLine.id)}
            >
              <CalendarClock size={14} />
              <span>{t.stationCard.openTimetable}</span>
            </button>

            {/* Full Editable Line Details */}
            <div className="mp-control-block">
              <span className="mp-label">{t.inspector.editLineTitle}</span>
              <input
                type="text"
                className="mp-input"
                placeholder={t.sidebar.lineCode}
                value={activeLine.code}
                onChange={(e) =>
                  updateLine(activeLine.id, { code: e.target.value.toUpperCase() })
                }
                maxLength={8}
              />
              <input
                type="text"
                className="mp-input"
                placeholder={t.sidebar.lineNameTh}
                value={activeLine.nameTh}
                onChange={(e) =>
                  updateLine(activeLine.id, { nameTh: e.target.value })
                }
              />
              <input
                type="text"
                className="mp-input"
                placeholder={t.sidebar.lineNameEn}
                value={activeLine.nameEn}
                onChange={(e) =>
                  updateLine(activeLine.id, { nameEn: e.target.value })
                }
              />
              <select
                className="mp-select-input"
                value={activeLine.mode}
                onChange={(e) =>
                  updateLine(activeLine.id, {
                    mode: e.target.value as TransitMode,
                    system: '',
                  })
                }
              >
                {ALL_TRANSIT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {t.modes[m]}
                  </option>
                ))}
              </select>

              <SystemPicker
                mode={activeLine.mode}
                value={activeLine.system ?? ''}
                onChange={(val) => updateLine(activeLine.id, { system: val })}
                label={t.sidebar.systemLabel}
                placeholder={t.sidebar.systemPlaceholder}
              />
            </div>

            <div className="mp-inline-colors">
              <label className="mp-inline-color-field">
                <span>{t.inspector.editColor}</span>
                <input
                  type="color"
                  className="mp-color-wheel-sm"
                  value={activeLine.color}
                  onChange={(e) => updateLineColor(activeLine.id, e.target.value)}
                />
              </label>

              {activeLine.mode === 'ferry' && (
                <label className="mp-inline-color-field">
                  <span>
                    <Flag size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                    {t.inspector.ferryFlag}
                  </span>
                  <input
                    type="color"
                    className="mp-color-wheel-sm"
                    value={activeLine.flagColor || activeLine.color}
                    onChange={(e) => updateLineFlagColor(activeLine.id, e.target.value)}
                  />
                </label>
              )}
            </div>

            <div className="mp-control-block">
              <div className="mp-control-row">
                <span className="mp-label">{t.inspector.vehiclesLabel}</span>
                <strong>
                  {activeLine.vehicleCount ?? 2}{' '}
                  <small style={{ fontWeight: 400, opacity: 0.7 }}>
                    (
                    {Object.values(lines).reduce(
                      (sum, l) => sum + (l.vehicleCount ?? 2),
                      0
                    )}
                    /120)
                  </small>
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={activeLine.vehicleCount ?? 2}
                onChange={(e) =>
                  updateLineVehicleCount(activeLine.id, parseInt(e.target.value, 10))
                }
              />
            </div>

            <div className="mp-control-block">
              <span className="mp-label">{t.inspector.lineStyleLabel}</span>
              <div className="mp-grade-pills" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                {(['polyline', 'smooth'] as const).map((styleOpt) => (
                  <button
                    key={styleOpt}
                    type="button"
                    className={`mp-grade-pill is-sm ${(activeLine.lineStyle ?? 'polyline') === styleOpt ? 'is-active' : ''}`}
                    onClick={() => updateLineStyle(activeLine.id, styleOpt)}
                  >
                    {t.lineStyles[styleOpt]}
                  </button>
                ))}
              </div>
            </div>

            <div className="mp-section-label">{t.inspector.segmentsTitle}</div>

            {(() => {
              const realSegs = activeLine.segments.filter(
                (s) => s.fromStationId !== s.toStationId
              );
              if (realSegs.length === 0) {
                return <div className="mp-list-empty">{t.inspector.noSegments}</div>;
              }
              const orderedIds = getLineStationIds(activeLine);

              // Merge consecutive segments with the same grade into clean readable ranges
              const mergedRanges: Array<{
                fromId: string;
                toId: string;
                grade: TrackGrade;
                count: number;
              }> = [];
              realSegs.forEach((seg) => {
                const last = mergedRanges[mergedRanges.length - 1];
                if (last && last.grade === seg.grade) {
                  last.toId = seg.toStationId;
                  last.count += 1;
                } else {
                  mergedRanges.push({
                    fromId: seg.fromStationId,
                    toId: seg.toStationId,
                    grade: seg.grade,
                    count: 1,
                  });
                }
              });

              const effFrom = orderedIds.includes(rangeFromId)
                ? rangeFromId
                : orderedIds[0];
              const effTo = orderedIds.includes(rangeToId)
                ? rangeToId
                : orderedIds[orderedIds.length - 1];

              return (
                <div className="mp-control-block mp-grade-range-card">
                  {/* Merged grade range summary */}
                  <div className="mp-grade-range-summary">
                    {mergedRanges.map((r, idx) => {
                      const fSt = stations[r.fromId];
                      const tSt = stations[r.toId];
                      if (!fSt || !tSt) return null;
                      return (
                        <button
                          key={`${r.fromId}-${r.toId}-${idx}`}
                          type="button"
                          className="mp-range-chip"
                          onClick={() => {
                            setRangeFromId(r.fromId);
                            setRangeToId(r.toId);
                            setRangeGrade(r.grade);
                          }}
                          title={
                            language === 'th'
                              ? 'คลิกเพื่อเลือกช่วงนี้แก้ไข'
                              : 'Click to edit this range'
                          }
                        >
                          <strong>
                            {fSt.code} → {tSt.code}
                          </strong>
                          <span className="mp-range-chip-meta">
                            <span className={`mp-grade-chip is-${r.grade}`}>
                              {t.grades[r.grade]}
                            </span>
                            <span>
                              ({r.count} {language === 'th' ? 'ช่วง' : 'seg'})
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Range Picker */}
                  <div className="mp-range-selects">
                    <select
                      className="mp-select-input"
                      value={effFrom}
                      onChange={(e) => setRangeFromId(e.target.value)}
                    >
                      {orderedIds.map((sid) => {
                        const st = stations[sid];
                        if (!st) return null;
                        return (
                          <option key={`from-${sid}`} value={sid}>
                            {st.code}
                          </option>
                        );
                      })}
                    </select>
                    <span className="mp-range-arrow">→</span>
                    <select
                      className="mp-select-input"
                      value={effTo}
                      onChange={(e) => setRangeToId(e.target.value)}
                    >
                      {orderedIds.map((sid) => {
                        const st = stations[sid];
                        if (!st) return null;
                        return (
                          <option key={`to-${sid}`} value={sid}>
                            {st.code}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="mp-grade-pills">
                    {GRADES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`mp-grade-pill is-sm ${rangeGrade === g ? 'is-active' : ''}`}
                        onClick={() => setRangeGrade(g)}
                      >
                        {t.grades[g]}
                      </button>
                    ))}
                  </div>

                  <div className="mp-range-actions">
                    <button
                      type="button"
                      className="mp-btn-primary mp-range-apply-btn"
                      disabled={effFrom === effTo}
                      onClick={() =>
                        setSegmentGradeRange(activeLine.id, effFrom, effTo, rangeGrade)
                      }
                    >
                      {language === 'th' ? 'ใช้กับช่วงนี้' : 'Apply to range'}
                    </button>
                    <button
                      type="button"
                      className="mp-btn-ghost mp-range-all-btn"
                      onClick={() =>
                        setSegmentGradeRange(
                          activeLine.id,
                          orderedIds[0],
                          orderedIds[orderedIds.length - 1],
                          rangeGrade
                        )
                      }
                    >
                      {language === 'th' ? 'ทั้งสาย' : 'Whole line'}
                    </button>
                  </div>

                  <button
                    type="button"
                    className="mp-seg-toggle-btn"
                    onClick={() => setShowPerSegment((v) => !v)}
                  >
                    <span>
                      {language === 'th'
                        ? `ดูรายละเอียดรายช่วง (${realSegs.length})`
                        : `Individual segments (${realSegs.length})`}
                    </span>
                    {showPerSegment ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>

                  {showPerSegment && (
                    <div className="mp-segment-list">
                      {realSegs.map((seg) => {
                        const fromSt = stations[seg.fromStationId];
                        const toSt = stations[seg.toStationId];
                        if (!fromSt || !toSt) return null;
                        const segDist = formatDistanceValue(
                          polylineDistanceKm([
                            fromSt.coordinates,
                            ...seg.waypoints,
                            toSt.coordinates,
                          ]),
                          distanceUnit
                        );
                        return (
                          <div key={seg.id} className="mp-segment-item">
                            <div className="mp-segment-route">
                              <strong>
                                {fromSt.code} → {toSt.code}
                              </strong>
                              <span>
                                {segDist.toFixed(2)} {distUnitLabel}
                                {seg.waypoints.length > 0
                                  ? ` · ${seg.waypoints.length} ${t.inspector.waypointsCount}`
                                  : ''}
                              </span>
                            </div>
                            <div className="mp-grade-pills">
                              {GRADES.map((g) => (
                                <button
                                  key={g}
                                  type="button"
                                  className={`mp-grade-pill is-sm ${seg.grade === g ? 'is-active' : ''}`}
                                  onClick={() => setSegmentGrade(activeLine.id, seg.id, g)}
                                >
                                  {t.grades[g]}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="mp-route-summary-list">
            {lineList.map((line) => {
              const stCount = new Set(getLineStationIds(line)).size;
              const dist = computeLineDistance(line);
              const realSegs = line.segments.filter(
                (s) => s.fromStationId !== s.toStationId
              );
              const elevatedCount = realSegs.filter((s) => s.grade === 'elevated').length;
              const atGradeCount = realSegs.filter((s) => s.grade === 'at-grade').length;
              const undergroundCount = realSegs.filter((s) => s.grade === 'underground').length;

              return (
                <button
                  key={line.id}
                  type="button"
                  className="mp-summary-card"
                  onClick={() => setActiveLineId(line.id)}
                >
                  <div className="mp-summary-top">
                    <span
                      className="mp-line-badge"
                      style={{ backgroundColor: line.color }}
                    >
                      {line.code}
                    </span>
                    <div className="mp-line-info">
                      <div className="mp-line-name">
                        <PipeText text={language === 'th' ? line.nameTh : line.nameEn} />
                      </div>
                      <div className="mp-line-meta">
                        <ModeIcon mode={line.mode} size={12} />
                        <span>{t.modes[line.mode]}</span>
                        {line.system && (
                          <span className="mp-system-tag">{line.system}</span>
                        )}
                        {line.mode === 'ferry' && line.flagColor && (
                          <span
                            className="mp-flag-pill"
                            style={{ backgroundColor: line.flagColor }}
                          >
                            <Flag size={10} />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mp-summary-stats">
                    <span>
                      <AnimatedNumber value={stCount} /> {t.sidebar.stationsCount}
                    </span>
                    <span>
                      <AnimatedNumber value={dist} decimals={2} /> {distUnitLabel}
                    </span>
                  </div>
                  {realSegs.length > 0 && (
                    <div className="mp-summary-grades">
                      {elevatedCount > 0 && (
                        <span className="mp-grade-chip is-elevated">
                          {t.grades.elevated} {elevatedCount}
                        </span>
                      )}
                      {atGradeCount > 0 && (
                        <span className="mp-grade-chip is-at-grade">
                          {t.grades['at-grade']} {atGradeCount}
                        </span>
                      )}
                      {undergroundCount > 0 && (
                        <span className="mp-grade-chip is-underground">
                          {t.grades.underground} {undergroundCount}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
