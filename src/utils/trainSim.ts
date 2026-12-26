import type { ScheduledTrip } from '../types/transit';

export type TrainEventKind =
  | 'crossing'
  | 'signal'
  | 'speed'
  | 'boarding'
  | 'fault'
  | 'recovery';

export interface TrainStationVariance {
  /** Arrival offset in minutes relative to scheduled time (<0 early, 0 on time, >0 delayed) */
  arrDeltaMin: number;
  /** Departure offset in minutes (early trains wait until scheduled departure, so >= 0) */
  depDeltaMin: number;
  /** Optional short event label in Thai */
  eventLabelTh?: string;
  /** Optional short event label in English */
  eventLabelEn?: string;
  eventKind?: TrainEventKind;
}

/** Deterministic 32-bit FNV-1a hash returning [0, 1) */
function seededRand(seedStr: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

function seededInt(seedStr: string, min: number, max: number): number {
  return min + Math.floor(seededRand(seedStr) * (max - min + 1));
}

/**
 * Computes deterministic, consistent per-station arrival/departure variance
 * (early / on-time / delayed + realistic railway events) for a scheduled train trip.
 *
 * Rules:
 * - Zero flickering: keyed purely by trip ID, dayOfWeek, simSeed, and station index.
 * - Early arrival rule: train can arrive early (< 0 min), then waits until scheduled departure (depDelta >= 0).
 * - Delay carry-over: delays propagate forward, with occasional recovery on clear stretches or long dwells.
 */
export function computeTrainTripVariance(
  trip: Pick<ScheduledTrip, 'id' | 'delayMinutes'>,
  orderedIds: string[],
  dayOfWeek: number,
  simSeed: number,
  enabled: boolean
): TrainStationVariance[] {
  const baseDelay = Math.max(0, Math.round(trip.delayMinutes ?? 0));
  if (!enabled || orderedIds.length === 0) {
    return orderedIds.map((_, idx) => ({
      arrDeltaMin: idx === 0 ? 0 : baseDelay,
      depDeltaMin: idx === orderedIds.length - 1 ? 0 : baseDelay,
    }));
  }

  const keyBase = `${trip.id}|d${dayOfWeek}|s${simSeed}`;
  const out: TrainStationVariance[] = [];

  // Origin departure variance: almost always on time (94%+), rarely 1-3 min late
  const origRoll = seededRand(`${keyBase}|orig`);
  let runningDelta = baseDelay;
  if (origRoll > 0.94) {
    runningDelta += seededInt(`${keyBase}|origM`, 1, 3);
  }

  for (let idx = 0; idx < orderedIds.length; idx++) {
    const isOrigin = idx === 0;
    const isDest = idx === orderedIds.length - 1;
    const stKey = `${keyBase}|i${idx}|${orderedIds[idx]}`;

    if (isOrigin) {
      out.push({
        arrDeltaMin: 0,
        depDeltaMin: runningDelta,
        ...(runningDelta > baseDelay
          ? {
              eventLabelTh: 'รอสัญญาณ',
              eventLabelEn: 'Signal',
              eventKind: 'signal' as const,
            }
          : {}),
      });
      continue;
    }

    const r = seededRand(`${stKey}|ev`);
    let arrDelta = runningDelta;
    let eventLabelTh: string | undefined;
    let eventLabelEn: string | undefined;
    let eventKind: TrainEventKind | undefined;

    // PATCH 45A: Keep railway events genuinely rare (~6% total) with fast recovery & short labels
    if (r < 0.005) {
      const add = seededInt(`${stKey}|f`, 6, 12);
      arrDelta += add;
      eventLabelTh = 'ขัดข้อง';
      eventLabelEn = 'Fault';
      eventKind = 'fault';
    } else if (r < 0.022) {
      const add = seededInt(`${stKey}|c`, 3, 7);
      arrDelta += add;
      eventLabelTh = 'รอหลีก';
      eventLabelEn = 'Crossing';
      eventKind = 'crossing';
    } else if (r < 0.036) {
      const add = seededInt(`${stKey}|sp`, 2, 5);
      arrDelta += add;
      eventLabelTh = 'ลดความเร็ว';
      eventLabelEn = 'Slow zone';
      eventKind = 'speed';
    } else if (r < 0.052) {
      const add = seededInt(`${stKey}|sg`, 1, 4);
      arrDelta += add;
      eventLabelTh = 'รอสัญญาณ';
      eventLabelEn = 'Signal';
      eventKind = 'signal';
    } else if (!isDest && r < 0.062) {
      const add = seededInt(`${stKey}|bd`, 1, 3);
      arrDelta += add;
      eventLabelTh = 'จอดนาน';
      eventLabelEn = 'Hold';
      eventKind = 'boarding';
    } else if (runningDelta > baseDelay && r > 0.35) {
      // Prioritize resolving simulated delays quickly without erasing explicit user baseDelay
      const rec = seededInt(`${stKey}|rc`, 2, Math.max(2, Math.min(5, runningDelta - baseDelay)));
      const nextDelta = Math.max(baseDelay, runningDelta - rec);
      if (nextDelta < runningDelta) {
        eventLabelTh = 'คืนเวลา';
        eventLabelEn = 'Recovered';
        eventKind = 'recovery';
      }
      arrDelta = nextDelta;
    } else if (runningDelta === 0 && r > 0.94) {
      // Occasional slight early arrival (-1 to -2 min)
      arrDelta = -seededInt(`${stKey}|er`, 1, 2);
    }

    // Early arrival waits until scheduled departure (never leaves early!)
    const depDelta = isDest ? arrDelta : Math.max(0, arrDelta);

    // Extra fast recovery when carrying delay past stops
    if (!isDest && depDelta >= baseDelay + 3) {
      runningDelta = Math.max(baseDelay, depDelta - 1);
    } else {
      runningDelta = depDelta;
    }

    out.push({
      arrDeltaMin: arrDelta,
      depDeltaMin: depDelta,
      eventLabelTh,
      eventLabelEn,
      eventKind,
    });
  }

  return out;
}

/** 3-tier TTS variance tone: <=0 green (early/on-time), 1..10 amber (minor delay), >10 red (major delay) */
export function getVarianceTone(deltaMin: number): 'early' | 'warn' | 'late' {
  if (deltaMin <= 0) return 'early';
  if (deltaMin <= 10) return 'warn';
  return 'late';
}

export function formatDeltaLabel(deltaMin: number, lang: 'th' | 'en'): string {
  if (deltaMin < 0) {
    return lang === 'th' ? `${deltaMin} นาที` : `${deltaMin} min`;
  }
  if (deltaMin > 0) {
    return lang === 'th' ? `+${deltaMin} นาที` : `+${deltaMin} min`;
  }
  return lang === 'th' ? 'ตรงเวลา' : 'On time';
}

export interface ResolvedStopTime {
  schedArrMin: number;
  schedDepMin: number;
  manualArr?: string;
  manualDep?: string;
}

function parseHHMM(raw?: string): number | null {
  if (!raw) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/** Unwraps HH:MM minutes forward relative to a reference continuous minute value */
function unwrapNear(modMin: number, refContMin: number): number {
  let v = modMin;
  while (v - refContMin > 720) v -= 1440;
  while (refContMin - v > 720) v += 1440;
  return v;
}

/**
 * Resolves scheduled arrival/departure times along a trip's ordered stations.
 * Any pass-through (or unedited intermediate) station lying between edited anchor stops
 * is smoothly interpolated so passing times stay aligned with edited stopping times (PATCH 44B).
 */
export function computeResolvedTripSchedule(
  orderedIds: string[],
  rawOffsets: number[],
  dwellMins: number[],
  originSchedMin: number,
  manualTimes: Record<string, { arr?: string; dep?: string }> | undefined,
  skippedSet: Set<string>
): ResolvedStopTime[] {
  const n = orderedIds.length;
  if (n === 0) return [];

  const arrCont: (number | null)[] = new Array(n).fill(null);
  const depCont: (number | null)[] = new Array(n).fill(null);

  // Place explicit anchors (origin, terminus, and any station with manual times)
  let lastRef = originSchedMin;
  for (let i = 0; i < n; i++) {
    const sid = orderedIds[i];
    const isOrigin = i === 0;
    const isDest = i === n - 1;
    const isPass = skippedSet.has(sid);
    const manual = manualTimes?.[sid];
    const autoArr = originSchedMin + (rawOffsets[i] ?? 0);
    const autoDep = autoArr + (isPass || isDest ? 0 : dwellMins[i] ?? 0);

    const mArr = parseHHMM(manual?.arr);
    const mDep = parseHHMM(manual?.dep);

    if (isOrigin) {
      const depVal = mDep !== null ? unwrapNear(mDep, autoDep) : autoDep;
      arrCont[i] = depVal;
      depCont[i] = depVal;
      lastRef = depVal;
    } else if (isDest) {
      const arrVal = mArr !== null ? unwrapNear(mArr, Math.max(lastRef, autoArr)) : autoArr;
      arrCont[i] = arrVal;
      depCont[i] = arrVal;
      lastRef = arrVal;
    } else if (mArr !== null || mDep !== null) {
      const ref = Math.max(lastRef, autoArr);
      const aVal =
        mArr !== null
          ? unwrapNear(mArr, ref)
          : mDep !== null
            ? unwrapNear(mDep, ref) - (isPass ? 0 : dwellMins[i] ?? 0)
            : autoArr;
      const dVal = isPass
        ? aVal
        : mDep !== null
          ? unwrapNear(mDep, aVal)
          : aVal + (dwellMins[i] ?? 0);
      arrCont[i] = aVal;
      depCont[i] = dVal;
      lastRef = dVal;
    }
  }

  // Collect sorted anchor indices
  const anchors: number[] = [];
  for (let i = 0; i < n; i++) {
    if (arrCont[i] !== null && depCont[i] !== null) {
      anchors.push(i);
    }
  }

  // Interpolate every non-anchor station (especially pass-through stations) between adjacent anchors
  for (let a = 0; a < anchors.length - 1; a++) {
    const leftIdx = anchors[a];
    const rightIdx = anchors[a + 1];
    if (rightIdx - leftIdx <= 1) continue;

    const leftDep = depCont[leftIdx]!;
    const rightArr = arrCont[rightIdx]!;
    const leftOff = rawOffsets[leftIdx] ?? leftIdx;
    const rightOff = rawOffsets[rightIdx] ?? rightIdx;
    const offSpan = rightOff - leftOff;
    const idxSpan = rightIdx - leftIdx;

    for (let i = leftIdx + 1; i < rightIdx; i++) {
      const offI = rawOffsets[i] ?? i;
      const frac =
        offSpan > 0.001
          ? Math.max(0, Math.min(1, (offI - leftOff) / offSpan))
          : (i - leftIdx) / idxSpan;
      const interpArr = leftDep + (rightArr - leftDep) * frac;
      const isPass = skippedSet.has(orderedIds[i]);
      arrCont[i] = interpArr;
      depCont[i] = isPass ? interpArr : interpArr + (dwellMins[i] ?? 0);
    }
  }

  return orderedIds.map((sid, i) => {
    const manual = manualTimes?.[sid];
    const arrVal = arrCont[i] ?? originSchedMin + (rawOffsets[i] ?? 0);
    const depVal = depCont[i] ?? arrVal;
    return {
      schedArrMin: ((Math.round(arrVal) % 1440) + 1440) % 1440,
      schedDepMin: ((Math.round(depVal) % 1440) + 1440) % 1440,
      manualArr: manual?.arr,
      manualDep: manual?.dep,
    };
  });
}

export interface TrainEventNoteDetail {
  labelTh: string;
  labelEn: string;
  descTh: string;
  descEn: string;
}

const EVENT_NOTE_DETAILS: Record<TrainEventKind, TrainEventNoteDetail> = {
  crossing: {
    labelTh: 'รอหลีก',
    labelEn: 'Crossing',
    descTh: 'จอดรอหลีกขบวนรถสวนทางบนช่วงทางเดี่ยว',
    descEn: 'Holding at siding for opposing train on single track',
  },
  signal: {
    labelTh: 'รอสัญญาณ',
    labelEn: 'Signal',
    descTh: 'ชะลอหรือหยุดรอสัญญาณไฟเข้า/ออกจากสถานี',
    descEn: 'Waiting for signal clearance to proceed',
  },
  speed: {
    labelTh: 'ลดความเร็ว',
    labelEn: 'Slow zone',
    descTh: 'จำกัดความเร็วชั่วคราวตามสภาพทางหรือเขตซ่อมบำรุง',
    descEn: 'Temporary speed restriction along maintenance zone',
  },
  boarding: {
    labelTh: 'จอดนาน',
    labelEn: 'Hold',
    descTh: 'ใช้เวลารับ–ส่งผู้โดยสารและสัมภาระนานกว่าปกติ',
    descEn: 'Extended passenger and luggage boarding time',
  },
  fault: {
    labelTh: 'ขัดข้อง',
    labelEn: 'Fault',
    descTh: 'ตรวจสอบและแก้ไขระบบอาณัติสัญญาณหรือตัวรถชั่วคราว',
    descEn: 'Temporary signal or rolling-stock check and clearance',
  },
  recovery: {
    labelTh: 'คืนเวลา',
    labelEn: 'Recovered',
    descTh: 'ทางโล่ง ทำความเร็วชดเชยเวลาที่ล่าช้ากลับมาได้บางส่วน',
    descEn: 'Clear track enabled partial schedule recovery',
  },
};

export function getTrainEventNoteDetail(kind?: TrainEventKind): TrainEventNoteDetail | null {
  return kind ? EVENT_NOTE_DETAILS[kind] : null;
}

export interface LiveTrainPositionResult {
  /** Normalized progress along orderedIds [0..1] */
  dirU: number;
  /** Phase along the journey */
  phase: 'origin-hold' | 'enroute' | 'terminus-hold';
  /** Current station index reached/passed along orderedIds */
  currentIdx: number;
  /** Currently active known delay/early delta at this point in the journey */
  currentDeltaMin: number;
  /** True if currently dwelling at currentIdx */
  isDwelling: boolean;
}

/**
 * Single-source-of-truth mapping from smoothClockMin -> live train position [0..1]
 * using the exact same resolvedSchedule & tripVariance shown in TTS tables (PATCH 45F).
 */
export function resolveLiveTrainPosition(
  smoothClockMin: number,
  stationFracs: number[],
  resolvedSchedule: ResolvedStopTime[],
  variance: TrainStationVariance[],
  originSchedMin: number
): LiveTrainPositionResult | null {
  const n = resolvedSchedule.length;
  if (n < 2 || stationFracs.length !== n) return null;

  // Build continuous unwrapped actual arrival/departure minutes per station
  const actArr: number[] = [];
  const actDep: number[] = [];
  let prev = originSchedMin;
  for (let i = 0; i < n; i++) {
    const sv = variance[i];
    const sArr = resolvedSchedule[i].schedArrMin;
    const sDep = resolvedSchedule[i].schedDepMin;
    const baseArr = unwrapNear(sArr, prev);
    const baseDep = unwrapNear(sDep, baseArr);
    const a = baseArr + (sv?.arrDeltaMin ?? 0);
    const d = Math.max(a, baseDep + (sv?.depDeltaMin ?? 0));
    actArr.push(a);
    actDep.push(d);
    prev = d;
  }

  // Unwrap smoothClockMin near the trip midpoint so overnight trains match seamlessly
  const mid = (actDep[0] + actArr[n - 1]) / 2;
  const now = unwrapNear(((smoothClockMin % 1440) + 1440) % 1440, mid);

  if (now < actDep[0]) {
    return {
      dirU: 0,
      phase: 'origin-hold',
      currentIdx: 0,
      currentDeltaMin: variance[0]?.depDeltaMin ?? 0,
      isDwelling: true,
    };
  }
  if (now >= actArr[n - 1]) {
    return {
      dirU: 1,
      phase: 'terminus-hold',
      currentIdx: n - 1,
      currentDeltaMin: variance[n - 1]?.arrDeltaMin ?? 0,
      isDwelling: true,
    };
  }

  for (let i = 0; i < n - 1; i++) {
    // Dwelling at station i
    if (now >= actArr[i] && now <= actDep[i]) {
      return {
        dirU: stationFracs[i],
        phase: 'enroute',
        currentIdx: i,
        currentDeltaMin: variance[i]?.arrDeltaMin ?? 0,
        isDwelling: true,
      };
    }
    // Moving between station i (actDep[i]) and station i+1 (actArr[i+1])
    if (now > actDep[i] && now < actArr[i + 1]) {
      const span = Math.max(0.001, actArr[i + 1] - actDep[i]);
      const localT = Math.max(0, Math.min(1, (now - actDep[i]) / span));
      const f0 = stationFracs[i];
      const f1 = stationFracs[i + 1];
      return {
        dirU: f0 + (f1 - f0) * localT,
        phase: 'enroute',
        currentIdx: i,
        currentDeltaMin: variance[i]?.depDeltaMin ?? 0,
        isDwelling: false,
      };
    }
  }

  return {
    dirU: 1,
    phase: 'terminus-hold',
    currentIdx: n - 1,
    currentDeltaMin: variance[n - 1]?.arrDeltaMin ?? 0,
    isDwelling: true,
  };
}
