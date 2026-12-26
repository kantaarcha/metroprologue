import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  MAX_TOTAL_VEHICLES,
  MAX_VEHICLES_PER_LINE,
  type DoorSide,
  type Language,
  type LineStyle,
  type LineTrackRef,
  type LngLat,
  type MapStyle,
  type MapTheme,
  type PlatformDirection,
  type RouteSegment,
  type Station,
  type StationTransferLink,
  type ToolMode,
  type TrackGrade,
  type TransferLinkType,
  type TransitLine,
  type TransitMode,
  type TransitTrack,
} from '../types/transit';
import { sfx } from '../utils/sound';
import {
  haversineDistanceKm,
  pointToPolylineDistanceKm,
} from '../utils/geometry';
import { resolveChainedTrackSegments, resolveTrackRefSegments } from '../utils/tracks';
import type { AppearancePresetId } from '../constants/appearance';

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_MODE_FILTERS: Record<TransitMode, boolean> = {
  train: true,
  metro: true,
  tram: true,
  bus: true,
  ferry: true,
  van: true,
  songthaew: true,
  redtruck: true,
  subaru: true,
  popbus: true,
};

const MAX_HISTORY = 40;

interface HistorySnapshot {
  stations: Record<string, Station>;
  lines: Record<string, TransitLine>;
  transfers?: StationTransferLink[];
}

function cloneSnapshot(
  stations: Record<string, Station>,
  lines: Record<string, TransitLine>,
  transfers?: StationTransferLink[]
): HistorySnapshot {
  return {
    stations: structuredClone(stations),
    lines: structuredClone(lines),
    transfers: transfers ? structuredClone(transfers) : undefined,
  };
}

