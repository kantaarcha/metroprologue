import { useEffect, useMemo, useState } from 'react';
import { Clock, Flag, Info, Monitor, SlidersHorizontal, X } from 'lucide-react';
import {
  getCombinedStationCodes,
  getLineStationIds,
  getLinesPassingStation,
  getLinesStoppingStation,
  isLineClosedLoop,
  useTransitStore,
} from '../store/useTransitStore';
import { useFollowStore, type FollowedVehicleSnapshot } from '../store/useFollowStore';
import { VehicleTtsModal } from './VehicleTtsModal';
import {
  computeActiveLoopVehicles,
  computeStationFracs,
  computeStationOffsetMin,
  computeTotalLineTravelMin,
  DAY_LABELS_SHORT,
  formatClockHHMM,
  getActiveLineSpan,
  getActiveScheduledTrips,
  getDayTypeFromDayOfWeek,
  getEffectiveStationDwellMin,
  parseHHMMToMinutes,
} from '../utils/clock';
import { resolveTimetableProfile } from '../constants/timetables';
import { type TransitMode } from '../types/transit';
import { getLineBadgeStyle } from '../utils/color';
import { ModeIcon } from './ModeIcon';

import { panToKeepingZoom } from '../utils/mapBridge';
import { sfx } from '../utils/sound';
import { MarqueeText } from './MarqueeText';
import {
  computeResolvedTripSchedule,
  computeTrainTripVariance,
  formatDeltaLabel,
  getTrainEventNoteDetail,
  getVarianceTone,
} from '../utils/trainSim';

interface DepartureBoardModalProps {
  open: boolean;
  stationId: string;
  initialModeFilter?: BoardFilter;
  onClose: () => void;
}

type BoardFilter = 'all' | 'train' | 'rail' | 'ferry' | 'road';
type BoardDirection = 'departures' | 'arrivals';
type BoardViewMode = 'led' | 'tts';
type TtsDirFilter = 'all' | 'outbound' | 'return';

