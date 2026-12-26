import { useEffect, useState } from 'react';
import { sfx } from '../utils/sound';
import { panToKeepingZoom } from '../utils/mapBridge';
import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Clock,
  Flag,
  GitBranch,
  Link2,
  Monitor,
  Trash2,
  X,
} from 'lucide-react';
import { PipeText } from './PipeText';
import { ModeIcon } from './ModeIcon';
import { DepartureBoardModal } from './DepartureBoardModal';
import {
  formatSystemLabel,
  type CustomPlatformEntry,
  type DoorSide,
  type StationServiceStatus,
} from '../types/transit';
import {
  getActiveStationList,
  getCombinedStationCodes,
  getLineStationIds,
  getLinesStoppingStation,
  getStationCodeForLine,
  getStationPassagesInLine,
  useTransitStore,
} from '../store/useTransitStore';
import {
  haversineDistanceKm,
  lineDistanceKm,
  polylineDistanceKm,
} from '../utils/geometry';
import {
  computeNextDepartures,
  computeStationOffsetMin,
  isStationOpenAt,
} from '../utils/clock';
import { resolveTimetableProfile } from '../constants/timetables';
import { getContrastTextColor, getLineBadgeStyle } from '../utils/color';
import { TRANSLATIONS } from '../i18n/translations';

type TransferChoice = 'same-station' | 'separate-diff-name' | 'separate-same-name';

