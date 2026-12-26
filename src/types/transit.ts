export type TransitMode =
  | 'train'
  | 'metro'
  | 'tram'
  | 'bus'
  | 'ferry'
  | 'van'
  | 'songthaew'
  | 'redtruck'
  | 'subaru'
  | 'popbus';

export type TrackGrade = 'elevated' | 'at-grade' | 'underground';

export type LineStyle = 'polyline' | 'smooth';

export type ToolMode = 'select' | 'draw' | 'waypoint';

export type Language = 'th' | 'en';

export type MapTheme = 'light' | 'dark';

export type MapStyle = 'light' | 'dark' | 'satellite';

export type LngLat = [number, number];

export type DoorSide = 'left' | 'right' | 'both';
export type PlatformDirection = 'outbound' | 'return';

export type StationTier = 'normal' | 'junction' | 'central';
export type StationMarkerSize = 'auto' | 'compact' | 'normal' | 'large' | 'central';

export interface CustomPlatformEntry {
  id: string;
  floor: string;
  platform: string;
  label?: string;
}

export interface StationPlatformInfo {
  lineId: string;
  direction?: PlatformDirection;
  /** Deck/passage index when the same line passes through this station >= 2 times (default 0) */
  deckIndex?: number;
  floorLabel?: string;
  platform: string;
  doorSide: DoorSide;
}

export type StationServiceStatus = 'default' | 'custom' | 'closed';

export interface Station {
  id: string;
  code: string;
  /** Optional per-line station codes (e.g. RN01 for Dark Red, RW01 for Light Red, กภ. for SRT) */
  lineCodes?: Record<string, string>;
  /** @deprecated Legacy field merged into markerSize in PATCH 36D (kept for JSON backward compatibility) */
  tier?: StationTier;
  /** Custom pin size/style on map (auto / compact / normal / large / central) */
  markerSize?: StationMarkerSize;
  nameTh: string;
  nameEn: string;
  coordinates: LngLat;
  platforms?: StationPlatformInfo[];
  /** Unlimited custom floor/platform entries for complex central terminals (e.g. Krung Thep Aphiwat) */
  customPlatforms?: CustomPlatformEntry[];
  /** True when placed freely on the map before being assigned to any line */
  unassigned?: boolean;
  /** Optional operating status / custom open-close hours */
  serviceStatus?: StationServiceStatus;
  openTime?: string; // "HH:MM"
  closeTime?: string; // "HH:MM"
  /** Optional custom dwell/stop duration in minutes (e.g. 5–15 min for major rail junctions) */
  dwellMinutes?: number;
  /** Optional per-line dwell duration override in minutes (PATCH 47A) */
  dwellMinutesByLine?: Record<string, number>;
  /** Optional station elevation/grade — drives connecting segment rendering automatically */
  grade?: TrackGrade;
  /** Optional line IDs hidden from this station's LED/TTS board (PATCH 42B) */
  boardHiddenLineIds?: string[];
}

export const MAX_VEHICLES_PER_LINE = 60;
export const MAX_TOTAL_VEHICLES = 500;

export type TrainServiceTier = 'ordinary' | 'rapid' | 'express' | 'special-express';

export const TRAIN_SERVICE_TIER_LABELS: Record<
  TrainServiceTier,
  { th: string; en: string }
> = {
  ordinary: { th: 'ธรรมดา', en: 'Ordinary' },
  rapid: { th: 'เร็ว', en: 'Rapid' },
  express: { th: 'ด่วน', en: 'Express' },
  'special-express': { th: 'ด่วนพิเศษ', en: 'Special Express' },
};

export interface RouteSegment {
  id: string;
  fromStationId: string;
  toStationId: string;
  waypoints: LngLat[];
  grade: TrackGrade;
}

export interface ScheduledTrip {
  id: string;
  label?: string;
  /** Direction of travel along the line (default: outbound) */
  direction?: 'outbound' | 'return';
  /** Service class for rail trains */
  serviceTier?: TrainServiceTier;
  /** Optional delay in minutes (used primarily for rail trains) */
  delayMinutes?: number;
  /** Origin departure time in HH:MM */
  departTime: string;
  /** Destination arrival time in HH:MM */
  arriveTime: string;
  /** Optional per-station manual arrival/departure HH:MM overrides edited in TTS (PATCH 42C) */
  stationTimes?: Record<string, { arr?: string; dep?: string }>;
}

export interface TransitTrack {
  id: string;
  nameTh: string;
  nameEn: string;
  mode: TransitMode;
  segments: RouteSegment[];
}

export interface LineTrackRef {
  trackId: string;
  /** Optional start station ID within this track (defaults to track origin) */
  fromStationId?: string;
  /** Optional end station ID within this track (defaults to track terminus) */
  toStationId?: string;
}

