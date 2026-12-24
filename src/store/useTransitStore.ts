import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Language,
  LngLat,
  MapTheme,
  RouteSegment,
  Station,
  ToolMode,
  TrackGrade,
  TransitLine,
  TransitMode,
} from '../types/transit';

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

interface CreateLineInput {
  code: string;
  nameTh: string;
  nameEn: string;
  mode: TransitMode;
  color: string;
  flagColor?: string;
}

interface TransitState {
  schemaVersion: 1;
  language: Language;
  theme: MapTheme;
  toolMode: ToolMode;
  showWaypoints: boolean;
  activeLineId: string | null;
  selectedStationId: string | null;
  stations: Record<string, Station>;
  lines: Record<string, TransitLine>;

  // UI Actions
  setLanguage: (lang: Language) => void;
  toggleTheme: () => void;
  setToolMode: (mode: ToolMode) => void;
  toggleShowWaypoints: () => void;
  setActiveLineId: (id: string | null) => void;
  setSelectedStationId: (id: string | null) => void;

  // Line Actions
  createLine: (input: CreateLineInput) => string;
  deleteLine: (lineId: string) => void;
  toggleLineVisibility: (lineId: string) => void;
  updateLineColor: (lineId: string, color: string) => void;

  // Station & Segment Actions
  addStationToActiveLine: (coordinates: LngLat, defaultGrade?: TrackGrade) => Station | null;
  moveStation: (stationId: string, coordinates: LngLat) => void;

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

  // Reset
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

export const useTransitStore = create<TransitState>()(
  persist(
    (set, get) => ({
      schemaVersion: 1,
      language: 'th',
      theme: 'light',
      toolMode: 'draw',
      showWaypoints: true,
      activeLineId: null,
      selectedStationId: null,
      stations: {},
      lines: {},

      setLanguage: (language) => set({ language }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
      setToolMode: (toolMode) => set({ toolMode }),
      toggleShowWaypoints: () => set((s) => ({ showWaypoints: !s.showWaypoints })),
      setActiveLineId: (activeLineId) => set({ activeLineId }),
      setSelectedStationId: (selectedStationId) => set({ selectedStationId }),

      createLine: (input) => {
        const id = createId('line');
        const newLine: TransitLine = {
          id,
          code: input.code.trim() || input.mode.slice(0, 3).toUpperCase(),
          nameTh: input.nameTh.trim() || input.nameEn.trim() || input.code.trim() || 'สายใหม่',
          nameEn: input.nameEn.trim() || input.nameTh.trim() || input.code.trim() || 'New Line',
          mode: input.mode,
          color: input.color,
          flagColor: input.mode === 'ferry' ? input.flagColor || input.color : undefined,
          segments: [],
          visible: true,
        };
        set((s) => ({
          lines: { ...s.lines, [id]: newLine },
          activeLineId: id,
          toolMode: 'draw',
        }));
        return id;
      },

      deleteLine: (lineId) => {
        set((s) => {
          const nextLines = { ...s.lines };
          delete nextLines[lineId];

          // Remove orphan stations that no longer belong to any line
          const usedStationIds = new Set<string>();
          Object.values(nextLines).forEach((line) => {
            line.segments.forEach((seg) => {
              usedStationIds.add(seg.fromStationId);
              usedStationIds.add(seg.toStationId);
            });
          });
          const nextStations: Record<string, Station> = {};
          Object.entries(s.stations).forEach(([id, st]) => {
            if (usedStationIds.has(id)) {
              nextStations[id] = st;
            }
          });

          return {
            lines: nextLines,
            stations: nextStations,
            activeLineId:
              s.activeLineId === lineId ? Object.keys(nextLines)[0] ?? null : s.activeLineId,
            selectedStationId:
              s.selectedStationId && !nextStations[s.selectedStationId]
                ? null
                : s.selectedStationId,
          };
        });
      },

      toggleLineVisibility: (lineId) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          return {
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
          if (!line) return s;
          return {
            lines: {
              ...s.lines,
              [lineId]: { ...line, color },
            },
          };
        });
      },

      addStationToActiveLine: (coordinates, defaultGrade = 'at-grade') => {
        const state = get();
        if (!state.activeLineId) return null;
        const activeLine = state.lines[state.activeLineId];
        if (!activeLine) return null;

        const nextIndex = Object.keys(state.stations).length + 1;
        const stationNumber = getLineStationIds(activeLine).length + 1;
        const stationId = createId('st');
        const newStation: Station = {
          id: stationId,
          code: `${activeLine.code}${stationNumber}`,
          nameTh: `สถานี ${nextIndex}`,
          nameEn: `Station ${nextIndex}`,
          coordinates,
          exits: [],
        };

        const prevStationId = getLastStationIdOfLine(activeLine);
        const nextSegments: RouteSegment[] = [...activeLine.segments];

        if (prevStationId === null) {
          // First station on the line: seed a zero-length anchor segment?
          // Better: keep station in state using a self-anchor segment until second station is added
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
          // Replace anchor segment with first real segment connecting station 1 -> station 2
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

        set((s) => ({
          stations: { ...s.stations, [stationId]: newStation },
          lines: {
            ...s.lines,
            [activeLine.id]: {
              ...activeLine,
              segments: nextSegments,
            },
          },
          selectedStationId: stationId,
        }));

        return newStation;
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

      addWaypointToSegment: (lineId, segmentId, coordinates, insertIndex) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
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
          const segments = line.segments.map((seg) => {
            if (seg.id !== segmentId) return seg;
            if (!seg.waypoints[waypointIndex]) return seg;
            const waypoints = [...seg.waypoints];
            waypoints[waypointIndex] = coordinates;
            return { ...seg, waypoints };
          });
          return {
            lines: {
              ...s.lines,
              [lineId]: { ...line, segments },
            },
          };
        });
      },

      removeWaypoint: (lineId, segmentId, waypointIndex) => {
        set((s) => {
          const line = s.lines[lineId];
          if (!line) return s;
          const segments = line.segments.map((seg) => {
            if (seg.id !== segmentId) return seg;
            const waypoints = seg.waypoints.filter((_, idx) => idx !== waypointIndex);
            return { ...seg, waypoints };
          });
          return {
            lines: {
              ...s.lines,
              [lineId]: { ...line, segments },
            },
          };
        });
      },

      clearAll: () =>
        set({
          stations: {},
          lines: {},
          activeLineId: null,
          selectedStationId: null,
        }),
    }),
    {
      name: 'metroprologue_state_v1',
      partialize: (state) => ({
        schemaVersion: state.schemaVersion,
        language: state.language,
        theme: state.theme,
        showWaypoints: state.showWaypoints,
        activeLineId: state.activeLineId,
        stations: state.stations,
        lines: state.lines,
      }),
    }
  )
);
