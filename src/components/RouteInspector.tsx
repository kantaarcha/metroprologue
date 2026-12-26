import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Download,
  Flag,
  GitBranch,
  Layers,
  Maximize2,
  Navigation,
  Trash2,
} from 'lucide-react';
import { LineStripModal } from './LineStripModal';
import { exportSingleLineJson } from '../utils/backup';
import {
  getActiveStationList,
  getLineStationIds,
  getLinesStoppingStation,
  getStationCodeForLine,
  isLineClosedLoop,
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
  formatSystemLabel,
  MAX_TOTAL_VEHICLES,
  MAX_VEHICLES_PER_LINE,
  MODE_META,
  type TrackGrade,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import { resolveTimetableProfile } from '../constants/timetables';
import {
  getActiveLineSpan,
  getActiveScheduledTrips,
  isLineClosedByTerminus,
  isServiceOperating,
  isStationOpenAt,
} from '../utils/clock';
import { getLineBadgeStyle } from '../utils/color';
import { AnimatedNumber } from './AnimatedNumber';
import { ALL_TRANSIT_MODES, ModeIcon } from './ModeIcon';
import { PipeText } from './PipeText';
import { SystemPicker } from './SystemPicker';

const GRADES: TrackGrade[] = ['elevated', 'at-grade', 'underground'];

export function RouteInspector() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const transfers = useTransitStore((s) => s.transfers);
  const activeLineId = useTransitStore((s) => s.activeLineId);
  const defaultGrade = useTransitStore((s) => s.defaultGrade);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const speedUnit = useTransitStore((s) => s.speedUnit);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);

  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const setSelectedStationId = useTransitStore((s) => s.setSelectedStationId);
  const setDefaultGrade = useTransitStore((s) => s.setDefaultGrade);
  const removeLineSegment = useTransitStore((s) => s.removeLineSegment);
  const removeLineSegmentRange = useTransitStore((s) => s.removeLineSegmentRange);
  const updateLine = useTransitStore((s) => s.updateLine);
  const updateLineColor = useTransitStore((s) => s.updateLineColor);
  const updateLineFlagColor = useTransitStore((s) => s.updateLineFlagColor);
  const updateLineVehicleCount = useTransitStore((s) => s.updateLineVehicleCount);
  const updateLineStyle = useTransitStore((s) => s.updateLineStyle);
  const openTimetable = useTransitStore((s) => s.openTimetable);
  const copySegmentSliceFromLine = useTransitStore((s) => s.copySegmentSliceFromLine);
  const updateStationsGrade = useTransitStore((s) => s.updateStationsGrade);
  const toggleLineSkippedStation = useTransitStore((s) => s.toggleLineSkippedStation);
  const updateStation = useTransitStore((s) => s.updateStation);
  const upsertStationPlatform = useTransitStore((s) => s.upsertStationPlatform);
  const createBranchLine = useTransitStore((s) => s.createBranchLine);

  const [rangeFromId, setRangeFromId] = useState('');
  const [rangeToId, setRangeToId] = useState('');
  const [rangeGrade, setRangeGrade] = useState<TrackGrade>('elevated');
  const [showPerSegment, setShowPerSegment] = useState(false);
  const [reverseDiagram, setReverseDiagram] = useState(false);
  const [tripLineId, setTripLineId] = useState('');
  const [tripFromId, setTripFromId] = useState('');
  const [tripToId, setTripToId] = useState('');
  const [copySrcLineId, setCopySrcLineId] = useState('');
  const [copyFromStId, setCopyFromStId] = useState('');
  const [copyToStId, setCopyToStId] = useState('');
  const [stopPatternOpen, setStopPatternOpen] = useState(false);
  const [stripModalOpen, setStripModalOpen] = useState(false);
  const [branchFormOpen, setBranchFormOpen] = useState(false);
  const [branchLabelInput, setBranchLabelInput] = useState('');
  const [branchForkId, setBranchForkId] = useState('');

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
    const skippedSet = new Set(line.skippedStationIds ?? []);
    const uniqueStIds = Array.from(new Set(rawStationIds)).filter(
      (id) => Boolean(stations[id]) && !skippedSet.has(id)
    );
    const uniqueCount = uniqueStIds.length;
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
    const hubsOnLine = uniqueStIds.filter(
      (id) => getLinesStoppingStation(lines, id).length >= 2
    ).length;
    const realSegs = line.segments.filter((s) => s.fromStationId !== s.toStationId);
    const totalWaypoints = realSegs.reduce((s, seg) => s + seg.waypoints.length, 0);
    const elCount = uniqueStIds.filter((id) => (stations[id]?.grade ?? 'at-grade') === 'elevated').length;
    const agCount = uniqueStIds.filter((id) => (stations[id]?.grade ?? 'at-grade') === 'at-grade').length;
    const ugCount = uniqueStIds.filter((id) => (stations[id]?.grade ?? 'at-grade') === 'underground').length;
    const gradeTotal = Math.max(1, uniqueStIds.length);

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

        {uniqueStIds.length > 0 && (
          <>
            <div
              className="mp-grade-bar-visual"
              title={`${t.grades.elevated} ${elCount} · ${t.grades['at-grade']} ${agCount} · ${t.grades.underground} ${ugCount}`}
            >
              {elCount > 0 && (
                <span className="mp-gb-el" style={{ width: `${(elCount / gradeTotal) * 100}%` }} />
              )}
              {agCount > 0 && (
                <span className="mp-gb-ag" style={{ width: `${(agCount / gradeTotal) * 100}%` }} />
              )}
              {ugCount > 0 && (
                <span className="mp-gb-ug" style={{ width: `${(ugCount / gradeTotal) * 100}%` }} />
              )}
            </div>
            <div className="mp-grade-bar-legend">
              {elCount > 0 && (
                <span className="mp-grade-legend-item">
                  <i className="mp-st-grade-dot" style={{ backgroundColor: '#2563eb' }} />
                  {t.grades.elevated} <strong>{elCount}</strong>
                </span>
              )}
              {agCount > 0 && (
                <span className="mp-grade-legend-item">
                  <i className="mp-st-grade-dot" style={{ backgroundColor: '#16a34a' }} />
                  {t.grades['at-grade']} <strong>{agCount}</strong>
                </span>
              )}
              {ugCount > 0 && (
                <span className="mp-grade-legend-item">
                  <i className="mp-st-grade-dot" style={{ backgroundColor: '#64748b' }} />
                  {t.grades.underground} <strong>{ugCount}</strong>
                </span>
              )}
            </div>
          </>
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

        {orderedIds.length > 0 && (() => {
          const span = getActiveLineSpan(line, stations, clockMinutes);
          const isShortTurn = span.canOperate && (span.trimmedOrigin || span.trimmedDest);
          const isFullyClosed = orderedIds.length >= 2 && !span.canOperate;
          const effOriginSt = span.effectiveOriginId ? stations[span.effectiveOriginId] : undefined;
          const effDestSt = span.effectiveDestId ? stations[span.effectiveDestId] : undefined;
          const maxIdx = orderedIds.length - 1;
          const toBaseIdx = (viewIdx: number) =>
            reverseDiagram ? maxIdx - viewIdx : viewIdx;
          const isSegClosed = (baseA: number, baseB: number) => {
            if (!span.canOperate) return true;
            const lo = Math.min(baseA, baseB);
            return lo < span.startIdx || lo >= span.endIdx;
          };

          return (
          <div className="mp-vline-wrap">
            {isFullyClosed && (
              <div className="mp-tt-banner" style={{ borderLeftColor: '#ef4444', marginBottom: 6 }}>
                <span className="mp-vline-closed-tag">
                  {language === 'th' ? 'ปิดเส้นทาง' : 'Suspended'}
                </span>
                <span style={{ fontSize: 11, opacity: 0.85, marginLeft: 6 }}>
                  {language === 'th'
                    ? 'เหลือสถานีเปิดไม่ถึง 2 แห่ง'
                    : 'Fewer than 2 open stations remain'}
                </span>
              </div>
            )}
            {isShortTurn && effOriginSt && effDestSt && (
              <div className="mp-tt-banner" style={{ borderLeftColor: '#f59e0b', marginBottom: 6 }}>
                <span
                  className="mp-vline-closed-tag"
                  style={{ backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#b45309' }}
                >
                  {language === 'th' ? 'ตัดช่วงเดินรถ' : 'Short-turn'}
                </span>
                <span style={{ fontSize: 11, opacity: 0.9, marginLeft: 6 }}>
                  {language === 'th' ? 'เดินรถ: ' : 'Active: '}
                  {(language === 'th' ? effOriginSt.nameTh : effOriginSt.nameEn) || effOriginSt.code}
                  {' ↔ '}
                  {(language === 'th' ? effDestSt.nameTh : effDestSt.nameEn) || effDestSt.code}
                </span>
              </div>
            )}
            {originSt && destSt && (
              <div className="mp-vline-terminus-bar">
                <span>
                  {getStationCodeForLine(originSt, line.id)} ({language === 'th' ? originSt.nameTh : originSt.nameEn})
                </span>
                <strong>–</strong>
                <span>
                  {getStationCodeForLine(destSt, line.id)} ({language === 'th' ? destSt.nameTh : destSt.nameEn})
                </span>
                <button
                  type="button"
                  className="mp-vline-expand-btn"
                  onClick={() => setStripModalOpen(true)}
                  title={
                    language === 'th'
                      ? 'ขยายดูแผนผังสายรถไฟฟ้าแบบยาว'
                      : 'Expand horizontal line strip map'
                  }
                >
                  <Maximize2 size={11} />
                  <span>{language === 'th' ? 'ขยาย' : 'Expand'}</span>
                </button>
              </div>
            )}

            <div className="mp-vline-list">
              {(() => {
                const skippedSet = new Set(line.skippedStationIds ?? []);
                const visibleStops = orderedIds
                  .map((sid, origIdx) => ({ sid, origIdx }))
                  .filter(
                    ({ sid, origIdx }) =>
                      origIdx === 0 || origIdx === orderedIds.length - 1 || !skippedSet.has(sid)
                  );
                return visibleStops.map(({ sid, origIdx }, idx) => {
                const st = stations[sid];
                if (!st) return null;
                const isFirst = idx === 0;
                const isLast = idx === visibleStops.length - 1;
                const isTrainLine = line.mode === 'train';
                const passing = getLinesStoppingStation(lines, sid);
                const otherLines = isTrainLine
                  ? []
                  : passing.filter(
                      (l) => l.id !== line.id && !l.skippedStationIds?.includes(sid)
                    );
                const linkedTransfers = isTrainLine
                  ? []
                  : transfers.filter(
                      (tr) => tr.stationAId === sid || tr.stationBId === sid
                    );
                const isHub = otherLines.length > 0 || linkedTransfers.length > 0;
                const isClosed = !isStationOpenAt(st, clockMinutes);
                const baseIdx = toBaseIdx(origIdx);
                const prevBaseIdx = !isFirst ? toBaseIdx(visibleStops[idx - 1].origIdx) : baseIdx;
                const nextBaseIdx = !isLast ? toBaseIdx(visibleStops[idx + 1].origIdx) : baseIdx;
                const topClosed = !isFirst && isSegClosed(prevBaseIdx, baseIdx);
                const bottomClosed = !isLast && isSegClosed(baseIdx, nextBaseIdx);
                const isEffOrigin =
                  isShortTurn && span.startIdx === baseIdx;
                const isEffDest =
                  isShortTurn && span.endIdx === baseIdx;

                return (
                  <button
                    key={`${sid}-${origIdx}`}
                    type="button"
                    className="mp-vline-row"
                    onClick={() => setSelectedStationId(sid)}
                  >
                    <span className="mp-vline-track">
                      {!isFirst && (
                        <i
                          className="mp-vline-seg is-top"
                          style={{
                            backgroundColor: line.color,
                            opacity: topClosed ? 0.25 : 1,
                          }}
                        />
                      )}
                      {!isLast && (
                        <i
                          className="mp-vline-seg is-bottom"
                          style={{
                            backgroundColor: line.color,
                            opacity: bottomClosed ? 0.25 : 1,
                          }}
                        />
                      )}
                      <span
                        className={`mp-vline-dot ${isHub ? 'is-hub' : ''} ${isFirst || isLast || isEffOrigin || isEffDest ? 'is-end' : ''}`}
                        style={{
                          borderColor: isClosed ? '#ef4444' : line.color,
                          backgroundColor:
                            isFirst || isLast || isEffOrigin || isEffDest
                              ? isClosed
                                ? '#ef4444'
                                : line.color
                              : undefined,
                        }}
                      />
                    </span>

                    <span className="mp-vline-info-col">
                      <span className="mp-vline-main-line">
                        <span className="mp-vline-code">{getStationCodeForLine(st, line.id)}</span>
                        <span className="mp-vline-name">
                          {(language === 'th' ? st.nameTh : st.nameEn) || getStationCodeForLine(st, line.id)}
                        </span>
                        {isClosed && (
                          <span className="mp-vline-closed-tag">
                            {language === 'th' ? 'ปิด' : 'Closed'}
                          </span>
                        )}
                        {(isEffOrigin || isEffDest) && (
                          <span className="mp-vline-tag">
                            {isEffOrigin
                              ? language === 'th'
                                ? 'ต้นทางชั่วคราว'
                                : 'Active Origin'
                              : language === 'th'
                                ? 'ปลายทางชั่วคราว'
                                : 'Active Dest.'}
                          </span>
                        )}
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

                      {(otherLines.length > 0 || linkedTransfers.length > 0) && (
                        <span className="mp-wf-list">
                          {otherLines.map((ol) => {
                            const olName =
                              (language === 'th' ? ol.nameTh : ol.nameEn) || ol.code;
                            const sameStName =
                              (language === 'th' ? st.nameTh : st.nameEn) || st.code;
                            return (
                              <span
                                key={ol.id}
                                className="mp-wf-pill"
                                style={{ borderLeftColor: ol.color }}
                              >
                                <span
                                  className={ol.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                                  style={getLineBadgeStyle(ol.color)}
                                >
                                  {ol.routeNumber || ol.code || '•'}
                                </span>
                                <span className="mp-wf-text">
                                  <strong className="mp-wf-line">{olName}</strong>
                                  <span className="mp-wf-station">
                                    {language === 'th' ? 'สถานี' : 'St.'}{' '}
                                    {(() => {
                                      const olCode = getStationCodeForLine(st, ol.id);
                                      return olCode ? `${olCode} ` : '';
                                    })()}
                                    {sameStName}
                                  </span>
                                </span>
                              </span>
                            );
                          })}
                          {linkedTransfers.flatMap((tr) => {
                            const otherId =
                              tr.stationAId === sid ? tr.stationBId : tr.stationAId;
                            const otherSt = stations[otherId];
                            if (!otherSt) return [];
                            const otherName =
                              (language === 'th' ? otherSt.nameTh : otherSt.nameEn) ||
                              otherSt.code;
                            const otherStLines = getLinesStoppingStation(lines, otherId);
                            if (otherStLines.length === 0) {
                              return [
                                <span
                                  key={tr.id}
                                  className="mp-wf-pill"
                                  style={{ borderLeftColor: '#0f172a' }}
                                >
                                  <span className="mp-wf-text">
                                    <strong className="mp-wf-line">
                                      {language === 'th' ? 'เปลี่ยนสถานี' : 'Transfer'}
                                    </strong>
                                    <span className="mp-wf-station">
                                      {otherSt.code ? `${otherSt.code} ` : ''}
                                      {otherName}
                                    </span>
                                  </span>
                                </span>,
                              ];
                            }
                            return otherStLines.map((ol) => {
                              const olName =
                                (language === 'th' ? ol.nameTh : ol.nameEn) || ol.code;
                              return (
                                <span
                                  key={`${tr.id}-${ol.id}`}
                                  className="mp-wf-pill"
                                  style={{ borderLeftColor: ol.color }}
                                >
                                  <span
                                    className={ol.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                                    style={getLineBadgeStyle(ol.color)}
                                  >
                                    {ol.routeNumber || ol.code || '•'}
                                  </span>
                                  <span className="mp-wf-text">
                                    <strong className="mp-wf-line">{olName}</strong>
                                    <span className="mp-wf-station">
                                      {language === 'th' ? 'เชื่อม' : 'Transfer:'}{' '}
                                      {otherSt.code ? `${otherSt.code} ` : ''}
                                      {otherName}
                                    </span>
                                  </span>
                                </span>
                              );
                            });
                          })}
                        </span>
                      )}
                    </span>
                  </button>
                );
                });
              })()}
            </div>
          </div>
          );
        })()}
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
              className={`mp-grade-pill is-${g} ${defaultGrade === g ? 'is-active' : ''}`}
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
            <div className={`mp-detail-head is-split ${activeLine.code ? 'has-code' : ''}`}>
              <div className="mp-detail-head-top">
                {activeLine.routeNumber && (
                  <span
                    className="mp-line-num-circle"
                    style={getLineBadgeStyle(activeLine.color)}
                  >
                    {activeLine.routeNumber}
                  </span>
                )}
                <div className="mp-line-info">
                  <div className="mp-line-name">
                    <PipeText text={language === 'th' ? activeLine.nameTh : activeLine.nameEn} />
                  </div>
                  <div className="mp-line-meta">
                    <ModeIcon mode={activeLine.mode} size={12} />
                    <span>{t.modes[activeLine.mode]}</span>
                    {activeLine.system && (
                      <span className="mp-system-tag">
                        {formatSystemLabel(activeLine.system, language)}
                      </span>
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
              {activeLine.code && (
                <span
                  className="mp-line-badge is-corner mp-detail-code-tr"
                  style={getLineBadgeStyle(activeLine.color)}
                >
                  {activeLine.code}
                </span>
              )}
            </div>

            <button
              type="button"
              className="mp-tt-hero-btn"
              onClick={() => openTimetable(activeLine.id)}
              style={{
                ['--line-accent' as string]: activeLine.color,
              }}
            >
              <CalendarClock size={15} />
              <span>{t.stationCard.openTimetable}</span>
              {activeLine.mode === 'train' && (activeLine.customTrips?.length ?? 0) > 0 && (
                <span className="mp-tt-hero-count">
                  {activeLine.customTrips?.length}{' '}
                  {language === 'th' ? 'เที่ยว' : 'trips'}
                </span>
              )}
            </button>

            {renderActiveLineAnalytics(activeLine)}

            {/* PATCH 41B: Line Branches, Extensions & Split Sections */}
            {(() => {
              const parentLine = activeLine.parentLineId
                ? lines[activeLine.parentLineId]
                : undefined;
              const childBranches = lineList.filter(
                (l) => l.parentLineId === activeLine.id
              );
              const lineStIds = Array.from(new Set(getLineStationIds(activeLine))).filter(
                (sid) => Boolean(stations[sid])
              );
              const forkOptions = lineStIds.map((sid) => {
                const st = stations[sid];
                const nm =
                  (language === 'th' ? st.nameTh : st.nameEn) || st.nameTh || st.code || sid;
                return { id: sid, label: nm };
              });
              const effForkId = forkOptions.some((o) => o.id === branchForkId)
                ? branchForkId
                : '';

              return (
                <div className="mp-branch-card">
                  <div className="mp-branch-head">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <GitBranch size={13} />
                      <span>
                        {language === 'th'
                          ? 'สาขา / ส่วนต่อขยาย / แยกช่วงสาย'
                          : 'Branches & Split Sections'}
                      </span>
                    </span>
                    {!parentLine && (
                      <button
                        type="button"
                        className="mp-st-branch-btn"
                        onClick={() => setBranchFormOpen((v) => !v)}
                      >
                        {branchFormOpen
                          ? language === 'th'
                            ? 'ยกเลิก'
                            : 'Cancel'
                          : language === 'th'
                            ? '+ เพิ่มสาขา'
                            : '+ Add branch'}
                      </button>
                    )}
                  </div>

                  {parentLine && (
                    <>
                      <button
                        type="button"
                        className="mp-branch-chip-btn"
                        onClick={() => setActiveLineId(parentLine.id)}
                      >
                        <span>
                          ← {language === 'th' ? 'กลับไปสายหลัก' : 'Main line'}:{' '}
                          {language === 'th' ? parentLine.nameTh : parentLine.nameEn}
                        </span>
                      </button>
                      <label className="mp-field">
                        <span>{language === 'th' ? 'ชื่อสาขา / ช่วง' : 'Branch label'}</span>
                        <input
                          type="text"
                          className="mp-input"
                          value={activeLine.branchLabel ?? ''}
                          placeholder={language === 'th' ? 'เช่น เมืองทองธานี / สายเหนือ / สายใต้' : 'e.g. Extension / North'}
                          onChange={(e) =>
                            updateLine(activeLine.id, { branchLabel: e.target.value })
                          }
                        />
                      </label>
                    </>
                  )}

                  {!parentLine && childBranches.length > 0 && (
                    <div className="mp-branch-list">
                      {childBranches.map((br) => {
                        const forkSt = br.branchFromStationId
                          ? stations[br.branchFromStationId]
                          : undefined;
                        return (
                          <button
                            key={br.id}
                            type="button"
                            className="mp-branch-chip-btn"
                            onClick={() => setActiveLineId(br.id)}
                          >
                            <span>{br.branchLabel || (language === 'th' ? br.nameTh : br.nameEn)}</span>
                            <span className="mp-branch-chip-sub">
                              {forkSt
                                ? `${language === 'th' ? 'แยกจาก' : 'from'} ${
                                    (language === 'th' ? forkSt.nameTh : forkSt.nameEn) || forkSt.code
                                  }`
                                : language === 'th'
                                  ? 'ช่วงแยกอิสระ'
                                  : 'Split section'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!parentLine && branchFormOpen && (
                    <div className="mp-branch-form">
                      <label className="mp-field">
                        <span>{language === 'th' ? 'ชื่อสาขา / ช่วงแยก' : 'Branch / Split name'}</span>
                        <input
                          type="text"
                          className="mp-input"
                          value={branchLabelInput}
                          onChange={(e) => setBranchLabelInput(e.target.value)}
                          placeholder={
                            language === 'th'
                              ? 'เช่น เมืองทองธานี / สายเหนือ / สายใต้'
                              : 'e.g. Muang Thong / North / South'
                          }
                        />
                      </label>
                      <label className="mp-field">
                        <span>{language === 'th' ? 'จุดแยกออกจากสายหลัก' : 'Fork from station'}</span>
                        <select
                          className="mp-select-input"
                          value={effForkId}
                          onChange={(e) => setBranchForkId(e.target.value)}
                        >
                          <option value="">
                            {language === 'th'
                              ? 'แยกอิสระ (เช่น สายสีเทา สายเหนือ / ใต้)'
                              : 'Independent split (e.g. North / South)'}
                          </option>
                          {forkOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {language === 'th' ? `แยกจาก: ${opt.label}` : `Fork: ${opt.label}`}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="mp-btn-primary"
                        style={{ height: 32, fontSize: 12 }}
                        onClick={() => {
                          const lbl =
                            branchLabelInput.trim() ||
                            (language === 'th' ? 'สาขาใหม่' : 'Branch');
                          createBranchLine(activeLine.id, lbl, effForkId || undefined);
                          setBranchLabelInput('');
                          setBranchForkId('');
                          setBranchFormOpen(false);
                        }}
                      >
                        {language === 'th' ? 'สร้างสาขาและเริ่มวาด' : 'Create branch & draw'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="mp-line-action-pair">
              <button
                type="button"
                className="mp-btn-ghost"
                style={{ width: '100%' }}
                title={
                  language === 'th'
                    ? 'ส่งออกเฉพาะสายนี้เป็นไฟล์ JSON'
                    : 'Export this line as JSON'
                }
                onClick={() => exportSingleLineJson(activeLine, stations, transfers)}
              >
                <Download size={14} />
                <span>{language === 'th' ? 'ส่งออกสายนี้ (JSON)' : 'Export Line (JSON)'}</span>
              </button>
            </div>

            {/* PATCH 31A / 33A: Direct cross-line segment copy (Shared Track UI removed) */}
            <div className="mp-control-block">
              {(() => {
                const otherLines = lineList.filter(
                  (l) => l.id !== activeLine.id && getLineStationIds(l).length >= 2
                );
                if (otherLines.length === 0) return null;
                const srcId =
                  copySrcLineId && otherLines.some((l) => l.id === copySrcLineId)
                    ? copySrcLineId
                    : otherLines[0].id;
                const srcLine = lines[srcId];
                const srcStIds = srcLine ? getLineStationIds(srcLine) : [];
                const canCopy =
                  Boolean(copyFromStId) &&
                  Boolean(copyToStId) &&
                  copyFromStId !== copyToStId;
                const fmtSrcSt = (sid: string) => {
                  const st = stations[sid];
                  if (!st) return sid;
                  const c = getStationCodeForLine(st, srcId);
                  const n = (language === 'th' ? st.nameTh : st.nameEn) || '';
                  return [c, n].filter(Boolean).join(' · ') || sid;
                };
                return (
                  <div
                    style={{
                      display: 'grid',
                      gap: 5,
                      marginTop: 8,
                      paddingTop: 8,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                      {language === 'th' ? 'คัดลอกช่วงทางจากสายอื่น' : 'Copy segment from line'}
                    </span>
                    <select
                      className="mp-select-input"
                      value={srcId}
                      onChange={(e) => {
                        setCopySrcLineId(e.target.value);
                        setCopyFromStId('');
                        setCopyToStId('');
                      }}
                    >
                      {otherLines.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.code ? `${l.code} · ` : ''}
                          {(language === 'th' ? l.nameTh : l.nameEn) || l.id}
                        </option>
                      ))}
                    </select>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                      <select
                        className="mp-select-input"
                        value={copyFromStId}
                        onChange={(e) => setCopyFromStId(e.target.value)}
                      >
                        <option value="">{language === 'th' ? 'ต้นช่วง' : 'From'}</option>
                        {srcStIds.map((sid) => (
                          <option key={`cf-${sid}`} value={sid}>
                            {fmtSrcSt(sid)}
                          </option>
                        ))}
                      </select>
                      <select
                        className="mp-select-input"
                        value={copyToStId}
                        onChange={(e) => setCopyToStId(e.target.value)}
                      >
                        <option value="">{language === 'th' ? 'ปลายช่วง' : 'To'}</option>
                        {srcStIds.map((sid) => (
                          <option key={`ct-${sid}`} value={sid}>
                            {fmtSrcSt(sid)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="mp-btn-ghost"
                      disabled={!canCopy}
                      style={{
                        justifyContent: 'center',
                        fontSize: 12,
                        opacity: canCopy ? 1 : 0.5,
                      }}
                      onClick={() => {
                        if (!canCopy) return;
                        copySegmentSliceFromLine(activeLine.id, srcId, copyFromStId, copyToStId);
                        setCopyFromStId('');
                        setCopyToStId('');
                      }}
                    >
                      {language === 'th' ? 'วางต่อช่วงทาง' : 'Paste segment'}
                    </button>
                  </div>
                );
              })()}
            </div>

            {/* PATCH 26D: Auto-detected closed loop topology (manual toggle removed) */}
            {isLineClosedLoop(activeLine) && (
              <div className="mp-control-block">
                <div
                  className="mp-seg-toggle-btn"
                  style={{
                    borderColor: activeLine.color,
                    color: 'var(--text-primary)',
                    cursor: 'default',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span aria-hidden="true" style={{ fontSize: 13 }}>↻</span>
                    <span>
                      {language === 'th'
                        ? 'รูปแบบการวิ่ง: วงรอบอัตโนมัติ (Loop)'
                        : 'Service Pattern: Auto Loop'}
                    </span>
                  </span>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: activeLine.color,
                    }}
                  >
                    {language === 'th' ? 'อัตโนมัติ' : 'AUTO'}
                  </span>
                </div>
              </div>
            )}

            {/* PATCH 24A/38G: Stop Pattern (Wayfinding transit-spine editor) */}
            {(() => {
              const allIds = getLineStationIds(activeLine);
              if (allIds.length < 3) return null;
              const orderedAllIds = reverseDiagram ? [...allIds].reverse() : allIds;
              const originId = orderedAllIds[0];
              const destId = orderedAllIds[orderedAllIds.length - 1];
              const midIds = allIds.slice(1, -1);
              const orderedMidIds = orderedAllIds.slice(1, -1);
              const skippedSet = new Set(activeLine.skippedStationIds ?? []);
              const stopCount = allIds.length - skippedSet.size;
              const formatAnchor = (sid: string) => {
                const st = stations[sid];
                if (!st) return sid;
                return (language === 'th' ? st.nameTh : st.nameEn) || st.nameTh || st.nameEn || sid;
              };
              const getPlat = (sid: string) =>
                stations[sid]?.platforms?.find(
                  (p) => p.lineId === activeLine.id && (p.deckIndex ?? 0) === 0
                )?.platform ?? '';
              const savePlat = (sid: string, val: string) => {
                const existing = stations[sid]?.platforms?.find(
                  (p) => p.lineId === activeLine.id && (p.deckIndex ?? 0) === 0
                );
                upsertStationPlatform(
                  sid,
                  activeLine.id,
                  val,
                  existing?.doorSide ?? 'left',
                  undefined,
                  0
                );
              };
              const saveLineDwell = (sid: string, raw: string) => {
                const st = stations[sid];
                if (!st) return;
                const next = { ...(st.dwellMinutesByLine ?? {}) };
                if (raw.trim() === '') {
                  delete next[activeLine.id];
                } else {
                  const n = Number(raw);
                  if (!Number.isFinite(n)) return;
                  next[activeLine.id] = Math.max(0, Math.min(180, n));
                }
                updateStation(sid, {
                  dwellMinutesByLine: Object.keys(next).length > 0 ? next : undefined,
                });
              };
              const inlineInputStyle: React.CSSProperties = {
                width: 40,
                height: 20,
                padding: '0 4px',
                fontSize: 10.5,
                textAlign: 'center',
                borderRadius: 5,
                border: '1px solid rgba(148,163,184,0.35)',
                background: 'rgba(15,23,42,0.55)',
                color: '#f8fafc',
                fontVariantNumeric: 'tabular-nums',
              };
              return (
                <div className="mp-control-block">
                  <button
                    type="button"
                    className="mp-seg-toggle-btn"
                    onClick={() => setStopPatternOpen((v) => !v)}
                    aria-expanded={stopPatternOpen}
                  >
                    <span className="mp-sp-toggle-left">
                      <span>
                        {language === 'th'
                          ? 'จุดจอด / วิ่งผ่านไม่จอด'
                          : 'Stop Pattern'}
                      </span>
                      <span
                        className={`mp-sp-summary-pill ${skippedSet.size > 0 ? 'has-skip' : ''}`}
                      >
                        {skippedSet.size > 0
                          ? language === 'th'
                            ? `จอด ${stopCount} · ผ่าน ${skippedSet.size}`
                            : `${stopCount} stop · ${skippedSet.size} pass`
                          : language === 'th'
                            ? `จอดครบ ${allIds.length}`
                            : `All ${allIds.length}`}
                      </span>
                    </span>
                    {stopPatternOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>

                  {stopPatternOpen && (
                    <div className="mp-sp-panel">
                      <div className="mp-sp-toolbar">
                        <button
                          type="button"
                          className="mp-sp-tool-btn"
                          onClick={() => setReverseDiagram((v) => !v)}
                          title={language === 'th' ? 'สลับเรียงขาไป / ขามา' : 'Toggle direction order'}
                        >
                          <ArrowLeftRight size={11} />
                          <span>
                            {reverseDiagram
                              ? language === 'th'
                                ? 'ขามา'
                                : 'Inbound'
                              : language === 'th'
                                ? 'ขาไป'
                                : 'Outbound'}
                          </span>
                        </button>
                        <span className="mp-sp-count-hint">
                          {language === 'th'
                            ? `${midIds.length - skippedSet.size}/${midIds.length} จุดกลางทาง`
                            : `${midIds.length - skippedSet.size}/${midIds.length} mid stops`}
                        </span>
                        <button
                          type="button"
                          className="mp-sp-tool-btn is-primary"
                          disabled={skippedSet.size === 0}
                          onClick={() =>
                            updateLine(activeLine.id, { skippedStationIds: undefined })
                          }
                        >
                          {language === 'th' ? 'จอดทุกสถานี' : 'Stop all'}
                        </button>
                      </div>

                      <div
                        className="mp-sp-list"
                        style={{ '--sp-line-color': activeLine.color } as React.CSSProperties}
                      >
                        {/* Origin anchor */}
                        <div className="mp-sp-anchor">
                          <span className="mp-sp-node-col">
                            <span className="mp-sp-dot is-terminus" />
                          </span>
                          <span className="mp-sp-name">{formatAnchor(originId)}</span>
                          <input
                            type="text"
                            style={inlineInputStyle}
                            value={getPlat(originId)}
                            onChange={(e) => savePlat(originId, e.target.value)}
                            placeholder={language === 'th' ? 'ชช.' : 'Plat'}
                            title={language === 'th' ? 'แก้เลขชานชาลา' : 'Platform number'}
                            aria-label={language === 'th' ? 'ชานชาลาต้นทาง' : 'Origin platform'}
                          />
                          <span className="mp-sp-anchor-tag">
                            {language === 'th' ? 'ต้นทาง' : 'ORIGIN'}
                          </span>
                        </div>

                        {orderedMidIds.map((sid, idx) => {
                          const st = stations[sid];
                          if (!st) return null;
                          const skipped = skippedSet.has(sid);
                          const stCode = getStationCodeForLine(st, activeLine.id);
                          const name =
                            (language === 'th' ? st.nameTh : st.nameEn) || stCode || sid;
                          const lineDwell = st.dwellMinutesByLine?.[activeLine.id];
                          return (
                            <div
                              key={`${sid}_${idx}`}
                              className={`mp-sp-row ${skipped ? 'is-skip' : 'is-stop'}`}
                              onClick={() => toggleLineSkippedStation(activeLine.id, sid)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  toggleLineSkippedStation(activeLine.id, sid);
                                }
                              }}
                              style={{ cursor: 'pointer' }}
                            >
                              <span className="mp-sp-node-col">
                                <span className={`mp-sp-dot ${skipped ? 'is-skip' : 'is-stop'}`} />
                              </span>
                              <span className="mp-sp-name-wrap">
                                {stCode && stCode !== name && (
                                  <span className="mp-sp-code">{stCode}</span>
                                )}
                                <span className="mp-sp-name">{name}</span>
                              </span>
                              <input
                                type="text"
                                style={inlineInputStyle}
                                value={getPlat(sid)}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => savePlat(sid, e.target.value)}
                                placeholder={language === 'th' ? 'ชช.' : 'Plat'}
                                title={language === 'th' ? 'แก้เลขชานชาลา' : 'Platform number'}
                                aria-label={`${name} platform`}
                              />
                              {activeLine.mode === 'train' && !skipped && (
                                <input
                                  type="number"
                                  min={0}
                                  max={180}
                                  step={1}
                                  style={{ ...inlineInputStyle, width: 38 }}
                                  value={lineDwell ?? ''}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => saveLineDwell(sid, e.target.value)}
                                  placeholder={String(Math.round(st.dwellMinutes ?? 2))}
                                  title={
                                    language === 'th'
                                      ? 'เวลาจอดเฉพาะสายนี้ (นาที)'
                                      : 'Line-specific dwell (min)'
                                  }
                                  aria-label={`${name} dwell minutes`}
                                />
                              )}
                              <span className={`mp-sp-badge ${skipped ? 'is-skip' : 'is-stop'}`}>
                                {skipped
                                  ? language === 'th'
                                    ? 'ผ่าน'
                                    : 'PASS'
                                  : language === 'th'
                                    ? 'จอด'
                                    : 'STOP'}
                              </span>
                            </div>
                          );
                        })}

                        {/* Destination anchor */}
                        <div className="mp-sp-anchor is-last">
                          <span className="mp-sp-node-col">
                            <span className="mp-sp-dot is-terminus" />
                          </span>
                          <span className="mp-sp-name">{formatAnchor(destId)}</span>
                          <input
                            type="text"
                            style={inlineInputStyle}
                            value={getPlat(destId)}
                            onChange={(e) => savePlat(destId, e.target.value)}
                            placeholder={language === 'th' ? 'ชช.' : 'Plat'}
                            title={language === 'th' ? 'แก้เลขชานชาลา' : 'Platform number'}
                            aria-label={language === 'th' ? 'ชานชาลาปลายทาง' : 'Terminus platform'}
                          />
                          <span className="mp-sp-anchor-tag">
                            {language === 'th' ? 'ปลายทาง' : 'TERM.'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Full Editable Line Details */}
            <div className="mp-control-block">
              <span className="mp-label">{t.inspector.editLineTitle}</span>
              <div className="mp-field-grid">
                <input
                  type="text"
                  className="mp-input"
                  placeholder={language === 'th' ? 'หมายเลขสาย (เช่น 4A, 7ก)' : 'Route no. (e.g. 4A)'}
                  value={activeLine.routeNumber ?? ''}
                  onChange={(e) =>
                    updateLine(activeLine.id, {
                      routeNumber: e.target.value.slice(0, 4),
                    })
                  }
                  maxLength={4}
                />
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
              </div>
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
                  {activeLine.mode === 'train' ? (
                    language === 'th' ? '1 ขบวน (1 สาย = 1 ขบวน)' : '1 train (fixed per line)'
                  ) : (
                    <>
                      {activeLine.vehicleCount ?? 2}{' '}
                      <small style={{ fontWeight: 400, opacity: 0.7 }}>
                        (
                        {Object.values(lines).reduce(
                          (sum, l) => sum + (l.mode === 'train' ? 1 : (l.vehicleCount ?? 2)),
                          0
                        )}
                        /{MAX_TOTAL_VEHICLES})
                      </small>
                    </>
                  )}
                </strong>
              </div>
              {activeLine.mode !== 'train' && (
                <input
                  type="range"
                  min={0}
                  max={MAX_VEHICLES_PER_LINE}
                  step={1}
                  value={activeLine.vehicleCount ?? 2}
                  onChange={(e) =>
                    updateLineVehicleCount(activeLine.id, parseInt(e.target.value, 10))
                  }
                />
              )}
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
              orderedIds.forEach((sid) => {
                const g: TrackGrade = stations[sid]?.grade ?? 'at-grade';
                const last = mergedRanges[mergedRanges.length - 1];
                if (last && last.grade === g) {
                  last.toId = sid;
                  last.count += 1;
                } else {
                  mergedRanges.push({
                    fromId: sid,
                    toId: sid,
                    grade: g,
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

              const formatStLabel = (sid: string) => {
                const st = stations[sid];
                if (!st) return sid;
                const name = language === 'th' ? st.nameTh : st.nameEn;
                if (st.code && name) return `${st.code} · ${name}`;
                return name || st.code || sid;
              };
              const gradeDotColor = (g: TrackGrade) =>
                g === 'elevated' ? '#2563eb' : g === 'underground' ? '#64748b' : '#16a34a';

              return (
                <div className="mp-grade-panel">
                  <div className="mp-grade-panel-head">
                    <span>{language === 'th' ? 'ระดับสถานี' : 'Station Grade'}</span>
                    <span className="mp-grade-panel-count">
                      {orderedIds.length} {language === 'th' ? 'สถานี' : 'st'}
                    </span>
                  </div>

                  {/* Clean flat summary rows */}
                  <div className="mp-grade-summary-list">
                    {mergedRanges.map((r, idx) => {
                      const isPicked = effFrom === r.fromId && effTo === r.toId;
                      return (
                        <button
                          key={`${r.fromId}-${r.toId}-${idx}`}
                          type="button"
                          className={`mp-grade-summary-row ${isPicked ? 'is-selected' : ''}`}
                          style={{ borderLeftColor: gradeDotColor(r.grade) }}
                          onClick={() => {
                            setRangeFromId(r.fromId);
                            setRangeToId(r.toId);
                            setRangeGrade(r.grade);
                          }}
                          title={
                            language === 'th'
                              ? 'คลิกเพื่อเลือกช่วงนี้แก้ไข'
                              : 'Click to select this range'
                          }
                        >
                          <span className="mp-grade-sum-route">
                            {formatStLabel(r.fromId)} <span className="mp-grade-sep">–</span>{' '}
                            {formatStLabel(r.toId)}
                          </span>
                          <span className="mp-grade-sum-tag">
                            <span>{t.grades[r.grade]}</span>
                            <span className="mp-grade-sum-n">{r.count}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mp-grade-editor">
                    <div className="mp-grade-editor-title">
                      {language === 'th' ? 'แก้ไขช่วงสถานี' : 'Edit station range'}
                    </div>
                    <div className="mp-range-stack">
                      <label className="mp-range-field">
                        <span>{language === 'th' ? 'เริ่ม' : 'From'}</span>
                        <select
                          className="mp-select-input"
                          value={effFrom}
                          onChange={(e) => setRangeFromId(e.target.value)}
                          aria-label={language === 'th' ? 'สถานีเริ่มต้น' : 'From station'}
                        >
                          {orderedIds.map((sid) => (
                            <option key={`from-${sid}`} value={sid}>
                              {formatStLabel(sid)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="mp-range-field">
                        <span>{language === 'th' ? 'ถึง' : 'To'}</span>
                        <select
                          className="mp-select-input"
                          value={effTo}
                          onChange={(e) => setRangeToId(e.target.value)}
                          aria-label={language === 'th' ? 'สถานีปลายทาง' : 'To station'}
                        >
                          {orderedIds.map((sid) => (
                            <option key={`to-${sid}`} value={sid}>
                              {formatStLabel(sid)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {/* Calm segmented control */}
                    <div className="mp-grade-seg" role="radiogroup">
                      {GRADES.map((g) => (
                        <button
                          key={g}
                          type="button"
                          role="radio"
                          aria-checked={rangeGrade === g}
                          className={`mp-grade-seg-btn ${rangeGrade === g ? 'is-active' : ''}`}
                          onClick={() => setRangeGrade(g)}
                        >
                          <i
                            className="mp-st-grade-dot"
                            style={{ backgroundColor: gradeDotColor(g) }}
                          />
                          <span>{t.grades[g]}</span>
                        </button>
                      ))}
                    </div>

                    <div className="mp-grade-editor-actions">
                      <button
                        type="button"
                        className="mp-btn-primary mp-range-apply-btn"
                        disabled={effFrom === effTo}
                        onClick={() => {
                          const iA = orderedIds.indexOf(effFrom);
                          const iB = orderedIds.indexOf(effTo);
                          if (iA < 0 || iB < 0) return;
                          const lo = Math.min(iA, iB);
                          const hi = Math.max(iA, iB);
                          updateStationsGrade(orderedIds.slice(lo, hi + 1), rangeGrade);
                        }}
                      >
                        {language === 'th' ? 'ใช้กับช่วงนี้' : 'Apply range'}
                      </button>
                      <button
                        type="button"
                        className="mp-btn-ghost mp-range-all-btn"
                        onClick={() => {
                          updateStationsGrade(orderedIds, rangeGrade);
                        }}
                      >
                        {language === 'th' ? 'ทั้งสาย' : 'Whole line'}
                      </button>
                      <button
                        type="button"
                        className="mp-mini-btn is-danger"
                        title={
                          language === 'th'
                            ? 'ลบช่วงเส้นทางที่เลือก (จาก → ไป)'
                            : 'Delete selected segment range (From → To)'
                        }
                        onClick={() => {
                          const fLabel = formatStLabel(effFrom);
                          const tLabel = formatStLabel(effTo);
                          const msg =
                            language === 'th'
                              ? `ต้องการลบเส้นทางช่วง "${fLabel}" → "${tLabel}" หรือไม่?\n(สถานีที่ไม่มีสายอื่นจะยังคงอยู่เป็นสถานีอิสระ)`
                              : `Delete route segment "${fLabel}" → "${tLabel}"?\n(Stations without other lines remain as standalone stations.)`;
                          if (window.confirm(msg)) {
                            removeLineSegmentRange(activeLine.id, effFrom, effTo);
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="mp-seg-toggle-btn"
                    onClick={() => setShowPerSegment((v) => !v)}
                  >
                    <span>
                      {language === 'th'
                        ? `ตั้งระดับรายสถานี (${orderedIds.length})`
                        : `Station grades (${orderedIds.length})`}
                    </span>
                    {showPerSegment ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>

                  {showPerSegment && (
                    <div className="mp-segment-list">
                      {orderedIds.map((sid) => {
                        const st = stations[sid];
                        if (!st) return null;
                        const curGrade: TrackGrade = st.grade ?? 'at-grade';
                        const label = formatStLabel(sid);
                        return (
                          <div key={sid} className="mp-segment-item">
                            <div className="mp-segment-route">
                              <strong>{label}</strong>
                            </div>
                            <div className="mp-grade-pills">
                              {GRADES.map((g) => (
                                <button
                                  key={g}
                                  type="button"
                                  className={`mp-grade-pill is-sm is-${g} ${curGrade === g ? 'is-active' : ''}`}
                                  onClick={() => updateStation(sid, { grade: g })}
                                >
                                  {t.grades[g]}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                      {realSegs.length > 0 && (
                        <div style={{ marginTop: 6, display: 'grid', gap: 4 }}>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {language === 'th'
                              ? 'ลบช่วงเส้นทางรายช่วง:'
                              : 'Delete individual segment:'}
                          </span>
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
                              <div key={seg.id} className="mp-segment-item" style={{ padding: '4px 8px' }}>
                                <div className="mp-segment-route">
                                  <span style={{ fontSize: 11.5 }}>
                                    {fromSt.code || (language === 'th' ? fromSt.nameTh : fromSt.nameEn)} →{' '}
                                    {toSt.code || (language === 'th' ? toSt.nameTh : toSt.nameEn)}
                                  </span>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                      {segDist.toFixed(2)} {distUnitLabel}
                                    </span>
                                    <button
                                      type="button"
                                      className="mp-mini-btn is-danger"
                                      title={language === 'th' ? 'ลบช่วงเส้นทางนี้' : 'Delete this segment'}
                                      onClick={() => {
                                        const fLabel = (language === 'th' ? fromSt.nameTh : fromSt.nameEn) || fromSt.code;
                                        const tLabel = (language === 'th' ? toSt.nameTh : toSt.nameEn) || toSt.code;
                                        if (
                                          window.confirm(
                                            language === 'th'
                                              ? `ลบช่วงเส้นทาง "${fLabel}" → "${tLabel}" หรือไม่?`
                                              : `Delete segment "${fLabel}" → "${tLabel}"?`
                                          )
                                        ) {
                                          removeLineSegment(activeLine.id, seg.id);
                                        }
                                      }}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : (
          (() => {
            const activeStations = getActiveStationList(stations, lines);
            const totalKm = lineList.reduce(
              (sum, l) => sum + lineDistanceKm(l, stations),
              0
            );
            const totalHubs = activeStations.filter(
              (st) => getLinesStoppingStation(lines, st.id).length >= 2
            ).length;
            const totalVehicles = lineList.reduce(
              (sum, l) => sum + (l.vehicleCount ?? 2),
              0
            );
            const runningVehicles = lineList.reduce((sum, l) => {
              if (isLineClosedByTerminus(l, stations, clockMinutes)) return sum;
              if (l.customTrips && l.customTrips.length > 0) {
                return sum + getActiveScheduledTrips(l, clockMinutes).length;
              }
              const operating = isServiceOperating(
                resolveTimetableProfile(l),
                clockMinutes
              );
              return sum + (operating ? (l.vehicleCount ?? 2) : 0);
            }, 0);

            const allSegs = lineList.flatMap((l) =>
              l.segments.filter((s) => s.fromStationId !== s.toStationId)
            );
            const elTotal = activeStations.filter((st) => (st.grade ?? 'at-grade') === 'elevated').length;
            const agTotal = activeStations.filter((st) => (st.grade ?? 'at-grade') === 'at-grade').length;
            const ugTotal = activeStations.filter((st) => (st.grade ?? 'at-grade') === 'underground').length;
            const segDenom = Math.max(1, activeStations.length);

            const modeCounts = lineList.reduce<Partial<Record<TransitMode, number>>>(
              (acc, l) => {
                acc[l.mode] = (acc[l.mode] ?? 0) + 1;
                return acc;
              },
              {}
            );

            // Trip Time Estimator state resolution
            const tripLine =
              (tripLineId && lines[tripLineId]) ||
              lineList.find((l) => new Set(getLineStationIds(l)).size >= 2) ||
              lineList[0];
            const tripIds = tripLine ? getLineStationIds(tripLine) : [];
            const effTripFrom = tripIds.includes(tripFromId)
              ? tripFromId
              : tripIds[0] ?? '';
            const effTripTo = tripIds.includes(tripToId)
              ? tripToId
              : tripIds[tripIds.length - 1] ?? '';

            let tripStops = 0;
            let tripKm = 0;
            let tripMin = 0;
            if (tripLine && effTripFrom && effTripTo && effTripFrom !== effTripTo) {
              const iA = tripIds.indexOf(effTripFrom);
              const iB = tripIds.indexOf(effTripTo);
              const startI = Math.min(iA, iB);
              const endI = Math.max(iA, iB);
              tripStops = endI - startI;
              for (let i = startI; i < endI; i++) {
                const aId = tripIds[i];
                const bId = tripIds[i + 1];
                const aSt = stations[aId];
                const bSt = stations[bId];
                if (!aSt || !bSt) continue;
                const seg = tripLine.segments.find(
                  (s) =>
                    (s.fromStationId === aId && s.toStationId === bId) ||
                    (s.fromStationId === bId && s.toStationId === aId)
                );
                const coords = seg
                  ? [aSt.coordinates, ...seg.waypoints, bSt.coordinates]
                  : [aSt.coordinates, bSt.coordinates];
                tripKm += polylineDistanceKm(coords);
              }
              const speed = MODE_META[tripLine.mode].defaultSpeedKmh;
              const dwellMin =
                (Math.max(0, tripStops - 1) *
                  resolveTimetableProfile(tripLine).dwellSec) /
                60;
              tripMin = Math.max(1, Math.round((tripKm / speed) * 60 + dwellMin));
            }

            return (
              <div className="mp-overview-stack">
                <div className="mp-overview-card">
                  <div className="mp-overview-title">
                    <span>
                      {language === 'th' ? 'ภาพรวมโครงข่าย' : 'Network Overview'}
                    </span>
                  </div>
                  <div className="mp-analytics-grid">
                    <div className="mp-stat-box">
                      <span className="mp-stat-num">
                        <AnimatedNumber value={activeStations.length} />
                      </span>
                      <span className="mp-stat-lbl">{t.sidebar.stationsCount}</span>
                    </div>
                    <div className="mp-stat-box">
                      <span className="mp-stat-num">
                        <AnimatedNumber value={totalHubs} />
                      </span>
                      <span className="mp-stat-lbl">{t.legend.hubs}</span>
                    </div>
                    <div className="mp-stat-box">
                      <span className="mp-stat-num">
                        <AnimatedNumber
                          value={formatDistanceValue(totalKm, distanceUnit)}
                          decimals={1}
                        />
                      </span>
                      <span className="mp-stat-lbl">{distUnitLabel}</span>
                    </div>
                    <div className="mp-stat-box">
                      <span className="mp-stat-num">
                        {runningVehicles}/{totalVehicles}
                      </span>
                      <span className="mp-stat-lbl">
                        {language === 'th' ? 'วิ่งอยู่ตอนนี้' : 'Active'}
                      </span>
                    </div>
                  </div>

                  {allSegs.length > 0 && (
                    <>
                      <div className="mp-grade-bar-visual">
                        {elTotal > 0 && (
                          <span
                            className="mp-gb-el"
                            style={{ width: `${(elTotal / segDenom) * 100}%` }}
                          />
                        )}
                        {agTotal > 0 && (
                          <span
                            className="mp-gb-ag"
                            style={{ width: `${(agTotal / segDenom) * 100}%` }}
                          />
                        )}
                        {ugTotal > 0 && (
                          <span
                            className="mp-gb-ug"
                            style={{ width: `${(ugTotal / segDenom) * 100}%` }}
                          />
                        )}
                      </div>
                      <div className="mp-summary-grades">
                        {elTotal > 0 && (
                          <span className="mp-grade-chip is-elevated">
                            {t.grades.elevated} {elTotal}
                          </span>
                        )}
                        {agTotal > 0 && (
                          <span className="mp-grade-chip is-at-grade">
                            {t.grades['at-grade']} {agTotal}
                          </span>
                        )}
                        {ugTotal > 0 && (
                          <span className="mp-grade-chip is-underground">
                            {t.grades.underground} {ugTotal}
                          </span>
                        )}
                      </div>
                    </>
                  )}

                  <div className="mp-mode-chip-row">
                    {Object.entries(modeCounts).map(([m, cnt]) => (
                      <span key={m} className="mp-mode-count-chip">
                        <ModeIcon mode={m as TransitMode} size={11} />
                        <span>{t.modes[m as TransitMode]}</span>
                        <strong>{cnt}</strong>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Interactive Trip Time Estimator */}
                {tripLine && tripIds.length >= 2 && (
                  <div className="mp-overview-card">
                    <div className="mp-overview-title">
                      <Navigation size={13} />
                      <span>
                        {language === 'th'
                          ? 'คำนวณเวลาเดินทาง'
                          : 'Trip Time Estimator'}
                      </span>
                    </div>

                    <select
                      className="mp-select-input"
                      value={tripLine.id}
                      onChange={(e) => {
                        setTripLineId(e.target.value);
                        setTripFromId('');
                        setTripToId('');
                      }}
                    >
                      {lineList
                        .filter((l) => new Set(getLineStationIds(l)).size >= 2)
                        .map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.code} · {language === 'th' ? l.nameTh : l.nameEn}
                          </option>
                        ))}
                    </select>

                    <div className="mp-range-selects">
                      <select
                        className="mp-select-input"
                        value={effTripFrom}
                        onChange={(e) => setTripFromId(e.target.value)}
                      >
                        {tripIds.map((sid) => {
                          const st = stations[sid];
                          if (!st) return null;
                          return (
                            <option key={`tf-${sid}`} value={sid}>
                              {st.code}
                            </option>
                          );
                        })}
                      </select>
                      <span className="mp-range-arrow">→</span>
                      <select
                        className="mp-select-input"
                        value={effTripTo}
                        onChange={(e) => setTripToId(e.target.value)}
                      >
                        {tripIds.map((sid) => {
                          const st = stations[sid];
                          if (!st) return null;
                          return (
                            <option key={`tt-${sid}`} value={sid}>
                              {st.code}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {tripStops > 0 && (
                      <div className="mp-trip-result">
                        <div className="mp-trip-stat">
                          <strong>{tripStops}</strong>
                          <span>{language === 'th' ? 'สถานี' : 'stops'}</span>
                        </div>
                        <div className="mp-trip-stat">
                          <strong>
                            {formatDistanceValue(tripKm, distanceUnit).toFixed(1)}
                          </strong>
                          <span>{distUnitLabel}</span>
                        </div>
                        <div className="mp-trip-stat">
                          <strong>{tripMin}m</strong>
                          <span>{language === 'th' ? 'โดยประมาณ' : 'est. time'}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="mp-list-empty" style={{ padding: '10px 8px' }}>
                  {language === 'th'
                    ? 'คลิกเลือกสายทางด้านซ้ายเพื่อแก้ไขข้อมูลสาย แผนผังแนวตั้ง และระดับทาง'
                    : 'Select a line on the left to edit details, vertical schematic, and track grades.'}
                </div>
              </div>
            );
          })()
        )}
      </div>
      {activeLine && (
        <LineStripModal
          open={stripModalOpen}
          line={activeLine}
          initialReverse={reverseDiagram}
          onClose={() => setStripModalOpen(false)}
          onSelectStation={(sid) => setSelectedStationId(sid)}
        />
      )}
    </aside>
  );
}
