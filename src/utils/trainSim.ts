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

/**
 * Returns constant baseDelay variance per station (random events removed in PATCH 46A).
 */
export function computeTrainTripVariance(
  trip: Pick<ScheduledTrip, 'id' | 'delayMinutes'>,
  orderedIds: string[],
  _dayOfWeek: number,
  _simSeed: number,
  _enabled: boolean
): TrainStationVariance[] {
  // PATCH 46A: Random events removed in favor of smooth schedule-accurate pacing & anti-overtake waiting
  const baseDelay = Math.max(0, Math.round(trip.delayMinutes ?? 0));
  return orderedIds.map((_, idx) => ({
    arrDeltaMin: idx === 0 ? 0 : baseDelay,
    depDeltaMin: idx === orderedIds.length - 1 ? baseDelay : baseDelay,
  }));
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

    let prevDep = leftDep;
    for (let i = leftIdx + 1; i < rightIdx; i++) {
      const offI = rawOffsets[i] ?? i;
      const frac =
        offSpan > 0.001
          ? Math.max(0, Math.min(1, (offI - leftOff) / offSpan))
          : (i - leftIdx) / idxSpan;
      const rawArr = leftDep + (rightArr - leftDep) * frac;
      const interpArr = Math.max(prevDep, Math.min(rightArr, rawArr));
      const isPass = skippedSet.has(orderedIds[i]);
      const interpDep = isPass
        ? interpArr
        : Math.max(interpArr, Math.min(rightArr, interpArr + (dwellMins[i] ?? 0)));
      arrCont[i] = interpArr;
      depCont[i] = interpDep;
      prevDep = interpDep;
    }
  }

  // Final monotonic guarantee so no ETA ever moves backward or exceeds next anchor
  let lastMin = arrCont[0] ?? originSchedMin;
  return orderedIds.map((sid, i) => {
    const manual = manualTimes?.[sid];
    const arrVal = Math.max(lastMin, arrCont[i] ?? originSchedMin + (rawOffsets[i] ?? 0));
    const depVal = Math.max(arrVal, depCont[i] ?? arrVal);
    lastMin = depVal;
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
 * Symmetric trapezoidal acceleration–cruise–deceleration easing for a stopping leg.
 * Ensures smooth start from v=0, 100% constant cruise speed through pass-through stations,
 * and realistic braking glide down to v=0 when entering a stopping station.
 */
function smoothLegEase(t: number, spanMin: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const accelMin = Math.min(2.2, spanMin * 0.18);
  const a = Math.max(0.04, Math.min(0.22, accelMin / Math.max(0.001, spanMin)));
  const vMax = 1 / (1 - a);
  if (clamped < a) {
    return (0.5 * vMax * clamped * clamped) / a;
  }
  if (clamped <= 1 - a) {
    return vMax * (clamped - 0.5 * a);
  }
  const rem = 1 - clamped;
  return 1 - (0.5 * vMax * rem * rem) / a;
}

/**
 * Single-source-of-truth mapping from smoothClockMin -> live train position [0..1]
 * using the exact same resolvedSchedule & tripVariance shown in TTS tables (PATCH 45F/46C).
 * Groups motion into stopping-to-stopping legs so trains glide past pass-through stations at
 * constant cruise speed (no rounding jitter) and smoothly decelerate/accelerate at stops.
 */
export function resolveLiveTrainPosition(
  smoothClockMin: number,
  stationFracs: number[],
  resolvedSchedule: ResolvedStopTime[],
  variance: TrainStationVariance[],
  originSchedMin: number,
  skippedFlags?: boolean[]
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

  // Determine real stopping station indices (always includes origin & terminus)
  const stopIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    const isEnd = i === 0 || i === n - 1;
    const isSkipped = !isEnd && (skippedFlags ? skippedFlags[i] : actDep[i] <= actArr[i] + 0.001);
    if (isEnd || !isSkipped) {
      stopIndices.push(i);
    }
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

  for (let s = 0; s < stopIndices.length - 1; s++) {
    const i = stopIndices[s];
    const j = stopIndices[s + 1];

    // Dwelling at stopping station i
    if (now >= actArr[i] && now <= actDep[i]) {
      return {
        dirU: stationFracs[i],
        phase: 'enroute',
        currentIdx: i,
        currentDeltaMin: variance[i]?.arrDeltaMin ?? 0,
        isDwelling: true,
      };
    }

    // Running smoothly across stopping leg i -> j (ignoring rounded pass-through times)
    if (now > actDep[i] && now < actArr[j]) {
      const span = Math.max(0.001, actArr[j] - actDep[i]);
      const localT = Math.max(0, Math.min(1, (now - actDep[i]) / span));
      const easedT = smoothLegEase(localT, span);
      const f0 = stationFracs[i];
      const f1 = stationFracs[j];
      const dirU = f0 + (f1 - f0) * easedT;

      // Track the last station index physically passed for accurate status/delta reporting
      let curIdx = i;
      for (let k = i; k < j; k++) {
        if (dirU >= stationFracs[k] - 0.002) {
          curIdx = k;
        } else {
          break;
        }
      }

      return {
        dirU,
        phase: 'enroute',
        currentIdx: curIdx,
        currentDeltaMin: variance[curIdx]?.depDeltaMin ?? 0,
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
