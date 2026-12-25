import type { TransitLine, TransitMode } from '../types/transit';

export type DayType = 'weekday' | 'weekend';

export interface PeakWindow {
  /** Start minute of day (inclusive), e.g. 360 = 06:00 */
  startMin: number;
  /** End minute of day (exclusive), e.g. 540 = 09:00 */
  endMin: number;
}

export interface TimetableProfile {
  /** First departure minute of day (e.g. 330 = 05:30) */
  firstDepartureMin: number;
  /** Last departure minute of day (e.g. 1440 = 24:00) */
  lastDepartureMin: number;
  peakWindows: PeakWindow[];
  /** Weekday peak headway in minutes */
  peakHeadwayMin: number;
  /** Weekday off-peak headway in minutes */
  offPeakHeadwayMin: number;
  /** Late evening headway (usually after 21:00 or 22:00) */
  lateHeadwayMin: number;
  /** When late headway starts (minute of day) */
  lateStartMin: number;
  /** Weekend daytime headway */
  weekendHeadwayMin: number;
  /** Average dwell time per station in seconds */
  dwellSec: number;
  /** Whether service operates on weekends */
  operatesWeekend: boolean;
  /** Optional reference label shown in UI */
  referenceTh: string;
  referenceEn: string;
}

/**
 * Realistic operating timetable profiles for all 10 transit modes,
 * modeled after Thai real-world transit schedules (BTS/MRT/ARL, SRT Red Line,
 * Chao Phraya Express / Saen Saeb, BMTA/BRT, commuter vans & local feeders).
 */