export function StationCard() {
  const language = useTransitStore((s) => s.language);
  const selectedStationId = useTransitStore((s) => s.selectedStationId);
  const stations = useTransitStore((s) => s.stations);
  const lines = useTransitStore((s) => s.lines);
  const transfers = useTransitStore((s) => s.transfers);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const modeFilters = useTransitStore((s) => s.modeFilters);

  const setSelectedStationId = useTransitStore((s) => s.setSelectedStationId);
  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const jumpToStation = (targetId: string) => {
    const target = stations[targetId];
    setSelectedStationId(targetId);
    if (target) {
      panToKeepingZoom(target.coordinates);
    }
  };
  const updateStation = useTransitStore((s) => s.updateStation);
  const upsertStationPlatform = useTransitStore((s) => s.upsertStationPlatform);
  const deleteStation = useTransitStore((s) => s.deleteStation);
  const openTimetable = useTransitStore((s) => s.openTimetable);
  const linkStationsTransfer = useTransitStore((s) => s.linkStationsTransfer);
  const removeTransferLink = useTransitStore((s) => s.removeTransferLink);
  const attachLineToStation = useTransitStore((s) => s.attachLineToStation);
  const detachLineFromStation = useTransitStore((s) => s.detachLineFromStation);
  const createBranchLine = useTransitStore((s) => s.createBranchLine);

  const [linkOpen, setLinkOpen] = useState(false);
  const [linkChoice, setLinkChoice] = useState<TransferChoice>('separate-diff-name');
  const [targetStationId, setTargetStationId] = useState('');
  const [targetLineId, setTargetLineId] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [lineFilterMode, setLineFilterMode] = useState<string>('all');
  const [lineFilterId, setLineFilterId] = useState<string>('all');
  const [heroModeTab, setHeroModeTab] = useState<string>('');
  const [lineSearchQuery, setLineSearchQuery] = useState<string>('');
  const [showAllLinesExpanded, setShowAllLinesExpanded] = useState<boolean>(false);
  const [trainStopFilter, setTrainStopFilter] = useState<'all' | 'stop' | 'pass'>('all');

  useEffect(() => {
    setShowDetails(false);
    setBoardOpen(false);
    setLineFilterMode('all');
    setLineFilterId('all');
    setHeroModeTab('');
    setLineSearchQuery('');
    setShowAllLinesExpanded(false);
    setTrainStopFilter('all');
  }, [selectedStationId]);

  const t = TRANSLATIONS[language];
  const station = selectedStationId ? stations[selectedStationId] : undefined;
  if (!station) return null;

  const allPassingLines = getLinesStoppingStation(lines, station.id);
  const modeFilteredLines = allPassingLines.filter(
    (l) => modeFilters[l.mode] !== false
  );
  const availableHeroModes = Array.from(
    new Set(modeFilteredLines.map((l) => l.mode))
  );
  const effectiveHeroMode =
    availableHeroModes.length > 0
      ? availableHeroModes.includes(heroModeTab as typeof availableHeroModes[number])
        ? heroModeTab
        : availableHeroModes[0]
      : '';
  const heroPassingLines =
    availableHeroModes.length >= 2
      ? modeFilteredLines.filter((l) => l.mode === effectiveHeroMode)
      : modeFilteredLines;

  // PATCH 43A: Keep both hero and details views strictly aligned with modeFilters and selected tab
  const passingLines = heroPassingLines;
  const isTrainOnlyView = effectiveHeroMode === 'train';

  const initialBoardFilter: 'train' | 'rail' | 'ferry' | 'road' | undefined =
    effectiveHeroMode === 'train'
      ? 'train'
      : effectiveHeroMode === 'metro' || effectiveHeroMode === 'tram'
        ? 'rail'
        : effectiveHeroMode === 'ferry'
          ? 'ferry'
          : effectiveHeroMode
            ? 'road'
            : undefined;

  const allStationTransfers = transfers.filter(
    (tr) => tr.stationAId === station.id || tr.stationBId === station.id
  );
  const stationTransfers = isTrainOnlyView
    ? []
    : allStationTransfers.filter((tr) => {
        const otherId = tr.stationAId === station.id ? tr.stationBId : tr.stationAId;
        const otherLines = getLinesStoppingStation(lines, otherId);
        if (otherLines.length === 0) return modeFilteredLines.length > 0;
        const allowedLines = otherLines.filter((ol) => modeFilters[ol.mode] !== false);
        if (allowedLines.length === 0) return false;
        if (availableHeroModes.length >= 2 && effectiveHeroMode) {
          return allowedLines.some((ol) => ol.mode === effectiveHeroMode);
        }
        return true;
      });
  const isInterchange =
    !isTrainOnlyView && (passingLines.length >= 2 || stationTransfers.length > 0);
  const isMultiLine = passingLines.length >= 2;
  const primaryColor = passingLines[0]?.color || '#2563eb';
  const stationOpen = isStationOpenAt(station, clockMinutes);

  const buildColorBand = (colors: string[]) => {
    if (colors.length === 0) return '#2563eb';
    if (colors.length === 1) return colors[0];
    const step = 100 / colors.length;
    const stops = colors
      .map((c, i) => `${c} ${(i * step).toFixed(1)}% ${((i + 1) * step).toFixed(1)}%`)
      .join(', ');
    return `linear-gradient(90deg, ${stops})`;
  };
  const multiColorBand = buildColorBand(passingLines.map((l) => l.color));

  if (!showDetails) {
    const primaryLine = passingLines[0];
    const headerTextColor = isMultiLine ? '#ffffff' : getContrastTextColor(primaryColor);
    const primaryName =
      (language === 'th' ? station.nameTh : station.nameEn) ||
      station.nameTh ||
      station.nameEn ||
      station.code ||
      (language === 'th' ? 'สถานีใหม่ (ยังไม่ตั้งชื่อ)' : 'Unnamed station');
    const secondaryName =
      language === 'th'
        ? station.nameEn && station.nameEn !== primaryName
          ? station.nameEn
          : ''
        : station.nameTh && station.nameTh !== primaryName
          ? station.nameTh
          : '';

    const lineInfos = passingLines.flatMap((line) => {
      const orderedIds = getLineStationIds(line);
      const passages = getStationPassagesInLine(line, station.id);
      const effectivePassages =
        passages.length > 0
          ? passages
          : [{ index: -1, prevStId: null, nextStId: null, isTerminus: false }];
      const isMultiDeck = effectivePassages.length >= 2;

      let trackGradeLabel = '';
      let trackGradeColor = '#64748b';
      const gradeSource =
        station.grade ??
        line.segments.find(
          (seg) =>
            seg.fromStationId !== seg.toStationId &&
            (seg.fromStationId === station.id || seg.toStationId === station.id)
        )?.grade;
      if (gradeSource === 'elevated') {
        trackGradeLabel = language === 'th' ? 'ยกระดับ' : 'Elevated';
        trackGradeColor = '#2563eb';
      } else if (gradeSource === 'underground') {
        trackGradeLabel = language === 'th' ? 'ใต้ดิน' : 'Underground';
        trackGradeColor = '#64748b';
      } else if (gradeSource === 'at-grade') {
        trackGradeLabel = language === 'th' ? 'พื้นดิน' : 'At-grade';
        trackGradeColor = '#16a34a';
      }

      const profile = resolveTimetableProfile(line);
      const distKm = lineDistanceKm(line, stations);

      return effectivePassages.map((passage, deckIdx) => {
        let prevStId: string | null = null;
        let nextStId: string | null = null;
        let prevStName = '';
        let nextStName = '';
        if (passage.prevStId) {
          const prevSt = stations[passage.prevStId];
          if (prevSt) {
            prevStId = prevSt.id;
            prevStName =
              (language === 'th' ? prevSt.nameTh : prevSt.nameEn) || prevSt.code || '—';
          }
        }
        if (passage.nextStId) {
          const nextSt = stations[passage.nextStId];
          if (nextSt) {
            nextStId = nextSt.id;
            nextStName =
              (language === 'th' ? nextSt.nameTh : nextSt.nameEn) || nextSt.code || '—';
          }
        }

        let nextDepText = '—';
        if (!stationOpen) {
          nextDepText = language === 'th' ? 'ปิด' : 'Closed';
        } else {
          const offsetMin = computeStationOffsetMin(
            line,
            stations,
            orderedIds,
            station.id,
            profile,
            passage.index >= 0 ? passage.index : undefined
          );
          const dep = computeNextDepartures(
            line,
            distKm,
            clockMinutes,
            1,
            'weekday',
            offsetMin
          );
          nextDepText =
            dep.status === 'closed'
              ? language === 'th'
                ? 'นอกเวลา'
                : 'Off hrs'
              : dep.times[0] || dep.firstDeparture;
        }

        return {
          line,
          deckIdx,
          isMultiDeck,
          deckLabel: isMultiDeck
            ? language === 'th'
              ? `ชั้นที่ ${deckIdx + 1}`
              : `Level ${deckIdx + 1}`
            : '',
          prevStId,
          nextStId,
          prevStName,
          nextStName,
          isTerminus: passage.isTerminus,
          trackGradeLabel,
          trackGradeColor,
          nextDepText,
        };
      });
    });

    const singleInfo = lineInfos.length === 1 ? lineInfos[0] : null;
    // PATCH 41C: Deduplicate branches that share the same parent line / badge+color on the signpost
    const uniqueHeroLines = passingLines.filter((line, idx, arr) => {
      const rootId = line.parentLineId ?? line.id;
      const badge = line.routeNumber || line.code || '';
      return (
        arr.findIndex((o) => {
          const oRoot = o.parentLineId ?? o.id;
          const oBadge = o.routeNumber || o.code || '';
          return (
            oRoot === rootId ||
            (Boolean(badge) && oBadge === badge && o.color === line.color)
          );
        }) === idx
      );
    });
    const hasDistinctHeroMulti = uniqueHeroLines.length >= 2;
    const isLargeTrainHub = isTrainOnlyView && uniqueHeroLines.length > 6;
    const distinctLabels = Array.from(
      new Set(
        uniqueHeroLines.map((l) =>
          l.system ? formatSystemLabel(l.system, language) : t.modes[l.mode]
        )
      )
    );
    const connectionCount = uniqueHeroLines.length + stationTransfers.length;

    return (
      <>
      <div
        className="mp-station-card is-preview is-dimensional"
        role="dialog"
        aria-label={t.stationCard.title}
      >
        {/* Multi-color dimensional gradient header band (solid dark-rail for 7+ train hubs) */}
        <div
          className="mp-st-sign-banner"
          style={{
            background: isLargeTrainHub
              ? 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)'
              : hasDistinctHeroMulti
                ? multiColorBand
                : `linear-gradient(135deg, ${primaryColor} 0%, ${primaryColor}dd 100%)`,
            color: isLargeTrainHub ? '#f8fafc' : headerTextColor,
          }}
        >
          <div className="mp-st-sign-banner-left">
            {hasDistinctHeroMulti ? (
              <span className="mp-st-banner-frosted">
                <span className="mp-st-sign-banner-label">
                  {isLargeTrainHub
                    ? language === 'th'
                      ? 'สถานีชุมทางรถไฟ'
                      : 'Rail Hub'
                    : distinctLabels.join(' · ')}
                </span>
                <span className="mp-st-sign-pill-light">
                  {isLargeTrainHub
                    ? language === 'th'
                      ? `${uniqueHeroLines.length} ขบวน/สาย`
                      : `${uniqueHeroLines.length} services`
                    : language === 'th'
                      ? `จุดเชื่อมต่อ · ${uniqueHeroLines.length} สาย`
                      : `Interchange · ${uniqueHeroLines.length} lines`}
                </span>
              </span>
            ) : (
              <>
                {primaryLine && <ModeIcon mode={primaryLine.mode} size={13} />}
                <span className="mp-st-sign-banner-label">
                  {primaryLine
                    ? distinctLabels[0]
                    : language === 'th'
                      ? 'สถานีอิสระ'
                      : 'Standalone'}
                </span>
                {singleInfo?.isTerminus && (
                  <span className="mp-st-sign-pill-light">
                    {!singleInfo.prevStId && singleInfo.nextStId
                      ? language === 'th'
                        ? 'ต้นทาง'
                        : 'Origin'
                      : singleInfo.prevStId && !singleInfo.nextStId
                        ? language === 'th'
                          ? 'ปลายทาง'
                          : 'Terminus'
                        : language === 'th'
                          ? 'ต้น/ปลาย'
                          : 'Terminus'}
                  </span>
                )}
                {isInterchange && (
                  <span className="mp-st-sign-pill-light">
                    {language === 'th' ? 'จุดเชื่อมต่อ' : 'Interchange'}
                  </span>
                )}
              </>
            )}
          </div>
          <button
            type="button"
            className="mp-st-sign-close"
            style={{
              color: isLargeTrainHub ? '#f8fafc' : headerTextColor,
              background: isMultiLine ? 'rgba(15, 23, 42, 0.54)' : undefined,
            }}
            onClick={() => setSelectedStationId(null)}
            title={t.stationCard.close}
          >
            <X size={15} />
          </button>
        </div>

        {/* Centered hero signboard */}
        <div className="mp-st-sign-hero is-balanced">
          {hasDistinctHeroMulti ? (
            <div className="mp-st-hero-circles-row">
              {(showAllLinesExpanded && !isLargeTrainHub
                ? uniqueHeroLines
                : uniqueHeroLines.slice(0, 6)
              ).map((line) => (
                <button
                  key={line.id}
                  type="button"
                  className="mp-st-hero-circle is-multi is-clickable"
                  style={getLineBadgeStyle(line.color)}
                  onClick={() => setActiveLineId(line.id)}
                  title={(language === 'th' ? line.nameTh : line.nameEn) || line.code}
                >
                  {line.routeNumber || line.code || '•'}
                </button>
              ))}
              {uniqueHeroLines.length > 6 && (
                <button
                  type="button"
                  className="mp-st-hero-more-pill"
                  onClick={() => setShowAllLinesExpanded((v) => !v)}
                  title={
                    language === 'th'
                      ? showAllLinesExpanded
                        ? 'ย่อรายการ'
                        : `ดูทั้งหมด ${uniqueHeroLines.length} สาย/ขบวน`
                      : showAllLinesExpanded
                        ? 'Collapse list'
                        : `Show all ${uniqueHeroLines.length} lines`
                  }
                >
                  {showAllLinesExpanded && !isLargeTrainHub
                    ? language === 'th'
                      ? 'ย่อ'
                      : 'Less'
                    : `+${uniqueHeroLines.length - 6}`}
                </button>
              )}
            </div>
          ) : (
            <div
              className="mp-st-hero-circle"
              style={getLineBadgeStyle(primaryColor)}
            >
              {getCombinedStationCodes(
                station,
                uniqueHeroLines.map((l) => l.id)
              ) ||
                primaryLine?.routeNumber ||
                primaryLine?.code ||
                '•'}
            </div>
          )}

          <div className="mp-st-sign-title is-centered">
            <PipeText text={primaryName} />
          </div>
          {secondaryName && (
            <div className="mp-st-sign-sub is-centered">
              <PipeText text={secondaryName} />
            </div>
          )}
          {(() => {
            if (isLargeTrainHub) {
              return station.code ? (
                <div
                  className="mp-st-sign-sub is-centered"
                  style={{ fontWeight: 700, opacity: 0.9, letterSpacing: '0.03em' }}
                >
                  {station.code}
                </div>
              ) : null;
            }
            const combined = getCombinedStationCodes(
              station,
              passingLines.map((l) => l.id)
            );
            return isMultiLine && combined ? (
              <div
                className="mp-st-sign-sub is-centered"
                style={{ fontWeight: 700, opacity: 0.95, letterSpacing: '0.03em' }}
              >
                {combined}
              </div>
            ) : null;
          })()}

          <div className="mp-st-live-row">
            <span className={`mp-st-live-pill ${stationOpen ? 'is-open' : 'is-closed'}`}>
              <i className="mp-st-live-dot" />
              {stationOpen
                ? language === 'th'
                  ? 'เปิดให้บริการ'
                  : 'Open'
                : language === 'th'
                  ? 'ปิดให้บริการ'
                  : 'Closed'}
            </span>
          </div>
          {availableHeroModes.length >= 2 && (
            <div className="mp-st-mode-tabs" role="tablist" aria-label={language === 'th' ? 'แยกประเภทรถ' : 'Transit mode'}>
              {availableHeroModes.map((mode) => {
                const isActive = mode === effectiveHeroMode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`mp-st-mode-tab ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      setHeroModeTab(mode);
                      setLineFilterMode('all');
                      setLineFilterId('all');
                    }}
                  >
                    <ModeIcon mode={mode} size={13} />
                    <span>{t.modes[mode]}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Single-line & ALL multi-line / multi-deck stations use spacious full-width left/right signboard strips */}
        {lineInfos.length >= 2 ? (() => {
          const showFilterBar = passingLines.length > 3;
          const distinctModes = Array.from(new Set(passingLines.map((l) => l.mode)));
          const modeFiltered =
            lineFilterMode === 'all'
              ? lineInfos
              : lineInfos.filter((i) => i.line.mode === lineFilterMode);
          const uniqueFilterLines = Array.from(
            new Map(modeFiltered.map((i) => [i.line.id, i.line])).values()
          );
          const q = lineSearchQuery.trim().toLowerCase();
          const baseVisibleInfos = (
            lineFilterId === 'all'
              ? modeFiltered
              : modeFiltered.filter((i) => i.line.id === lineFilterId)
          ).filter((i) => {
            if (!isLargeTrainHub || trainStopFilter === 'all') return true;
            const isSk = Boolean(i.line.skippedStationIds?.includes(station.id));
            return trainStopFilter === 'pass' ? isSk : !isSk;
          });
          const filteredInfos = q
            ? baseVisibleInfos.filter((i) => {
                const hay = [
                  i.line.routeNumber,
                  i.line.code,
                  i.line.nameTh,
                  i.line.nameEn,
                  i.prevStName,
                  i.nextStName,
                ]
                  .filter(Boolean)
                  .join(' ')
                  .toLowerCase();
                return hay.includes(q);
              })
            : baseVisibleInfos;
          const MAX_COLLAPSED = 6;
          const shouldCap = !showAllLinesExpanded && !q && lineFilterId === 'all' && filteredInfos.length > MAX_COLLAPSED;
          const visibleInfos = shouldCap ? filteredInfos.slice(0, MAX_COLLAPSED) : filteredInfos;

          return (
            <>
              {showFilterBar && (
                <div className="mp-st-filter-bar">
                  <div className="mp-st-filter-selects">
                    {distinctModes.length >= 2 && (
                      <select
                        className="mp-select-input"
                        value={lineFilterMode}
                        onChange={(e) => {
                          setLineFilterMode(e.target.value);
                          setLineFilterId('all');
                        }}
                        aria-label={language === 'th' ? 'กรองตามประเภท' : 'Filter by mode'}
                      >
                        <option value="all">
                          {language === 'th' ? 'ทุกประเภท' : 'All modes'}
                        </option>
                        {distinctModes.map((m) => (
                          <option key={m} value={m}>
                            {t.modes[m]}
                          </option>
                        ))}
                      </select>
                    )}
                    <select
                      className="mp-select-input"
                      value={lineFilterId}
                      onChange={(e) => setLineFilterId(e.target.value)}
                      aria-label={language === 'th' ? 'เลือกสาย' : 'Select line'}
                    >
                      <option value="all">
                        {language === 'th'
                          ? `ทุกสาย (${uniqueFilterLines.length})`
                          : `All lines (${uniqueFilterLines.length})`}
                      </option>
                      {uniqueFilterLines.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.routeNumber || l.code ? `${l.routeNumber || l.code} · ` : ''}
                          {(language === 'th' ? l.nameTh : l.nameEn) || l.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  {isLargeTrainHub && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      {(
                        [
                          { id: 'all', th: 'ทั้งหมด', en: 'All' },
                          { id: 'stop', th: 'จอดที่นี่', en: 'Stopping' },
                          { id: 'pass', th: 'ผ่านไม่จอด', en: 'Pass-through' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          className={`mp-st-mode-tab ${trainStopFilter === tab.id ? 'is-active' : ''}`}
                          style={{ padding: '3px 8px', fontSize: 11 }}
                          onClick={() => setTrainStopFilter(tab.id)}
                        >
                          {language === 'th' ? tab.th : tab.en}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    type="search"
                    className="mp-input mp-st-line-search"
                    value={lineSearchQuery}
                    onChange={(e) => setLineSearchQuery(e.target.value)}
                    placeholder={
                      language === 'th'
                        ? 'ค้นหาเลขขบวน / ชื่อสาย / ปลายทาง…'
                        : 'Search train #, line, or destination…'
                    }
                  />
                  <span className="mp-st-filter-count">
                    {language === 'th'
                      ? `แสดง ${visibleInfos.length} / ${filteredInfos.length} สาย/ขบวน`
                      : `Showing ${visibleInfos.length} / ${filteredInfos.length} lines`}
                  </span>
                </div>
              )}

              <div
                className="mp-st-two-line-strips"
                style={
                  isLargeTrainHub || showAllLinesExpanded
                    ? { maxHeight: 290, overflowY: 'auto', paddingRight: 2 }
                    : undefined
                }
              >
                {(() => {
                  const hasDistinctLineCodes =
                    new Set(
                      passingLines
                        .map((l) => getStationCodeForLine(station, l.id).trim().toLowerCase())
                        .filter(Boolean)
                    ).size >= 2;
                  return visibleInfos.map((info) => {
                  const lName =
                    (language === 'th' ? info.line.nameTh : info.line.nameEn) || info.line.code;
                  const lCode = getStationCodeForLine(station, info.line.id);
                  return (
                    <div key={`${info.line.id}_${info.deckIdx}`} className="mp-st-two-line-item">
                      <div className="mp-st-two-line-head">
                        <span className="mp-st-two-line-id">
                          <span
                            className={
                              info.line.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'
                            }
                            style={getLineBadgeStyle(info.line.color)}
                          >
                            {info.line.routeNumber || info.line.code || '•'}
                          </span>
                          <span className="mp-st-two-line-name">
                            {lName}
                            {hasDistinctLineCodes && lCode ? ` [${lCode}]` : ''}
                            {info.deckLabel ? ` · ${info.deckLabel}` : ''}
                          </span>
                        </span>
                        <span className="mp-st-two-line-meta">
                          {info.trackGradeLabel && (
                            <span className="mp-st-grade-val">
                              <i
                                className="mp-st-grade-dot"
                                style={{ backgroundColor: info.trackGradeColor }}
                              />
                              {info.trackGradeLabel}
                            </span>
                          )}
                          {info.line.mode !== 'train' && <strong>{info.nextDepText}</strong>}
                        </span>
                      </div>
                      {(info.prevStName || info.nextStName) && (
                        <div className="mp-st-dir-strip is-inline">
                          <div className={`mp-st-dir-side is-left ${!info.prevStName ? 'is-empty' : ''}`}>
                            {info.prevStId && info.prevStName ? (
                              <button
                                type="button"
                                className="mp-st-dir-btn"
                                onClick={() => jumpToStation(info.prevStId!)}
                                title={language === 'th' ? `ไปดูสถานี ${info.prevStName}` : `View ${info.prevStName}`}
                              >
                                <span className="mp-st-dir-arrow" style={{ color: info.line.color }}>←</span>
                                <span className="mp-st-dir-name">{info.prevStName}</span>
                              </button>
                            ) : (
                              <span className="mp-st-dir-name is-end">
                                {language === 'th' ? 'ต้นทาง' : 'Origin'}
                              </span>
                            )}
                          </div>
                          <span className="mp-st-dir-sep" style={{ backgroundColor: info.line.color }} />
                          <div className={`mp-st-dir-side is-right ${!info.nextStName ? 'is-empty' : ''}`}>
                            {info.nextStId && info.nextStName ? (
                              <button
                                type="button"
                                className="mp-st-dir-btn is-right"
                                onClick={() => jumpToStation(info.nextStId!)}
                                title={language === 'th' ? `ไปดูสถานี ${info.nextStName}` : `View ${info.nextStName}`}
                              >
                                <span className="mp-st-dir-name">{info.nextStName}</span>
                                <span className="mp-st-dir-arrow" style={{ color: info.line.color }}>→</span>
                              </button>
                            ) : (
                              <span className="mp-st-dir-name is-end">
                                {language === 'th' ? 'ปลายทาง' : 'Terminus'}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                  });
                })()}
              </div>
              {filteredInfos.length > MAX_COLLAPSED && !q && lineFilterId === 'all' && (
                <button
                  type="button"
                  className="mp-st-expand-lines-btn"
                  onClick={() => setShowAllLinesExpanded((v) => !v)}
                >
                  {showAllLinesExpanded
                    ? language === 'th'
                      ? 'ย่อเก็บรายการ'
                      : 'Show less'
                    : language === 'th'
                      ? `ดูทั้งหมด (${filteredInfos.length} สาย/ขบวน)`
                      : `Show all (${filteredInfos.length} lines)`}
                </button>
              )}
            </>
          );
        })() : (
          <>
            {(singleInfo?.prevStName || singleInfo?.nextStName) && (
              <div className="mp-st-dir-strip">
                <div className={`mp-st-dir-side is-left ${!singleInfo?.prevStName ? 'is-empty' : ''}`}>
                  {singleInfo?.prevStId && singleInfo?.prevStName ? (
                    <button
                      type="button"
                      className="mp-st-dir-btn"
                      onClick={() => jumpToStation(singleInfo.prevStId!)}
                      title={language === 'th' ? `ไปดูสถานี ${singleInfo.prevStName}` : `View ${singleInfo.prevStName}`}
                    >
                      <span className="mp-st-dir-arrow" style={{ color: primaryColor }}>←</span>
                      <span className="mp-st-dir-name">{singleInfo.prevStName}</span>
                    </button>
                  ) : (
                    <span className="mp-st-dir-name is-end">
                      {language === 'th' ? 'ต้นทาง' : 'Origin'}
                    </span>
                  )}
                </div>
                <span className="mp-st-dir-sep" style={{ backgroundColor: primaryColor }} />
                <div className={`mp-st-dir-side is-right ${!singleInfo?.nextStName ? 'is-empty' : ''}`}>
                  {singleInfo?.nextStId && singleInfo?.nextStName ? (
                    <button
                      type="button"
                      className="mp-st-dir-btn is-right"
                      onClick={() => jumpToStation(singleInfo.nextStId!)}
                      title={language === 'th' ? `ไปดูสถานี ${singleInfo.nextStName}` : `View ${singleInfo.nextStName}`}
                    >
                      <span className="mp-st-dir-name">{singleInfo.nextStName}</span>
                      <span className="mp-st-dir-arrow" style={{ color: primaryColor }}>→</span>
                    </button>
                  ) : (
                    <span className="mp-st-dir-name is-end">
                      {language === 'th' ? 'ปลายทาง' : 'Terminus'}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="mp-st-kpi-strip">
              {singleInfo?.line.mode === 'train' ? (
                <div className="mp-st-kpi-tile">
                  <span className="mp-st-kpi-label">
                    {language === 'th' ? 'เวลาจอด' : 'Dwell'}
                  </span>
                  <strong className="mp-st-kpi-value">
                    {singleInfo.isTerminus
                      ? !singleInfo.prevStId && singleInfo.nextStId
                        ? language === 'th'
                          ? 'ต้นทาง'
                          : 'Origin'
                        : singleInfo.prevStId && !singleInfo.nextStId
                          ? language === 'th'
                            ? 'ปลายทาง'
                            : 'Terminus'
                          : language === 'th'
                            ? 'ต้น/ปลาย'
                            : 'Term.'
                      : `${Math.max(
                          0,
                          Math.round(
                            station.dwellMinutesByLine?.[singleInfo.line.id] ??
                              station.dwellMinutes ??
                              2
                          )
                        )} ${language === 'th' ? 'นาที' : 'min'}`}
                  </strong>
                </div>
              ) : (
                <div className="mp-st-kpi-tile">
                  <span className="mp-st-kpi-label">
                    {language === 'th' ? 'ออกถัดไป' : 'Next'}
                  </span>
                  <strong className="mp-st-kpi-value">
                    {singleInfo?.nextDepText || (stationOpen ? '—' : language === 'th' ? 'ปิด' : 'Closed')}
                  </strong>
                </div>
              )}
              <div className="mp-st-kpi-tile">
                <span className="mp-st-kpi-label">
                  {language === 'th' ? 'ระดับทาง' : 'Grade'}
                </span>
                <strong className="mp-st-kpi-value mp-st-grade-val">
                  {singleInfo?.trackGradeLabel ? (
                    <>
                      <i
                        className="mp-st-grade-dot"
                        style={{ backgroundColor: singleInfo.trackGradeColor }}
                      />
                      {singleInfo.trackGradeLabel}
                    </>
                  ) : (
                    '—'
                  )}
                </strong>
              </div>
              <div className="mp-st-kpi-tile">
                <span className="mp-st-kpi-label">
                  {language === 'th' ? 'สาย/เชื่อม' : 'Links'}
                </span>
                <strong className="mp-st-kpi-value">{connectionCount}</strong>
              </div>
            </div>
          </>
        )}

        {/* PATCH 30A: Custom floors / platforms summary for central terminals */}
        {station.customPlatforms && station.customPlatforms.length > 0 && (
          <div className="mp-st-transfer-section">
            <span className="mp-st-transfer-section-title">
              {language === 'th' ? 'ชั้น / ชานชาลา' : 'Floors & Platforms'}
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {station.customPlatforms.map((cp) => (
                <span
                  key={cp.id}
                  style={{
                    fontSize: 11,
                    padding: '3px 7px',
                    borderRadius: 4,
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                    fontWeight: 500,
                  }}
                >
                  <strong>{cp.floor}</strong> ·{' '}
                  {language === 'th' ? `ชานชาลา ${cp.platform}` : `Plat. ${cp.platform}`}
                  {cp.label ? ` (${cp.label})` : ''}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Linked separate-station transfers (clickable to jump straight to that station) */}
        {stationTransfers.length > 0 && (
          <div className="mp-st-transfer-section">
            <span className="mp-st-transfer-section-title">
              {language === 'th' ? 'สถานีเชื่อมต่อเนื่อง' : 'Connected Transfers'}
            </span>
            <div className="mp-wf-list">
              {stationTransfers.flatMap((tr) => {
                const otherId =
                  tr.stationAId === station.id ? tr.stationBId : tr.stationAId;
                const otherSt = stations[otherId];
                if (!otherSt) return [];
                const otherName =
                  (language === 'th' ? otherSt.nameTh : otherSt.nameEn) || otherSt.code;
                const otherLines = getLinesStoppingStation(lines, otherId).filter(
                  (ol) =>
                    modeFilters[ol.mode] !== false &&
                    (availableHeroModes.length < 2 ||
                      !effectiveHeroMode ||
                      ol.mode === effectiveHeroMode)
                );
                if (otherLines.length === 0) {
                  return [
                    <button
                      type="button"
                      key={tr.id}
                      className="mp-wf-pill"
                      style={{ borderLeftColor: '#0f172a' }}
                      onClick={() => jumpToStation(otherId)}
                      title={language === 'th' ? `ไปดูสถานี ${otherName}` : `View ${otherName}`}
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
                    </button>,
                  ];
                }
                return otherLines.map((ol) => (
                  <button
                    type="button"
                    key={`${tr.id}-${ol.id}`}
                    className="mp-wf-pill"
                    style={{ borderLeftColor: ol.color }}
                    onClick={() => jumpToStation(otherId)}
                    title={language === 'th' ? `ไปดูสถานี ${otherName}` : `View ${otherName}`}
                  >
                    <span
                      className={ol.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                      style={getLineBadgeStyle(ol.color)}
                    >
                      {ol.routeNumber || ol.code || '•'}
                    </span>
                    <span className="mp-wf-text">
                      <strong className="mp-wf-line">
                        {(language === 'th' ? ol.nameTh : ol.nameEn) || ol.code}
                      </strong>
                      <span className="mp-wf-station">
                        {language === 'th' ? 'เชื่อม' : 'Transfer:'}{' '}
                        {otherSt.code ? `${otherSt.code} ` : ''}
                        {otherName}
                      </span>
                    </span>
                  </button>
                ));
              })}
            </div>
          </div>
        )}

        <div className="mp-st-sign-body is-compact mp-st-sign-actions">
          <button
            type="button"
            className="mp-st-board-btn"
            onClick={() => setBoardOpen(true)}
            title={
              language === 'th'
                ? 'เปิดจอ LED เวลาออก และตารางเดินรถ (แบบ TTS รฟท.)'
                : 'Open Terminal LED Board & TTS Timetable'
            }
          >
            <Monitor size={14} />
            <span>LED</span>
          </button>
          <button
            type="button"
            className="mp-btn-primary mp-st-check-btn"
            style={
              isMultiLine
                ? undefined
                : {
                    backgroundColor: primaryColor,
                    color: headerTextColor,
                    borderColor: 'rgba(15, 23, 42, 0.14)',
                  }
            }
            onClick={() => setShowDetails(true)}
          >
            <span>{language === 'th' ? 'เช็ครายละเอียด' : 'Check Details'}</span>
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
      <DepartureBoardModal
        open={boardOpen}
        stationId={station.id}
        initialModeFilter={initialBoardFilter}
        onClose={() => setBoardOpen(false)}
      />
      </>
    );
  }

  // Other active stations sorted by distance from this station (nearest first!)
  const otherStations = getActiveStationList(stations, lines)
    .filter((st) => st.id !== station.id)
    .map((st) => ({
      station: st,
      distKm: haversineDistanceKm(station.coordinates, st.coordinates),
    }))
    .sort((a, b) => a.distKm - b.distKm);

  const attachableLines = Object.values(lines).filter(
    (l) => !passingLines.some((pl) => pl.id === l.id)
  );

  const effTargetStationId = otherStations.some((o) => o.station.id === targetStationId)
    ? targetStationId
    : otherStations[0]?.station.id ?? '';
  const effTargetLineId = attachableLines.some((l) => l.id === targetLineId)
    ? targetLineId
    : attachableLines[0]?.id ?? '';

  return (
    <>
    <div className="mp-station-card" role="dialog" aria-label={t.stationCard.title}>
      <div className="mp-station-card-accent" style={{ background: multiColorBand }} />

      <div className="mp-station-card-head">
        <div className="mp-station-card-badges">
          <button
            type="button"
            className="mp-mini-btn"
            onClick={() => setShowDetails(false)}
            title={language === 'th' ? 'กลับไปป้ายสถานี' : 'Back to signpost'}
          >
            <ArrowLeft size={15} />
          </button>
          <span
            className="mp-line-badge"
            style={getLineBadgeStyle(primaryColor)}
          >
            {station.code || '?'}
          </span>
          {isInterchange && (
            <span className="mp-interchange-tag">{t.stationCard.interchangeBadge}</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="mp-mini-btn"
            onClick={() => setBoardOpen(true)}
            title={
              language === 'th'
                ? 'เปิดป้ายไฟตารางขบวนรถ (PID)'
                : 'Open Departure Board (PID)'
            }
          >
            <Monitor size={15} />
          </button>
          <button
            type="button"
            className="mp-mini-btn"
            onClick={() => setSelectedStationId(null)}
            title={t.stationCard.close}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="mp-station-card-body">
        <div className="mp-st-meta-strip">
          <span>
            {passingLines.length} {t.legend.lines}
          </span>
          <span className="mp-st-gps">
            {station.coordinates[1].toFixed(4)}, {station.coordinates[0].toFixed(4)}
          </span>
        </div>
        <div className="mp-field-grid">
          <label className="mp-field">
            <span>{t.stationCard.code}</span>
            <input
              type="text"
              className="mp-input"
              placeholder={language === 'th' ? 'เว้นว่างได้' : 'Optional'}
              value={station.code}
              onChange={(e) =>
                updateStation(station.id, { code: e.target.value.toUpperCase() })
              }
              maxLength={10}
            />
          </label>
          <label className="mp-field">
            <span>
              {t.stationCard.nameTh}{' '}
              <small style={{ opacity: 0.65, fontWeight: 400 }}>( | = ↵ )</small>
            </span>
            <input
              type="text"
              className="mp-input"
              placeholder={language === 'th' ? 'พิมพ์ชื่อสถานี (ไทย)' : 'Station name (Thai)'}
              value={station.nameTh}
              onChange={(e) => updateStation(station.id, { nameTh: e.target.value })}
            />
          </label>
          <label className="mp-field">
            <span>{t.stationCard.nameEn}</span>
            <input
              type="text"
              className="mp-input"
              placeholder={language === 'th' ? 'พิมพ์ชื่อสถานี (อังกฤษ)' : 'Station name (English)'}
              value={station.nameEn}
              onChange={(e) => updateStation(station.id, { nameEn: e.target.value })}
            />
          </label>
        </div>

        {/* Station Operating Hours / Closed Status */}
        <div className="mp-card-section">
          <div className="mp-transfer-head">
            <span className="mp-section-label">
              <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {language === 'th' ? 'เวลาเปิด–ปิดสถานี' : 'Station Hours'}
            </span>
            <span
              className={`mp-tt-status ${isStationOpenAt(station, clockMinutes) ? 'is-off-peak' : 'is-closed'}`}
            >
              {isStationOpenAt(station, clockMinutes)
                ? language === 'th'
                  ? 'เปิดอยู่'
                  : 'Open'
                : language === 'th'
                  ? 'ปิดอยู่'
                  : 'Closed'}
            </span>
          </div>
          <select
            className="mp-select-input"
            value={station.serviceStatus ?? 'default'}
            onChange={(e) => {
              const next = e.target.value as StationServiceStatus;
              updateStation(station.id, {
                serviceStatus: next,
                openTime: next === 'custom' ? station.openTime || '06:00' : station.openTime,
                closeTime:
                  next === 'custom' ? station.closeTime || '22:00' : station.closeTime,
              });
            }}
          >
            <option value="default">
              {language === 'th' ? 'ตามเวลาให้บริการของสาย' : 'Follow line schedule'}
            </option>
            <option value="custom">
              {language === 'th' ? 'กำหนดเวลาเปิด–ปิดเอง' : 'Custom open–close hours'}
            </option>
            <option value="closed">
              {language === 'th' ? 'ปิดให้บริการชั่วคราว' : 'Temporarily closed'}
            </option>
          </select>
          <label className="mp-field" style={{ marginTop: 6 }}>
            <span>
              {language === 'th' ? 'ระดับสถานี (กำหนดสี/ชั้นทางอัตโนมัติ)' : 'Station level'}
            </span>
            <select
              className="mp-select-input"
              value={station.grade ?? 'at-grade'}
              onChange={(e) => {
                sfx.toggle();
                updateStation(station.id, {
                  grade: e.target.value as 'elevated' | 'at-grade' | 'underground',
                });
              }}
            >
              <option value="underground">
                {language === 'th' ? 'ใต้ดิน (Underground)' : 'Underground'}
              </option>
              <option value="at-grade">
                {language === 'th' ? 'พื้นดิน (At-grade)' : 'At-grade'}
              </option>
              <option value="elevated">
                {language === 'th' ? 'ยกระดับ (Elevated)' : 'Elevated'}
              </option>
            </select>
          </label>
          <label className="mp-field" style={{ marginTop: 6 }}>
            <span>
              {language === 'th' ? 'ขนาดหมุดบนแผนที่' : 'Marker size on map'}
            </span>
            <select
              className="mp-select-input"
              value={
                station.markerSize ??
                (station.tier === 'central'
                  ? 'central'
                  : station.tier === 'junction'
                    ? 'large'
                    : 'auto')
              }
              onChange={(e) => {
                sfx.toggle();
                updateStation(station.id, {
                  markerSize: e.target.value as
                    | 'auto'
                    | 'compact'
                    | 'normal'
                    | 'large'
                    | 'central',
                  tier: undefined,
                });
              }}
            >
              <option value="auto">
                {language === 'th' ? 'อัตโนมัติ (ตามสายที่ผ่าน)' : 'Auto (by passing lines)'}
              </option>
              <option value="compact">
                {language === 'th' ? 'เล็ก (สถานีเชื่อมรอง)' : 'Compact (minor interchange)'}
              </option>
              <option value="normal">
                {language === 'th' ? 'ปกติ (เท่าสถานีทั่วไป)' : 'Normal (standard size)'}
              </option>
              <option value="large">
                {language === 'th' ? 'ใหญ่ (ชุมทางหลัก / คนเยอะ)' : 'Large (major hub)'}
              </option>
              <option value="central">
                {language === 'th' ? 'สถานีกลาง (วงแหวน 2 ชั้น)' : 'Central (double ring)'}
              </option>
            </select>
          </label>
          <label className="mp-field" style={{ marginTop: 6 }}>
            <span>
              {language === 'th'
                ? 'เวลาจอดสถานี (นาที · เว้นว่าง = 1 นาที / รถไฟ 2 นาที)'
                : 'Dwell time (min · blank = 1 min / train 2 min)'}
            </span>
            <input
              type="number"
              className="mp-input"
              min={0}
              max={60}
              step={0.5}
              placeholder={language === 'th' ? 'ค่าเริ่มต้น 1 (เช่น 5 หรือ 10)' : 'Default 1 (e.g. 5 or 10)'}
              value={station.dwellMinutes ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                updateStation(station.id, {
                  dwellMinutes: raw === '' ? undefined : Math.max(0, Math.min(60, Number(raw))),
                });
              }}
            />
          </label>
          {station.serviceStatus === 'custom' && (
            <div className="mp-hours-row">
              <input
                type="time"
                className="mp-input"
                value={station.openTime || '06:00'}
                onChange={(e) => updateStation(station.id, { openTime: e.target.value })}
              />
              <span className="mp-range-arrow">–</span>
              <input
                type="time"
                className="mp-input"
                value={station.closeTime || '22:00'}
                onChange={(e) => updateStation(station.id, { closeTime: e.target.value })}
              />
            </div>
          )}
        </div>

        <div className="mp-card-section">
          <div className="mp-section-label">{t.stationCard.passingLines}</div>
          {passingLines.length === 0 ? (
            <div className="mp-unassigned-box">
              <span className="mp-unassigned-title">
                {language === 'th'
                  ? 'สถานีอิสระ (ยังไม่ได้ผูกสาย)'
                  : 'Standalone Station (Unassigned)'}
              </span>
              {attachableLines.length === 0 ? (
                <span className="mp-transfer-meta">
                  {language === 'th'
                    ? 'สร้างสายทางซ้ายก่อน แล้วกลับมาผูกสถานีนี้ได้ทันที'
                    : 'Create a line on the left to assign this station.'}
                </span>
              ) : (
                <div className="mp-unassigned-row">
                  <select
                    className="mp-select-input"
                    value={effTargetLineId}
                    onChange={(e) => setTargetLineId(e.target.value)}
                  >
                    {attachableLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} · {language === 'th' ? l.nameTh : l.nameEn}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="mp-btn-primary"
                    onClick={() => {
                      if (effTargetLineId) attachLineToStation(station.id, effTargetLineId);
                    }}
                  >
                    {language === 'th' ? 'ผูกสาย' : 'Assign'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="mp-passing-list">
              {passingLines.map((line) => (
                <span
                  key={line.id}
                  className="mp-passing-chip"
                  style={getLineBadgeStyle(line.color)}
                >
                  {line.mode === 'ferry' && (
                    <Flag
                      size={10}
                      style={{
                        color:
                          line.flagColor && line.flagColor !== line.color
                            ? line.flagColor
                            : getContrastTextColor(line.color),
                      }}
                    />
                  )}
                  <span>{line.routeNumber || line.code || line.nameTh.slice(0, 6)}</span>
                  <button
                    type="button"
                    className="mp-chip-unlink-btn"
                    style={{ marginLeft: 2 }}
                    title={
                      language === 'th'
                        ? `แตกสาขา / ส่วนต่อขยายของสาย ${line.nameTh} จากสถานีนี้`
                        : `Create branch / extension of ${line.nameEn} from this station`
                    }
                    onClick={() => {
                      const promptText =
                        language === 'th'
                          ? `ตั้งชื่อสาขา / ส่วนต่อขยายของ "${line.nameTh}" จากสถานี "${station.nameTh}"`
                          : `Branch / extension name for "${line.nameEn}" from "${station.nameEn}"`;
                      const label = window.prompt(
                        promptText,
                        language === 'th' ? 'ส่วนต่อขยาย' : 'Extension'
                      );
                      if (label === null) return;
                      createBranchLine(
                        line.id,
                        label.trim() || (language === 'th' ? 'ส่วนต่อขยาย' : 'Extension'),
                        station.id
                      );
                      setShowDetails(false);
                    }}
                  >
                    <GitBranch size={10} />
                  </button>
                  <button
                    type="button"
                    className="mp-chip-unlink-btn"
                    title={
                      language === 'th'
                        ? `ถอดสาย ${line.code || line.nameTh} ออกจากสถานีนี้ (ไม่ลบสถานี)`
                        : `Detach line ${line.code || line.nameEn} (keeps station)`
                    }
                    onClick={() => {
                      const label =
                        (language === 'th' ? line.nameTh : line.nameEn) || line.code;
                      const msg =
                        language === 'th'
                          ? `ต้องการถอดสาย "${label}" ออกจากสถานีนี้หรือไม่?\n(สถานี, ชื่อ, เวลา และสายอื่นจะยังอยู่ครบ)`
                          : `Detach line "${label}" from this station?\n(The station, name, hours, and other lines will be kept.)`;
                      if (window.confirm(msg)) {
                        detachLineFromStation(station.id, line.id);
                      }
                    }}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Platforms (Outbound & Return), Door Side & Live Timetable Departures */}
        <div className="mp-card-section">
          <div className="mp-section-label">
            <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {t.stationCard.platformsTitle}
          </div>
          <div className="mp-platform-list">
            {(() => {
              let platformOffset = 0;
              return passingLines.flatMap((line) => {
                const distKm = lineDistanceKm(line, stations);
                const dirIds = getLineStationIds(line);
                const originSt = dirIds[0] ? stations[dirIds[0]] : undefined;
                const destSt =
                  dirIds.length > 1 ? stations[dirIds[dirIds.length - 1]] : undefined;
                const passages = getStationPassagesInLine(line, station.id);
                const effectivePassages =
                  passages.length > 0
                    ? passages
                    : [{ index: -1, prevStId: null, nextStId: null, isTerminus: false }];
                const isMultiDeck = effectivePassages.length >= 2;
                const isRail =
                  line.mode === 'train' || line.mode === 'metro' || line.mode === 'tram';
                const isFerry = line.mode === 'ferry';
                const isBus = line.mode === 'bus';
                const hasBoardingSlot = isRail || isFerry || isBus;

                const slotPlaceholder = isFerry
                  ? language === 'th'
                    ? 'ท่า / โป๊ะ'
                    : 'Pier / Dock'
                  : isBus
                    ? language === 'th'
                      ? 'ป้าย / ช่อง'
                      : 'Stop / Bay'
                    : t.stationCard.platformLabel;

                const noPlatformLabel =
                  language === 'th'
                    ? 'จุดจอด / วิน (ไม่มีชานชาลา · ไม่มีประตูซ้าย/ขวา)'
                    : 'Curbside stop / stand (no platform or door side)';

                const profile = resolveTimetableProfile(line);
                const destName = destSt
                  ? `${destSt.code} ${language === 'th' ? destSt.nameTh : destSt.nameEn}`.trim()
                  : '';
                const origName = originSt
                  ? `${originSt.code} ${language === 'th' ? originSt.nameTh : originSt.nameEn}`.trim()
                  : '';

                return effectivePassages.map((passage, deckIdx) => {
                  const defaultOutPlat = String(platformOffset + 1);
                  const defaultRetPlat = String(platformOffset + 2);
                  platformOffset += 2;

                  const outInfo = station.platforms?.find(
                    (p) =>
                      p.lineId === line.id &&
                      (p.direction ?? 'outbound') === 'outbound' &&
                      (p.deckIndex ?? 0) === deckIdx
                  ) ?? {
                    lineId: line.id,
                    direction: 'outbound' as const,
                    deckIndex: deckIdx,
                    platform: defaultOutPlat,
                    doorSide: 'left' as DoorSide,
                  };
                  const retInfo = station.platforms?.find(
                    (p) =>
                      p.lineId === line.id &&
                      p.direction === 'return' &&
                      (p.deckIndex ?? 0) === deckIdx
                  ) ?? {
                    lineId: line.id,
                    direction: 'return' as const,
                    deckIndex: deckIdx,
                    platform: defaultRetPlat,
                    doorSide: 'left' as DoorSide,
                  };

                  const offsetMin = computeStationOffsetMin(
                    line,
                    stations,
                    dirIds,
                    station.id,
                    profile,
                    passage.index >= 0 ? passage.index : undefined
                  );
                  const depInfo = computeNextDepartures(
                    line,
                    distKm,
                    clockMinutes,
                    3,
                    'weekday',
                    offsetMin
                  );

                  const deckLabel = isMultiDeck
                    ? language === 'th'
                      ? `ชั้นที่ ${deckIdx + 1}`
                      : `Level ${deckIdx + 1}`
                    : '';

                  return (
                    <div key={`${line.id}_${deckIdx}`} className="mp-platform-item">
                      <div className="mp-pf-line-head">
                        <span
                          className="mp-passing-chip"
                          style={getLineBadgeStyle(line.color)}
                        >
                          {line.code}
                        </span>
                        {deckLabel && (
                          <span className="mp-pf-terminus" style={{ fontWeight: 700 }}>
                            {deckLabel}
                          </span>
                        )}
                        {originSt && destSt && (
                          <span className="mp-pf-terminus">
                            {originSt.code} ↔ {destSt.code}
                          </span>
                        )}
                        {deckIdx === 0 && (
                          <input
                            type="text"
                            className="mp-input"
                            style={{
                              width: 58,
                              padding: '2px 5px',
                              fontSize: 11,
                              marginLeft: 'auto',
                            }}
                            value={station.lineCodes?.[line.id] ?? ''}
                            placeholder={station.code || (language === 'th' ? 'รหัส' : 'Code')}
                            title={
                              language === 'th'
                                ? 'รหัสสถานีเฉพาะสายนี้ (เช่น RN01, RW01, กภ.)'
                                : 'Per-line station code (e.g. RN01, RW01)'
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              const nextCodes = { ...(station.lineCodes ?? {}) };
                              if (val.trim()) nextCodes[line.id] = val;
                              else delete nextCodes[line.id];
                              updateStation(station.id, { lineCodes: nextCodes });
                            }}
                            maxLength={12}
                          />
                        )}
                      </div>

                      {!hasBoardingSlot ? (
                        <div className="mp-transfer-meta">{noPlatformLabel}</div>
                      ) : (
                        <>
                          {/* Outbound direction (or single platform for 1-line-1-train) */}
                          <div className="mp-pf-dir-block">
                            <span className="mp-pf-dir-label">
                              {line.mode === 'train'
                                ? language === 'th'
                                  ? 'ชานชาลา'
                                  : 'Platform'
                                : `${language === 'th' ? 'ขาไป' : 'Outbound'}${destName ? ` · ${destName}` : ''}`}
                            </span>
                            <div className="mp-platform-row">
                              <input
                                type="text"
                                className="mp-input mp-pf-input"
                                value={outInfo.platform}
                                placeholder={slotPlaceholder}
                                onChange={(e) =>
                                  upsertStationPlatform(
                                    station.id,
                                    line.id,
                                    e.target.value,
                                    outInfo.doorSide,
                                    'outbound',
                                    deckIdx
                                  )
                                }
                                maxLength={10}
                              />
                              {isRail && (
                                <select
                                  className="mp-select-input mp-door-select"
                                  value={outInfo.doorSide}
                                  onChange={(e) =>
                                    upsertStationPlatform(
                                      station.id,
                                      line.id,
                                      outInfo.platform,
                                      e.target.value as DoorSide,
                                      'outbound',
                                      deckIdx
                                    )
                                  }
                                >
                                  <option value="left">{t.stationCard.doorLeft}</option>
                                  <option value="right">{t.stationCard.doorRight}</option>
                                  <option value="both">{t.stationCard.doorBoth}</option>
                                </select>
                              )}
                            </div>
                          </div>

                          {/* Return direction (non-train lines only; 1 train line = 1 train = 1 platform) */}
                          {line.mode !== 'train' && dirIds.length >= 2 && (
                            <div className="mp-pf-dir-block">
                              <span className="mp-pf-dir-label">
                                {language === 'th' ? 'ขากลับ' : 'Return'}
                                {origName ? ` · ${origName}` : ''}
                              </span>
                              <div className="mp-platform-row">
                                <input
                                  type="text"
                                  className="mp-input mp-pf-input"
                                  value={retInfo.platform}
                                  placeholder={slotPlaceholder}
                                  onChange={(e) =>
                                    upsertStationPlatform(
                                      station.id,
                                      line.id,
                                      e.target.value,
                                      retInfo.doorSide,
                                      'return',
                                      deckIdx
                                    )
                                  }
                                  maxLength={10}
                                />
                                {isRail && (
                                  <select
                                    className="mp-select-input mp-door-select"
                                    value={retInfo.doorSide}
                                    onChange={(e) =>
                                      upsertStationPlatform(
                                        station.id,
                                        line.id,
                                        retInfo.platform,
                                        e.target.value as DoorSide,
                                        'return',
                                        deckIdx
                                      )
                                    }
                                  >
                                    <option value="left">{t.stationCard.doorLeft}</option>
                                    <option value="right">{t.stationCard.doorRight}</option>
                                    <option value="both">{t.stationCard.doorBoth}</option>
                                  </select>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      <div className="mp-departures-row">
                        {depInfo.status === 'closed' ? (
                          <span className="mp-dep-closed">
                        {t.timetable.periodClosed} · {t.timetable.firstTrip}{' '}
                        <strong>{depInfo.firstDeparture}</strong>
                      </span>
                    ) : (
                      <>
                        <span>{t.stationCard.nextDepartures}:</span>
                        {depInfo.times.map((time, i) => (
                          <strong key={i} className="mp-dep-pill">
                            {time}
                          </strong>
                        ))}
                        <span className={`mp-dep-badge is-${depInfo.status}`}>
                          {depInfo.headwayMin} {t.timetable.minUnit}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                  );
                });
              });
            })()}
          </div>
          {/* PATCH 28A: Unlimited custom floors / platforms (e.g. Krung Thep Aphiwat) */}
          <div style={{ marginTop: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 6,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
                {language === 'th'
                  ? 'ชั้น / ชานชาลาเพิ่มเติม (สถานีกลาง)'
                  : 'Custom floors / platforms'}
              </span>
              <button
                type="button"
                className="mp-btn-ghost"
                style={{ fontSize: 11, padding: '2px 8px' }}
                onClick={() => {
                  const next: CustomPlatformEntry[] = [
                    ...(station.customPlatforms ?? []),
                    {
                      id: `cp_${Date.now().toString(36)}`,
                      floor: language === 'th' ? 'ชั้น 2' : 'Level 2',
                      platform: String((station.customPlatforms?.length ?? 0) + 1),
                      label: '',
                    },
                  ];
                  updateStation(station.id, { customPlatforms: next });
                }}
              >
                {language === 'th' ? '+ เพิ่มชั้น / ชานชาลา' : '+ Add floor/platform'}
              </button>
            </div>
            {(station.customPlatforms ?? []).map((cp, idx) => (
              <div
                key={cp.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '68px 58px 1fr 24px',
                  gap: 4,
                  marginBottom: 4,
                  alignItems: 'center',
                }}
              >
                <input
                  type="text"
                  className="mp-input"
                  style={{ fontSize: 11, padding: '3px 6px' }}
                  value={cp.floor}
                  placeholder={language === 'th' ? 'ชั้น' : 'Floor'}
                  onChange={(e) => {
                    const next = [...(station.customPlatforms ?? [])];
                    next[idx] = { ...cp, floor: e.target.value };
                    updateStation(station.id, { customPlatforms: next });
                  }}
                />
                <input
                  type="text"
                  className="mp-input"
                  style={{ fontSize: 11, padding: '3px 6px' }}
                  value={cp.platform}
                  placeholder={language === 'th' ? 'ชานฯ' : 'Plat.'}
                  onChange={(e) => {
                    const next = [...(station.customPlatforms ?? [])];
                    next[idx] = { ...cp, platform: e.target.value };
                    updateStation(station.id, { customPlatforms: next });
                  }}
                />
                <input
                  type="text"
                  className="mp-input"
                  style={{ fontSize: 11, padding: '3px 6px' }}
                  value={cp.label ?? ''}
                  placeholder={language === 'th' ? 'รายละเอียด (เช่น สายเหนือ)' : 'Note'}
                  onChange={(e) => {
                    const next = [...(station.customPlatforms ?? [])];
                    next[idx] = { ...cp, label: e.target.value };
                    updateStation(station.id, { customPlatforms: next });
                  }}
                />
                <button
                  type="button"
                  className="mp-icon-btn"
                  style={{ width: 22, height: 22, padding: 0 }}
                  aria-label="Remove platform"
                  onClick={() => {
                    const next = (station.customPlatforms ?? []).filter((x) => x.id !== cp.id);
                    updateStation(station.id, { customPlatforms: next });
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="mp-btn-ghost mp-tt-trigger"
          onClick={() => openTimetable(passingLines[0]?.id)}
        >
          <CalendarClock size={14} />
          <span>{t.stationCard.openTimetable}</span>
        </button>

        {/* 3-Type Station Transfer Links */}
        <div className="mp-card-section">
          <div className="mp-transfer-head">
            <span className="mp-section-label">
              <Link2 size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {language === 'th' ? 'การเชื่อมสถานี (3 รูปแบบ)' : 'Station Transfers (3 Types)'}
            </span>
            <button
              type="button"
              className="mp-link-btn"
              onClick={() => setLinkOpen((v) => !v)}
            >
              {linkOpen
                ? language === 'th'
                  ? 'ปิด'
                  : 'Close'
                : language === 'th'
                  ? '+ เชื่อมสถานี'
                  : '+ Link'}
            </button>
          </div>

          {stationTransfers.length > 0 && (
            <div className="mp-transfer-list">
              {stationTransfers.map((tr) => {
                const otherId =
                  tr.stationAId === station.id ? tr.stationBId : tr.stationAId;
                const other = stations[otherId];
                if (!other) return null;
                const distM = Math.round(
                  polylineDistanceKm([
                    station.coordinates,
                    ...(tr.waypoints ?? []),
                    other.coordinates,
                  ]) * 1000
                );
                const walkMin = Math.max(1, Math.round(distM / 75));
                const typeTag =
                  tr.linkType === 'separate-same-name'
                    ? language === 'th'
                      ? 'คนละสถานี·ชื่อเดียวกัน'
                      : 'Separate·Same name'
                    : language === 'th'
                      ? 'คนละสถานี·ชื่อคนละชื่อ'
                      : 'Separate·Diff name';
                return (
                  <div key={tr.id} className="mp-transfer-item">
                    <div className="mp-transfer-info">
                      <span className="mp-transfer-name">
                        ↔ {other.code} · {language === 'th' ? other.nameTh : other.nameEn}
                      </span>
                      <span className="mp-transfer-meta">
                        {typeTag} · {distM} {language === 'th' ? 'ม.' : 'm'} (~{walkMin}{' '}
                        {language === 'th' ? 'นาที' : 'min'})
                        {tr.label ? ` · ${tr.label}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="mp-mini-btn is-danger"
                      onClick={() => removeTransferLink(tr.id)}
                      title={language === 'th' ? 'ยกเลิกการเชื่อม' : 'Unlink'}
                    >
                      <X size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {linkOpen && (
            <div className="mp-transfer-panel">
              <div className="mp-transfer-types">
                <button
                  type="button"
                  className={`mp-transfer-type-btn ${linkChoice === 'same-station' ? 'is-active' : ''}`}
                  onClick={() => setLinkChoice('same-station')}
                >
                  {language === 'th'
                    ? '1. ใช้สถานีเดียวกัน ชื่อเดียวกัน (เชื่อมสายเพิ่ม)'
                    : '1. Same station, same name (attach line)'}
                </button>
                <button
                  type="button"
                  className={`mp-transfer-type-btn ${linkChoice === 'separate-diff-name' ? 'is-active' : ''}`}
                  onClick={() => setLinkChoice('separate-diff-name')}
                >
                  {language === 'th'
                    ? '2. คนละสถานี ชื่อคนละชื่อ (ทางเดินเชื่อม)'
                    : '2. Separate stations, different names'}
                </button>
                <button
                  type="button"
                  className={`mp-transfer-type-btn ${linkChoice === 'separate-same-name' ? 'is-active' : ''}`}
                  onClick={() => setLinkChoice('separate-same-name')}
                >
                  {language === 'th'
                    ? '3. คนละสถานี ชื่อเดียวกัน (ซิงก์ชื่อ + ทางเดิน)'
                    : '3. Separate stations, same name (sync name)'}
                </button>
              </div>

              {linkChoice === 'same-station' ? (
                attachableLines.length === 0 ? (
                  <div className="mp-transfer-meta">
                    {language === 'th'
                      ? 'ไม่มีสายอื่นให้เชื่อมเพิ่ม (สร้างสายใหม่ทางซ้ายก่อน)'
                      : 'No other lines available to attach.'}
                  </div>
                ) : (
                  <select
                    className="mp-select-input"
                    value={effTargetLineId}
                    onChange={(e) => setTargetLineId(e.target.value)}
                  >
                    {attachableLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} · {language === 'th' ? l.nameTh : l.nameEn}
                      </option>
                    ))}
                  </select>
                )
              ) : otherStations.length === 0 ? (
                <div className="mp-transfer-meta">
                  {language === 'th'
                    ? 'ยังไม่มีสถานีอื่นบนแผนที่'
                    : 'No other stations available.'}
                </div>
              ) : (
                <>
                  <select
                    className="mp-select-input"
                    value={effTargetStationId}
                    onChange={(e) => setTargetStationId(e.target.value)}
                  >
                    {otherStations.map(({ station: st, distKm }) => (
                      <option key={st.id} value={st.id}>
                        {st.code} · {language === 'th' ? st.nameTh : st.nameEn} (
                        {Math.round(distKm * 1000)} {language === 'th' ? 'ม.' : 'm'})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="mp-input"
                    placeholder={
                      language === 'th'
                        ? 'หมายเหตุ (เช่น Skywalk, อุโมงค์เชื่อม)'
                        : 'Note (e.g. Skywalk, Subway tunnel)'
                    }
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    maxLength={40}
                  />
                </>
              )}

              <div className="mp-transfer-actions">
                <button
                  type="button"
                  className="mp-btn-ghost"
                  onClick={() => setLinkOpen(false)}
                >
                  {t.sidebar.cancel}
                </button>
                <button
                  type="button"
                  className="mp-btn-primary"
                  disabled={
                    linkChoice === 'same-station'
                      ? !effTargetLineId
                      : !effTargetStationId
                  }
                  onClick={() => {
                    if (linkChoice === 'same-station') {
                      if (effTargetLineId) {
                        attachLineToStation(station.id, effTargetLineId);
                      }
                    } else if (effTargetStationId) {
                      linkStationsTransfer(
                        station.id,
                        effTargetStationId,
                        linkChoice,
                        linkLabel
                      );
                    }
                    setLinkLabel('');
                    setLinkOpen(false);
                  }}
                >
                  {language === 'th' ? 'ยืนยันการเชื่อม' : 'Confirm Link'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mp-card-footer">
          <button
            type="button"
            className="mp-btn-ghost is-danger"
            onClick={() => {
              if (window.confirm(t.stationCard.confirmDeleteStation)) {
                deleteStation(station.id);
              }
            }}
          >
            <Trash2 size={14} />
            <span>{t.stationCard.deleteStation}</span>
          </button>
        </div>
      </div>
    </div>
    <DepartureBoardModal
      open={boardOpen}
      stationId={station.id}
      initialModeFilter={initialBoardFilter}
      onClose={() => setBoardOpen(false)}
    />
    </>
  );
}
