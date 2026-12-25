import { useEffect, useMemo, useState } from 'react';
import { Clock, Flag, Monitor, X } from 'lucide-react';
import {
  getLineStationIds,
  getLinesPassingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { useFollowStore } from '../store/useFollowStore';
import {
  computeLiveVehiclePhase,
  computeStationFracs,
  computeStationOffsetMin,
  DAY_LABELS_SHORT,
  formatClockHHMM,
  getActiveLineSpan,
  getActiveScheduledTrips,
  getDayTypeFromDayOfWeek,
  getTailWindowState,
  isServiceOperating,
  parseHHMMToMinutes,
} from '../utils/clock';
import { resolveTimetableProfile } from '../constants/timetables';
import {
  TRAIN_SERVICE_TIER_LABELS,
  type TransitMode,
} from '../types/transit';
import { getLineBadgeStyle } from '../utils/color';
import { ModeIcon } from './ModeIcon';

import { panToKeepingZoom } from '../utils/mapBridge';
import { sfx } from '../utils/sound';

interface DepartureBoardModalProps {
  open: boolean;
  stationId: string;
  onClose: () => void;
}

type BoardFilter = 'all' | 'train' | 'rail' | 'ferry' | 'road';
type BoardDirection = 'departures' | 'arrivals';

interface BoardRow {
  key: string;
  lineId: string;
  vehicleKey?: string;
  followDirection?: 'outbound' | 'return';
  followRank?: number;
  sortMin: number;
  timeDisplay: string;
  delayedFrom?: string;
  countdown?: string;
  serviceBadge: string;
  badgeColor: string;
  isCircle?: boolean;
  flagColor?: string;
  mode: TransitMode;
  trainLabel: string;
  destination: string;
  platform: string;
  statusText: string;
  statusKind: 'ontime' | 'boarding' | 'delayed' | 'last' | 'departed' | 'closed';
  filterGroup: Exclude<BoardFilter, 'all'>;
}

function getFilterGroup(mode: TransitMode): Exclude<BoardFilter, 'all'> {
  if (mode === 'train') return 'train';
  if (mode === 'metro' || mode === 'tram') return 'rail';
  if (mode === 'ferry') return 'ferry';
  return 'road';
}

export function DepartureBoardModal({
  open,
  stationId,
  onClose,
}: DepartureBoardModalProps) {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const dayOfWeek = useTransitStore((s) => s.dayOfWeek);
  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const activeDayType = getDayTypeFromDayOfWeek(dayOfWeek);

  const [boardLang, setBoardLang] = useState<'th' | 'en'>(language);
  const [direction, setDirection] = useState<BoardDirection>('departures');
  const [filter, setFilter] = useState<BoardFilter>('all');

  useEffect(() => {
    if (open) {
      sfx.boardOpen();
    }
  }, [open]);

  const station = stations[stationId];
  const passingLines = useMemo(
    () => (station ? getLinesPassingStation(lines, station.id) : []),
    [lines, station]
  );

  const availableGroups = useMemo(() => {
    const set = new Set<Exclude<BoardFilter, 'all'>>();
    passingLines.forEach((l) => set.add(getFilterGroup(l.mode)));
    return set;
  }, [passingLines]);

  const rows = useMemo<BoardRow[]>(() => {
    if (!station) return [];
    const normClock = ((Math.floor(clockMinutes) % 1440) + 1440) % 1440;
    const out: BoardRow[] = [];

    passingLines.forEach((line, lineIdx) => {
      // PATCH 23B: Pass-through stations do NOT appear on this station's LED board
      if (line.skippedStationIds?.includes(station.id)) return;
      const group = getFilterGroup(line.mode);
      const orderedIds = getLineStationIds(line);
      const stIdx = orderedIds.indexOf(station.id);
      const firstSt = orderedIds[0] ? stations[orderedIds[0]] : undefined;
      const lastSt =
        orderedIds.length > 1
          ? stations[orderedIds[orderedIds.length - 1]]
          : firstSt;
      const lineName =
        (boardLang === 'th' ? line.nameTh : line.nameEn) || line.code || line.id;

      // Custom platforms (e.g., A1, B2, C) always win; fallback numbers avoid colliding across lines
      const getPlatform = (dir: 'outbound' | 'return') => {
        const found = station.platforms?.find(
          (p) => p.lineId === line.id && (p.direction ?? 'outbound') === dir
        );
        if (found?.platform) return found.platform;
        const base = lineIdx * 2;
        return dir === 'outbound' ? String(base + 1) : String(base + 2);
      };

      const isTerminus = stIdx === 0 || stIdx === orderedIds.length - 1;
      const dwellMin = isTerminus
        ? 0
        : Math.max(0, Math.round(station.dwellMinutes ?? (line.mode === 'train' ? 2 : 0)));
      const dirAdjust = direction === 'arrivals' ? -dwellMin : 0;

      // Scheduled trips (Train or any line with customTrips)
      if (line.customTrips && line.customTrips.length > 0) {
        const liveTripIds = new Set(
          getActiveScheduledTrips(line, normClock).map((at) => at.tripId)
        );
        const profile = resolveTimetableProfile(line);
        const outOffset = computeStationOffsetMin(
          line,
          stations,
          orderedIds,
          station.id,
          profile
        );
        const revIds = [...orderedIds].reverse();
        const retOffset = computeStationOffsetMin(
          line,
          stations,
          revIds,
          station.id,
          profile
        );

        line.customTrips.forEach((tr) => {
          const baseD = parseHHMMToMinutes(tr.departTime);
          const baseA = parseHHMMToMinutes(tr.arriveTime);
          if (baseD === null || baseA === null) return;
          const totalDur = baseA >= baseD ? baseA - baseD : baseA + 1440 - baseD;
          const delay = line.mode === 'train' ? Math.max(0, Math.round(tr.delayMinutes ?? 0)) : 0;
          const isReturn = tr.direction === 'return';
          const dirKey: 'outbound' | 'return' = isReturn ? 'return' : 'outbound';
          const offsetHere = isReturn ? retOffset : outOffset;
          const frac =
            orderedIds.length > 1
              ? (isReturn ? orderedIds.length - 1 - Math.max(0, stIdx) : Math.max(0, stIdx)) /
                (orderedIds.length - 1)
              : 0;
          const schedMinHere =
            (baseD +
              Math.round(Math.min(totalDur, Math.max(offsetHere, frac * totalDur))) +
              dirAdjust +
              1440) %
            1440;
          const effMinHere = (schedMinHere + delay) % 1440;

          const rawDiff = effMinHere - normClock;
          const diff = rawDiff < -720 ? rawDiff + 1440 : rawDiff > 720 ? rawDiff - 1440 : rawDiff;

          const targetSt =
            direction === 'departures'
              ? isReturn
                ? firstSt
                : lastSt
              : isReturn
                ? lastSt
                : firstSt;
          const destName =
            (boardLang === 'th' ? targetSt?.nameTh : targetSt?.nameEn) ||
            targetSt?.code ||
            lineName;
          const tierText =
            line.mode === 'train' && tr.serviceTier
              ? TRAIN_SERVICE_TIER_LABELS[tr.serviceTier][boardLang]
              : '';
          const trainLabel = [tierText, tr.label || lineName].filter(Boolean).join(' ');

          let statusKind: BoardRow['statusKind'] = 'ontime';
          let statusText = boardLang === 'th' ? 'ตรงเวลา' : 'ON TIME';
          if (diff < -10) {
            statusKind = 'departed';
            statusText =
              direction === 'departures'
                ? boardLang === 'th'
                  ? 'ออกแล้ว'
                  : 'DEPARTED'
                : boardLang === 'th'
                  ? 'ถึงแล้ว'
                  : 'ARRIVED';
          } else if (diff >= -2 && diff <= 5) {
            statusKind = delay > 0 ? 'delayed' : 'boarding';
            statusText =
              delay > 0
                ? boardLang === 'th'
                  ? `ช้า +${delay} นาที`
                  : `DELAY +${delay}m`
                : direction === 'departures'
                  ? boardLang === 'th'
                    ? 'กำลังเทียบ'
                    : 'BOARDING'
                  : boardLang === 'th'
                    ? 'กำลังเข้า'
                    : 'ARRIVING';
          } else if (delay > 0) {
            statusKind = 'delayed';
            statusText =
              boardLang === 'th' ? `ช้า +${delay} นาที` : `DELAY +${delay}m`;
          }

          out.push({
            key: `${line.id}_${tr.id}_${direction}`,
            lineId: line.id,
            vehicleKey: liveTripIds.has(tr.id)
              ? `${line.id}__trip_${tr.id}`
              : undefined,
            sortMin: diff,
            timeDisplay: formatClockHHMM(effMinHere),
            delayedFrom: delay > 0 ? formatClockHHMM(schedMinHere) : undefined,
            serviceBadge: line.routeNumber || line.code || '•',
            badgeColor: line.color,
            isCircle: Boolean(line.routeNumber),
            flagColor: line.mode === 'ferry' ? line.flagColor || line.color : undefined,
            mode: line.mode,
            trainLabel,
            destination: destName,
            platform: getPlatform(dirKey),
            statusText,
            statusKind,
            filterGroup: group,
          });
        });
        return;
      }

      // Metro / Tram / Bus / Ferry / Local modes — 1:1 synced with TransitMap live vehicles!
      const profile = resolveTimetableProfile(line);
      const span = getActiveLineSpan(line, stations, normClock);
      const spanIds = span.canOperate
        ? orderedIds.slice(span.startIdx, span.endIdx + 1)
        : [];
      const spanStIdx = spanIds.indexOf(station.id);
      const spanFirstSt = spanIds[0] ? stations[spanIds[0]] : firstSt;
      const spanLastSt =
        spanIds.length > 1 ? stations[spanIds[spanIds.length - 1]] : spanFirstSt;

      const dirs: Array<{ dir: 'outbound' | 'return'; target?: typeof firstSt; ids: string[] }> = [
        { dir: 'outbound', target: spanLastSt, ids: spanIds },
        ...(spanIds.length >= 2
          ? [{ dir: 'return' as const, target: spanFirstSt, ids: [...spanIds].reverse() }]
          : []),
      ];

      const pushClosedRow = (dir: 'outbound' | 'return', target?: typeof firstSt) => {
        const destName =
          (boardLang === 'th' ? target?.nameTh : target?.nameEn) ||
          target?.code ||
          lineName;
        out.push({
          key: `${line.id}_${dir}_closed`,
          lineId: line.id,
          sortMin: 9999,
          timeDisplay: formatClockHHMM(profile.firstDepartureMin),
          serviceBadge: line.routeNumber || line.code || '•',
          badgeColor: line.color,
          isCircle: Boolean(line.routeNumber),
          flagColor: line.mode === 'ferry' ? line.flagColor || line.color : undefined,
          mode: line.mode,
          trainLabel: lineName,
          destination: destName,
          platform: getPlatform(dir),
          statusText: boardLang === 'th' ? 'ปิดบริการ' : 'CLOSED',
          statusKind: 'closed',
          filterGroup: group,
        });
      };

      if (
        !span.canOperate ||
        spanStIdx < 0 ||
        spanIds.length < 2 ||
        (activeDayType === 'weekend' && !profile.operatesWeekend)
      ) {
        dirs.forEach(({ dir, target }) => pushClosedRow(dir, target));
        return;
      }

      const stationFracs = computeStationFracs(line, stations, span.startIdx, span.endIdx);
      const stationFrac = stationFracs[spanStIdx] ?? 0;
      const totalTravelMin = Math.max(
        1,
        computeStationOffsetMin(
          line,
          stations,
          spanIds,
          spanIds[spanIds.length - 1],
          profile
        )
      );
      const isOperating = isServiceOperating(profile, normClock);

      if (!isOperating) {
        const tail = getTailWindowState(profile, normClock, totalTravelMin);
        dirs.forEach(({ dir, target }) => {
          const destName =
            (boardLang === 'th' ? target?.nameTh : target?.nameEn) ||
            target?.code ||
            lineName;
          const targetFrac = dir === 'outbound' ? stationFrac : 1 - stationFrac;
          const rawEta = (targetFrac - tail.progress) * totalTravelMin;
          if (!tail.inTail || rawEta < -1) {
            pushClosedRow(dir, target);
            return;
          }
          const diff = Math.max(0, Math.round(rawEta + dirAdjust));
          const m = (normClock + diff + 1440) % 1440;
          const countdown = boardLang === 'th' ? 'ขบวนสุดท้าย' : 'LAST';
          const vKey = dir === 'outbound' ? `${line.id}__v_0` : `${line.id}__v_1`;
          out.push({
            key: `${line.id}_${dir}_tail_${vKey}`,
            lineId: line.id,
            vehicleKey: vKey,
            followDirection: dir,
            followRank: 0,
            sortMin: diff,
            timeDisplay: formatClockHHMM(m),
            countdown,
            serviceBadge: line.routeNumber || line.code || '•',
            badgeColor: line.color,
            isCircle: Boolean(line.routeNumber),
            flagColor: line.mode === 'ferry' ? line.flagColor || line.color : undefined,
            mode: line.mode,
            trainLabel: lineName,
            destination: destName,
            platform: getPlatform(dir),
            statusText: countdown,
            statusKind: 'last',
            filterGroup: group,
          });
        });
        return;
      }

      const count = line.vehicleCount ?? 2;
      if (count <= 0) {
        dirs.forEach(({ dir, target }) => pushClosedRow(dir, target));
        return;
      }

      const approxHeadwayMin = Math.max(1, (2 * totalTravelMin) / count);

      dirs.forEach(({ dir, target, ids }) => {
        const destName =
          (boardLang === 'th' ? target?.nameTh : target?.nameEn) ||
          target?.code ||
          lineName;
        const offsetFromOrigin = computeStationOffsetMin(
          line,
          stations,
          ids,
          station.id,
          profile
        );

        const arrivals: Array<{ vehicleIndex: number; etaMin: number }> = [];
        for (let i = 0; i < count; i++) {
          const { phase } = computeLiveVehiclePhase(
            normClock,
            profile.firstDepartureMin,
            totalTravelMin,
            i,
            count
          );
          const targetPhase = dir === 'outbound' ? stationFrac : 2 - stationFrac;
          let deltaPhase = targetPhase - phase;
          if (deltaPhase < -0.025) deltaPhase += 2;
          arrivals.push({ vehicleIndex: i, etaMin: deltaPhase * totalTravelMin });
        }

        arrivals
          .sort((a, b) => a.etaMin - b.etaMin)
          .slice(0, 2)
          .forEach((arr, idx) => {
            const diff = Math.max(0, Math.round(arr.etaMin + dirAdjust));
            const m = (normClock + diff + 1440) % 1440;
            const isSoon = diff <= 1;
            const isLastTrain = !isServiceOperating(
              profile,
              normClock + arr.etaMin - Math.max(0, Math.round(offsetFromOrigin)) + approxHeadwayMin
            );
            const countdown = isLastTrain
              ? boardLang === 'th'
                ? 'ขบวนสุดท้าย'
                : 'LAST'
              : isSoon
                ? boardLang === 'th'
                  ? 'กำลังเข้า'
                  : 'DUE'
                : boardLang === 'th'
                  ? `ใน ${diff} นาที`
                  : `${diff} min`;
            const vKey = `${line.id}__v_${arr.vehicleIndex}`;
            out.push({
              key: `${line.id}_${dir}_${idx}_${vKey}`,
              lineId: line.id,
              vehicleKey: vKey,
              followDirection: dir,
              followRank: idx,
              sortMin: diff,
              timeDisplay: formatClockHHMM(m),
              countdown,
              serviceBadge: line.routeNumber || line.code || '•',
              badgeColor: line.color,
              isCircle: Boolean(line.routeNumber),
              flagColor: line.mode === 'ferry' ? line.flagColor || line.color : undefined,
              mode: line.mode,
              trainLabel: lineName,
              destination: destName,
              platform: getPlatform(dir),
              statusText: countdown,
              statusKind: isLastTrain ? 'last' : isSoon ? 'boarding' : 'ontime',
              filterGroup: group,
            });
          });
      });
    });

    return out
      .filter((r) => filter === 'all' || r.filterGroup === filter)
      .sort((a, b) => a.sortMin - b.sortMin)
      .slice(0, 24);
  }, [station, passingLines, stations, clockMinutes, activeDayType, boardLang, direction, filter]);

  if (!open || !station) return null;

  const stTitle =
    (boardLang === 'th' ? station.nameTh : station.nameEn) ||
    station.nameTh ||
    station.nameEn ||
    station.code ||
    (boardLang === 'th' ? 'สถานี' : 'Station');
  const stSub =
    boardLang === 'th'
      ? station.nameEn && station.nameEn !== stTitle
        ? station.nameEn
        : ''
      : station.nameTh && station.nameTh !== stTitle
        ? station.nameTh
        : '';

  const filterTabs: Array<{ id: BoardFilter; th: string; en: string }> = [
    { id: 'all', th: 'ทั้งหมด', en: 'ALL' },
    ...(availableGroups.has('train') ? [{ id: 'train' as const, th: 'รถไฟ', en: 'TRAIN' }] : []),
    ...(availableGroups.has('rail') ? [{ id: 'rail' as const, th: 'รถไฟฟ้า', en: 'METRO' }] : []),
    ...(availableGroups.has('ferry') ? [{ id: 'ferry' as const, th: 'เรือ', en: 'FERRY' }] : []),
    ...(availableGroups.has('road') ? [{ id: 'road' as const, th: 'รถเมล์/อื่น ๆ', en: 'BUS/OTHER' }] : []),
  ];

  return (
    <div
      className="mp-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Departure Board"
    >
      <div className="mp-pid-board" onClick={(e) => e.stopPropagation()}>
        {/* Terminal LED Header */}
        <div className="mp-pid-header">
          <div className="mp-pid-title-wrap">
            <Monitor size={18} className="mp-pid-icon" />
            <div>
              <div className="mp-pid-station-name">
                {station.code ? `${station.code} · ` : ''}
                {stTitle}
              </div>
              <div className="mp-pid-station-sub">
                {stSub ? `${stSub} · ` : ''}
                {direction === 'departures'
                  ? boardLang === 'th'
                    ? 'ตารางขบวนรถขาออก (DEPARTURES)'
                    : 'DEPARTURES BOARD'
                  : boardLang === 'th'
                    ? 'ตารางขบวนรถขาเข้า (ARRIVALS)'
                    : 'ARRIVALS BOARD'}
              </div>
            </div>
          </div>

          <div className="mp-pid-header-right">
            <div className="mp-pid-clock">
              <Clock size={14} />
              <span>
                {DAY_LABELS_SHORT[boardLang][dayOfWeek]} {formatClockHHMM(clockMinutes)}
              </span>
            </div>
            <button
              type="button"
              className="mp-pid-lang-btn"
              onClick={() => setBoardLang((l) => (l === 'th' ? 'en' : 'th'))}
            >
              {boardLang === 'th' ? 'EN' : 'TH'}
            </button>
            <button type="button" className="mp-pid-close" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Direction & Mode Filter Bar */}
        <div className="mp-pid-controls">
          <div className="mp-pid-dir-tabs">
            <button
              type="button"
              className={direction === 'departures' ? 'is-active' : ''}
              onClick={() => setDirection('departures')}
            >
              {boardLang === 'th' ? 'ขาออก' : 'Departures'}
            </button>
            <button
              type="button"
              className={direction === 'arrivals' ? 'is-active' : ''}
              onClick={() => setDirection('arrivals')}
            >
              {boardLang === 'th' ? 'ขาเข้า' : 'Arrivals'}
            </button>
          </div>

          {filterTabs.length > 2 && (
            <div className="mp-pid-filter-tabs">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={filter === tab.id ? 'is-active' : ''}
                  onClick={() => setFilter(tab.id)}
                >
                  {boardLang === 'th' ? tab.th : tab.en}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* LED Table */}
        <div className="mp-pid-table-wrap">
          <div className="mp-pid-cols">
            <span>{boardLang === 'th' ? 'เวลา' : 'TIME'}</span>
            <span>{boardLang === 'th' ? 'ขบวน / สาย' : 'TRAIN / LINE'}</span>
            <span>
              {direction === 'departures'
                ? boardLang === 'th'
                  ? 'ปลายทาง'
                  : 'DESTINATION'
                : boardLang === 'th'
                  ? 'ต้นทาง'
                  : 'ORIGIN'}
            </span>
            <span className="is-center">{boardLang === 'th' ? 'ชานชาลา' : 'PLAT.'}</span>
            <span className="is-right">{boardLang === 'th' ? 'สถานะ' : 'STATUS'}</span>
          </div>

          <div className="mp-pid-rows">
            {rows.length === 0 ? (
              <div className="mp-pid-empty">
                {boardLang === 'th'
                  ? 'ยังไม่มีขบวนรถหรือสายที่ผ่านสถานีนี้'
                  : 'No active departures for this station'}
              </div>
            ) : (
              rows.map((r) => (
                <div
                  key={r.key}
                  className={`mp-pid-row is-${r.statusKind} is-clickable`}
                  role="button"
                  tabIndex={0}
                  title={
                    r.vehicleKey || r.followDirection
                      ? boardLang === 'th'
                        ? 'คลิกเพื่อตามขบวนที่ใกล้ที่สุดบนแผนที่'
                        : 'Click to follow the nearest live vehicle on the map'
                      : boardLang === 'th'
                        ? 'คลิกเพื่อโฟกัสสายนี้ที่สถานี (ไม่ซูมออก)'
                        : 'Click to focus this line at the station'
                  }
                  onClick={() => {
                    setActiveLineId(r.lineId);
                    if (r.vehicleKey) {
                      useFollowStore.getState().followVehicle(r.vehicleKey);
                    } else if (r.followDirection) {
                      useFollowStore
                        .getState()
                        .followNearestVehicle(
                          r.lineId,
                          station.coordinates,
                          r.followDirection === 'outbound',
                          station.id,
                          r.followRank ?? 0
                        );
                    } else {
                      panToKeepingZoom(station.coordinates, 13.5);
                    }
                    onClose();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveLineId(r.lineId);
                      if (r.vehicleKey) {
                        useFollowStore.getState().followVehicle(r.vehicleKey);
                      } else if (r.followDirection) {
                        useFollowStore
                          .getState()
                          .followNearestVehicle(
                            r.lineId,
                            station.coordinates,
                            r.followDirection === 'outbound',
                            station.id,
                            r.followRank ?? 0
                          );
                      } else {
                        panToKeepingZoom(station.coordinates, 13.5);
                      }
                      onClose();
                    }
                  }}
                >
                  <div className="mp-pid-time">
                    <strong>{r.timeDisplay}</strong>
                    {r.delayedFrom && (
                      <span className="mp-pid-time-old">{r.delayedFrom}</span>
                    )}
                  </div>

                  <div className="mp-pid-line-cell">
                    <span
                      className={r.isCircle ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                      style={getLineBadgeStyle(r.badgeColor)}
                    >
                      {r.serviceBadge}
                    </span>
                    <span className="mp-pid-line-label">
                      {r.mode === 'ferry' && r.flagColor ? (
                        <Flag size={11} style={{ color: r.flagColor, flexShrink: 0 }} />
                      ) : (
                        <ModeIcon mode={r.mode} size={12} />
                      )}
                      <span>{r.trainLabel}</span>
                    </span>
                  </div>

                  <div className="mp-pid-dest">{r.destination}</div>
                  <div className="mp-pid-plat">{r.platform}</div>
                  <div className={`mp-pid-status is-${r.statusKind}`}>
                    {r.statusText}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