export const MODE_TIMETABLE_PROFILES: Record<TransitMode, TimetableProfile> = {
  metro: {
    firstDepartureMin: 5 * 60 + 30, // 05:30
    lastDepartureMin: 24 * 60, // 00:00
    peakWindows: [
      { startMin: 6 * 60, endMin: 9 * 60 },
      { startMin: 16 * 60, endMin: 20 * 60 },
    ],
    peakHeadwayMin: 4,
    offPeakHeadwayMin: 7,
    lateHeadwayMin: 10,
    lateStartMin: 22 * 60,
    weekendHeadwayMin: 8,
    dwellSec: 30,
    operatesWeekend: true,
    referenceTh: 'อ้างอิง BTS / MRT (05:30–00:00)',
    referenceEn: 'Ref: BTS / MRT (05:30–00:00)',
  },
  train: {
    firstDepartureMin: 5 * 60, // 05:00
    lastDepartureMin: 24 * 60, // 00:00
    peakWindows: [
      { startMin: 6 * 60, endMin: 9 * 60 + 30 },
      { startMin: 16 * 60 + 30, endMin: 20 * 60 },
    ],
    peakHeadwayMin: 12,
    offPeakHeadwayMin: 20,
    lateHeadwayMin: 25,
    lateStartMin: 21 * 60 + 30,
    weekendHeadwayMin: 20,
    dwellSec: 45,
    operatesWeekend: true,
    referenceTh: 'อ้างอิง SRT สายสีแดง (05:00–00:00)',
    referenceEn: 'Ref: SRT Red Line (05:00–00:00)',
  },
  tram: {
    firstDepartureMin: 5 * 60 + 30, // 05:30
    lastDepartureMin: 23 * 60 + 30, // 23:30
    peakWindows: [
      { startMin: 6 * 60 + 30, endMin: 9 * 60 },
      { startMin: 16 * 60 + 30, endMin: 19 * 60 + 30 },
    ],
    peakHeadwayMin: 6,
    offPeakHeadwayMin: 10,
    lateHeadwayMin: 15,
    lateStartMin: 21 * 60 + 30,
    weekendHeadwayMin: 12,
    dwellSec: 25,
    operatesWeekend: true,
    referenceTh: 'มาตรฐานรถรางในเมือง (05:30–23:30)',
    referenceEn: 'Ref: Urban Tram (05:30–23:30)',
  },
  bus: {
    firstDepartureMin: 5 * 60, // 05:00
    lastDepartureMin: 23 * 60 + 30, // 23:30
    peakWindows: [
      { startMin: 6 * 60, endMin: 9 * 60 },
      { startMin: 16 * 60, endMin: 20 * 60 },
    ],
    peakHeadwayMin: 8,
    offPeakHeadwayMin: 15,
    lateHeadwayMin: 25,
    lateStartMin: 21 * 60,
    weekendHeadwayMin: 18,
    dwellSec: 20,
    operatesWeekend: true,
    referenceTh: 'อ้างอิง ขสมก. / TSB / BRT (05:00–23:30)',
    referenceEn: 'Ref: BMTA / TSB / BRT (05:00–23:30)',
  },
  ferry: {
    firstDepartureMin: 6 * 60, // 06:00
    lastDepartureMin: 19 * 60, // 19:00
    peakWindows: [
      { startMin: 6 * 60, endMin: 9 * 60 },
      { startMin: 16 * 60, endMin: 19 * 60 },
    ],
    peakHeadwayMin: 12,
    offPeakHeadwayMin: 20,
    lateHeadwayMin: 25,
    lateStartMin: 18 * 60,
    weekendHeadwayMin: 25,
    dwellSec: 40,
    operatesWeekend: true,
    referenceTh: 'อ้างอิงเรือด่วนเจ้าพระยา ธงส้ม (06:00–19:00)',
    referenceEn: 'Ref: Chao Phraya Express Orange Flag (06:00–19:00)',
  },
  van: {
    firstDepartureMin: 5 * 60 + 30, // 05:30
    lastDepartureMin: 22 * 60, // 22:00
    peakWindows: [
      { startMin: 6 * 60, endMin: 9 * 60 },
      { startMin: 16 * 60 + 30, endMin: 20 * 60 },
    ],
    peakHeadwayMin: 10,
    offPeakHeadwayMin: 20,
    lateHeadwayMin: 30,
    lateStartMin: 20 * 60 + 30,
    weekendHeadwayMin: 20,
    dwellSec: 25,
    operatesWeekend: true,
    referenceTh: 'มาตรฐานรถตู้โดยสาร (05:30–22:00)',
    referenceEn: 'Ref: Commuter Van (05:30–22:00)',
  },
  songthaew: {
    firstDepartureMin: 5 * 60 + 30, // 05:30
    lastDepartureMin: 21 * 60, // 21:00
    peakWindows: [
      { startMin: 6 * 60 + 30, endMin: 8 * 60 + 30 },
      { startMin: 16 * 60, endMin: 19 * 60 },
    ],
    peakHeadwayMin: 10,
    offPeakHeadwayMin: 15,
    lateHeadwayMin: 25,
    lateStartMin: 19 * 60 + 30,
    weekendHeadwayMin: 18,
    dwellSec: 20,
    operatesWeekend: true,
    referenceTh: 'มาตรฐานรถสองแถว (05:30–21:00)',
    referenceEn: 'Ref: Local Songthaew (05:30–21:00)',
  },
  redtruck: {
    firstDepartureMin: 5 * 60 + 30, // 05:30
    lastDepartureMin: 22 * 60 + 30, // 22:30
    peakWindows: [
      { startMin: 7 * 60, endMin: 9 * 60 },
      { startMin: 16 * 60, endMin: 19 * 60 + 30 },
    ],
    peakHeadwayMin: 8,
    offPeakHeadwayMin: 12,
    lateHeadwayMin: 20,
    lateStartMin: 20 * 60 + 30,
    weekendHeadwayMin: 12,
    dwellSec: 20,
    operatesWeekend: true,
    referenceTh: 'มาตรฐานรถแดง (05:30–22:30)',
    referenceEn: 'Ref: Chiang Mai Red Truck (05:30–22:30)',
  },
  subaru: {
    firstDepartureMin: 6 * 60, // 06:00
    lastDepartureMin: 24 * 60, // 00:00
    peakWindows: [
      { startMin: 6 * 60 + 30, endMin: 9 * 60 },
      { startMin: 16 * 60 + 30, endMin: 19 * 60 + 30 },
    ],
    peakHeadwayMin: 8,
    offPeakHeadwayMin: 15,
    lateHeadwayMin: 25,
    lateStartMin: 21 * 60,
    weekendHeadwayMin: 15,
    dwellSec: 15,
    operatesWeekend: true,
    referenceTh: 'มาตรฐานรถกระป๋อง / ซูบารุ (06:00–00:00)',
    referenceEn: 'Ref: Subaru Feeder (06:00–00:00)',
  },
  popbus: {
    firstDepartureMin: 7 * 60, // 07:00
    lastDepartureMin: 21 * 60, // 21:00
    peakWindows: [
      { startMin: 7 * 60 + 30, endMin: 9 * 60 + 30 },
      { startMin: 12 * 60, endMin: 13 * 60 + 30 },
      { startMin: 16 * 60, endMin: 18 * 60 + 30 },
    ],
    peakHeadwayMin: 10,
    offPeakHeadwayMin: 15,
    lateHeadwayMin: 20,
    lateStartMin: 19 * 60,
    weekendHeadwayMin: 20,
    dwellSec: 20,
    operatesWeekend: true,
    referenceTh: 'มาตรฐานรถป๊อป / Shuttle มหาวิทยาลัย (07:00–21:00)',
    referenceEn: 'Ref: Campus Pop Bus (07:00–21:00)',
  },
};

/**
 * Optional overrides keyed by lowercased line.system substring
 * for even higher realism (ARL, BTS, MRT, Saen Saeb, BRT, etc.).
 */