function pushPast(
  past: HistorySnapshot[],
  stations: Record<string, Station>,
  lines: Record<string, TransitLine>,
  transfers?: StationTransferLink[]
): HistorySnapshot[] {
  const next = [...past, cloneSnapshot(stations, lines, transfers)];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

interface CreateLineInput {
  code: string;
  routeNumber?: string;
  nameTh: string;
  nameEn: string;
  mode: TransitMode;
  system?: string;
  color: string;
  flagColor?: string;
}

interface TransitState {
  schemaVersion: 1;
  language: Language;
  theme: MapTheme;
  mapStyle: MapStyle;
  toolMode: ToolMode;
  defaultGrade: TrackGrade;
  showWaypoints: boolean;
  rightPanelOpen: boolean;
  isPlaying: boolean;
  simSpeed: number;
  clockMinutes: number;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  /** Deterministic early/delay/event simulation toggle for scheduled train lines (PATCH 44A) */
  trainSimEnabled: boolean;
  /** Seed counter for rerolling the simulated railway day (PATCH 44A) */
  trainSimSeed: number;
  timetableOpen: boolean;
  timetableLineId: string | null;
  changelogOpen: boolean;
  soundEnabled: boolean;
  modeFilters: Record<TransitMode, boolean>;
  activeLineId: string | null;
  selectedStationId: string | null;
  selectedStationIds: string[];
  legendOpen: boolean;
  settingsOpen: boolean;
  isFullscreen: boolean;
  fullscreenLinesOpen: boolean;
  userName: string;
  userRole: string;
  distanceUnit: 'km' | 'mi';
  speedUnit: 'kmh' | 'mph';
  uiScale: number;
  appearancePreset: AppearancePresetId;
  customPrimaryColor: string;
  customAccentColor: string;
  customSystems: Partial<Record<TransitMode, string[]>>;
  stations: Record<string, Station>;
  lines: Record<string, TransitLine>;
  tracks: Record<string, TransitTrack>;
  transfers: StationTransferLink[];

  // History (ephemeral, not persisted)
  past: HistorySnapshot[];
  future: HistorySnapshot[];

  // UI Actions
  setLanguage: (lang: Language) => void;
  toggleTheme: () => void;
  setMapStyle: (style: MapStyle) => void;
  setToolMode: (mode: ToolMode) => void;
  setDefaultGrade: (grade: TrackGrade) => void;
  toggleShowWaypoints: () => void;
  toggleRightPanel: () => void;
  toggleLegendOpen: () => void;
  setSettingsOpen: (open: boolean) => void;
  setIsFullscreen: (open: boolean) => void;
  toggleFullscreenLines: () => void;
  setUserProfile: (name: string, role: string) => void;
  setDistanceUnit: (unit: 'km' | 'mi') => void;
  setSpeedUnit: (unit: 'kmh' | 'mph') => void;
  setUiScale: (scale: number) => void;
  setAppearancePreset: (preset: AppearancePresetId) => void;
  setCustomColors: (primary: string, accent: string) => void;
  addCustomSystem: (mode: TransitMode, name: string) => void;
  removeCustomSystem: (mode: TransitMode, name: string) => void;
  togglePlaying: () => void;
  setSimSpeed: (speed: number) => void;
  setClockMinutes: (minutes: number) => void;
  setDayOfWeek: (day: number) => void;
  toggleTrainSim: () => void;
  rerollTrainSim: () => void;
  advanceClock: (deltaMinutes: number) => void;
  openTimetable: (lineId?: string) => void;
  closeTimetable: () => void;
  setChangelogOpen: (open: boolean) => void;
  toggleSound: () => void;
  toggleModeFilter: (mode: TransitMode) => void;
  setActiveLineId: (id: string | null) => void;
  setSelectedStationId: (id: string | null) => void;
  toggleSelectStation: (id: string) => void;
  clearSelectedStations: () => void;

  // History Actions
  undo: () => void;
  redo: () => void;
  recordHistorySnapshot: () => void;

  // Line Actions
  createLine: (input: CreateLineInput) => string;
  createBranchLine: (
    parentLineId: string,
    branchLabel: string,
    forkStationId?: string
  ) => string | null;
  updateLine: (
    lineId: string,
    patch: Partial<
      Pick<
        TransitLine,
        | 'code'
        | 'routeNumber'
        | 'nameTh'
        | 'nameEn'
        | 'mode'
        | 'system'
        | 'customTrips'
        | 'skippedStationIds'
        | 'parentLineId'
        | 'branchLabel'
        | 'branchFromStationId'
      >
    >
  ) => void;
  deleteLine: (lineId: string) => void;
  toggleLineVisibility: (lineId: string) => void;
  updateLineColor: (lineId: string, color: string) => void;
  updateLineFlagColor: (lineId: string, flagColor: string) => void;
  updateLineVehicleCount: (lineId: string, count: number) => void;
  updateLineStyle: (lineId: string, style: LineStyle) => void;
  reorderLines: (fromLineId: string, toLineId: string) => void;
  reorderGroups: (fromGroupKey: string, toGroupKey: string) => void;

  // Station & Segment Actions
  addStandaloneStation: (coordinates: LngLat) => Station;
  addStationToActiveLine: (coordinates: LngLat) => Station | null;
  connectExistingStationToActiveLine: (stationId: string) => void;
  moveStation: (stationId: string, coordinates: LngLat) => void;
  updateStation: (
    stationId: string,
    patch: Partial<
      Pick<
        Station,
        | 'code'
        | 'lineCodes'
        | 'tier'
        | 'markerSize'
        | 'nameTh'
        | 'nameEn'
        | 'serviceStatus'
        | 'openTime'
        | 'closeTime'
        | 'dwellMinutes'
        | 'dwellMinutesByLine'
        | 'grade'
        | 'customPlatforms'
        | 'boardHiddenLineIds'
      >
    >
  ) => void;
  upsertStationPlatform: (
    stationId: string,
    lineId: string,
    platform: string,
    doorSide: DoorSide,
    direction?: PlatformDirection,
    deckIndex?: number
  ) => void;
  deleteStation: (stationId: string) => void;
  deleteSelectedStations: () => void;
  linkStationsTransfer: (
    stationAId: string,
    stationBId: string,
    linkType: TransferLinkType,
    label?: string
  ) => void;
  removeTransferLink: (transferId: string) => void;
  attachLineToStation: (stationId: string, lineId: string) => void;
  detachLineFromStation: (stationId: string, lineId: string) => void;
  removeLineSegment: (lineId: string, segmentId: string) => void;
  removeLineSegmentRange: (
    lineId: string,
    fromStationId: string,
    toStationId: string
  ) => void;
  setSegmentGrade: (lineId: string, segmentId: string, grade: TrackGrade) => void;
  setSegmentGradeRange: (
    lineId: string,
    fromStationId: string,
    toStationId: string,
    grade: TrackGrade
  ) => void;

  // Waypoint Actions
  addWaypointToSegment: (
    lineId: string,
    segmentId: string,
    coordinates: LngLat,
    insertIndex?: number
  ) => void;
  moveWaypoint: (
    lineId: string,
    segmentId: string,
    waypointIndex: number,
    coordinates: LngLat
  ) => void;
  removeWaypoint: (lineId: string, segmentId: string, waypointIndex: number) => void;
  addWaypointToTransfer: (
    transferId: string,
    coordinates: LngLat,
    insertIndex?: number
  ) => void;
  moveTransferWaypoint: (
    transferId: string,
    waypointIndex: number,
    coordinates: LngLat
  ) => void;
  removeTransferWaypoint: (transferId: string, waypointIndex: number) => void;

  // Reset & Import
  // Shared Track Corridor Actions (PATCH 23A)
  promoteLineToTrack: (lineId: string, nameTh?: string, nameEn?: string) => string | null;
  createTrack: (input: { nameTh: string; nameEn: string; mode: TransitMode }) => string;
  updateTrack: (
    trackId: string,
    patch: Partial<Pick<TransitTrack, 'nameTh' | 'nameEn' | 'mode'>>
  ) => void;
  deleteTrack: (trackId: string) => void;
  setLineTrackRefs: (lineId: string, trackRefs: LineTrackRef[]) => void;
  appendTrackSliceToLine: (
    lineId: string,
    trackId: string,
    fromStationId: string,
    toStationId: string
  ) => void;
  copySegmentSliceFromLine: (
    targetLineId: string,
    sourceLineId: string,
    fromStationId: string,
    toStationId: string
  ) => void;
  updateStationsGrade: (stationIds: string[], grade: TrackGrade) => void;
  toggleLineSkippedStation: (lineId: string, stationId: string) => void;

  importProjectData: (raw: unknown) => boolean;
  clearAll: () => void;
}

function getLastStationIdOfLine(line: TransitLine): string | null {
  if (line.segments.length === 0) return null;
  return line.segments[line.segments.length - 1].toStationId;
}

export function getLineStationIds(line: TransitLine): string[] {
  if (line.segments.length === 0) return [];
  const ids: string[] = [line.segments[0].fromStationId];
  for (const seg of line.segments) {
    if (seg.toStationId !== seg.fromStationId) {
      ids.push(seg.toStationId);
    }
  }
  return ids;
}

export function getLinesPassingStation(
  lines: Record<string, TransitLine>,
  stationId: string
): TransitLine[] {
  return Object.values(lines).filter((line) =>
    line.segments.some(
      (seg) => seg.fromStationId === stationId || seg.toStationId === stationId
    )
  );
}

/**
 * Returns only lines that actually STOP at the station (excludes pass-through / skipped stations).
 */
export function getLinesStoppingStation(
  lines: Record<string, TransitLine>,
  stationId: string
): TransitLine[] {
  return getLinesPassingStation(lines, stationId).filter(
    (line) => !line.skippedStationIds?.includes(stationId)
  );
}

export interface StationPassage {
  index: number;
  prevStId: string | null;
  nextStId: string | null;
  isTerminus: boolean;
}

/**
 * Returns every passage (index + adjacent stations) where a station appears
 * in a line's ordered station sequence. Self-interchange stations like MRT
 * Tha Phra appear >= 2 times (upper & lower decks).
 */
export function getStationPassagesInLine(
  line: TransitLine,
  stationId: string
): StationPassage[] {
  const orderedIds = getLineStationIds(line);
  const passages: StationPassage[] = [];
  for (let i = 0; i < orderedIds.length; i++) {
    if (orderedIds[i] !== stationId) continue;
    const prevStId = i > 0 ? orderedIds[i - 1] : null;
    const nextStId = i < orderedIds.length - 1 ? orderedIds[i + 1] : null;
    const isTerminus = orderedIds.length >= 2 && (i === 0 || i === orderedIds.length - 1);
    passages.push({ index: i, prevStId, nextStId, isTerminus });
  }
  return passages;
}

export function isSelfInterchangeStation(
  lines: TransitLine[] | Record<string, TransitLine>,
  stationId: string
): boolean {
  const list = Array.isArray(lines) ? lines : Object.values(lines);
  return list.some((l) => getStationPassagesInLine(l, stationId).length >= 2);
}

/**
 * Automatically detects whether a line forms a true closed loop
 * (first station === last station with at least 3 ordered entries).
 * Figure-6 lines like MRT Blue Line (ends at mid-line Tha Phra) are NOT closed loops.
 */
export function isLineClosedLoop(line: TransitLine): boolean {
  const ids = getLineStationIds(line);
  return ids.length >= 3 && ids[0] === ids[ids.length - 1];
}

/** Returns the line-specific station code if set (e.g. RN01, RW01, กภ.), falling back to station.code. */
export function getStationCodeForLine(station: Station, lineId: string): string {
  const custom = station.lineCodes?.[lineId]?.trim();
  return custom || station.code;
}

/** Returns all distinct station codes joined by " / " (e.g. "BL10 / PP16"). */
export function getCombinedStationCodes(
  station: Station,
  passingLineIds?: string[]
): string {
  const codes: string[] = [];
  const seen = new Set<string>();
  const add = (raw?: string) => {
    const c = raw?.trim();
    if (!c) return;
    const key = c.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    codes.push(c);
  };
  if (passingLineIds && passingLineIds.length > 0) {
    passingLineIds.forEach((lid) => add(station.lineCodes?.[lid]));
    if (codes.length === 0) {
      add(station.code);
    }
    return codes.join(' / ');
  }
  add(station.code);
  if (station.lineCodes) {
    Object.values(station.lineCodes).forEach((c) => add(c));
  }
  return codes.join(' / ');
}

/**
 * Inserts a station directly into the closest existing segment (splitting A->B into A->st->B
 * and preserving waypoints on both halves) when the station sits along the line,
 * or prepends/appends it to the nearer terminus otherwise.
 */
function insertStationSmartIntoLineSegments(
  line: TransitLine,
  stationId: string,
  coordinates: LngLat,
  stations: Record<string, Station>,
  defaultGrade: TrackGrade
): RouteSegment[] {
  const realSegs = line.segments.filter((seg) => seg.fromStationId !== seg.toStationId);
  if (realSegs.length === 0) {
    return appendStationIdToSegments(line, stationId, defaultGrade);
  }

  const orderedIds = getLineStationIds(line);
  const startSt = stations[orderedIds[0]];
  const endSt = stations[orderedIds[orderedIds.length - 1]];
  const distStart = startSt
    ? haversineDistanceKm(coordinates, startSt.coordinates)
    : Infinity;
  const distEnd = endSt
    ? haversineDistanceKm(coordinates, endSt.coordinates)
    : Infinity;

  let bestSegIdx = -1;
  let bestSegDist = Infinity;
  let bestSubSegIdx = 0;

  line.segments.forEach((seg, segIdx) => {
    if (seg.fromStationId === seg.toStationId) return;
    const fromSt = stations[seg.fromStationId];
    const toSt = stations[seg.toStationId];
    if (!fromSt || !toSt) return;
    const poly: LngLat[] = [
      fromSt.coordinates,
      ...seg.waypoints,
      toSt.coordinates,
    ];
    const hit = pointToPolylineDistanceKm(poly, coordinates);
    const isAtVeryStart = segIdx === 0 && hit.segmentIdx === 0 && hit.t < 0.08;
    const isAtVeryEnd =
      segIdx === line.segments.length - 1 &&
      hit.segmentIdx === poly.length - 2 &&
      hit.t > 0.92;
    if (isAtVeryStart || isAtVeryEnd) return;
    if (hit.distKm < bestSegDist) {
      bestSegDist = hit.distKm;
      bestSegIdx = segIdx;
      bestSubSegIdx = hit.segmentIdx;
    }
  });

  const closestEndpointDist = Math.min(distStart, distEnd);
  if (bestSegIdx >= 0 && bestSegDist < closestEndpointDist * 0.92) {
    const seg = line.segments[bestSegIdx];
    const wpBefore = seg.waypoints.slice(0, bestSubSegIdx);
    const wpAfter = seg.waypoints.slice(bestSubSegIdx);
    const nextSegments = [...line.segments];
    nextSegments.splice(
      bestSegIdx,
      1,
      {
        id: createId('seg'),
        fromStationId: seg.fromStationId,
        toStationId: stationId,
        waypoints: wpBefore,
        grade: seg.grade,
      },
      {
        id: createId('seg'),
        fromStationId: stationId,
        toStationId: seg.toStationId,
        waypoints: wpAfter,
        grade: seg.grade,
      }
    );
    return nextSegments;
  }

  if (distStart < distEnd) {
    return [
      {
        id: createId('seg'),
        fromStationId: stationId,
        toStationId: orderedIds[0],
        waypoints: [],
        grade: defaultGrade,
      },
      ...line.segments,
    ];
  }

  return appendStationIdToSegments(line, stationId, defaultGrade);
}

export function isLineShown(
  line: TransitLine,
  modeFilters: Record<TransitMode, boolean>
): boolean {
  return line.visible && (modeFilters[line.mode] ?? true);
}

/**
 * Removes any station records not referenced by any line segment so phantom
 * orphaned stations from older sessions or edits never inflate counts.
 */
export function pruneOrphanStations(
  stations: Record<string, Station>,
  lines: Record<string, TransitLine>
): Record<string, Station> {
  const usedIds = new Set<string>();
  Object.values(lines).forEach((line) => {
    line.segments.forEach((seg) => {
      usedIds.add(seg.fromStationId);
      usedIds.add(seg.toStationId);
    });
  });
  const cleaned: Record<string, Station> = {};
  Object.entries(stations).forEach(([id, st]) => {
    if (usedIds.has(id) || st.unassigned) cleaned[id] = st;
  });
  return cleaned;
}

export function getActiveStationList(
  stations: Record<string, Station>,
  lines: Record<string, TransitLine>
): Station[] {
  return Object.values(pruneOrphanStations(stations, lines));
}

function removeStationsFromState(
  stations: Record<string, Station>,
  lines: Record<string, TransitLine>,
  removeIds: Set<string>,
  defaultGrade: TrackGrade
): { nextStations: Record<string, Station>; nextLines: Record<string, TransitLine> } {
  const nextStations: Record<string, Station> = {};
  Object.entries(stations).forEach(([id, st]) => {
    if (!removeIds.has(id)) nextStations[id] = st;
  });

  const nextLines: Record<string, TransitLine> = {};
  Object.entries(lines).forEach(([lineId, line]) => {
    const remainingIds = getLineStationIds(line).filter((id) => !removeIds.has(id));
    if (remainingIds.length === 0) {
      nextLines[lineId] = { ...line, segments: [] };
      return;
    }
    if (remainingIds.length === 1) {
      nextLines[lineId] = {
        ...line,
        segments: [
          {
            id: createId('seg'),
            fromStationId: remainingIds[0],
            toStationId: remainingIds[0],
            waypoints: [],
            grade: line.segments[0]?.grade ?? defaultGrade,
          },
        ],
      };
      return;
    }
    const rebuilt: RouteSegment[] = [];
    for (let i = 0; i < remainingIds.length - 1; i++) {
      const fromId = remainingIds[i];
      const toId = remainingIds[i + 1];
      const match = line.segments.find(
        (seg) => seg.fromStationId === fromId && seg.toStationId === toId
      );
      rebuilt.push(
        match ?? {
          id: createId('seg'),
          fromStationId: fromId,
          toStationId: toId,
          waypoints: [],
          grade: defaultGrade,
        }
      );
    }
    nextLines[lineId] = { ...line, segments: rebuilt };
  });

  return { nextStations, nextLines };
}

function appendStationIdToSegments(
  line: TransitLine,
  stationId: string,
  defaultGrade: TrackGrade
): RouteSegment[] {
  const prevStationId = getLastStationIdOfLine(line);
  if (prevStationId === stationId) return line.segments;

  const nextSegments: RouteSegment[] = [...line.segments];
  if (prevStationId === null) {
    nextSegments.push({
      id: createId('seg'),
      fromStationId: stationId,
      toStationId: stationId,
      waypoints: [],
      grade: defaultGrade,
    });
  } else if (
    nextSegments.length === 1 &&
    nextSegments[0].fromStationId === nextSegments[0].toStationId
  ) {
    nextSegments[0] = {
      ...nextSegments[0],
      toStationId: stationId,
      grade: defaultGrade,
    };
  } else {
    nextSegments.push({
      id: createId('seg'),
      fromStationId: prevStationId,
      toStationId: stationId,
      waypoints: [],
      grade: defaultGrade,
    });
  }
  return nextSegments;
}

export const useTransitStore = create<TransitState>()(
  persist(
    (set, get) => ({
      schemaVersion: 1,
      language: 'th',
      theme: 'light',
      mapStyle: 'light',
      toolMode: 'draw',
      defaultGrade: 'at-grade',
      showWaypoints: false,
      rightPanelOpen: true,
      isPlaying: true,
      simSpeed: 1,
      clockMinutes: 480,
      dayOfWeek: 1,
      trainSimEnabled: true,
      trainSimSeed: 1,
      timetableOpen: false,
      timetableLineId: null,
      changelogOpen: false,
      soundEnabled: true,
      modeFilters: { ...DEFAULT_MODE_FILTERS },
      activeLineId: null,
      selectedStationId: null,
      selectedStationIds: [],
      legendOpen: false,
      settingsOpen: false,
      isFullscreen: false,
      fullscreenLinesOpen: false,
      userName: 'Transit Planner',
      userRole: 'Bangkok Sandbox',
      distanceUnit: 'km',
      speedUnit: 'kmh',
      uiScale: 100,
      appearancePreset: 'ocean',
      customPrimaryColor: '#eef5ff',
      customAccentColor: '#2563eb',
      customSystems: {},
      stations: {},
      lines: {},
      tracks: {},
      transfers: [],
      past: [],
      future: [],

      setLanguage: (language) => set({ language }),
      toggleTheme: () =>
        set((s) => {
          const nextTheme: MapTheme = s.theme === 'light' ? 'dark' : 'light';
          return {
            theme: nextTheme,
            mapStyle: s.mapStyle === 'satellite' ? 'satellite' : nextTheme,
          };
        }),
      setMapStyle: (mapStyle) =>
        set((s) => {
          if (s.soundEnabled) sfx.click();
          return {
            mapStyle,
            theme: mapStyle === 'satellite' ? s.theme : mapStyle,
          };
        }),
      setToolMode: (toolMode) =>
        set((s) => {
          if (s.soundEnabled) sfx.click();
          return {
            toolMode,
            showWaypoints: toolMode === 'waypoint',
          };
        }),
      setDefaultGrade: (defaultGrade) => set({ defaultGrade }),
      toggleShowWaypoints: () => set((s) => ({ showWaypoints: !s.showWaypoints })),
      toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
      toggleLegendOpen: () => set((s) => ({ legendOpen: !s.legendOpen })),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      setChangelogOpen: (changelogOpen) => set({ changelogOpen }),
      toggleSound: () =>
        set((s) => {
          const next = !s.soundEnabled;
          if (next) sfx.click();
          return { soundEnabled: next };
        }),
      setIsFullscreen: (isFullscreen) =>
        set((s) => ({
          isFullscreen,
          fullscreenLinesOpen: false,
          rightPanelOpen: isFullscreen ? false : s.rightPanelOpen,
        })),
      toggleFullscreenLines: () =>
        set((s) => ({ fullscreenLinesOpen: !s.fullscreenLinesOpen })),
      setUserProfile: (userName, userRole) => set({ userName, userRole }),
      setDistanceUnit: (distanceUnit) => set({ distanceUnit }),
      setSpeedUnit: (speedUnit) => set({ speedUnit }),
      setUiScale: (scale) =>
        set((s) => {
          const clamped = Math.max(85, Math.min(115, Math.round(scale)));
          if (s.soundEnabled) sfx.click();
          return { uiScale: clamped };
        }),
      setAppearancePreset: (appearancePreset) =>
        set((s) => {
          if (s.soundEnabled) sfx.click();
          return { appearancePreset };
        }),
      setCustomColors: (customPrimaryColor, customAccentColor) =>
        set({ customPrimaryColor, customAccentColor }),
      addCustomSystem: (mode, name) =>
        set((s) => {
          const trimmed = name.trim();
          if (!trimmed) return s;
          const existing = s.customSystems[mode] ?? [];
          if (existing.includes(trimmed)) return s;
          if (s.soundEnabled) sfx.click();
          return {
            customSystems: {
              ...s.customSystems,
              [mode]: [...existing, trimmed],
            },
          };
        }),
      removeCustomSystem: (mode, name) =>
        set((s) => {
          const existing = s.customSystems[mode] ?? [];
          return {
            customSystems: {
              ...s.customSystems,
              [mode]: existing.filter((x) => x !== name),
            },
          };
        }),
      togglePlaying: () =>
        set((s) => {
          const next = !s.isPlaying;
          if (s.soundEnabled) {
            if (next) sfx.dispatch();
            else sfx.click();
          }
          return { isPlaying: next };
        }),
      setSimSpeed: (simSpeed) => set({ simSpeed: Math.max(0.25, Math.min(5, simSpeed)) }),
      setClockMinutes: (minutes) =>
        set({ clockMinutes: ((minutes % 1440) + 1440) % 1440 }),
      setDayOfWeek: (day) =>
        set({ dayOfWeek: ((Math.floor(day) % 7) + 7) % 7 }),
      toggleTrainSim: () =>
        set((s) => ({ trainSimEnabled: !s.trainSimEnabled })),
      rerollTrainSim: () =>
        set((s) => ({ trainSimSeed: s.trainSimSeed + 1 })),
      advanceClock: (deltaMinutes) =>
        set((s) => {
          const raw = s.clockMinutes + deltaMinutes;
          const dayShift = Math.floor(raw / 1440);
          return {
            clockMinutes: ((raw % 1440) + 1440) % 1440,
            dayOfWeek:
              dayShift !== 0
                ? (((s.dayOfWeek + dayShift) % 7) + 7) % 7
                : s.dayOfWeek,
          };
        }),
      openTimetable: (lineId) =>
        set((s) => {
          if (s.soundEnabled) sfx.click();
          return {
            timetableOpen: true,
            timetableLineId: lineId ?? s.activeLineId ?? Object.keys(s.lines)[0] ?? null,
          };
        }),
      closeTimetable: () => set({ timetableOpen: false }),
      toggleModeFilter: (mode) =>
        set((s) => ({
          modeFilters: {
            ...s.modeFilters,
            [mode]: !s.modeFilters[mode],
          },
        })),
      setActiveLineId: (activeLineId) => set({ activeLineId }),
      setSelectedStationId: (selectedStationId) =>
        set({
          selectedStationId,
          selectedStationIds: selectedStationId ? [selectedStationId] : [],
        }),
      toggleSelectStation: (id) =>
        set((s) => {
          const exists = s.selectedStationIds.includes(id);
          const next = exists
            ? s.selectedStationIds.filter((x) => x !== id)
            : [...s.selectedStationIds, id];
          return {
            selectedStationIds: next,
            selectedStationId: next.length === 1 ? next[0] : null,
          };
        }),
      clearSelectedStations: () =>
        set({ selectedStationId: null, selectedStationIds: [] }),

      undo: () =>
        set((s) => {
          if (s.past.length === 0) return s;
          if (s.soundEnabled) sfx.undo();
          const previous = s.past[s.past.length - 1];
          const nextPast = s.past.slice(0, -1);
          const nextFuture = [
            cloneSnapshot(s.stations, s.lines, s.transfers),
            ...s.future,
          ].slice(0, MAX_HISTORY);
          return {
            stations: previous.stations,
            lines: previous.lines,
            transfers: previous.transfers ?? s.transfers,
            past: nextPast,
            future: nextFuture,
            activeLineId:
              s.activeLineId && previous.lines[s.activeLineId]
                ? s.activeLineId
                : Object.keys(previous.lines)[0] ?? null,
            selectedStationId:
              s.selectedStationId && previous.stations[s.selectedStationId]
                ? s.selectedStationId
                : null,
            selectedStationIds: s.selectedStationIds.filter((id) => previous.stations[id]),
          };
        }),

      redo: () =>
        set((s) => {
          if (s.future.length === 0) return s;
          const nextSnap = s.future[0];
          const nextFuture = s.future.slice(1);
          const nextPast = pushPast(s.past, s.stations, s.lines, s.transfers);
          return {
            stations: nextSnap.stations,
            lines: nextSnap.lines,
            transfers: nextSnap.transfers ?? s.transfers,
            past: nextPast,
            future: nextFuture,
            activeLineId:
              s.activeLineId && nextSnap.lines[s.activeLineId]
                ? s.activeLineId
                : Object.keys(nextSnap.lines)[0] ?? null,
            selectedStationId:
              s.selectedStationId && nextSnap.stations[s.selectedStationId]
                ? s.selectedStationId
                : null,
            selectedStationIds: s.selectedStationIds.filter((id) => nextSnap.stations[id]),
          };
        }),

      recordHistorySnapshot: () =>
        set((s) => ({
          past: pushPast(s.past, s.stations, s.lines, s.transfers),
          future: [],
        })),

      createLine: (input) => {
        const id = createId('line');
        const newLine: TransitLine = {
          id,
          code: input.code.trim(),
          routeNumber: input.routeNumber?.trim() || undefined,
          nameTh: input.nameTh.trim() || input.nameEn.trim() || input.code.trim() || 'สายใหม่',
          nameEn: input.nameEn.trim() || input.nameTh.trim() || input.code.trim() || 'New Line',
          mode: input.mode,
          system: input.system?.trim() || undefined,
          color: input.color,
          flagColor: input.mode === 'ferry' ? input.flagColor || input.color : undefined,
          vehicleCount: input.mode === 'train' ? 1 : 2,
          lineStyle: 'polyline',
          segments: [],
          visible: true,
        };
        set((s) => ({
          past: pushPast(s.past, s.stations, s.lines),
          future: [],
          lines: { ...s.lines, [id]: newLine },
          activeLineId: id,
          toolMode: 'draw',
        }));
        return id;
      },

      createBranchLine: (parentLineId, branchLabel, forkStationId) => {
        const state = get();
        const parent = state.lines[parentLineId];
        if (!parent) return null;
        // Flatten nesting so branches always attach to the root main line
        const rootParentId = parent.parentLineId && state.lines[parent.parentLineId]
          ? parent.parentLineId
          : parent.id;
        const rootParent = state.lines[rootParentId] ?? parent;
        const label = branchLabel.trim() || 'Branch';
        const id = createId('line');
        const forkSt = forkStationId ? state.stations[forkStationId] : undefined;
        const seedSegments: RouteSegment[] = forkSt
          ? [
              {
                id: createId('seg'),
                fromStationId: forkSt.id,
                toStationId: forkSt.id,
                waypoints: [],
                grade: forkSt.grade ?? state.defaultGrade,
              },
            ]
          : [];
        const newLine: TransitLine = {
          id,
          code: rootParent.code,
          routeNumber: rootParent.routeNumber,
          nameTh: `${rootParent.nameTh} (${label})`,
          nameEn: `${rootParent.nameEn} (${label})`,
          mode: rootParent.mode,
          system: rootParent.system,
          color: rootParent.color,
          flagColor: rootParent.flagColor,
          vehicleCount: rootParent.vehicleCount ?? 2,
          lineStyle: rootParent.lineStyle ?? 'polyline',
          parentLineId: rootParentId,
          branchLabel: label,
          branchFromStationId: forkSt?.id,
          segments: seedSegments,
          visible: true,
        };
        set((s) => ({
          past: pushPast(s.past, s.stations, s.lines),
          future: [],
          lines: { ...s.lines, [id]: newLine },
          activeLineId: id,
          toolMode: 'draw',
        }));
        if (state.soundEnabled) sfx.placeStation();
        return id;
      },

      updateLine: (lineId, patch) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          return {
            lines: {
              ...s.lines,
              [lineId]: {
                ...line,
                ...patch,
                system:
                  'system' in patch
                    ? patch.system?.trim() || undefined
                    : line.system,
              },
            },
          };
        });
      },

      deleteLine: (lineId) => {
        set((s) => {
          if (!s.lines[lineId]) return s;
          if (s.soundEnabled) sfx.delete();
          const nextLines: Record<string, TransitLine> = {};
          Object.entries(s.lines).forEach(([id, l]) => {
            if (id === lineId) return;
            nextLines[id] =
              l.parentLineId === lineId
                ? { ...l, parentLineId: undefined, branchFromStationId: undefined }
                : l;
          });

          const usedStationIds = new Set<string>();
          Object.values(nextLines).forEach((line) => {
            line.segments.forEach((seg) => {
              usedStationIds.add(seg.fromStationId);
              usedStationIds.add(seg.toStationId);
            });
          });
          const nextStations: Record<string, Station> = {};
          Object.entries(s.stations).forEach(([id, st]) => {
            if (usedStationIds.has(id)) nextStations[id] = st;
          });

          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            lines: nextLines,
            stations: nextStations,
            transfers: s.transfers.filter(
              (tr) => nextStations[tr.stationAId] && nextStations[tr.stationBId]
            ),
            activeLineId:
              s.activeLineId === lineId ? Object.keys(nextLines)[0] ?? null : s.activeLineId,
            selectedStationId:
              s.selectedStationId && !nextStations[s.selectedStationId]
                ? null
                : s.selectedStationId,
            selectedStationIds: s.selectedStationIds.filter((id) => nextStations[id]),
          };
        });
      },

      toggleLineVisibility: (lineId) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: { ...line, visible: !line.visible },
            },
          };
        });
      },

      updateLineColor: (lineId, color) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line || line.color === color) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: { ...line, color },
            },
          };
        });
      },

      updateLineFlagColor: (lineId, flagColor) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line || line.flagColor === flagColor) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: { ...line, flagColor },
            },
          };
        });
      },

      updateLineVehicleCount: (lineId, count) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          const otherTotal = Object.entries(s.lines).reduce(
            (sum, [id, l]) => sum + (id === lineId ? 0 : (l.vehicleCount ?? 2)),
            0
          );
          const allowedForLine = Math.max(0, MAX_TOTAL_VEHICLES - otherTotal);
          const clamped =
            line.mode === 'train'
              ? 1
              : Math.max(
                  0,
                  Math.min(MAX_VEHICLES_PER_LINE, allowedForLine, Math.round(count))
                );
          if ((line.vehicleCount ?? 2) === clamped) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: { ...line, vehicleCount: clamped },
            },
          };
        });
      },

      updateLineStyle: (lineId, lineStyle) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: { ...line, lineStyle },
            },
          };
        });
      },

      reorderLines: (fromLineId, toLineId) => {
        if (fromLineId === toLineId) return;
        set((s) => {
          const keys = Object.keys(s.lines);
          const fromIdx = keys.indexOf(fromLineId);
          const toIdx = keys.indexOf(toLineId);
          if (fromIdx === -1 || toIdx === -1) return s;
          if (s.soundEnabled) sfx.click();
          const reordered = [...keys];
          const [moved] = reordered.splice(fromIdx, 1);
          reordered.splice(toIdx, 0, moved);
          const nextLines: Record<string, TransitLine> = {};
          reordered.forEach((id) => {
            nextLines[id] = s.lines[id];
          });
          return { lines: nextLines };
        });
      },

      reorderGroups: (fromGroupKey, toGroupKey) => {
        if (!fromGroupKey || !toGroupKey || fromGroupKey === toGroupKey) return;
        set((s) => {
          const allLines = Object.values(s.lines);
          const groupKeys: string[] = [];
          const buckets = new Map<string, TransitLine[]>();
          allLines.forEach((line) => {
            const sys = line.system?.trim() || '';
            const key = sys || '__uncategorized__';
            let list = buckets.get(key);
            if (!list) {
              list = [];
              buckets.set(key, list);
              groupKeys.push(key);
            }
            list.push(line);
          });
          const fromIdx = groupKeys.indexOf(fromGroupKey);
          const toIdx = groupKeys.indexOf(toGroupKey);
          if (fromIdx === -1 || toIdx === -1) return s;
          if (s.soundEnabled) sfx.click();
          const reordered = [...groupKeys];
          const [moved] = reordered.splice(fromIdx, 1);
          reordered.splice(toIdx, 0, moved);
          const nextLines: Record<string, TransitLine> = {};
          reordered.forEach((gk) => {
            (buckets.get(gk) ?? []).forEach((line) => {
              nextLines[line.id] = line;
            });
          });
          return { lines: nextLines };
        });
      },

      addStandaloneStation: (coordinates) => {
        const stationId = createId('st');
        const newStation: Station = {
          id: stationId,
          code: '',
          nameTh: '',
          nameEn: '',
          coordinates,
          grade: get().defaultGrade,
          unassigned: true,
        };
        set((s) => {
          if (s.soundEnabled) sfx.placeStation();
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: { ...pruneOrphanStations(s.stations, s.lines), [stationId]: newStation },
            selectedStationId: stationId,
            selectedStationIds: [stationId],
          };
        });
        return newStation;
      },

      addStationToActiveLine: (coordinates) => {
        const state = get();
        if (!state.activeLineId) return null;
        const activeLine = state.lines[state.activeLineId];
        if (!activeLine) return null;

        const cleanStations = pruneOrphanStations(state.stations, state.lines);
        const orderedIds = getLineStationIds(activeLine);

        // Guard against accidental double-click placing a duplicate station on the same spot (~15m)
        for (const sid of orderedIds) {
          const st = cleanStations[sid];
          if (st && haversineDistanceKm(st.coordinates, coordinates) < 0.015) {
            return null;
          }
        }

        const stationId = createId('st');
        const newStation: Station = {
          id: stationId,
          code: '',
          nameTh: '',
          nameEn: '',
          coordinates,
          grade: state.defaultGrade,
        };

        // Always lock strictly to activeLineId — never guess from nearby lines/colors
        let nextSegments: RouteSegment[];
        const realSegs = activeLine.segments.filter(
          (seg) => seg.fromStationId !== seg.toStationId
        );

        if (realSegs.length === 0) {
          nextSegments = appendStationIdToSegments(
            activeLine,
            stationId,
            state.defaultGrade
          );
        } else {
          // Compare distance to start terminus, end terminus, and interior of every segment
          const startSt = cleanStations[orderedIds[0]];
          const endSt = cleanStations[orderedIds[orderedIds.length - 1]];
          const distStart = startSt
            ? haversineDistanceKm(coordinates, startSt.coordinates)
            : Infinity;
          const distEnd = endSt
            ? haversineDistanceKm(coordinates, endSt.coordinates)
            : Infinity;

          let bestSegIdx = -1;
          let bestSegDist = Infinity;
          let bestSubSegIdx = 0;

          activeLine.segments.forEach((seg, segIdx) => {
            if (seg.fromStationId === seg.toStationId) return;
            const fromSt = cleanStations[seg.fromStationId];
            const toSt = cleanStations[seg.toStationId];
            if (!fromSt || !toSt) return;
            const poly: LngLat[] = [
              fromSt.coordinates,
              ...seg.waypoints,
              toSt.coordinates,
            ];
            const hit = pointToPolylineDistanceKm(poly, coordinates);
            // Ignore clicks sitting right on top of the start/end endpoints (prefer extending)
            const isAtVeryStart = hit.segmentIdx === 0 && hit.t < 0.08;
            const isAtVeryEnd = hit.segmentIdx === poly.length - 2 && hit.t > 0.92;
            if (isAtVeryStart || isAtVeryEnd) return;
            if (hit.distKm < bestSegDist) {
              bestSegDist = hit.distKm;
              bestSegIdx = segIdx;
              bestSubSegIdx = hit.segmentIdx;
            }
          });

          const closestEndpointDist = Math.min(distStart, distEnd);
          if (bestSegIdx >= 0 && bestSegDist < closestEndpointDist * 0.85) {
            // Split the closest segment and preserve its existing curve waypoints on both sides
            const seg = activeLine.segments[bestSegIdx];
            const wpBefore = seg.waypoints.slice(0, bestSubSegIdx);
            const wpAfter = seg.waypoints.slice(bestSubSegIdx);
            nextSegments = [...activeLine.segments];
            nextSegments.splice(
              bestSegIdx,
              1,
              {
                id: createId('seg'),
                fromStationId: seg.fromStationId,
                toStationId: stationId,
                waypoints: wpBefore,
                grade: seg.grade,
              },
              {
                id: createId('seg'),
                fromStationId: stationId,
                toStationId: seg.toStationId,
                waypoints: wpAfter,
                grade: seg.grade,
              }
            );
          } else if (distStart < distEnd) {
            // Prepend before the start terminus
            nextSegments = [
              {
                id: createId('seg'),
                fromStationId: stationId,
                toStationId: orderedIds[0],
                waypoints: [],
                grade: state.defaultGrade,
              },
              ...activeLine.segments,
            ];
          } else {
            // Append after the end terminus
            nextSegments = appendStationIdToSegments(
              activeLine,
              stationId,
              state.defaultGrade
            );
          }
        }

        set((s) => {
          if (s.soundEnabled) sfx.placeStation();
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: { ...pruneOrphanStations(s.stations, s.lines), [stationId]: newStation },
            lines: {
              ...s.lines,
              [activeLine.id]: {
                ...activeLine,
                segments: nextSegments,
              },
            },
            selectedStationId: stationId,
            selectedStationIds: [stationId],
          };
        });

        return newStation;
      },

      connectExistingStationToActiveLine: (stationId) => {
        const state = get();
        if (!state.activeLineId) return;
        const activeLine = state.lines[state.activeLineId];
        const station = state.stations[stationId];
        if (!activeLine || !station) return;

        const realSegs = activeLine.segments.filter(
          (seg) => seg.fromStationId !== seg.toStationId
        );
        const alreadyInLine = realSegs.some(
          (seg) => seg.fromStationId === stationId || seg.toStationId === stationId
        );
        // PATCH 35B: If the station is NOT yet on this line, smart-insert it directly into the
        // closest segment (A→B => A→st→B) so it never yanks the line tail back to connect.
        // If it IS already in the line, keep append behavior for intentional self-interchange/loop hubs.
        const nextSegments = alreadyInLine
          ? appendStationIdToSegments(activeLine, stationId, state.defaultGrade)
          : insertStationSmartIntoLineSegments(
              activeLine,
              stationId,
              station.coordinates,
              state.stations,
              state.defaultGrade
            );
        if (nextSegments === activeLine.segments) return;

        set((s) => {
          if (s.soundEnabled) sfx.interchange();
          const curSt = s.stations[stationId];
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: curSt?.unassigned
              ? {
                  ...s.stations,
                  [stationId]: { ...curSt, unassigned: undefined },
                }
              : s.stations,
            lines: {
              ...s.lines,
              [activeLine.id]: {
                ...activeLine,
                segments: nextSegments,
              },
            },
            selectedStationId: stationId,
            selectedStationIds: [stationId],
          };
        });
      },

      moveStation: (stationId, coordinates) => {
        set((s) => {
          const st = s.stations[stationId];
          if (!st) return s;
          return {
            stations: {
              ...s.stations,
              [stationId]: { ...st, coordinates },
            },
          };
        });
      },

      updateStation: (stationId, patch) => {
        set((s) => {
          const st = s.stations[stationId];
          if (!st) return s;
          return {
            stations: {
              ...s.stations,
              [stationId]: { ...st, ...patch },
            },
          };
        });
      },

      upsertStationPlatform: (
        stationId,
        lineId,
        platform,
        doorSide,
        direction = 'outbound',
        deckIndex = 0
      ) => {
        set((s) => {
          const st = s.stations[stationId];
          if (!st) return s;
          const existing = st.platforms ?? [];
          const idx = existing.findIndex(
            (p) =>
              p.lineId === lineId &&
              (p.direction ?? 'outbound') === direction &&
              (p.deckIndex ?? 0) === deckIndex
          );
          const next = [...existing];
          const entry =
            deckIndex > 0
              ? { lineId, direction, deckIndex, platform, doorSide }
              : { lineId, direction, platform, doorSide };
          if (idx >= 0) {
            next[idx] = entry;
          } else {
            next.push(entry);
          }
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            stations: {
              ...s.stations,
              [stationId]: { ...st, platforms: next },
            },
          };
        });
      },

      deleteStation: (stationId) => {
        set((s) => {
          if (!s.stations[stationId]) return s;
          if (s.soundEnabled) sfx.delete();
          const { nextStations, nextLines } = removeStationsFromState(
            s.stations,
            s.lines,
            new Set([stationId]),
            s.defaultGrade
          );
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: nextStations,
            lines: nextLines,
            transfers: s.transfers.filter(
              (tr) => nextStations[tr.stationAId] && nextStations[tr.stationBId]
            ),
            selectedStationId:
              s.selectedStationId === stationId ? null : s.selectedStationId,
            selectedStationIds: s.selectedStationIds.filter((id) => id !== stationId),
          };
        });
      },

      deleteSelectedStations: () => {
        set((s) => {
          if (s.selectedStationIds.length === 0) return s;
          const { nextStations, nextLines } = removeStationsFromState(
            s.stations,
            s.lines,
            new Set(s.selectedStationIds),
            s.defaultGrade
          );
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: nextStations,
            lines: nextLines,
            transfers: s.transfers.filter(
              (tr) => nextStations[tr.stationAId] && nextStations[tr.stationBId]
            ),
            selectedStationId: null,
            selectedStationIds: [],
          };
        });
      },

      linkStationsTransfer: (stationAId, stationBId, linkType, label) => {
        if (stationAId === stationBId) return;
        set((s) => {
          const stA = s.stations[stationAId];
          const stB = s.stations[stationBId];
          if (!stA || !stB) return s;
          const already = s.transfers.some(
            (tr) =>
              (tr.stationAId === stationAId && tr.stationBId === stationBId) ||
              (tr.stationAId === stationBId && tr.stationBId === stationAId)
          );
          if (s.soundEnabled) sfx.interchange();

          const nextStations =
            linkType === 'separate-same-name'
              ? {
                  ...s.stations,
                  [stationBId]: {
                    ...stB,
                    nameTh: stA.nameTh,
                    nameEn: stA.nameEn,
                  },
                }
              : s.stations;

          const nextTransfers = already
            ? s.transfers.map((tr) =>
                (tr.stationAId === stationAId && tr.stationBId === stationBId) ||
                (tr.stationAId === stationBId && tr.stationBId === stationAId)
                  ? { ...tr, linkType, label: label?.trim() || tr.label }
                  : tr
              )
            : [
                ...s.transfers,
                {
                  id: createId('tr'),
                  stationAId,
                  stationBId,
                  linkType,
                  label: label?.trim() || undefined,
                },
              ];

          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: nextStations,
            transfers: nextTransfers,
          };
        });
      },

      removeTransferLink: (transferId) => {
        set((s) => {
          if (s.soundEnabled) sfx.delete();
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            transfers: s.transfers.filter((tr) => tr.id !== transferId),
          };
        });
      },

      attachLineToStation: (stationId, lineId) => {
        set((s) => {
          const st = s.stations[stationId];
          const line = s.lines[lineId];
          if (!st || !line) return s;
          const existingIds = getLineStationIds(line);
          if (existingIds.includes(stationId)) return s;
          const nextSegments = insertStationSmartIntoLineSegments(
            line,
            stationId,
            st.coordinates,
            s.stations,
            s.defaultGrade
          );
          if (s.soundEnabled) sfx.interchange();
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: st.unassigned
              ? {
                  ...s.stations,
                  [stationId]: { ...st, unassigned: undefined },
                }
              : s.stations,
            lines: {
              ...s.lines,
              [lineId]: { ...line, segments: nextSegments },
            },
          };
        });
      },

      detachLineFromStation: (stationId, lineId) => {
        set((s) => {
          const st = s.stations[stationId];
          const line = s.lines[lineId];
          if (!st || !line) return s;

          const orderedIds = getLineStationIds(line);
          if (!orderedIds.includes(stationId)) return s;

          const remainingIds = orderedIds.filter((id) => id !== stationId);
          let nextSegments: RouteSegment[] = [];

          if (remainingIds.length === 1) {
            nextSegments = [
              {
                id: createId('seg'),
                fromStationId: remainingIds[0],
                toStationId: remainingIds[0],
                waypoints: [],
                grade: line.segments[0]?.grade ?? s.defaultGrade,
              },
            ];
          } else if (remainingIds.length >= 2) {
            for (let i = 0; i < remainingIds.length - 1; i++) {
              const fromId = remainingIds[i];
              const toId = remainingIds[i + 1];
              const direct = line.segments.find(
                (seg) => seg.fromStationId === fromId && seg.toStationId === toId
              );
              if (direct) {
                nextSegments.push(direct);
              } else {
                // Stitch across the removed station while preserving waypoints from both halves
                const segIn = line.segments.find(
                  (seg) => seg.fromStationId === fromId && seg.toStationId === stationId
                );
                const segOut = line.segments.find(
                  (seg) => seg.fromStationId === stationId && seg.toStationId === toId
                );
                nextSegments.push({
                  id: createId('seg'),
                  fromStationId: fromId,
                  toStationId: toId,
                  waypoints: [...(segIn?.waypoints ?? []), ...(segOut?.waypoints ?? [])],
                  grade: segIn?.grade ?? segOut?.grade ?? s.defaultGrade,
                });
              }
            }
          }

          const nextLines = {
            ...s.lines,
            [lineId]: { ...line, segments: nextSegments },
          };
          const stillUsed = getLinesPassingStation(nextLines, stationId).length > 0;
          const nextPlatforms = st.platforms?.filter((p) => p.lineId !== lineId);
          const nextStation: Station = {
            ...st,
            unassigned: stillUsed ? undefined : true,
            platforms: nextPlatforms && nextPlatforms.length > 0 ? nextPlatforms : undefined,
          };

          if (s.soundEnabled) sfx.delete();
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: { ...s.stations, [stationId]: nextStation },
            lines: nextLines,
          };
        });
      },

      removeLineSegment: (lineId, segmentId) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          const target = line.segments.find((seg) => seg.id === segmentId);
          if (!target) return s;

          const nextSegments = line.segments.filter((seg) => seg.id !== segmentId);
          const nextLines = {
            ...s.lines,
            [lineId]: { ...line, segments: nextSegments },
          };

          const nextStations = { ...s.stations };
          [target.fromStationId, target.toStationId].forEach((sid) => {
            const st = nextStations[sid];
            if (!st) return;
            const stillUsed = getLinesPassingStation(nextLines, sid).length > 0;
            if (!stillUsed && !st.unassigned) {
              nextStations[sid] = { ...st, unassigned: true };
            }
          });

          if (s.soundEnabled) sfx.delete();
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: nextStations,
            lines: nextLines,
          };
        });
      },

      removeLineSegmentRange: (lineId, fromStationId, toStationId) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          const orderedIds = getLineStationIds(line);
          const idxA = orderedIds.indexOf(fromStationId);
          const idxB = orderedIds.indexOf(toStationId);
          if (idxA < 0 || idxB < 0 || idxA === idxB) return s;

          const lo = Math.min(idxA, idxB);
          const hi = Math.max(idxA, idxB);
          const removeIds = new Set<string>();
          let realIdx = 0;
          const affectedStationIds = new Set<string>();

          line.segments.forEach((seg) => {
            if (seg.fromStationId === seg.toStationId) return;
            if (realIdx >= lo && realIdx < hi) {
              removeIds.add(seg.id);
              affectedStationIds.add(seg.fromStationId);
              affectedStationIds.add(seg.toStationId);
            }
            realIdx++;
          });

          if (removeIds.size === 0) return s;
          const nextSegments = line.segments.filter((seg) => !removeIds.has(seg.id));
          const nextLines = {
            ...s.lines,
            [lineId]: { ...line, segments: nextSegments },
          };

          const nextStations = { ...s.stations };
          affectedStationIds.forEach((sid) => {
            const st = nextStations[sid];
            if (!st) return;
            const stillUsed = getLinesPassingStation(nextLines, sid).length > 0;
            if (!stillUsed && !st.unassigned) {
              nextStations[sid] = { ...st, unassigned: true };
            }
          });

          if (s.soundEnabled) sfx.delete();
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            stations: nextStations,
            lines: nextLines,
          };
        });
      },

      setSegmentGrade: (lineId, segmentId, grade) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: {
                ...line,
                segments: line.segments.map((seg) =>
                  seg.id === segmentId ? { ...seg, grade } : seg
                ),
              },
            },
          };
        });
      },

      setSegmentGradeRange: (lineId, fromStationId, toStationId, grade) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          const realSegs = line.segments.filter(
            (seg) => seg.fromStationId !== seg.toStationId
          );
          if (realSegs.length === 0) return s;

          const orderedIds = getLineStationIds(line);
          const idxA = orderedIds.indexOf(fromStationId);
          const idxB = orderedIds.indexOf(toStationId);
          if (idxA === -1 || idxB === -1) return s;
          const startIdx = Math.min(idxA, idxB);
          const endIdx = Math.max(idxA, idxB);
          if (startIdx === endIdx) return s;

          if (s.soundEnabled) sfx.click();
          let realCursor = -1;
          const nextSegments = line.segments.map((seg) => {
            if (seg.fromStationId === seg.toStationId) return seg;
            realCursor++;
            if (realCursor >= startIdx && realCursor < endIdx) {
              return { ...seg, grade };
            }
            return seg;
          });

          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: { ...line, segments: nextSegments },
            },
          };
        });
      },

      addWaypointToSegment: (lineId, segmentId, coordinates, insertIndex) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          if (s.soundEnabled) sfx.waypoint();
          const segments = line.segments.map((seg) => {
            if (seg.id !== segmentId) return seg;
            const waypoints = [...seg.waypoints];
            if (
              insertIndex !== undefined &&
              insertIndex >= 0 &&
              insertIndex <= waypoints.length
            ) {
              waypoints.splice(insertIndex, 0, coordinates);
            } else {
              waypoints.push(coordinates);
            }
            return { ...seg, waypoints };
          });
          return {
            past: pushPast(s.past, s.stations, s.lines),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: { ...line, segments },
            },
          };
        });
      },

      moveWaypoint: (lineId, segmentId, waypointIndex, coordinates) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          let editedSeg: RouteSegment | null = null;
          const segments = line.segments.map((seg) => {
            if (seg.id !== segmentId) return seg;
            if (!seg.waypoints[waypointIndex]) return seg;
            const waypoints = [...seg.waypoints];
            waypoints[waypointIndex] = coordinates;
            editedSeg = { ...seg, waypoints };
            return editedSeg;
          });
          if (!editedSeg || !line.trackRefs || line.trackRefs.length === 0) {
            return {
              lines: {
                ...s.lines,
                [lineId]: { ...line, segments },
              },
            };
          }
          const targetSeg = editedSeg as RouteSegment;
          const touchedTrackIds = new Set<string>();
          const nextTracks = { ...s.tracks };
          line.trackRefs.forEach((ref) => {
            const tr = nextTracks[ref.trackId];
            if (!tr) return;
            let changed = false;
            const nextSegs = tr.segments.map((ts) => {
              if (
                ts.fromStationId === targetSeg.fromStationId &&
                ts.toStationId === targetSeg.toStationId
              ) {
                changed = true;
                return { ...ts, waypoints: targetSeg.waypoints.map((w) => [w[0], w[1]] as LngLat) };
              }
              if (
                ts.fromStationId === targetSeg.toStationId &&
                ts.toStationId === targetSeg.fromStationId
              ) {
                changed = true;
                return {
                  ...ts,
                  waypoints: [...targetSeg.waypoints].reverse().map((w) => [w[0], w[1]] as LngLat),
                };
              }
              return ts;
            });
            if (changed) {
              nextTracks[ref.trackId] = { ...tr, segments: nextSegs };
              touchedTrackIds.add(ref.trackId);
            }
          });
          const nextLines: Record<string, TransitLine> = {
            ...s.lines,
            [lineId]: { ...line, segments },
          };
          if (touchedTrackIds.size > 0) {
            Object.values(s.lines).forEach((other) => {
              if (other.id === lineId || !other.trackRefs?.length) return;
              if (other.trackRefs.some((r) => touchedTrackIds.has(r.trackId))) {
                nextLines[other.id] = {
                  ...other,
                  segments: resolveChainedTrackSegments(nextTracks, other.trackRefs, other.id),
                };
              }
            });
          }
          return { tracks: nextTracks, lines: nextLines };
        });
      },

      removeWaypoint: (lineId, segmentId, waypointIndex) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          if (s.soundEnabled) sfx.delete();
          let editedSeg: RouteSegment | null = null;
          const segments = line.segments.map((seg) => {
            if (seg.id !== segmentId) return seg;
            const waypoints = seg.waypoints.filter((_, idx) => idx !== waypointIndex);
            editedSeg = { ...seg, waypoints };
            return editedSeg;
          });
          const nextLines: Record<string, TransitLine> = {
            ...s.lines,
            [lineId]: { ...line, segments },
          };
          const nextTracks = { ...s.tracks };
          if (editedSeg && line.trackRefs?.length) {
            const targetSeg = editedSeg as RouteSegment;
            const touchedTrackIds = new Set<string>();
            line.trackRefs.forEach((ref) => {
              const tr = nextTracks[ref.trackId];
              if (!tr) return;
              let changed = false;
              const nextSegs = tr.segments.map((ts) => {
                if (
                  ts.fromStationId === targetSeg.fromStationId &&
                  ts.toStationId === targetSeg.toStationId
                ) {
                  changed = true;
                  return { ...ts, waypoints: targetSeg.waypoints.map((w) => [w[0], w[1]] as LngLat) };
                }
                if (
                  ts.fromStationId === targetSeg.toStationId &&
                  ts.toStationId === targetSeg.fromStationId
                ) {
                  changed = true;
                  return {
                    ...ts,
                    waypoints: [...targetSeg.waypoints].reverse().map((w) => [w[0], w[1]] as LngLat),
                  };
                }
                return ts;
              });
              if (changed) {
                nextTracks[ref.trackId] = { ...tr, segments: nextSegs };
                touchedTrackIds.add(ref.trackId);
              }
            });
            if (touchedTrackIds.size > 0) {
              Object.values(s.lines).forEach((other) => {
                if (other.id === lineId || !other.trackRefs?.length) return;
                if (other.trackRefs.some((r) => touchedTrackIds.has(r.trackId))) {
                  nextLines[other.id] = {
                    ...other,
                    segments: resolveChainedTrackSegments(nextTracks, other.trackRefs, other.id),
                  };
                }
              });
            }
          }
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            tracks: nextTracks,
            lines: nextLines,
          };
        });
      },

      addWaypointToTransfer: (transferId, coordinates, insertIndex) => {
        set((s) => {
          const idx = s.transfers.findIndex((t) => t.id === transferId);
          if (idx === -1) return s;
          if (s.soundEnabled) sfx.waypoint();
          const next = [...s.transfers];
          const tr = next[idx];
          const wps = [...(tr.waypoints ?? [])];
          if (insertIndex !== undefined && insertIndex >= 0 && insertIndex <= wps.length) {
            wps.splice(insertIndex, 0, coordinates);
          } else {
            wps.push(coordinates);
          }
          next[idx] = { ...tr, waypoints: wps };
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            transfers: next,
          };
        });
      },

      moveTransferWaypoint: (transferId, waypointIndex, coordinates) => {
        set((s) => {
          const idx = s.transfers.findIndex((t) => t.id === transferId);
          if (idx === -1) return s;
          const tr = s.transfers[idx];
          const wps = [...(tr.waypoints ?? [])];
          if (!wps[waypointIndex]) return s;
          wps[waypointIndex] = coordinates;
          const next = [...s.transfers];
          next[idx] = { ...tr, waypoints: wps };
          return { transfers: next };
        });
      },

      removeTransferWaypoint: (transferId, waypointIndex) => {
        set((s) => {
          const idx = s.transfers.findIndex((t) => t.id === transferId);
          if (idx === -1) return s;
          if (s.soundEnabled) sfx.delete();
          const tr = s.transfers[idx];
          const wps = (tr.waypoints ?? []).filter((_, i) => i !== waypointIndex);
          const next = [...s.transfers];
          next[idx] = { ...tr, waypoints: wps };
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            transfers: next,
          };
        });
      },

      promoteLineToTrack: (lineId, nameTh, nameEn) => {
        const state = useTransitStore.getState();
        const line = state.lines[lineId];
        if (!line || line.segments.filter((s) => s.fromStationId !== s.toStationId).length === 0) {
          return null;
        }
        const trackId = createId('track');
        const track: TransitTrack = {
          id: trackId,
          nameTh: nameTh?.trim() || line.nameTh || line.code || 'รางกลาง',
          nameEn: nameEn?.trim() || line.nameEn || line.code || 'Track Corridor',
          mode: line.mode,
          segments: structuredClone(line.segments.filter((s) => s.fromStationId !== s.toStationId)),
        };
        set((s) => {
          if (s.soundEnabled) sfx.interchange();
          const curLine = s.lines[lineId];
          if (!curLine) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            tracks: { ...s.tracks, [trackId]: track },
            lines: {
              ...s.lines,
              [lineId]: { ...curLine, trackRefs: [{ trackId }] },
            },
          };
        });
        return trackId;
      },

      createTrack: (input) => {
        const id = createId('track');
        const track: TransitTrack = {
          id,
          nameTh: input.nameTh.trim() || 'รางใหม่',
          nameEn: input.nameEn.trim() || 'New Track',
          mode: input.mode,
          segments: [],
        };
        set((s) => {
          if (s.soundEnabled) sfx.click();
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            tracks: { ...s.tracks, [id]: track },
          };
        });
        return id;
      },

      updateTrack: (trackId, patch) => {
        set((s) => {
          const existing = s.tracks[trackId];
          if (!existing) return s;
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            tracks: { ...s.tracks, [trackId]: { ...existing, ...patch } },
          };
        });
      },

      deleteTrack: (trackId) => {
        set((s) => {
          const existing = s.tracks[trackId];
          if (!existing) return s;
          if (s.soundEnabled) sfx.delete();
          // Detach/Bake current resolved segments into every line using this track so no line is ever lost
          const nextLines: Record<string, TransitLine> = {};
          Object.values(s.lines).forEach((line) => {
            if (!line.trackRefs?.some((r) => r.trackId === trackId)) {
              nextLines[line.id] = line;
              return;
            }
            const remainingRefs = line.trackRefs.filter((r) => r.trackId !== trackId);
            nextLines[line.id] = {
              ...line,
              trackRefs: remainingRefs.length > 0 ? remainingRefs : undefined,
              // Keep baked segments intact!
              segments: structuredClone(line.segments),
            };
          });
          const nextTracks = { ...s.tracks };
          delete nextTracks[trackId];
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            tracks: nextTracks,
            lines: nextLines,
          };
        });
      },

      setLineTrackRefs: (lineId, trackRefs) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          if (s.soundEnabled) sfx.toggle();
          const cleaned = trackRefs.filter((r) => Boolean(s.tracks[r.trackId]));
          if (cleaned.length === 0) {
            return {
              past: pushPast(s.past, s.stations, s.lines, s.transfers),
              future: [],
              lines: {
                ...s.lines,
                [lineId]: { ...line, trackRefs: undefined },
              },
            };
          }
          const resolvedSegments = resolveChainedTrackSegments(s.tracks, cleaned, lineId);
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: {
                ...line,
                trackRefs: cleaned,
                segments: resolvedSegments.length > 0 ? resolvedSegments : line.segments,
              },
            },
          };
        });
      },

      appendTrackSliceToLine: (lineId, trackId, fromStationId, toStationId) => {
        set((s) => {
          const line = s.lines[lineId];
          const tr = s.tracks[trackId];
          if (!line || !tr || !fromStationId || !toStationId || fromStationId === toStationId) {
            return s;
          }
          const slice = resolveTrackRefSegments(
            tr,
            { trackId, fromStationId, toStationId },
            `${lineId}_slice_${Date.now().toString(36)}`
          );
          if (slice.length === 0) return s;

          if (s.soundEnabled) sfx.interchange();
          const realExisting = line.segments.filter(
            (seg) => seg.fromStationId !== seg.toStationId
          );
          let nextSegments: RouteSegment[];
          if (realExisting.length === 0) {
            nextSegments = slice;
          } else {
            const headId = realExisting[0].fromStationId;
            const tailId = realExisting[realExisting.length - 1].toStationId;
            const sliceStartId = slice[0].fromStationId;
            const sliceEndId = slice[slice.length - 1].toStationId;

            if (sliceStartId === tailId) {
              // Exact tail continuation
              nextSegments = [...realExisting, ...slice];
            } else if (sliceEndId === headId) {
              // Exact head continuation
              nextSegments = [...slice, ...realExisting];
            } else {
              // Pick the closer endpoint and add a connector segment if needed
              const tailSt = s.stations[tailId];
              const headSt = s.stations[headId];
              const sStartSt = s.stations[sliceStartId];
              const sEndSt = s.stations[sliceEndId];
              const dTail =
                tailSt && sStartSt
                  ? haversineDistanceKm(tailSt.coordinates, sStartSt.coordinates)
                  : Number.POSITIVE_INFINITY;
              const dHead =
                headSt && sEndSt
                  ? haversineDistanceKm(headSt.coordinates, sEndSt.coordinates)
                  : Number.POSITIVE_INFINITY;

              if (dHead < dTail) {
                const connector: RouteSegment = {
                  id: createId('seg'),
                  fromStationId: sliceEndId,
                  toStationId: headId,
                  waypoints: [],
                  grade: s.defaultGrade,
                };
                nextSegments = [...slice, connector, ...realExisting];
              } else {
                const connector: RouteSegment = {
                  id: createId('seg'),
                  fromStationId: tailId,
                  toStationId: sliceStartId,
                  waypoints: [],
                  grade: s.defaultGrade,
                };
                nextSegments = [...realExisting, connector, ...slice];
              }
            }
          }

          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: {
                ...line,
                segments: nextSegments,
              },
            },
          };
        });
      },

      copySegmentSliceFromLine: (targetLineId, sourceLineId, fromStationId, toStationId) => {
        set((s) => {
          const targetLine = s.lines[targetLineId];
          const sourceLine = s.lines[sourceLineId];
          if (
            !targetLine ||
            !sourceLine ||
            targetLineId === sourceLineId ||
            !fromStationId ||
            !toStationId ||
            fromStationId === toStationId
          ) {
            return s;
          }
          const virtualTrack: TransitTrack = {
            id: sourceLine.id,
            mode: sourceLine.mode,
            nameTh: sourceLine.nameTh,
            nameEn: sourceLine.nameEn,
            segments: sourceLine.segments,
          };
          const slice = resolveTrackRefSegments(
            virtualTrack,
            { trackId: sourceLine.id, fromStationId, toStationId },
            `${targetLineId}_cp_${Date.now().toString(36)}`
          );
          if (slice.length === 0) return s;

          if (s.soundEnabled) sfx.interchange();
          const realExisting = targetLine.segments.filter(
            (seg) => seg.fromStationId !== seg.toStationId
          );
          const reverseSegs = (segs: RouteSegment[]): RouteSegment[] =>
            [...segs].reverse().map((seg, idx) => ({
              ...seg,
              id: createId(`seg_r${idx}`),
              fromStationId: seg.toStationId,
              toStationId: seg.fromStationId,
              waypoints: [...seg.waypoints].reverse().map((w) => [w[0], w[1]] as LngLat),
            }));

          let nextSegments: RouteSegment[];
          if (realExisting.length === 0) {
            nextSegments = slice;
          } else {
            const headId = realExisting[0].fromStationId;
            const tailId = realExisting[realExisting.length - 1].toStationId;
            const sliceStartId = slice[0].fromStationId;
            const sliceEndId = slice[slice.length - 1].toStationId;

            if (sliceStartId === tailId) {
              // Exact tail continuation (forward)
              nextSegments = [...realExisting, ...slice];
            } else if (sliceEndId === tailId) {
              // Exact tail continuation (reversed slice: e.g. tail B + slice A→B becomes ...→B→A)
              nextSegments = [...realExisting, ...reverseSegs(slice)];
            } else if (sliceEndId === headId) {
              // Exact head continuation (forward)
              nextSegments = [...slice, ...realExisting];
            } else if (sliceStartId === headId) {
              // Exact head continuation (reversed slice: e.g. slice KTA→DMK + KTA→BKK becomes DMK→KTA→BKK)
              nextSegments = [...reverseSegs(slice), ...realExisting];
            } else {
              // No shared endpoint: pick whichever end (head vs tail) & slice orientation is closest
              const tailSt = s.stations[tailId];
              const headSt = s.stations[headId];
              const sStartSt = s.stations[sliceStartId];
              const sEndSt = s.stations[sliceEndId];
              const dist = (a?: Station, b?: Station) =>
                a && b ? haversineDistanceKm(a.coordinates, b.coordinates) : Number.POSITIVE_INFINITY;

              const opts = [
                { mode: 'tail-fwd' as const, d: dist(tailSt, sStartSt) },
                { mode: 'tail-rev' as const, d: dist(tailSt, sEndSt) },
                { mode: 'head-fwd' as const, d: dist(headSt, sEndSt) },
                { mode: 'head-rev' as const, d: dist(headSt, sStartSt) },
              ].sort((a, b) => a.d - b.d);

              const best = opts[0].mode;
              if (best === 'tail-fwd') {
                nextSegments = [...realExisting, ...slice];
              } else if (best === 'tail-rev') {
                nextSegments = [...realExisting, ...reverseSegs(slice)];
              } else if (best === 'head-fwd') {
                nextSegments = [...slice, ...realExisting];
              } else {
                nextSegments = [...reverseSegs(slice), ...realExisting];
              }
            }
          }

          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [targetLineId]: {
                ...targetLine,
                segments: nextSegments,
              },
            },
          };
        });
      },

      updateStationsGrade: (stationIds, grade) => {
        if (stationIds.length === 0) return;
        set((s) => {
          const nextStations = { ...s.stations };
          let changed = false;
          for (const sid of stationIds) {
            const st = nextStations[sid];
            if (!st) continue;
            nextStations[sid] = { ...st, grade };
            changed = true;
          }
          if (!changed) return s;
          if (s.soundEnabled) sfx.toggle();
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            stations: nextStations,
          };
        });
      },

      toggleLineSkippedStation: (lineId, stationId) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          if (s.soundEnabled) sfx.toggle();
          const cur = line.skippedStationIds ?? [];
          const next = cur.includes(stationId)
            ? cur.filter((id) => id !== stationId)
            : [...cur, stationId];
          return {
            past: pushPast(s.past, s.stations, s.lines, s.transfers),
            future: [],
            lines: {
              ...s.lines,
              [lineId]: {
                ...line,
                skippedStationIds: next.length > 0 ? next : undefined,
              },
            },
          };
        });
      },

      importProjectData: (raw) => {
        if (!raw || typeof raw !== 'object') return false;
        const data = raw as Record<string, unknown>;
        if (
          data.schemaVersion !== 1 ||
          typeof data.stations !== 'object' ||
          data.stations === null ||
          typeof data.lines !== 'object' ||
          data.lines === null
        ) {
          return false;
        }
        const rawStationsIn = data.stations as Record<string, Station>;
        const rawLines = data.lines as Record<string, TransitLine>;
        const tracks =
          data.tracks && typeof data.tracks === 'object'
            ? (data.tracks as Record<string, TransitTrack>)
            : {};
        const rawStations = pruneOrphanStations(rawStationsIn, rawLines);
        const usedStationIds = new Set<string>();
        Object.values(rawLines).forEach((line) => {
          line.segments.forEach((seg) => {
            usedStationIds.add(seg.fromStationId);
            usedStationIds.add(seg.toStationId);
          });
        });
        const stations: Record<string, Station> = {};
        Object.entries(rawStations).forEach(([sid, st]) => {
          stations[sid] =
            st.unassigned && usedStationIds.has(sid) ? { ...st, unassigned: undefined } : st;
        });
        const lines: Record<string, TransitLine> = {};
        Object.entries(rawLines).forEach(([lid, line]) => {
          const validSkipped = line.skippedStationIds?.filter((sid) => Boolean(stations[sid]));
          lines[lid] =
            line.skippedStationIds !== undefined
              ? {
                  ...line,
                  skippedStationIds: validSkipped && validSkipped.length > 0 ? validSkipped : undefined,
                }
              : line;
        });
        const rawTransfers = Array.isArray(data.transfers)
          ? (data.transfers as StationTransferLink[])
          : [];
        const transfers = rawTransfers.filter(
          (tr) => tr && stations[tr.stationAId] && stations[tr.stationBId]
        );
        set((s) => ({
          past: pushPast(s.past, s.stations, s.lines, s.transfers),
          future: [],
          stations,
          lines,
          tracks,
          transfers,
          activeLineId: Object.keys(lines)[0] ?? null,
          selectedStationId: null,
          selectedStationIds: [],
        }));
        return true;
      },

      clearAll: () =>
        set((s) => ({
          past: pushPast(s.past, s.stations, s.lines, s.transfers),
          future: [],
          stations: {},
          lines: {},
          tracks: {},
          transfers: [],
          activeLineId: null,
          selectedStationId: null,
          selectedStationIds: [],
        })),
    }),
    {
      name: 'metroprologue_state_v1',
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (!state.tracks || typeof state.tracks !== 'object') {
          state.tracks = {};
        }
        const cleaned = pruneOrphanStations(state.stations, state.lines);
        if (Object.keys(cleaned).length !== Object.keys(state.stations).length) {
          state.stations = cleaned;
        }
        if (!Array.isArray(state.transfers)) {
          state.transfers = [];
        } else {
          state.transfers = state.transfers.filter(
            (tr) => tr && cleaned[tr.stationAId] && cleaned[tr.stationBId]
          );
        }
        if (state.toolMode !== 'waypoint') {
          state.showWaypoints = false;
        }
      },
      partialize: (state) => ({
        schemaVersion: state.schemaVersion,
        language: state.language,
        theme: state.theme,
        mapStyle: state.mapStyle,
        soundEnabled: state.soundEnabled,
        defaultGrade: state.defaultGrade,
        showWaypoints: state.showWaypoints,
        rightPanelOpen: state.rightPanelOpen,
        modeFilters: state.modeFilters,
        userName: state.userName,
        userRole: state.userRole,
        distanceUnit: state.distanceUnit,
        speedUnit: state.speedUnit,
        uiScale: state.uiScale,
        appearancePreset: state.appearancePreset,
        customPrimaryColor: state.customPrimaryColor,
        customAccentColor: state.customAccentColor,
        customSystems: state.customSystems,
        activeLineId: state.activeLineId,
        stations: state.stations,
        lines: state.lines,
        tracks: state.tracks,
        transfers: state.transfers,
      }),
    }
  )
);