interface TtsRow {
  key: string;
  lineId: string;
  vehicleKey?: string;
  followDirection?: 'outbound' | 'return';
  followRank?: number;
  sortMin: number;
  serviceBadge: string;
  badgeColor: string;
  isCircle?: boolean;
  flagColor?: string;
  mode: TransitMode;
  trainLabel: string;
  originText: string;
  destText: string;
  dirKey: 'outbound' | 'return';
  schedArr: string;
  schedDep: string;
  dwellMin: number;
  actualArr?: string;
  actualDep?: string;
  diffText: string;
  diffKind?: 'pass' | 'early' | 'warn' | 'late' | 'ontime';
  eventNote?: {
    station: string;
    title: string;
    desc: string;
    deltaText: string;
    tone: 'early' | 'warn' | 'late';
  } | null;
  isDelayed: boolean;
  isPassThrough: boolean;
  isOriginHere?: boolean;
  isTerminusHere?: boolean;
  platform: string;
  statusText: string;
  statusKind: BoardRow['statusKind'] | 'pass';
  filterGroup: Exclude<BoardFilter, 'all'>;
}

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
  statusKind:
    | 'ontime'
    | 'confirmed'
    | 'boarding'
    | 'finalcall'
    | 'gateclosed'
    | 'delayed'
    | 'last'
    | 'departed'
    | 'closed';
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
  initialModeFilter,
  onClose,
}: DepartureBoardModalProps) {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const dayOfWeek = useTransitStore((s) => s.dayOfWeek);
  const modeFilters = useTransitStore((s) => s.modeFilters);
  const trainSimEnabled = useTransitStore((s) => s.trainSimEnabled);
  const trainSimSeed = useTransitStore((s) => s.trainSimSeed);
  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const updateStation = useTransitStore((s) => s.updateStation);
  const activeDayType = getDayTypeFromDayOfWeek(dayOfWeek);

  const [boardLang, setBoardLang] = useState<'th' | 'en'>(language);
  const [viewMode, setViewMode] = useState<BoardViewMode>('led');
  const [direction, setDirection] = useState<BoardDirection>('departures');
  const [ttsDirFilter, setTtsDirFilter] = useState<TtsDirFilter>('all');
  const [filter, setFilter] = useState<BoardFilter>(initialModeFilter ?? 'all');
  const [linePickerOpen, setLinePickerOpen] = useState(false);
  const [ttsPickerOpen, setTtsPickerOpen] = useState(false);
  const [selectedVehicleTts, setSelectedVehicleTts] = useState<{
    snapshot: FollowedVehicleSnapshot;
    tripId?: string;
    previewMode: boolean;
  } | null>(null);
  const [activeNote, setActiveNote] = useState<{
    station: string;
    title: string;
    desc: string;
    deltaText: string;
    tone: 'early' | 'warn' | 'late';
  } | null>(null);

  useEffect(() => {
    if (open) {
      sfx.boardOpen();
      if (initialModeFilter) setFilter(initialModeFilter);
    } else {
      setLinePickerOpen(false);
    }
  }, [open, stationId, initialModeFilter]);

  const station = stations[stationId];
  const hiddenLineIds = useMemo(
    () => new Set(station?.boardHiddenLineIds ?? []),
    [station?.boardHiddenLineIds]
  );
  const rawPassingLines = useMemo(
    () =>
      station
        ? getLinesStoppingStation(lines, station.id).filter(
            (l) => modeFilters[l.mode] !== false
          )
        : [],
    [lines, station, modeFilters]
  );
  const rawAllLinesAtStation = useMemo(
    () =>
      station
        ? getLinesPassingStation(lines, station.id).filter(
            (l) => modeFilters[l.mode] !== false
          )
        : [],
    [lines, station, modeFilters]
  );
  const passingLines = useMemo(
    () => rawPassingLines.filter((l) => !hiddenLineIds.has(l.id)),
    [rawPassingLines, hiddenLineIds]
  );
  const allLinesAtStation = useMemo(
    () => rawAllLinesAtStation.filter((l) => !hiddenLineIds.has(l.id)),
    [rawAllLinesAtStation, hiddenLineIds]
  );

  const availableGroups = useMemo(() => {
    const set = new Set<Exclude<BoardFilter, 'all'>>();
    passingLines.forEach((l) => set.add(getFilterGroup(l.mode)));
    return set;
  }, [passingLines]);

  const effectiveFilter: BoardFilter = useMemo(() => {
    if (availableGroups.size <= 1) {
      return availableGroups.size === 1 ? Array.from(availableGroups)[0] : 'all';
    }
    if (filter === 'all' && viewMode === 'tts') return 'all';
    if (filter !== 'all' && availableGroups.has(filter)) return filter;
    if (viewMode === 'tts') return 'all';
    return availableGroups.has('train') ? 'train' : Array.from(availableGroups)[0];
  }, [availableGroups, filter, viewMode]);

  const toggleBoardLine = (lineId: string) => {
    if (!station) return;
    const next = new Set(station.boardHiddenLineIds ?? []);
    if (next.has(lineId)) next.delete(lineId);
    else next.add(lineId);
    updateStation(station.id, {
      boardHiddenLineIds: next.size > 0 ? Array.from(next) : undefined,
    });
  };

  const setOnlyModeOnBoard = (targetGroup: Exclude<BoardFilter, 'all'> | 'all') => {
    if (!station) return;
    if (targetGroup === 'all') {
      updateStation(station.id, { boardHiddenLineIds: undefined });
      return;
    }
    const nextHidden = rawAllLinesAtStation
      .filter((l) => getFilterGroup(l.mode) !== targetGroup)
      .map((l) => l.id);
    updateStation(station.id, {
      boardHiddenLineIds: nextHidden.length > 0 ? nextHidden : undefined,
    });
  };

  const rows = useMemo<BoardRow[]>(() => {
    if (!station) return [];
    const normClock = ((Math.floor(clockMinutes) % 1440) + 1440) % 1440;
    const out: BoardRow[] = [];

    let platCursor = 0;
    passingLines.forEach((line) => {
      // PATCH 23B: Pass-through stations do NOT appear on this station's LED board
      if (line.skippedStationIds?.includes(station.id)) return;
      const group = getFilterGroup(line.mode);
      const orderedIds = getLineStationIds(line);
      const lineDeckCount = Math.max(
        1,
        orderedIds.filter((sid) => sid === station.id).length
      );
      const linePlatBase = platCursor;
      platCursor += line.mode === 'train' ? lineDeckCount : lineDeckCount * 2;
      const stIdx = orderedIds.indexOf(station.id);
      const firstSt = orderedIds[0] ? stations[orderedIds[0]] : undefined;
      const lastSt =
        orderedIds.length > 1
          ? stations[orderedIds[orderedIds.length - 1]]
          : firstSt;
      const lineName =
        (boardLang === 'th' ? line.nameTh : line.nameEn) || line.code || line.id;

      // Custom platforms (e.g., A1, B2, C) always win; fallback numbers avoid colliding across lines & decks
      const getPlatform = (dir: 'outbound' | 'return', deckIdx = 0) => {
        if (line.mode === 'train') {
          const found = station.platforms?.find(
            (p) => p.lineId === line.id && (p.deckIndex ?? 0) === deckIdx && p.platform
          );
          if (found?.platform) return found.platform;
          return String(linePlatBase + deckIdx + 1);
        }
        const found = station.platforms?.find(
          (p) =>
            p.lineId === line.id &&
            (p.direction ?? 'outbound') === dir &&
            (p.deckIndex ?? 0) === deckIdx
        );
        if (found?.platform) return found.platform;
        const base = linePlatBase + deckIdx * 2;
        return dir === 'outbound' ? String(base + 1) : String(base + 2);
      };

      const isTerminus = stIdx === 0 || stIdx === orderedIds.length - 1;
      const dwellMin = isTerminus
        ? 0
        : Math.max(0, Math.round(station.dwellMinutes ?? (line.mode === 'train' ? 2 : 1)));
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
          const dirStIdx = isReturn
            ? orderedIds.length - 1 - Math.max(0, stIdx)
            : Math.max(0, stIdx);
          const isOriginHere = dirStIdx === 0;
          const isTerminusHere = dirStIdx === orderedIds.length - 1;
          if (direction === 'departures' && isTerminusHere) return;
          if (direction === 'arrivals' && isOriginHere) return;
          const offsetHere = isReturn ? retOffset : outOffset;
          const frac =
            orderedIds.length > 1
              ? (isReturn ? orderedIds.length - 1 - Math.max(0, stIdx) : Math.max(0, stIdx)) /
                (orderedIds.length - 1)
              : 0;
          const autoSchedMinHere =
            (baseD +
              Math.round(Math.min(totalDur, Math.max(offsetHere, frac * totalDur))) +
              dirAdjust +
              1440) %
            1440;
          const manualSt = tr.stationTimes?.[station.id];
          const manualPick =
            direction === 'arrivals'
              ? manualSt?.arr ?? manualSt?.dep
              : manualSt?.dep ?? manualSt?.arr;
          const manualMin = manualPick ? parseHHMMToMinutes(manualPick) : null;
          const schedMinHere = manualMin ?? autoSchedMinHere;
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
          const trainLabel = tr.label || lineName;

          let statusKind: BoardRow['statusKind'] = 'ontime';
          let statusText = boardLang === 'th' ? 'ตรงเวลา' : 'ON TIME';
          if (diff < 0) {
            statusKind = 'departed';
            statusText =
              direction === 'departures'
                ? boardLang === 'th'
                  ? 'ออกแล้ว'
                  : 'DEPARTED'
                : boardLang === 'th'
                  ? 'ถึงแล้ว'
                  : 'ARRIVED';
          } else if (delay > 0 && diff > 15) {
            statusKind = 'delayed';
            statusText =
              boardLang === 'th' ? `ช้า +${delay} นาที` : `DELAY +${delay}m`;
          } else if (direction === 'departures' && line.mode === 'train') {
            if (diff <= 2) {
              statusKind = 'gateclosed';
              statusText = boardLang === 'th' ? 'ประตูปิด' : 'GATE CLOSED';
            } else if (diff <= 5) {
              statusKind = 'finalcall';
              statusText = boardLang === 'th' ? 'เรียกครั้งสุดท้าย' : 'FINAL CALL';
            } else if (diff <= 15) {
              statusKind = 'boarding';
              statusText = boardLang === 'th' ? 'ขึ้นขบวนรถ' : 'BOARDING';
            } else if (diff <= 30) {
              statusKind = 'confirmed';
              statusText = boardLang === 'th' ? 'ยืนยัน' : 'CONFIRMED';
            }
          } else if (diff <= 5) {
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
      const totalTravelMin = computeTotalLineTravelMin(
        line,
        stations,
        spanIds,
        profile
      );
      const count = line.vehicleCount ?? 2;
      if (count <= 0) {
        dirs.forEach(({ dir, target }) => pushClosedRow(dir, target));
        return;
      }

      const isClosedLoop = isLineClosedLoop(line);
      const activeLoops = computeActiveLoopVehicles(
        normClock,
        profile,
        totalTravelMin,
        count,
        isClosedLoop
      );

      // Collect ALL passage indices for this station (handles Figure-6 / self-intersecting stations like Tha Phra!)
      const passageIndices: number[] = [];
      spanIds.forEach((sid, idx) => {
        if (sid === station.id) passageIndices.push(idx);
      });
      if (passageIndices.length === 0) {
        dirs.forEach(({ dir, target }) => pushClosedRow(dir, target));
        return;
      }

      dirs.forEach(({ dir, target }) => {
        const destName =
          (boardLang === 'th' ? target?.nameTh : target?.nameEn) ||
          target?.code ||
          lineName;
        const wantForward = dir === 'outbound';

        // Check every passage of this station in this direction (e.g. both Upper & Lower Tha Phra decks)
        const arrivals: Array<{ vehicleIndex: number; etaMin: number; isLastTrain: boolean; deckIdx: number }> = [];
        activeLoops.forEach((v) => {
          if (v.goingForward !== wantForward) return;
          const vFrac = wantForward ? v.rawU : 1 - v.rawU;
          passageIndices.forEach((pIdx, deckIdx) => {
            const pFrac = stationFracs[pIdx] ?? 0;
            const targetFrac = wantForward ? pFrac : 1 - pFrac;
            let rawEta = (targetFrac - vFrac) * totalTravelMin;
            // On continuous loops, wrap around cleanly if the train just passed
            if (isClosedLoop && rawEta < -0.8) {
              rawEta += totalTravelMin;
            }
            if (rawEta >= -0.8) {
              arrivals.push({
                vehicleIndex: v.i,
                etaMin: Math.max(0, rawEta),
                isLastTrain: v.isLastTrain,
                deckIdx,
              });
            }
          });
        });

        // Rolling Closure: if no active train is approaching this station in this direction,
        // THIS station/direction is now CLOSED (even if other stations further down still have the last train en route!)
        if (arrivals.length === 0) {
          pushClosedRow(dir, target);
          return;
        }

        arrivals
          .sort((a, b) => a.etaMin - b.etaMin)
          .slice(0, 2)
          .forEach((arr, idx) => {
            const diff = Math.max(0, Math.round(arr.etaMin + dirAdjust));
            const m = (normClock + diff + 1440) % 1440;
            const isSoon = diff <= 1;
            const isLastTrain = arr.isLastTrain;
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
              key: `${line.id}_${dir}_${arr.deckIdx}_${idx}_${vKey}`,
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
              platform: getPlatform(dir, arr.deckIdx),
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

  const ttsRows = useMemo<TtsRow[]>(() => {
    if (!station) return [];
    const normClock = ((Math.floor(clockMinutes) % 1440) + 1440) % 1440;
    const out: TtsRow[] = [];

    let platCursor = 0;
    allLinesAtStation.forEach((line) => {
      const isPassThrough = Boolean(line.skippedStationIds?.includes(station.id));
      // Keep pass-through rows for heavy rail (train) just like SRT TTS; skip for metro/tram/bus/ferry
      if (isPassThrough && line.mode !== 'train') return;
      const group = getFilterGroup(line.mode);
      const orderedIds = getLineStationIds(line);
      if (orderedIds.length < 2) return;
      const stIdx = orderedIds.indexOf(station.id);
      if (stIdx < 0) return;
      const lineDeckCount = Math.max(
        1,
        orderedIds.filter((sid) => sid === station.id).length
      );
      const linePlatBase = platCursor;
      platCursor += line.mode === 'train' ? lineDeckCount : lineDeckCount * 2;
      const firstSt = stations[orderedIds[0]];
      const lastSt = stations[orderedIds[orderedIds.length - 1]];
      const lineName =
        (boardLang === 'th' ? line.nameTh : line.nameEn) || line.code || line.id;
      const getPlatform = (dir: 'outbound' | 'return', deckIdx = 0) => {
        if (line.mode === 'train') {
          const found = station.platforms?.find(
            (p) => p.lineId === line.id && (p.deckIndex ?? 0) === deckIdx && p.platform
          );
          if (found?.platform) return found.platform;
          return String(linePlatBase + deckIdx + 1);
        }
        const found = station.platforms?.find(
          (p) =>
            p.lineId === line.id &&
            (p.direction ?? 'outbound') === dir &&
            (p.deckIndex ?? 0) === deckIdx
        );
        if (found?.platform) return found.platform;
        const base = linePlatBase + deckIdx * 2;
        return dir === 'outbound' ? String(base + 1) : String(base + 2);
      };
      const isTerminus = stIdx === 0 || stIdx === orderedIds.length - 1;
      const profile = resolveTimetableProfile(line);
      const dwellMin = isPassThrough
        ? 0
        : Math.round(
            getEffectiveStationDwellMin(station, line, isTerminus, false, profile)
          );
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
      const getOriginDest = (dir: 'outbound' | 'return') => {
        const a = dir === 'outbound' ? firstSt : lastSt;
        const b = dir === 'outbound' ? lastSt : firstSt;
        const originText = (boardLang === 'th' ? a?.nameTh : a?.nameEn) || a?.nameTh || '-';
        const destText = (boardLang === 'th' ? b?.nameTh : b?.nameEn) || b?.nameTh || '-';
        return { originText, destText };
      };

      if (line.customTrips && line.customTrips.length > 0) {
        const liveTripIds = new Set(
          getActiveScheduledTrips(line, normClock).map((at) => at.tripId)
        );
        line.customTrips.forEach((tr) => {
          const baseD = parseHHMMToMinutes(tr.departTime);
          const baseA = parseHHMMToMinutes(tr.arriveTime);
          if (baseD === null || baseA === null) return;
          const totalDur = baseA >= baseD ? baseA - baseD : baseA + 1440 - baseD;
          const delay =
            line.mode === 'train' ? Math.max(0, Math.round(tr.delayMinutes ?? 0)) : 0;
          const dirKey: 'outbound' | 'return' =
            tr.direction === 'return' ? 'return' : 'outbound';
          const offsetHere = dirKey === 'return' ? retOffset : outOffset;
          const dirOrderedIds = dirKey === 'return' ? [...orderedIds].reverse() : orderedIds;
          const dirStIdx = dirKey === 'return' ? orderedIds.length - 1 - stIdx : stIdx;
          const skippedSet = new Set(line.skippedStationIds ?? []);
          const dirRawOffsets = dirOrderedIds.map((sid, i) => {
            const rawOff = computeStationOffsetMin(line, stations, dirOrderedIds, sid, profile, i);
            const f = dirOrderedIds.length > 1 ? i / (dirOrderedIds.length - 1) : 0;
            return Math.round(Math.min(totalDur, Math.max(rawOff, f * totalDur)));
          });
          const dirDwells = dirOrderedIds.map((sid, i) => {
            const stObj = stations[sid];
            const isTerm = i === 0 || i === dirOrderedIds.length - 1;
            const isSkip = skippedSet.has(sid);
            return Math.round(getEffectiveStationDwellMin(stObj, line, isTerm, isSkip, profile));
          });
          const resolvedHere = computeResolvedTripSchedule(
            dirOrderedIds,
            dirRawOffsets,
            dirDwells,
            baseD,
            tr.stationTimes,
            skippedSet
          )[dirStIdx];
          const schedArrMin = resolvedHere ? resolvedHere.schedArrMin : (baseD + Math.round(Math.min(totalDur, Math.max(offsetHere, 0)))) % 1440;
          const schedDepMin = resolvedHere ? resolvedHere.schedDepMin : (schedArrMin + dwellMin) % 1440;
          const sv =
            line.mode === 'train'
              ? computeTrainTripVariance(
                  tr,
                  dirOrderedIds,
                  dayOfWeek,
                  trainSimSeed,
                  trainSimEnabled
                )[dirStIdx]
              : undefined;
          const arrDelta = sv ? sv.arrDeltaMin : delay;
          const depDelta = sv ? sv.depDeltaMin : delay;
          const displayDelta = dirStIdx === 0 ? depDelta : arrDelta;
          const actArrMin = (schedArrMin + arrDelta + 1440) % 1440;
          const actDepMin = (schedDepMin + depDelta + 1440) % 1440;
          const diffFromNow = ((actDepMin - normClock + 720 + 1440) % 1440) - 720;
          const isEventReached = diffFromNow <= dwellMin;
          const eventDetail =
            isEventReached && sv?.eventKind ? getTrainEventNoteDetail(sv.eventKind) : null;
          const eventText = eventDetail
            ? boardLang === 'th'
              ? eventDetail.labelTh
              : eventDetail.labelEn
            : undefined;
          const isLive = liveTripIds.has(tr.id);
          const trainLabel = tr.label || lineName;

          let statusText: string;
          let statusKind: TtsRow['statusKind'];
          if (isPassThrough) {
            statusText = boardLang === 'th' ? 'ผ่านไม่จอด' : 'PASS';
            statusKind = 'pass';
          } else if (diffFromNow < -1) {
            statusText = boardLang === 'th' ? 'ออกแล้ว' : 'Departed';
            statusKind = 'departed';
          } else if (diffFromNow <= dwellMin && diffFromNow >= -1) {
            statusText =
              arrDelta < 0
                ? boardLang === 'th'
                  ? 'เข้าก่อนเวลา (รอออก)'
                  : 'Early · holding'
                : boardLang === 'th'
                  ? 'กำลังเทียบ'
                  : 'Boarding';
            statusKind = 'boarding';
          } else if (eventText) {
            statusText = eventText;
            statusKind =
              sv?.eventKind === 'recovery' ? 'ontime' : 'delayed';
          } else if (displayDelta > 0) {
            statusText =
              boardLang === 'th' ? `ล่าช้า +${displayDelta} นาที` : `Delayed +${displayDelta}m`;
            statusKind = 'delayed';
          } else if (displayDelta < 0) {
            statusText =
              boardLang === 'th' ? `ก่อนเวลา ${displayDelta} นาที` : `Early ${displayDelta}m`;
            statusKind = 'ontime';
          } else {
            statusText = boardLang === 'th' ? 'ตรงเวลา' : 'On time';
            statusKind = 'ontime';
          }

          const isOriginHere = dirStIdx === 0;
          const isTerminusHere = dirStIdx === dirOrderedIds.length - 1;
          const { originText, destText } = getOriginDest(dirKey);
          out.push({
            key: `tts_${line.id}_${tr.id}`,
            lineId: line.id,
            vehicleKey: isLive ? `${line.id}__trip_${tr.id}` : undefined,
            followDirection: dirKey,
            sortMin: isOriginHere ? schedDepMin : schedArrMin,
            serviceBadge: tr.label || line.routeNumber || line.code || '•',
            badgeColor: line.color,
            isCircle: false,
            flagColor: line.mode === 'ferry' ? line.flagColor || line.color : undefined,
            mode: line.mode,
            trainLabel,
            originText,
            destText,
            dirKey,
            isOriginHere,
            isTerminusHere,
            schedArr: isOriginHere ? '-' : formatClockHHMM(schedArrMin),
            schedDep: isPassThrough || isTerminusHere ? '-' : formatClockHHMM(schedDepMin),
            dwellMin,
            actualArr: !isOriginHere && arrDelta !== 0 ? formatClockHHMM(actArrMin) : undefined,
            actualDep:
              !isPassThrough && !isTerminusHere && depDelta !== 0
                ? formatClockHHMM(actDepMin)
                : undefined,
            diffText: isPassThrough
              ? boardLang === 'th'
                ? 'ผ่าน'
                : 'PASS'
              : line.mode === 'train'
                ? formatDeltaLabel(displayDelta, boardLang)
                : displayDelta > 0
                  ? `+${displayDelta} ${boardLang === 'th' ? 'นาที' : 'min'}`
                  : boardLang === 'th'
                    ? 'ตรงเวลา'
                    : 'On time',
            diffKind: isPassThrough
              ? 'pass'
              : line.mode === 'train'
                ? getVarianceTone(displayDelta)
                : displayDelta > 0
                  ? 'warn'
                  : 'early',
            eventNote: eventDetail
              ? {
                  station:
                    (boardLang === 'th' ? station.nameTh : station.nameEn) ||
                    station.code ||
                    station.id,
                  title: boardLang === 'th' ? eventDetail.labelTh : eventDetail.labelEn,
                  desc: boardLang === 'th' ? eventDetail.descTh : eventDetail.descEn,
                  deltaText: formatDeltaLabel(displayDelta, boardLang),
                  tone: getVarianceTone(displayDelta),
                }
              : null,
            isDelayed: displayDelta > 0,
            isPassThrough,
            platform: isPassThrough ? '—' : getPlatform(dirKey),
            statusText,
            statusKind,
            filterGroup: group,
          });
        });
        return;
      }

      // Looping lines (metro / tram / bus / ferry): show upcoming scheduled arrivals around current clock
      const span = getActiveLineSpan(line, stations, normClock);
      if (!span.canOperate) return;
      const totalTravelMin = computeTotalLineTravelMin(
        line,
        stations,
        orderedIds.slice(span.startIdx, span.endIdx + 1),
        profile
      );
      const fracs = computeStationFracs(line, stations, span.startIdx, span.endIdx);
      const count = line.vehicleCount ?? 2;
      if (count <= 0) return;
      const activeLoops = computeActiveLoopVehicles(
        normClock,
        profile,
        totalTravelMin,
        count,
        isLineClosedLoop(line)
      );
      const localIdx = stIdx - span.startIdx;
      const stFrac = localIdx >= 0 && localIdx < fracs.length ? fracs[localIdx] : 0;
      (['outbound', 'return'] as const).forEach((dirKey) => {
        const dirVehicles = activeLoops
          .filter((v) => (dirKey === 'outbound' ? v.goingForward : !v.goingForward))
          .map((v) => {
            const distU = dirKey === 'outbound' ? stFrac - v.rawU : v.rawU - stFrac;
            const etaMin = distU * totalTravelMin;
            return { v, etaMin };
          })
          .filter((item) => item.etaMin >= -dwellMin && item.etaMin <= 120)
          .sort((a, b) => a.etaMin - b.etaMin)
          .slice(0, 4);

        const { originText, destText } = getOriginDest(dirKey);
        dirVehicles.forEach(({ v, etaMin }, idx) => {
          const arrMin = (normClock + Math.round(etaMin) + 1440) % 1440;
          const depMin = (arrMin + dwellMin) % 1440;
          const isSoon = etaMin <= 1;
          out.push({
            key: `tts_loop_${line.id}_${dirKey}_${v.i}_${idx}`,
            lineId: line.id,
            vehicleKey: `${line.id}__v_${v.i}`,
            followDirection: dirKey,
            followRank: idx,
            sortMin: arrMin,
            serviceBadge: line.routeNumber || line.code || '•',
            badgeColor: line.color,
            isCircle: Boolean(line.routeNumber),
            flagColor: line.mode === 'ferry' ? line.flagColor || line.color : undefined,
            mode: line.mode,
            trainLabel: lineName,
            originText,
            destText,
            dirKey,
            schedArr: formatClockHHMM(arrMin),
            schedDep: formatClockHHMM(depMin),
            dwellMin,
            diffText: boardLang === 'th' ? 'ตามตาราง' : 'Scheduled',
            isDelayed: false,
            isPassThrough: false,
            platform: getPlatform(dirKey),
            statusText: v.isLastTrain
              ? boardLang === 'th'
                ? 'ขบวนสุดท้าย'
                : 'Last service'
              : isSoon
                ? boardLang === 'th'
                  ? 'กำลังเทียบ'
                  : 'Arriving'
                : boardLang === 'th'
                  ? `ใน ${Math.max(1, Math.round(etaMin))} นาที`
                  : `${Math.max(1, Math.round(etaMin))} min`,
            statusKind: v.isLastTrain ? 'last' : isSoon ? 'boarding' : 'ontime',
            filterGroup: group,
          });
        });
      });
    });

    return out
      .filter((r) => effectiveFilter === 'all' || r.filterGroup === effectiveFilter)
      .filter((r) => {
        if (ttsDirFilter === 'all') return true;
        if (r.isOriginHere !== undefined || r.isTerminusHere !== undefined) {
          return ttsDirFilter === 'outbound' ? !r.isTerminusHere : !r.isOriginHere;
        }
        return r.dirKey === ttsDirFilter;
      })
      .sort((a, b) => a.sortMin - b.sortMin);
  }, [station, allLinesAtStation, stations, clockMinutes, boardLang, effectiveFilter, ttsDirFilter, dayOfWeek, trainSimEnabled, trainSimSeed]);

  if (!open || !station) return null;

  const combinedCodes = getCombinedStationCodes(
    station,
    passingLines.map((l) => l.id)
  );
  const stTitle =
    (boardLang === 'th' ? station.nameTh : station.nameEn) ||
    station.nameTh ||
    station.nameEn ||
    combinedCodes ||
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
    ...(viewMode === 'tts' && availableGroups.size >= 2
      ? [{ id: 'all' as const, th: 'ทั้งหมด', en: 'ALL' }]
      : []),
    ...(availableGroups.has('train') ? [{ id: 'train' as const, th: 'รถไฟ', en: 'TRAIN' }] : []),
    ...(availableGroups.has('rail') ? [{ id: 'rail' as const, th: 'รถไฟฟ้า', en: 'METRO' }] : []),
    ...(availableGroups.has('ferry') ? [{ id: 'ferry' as const, th: 'เรือ', en: 'FERRY' }] : []),
    ...(availableGroups.has('road') ? [{ id: 'road' as const, th: 'รถเมล์/อื่น ๆ', en: 'BUS/OTHER' }] : []),
  ];

  return (
    <>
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
                {combinedCodes ? `${combinedCodes} · ` : ''}
                {stTitle}
              </div>
              <div className="mp-pid-station-sub">
                {stSub ? `${stSub} · ` : ''}
                {viewMode === 'tts'
                  ? boardLang === 'th'
                    ? 'ตารางเดินรถ & เทียบเวลา (แบบ TTS รฟท.)'
                    : 'TIMETABLE & DWELL COMPARISON (TTS)'
                  : direction === 'departures'
                    ? boardLang === 'th'
                      ? 'ตารางขบวนรถขาออก (DEPARTURES)'
                      : 'DEPARTURES BOARD'
                    : boardLang === 'th'
                      ? 'ตารางขบวนรถขาเข้า (ARRIVALS)'
                      : 'ARRIVALS BOARD'}
              </div>
              {station.customPlatforms && station.customPlatforms.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginTop: 5,
                  }}
                >
                  {station.customPlatforms.map((cp) => (
                    <span
                      key={cp.id}
                      style={{
                        fontSize: 10.5,
                        padding: '1px 6px',
                        borderRadius: 4,
                        background: 'rgba(255,255,255,0.12)',
                        color: '#e2e8f0',
                        letterSpacing: '0.02em',
                      }}
                    >
                      {cp.floor} · {boardLang === 'th' ? `ชานชาลา ${cp.platform}` : `Plat. ${cp.platform}`}
                      {cp.label ? ` (${cp.label})` : ''}
                    </span>
                  ))}
                </div>
              )}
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

        {/* View Mode, Direction & Mode Filter Bar */}
        <div className="mp-pid-controls">
          <div className="mp-pid-dir-tabs">
            <button
              type="button"
              className={viewMode === 'led' ? 'is-active' : ''}
              onClick={() => setViewMode('led')}
            >
              {boardLang === 'th' ? 'แสดงเวลา' : 'Board'}
            </button>
            <button
              type="button"
              className={viewMode === 'tts' ? 'is-active' : ''}
              onClick={() => setViewMode('tts')}
            >
              {boardLang === 'th' ? 'เต็มระบบ' : 'Full System'}
            </button>
          </div>

          {passingLines.length > 0 && (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={`mp-pid-lang-btn ${ttsPickerOpen ? 'is-active' : ''}`}
                onClick={() => {
                  setLinePickerOpen(false);
                  setTtsPickerOpen((v) => !v);
                }}
                title={
                  boardLang === 'th'
                    ? 'เลือกดู TTS ของคันรถแยกตามสาย/ขบวน'
                    : 'Open Vehicle TTS by line/train'
                }
                style={{ fontWeight: 800, letterSpacing: '0.03em' }}
              >
                TTS
              </button>
              {ttsPickerOpen && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    zIndex: 80,
                    minWidth: 220,
                    maxHeight: 280,
                    overflowY: 'auto',
                    padding: 6,
                    borderRadius: 10,
                    border: '1px solid rgba(148,163,184,0.28)',
                    background: '#0f172a',
                    boxShadow: '0 14px 32px rgba(0,0,0,0.45)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: '#94a3b8',
                      padding: '2px 6px',
                      borderBottom: '1px solid rgba(148,163,184,0.16)',
                      marginBottom: 2,
                    }}
                  >
                    {boardLang === 'th' ? 'เลือกขบวน/สายเพื่อดู TTS' : 'Select line / train TTS'}
                  </div>
                  {passingLines.flatMap((ln) => {
                    const orderedIds = getLineStationIds(ln);
                    const lastIdx = Math.max(0, orderedIds.length - 1);
                    const lnName =
                      (boardLang === 'th' ? ln.nameTh : ln.nameEn) || ln.code || ln.id;
                    const trips = ln.customTrips && ln.customTrips.length > 0 ? ln.customTrips : null;
                    if (trips) {
                      return trips.map((tr) => (
                        <button
                          key={`${ln.id}_${tr.id}`}
                          type="button"
                          onClick={() => {
                            setTtsPickerOpen(false);
                            setSelectedVehicleTts({
                              snapshot: {
                                key: `${ln.id}__trip_${tr.id}`,
                                lineId: ln.id,
                                mode: ln.mode,
                                coord: station.coordinates,
                                goingForward: tr.direction !== 'return',
                                u: 0,
                                startIdx: 0,
                                endIdx: lastIdx,
                                tripId: tr.id,
                                tripLabel: tr.label || lnName,
                                departTime: tr.departTime,
                                arriveTime: tr.arriveTime,
                                delayMinutes: tr.delayMinutes,
                              },
                              tripId: tr.id,
                              previewMode: true,
                            });
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            width: '100%',
                            padding: '6px 8px',
                            border: 'none',
                            borderRadius: 6,
                            background: 'rgba(255,255,255,0.04)',
                            color: '#f8fafc',
                            fontSize: 12,
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <span
                            className={ln.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                            style={getLineBadgeStyle(ln.color)}
                          >
                            {ln.routeNumber || ln.code || '•'}
                          </span>
                          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {tr.label || lnName} ({tr.departTime})
                          </span>
                        </button>
                      ));
                    }
                    return [
                      <button
                        key={ln.id}
                        type="button"
                        onClick={() => {
                          setTtsPickerOpen(false);
                          setSelectedVehicleTts({
                            snapshot: {
                              key: `${ln.id}__preview`,
                              lineId: ln.id,
                              mode: ln.mode,
                              coord: station.coordinates,
                              goingForward: true,
                              u: 0,
                              startIdx: 0,
                              endIdx: lastIdx,
                              tripLabel: lnName,
                            },
                            previewMode: true,
                          });
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          width: '100%',
                          padding: '6px 8px',
                          border: 'none',
                          borderRadius: 6,
                          background: 'rgba(255,255,255,0.04)',
                          color: '#f8fafc',
                          fontSize: 12,
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <span
                          className={ln.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                          style={getLineBadgeStyle(ln.color)}
                        >
                          {ln.routeNumber || ln.code || '•'}
                        </span>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {lnName}
                        </span>
                      </button>,
                    ];
                  })}
                </div>
              )}
            </div>
          )}

          {viewMode === 'led' ? (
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
          ) : (
            <div className="mp-pid-dir-tabs">
              <button
                type="button"
                className={ttsDirFilter === 'all' ? 'is-active' : ''}
                onClick={() => setTtsDirFilter('all')}
              >
                {boardLang === 'th' ? 'ทั้งหมด' : 'All'}
              </button>
              <button
                type="button"
                className={ttsDirFilter === 'outbound' ? 'is-active' : ''}
                onClick={() => setTtsDirFilter('outbound')}
              >
                {boardLang === 'th' ? 'ขาออก' : 'Departures'}
              </button>
              <button
                type="button"
                className={ttsDirFilter === 'return' ? 'is-active' : ''}
                onClick={() => setTtsDirFilter('return')}
              >
                {boardLang === 'th' ? 'ขาเข้า' : 'Arrivals'}
              </button>
            </div>
          )}

          {filterTabs.length >= 2 && (
            <div className="mp-pid-filter-tabs">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={effectiveFilter === tab.id ? 'is-active' : ''}
                  onClick={() => setFilter(tab.id)}
                >
                  {boardLang === 'th' ? tab.th : tab.en}
                </button>
              ))}
            </div>
          )}

          {rawAllLinesAtStation.length >= 2 && (
            <div className="mp-pid-line-picker-wrap">
              <button
                type="button"
                className={`mp-pid-line-picker-btn ${hiddenLineIds.size > 0 ? 'has-hidden' : ''}`}
                onClick={() => setLinePickerOpen((v) => !v)}
                title={
                  boardLang === 'th'
                    ? 'เลือกสายที่แสดงบนจอ LED / TTS ของสถานีนี้'
                    : 'Choose lines shown on this station board'
                }
              >
                <SlidersHorizontal size={13} />
                <span>
                  {boardLang === 'th'
                    ? `เลือกสาย${hiddenLineIds.size > 0 ? ` (${passingLines.length}/${rawPassingLines.length})` : ''}`
                    : `Lines${hiddenLineIds.size > 0 ? ` (${passingLines.length}/${rawPassingLines.length})` : ''}`}
                </span>
              </button>

              {linePickerOpen && (
                <div className="mp-pid-line-picker-pop" role="menu">
                  <div className="mp-pid-line-picker-head">
                    <strong>
                      {boardLang === 'th'
                        ? 'แสดงบนจอ LED สถานีนี้'
                        : 'Visible on this board'}
                    </strong>
                    <div className="mp-pid-line-picker-quick">
                      <button
                        type="button"
                        onClick={() => setOnlyModeOnBoard('all')}
                      >
                        {boardLang === 'th' ? 'ทั้งหมด' : 'All'}
                      </button>
                      {rawAllLinesAtStation.some((l) => getFilterGroup(l.mode) === 'train') && (
                        <button
                          type="button"
                          onClick={() => setOnlyModeOnBoard('train')}
                        >
                          {boardLang === 'th' ? 'เฉพาะรถไฟ' : 'Train'}
                        </button>
                      )}
                      {rawAllLinesAtStation.some((l) => getFilterGroup(l.mode) === 'rail') && (
                        <button
                          type="button"
                          onClick={() => setOnlyModeOnBoard('rail')}
                        >
                          {boardLang === 'th' ? 'เฉพาะรถไฟฟ้า' : 'Metro'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mp-pid-line-picker-list">
                    {rawAllLinesAtStation.map((line) => {
                      const isShown = !hiddenLineIds.has(line.id);
                      const group = getFilterGroup(line.mode);
                      const groupLabel =
                        group === 'train'
                          ? boardLang === 'th' ? 'รถไฟ' : 'Train'
                          : group === 'rail'
                            ? boardLang === 'th' ? 'รถไฟฟ้า' : 'Metro'
                            : group === 'ferry'
                              ? boardLang === 'th' ? 'เรือ' : 'Ferry'
                              : boardLang === 'th' ? 'อื่น ๆ' : 'Other';
                      return (
                        <label key={line.id} className="mp-pid-line-picker-item">
                          <input
                            type="checkbox"
                            checked={isShown}
                            onChange={() => toggleBoardLine(line.id)}
                          />
                          <span
                            className="mp-pid-line-dot"
                            style={{ backgroundColor: line.color }}
                          />
                          <span className="mp-pid-line-name">
                            {line.routeNumber || line.code ? `${line.routeNumber || line.code} · ` : ''}
                            {(boardLang === 'th' ? line.nameTh : line.nameEn) || line.code}
                          </span>
                          <span className="mp-pid-line-mode-tag">{groupLabel}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {viewMode === 'tts' ? (
          <>
          {activeNote && (
            <div className={`mp-tts-note-banner is-${activeNote.tone}`} role="status">
              <div className="mp-tts-note-banner-text">
                <strong>
                  {activeNote.station} · {activeNote.title} ({activeNote.deltaText})
                </strong>
                <span>{activeNote.desc}</span>
              </div>
              <button
                type="button"
                className="mp-pid-lang-btn"
                onClick={() => setActiveNote(null)}
              >
                {boardLang === 'th' ? 'ปิด' : 'Close'}
              </button>
            </div>
          )}
          <div className="mp-pid-table-wrap">
            <div className="mp-pid-rows">
              <div className="mp-tts-cols">
                <span>{boardLang === 'th' ? 'ขบวน / สาย' : 'TRAIN / LINE'}</span>
                <span>{boardLang === 'th' ? 'ต้นทาง' : 'ORIGIN'}</span>
                <span>{boardLang === 'th' ? 'ปลายทาง' : 'DEST.'}</span>
                <span className="is-center">{boardLang === 'th' ? 'ถึง' : 'ARR'}</span>
                <span className="is-center">{boardLang === 'th' ? 'ออก' : 'DEP'}</span>
                <span className="is-center">{boardLang === 'th' ? 'จอด' : 'DWELL'}</span>
                <span className="is-center">{boardLang === 'th' ? 'เทียบเวลา' : 'VARIANCE'}</span>
                <span className="is-center">{boardLang === 'th' ? 'ชานชาลา' : 'PLAT.'}</span>
                <span className="is-center">{boardLang === 'th' ? 'สถานะ' : 'STATUS'}</span>
              </div>
              {ttsRows.length === 0 ? (
                <div className="mp-pid-empty">
                  {hiddenLineIds.size > 0 && passingLines.length === 0 && rawPassingLines.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                      <span>
                        {boardLang === 'th'
                          ? 'ซ่อนสายทั้งหมดไว้ในการตั้งค่าจอ LED ของสถานีนี้'
                          : 'All lines are hidden in this station board settings'}
                      </span>
                      <button
                        type="button"
                        className="mp-pid-lang-btn"
                        onClick={() => setOnlyModeOnBoard('all')}
                      >
                        {boardLang === 'th' ? 'แสดงทุกสาย' : 'Show all lines'}
                      </button>
                    </div>
                  ) : boardLang === 'th' ? (
                    'ยังไม่มีตารางเดินรถสำหรับสถานีนี้'
                  ) : (
                    'No timetable entries for this station'
                  )}
                </div>
              ) : (
                ttsRows.map((r) => (
                  <div
                    key={r.key}
                    className={`mp-tts-row ${r.isPassThrough ? 'is-pass' : ''} ${
                      r.statusKind === 'departed' ? 'is-departed' : ''
                    } ${r.vehicleKey ? 'is-clickable' : ''}`}
                    role={r.vehicleKey ? 'button' : undefined}
                    tabIndex={r.vehicleKey ? 0 : undefined}
                    onClick={() => {
                      if (!r.vehicleKey) return;
                      setActiveLineId(r.lineId);
                      useFollowStore.getState().followVehicle(r.vehicleKey);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (!r.vehicleKey) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveLineId(r.lineId);
                        useFollowStore.getState().followVehicle(r.vehicleKey);
                        onClose();
                      }
                    }}
                  >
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
                        <MarqueeText text={r.trainLabel} />
                      </span>
                    </div>
                    <div className="mp-pid-dest">
                      <MarqueeText text={r.originText} />
                    </div>
                    <div className="mp-pid-dest">
                      <MarqueeText text={r.destText} />
                    </div>
                    <div className="mp-tts-cell is-center">
                      <span className={`mp-tts-time is-${r.diffKind ?? 'ontime'}`}>
                        {r.actualArr ?? r.schedArr}
                      </span>
                    </div>
                    <div className="mp-tts-cell is-center">
                      <span className={`mp-tts-time is-${r.diffKind ?? 'ontime'}`}>
                        {r.actualDep ?? r.schedDep}
                      </span>
                    </div>
                    <div className="mp-tts-cell is-center">
                      <span
                        className={`mp-tts-dwell-pill ${
                          r.isPassThrough ? 'is-pass' : r.dwellMin >= 5 ? 'is-long' : ''
                        }`}
                      >
                        {r.isPassThrough
                          ? boardLang === 'th'
                            ? 'ผ่าน'
                            : 'PASS'
                          : r.dwellMin > 0
                            ? `${r.dwellMin} ${boardLang === 'th' ? 'นาที' : 'm'}`
                            : '—'}
                      </span>
                    </div>
                    <div className="mp-tts-cell is-center">
                      <span
                        className={`mp-tts-diff ${
                          r.diffKind
                            ? `is-${r.diffKind}`
                            : r.isPassThrough
                              ? 'is-pass'
                              : r.isDelayed
                                ? 'is-warn'
                                : 'is-early'
                        }`}
                      >
                        {r.diffText}
                      </span>
                    </div>
                    <div className="mp-tts-cell is-center">
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>
                        {r.platform}
                      </span>
                    </div>
                    <div className="mp-tts-cell is-right">
                      {r.eventNote ? (
                        <button
                          type="button"
                          className={`mp-tts-note-btn is-${r.eventNote.tone}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveNote(r.eventNote ?? null);
                          }}
                          title={boardLang === 'th' ? 'คลิกดูหมายเหตุเหตุการณ์' : 'View event note'}
                        >
                          <Info size={11} />
                          <span>{r.eventNote.title}</span>
                        </button>
                      ) : (
                        <span className={`mp-pid-status is-${r.statusKind}`} style={{ fontSize: 11 }}>
                          <MarqueeText text={r.statusText} />
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          </>
        ) : (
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
                {hiddenLineIds.size > 0 && passingLines.length === 0 && rawPassingLines.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <span>
                      {boardLang === 'th'
                        ? 'ซ่อนสายทั้งหมดไว้ในการตั้งค่าจอ LED ของสถานีนี้'
                        : 'All lines are hidden in this station board settings'}
                    </span>
                    <button
                      type="button"
                      className="mp-pid-lang-btn"
                      onClick={() => setOnlyModeOnBoard('all')}
                    >
                      {boardLang === 'th' ? 'แสดงทุกสาย' : 'Show all lines'}
                    </button>
                  </div>
                ) : boardLang === 'th' ? (
                  'ยังไม่มีขบวนรถหรือสายที่ผ่านสถานีนี้'
                ) : (
                  'No active departures for this station'
                )}
              </div>
            ) : (() => {
              const handleRowClick = (r: BoardRow) => {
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
              };

              const renderRow = (r: BoardRow) => (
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
                  onClick={() => handleRowClick(r)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleRowClick(r);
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
                      <MarqueeText text={r.trainLabel} />
                    </span>
                  </div>

                  <div className="mp-pid-dest">
                    <MarqueeText text={r.destination} />
                  </div>
                  <div className="mp-pid-plat">{r.platform}</div>
                  <div className={`mp-pid-status is-${r.statusKind}`}>
                    <MarqueeText text={r.statusText} />
                  </div>
                </div>
              );

              const trainRows = rows.filter((r) => r.filterGroup === 'train');
              const otherRows = rows.filter((r) => r.filterGroup !== 'train');
              const shouldSplit =
                effectiveFilter === 'all' && trainRows.length > 0 && otherRows.length > 0;

              if (!shouldSplit) {
                return rows.map(renderRow);
              }

              return (
                <div className="mp-pid-split-wrap">
                  <div>
                    <div className="mp-pid-pane-title">
                      <span>
                        {boardLang === 'th'
                          ? 'รถไฟทางไกล / ชานเมือง (RAIL)'
                          : 'LONG-DISTANCE & REGIONAL RAIL'}
                      </span>
                      <span>{trainRows.length}</span>
                    </div>
                    {trainRows.map(renderRow)}
                  </div>
                  <div>
                    <div className="mp-pid-pane-title">
                      <span>
                        {boardLang === 'th'
                          ? 'รถไฟฟ้า / ระบบขนส่งในเมือง (METRO & URBAN)'
                          : 'METRO & URBAN TRANSIT'}
                      </span>
                      <span>{otherRows.length}</span>
                    </div>
                    {otherRows.map(renderRow)}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
        )}
      </div>
    </div>
    {selectedVehicleTts && (
      <VehicleTtsModal
        open={true}
        snapshot={selectedVehicleTts.snapshot}
        tripId={selectedVehicleTts.tripId}
        previewMode={selectedVehicleTts.previewMode}
        onClose={() => setSelectedVehicleTts(null)}
      />
    )}
    </>
  );
}
