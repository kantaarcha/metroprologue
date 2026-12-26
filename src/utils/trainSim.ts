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
