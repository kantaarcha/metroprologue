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

  // Origin departure variance: mostly on time, occasionally 1-4 min late
  const origRoll = seededRand(`${keyBase}|orig`);
  let runningDelta = baseDelay;
  if (origRoll > 0.82) {
    runningDelta += seededInt(`${keyBase}|origM`, 1, 4);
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
              eventLabelTh: 'รอสัญญาณออกต้นทาง',
              eventLabelEn: 'Origin signal hold',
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

    if (r < 0.025) {
      // Rare signal/locomotive fault
      const add = seededInt(`${stKey}|f`, 14, 28);
      arrDelta += add;
      eventLabelTh = 'ขัดข้องระบบอาณัติสัญญาณ';
      eventLabelEn = 'Signal fault';
      eventKind = 'fault';
    } else if (r < 0.095) {
      // Passing hold on single-track section
      const add = seededInt(`${stKey}|c`, 5, 14);
      arrDelta += add;
      eventLabelTh = 'รอหลีกขบวนสวนทาง';
      eventLabelEn = 'Passing hold';
      eventKind = 'crossing';
    } else if (r < 0.16) {
      // Temporary speed restriction / track maintenance
      const add = seededInt(`${stKey}|sp`, 4, 10);
      arrDelta += add;
      eventLabelTh = 'จำกัดความเร็วชั่วคราว';
      eventLabelEn = 'Speed restriction';
      eventKind = 'speed';
    } else if (r < 0.24) {
      // Signal hold approaching station
      const add = seededInt(`${stKey}|sg`, 2, 6);
      arrDelta += add;
      eventLabelTh = 'รอสัญญาณเข้าสถานี';
      eventLabelEn = 'Signal hold';
      eventKind = 'signal';
    } else if (r < 0.30) {
      // Extended passenger/luggage boarding
      const add = seededInt(`${stKey}|bd`, 2, 5);
      arrDelta += add;
      eventLabelTh = 'รับ-ส่งผู้โดยสารนาน';
      eventLabelEn = 'Extended boarding';
      eventKind = 'boarding';
    } else if (r > 0.72) {
      // Clear stretch — make up time (can even arrive slightly early!)
      const rec = seededInt(`${stKey}|rc`, 1, runningDelta >= 4 ? 3 : 2);
      const nextDelta = Math.max(-4, runningDelta - rec);
      if (nextDelta < runningDelta && runningDelta > 0) {
        eventLabelTh = 'ทำเวลาคืนได้';
        eventLabelEn = 'Time recovered';
        eventKind = 'recovery';
      }
      arrDelta = nextDelta;
    }

    // Early arrival waits until scheduled departure (never leaves early!)
    const depDelta = isDest ? arrDelta : Math.max(0, arrDelta);

    // Slight additional recovery if carrying heavy delay past intermediate stops
    if (!isDest && depDelta >= 10 && seededRand(`${stKey}|dw`) > 0.55) {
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