export interface TransitLine {
  id: string;
  code: string;
  /** Optional circular line/route number (up to 4 chars: digits, Thai, or English e.g. 4A, 7ก, 511) */
  routeNumber?: string;
  nameTh: string;
  nameEn: string;
  mode: TransitMode;
  /** Optional sub-type / operator / system (e.g. BTS, MRT, ARL, BRT, SRT, EV) */
  system?: string;
  color: string;
  /** Used primarily for ferry flag color (e.g. orange, yellow, green flag) */
  flagColor?: string;
  /** Number of live vehicles operating along this line */
  vehicleCount?: number;
  /** Geometry smoothing mode */
  lineStyle?: LineStyle;
  /** Optional user-defined origin departure -> destination arrival trips (primarily for train lines) */
  customTrips?: ScheduledTrip[];
  /** Optional live-linked shared track corridor chain (PATCH 23A) */
  trackRefs?: LineTrackRef[];
  /** Optional stations along the line that this service passes through without stopping (PATCH 23B) */
  skippedStationIds?: string[];
  /** True when this line operates as a continuous loop / circle / figure-6 service (PATCH 26A) */
  isLoop?: boolean;
  /** Optional parent line ID for branches, extensions, or split sections (PATCH 41B) */
  parentLineId?: string;
  /** Optional short branch/split label (e.g. "เมืองทองธานี", "สายเหนือ", "สายใต้") */
  branchLabel?: string;
  /** Optional junction station ID on the parent line where this branch forks off */
  branchFromStationId?: string;
  segments: RouteSegment[];
  visible: boolean;
}

export type TransferLinkType = 'separate-diff-name' | 'separate-same-name';

export interface StationTransferLink {
  id: string;
  stationAId: string;
  stationBId: string;
  linkType: TransferLinkType;
  label?: string;
  /** Optional curve waypoints along the walking-transfer connector */
  waypoints?: LngLat[];
}

export interface TransitProjectData {
  schemaVersion: 1;
  stations: Record<string, Station>;
  lines: Record<string, TransitLine>;
  tracks?: Record<string, TransitTrack>;
  transfers?: StationTransferLink[];
}

export const MODE_META: Record<
  TransitMode,
  {
    defaultColor: string;
    lineWidth: number;
    defaultSpeedKmh: number;
    dashArray?: number[];
  }
> = {
  train: { defaultColor: '#b91c1c', lineWidth: 5, defaultSpeedKmh: 75, dashArray: [2.5, 1.5] },
  metro: { defaultColor: '#16a34a', lineWidth: 5, defaultSpeedKmh: 45 },
  tram: { defaultColor: '#0284c7', lineWidth: 4, defaultSpeedKmh: 28 },
  bus: { defaultColor: '#f59e0b', lineWidth: 3.2, defaultSpeedKmh: 22 },
  ferry: { defaultColor: '#ea580c', lineWidth: 3.5, defaultSpeedKmh: 18, dashArray: [1.5, 1.5] },
  van: { defaultColor: '#7c3aed', lineWidth: 2.8, defaultSpeedKmh: 30, dashArray: [0.8, 1.4] },
  songthaew: { defaultColor: '#0d9488', lineWidth: 2.6, defaultSpeedKmh: 22, dashArray: [1.4, 1.2] },
  redtruck: { defaultColor: '#dc2626', lineWidth: 2.8, defaultSpeedKmh: 24, dashArray: [1.4, 1.0] },
  subaru: { defaultColor: '#1d4ed8', lineWidth: 2.4, defaultSpeedKmh: 20, dashArray: [0.9, 1.2] },
  popbus: { defaultColor: '#ec4899', lineWidth: 2.8, defaultSpeedKmh: 18 },
};

export const SYSTEM_PRESETS: Record<TransitMode, string[]> = {
  metro: ['SRT', 'BMA', 'MRTA', 'LRT'],
  train: ['SRT', 'Red Line', 'HSR', 'Commuter', 'Regional'],
  tram: ['LRT', 'Tram', 'Streetcar', 'Heritage'],
  bus: ['BRT', 'BMTA (ขสมก.)', 'TSB', 'EV Bus', 'Airport Bus'],
  ferry: ['Chao Phraya', 'Saen Saeb', 'Cross-River', 'EV Ferry', 'Canal Boat'],
  van: ['Commuter Van', 'Shuttle Van', 'Express Van'],
  songthaew: ['สายประจำทาง', 'สายย่อย', 'Feeder'],
  redtruck: ['สี่ล้อแดง', 'รอบเมือง', 'ขึ้นดอย'],
  subaru: ['ซอย', 'ตลาด', 'เชื่อมสถานี'],
  popbus: ['สายในมหาลัย', 'Shuttle', 'EV Loop'],
};

export const SYSTEM_LABEL_EN: Record<string, string> = {
  'BMTA (ขสมก.)': 'BMTA',
  สายประจำทาง: 'Main Route',
  สายย่อย: 'Branch Route',
  สี่ล้อแดง: 'Red Truck',
  รอบเมือง: 'City Loop',
  ขึ้นดอย: 'Hill Route',
  ซอย: 'Soi (Alley)',
  ตลาด: 'Market',
  เชื่อมสถานี: 'Station Feeder',
  สายในมหาลัย: 'Campus Loop',
};

export function formatSystemLabel(system: string, language: Language): string {
  const trimmed = system.trim();
  if (language === 'th') return trimmed;
  return SYSTEM_LABEL_EN[trimmed] ?? trimmed;
}

export const BANGKOK_COLOR_PRESETS = [
  '#76b82a', // BTS Light Green
  '#00807b', // BTS Dark Green
  '#23408e', // MRT Blue
  '#6a2c91', // MRT Purple
  '#f6d101', // MRT Yellow
  '#df4d98', // MRT Pink
  '#d9261c', // SRT Red / ARL
  '#ea580c', // Ferry Orange Flag
  '#0ea5e9', // Express / Tram Blue
  '#334155', // Slate
];

export const BANGKOK_CENTER: LngLat = [100.5018, 13.7563];