const SYSTEM_OVERRIDES: Array<{ match: string; patch: Partial<TimetableProfile> }> = [
  {
    match: 'srt',
    patch: {
      firstDepartureMin: 5 * 60,
      lastDepartureMin: 24 * 60,
      peakWindows: [
        { startMin: 6 * 60 + 30, endMin: 9 * 60 + 30 },
        { startMin: 16 * 60 + 30, endMin: 20 * 60 },
      ],
      peakHeadwayMin: 12,
      offPeakHeadwayMin: 20,
      lateHeadwayMin: 20,
      lateStartMin: 21 * 60,
      weekendHeadwayMin: 20,
      dwellSec: 45,
      referenceTh: 'SRT สายสีแดง',
      referenceEn: 'SRT Red Line',
    },
  },
  {
    match: 'bma',
    patch: {
      firstDepartureMin: 5 * 60 + 30,
      lastDepartureMin: 24 * 60 + 2,
      peakWindows: [
        { startMin: 6 * 60, endMin: 9 * 60 },
        { startMin: 16 * 60, endMin: 20 * 60 },
      ],
      peakHeadwayMin: 3,
      offPeakHeadwayMin: 6,
      lateHeadwayMin: 8,
      lateStartMin: 22 * 60,
      weekendHeadwayMin: 7,
      dwellSec: 30,
      referenceTh: 'BTS / BMA',
      referenceEn: 'BTS / BMA',
    },
  },
  {
    match: 'mrta',
    patch: {
      firstDepartureMin: 6 * 60,
      lastDepartureMin: 24 * 60,
      peakWindows: [
        { startMin: 6 * 60 + 30, endMin: 9 * 60 + 30 },
        { startMin: 16 * 60 + 30, endMin: 20 * 60 },
      ],
      peakHeadwayMin: 4,
      offPeakHeadwayMin: 7,
      lateHeadwayMin: 10,
      lateStartMin: 22 * 60,
      weekendHeadwayMin: 8,
      dwellSec: 30,
      referenceTh: 'MRT / MRTA',
      referenceEn: 'MRT / MRTA',
    },
  },
  {
    match: 'lrt',
    patch: {
      firstDepartureMin: 6 * 60,
      lastDepartureMin: 24 * 60,
      peakWindows: [
        { startMin: 6 * 60 + 30, endMin: 9 * 60 + 30 },
        { startMin: 16 * 60 + 30, endMin: 20 * 60 },
      ],
      peakHeadwayMin: 5,
      offPeakHeadwayMin: 10,
      lateHeadwayMin: 12,
      lateStartMin: 21 * 60 + 30,
      weekendHeadwayMin: 10,
      dwellSec: 25,
      referenceTh: 'LRT / โมโนเรล',
      referenceEn: 'LRT / Monorail',
    },
  },
  {
    match: 'arl',
    patch: {
      firstDepartureMin: 5 * 60 + 30,
      lastDepartureMin: 24 * 60,
      peakHeadwayMin: 10,
      offPeakHeadwayMin: 12,
      lateHeadwayMin: 15,
      weekendHeadwayMin: 15,
      referenceTh: 'Airport Rail Link',
      referenceEn: 'Airport Rail Link',
    },
  },
  {
    match: 'bts',
    patch: {
      firstDepartureMin: 5 * 60 + 30,
      lastDepartureMin: 24 * 60 + 2,
      peakHeadwayMin: 3,
      offPeakHeadwayMin: 6,
      lateHeadwayMin: 8,
      weekendHeadwayMin: 7,
      referenceTh: 'BTS',
      referenceEn: 'BTS',
    },
  },
  {
    match: 'mrt',
    patch: {
      firstDepartureMin: 6 * 60,
      lastDepartureMin: 24 * 60,
      peakHeadwayMin: 4,
      offPeakHeadwayMin: 7,
      lateHeadwayMin: 10,
      weekendHeadwayMin: 8,
      referenceTh: 'MRT',
      referenceEn: 'MRT',
    },
  },
  {
    match: 'brt',
    patch: {
      firstDepartureMin: 6 * 60,
      lastDepartureMin: 22 * 60,
      peakHeadwayMin: 5,
      offPeakHeadwayMin: 10,
      lateHeadwayMin: 15,
      lateStartMin: 20 * 60 + 30,
      weekendHeadwayMin: 12,
      referenceTh: 'BRT สาทร–ราชพฤกษ์',
      referenceEn: 'BRT',
    },
  },
  {
    match: 'saen saeb',
    patch: {
      firstDepartureMin: 5 * 60 + 30,
      lastDepartureMin: 20 * 60 + 30,
      peakHeadwayMin: 7,
      offPeakHeadwayMin: 15,
      lateHeadwayMin: 20,
      lateStartMin: 19 * 60,
      weekendHeadwayMin: 20,
      referenceTh: 'เรือคลองแสนแสบ',
      referenceEn: 'Saen Saeb Boat',
    },
  },
  {
    match: 'cross-river',
    patch: {
      firstDepartureMin: 5 * 60 + 30,
      lastDepartureMin: 21 * 60,
      peakHeadwayMin: 5,
      offPeakHeadwayMin: 8,
      lateHeadwayMin: 12,
      lateStartMin: 19 * 60 + 30,
      weekendHeadwayMin: 10,
      referenceTh: 'เรือข้ามฟาก',
      referenceEn: 'Cross-River Ferry',
    },
  },
];

export function resolveTimetableProfile(line: TransitLine): TimetableProfile {
  const base = MODE_TIMETABLE_PROFILES[line.mode];
  const sys = line.system?.trim().toLowerCase() ?? '';
  if (!sys) return base;
  const hit = SYSTEM_OVERRIDES.find((item) => sys.includes(item.match));
  return hit ? { ...base, ...hit.patch } : base;
}
