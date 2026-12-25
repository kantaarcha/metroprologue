import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Download,
  Flag,
  Layers,
  Navigation,
  Trash2,
} from 'lucide-react';
import { exportSingleLineJson } from '../utils/backup';
import {
  getActiveStationList,
  getLineStationIds,
  getLinesPassingStation,
  getStationCodeForLine,
  isLineClosedLoop,
  useTransitStore,
} from '../store/useTransitStore';
import { lineDistanceKm, polylineDistanceKm } from '../utils/geometry';
import { getOrderedSegmentStationIds } from '../utils/tracks';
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
  const tracks = useTransitStore((s) => s.tracks);
  const promoteLineToTrack = useTransitStore((s) => s.promoteLineToTrack);
  const setLineTrackRefs = useTransitStore((s) => s.setLineTrackRefs);
  const appendTrackSliceToLine = useTransitStore((s) => s.appendTrackSliceToLine);
  const copySegmentSliceFromLine = useTransitStore((s) => s.copySegmentSliceFromLine);
  const updateStationsGrade = useTransitStore((s) => s.updateStationsGrade);
  const toggleLineSkippedStation = useTransitStore((s) => s.toggleLineSkippedStation);
  const updateStation = useTransitStore((s) => s.updateStation);

  const [rangeFromId, setRangeFromId] = useState('');
  const [rangeToId, setRangeToId] = useState('');
  const [rangeGrade, setRangeGrade] = useState<TrackGrade>('elevated');
  const [showPerSegment, setShowPerSegment] = useState(false);
  const [reverseDiagram, setReverseDiagram] = useState(false);
  const [tripLineId, setTripLineId] = useState('');
  const [tripFromId, setTripFromId] = useState('');
  const [tripToId, setTripToId] = useState('');
  const [pickTrackId, setPickTrackId] = useState('');
  const [pickFromStId, setPickFromStId] = useState('');
  const [pickToStId, setPickToStId] = useState('');
  const [copySrcLineId, setCopySrcLineId] = useState('');
  const [copyFromStId, setCopyFromStId] = useState('');
  const [copyToStId, setCopyToStId] = useState('');
  const [stopPatternOpen, setStopPatternOpen] = useState(false);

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
              </div>
            )}

            <div className="mp-vline-list">
              {orderedIds.map((sid, idx) => {
                const st = stations[sid];
                if (!st) return null;
                const isFirst = idx === 0;
                const isLast = idx === orderedIds.length - 1;
                const passing = getLinesPassingStation(lines, sid);
                const otherLines = passing.filter((l) => l.id !== line.id);
                const linkedTransfers = transfers.filter(
                  (tr) => tr.stationAId === sid || tr.stationBId === sid
                );
                const isHub = passing.length >= 2 || linkedTransfers.length > 0;
                const isClosed = !isStationOpenAt(st, clockMinutes);
                const baseIdx = toBaseIdx(idx);
                const topClosed = !isFirst && isSegClosed(toBaseIdx(idx - 1), baseIdx);
                const bottomClosed = !isLast && isSegClosed(baseIdx, toBaseIdx(idx + 1));
                const isEffOrigin =
                  isShortTurn && span.startIdx === baseIdx;
                const isEffDest =
                  isShortTurn && span.endIdx === baseIdx;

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
                            const otherStLines = getLinesPassingStation(lines, otherId);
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
              })}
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

            {renderActiveLineAnalytics(activeLine)}

            <div className="mp-line-action-pair">
              <button
                type="button"
                className="mp-btn-ghost mp-tt-trigger"
                onClick={() => openTimetable(activeLine.id)}
              >
                <CalendarClock size={14} />
                <span>{t.stationCard.openTimetable}</span>
              </button>
              <button
                type="button"
                className="mp-btn-ghost"
                title={
                  language === 'th'
                    ? 'ส่งออกเฉพาะสายนี้เป็นไฟล์ JSON'
                    : 'Export this line as JSON'
                }
                onClick={() => exportSingleLineJson(activeLine, stations, transfers)}
              >
                <Download size={14} />
                <span>JSON</span>
              </button>
            </div>

            {/* PATCH 23A: Shared Track Corridor (live-linked multi-track chaining) */}
            <div className="mp-control-block">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="mp-label">
                  {language === 'th' ? 'รางกลางที่ใช้ร่วม (Track)' : 'Shared Track Corridor'}
                </span>
                {activeLine.segments.length > 0 && !activeLine.trackRefs?.length && (
                  <button
                    type="button"
                    className="mp-btn-ghost"
                    style={{ fontSize: 11, padding: '3px 8px' }}
                    onClick={() => promoteLineToTrack(activeLine.id)}
                  >
                    {language === 'th' ? '+ แปลงเป็นรางกลาง' : '+ Promote to Track'}
                  </button>
                )}
              </div>

              {activeLine.trackRefs && activeLine.trackRefs.length > 0 && (
                <div style={{ display: 'grid', gap: 5, marginTop: 4 }}>
                  {activeLine.trackRefs.map((ref, idx) => {
                    const tr = tracks[ref.trackId];
                    const label = tr
                      ? language === 'th'
                        ? tr.nameTh
                        : tr.nameEn
                      : ref.trackId;
                    const fromName = ref.fromStationId
                      ? (language === 'th'
                          ? stations[ref.fromStationId]?.nameTh
                          : stations[ref.fromStationId]?.nameEn) || ref.fromStationId
                      : language === 'th'
                        ? 'ต้นทาง'
                        : 'Start';
                    const toName = ref.toStationId
                      ? (language === 'th'
                          ? stations[ref.toStationId]?.nameTh
                          : stations[ref.toStationId]?.nameEn) || ref.toStationId
                      : language === 'th'
                        ? 'ปลายทาง'
                        : 'End';
                    return (
                      <div
                        key={`${ref.trackId}_${idx}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          fontSize: 11.5,
                          padding: '6px 8px',
                          borderRadius: 4,
                          border: '1px solid var(--border-subtle)',
                          borderLeft: `3px solid ${activeLine.color}`,
                          background: 'var(--bg-surface)',
                        }}
                      >
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <strong>{idx + 1}. {label}</strong>{' '}
                          <span style={{ color: 'var(--text-muted)' }}>({fromName} → {toName})</span>
                        </span>
                        <button
                          type="button"
                          className="mp-icon-btn is-danger"
                          title={language === 'th' ? 'ถอดรางนี้ออกจากสาย' : 'Detach track'}
                          onClick={() => {
                            const next = (activeLine.trackRefs ?? []).filter((_, i) => i !== idx);
                            setLineTrackRefs(activeLine.id, next);
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {Object.keys(tracks).length > 0 && (() => {
                const trackArr = Object.values(tracks);
                const activePickId = pickTrackId && tracks[pickTrackId] ? pickTrackId : trackArr[0].id;
                const pickedTrack = tracks[activePickId];
                const trStIds = pickedTrack ? getOrderedSegmentStationIds(pickedTrack.segments) : [];
                return (
                  <div style={{ display: 'grid', gap: 5, marginTop: 6 }}>
                    <select
                      className="mp-select-input"
                      value={activePickId}
                      onChange={(e) => {
                        setPickTrackId(e.target.value);
                        setPickFromStId('');
                        setPickToStId('');
                      }}
                    >
                      {trackArr.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {language === 'th' ? tr.nameTh : tr.nameEn}
                        </option>
                      ))}
                    </select>
                    {trStIds.length >= 2 && (() => {
                      const canAttach =
                        Boolean(pickFromStId) &&
                        Boolean(pickToStId) &&
                        pickFromStId !== pickToStId;
                      return (
                        <>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                            <select
                              className="mp-select-input"
                              value={pickFromStId}
                              onChange={(e) => setPickFromStId(e.target.value)}
                            >
                              <option value="">
                                {language === 'th' ? 'เลือกสถานีต้นช่วง' : 'From station'}
                              </option>
                              {trStIds.map((sid) => (
                                <option key={sid} value={sid}>
                                  {(language === 'th' ? stations[sid]?.nameTh : stations[sid]?.nameEn) || sid}
                                </option>
                              ))}
                            </select>
                            <select
                              className="mp-select-input"
                              value={pickToStId}
                              onChange={(e) => setPickToStId(e.target.value)}
                            >
                              <option value="">
                                {language === 'th' ? 'เลือกสถานีปลายช่วง' : 'To station'}
                              </option>
                              {trStIds.map((sid) => (
                                <option key={sid} value={sid}>
                                  {(language === 'th' ? stations[sid]?.nameTh : stations[sid]?.nameEn) || sid}
                                </option>
                              ))}
                            </select>
                          </div>
                          <button
                            type="button"
                            className="mp-btn-ghost"
                            disabled={!canAttach}
                            style={{
                              justifyContent: 'center',
                              fontSize: 12,
                              opacity: canAttach ? 1 : 0.5,
                            }}
                            onClick={() => {
                              if (!canAttach) return;
                              appendTrackSliceToLine(
                                activeLine.id,
                                activePickId,
                                pickFromStId,
                                pickToStId
                              );
                              setPickFromStId('');
                              setPickToStId('');
                            }}
                          >
                            {language === 'th'
                              ? '+ ต่อเฉพาะช่วงรางนี้'
                              : '+ Append Segment'}
                          </button>
                        </>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* PATCH 31A: Direct cross-line segment copy (no shared track setup needed) */}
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

            {/* PATCH 24A: Stop Pattern (collapsed dropdown + Stop All button) */}
            {(() => {
              const allIds = getLineStationIds(activeLine);
              if (allIds.length < 3) return null;
              const midIds = allIds.slice(1, -1);
              const skippedSet = new Set(activeLine.skippedStationIds ?? []);
              const summaryText =
                skippedSet.size > 0
                  ? language === 'th'
                    ? `ผ่าน ${skippedSet.size} / ${midIds.length} สถานี`
                    : `Skipping ${skippedSet.size} / ${midIds.length}`
                  : language === 'th'
                    ? 'จอดทุกสถานี'
                    : 'All stops';
              return (
                <div className="mp-control-block">
                  <button
                    type="button"
                    className="mp-seg-toggle-btn"
                    onClick={() => setStopPatternOpen((v) => !v)}
                    aria-expanded={stopPatternOpen}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span>
                        {language === 'th'
                          ? 'จุดจอด / วิ่งผ่านไม่จอด'
                          : 'Stop Pattern'}
                      </span>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 600,
                          color: skippedSet.size > 0 ? 'var(--accent)' : 'var(--text-muted)',
                        }}
                      >
                        · {summaryText}
                      </span>
                    </span>
                    {stopPatternOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>

                  {stopPatternOpen && (
                    <div
                      style={{
                        display: 'grid',
                        gap: 0,
                        marginTop: 6,
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 4,
                        overflow: 'hidden',
                        background: 'var(--bg-surface)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          borderBottom: '1px solid var(--border-subtle)',
                          background: 'var(--bg-subtle)',
                        }}
                      >
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {language === 'th'
                            ? 'คลิกสถานีเพื่อสลับจอด / ผ่านไม่จอด'
                            : 'Toggle stop / pass-through'}
                        </span>
                        <button
                          type="button"
                          className="mp-btn-ghost"
                          disabled={skippedSet.size === 0}
                          style={{
                            fontSize: 11,
                            padding: '2px 8px',
                            borderRadius: 3,
                            opacity: skippedSet.size === 0 ? 0.45 : 1,
                          }}
                          onClick={() =>
                            updateLine(activeLine.id, { skippedStationIds: undefined })
                          }
                        >
                          {language === 'th' ? 'จอดทุกสถานี' : 'Stop all'}
                        </button>
                      </div>

                      {midIds.map((sid, idx) => {
                        const st = stations[sid];
                        if (!st) return null;
                        const skipped = skippedSet.has(sid);
                        const label =
                          (language === 'th' ? st.nameTh : st.nameEn) || st.code || sid;
                        return (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => toggleLineSkippedStation(activeLine.id, sid)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              width: '100%',
                              padding: '7px 10px',
                              border: 'none',
                              borderTop: idx > 0 ? '1px solid var(--border-subtle)' : 'none',
                              background: 'transparent',
                              color: skipped ? 'var(--text-muted)' : 'var(--text-primary)',
                              fontSize: 12,
                              textAlign: 'left',
                              cursor: 'pointer',
                            }}
                          >
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                minWidth: 0,
                                textDecoration: skipped ? 'line-through' : 'none',
                              }}
                            >
                              <span
                                aria-hidden="true"
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  flexShrink: 0,
                                  background: skipped ? 'transparent' : activeLine.color,
                                  border: `2px solid ${skipped ? 'var(--text-muted)' : activeLine.color}`,
                                }}
                              />
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {label}
                              </span>
                            </span>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                flexShrink: 0,
                                color: skipped ? 'var(--text-muted)' : 'var(--accent)',
                              }}
                            >
                              {skipped
                                ? language === 'th'
                                  ? 'ผ่าน'
                                  : 'PASS'
                                : language === 'th'
                                  ? 'จอด'
                                  : 'STOP'}
                            </span>
                          </button>
                        );
                      })}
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
                  {activeLine.vehicleCount ?? 2}{' '}
                  <small style={{ fontWeight: 400, opacity: 0.7 }}>
                    (
                    {Object.values(lines).reduce(
                      (sum, l) => sum + (l.vehicleCount ?? 2),
                      0
                    )}
                    /{MAX_TOTAL_VEHICLES})
                  </small>
                </strong>
              </div>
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
                    {mergedRanges.map((r, idx) => (
                      <button
                        key={`${r.fromId}-${r.toId}-${idx}`}
                        type="button"
                        className="mp-grade-summary-row"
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
                          <i
                            className="mp-st-grade-dot"
                            style={{ backgroundColor: gradeDotColor(r.grade) }}
                          />
                          <span>{t.grades[r.grade]}</span>
                          <span className="mp-grade-sum-n">{r.count}</span>
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="mp-grade-editor">
                    <div className="mp-range-selects">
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
                      <span className="mp-range-arrow">–</span>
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
              (st) => getLinesPassingStation(lines, st.id).length >= 2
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
            const elTotal = allSegs.filter((s) => s.grade === 'elevated').length;
            const agTotal = allSegs.filter((s) => s.grade === 'at-grade').length;
            const ugTotal = allSegs.filter((s) => s.grade === 'underground').length;
            const segDenom = Math.max(1, allSegs.length);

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
    </aside>
  );
}
