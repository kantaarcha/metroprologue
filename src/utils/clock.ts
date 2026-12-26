import {
  MODE_META,
  type Station,
  type TrainServiceTier,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import {
  resolveTimetableProfile,
  type DayType,
  type TimetableProfile,
} from '../constants/timetables';
import { polylineDistanceKm } from './geometry';

export const DAY_LABELS_SHORT: Record<'th' | 'en', readonly string[]> = {
  th: ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

export function getDayTypeFromDayOfWeek(dayOfWeek: number): DayType {
  const d = ((Math.floor(dayOfWeek) % 7) + 7) % 7;
  return d === 0 || d === 6 ? 'weekend' : 'weekday';
}

export const DEFAULT_DWELL_MIN_BY_MODE: Record<TransitMode, number> = {
  train: 1.5,
  metro: 0.4,
  tram: 0.35,
  ferry: 0.6,
  bus: 0.3,
  van: 0.25,
  songthaew: 0.25,
  redtruck: 0.25,
  subaru: 0.25,
  popbus: 0.25,
};

export function formatClockHHMM(totalMinutes: number): string {
  const norm = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(norm / 60);
  const mm = norm % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseHHMMToMinutes(value?: string): number | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function isStationOpenAt(
  station: Pick<Station, 'serviceStatus' | 'openTime' | 'closeTime'>,
  clockMinutes: number
): boolean {
  if (station.serviceStatus === 'closed') return false;
  if (station.serviceStatus !== 'custom') return true;
  const openMin = parseHHMMToMinutes(station.openTime);
  const closeMin = parseHHMMToMinutes(station.closeTime);
  if (openMin === null || closeMin === null) return true;
  const norm = ((clockMinutes % 1440) + 1440) % 1440;
  if (openMin === closeMin) return true; // 24h
  if (openMin < closeMin) {
    return norm >= openMin && norm < closeMin;
  }
  // Overnight window (e.g. 06:00 – 00:30)
  return norm >= openMin || norm < closeMin;
}

/**
 * Returns trips from a line's customTrips that are actively in transit at clockMinutes,
 * shifting departure/arrival times by delayMinutes (modulo 1440) for overnight safety.
 */
export function getActiveScheduledTrips(
  line: TransitLine,
  clockMinutes: number
): Array<{
  tripId: string;
  label: string;
  serviceTier?: TrainServiceTier;
  delayMinutes: number;
  departTime: string;
  arriveTime: string;
  effectiveDepartTime: string;
  effectiveArriveTime: string;
  goingForward: boolean;
  u: number;
  phase?: 'origin-hold' | 'enroute' | 'terminus-hold';
  holdOrderMin?: number;
}> {
  const trips = line.customTrips;
  if (!trips || trips.length === 0) return [];
  const norm = ((clockMinutes % 1440) + 1440) % 1440;
  const active: Array<{
    tripId: string;
    label: string;
    serviceTier?: TrainServiceTier;
    delayMinutes: number;
    departTime: string;
    arriveTime: string;
    effectiveDepartTime: string;
    effectiveArriveTime: string;
    goingForward: boolean;
    u: number;
    phase?: 'origin-hold' | 'enroute' | 'terminus-hold';
    holdOrderMin?: number;
  }> = [];

  const isTrain = line.mode === 'train';
  const preWindowMin = isTrain ? 20 : 0;
  const postWindowMin = isTrain ? 20 : 0;

  // Built destination ID for partial-route TTS test drive (PATCH 45B)
  const { destinationId: lastBuiltId } = getLineTerminusIds(line);

  for (const tr of trips) {
    const baseD = parseHHMMToMinutes(tr.departTime);
    let baseA = parseHHMMToMinutes(tr.arriveTime);
    if (baseD === null || baseA === null) continue;

    // Test drive: if the last built station has a TTS time earlier/different than arriveTime, follow TTS!
    if (isTrain && lastBuiltId && tr.stationTimes?.[lastBuiltId]) {
      const m = tr.stationTimes[lastBuiltId];
      const ttsEnd = parseHHMMToMinutes(m.arr ?? m.dep ?? '');
      if (ttsEnd !== null) {
        baseA = ttsEnd;
      }
    }

    const duration = baseA >= baseD ? baseA - baseD : baseA + 1440 - baseD;
    if (duration <= 0) continue;

    const delay = Math.max(0, Math.round(tr.delayMinutes ?? 0));
    const dMin = (baseD + delay) % 1440;
    const aMin = (dMin + duration) % 1440;
    // Signed elapsed minutes relative to effective departure in [-720, +720]
    let elapsed = norm - dMin;
    while (elapsed < -720) elapsed += 1440;
    while (elapsed > 720) elapsed -= 1440;

    if (elapsed >= -preWindowMin && elapsed <= duration + postWindowMin) {
      const goingForward = (tr.direction ?? 'outbound') !== 'return';
      let frac = 0;
      let phase: 'origin-hold' | 'enroute' | 'terminus-hold' = 'enroute';
      let holdOrderMin = 0;
      if (elapsed < 0) {
        frac = 0;
        phase = 'origin-hold';
        holdOrderMin = Math.abs(elapsed); // smaller = departing sooner (front of queue)
      } else if (elapsed > duration) {
        frac = 1;
        phase = 'terminus-hold';
        holdOrderMin = postWindowMin - (elapsed - duration); // smaller = despawning sooner (front of queue)
      } else {
        frac = Math.max(0, Math.min(1, elapsed / duration));
        phase = 'enroute';
      }
      active.push({
        tripId: tr.id,
        label: tr.label || '',
        serviceTier: tr.serviceTier,
        delayMinutes: delay,
        departTime: tr.departTime,
        arriveTime: tr.arriveTime,
        effectiveDepartTime: formatClockHHMM(dMin),
        effectiveArriveTime: formatClockHHMM(aMin),
        goingForward,
        u: goingForward ? frac : 1 - frac,
        phase,
        holdOrderMin,
      });
    }
  }
  return active;
}

export function getLineTerminusIds(line: TransitLine): {
  originId: string | null;
  destinationId: string | null;
} {
  if (line.segments.length === 0) {
    return { originId: null, destinationId: null };
  }
  const ids: string[] = [line.segments[0].fromStationId];
  for (const seg of line.segments) {
    if (seg.toStationId !== seg.fromStationId) {
      ids.push(seg.toStationId);
    }
  }
  return {
    originId: ids[0] ?? null,
    destinationId: ids[ids.length - 1] ?? null,
  };
}

export interface ActiveLineSpan {
  /** Index of the first open station in orderedStationIds (or -1 if line cannot operate) */
  startIdx: number;
  /** Index of the last open station in orderedStationIds (or -1 if line cannot operate) */
  endIdx: number;
  /** True when at least 2 stations remain between effective open termini */
  canOperate: boolean;
  /** True when one or more stations at the origin end are closed */
  trimmedOrigin: boolean;
  /** True when one or more stations at the destination end are closed */
  trimmedDest: boolean;
  /** First open station ID (effective origin) */
  effectiveOriginId: string | null;
  /** Last open station ID (effective destination) */
  effectiveDestId: string | null;
}

/**
 * Computes the active operating span of a line after trimming closed station(s)
 * from the origin and/or destination ends. Closed intermediate stations do NOT
 * trim or close the active span.
 */
export function getActiveLineSpan(
  line: TransitLine,
  stations: Record<string, Pick<Station, 'serviceStatus' | 'openTime' | 'closeTime'>>,
  clockMinutes: number
): ActiveLineSpan {
  if (line.segments.length === 0) {
    return {
      startIdx: -1,
      endIdx: -1,
      canOperate: false,
      trimmedOrigin: false,
      trimmedDest: false,
      effectiveOriginId: null,
      effectiveDestId: null,
    };
  }
  const ids: string[] = [line.segments[0].fromStationId];
  for (const seg of line.segments) {
    if (seg.toStationId !== seg.fromStationId) {
      ids.push(seg.toStationId);
    }
  }
  const isOpen = (sid: string) =>
    !stations[sid] || isStationOpenAt(stations[sid], clockMinutes);

  let startIdx = 0;
  while (startIdx < ids.length && !isOpen(ids[startIdx])) {
    startIdx++;
  }
  let endIdx = ids.length - 1;
  while (endIdx >= startIdx && !isOpen(ids[endIdx])) {
    endIdx--;
  }

  const trimmedOrigin = startIdx > 0;
  const trimmedDest = endIdx < ids.length - 1 && endIdx >= 0;
  const canOperate = endIdx > startIdx;

  return {
    startIdx: canOperate ? startIdx : -1,
    endIdx: canOperate ? endIdx : -1,
    canOperate,
    trimmedOrigin,
    trimmedDest,
    effectiveOriginId: canOperate ? ids[startIdx] : null,
    effectiveDestId: canOperate ? ids[endIdx] : null,
  };
}

/**
 * Returns true only when the line cannot operate at all (fewer than 2 stations
 * remain in the open span after trimming closed termini).
 */
export function isLineClosedByTerminus(
  line: TransitLine,
  stations: Record<string, Pick<Station, 'serviceStatus' | 'openTime' | 'closeTime'>>,
  clockMinutes: number
): boolean {
  if (line.segments.length === 0) return false;
  return !getActiveLineSpan(line, stations, clockMinutes).canOperate;
}

export type ServicePeriod = 'peak' | 'off-peak' | 'late' | 'closed';

export function isServiceOperating(
  profile: TimetableProfile,
  clockMinutes: number
): boolean {
  const norm = ((clockMinutes % 1440) + 1440) % 1440;
  const last = profile.lastDepartureMin;
  // Handle schedules ending right after midnight (e.g. 24:02 = 1442)
  if (last > 1440) {
    return norm >= profile.firstDepartureMin || norm <= last - 1440;
  }
  if (last === 1440) {
    return norm >= profile.firstDepartureMin || norm === 0;
  }
  return norm >= profile.firstDepartureMin && norm <= last;
}

/**
 * Checks whether clockMinutes falls inside the post-closing "tail window" where the
 * final train(s) departed origin at or before lastDepartureMin and are still en route
 * to the opposite terminus (e.g. Sukhumvit 00:00 → ~01:20).
 */
export function getTailWindowState(
  profile: TimetableProfile,
  clockMinutes: number,
  totalTravelMin: number
): { inTail: boolean; elapsedMin: number; progress: number } {
  const travel = Math.max(0, totalTravelMin);
  if (travel <= 0) {
    return { inTail: false, elapsedMin: 0, progress: 1 };
  }
  const norm = ((clockMinutes % 1440) + 1440) % 1440;
  const lastMod = ((profile.lastDepartureMin % 1440) + 1440) % 1440;
  const elapsed = (norm - lastMod + 1440) % 1440;
  if (elapsed > 0 && elapsed <= travel) {
    return { inTail: true, elapsedMin: elapsed, progress: elapsed / travel };
  }
  return { inTail: false, elapsedMin: elapsed, progress: 1 };
}

/**
 * Exact cumulative distance fraction (0..1) of each station along the active span,
 * shared between TransitMap (dwell pauses / follow card) and DepartureBoardModal (exact ETA).
 */
export function computeStationFracs(
  line: TransitLine,
  stations: Record<string, { coordinates: [number, number] }>,
  startIdx = 0,
  endIdx?: number
): number[] {
  const realSegs = line.segments.filter((s) => s.fromStationId !== s.toStationId);
  const sliced =
    endIdx !== undefined ? realSegs.slice(startIdx, endIdx) : realSegs.slice(startIdx);
  if (sliced.length === 0) return [0];

  const cum: number[] = [0];
  let total = 0;
  sliced.forEach((seg) => {
    const fromSt = stations[seg.fromStationId];
    const toSt = stations[seg.toStationId];
    if (!fromSt || !toSt) {
      cum.push(total);
      return;
    }
    const pts: [number, number][] = [fromSt.coordinates, ...seg.waypoints, toSt.coordinates];
    total += polylineDistanceKm(pts);
    cum.push(total);
  });

  if (total <= 0) {
    return cum.map((_, i) => i / Math.max(1, cum.length - 1));
  }
  return cum.map((d) => d / total);
}

/**
 * Single source of truth for non-scheduled live vehicle phase on the 2-way loop [0, 2).
 * [0, 1] = outbound (origin → destination); (1, 2) = return (destination → origin).
 */
export function computeLiveVehiclePhase(
  clockMinutes: number,
  firstDepartureMin: number,
  totalTravelMin: number,
  vehicleIndex: number,
  vehicleCount: number
): { phase: number; goingForward: boolean; rawU: number } {
  const travel = Math.max(1, totalTravelMin);
  const count = Math.max(1, vehicleCount);
  const elapsedMin = (((clockMinutes - firstDepartureMin) % 1440) + 1440) % 1440;
  const phase = (elapsedMin / travel + (vehicleIndex * 2) / count) % 2;
  const goingForward = phase <= 1;
  const rawU = goingForward ? phase : 2 - phase;
  return { phase, goingForward, rawU };
}

export interface ActiveLoopVehicle {
  i: number;
  goingForward: boolean;
  rawU: number;
  phase: number;
  legStartElapsed: number;
  isLastTrain: boolean;
}

/**
 * Computes the EXACT set of live non-scheduled vehicles currently on the track
 * using Rolling Closure (real BTS/MRT operations):
 * - Any leg whose origin departure (legStartElapsed) is in [0, serviceSpan] keeps
 *   running smoothly all the way to its terminus — even after midnight!
 * - Legs that would depart after lastDepartureMin never spawn (back to Depot).
 * - Flags `isLastTrain = true` when no subsequent departure in that direction exists.
 */
export function computeActiveLoopVehicles(
  clockMinutes: number,
  profile: TimetableProfile,
  totalTravelMin: number,
  vehicleCount: number,
  isLoop = false
): ActiveLoopVehicle[] {
  const travel = Math.max(1, totalTravelMin);
  const count = Math.max(0, vehicleCount);
  if (count <= 0) return [];

  const firstDep = profile.firstDepartureMin;
  const lastDep = profile.lastDepartureMin;
  const serviceSpan =
    lastDep >= firstDep ? lastDep - firstDep : lastDep + 1440 - firstDep;
  const elapsed = (((clockMinutes - firstDep) % 1440) + 1440) % 1440;
  const out: ActiveLoopVehicle[] = [];

  if (isLoop) {
    // True continuous loop service (e.g., MRT Blue Line / Circle Line):
    // Even indices run forward/clockwise (0→1→0); odd indices run reverse/counter-clockwise (1→0→1).
    const perDir = Math.max(1, Math.ceil(count / 2));
    const headway = travel / perDir;
    for (let i = 0; i < count; i++) {
      const goingForward = i % 2 === 0;
      const dirSlot = Math.floor(i / 2);
      const dirCount = goingForward ? Math.ceil(count / 2) : Math.floor(count / 2);
      const offset = dirSlot / Math.max(1, dirCount);
      const phase = (elapsed / travel + offset) % 1;
      const legProgressMin = phase * travel;
      const legStartElapsed = elapsed - legProgressMin;

      if (legStartElapsed < -0.001 || legStartElapsed > serviceSpan + 0.001) {
        continue;
      }

      const rawU = goingForward ? phase : 1 - phase;
      const isLastTrain = legStartElapsed + headway > serviceSpan + 0.001;
      out.push({
        i,
        goingForward,
        rawU,
        phase: goingForward ? phase : 1 + phase,
        legStartElapsed,
        isLastTrain,
      });
    }
    return out;
  }

  const headway = (2 * travel) / count;
  for (let i = 0; i < count; i++) {
    const rawPhase = elapsed / travel + (i * 2) / count;
    const phase = rawPhase % 2;
    const goingForward = phase <= 1;
    const legProgressMin = (goingForward ? phase : phase - 1) * travel;
    const legStartElapsed = elapsed - legProgressMin;

    // Not yet departed for the day, or leg would have started after lastDepartureMin
    if (legStartElapsed < -0.001 || legStartElapsed > serviceSpan + 0.001) {
      continue;
    }

    const rawU = goingForward ? phase : 2 - phase;
    const isLastTrain = legStartElapsed + headway > serviceSpan + 0.001;
    out.push({
      i,
      goingForward,
      rawU,
      phase,
      legStartElapsed,
      isLastTrain,
    });
  }

  return out;
}

export function getServicePeriod(
  profile: TimetableProfile,
  clockMinutes: number,
  dayType: DayType = 'weekday'
): ServicePeriod {
  if (dayType === 'weekend' && !profile.operatesWeekend) return 'closed';
  if (!isServiceOperating(profile, clockMinutes)) return 'closed';

  const norm = ((clockMinutes % 1440) + 1440) % 1440;
  if (dayType === 'weekday') {
    for (const w of profile.peakWindows) {
      if (norm >= w.startMin && norm < w.endMin) return 'peak';
    }
  }
  if (norm >= profile.lateStartMin || norm < profile.firstDepartureMin) {
    return 'late';
  }
  return 'off-peak';
}

export function getActiveHeadway(
  profile: TimetableProfile,
  clockMinutes: number,
  dayType: DayType = 'weekday'
): number {
  const period = getServicePeriod(profile, clockMinutes, dayType);
  if (period === 'closed') return profile.offPeakHeadwayMin;
  if (dayType === 'weekend') {
    return period === 'late'
      ? Math.max(profile.weekendHeadwayMin, profile.lateHeadwayMin)
      : profile.weekendHeadwayMin;
  }
  if (period === 'peak') return profile.peakHeadwayMin;
  if (period === 'late') return profile.lateHeadwayMin;
  return profile.offPeakHeadwayMin;
}

export interface HourlyDepartureGroup {
  hour: number; // 0..23
  minutes: Array<{
    minuteOfDay: number; // exact total min (can be >= 1440 for 00:xx)
    mm: string; // "00", "04", ...
    period: Exclude<ServicePeriod, 'closed'>;
  }>;
}

export interface GeneratedLineTimetable {
  profile: TimetableProfile;
  dayType: DayType;
  stationOffsetMin: number;
  firstDeparture: string;
  lastDeparture: string;
  totalTrips: number;
  groups: HourlyDepartureGroup[];
  allDepartureMinutes: number[];
}

export interface DwellInterval {
  arrFrac: number;
  depFrac: number;
  distFrac: number;
}

/**
 * Resolves effective dwell time (in minutes) for a station on a line.
 * Termini and pass-through/skipped stations always have 0 dwell.
 */
export function getEffectiveStationDwellMin(
  station: Station | undefined,
  line: TransitLine,
  isTerminus: boolean,
  isSkipped: boolean,
  _profile?: TimetableProfile
): number {
  if (!station || isTerminus || isSkipped) return 0;
  const perLine = station.dwellMinutesByLine?.[line.id];
  if (perLine !== undefined && Number.isFinite(perLine)) {
    return Math.max(0, perLine);
  }
  if (station.dwellMinutes !== undefined && Number.isFinite(station.dwellMinutes)) {
    return Math.max(0, station.dwellMinutes);
  }
  return line.mode === 'train' ? 2 : 1;
}

/**
 * Builds normalized [arrFrac, depFrac] dwell intervals in time-fraction space [0..1]
 * mapped to each station's exact distance fraction on the polyline.
 * Returns null when no intermediate stopping station has custom dwellMinutes > 0
 * (and mode !== 'train'), letting standard metro lines use smooth visual end-pads.
 */
export function buildDwellIntervals(
  stationFracs: number[],
  skippedFlags: boolean[],
  dwellMins: number[],
  totalTravelMin: number,
  useRealDwell: boolean
): DwellInterval[] | null {
  if (!useRealDwell || stationFracs.length < 2) return null;
  const n = stationFracs.length;
  const totalDwell = dwellMins.reduce((acc, m, idx) => {
    if (idx === 0 || idx === n - 1 || skippedFlags[idx]) return acc;
    return acc + Math.max(0, m);
  }, 0);
  if (totalDwell <= 0.01) return null;

  const totalT = Math.max(totalTravelMin, totalDwell + 1);
  const runTotalT = Math.max(0.5, totalT - totalDwell);
  const distTotal = Math.max(1e-6, stationFracs[n - 1] - stationFracs[0]);

  const intervals: DwellInterval[] = [];
  let cursorT = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const segDist = Math.max(0, stationFracs[i] - stationFracs[i - 1]);
      cursorT += (segDist / distTotal) * runTotalT;
    }
    const isSkippedMid = i > 0 && i < n - 1 && Boolean(skippedFlags[i]);
    const dwell =
      i > 0 && i < n - 1 && !isSkippedMid ? Math.max(0, dwellMins[i] ?? 0) : 0;
    const arrFrac = Math.min(1, cursorT / totalT);
    cursorT += dwell;
    const depFrac = Math.min(1, cursorT / totalT);
    // PATCH 40D: Omit pass-through/skipped stations from dwell intervals so smoothstep
    // NEVER brakes to 0 km/h over a station the train is supposed to pass straight through!
    if (!isSkippedMid) {
      intervals.push({ arrFrac, depFrac, distFrac: stationFracs[i] });
    }
  }
  // Ensure exact endpoints
  if (intervals.length >= 2) {
    intervals[0].arrFrac = 0;
    intervals[intervals.length - 1].depFrac = 1;
  }
  return intervals;
}

/**
 * Maps a normalized elapsed time fraction `timeU` [0..1] to polyline distance fraction `u` [0..1],
 * holding the vehicle still at every stopping station for its exact dwell interval while cruising
 * smoothly across skipped/pass-through stations.
 */
export function mapTimeFracToDistFrac(
  timeU: number,
  intervals: DwellInterval[]
): number {
  const n = intervals.length;
  if (n < 2) return timeU;
  const t = Math.max(0, Math.min(1, timeU));
  for (let i = 0; i < n; i++) {
    const iv = intervals[i];
    if (t >= iv.arrFrac && t <= iv.depFrac && iv.depFrac > iv.arrFrac) {
      return iv.distFrac;
    }
    if (i < n - 1) {
      const next = intervals[i + 1];
      if (t >= iv.depFrac && t <= next.arrFrac) {
        const span = next.arrFrac - iv.depFrac;
        if (span <= 1e-6) return iv.distFrac;
        const inner = Math.max(0, Math.min(1, (t - iv.depFrac) / span));
        const eased = inner * inner * (3 - 2 * inner);
        return iv.distFrac + eased * (next.distFrac - iv.distFrac);
      }
    }
  }
  return t <= 0 ? intervals[0].distFrac : intervals[n - 1].distFrac;
}

/**
 * Computes approximate travel offset (in minutes) from the chosen origin terminus
 * to `targetStationId`, accounting for mode speed + per-station dwell time.
 */
export function computeStationOffsetMin(
  line: TransitLine,
  stations: Record<string, Station>,
  orderedStationIds: string[],
  targetStationId: string,
  profile: TimetableProfile,
  targetIdxOverride?: number
): number {
  const targetIdx =
    targetIdxOverride !== undefined
      ? targetIdxOverride
      : orderedStationIds.indexOf(targetStationId);
  if (targetIdx <= 0) return 0;

  const speedKmh = MODE_META[line.mode].defaultSpeedKmh;
  const skippedSet = new Set(line.skippedStationIds ?? []);
  let totalMin = 0;

  for (let i = 0; i < targetIdx; i++) {
    const aId = orderedStationIds[i];
    const bId = orderedStationIds[i + 1];
    const aSt = stations[aId];
    const bSt = stations[bId];
    if (!aSt || !bSt) continue;

    // Match segment in either direction (supports outbound & reverse)
    const seg = line.segments.find(
      (s) =>
        (s.fromStationId === aId && s.toStationId === bId) ||
        (s.fromStationId === bId && s.toStationId === aId)
    );
    const coords = seg
      ? seg.fromStationId === aId
        ? [aSt.coordinates, ...seg.waypoints, bSt.coordinates]
        : [aSt.coordinates, ...[...seg.waypoints].reverse(), bSt.coordinates]
      : [aSt.coordinates, bSt.coordinates];

    const segKm = polylineDistanceKm(coords);
    const runMin = (segKm / speedKmh) * 60;
    const dwellMin =
      i > 0
        ? getEffectiveStationDwellMin(
            aSt,
            line,
            false,
            skippedSet.has(aId),
            profile
          )
        : 0;
    totalMin += runMin + dwellMin;
  }

  return Math.round(totalMin);
}

/**
 * Exact end-to-end travel duration (in minutes) along `orderedStationIds`,
 * immune to duplicate/self-intersecting station IDs (e.g. MRT Blue Line at Tha Phra).
 */
export function computeTotalLineTravelMin(
  line: TransitLine,
  stations: Record<string, Station>,
  orderedStationIds: string[],
  profile: TimetableProfile
): number {
  if (orderedStationIds.length < 2) return 1;
  const lastIdx = orderedStationIds.length - 1;
  return Math.max(
    1,
    computeStationOffsetMin(
      line,
      stations,
      orderedStationIds,
      orderedStationIds[lastIdx],
      profile,
      lastIdx
    )
  );
}

/**
 * Generates a realistic hour-by-hour chronological departure timetable
 * for a line and station, respecting operating hours and peak/off-peak headways.
 */
export function generateLineTimetable(
  line: TransitLine,
  stations: Record<string, Station>,
  dayType: DayType = 'weekday',
  stationOffsetMin = 0
): GeneratedLineTimetable {
  const profile = resolveTimetableProfile(line);
  void stations; // kept for future per-segment tuning

  if (dayType === 'weekend' && !profile.operatesWeekend) {
    return {
      profile,
      dayType,
      stationOffsetMin,
      firstDeparture: '—',
      lastDeparture: '—',
      totalTrips: 0,
      groups: [],
      allDepartureMinutes: [],
    };
  }

  const departures: Array<{ min: number; period: Exclude<ServicePeriod, 'closed'> }> = [];
  let cursor = profile.firstDepartureMin;
  let guard = 0;

  while (cursor <= profile.lastDepartureMin && guard < 1500) {
    guard++;
    const period = getServicePeriod(profile, cursor, dayType);
    const activePeriod: Exclude<ServicePeriod, 'closed'> =
      period === 'closed' ? 'off-peak' : period;
    departures.push({ min: Math.round(cursor + stationOffsetMin), period: activePeriod });
    const headway = getActiveHeadway(profile, cursor, dayType);
    cursor += Math.max(2, headway);
  }

  const byHour = new Map<number, HourlyDepartureGroup>();
  for (const dep of departures) {
    const norm = ((dep.min % 1440) + 1440) % 1440;
    const hour = Math.floor(norm / 60);
    const mm = String(norm % 60).padStart(2, '0');
    let group = byHour.get(hour);
    if (!group) {
      group = { hour, minutes: [] };
      byHour.set(hour, group);
    }
    group.minutes.push({ minuteOfDay: dep.min, mm, period: dep.period });
  }

  // Sort hours starting from service start hour (wrapping 00:xx to end)
  const startHour = Math.floor(profile.firstDepartureMin / 60);
  const groups = Array.from(byHour.values()).sort((a, b) => {
    const aKey = a.hour < startHour ? a.hour + 24 : a.hour;
    const bKey = b.hour < startHour ? b.hour + 24 : b.hour;
    return aKey - bKey;
  });

  const firstMin = departures[0]?.min;
  const lastMin = departures[departures.length - 1]?.min;

  return {
    profile,
    dayType,
    stationOffsetMin,
    firstDeparture: firstMin !== undefined ? formatClockHHMM(firstMin) : '—',
    lastDeparture: lastMin !== undefined ? formatClockHHMM(lastMin) : '—',
    totalTrips: departures.length,
    groups,
    allDepartureMinutes: departures.map((d) => d.min),
  };
}

/**
 * Estimates upcoming departure times (HH:MM) from a station using the line's
 * realistic timetable profile (peak/off-peak/operating hours) and current 24h sim clock.
 */
export function computeNextDepartures(
  line: TransitLine,
  _routeDistanceKm: number,
  clockMinutes: number,
  count = 3,
  dayType: DayType = 'weekday',
  stationOffsetMin = 0
): {
  times: string[];
  status: ServicePeriod;
  headwayMin: number;
  firstDeparture: string;
  lastDeparture: string;
} {
  const profile = resolveTimetableProfile(line);
  const roundedOffset = Math.max(0, Math.round(stationOffsetMin));
  // Evaluate service operating hours relative to the origin departure time so
  // past-midnight trains still en route downstream remain bookable/visible as Last Service
  const originClock = clockMinutes - roundedOffset;
  const status = getServicePeriod(profile, originClock, dayType);
  const firstDeparture = formatClockHHMM(profile.firstDepartureMin + roundedOffset);
  const lastDeparture = formatClockHHMM(profile.lastDepartureMin + roundedOffset);

  if (status === 'closed') {
    return { times: [], status, headwayMin: 0, firstDeparture, lastDeparture };
  }

  const headway = getActiveHeadway(profile, originClock, dayType);
  const out: string[] = [];
  const originCursor = Math.ceil(originClock / headway) * headway;

  for (let i = 0; i < count; i++) {
    const origT = originCursor + i * headway;
    if (isServiceOperating(profile, origT)) {
      out.push(formatClockHHMM(origT + roundedOffset));
    }
  }

  return { times: out, status, headwayMin: headway, firstDeparture, lastDeparture };
}
