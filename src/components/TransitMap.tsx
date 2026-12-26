import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  BANGKOK_CENTER,
  MODE_META,
  type LngLat,
  type MapStyle,
  type MapTheme,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import {
  getCombinedStationCodes,
  getLineStationIds,
  getLinesPassingStation,
  getStationPassagesInLine,
  isLineClosedLoop,
  isLineShown,
  useTransitStore,
} from '../store/useTransitStore';
import {
  useFollowStore,
  type FollowedVehicleSnapshot,
} from '../store/useFollowStore';
import {
  findBestWaypointInsertIndex,
  polylineDistanceKm,
  samplePolylineAt,
  smoothPolyline,
} from '../utils/geometry';
import { TRANSLATIONS } from '../i18n/translations';
import { registerMapInstance } from '../utils/mapBridge';
import {
  formatPipeHtml,
  splitPipeLines,
  stripPipeBreaks,
} from '../utils/textBreak';
import { resolveTimetableProfile } from '../constants/timetables';
import {
  buildDwellIntervals,
  computeActiveLoopVehicles,
  computeStationFracs,
  computeStationOffsetMin,
  computeTotalLineTravelMin,
  getActiveLineSpan,
  getActiveScheduledTrips,
  getEffectiveStationDwellMin,
  isStationOpenAt,
  mapTimeFracToDistFrac,
  parseHHMMToMinutes,
  type DwellInterval,
} from '../utils/clock';
import {
  computeResolvedTripSchedule,
  computeTrainTripVariance,
  resolveLiveTrainPosition,
} from '../utils/trainSim';
import { getStationPairKey, offsetPolylineMeters } from '../utils/tracks';
import { sfx } from '../utils/sound';
import { ensureVehicleSprite } from '../utils/vehicleSprites';

const SATELLITE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'esri-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
  },
  layers: [
    {
      id: 'esri-satellite-layer',
      type: 'raster',
      source: 'esri-satellite',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

const MAP_STYLES: Record<MapStyle, string | maplibregl.StyleSpecification> = {
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  satellite: SATELLITE_STYLE,
};

const LINES_SOURCE_ID = 'transit-lines-source';
const UNDERGROUND_LAYER_ID = 'transit-lines-underground';
const AT_GRADE_OUTLINE_ID = 'transit-lines-at-grade-outline';
const AT_GRADE_LAYER_ID = 'transit-lines-at-grade';
const ELEVATED_CASING_ID = 'transit-lines-elevated-casing';
const ELEVATED_LAYER_ID = 'transit-lines-elevated';
const LINES_HIT_LAYER_ID = 'transit-lines-hit-layer';
const TRANSFERS_SOURCE_ID = 'transit-transfers-source';
const TRANSFERS_CASING_ID = 'transit-transfers-casing';
const TRANSFERS_LAYER_ID = 'transit-transfers-layer';
const TRANSFERS_HIT_LAYER_ID = 'transit-transfers-hit-layer';
const VEHICLES_SOURCE_ID = 'transit-vehicles-source';
const VEHICLES_LAYER_ID = 'transit-vehicles-layer';

function buildFullLinePolyline(
  line: TransitLine,
  stations: Record<string, { coordinates: LngLat }>,
  startIdx = 0,
  endIdx?: number
): LngLat[] {
  const realSegs = line.segments.filter((s) => s.fromStationId !== s.toStationId);
  const sliced =
    endIdx !== undefined ? realSegs.slice(startIdx, endIdx) : realSegs.slice(startIdx);
  if (sliced.length === 0) return [];
  const points: LngLat[] = [];
  let prevToId: string | null = null;
  sliced.forEach((seg) => {
    const fromSt = stations[seg.fromStationId];
    const toSt = stations[seg.toStationId];
    if (!fromSt || !toSt) return;
    if (prevToId === null || seg.fromStationId !== prevToId) {
      points.push(fromSt.coordinates);
    }
    seg.waypoints.forEach((wp) => points.push(wp));
    points.push(toSt.coordinates);
    prevToId = seg.toStationId;
  });
  return line.lineStyle === 'smooth' ? smoothPolyline(points, 8) : points;
}

function buildLinesGeoJSON(
  lines: Record<string, TransitLine>,
  stations: Record<
    string,
    {
      coordinates: LngLat;
      serviceStatus?: 'default' | 'closed' | 'custom';
      openTime?: string;
      closeTime?: string;
      grade?: 'elevated' | 'at-grade' | 'underground';
    }
  >,
  modeFilters: Record<TransitMode, boolean>,
  clockMinutes: number
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  const features: GeoJSON.Feature<GeoJSON.LineString>[] = [];
  const visibleLines = Object.values(lines).filter((l) => isLineShown(l, modeFilters));

  // First pass: map canonical station pairs -> ordered line IDs sharing that physical segment
  // and record the continuous travel direction of the FIRST (reference) line on each pair
  // so adjacent segments never flip 180° across the 45° diagonal (fixes Phaya Thai top/bottom swap).
  const pairLinesMap = new Map<string, string[]>();
  const pairRefFromMap = new Map<string, string>();
  visibleLines.forEach((line) => {
    line.segments.forEach((seg) => {
      if (seg.fromStationId === seg.toStationId) return;
      if (!stations[seg.fromStationId] || !stations[seg.toStationId]) return;
      const pk = getStationPairKey(seg.fromStationId, seg.toStationId);
      let list = pairLinesMap.get(pk);
      if (!list) {
        list = [];
        pairLinesMap.set(pk, list);
        pairRefFromMap.set(pk, seg.fromStationId);
      }
      if (!list.includes(line.id)) {
        list.push(line.id);
      }
    });
  });

  // Reverse draw order so the TOP line in the left sidebar renders on TOP of the map in MapLibre
  [...visibleLines].reverse().forEach((line) => {
    const span = getActiveLineSpan(line, stations, clockMinutes);
    let realSegIdx = 0;
    const prepared: Array<{
      seg: TransitLine['segments'][number];
      fromGrade: string;
      toGrade: string;
      closed: boolean;
      coords: LngLat[];
    }> = [];

    line.segments.forEach((seg) => {
      if (seg.fromStationId === seg.toStationId) return;
      const fromSt = stations[seg.fromStationId];
      const toSt = stations[seg.toStationId];
      if (!fromSt || !toSt) {
        realSegIdx++;
        return;
      }

      const closed =
        !span.canOperate || realSegIdx < span.startIdx || realSegIdx >= span.endIdx;
      realSegIdx++;

      const fromGrade = fromSt.grade ?? 'at-grade';
      const toGrade = toSt.grade ?? 'at-grade';

      const rawCoords: LngLat[] = [
        fromSt.coordinates,
        ...seg.waypoints,
        toSt.coordinates,
      ];
      let coords =
        line.lineStyle === 'smooth' ? smoothPolyline(rawCoords, 10) : [...rawCoords];

      const pk = getStationPairKey(seg.fromStationId, seg.toStationId);
      const sharing = pairLinesMap.get(pk);
      if (sharing && sharing.length > 1) {
        const slot = sharing.indexOf(line.id);
        // PATCH 36B: Use the first sharing line's continuous travel direction (never flips at 45°!)
        const refFromId = pairRefFromMap.get(pk);
        const dirSign = refFromId === undefined || seg.fromStationId === refFromId ? 1 : -1;
        // Tight corridor lane spacing so parallel tracks sit neatly bundled around central hubs
        const laneStep = Math.min(6.5, 78 / Math.max(1, sharing.length - 1));
        const offsetMeters = (slot - (sharing.length - 1) / 2) * laneStep * dirSign;
        coords = offsetPolylineMeters(coords, offsetMeters);
      }

      prepared.push({ seg, fromGrade, toGrade, closed, coords });
    });

    // PATCH 36B: Snap shared station vertices between consecutive segments of the same line
    // so parallel tracks join seamlessly with zero gap at any zoom level (e.g. Krung Thep Aphiwat).
    for (let i = 1; i < prepared.length; i++) {
      const prev = prepared[i - 1];
      const curr = prepared[i];
      if (
        prev.seg.toStationId === curr.seg.fromStationId &&
        prev.coords.length >= 2 &&
        curr.coords.length >= 2
      ) {
        const endPrev = prev.coords[prev.coords.length - 1];
        const startCurr = curr.coords[0];
        const joinPt: LngLat = [
          (endPrev[0] + startCurr[0]) * 0.5,
          (endPrev[1] + startCurr[1]) * 0.5,
        ];
        prev.coords[prev.coords.length - 1] = joinPt;
        curr.coords[0] = joinPt;
      }
    }

    prepared.forEach(({ seg, fromGrade, toGrade, closed, coords }) => {
      if (fromGrade === toGrade || coords.length < 2) {
        features.push({
          type: 'Feature',
          properties: {
            lineId: line.id,
            segmentId: seg.id,
            color: line.color,
            width: MODE_META[line.mode].lineWidth,
            mode: line.mode,
            grade: fromGrade,
            closed,
          },
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
        });
      } else {
        // Exact distance midpoint transition between differing station grades
        const totalDist = polylineDistanceKm(coords);
        const halfDist = totalDist * 0.5;
        let acc = 0;
        const firstHalf: LngLat[] = [coords[0]];
        const secondHalf: LngLat[] = [];
        let splitDone = false;

        for (let ci = 1; ci < coords.length; ci++) {
          const prev = coords[ci - 1];
          const curr = coords[ci];
          const segDist = polylineDistanceKm([prev, curr]);
          if (!splitDone && acc + segDist >= halfDist) {
            const t = segDist > 1e-9 ? (halfDist - acc) / segDist : 0.5;
            const mid: LngLat = [
              prev[0] + (curr[0] - prev[0]) * t,
              prev[1] + (curr[1] - prev[1]) * t,
            ];
            firstHalf.push(mid);
            secondHalf.push(mid);
            secondHalf.push(curr);
            splitDone = true;
          } else if (!splitDone) {
            firstHalf.push(curr);
          } else {
            secondHalf.push(curr);
          }
          acc += segDist;
        }

        const baseProps = {
          lineId: line.id,
          segmentId: seg.id,
          color: line.color,
          width: MODE_META[line.mode].lineWidth,
          mode: line.mode,
          closed,
        };
        if (firstHalf.length >= 2) {
          features.push({
            type: 'Feature',
            properties: { ...baseProps, grade: fromGrade },
            geometry: { type: 'LineString', coordinates: firstHalf },
          });
        }
        if (secondHalf.length >= 2) {
          features.push({
            type: 'Feature',
            properties: { ...baseProps, grade: toGrade },
            geometry: { type: 'LineString', coordinates: secondHalf },
          });
        }
      }
    });
  });

  return { type: 'FeatureCollection', features };
}

function buildTransfersGeoJSON(
  transfers: Array<{
    id: string;
    stationAId: string;
    stationBId: string;
    linkType: string;
    waypoints?: LngLat[];
  }>,
  stations: Record<string, { coordinates: LngLat }>,
  lines: Record<string, TransitLine>,
  modeFilters: Record<TransitMode, boolean>
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  const features: GeoJSON.Feature<GeoJSON.LineString>[] = [];
  transfers.forEach((tr) => {
    const a = stations[tr.stationAId];
    const b = stations[tr.stationBId];
    if (!a || !b) return;
    const aShown = getLinesPassingStation(lines, tr.stationAId).some((l) =>
      isLineShown(l, modeFilters)
    );
    const bShown = getLinesPassingStation(lines, tr.stationBId).some((l) =>
      isLineShown(l, modeFilters)
    );
    if (!aShown || !bShown) return;
    features.push({
      type: 'Feature',
      properties: { id: tr.id, linkType: tr.linkType },
      geometry: {
        type: 'LineString',
        coordinates: [a.coordinates, ...(tr.waypoints ?? []), b.coordinates],
      },
    });
  });
  return { type: 'FeatureCollection', features };
}

function ensureLineLayers(map: maplibregl.Map, theme: MapTheme) {
  if (!map.getSource(LINES_SOURCE_ID)) {
    map.addSource(LINES_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }

  if (!map.getLayer(UNDERGROUND_LAYER_ID)) {
    map.addLayer({
      id: UNDERGROUND_LAYER_ID,
      type: 'line',
      source: LINES_SOURCE_ID,
      filter: ['==', ['get', 'grade'], 'underground'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['get', 'width'],
        'line-opacity': ['case', ['boolean', ['get', 'closed'], false], 0.22, 0.52],
      },
    });
  }

  if (!map.getLayer(AT_GRADE_OUTLINE_ID)) {
    map.addLayer({
      id: AT_GRADE_OUTLINE_ID,
      type: 'line',
      source: LINES_SOURCE_ID,
      filter: ['==', ['get', 'grade'], 'at-grade'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': theme === 'dark' ? '#0f172a' : '#ffffff',
        'line-width': ['+', ['get', 'width'], 2.5],
        'line-opacity': ['case', ['boolean', ['get', 'closed'], false], 0.35, 0.9],
      },
    });
  } else {
    map.setPaintProperty(
      AT_GRADE_OUTLINE_ID,
      'line-color',
      theme === 'dark' ? '#0f172a' : '#ffffff'
    );
  }

  if (!map.getLayer(AT_GRADE_LAYER_ID)) {
    map.addLayer({
      id: AT_GRADE_LAYER_ID,
      type: 'line',
      source: LINES_SOURCE_ID,
      filter: ['==', ['get', 'grade'], 'at-grade'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['get', 'width'],
        'line-opacity': ['case', ['boolean', ['get', 'closed'], false], 0.28, 0.96],
      },
    });
  }

  if (!map.getLayer(ELEVATED_CASING_ID)) {
    map.addLayer({
      id: ELEVATED_CASING_ID,
      type: 'line',
      source: LINES_SOURCE_ID,
      filter: ['==', ['get', 'grade'], 'elevated'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': theme === 'dark' ? '#e2e8f0' : '#0f172a',
        'line-width': ['+', ['get', 'width'], 4.2],
        'line-opacity': [
          'case',
          ['boolean', ['get', 'closed'], false],
          0.2,
          theme === 'dark' ? 0.55 : 0.45,
        ],
      },
    });
  } else {
    map.setPaintProperty(
      ELEVATED_CASING_ID,
      'line-color',
      theme === 'dark' ? '#e2e8f0' : '#0f172a'
    );
    map.setPaintProperty(
      ELEVATED_CASING_ID,
      'line-opacity',
      [
        'case',
        ['boolean', ['get', 'closed'], false],
        0.2,
        theme === 'dark' ? 0.55 : 0.45,
      ]
    );
  }

  if (!map.getLayer(ELEVATED_LAYER_ID)) {
    map.addLayer({
      id: ELEVATED_LAYER_ID,
      type: 'line',
      source: LINES_SOURCE_ID,
      filter: ['==', ['get', 'grade'], 'elevated'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['+', ['get', 'width'], 0.8],
        'line-opacity': ['case', ['boolean', ['get', 'closed'], false], 0.28, 1],
      },
    });
  }

  if (!map.getLayer(LINES_HIT_LAYER_ID)) {
    map.addLayer({
      id: LINES_HIT_LAYER_ID,
      type: 'line',
      source: LINES_SOURCE_ID,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#000000',
        'line-width': 18,
        'line-opacity': 0,
      },
    });
  }

  if (!map.getSource(TRANSFERS_SOURCE_ID)) {
    map.addSource(TRANSFERS_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }

  if (!map.getLayer(TRANSFERS_CASING_ID)) {
    map.addLayer({
      id: TRANSFERS_CASING_ID,
      type: 'line',
      source: TRANSFERS_SOURCE_ID,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': theme === 'dark' ? '#000000' : '#ffffff',
        'line-width': 7,
        'line-opacity': 0.9,
      },
    });
  } else {
    map.setPaintProperty(
      TRANSFERS_CASING_ID,
      'line-color',
      theme === 'dark' ? '#000000' : '#ffffff'
    );
  }

  if (!map.getLayer(TRANSFERS_LAYER_ID)) {
    map.addLayer({
      id: TRANSFERS_LAYER_ID,
      type: 'line',
      source: TRANSFERS_SOURCE_ID,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': theme === 'dark' ? '#f8fafc' : '#0f172a',
        'line-width': 2.6,
        'line-dasharray': [1.6, 1.4],
      },
    });
  } else {
    map.setPaintProperty(
      TRANSFERS_LAYER_ID,
      'line-color',
      theme === 'dark' ? '#f8fafc' : '#0f172a'
    );
  }

  if (!map.getLayer(TRANSFERS_HIT_LAYER_ID)) {
    map.addLayer({
      id: TRANSFERS_HIT_LAYER_ID,
      type: 'line',
      source: TRANSFERS_SOURCE_ID,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#000000',
        'line-width': 18,
        'line-opacity': 0,
      },
    });
  }

  if (!map.getSource(VEHICLES_SOURCE_ID)) {
    map.addSource(VEHICLES_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }

  if (!map.getLayer(VEHICLES_LAYER_ID)) {
    map.addLayer({
      id: VEHICLES_LAYER_ID,
      type: 'symbol',
      source: VEHICLES_SOURCE_ID,
      layout: {
        'icon-image': ['get', 'spriteId'],
        'icon-rotate': ['get', 'bearing'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': [
          'interpolate',
          ['linear'],
          ['zoom'],
          5,
          0.36,
          8,
          0.5,
          11,
          0.72,
          14,
          0.92,
          17,
          1.08,
        ],
      },
      paint: {
        'icon-opacity': ['case', ['boolean', ['get', 'draining'], false], 0.62, 1],
      },
    });
  }
}

interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function TransitMap() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const stationMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const waypointMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const vehicleMarkersRef = useRef<
    Map<
      string,
      {
        lineId: string;
        goingForward: boolean;
        u: number;
        oneWayDuration: number;
        draining: boolean;
        lastPolyline: LngLat[];
        spriteId: string;
        label: string;
      }
    >
  >(new Map());
  const vehiclePopupRef = useRef<maplibregl.Popup | null>(null);
  const lastFollowSnapRef = useRef<number>(0);
  const lastViewportTickRef = useRef<number>(0);
  const loadedMapStyleRef = useRef<MapStyle | null>(null);
  const simTimeRef = useRef<number>(0);

  const [viewportTick, setViewportTick] = useState(0);
  const [mapBearing, setMapBearing] = useState(0);
  const [mapPitch, setMapPitch] = useState(0);

  const theme = useTransitStore((s) => s.theme);
  const mapStyle = useTransitStore((s) => s.mapStyle);
  const language = useTransitStore((s) => s.language);
  const toolMode = useTransitStore((s) => s.toolMode);
  const showWaypoints = useTransitStore((s) => s.showWaypoints);
  const modeFilters = useTransitStore((s) => s.modeFilters);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const transfers = useTransitStore((s) => s.transfers);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const activeLineId = useTransitStore((s) => s.activeLineId);
  const selectedStationIds = useTransitStore((s) => s.selectedStationIds);

  const t = TRANSLATIONS[language];
  const hasAnyLines = Object.keys(lines).length > 0;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLES[mapStyle],
      center: BANGKOK_CENTER,
      zoom: 12,
      preserveDrawingBuffer: true,
      attributionControl: false,
    });

    loadedMapStyleRef.current = mapStyle;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    const syncSourceData = () => {
      if (!map.getStyle()) return;
      const state = useTransitStore.getState();
      ensureLineLayers(map, state.theme);
      const source = map.getSource(LINES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (source) {
        source.setData(
          buildLinesGeoJSON(state.lines, state.stations, state.modeFilters, state.clockMinutes)
        );
      }
      const trSource = map.getSource(TRANSFERS_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (trSource) {
        trSource.setData(
          buildTransfersGeoJSON(
            state.transfers,
            state.stations,
            state.lines,
            state.modeFilters
          )
        );
      }
    };

    const ensureStyleIntact = () => {
      if (!map.getStyle()) return;
      if (
        !map.getSource(LINES_SOURCE_ID) ||
        !map.getLayer(UNDERGROUND_LAYER_ID) ||
        !map.getLayer(AT_GRADE_LAYER_ID) ||
        !map.getLayer(ELEVATED_LAYER_ID) ||
        !map.getSource(TRANSFERS_SOURCE_ID) ||
        !map.getLayer(TRANSFERS_LAYER_ID) ||
        !map.getLayer(TRANSFERS_HIT_LAYER_ID)
      ) {
        syncSourceData();
      }
    };

    map.on('style.load', syncSourceData);
    map.on('styledata', ensureStyleIntact);
    map.on('moveend', () => {
      if (useFollowStore.getState().followedVehicleKey) {
        const now = performance.now();
        if (now - lastViewportTickRef.current < 500) return;
        lastViewportTickRef.current = now;
      }
      setViewportTick((v) => v + 1);
    });
    map.on('zoomend', () => setViewportTick((v) => v + 1));
    map.on('rotate', () => setMapBearing(map.getBearing()));
    map.on('pitch', () => setMapPitch(map.getPitch()));

    map.on('click', (e) => {
      const state = useTransitStore.getState();
      const clickCoord: LngLat = [e.lngLat.lng, e.lngLat.lat];

      if (state.toolMode === 'draw') {
        if (state.activeLineId) {
          state.addStationToActiveLine(clickCoord);
        } else {
          state.addStandaloneStation(clickCoord);
        }
        return;
      }

      if (state.toolMode === 'waypoint') {
        const layersToHit: string[] = [];
        if (map.getLayer(LINES_HIT_LAYER_ID)) layersToHit.push(LINES_HIT_LAYER_ID);
        if (map.getLayer(TRANSFERS_HIT_LAYER_ID)) layersToHit.push(TRANSFERS_HIT_LAYER_ID);
        const hitFeatures =
          layersToHit.length > 0
            ? map.queryRenderedFeatures(e.point, { layers: layersToHit })
            : [];
        if (hitFeatures.length > 0) {
          // Prefer active line segment, then any transfer connector, then any line segment
          const lineHits = hitFeatures.filter((f) => f.layer.id === LINES_HIT_LAYER_ID);
          const transferHits = hitFeatures.filter(
            (f) => f.layer.id === TRANSFERS_HIT_LAYER_ID
          );
          const activeLineHit =
            state.activeLineId &&
            lineHits.find(
              (f) => (f.properties as { lineId?: string }).lineId === state.activeLineId
            );

          if (transferHits.length > 0 && !activeLineHit) {
            const trId = (transferHits[0].properties as { id?: string }).id;
            const tr = trId ? state.transfers.find((t) => t.id === trId) : undefined;
            const stA = tr ? state.stations[tr.stationAId] : undefined;
            const stB = tr ? state.stations[tr.stationBId] : undefined;
            if (tr && stA && stB) {
              const poly: LngLat[] = [
                stA.coordinates,
                ...(tr.waypoints ?? []),
                stB.coordinates,
              ];
              const insertIndex = findBestWaypointInsertIndex(poly, clickCoord);
              state.addWaypointToTransfer(tr.id, clickCoord, insertIndex);
            }
          } else if (lineHits.length > 0) {
            const preferred = activeLineHit || lineHits[0];
            const props = preferred.properties as {
              lineId?: string;
              segmentId?: string;
            };
            if (props.lineId && props.segmentId) {
              const line = state.lines[props.lineId];
              const seg = line?.segments.find((s) => s.id === props.segmentId);
              const fromSt = seg ? state.stations[seg.fromStationId] : undefined;
              const toSt = seg ? state.stations[seg.toStationId] : undefined;
              if (seg && fromSt && toSt) {
                const polyline: LngLat[] = [
                  fromSt.coordinates,
                  ...seg.waypoints,
                  toSt.coordinates,
                ];
                const insertIndex = findBestWaypointInsertIndex(polyline, clickCoord);
                state.addWaypointToSegment(
                  props.lineId,
                  props.segmentId,
                  clickCoord,
                  insertIndex
                );
              }
            }
          }
        }
        return;
      }

      if (state.toolMode === 'select' && map.getLayer(VEHICLES_LAYER_ID)) {
        const vehHits = map.queryRenderedFeatures(e.point, { layers: [VEHICLES_LAYER_ID] });
        if (vehHits.length > 0) {
          const lineId = vehHits[0].properties?.lineId;
          const vehicleKey = vehHits[0].properties?.vehicleKey;
          if (typeof lineId === 'string' && state.lines[lineId]) {
            state.setActiveLineId(lineId);
            if (typeof vehicleKey === 'string' && vehicleKey.length > 0) {
              vehiclePopupRef.current?.remove();
              useFollowStore.getState().followVehicle(vehicleKey);
            }
            return;
          }
        }
      }

      state.clearSelectedStations();
    });

    map.on('dragstart', () => {
      if (useFollowStore.getState().followedVehicleKey) {
        useFollowStore.getState().stopFollowing();
      }
    });

    map.on('mousemove', (e) => {
      const state = useTransitStore.getState();
      if (useFollowStore.getState().followedVehicleKey) {
        vehiclePopupRef.current?.remove();
        map.getCanvas().style.cursor = '';
        return;
      }
      if (state.toolMode === 'draw') {
        vehiclePopupRef.current?.remove();
        map.getCanvas().style.cursor = 'crosshair';
      } else if (state.toolMode === 'waypoint') {
        vehiclePopupRef.current?.remove();
        const layersToHit: string[] = [];
        if (map.getLayer(LINES_HIT_LAYER_ID)) layersToHit.push(LINES_HIT_LAYER_ID);
        if (map.getLayer(TRANSFERS_HIT_LAYER_ID)) layersToHit.push(TRANSFERS_HIT_LAYER_ID);
        const hits =
          layersToHit.length > 0
            ? map.queryRenderedFeatures(e.point, { layers: layersToHit })
            : [];
        map.getCanvas().style.cursor = hits.length > 0 ? 'copy' : 'default';
      } else if (map.getLayer(VEHICLES_LAYER_ID)) {
        const vehHits = map.queryRenderedFeatures(e.point, { layers: [VEHICLES_LAYER_ID] });
        if (vehHits.length > 0) {
          const label = String(vehHits[0].properties?.label ?? '');
          const coords = (vehHits[0].geometry as GeoJSON.Point).coordinates as [number, number];
          map.getCanvas().style.cursor = 'pointer';
          if (!vehiclePopupRef.current) {
            vehiclePopupRef.current = new maplibregl.Popup({
              closeButton: false,
              closeOnClick: false,
              offset: 12,
              className: 'mp-vehicle-popup',
            });
          }
          vehiclePopupRef.current
            .setLngLat(coords)
            .setText(label)
            .addTo(map);
        } else {
          vehiclePopupRef.current?.remove();
          map.getCanvas().style.cursor = '';
        }
      } else {
        vehiclePopupRef.current?.remove();
        map.getCanvas().style.cursor = '';
      }
    });

    mapRef.current = map;
    registerMapInstance(map);

    return () => {
      registerMapInstance(null);
      stationMarkersRef.current.forEach((m) => m.remove());
      stationMarkersRef.current.clear();
      waypointMarkersRef.current.forEach((m) => m.remove());
      waypointMarkersRef.current.clear();
      vehiclePopupRef.current?.remove();
      vehiclePopupRef.current = null;
      vehicleMarkersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (loadedMapStyleRef.current === mapStyle) return;
    loadedMapStyleRef.current = mapStyle;

    // diff: false guarantees MapLibre cleanly fires style.load & rebuilds all custom layers
    map.setStyle(MAP_STYLES[mapStyle], { diff: false });
    map.once('style.load', () => {
      const state = useTransitStore.getState();
      ensureLineLayers(map, state.theme);
      const source = map.getSource(LINES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (source) {
        source.setData(
          buildLinesGeoJSON(state.lines, state.stations, state.modeFilters, state.clockMinutes)
        );
      }
      const trSource = map.getSource(TRANSFERS_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (trSource) {
        trSource.setData(
          buildTransfersGeoJSON(
            state.transfers,
            state.stations,
            state.lines,
            state.modeFilters
          )
        );
      }
    });
  }, [mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getStyle()) return;
    try {
      ensureLineLayers(map, theme);
      const source = map.getSource(LINES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (source) {
        source.setData(buildLinesGeoJSON(lines, stations, modeFilters, clockMinutes));
      }
      const trSource = map.getSource(TRANSFERS_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (trSource) {
        trSource.setData(buildTransfersGeoJSON(transfers, stations, lines, modeFilters));
      }
    } catch {
      // Wait for upcoming style.load event to rebuild layers
    }
  }, [lines, stations, transfers, modeFilters, theme, clockMinutes]);

  // Station & Auto-Interchange markers with SMART bilingual label decluttering & zoom LOD
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const existing = stationMarkersRef.current;
    const validIds = new Set<string>();
    const zoom = map.getZoom();

    // Identify terminus stations for slightly higher label priority
    const terminusIds = new Set<string>();
    Object.values(lines).forEach((line) => {
      if (!isLineShown(line, modeFilters)) return;
      const ids = getLineStationIds(line);
      if (ids.length > 0) {
        terminusIds.add(ids[0]);
        terminusIds.add(ids[ids.length - 1]);
      }
    });

    const candidates = Object.values(stations)
      .map((station) => {
        const allPassingLines = getLinesPassingStation(lines, station.id);
        const passingLines = allPassingLines.filter((l) =>
          isLineShown(l, modeFilters)
        );
        // PATCH 34B: Only lines that actually STOP at this station display a station marker/interchange
        const stoppingLines = passingLines.filter(
          (l) => !l.skippedStationIds?.includes(station.id)
        );
        // PATCH 35D: Truly unassigned ONLY when NO line anywhere in the project uses this station
        const isUnassigned = allPassingLines.length === 0 && Boolean(station.unassigned);
        const isSelected = selectedStationIds.includes(station.id);
        const effectiveSize =
          station.markerSize ??
          (station.tier === 'central'
            ? 'central'
            : station.tier === 'junction'
              ? 'large'
              : 'auto');
        const isTierHub = effectiveSize === 'large' || effectiveSize === 'central';
        // If lines only pass through without stopping (or all passing lines are hidden), hide the pin completely
        if (stoppingLines.length === 0 && !isUnassigned && !isSelected) {
          return null;
        }
        const isSelfInterchange = stoppingLines.some(
          (l) => getStationPassagesInLine(l, station.id).length >= 2
        );
        const isInterchange = stoppingLines.length >= 2 || isSelfInterchange || isTierHub;
        const isTerminus = terminusIds.has(station.id);
        const priority =
          (isSelected ? 1000 : 0) +
          (effectiveSize === 'central'
            ? 650
            : effectiveSize === 'large'
              ? 560
              : effectiveSize === 'compact'
                ? 120
                : isInterchange
                  ? 500
                  : 0) +
          (isTerminus ? 200 : 0) +
          (isUnassigned ? 150 : 0);
        return {
          station,
          passingLines: stoppingLines.length > 0 ? stoppingLines : passingLines,
          isSelected,
          isSelfInterchange,
          isInterchange,
          isTerminus,
          isUnassigned,
          effectiveSize,
          priority,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.priority - a.priority);

    // Greedy screen-space collision detection for labels
    const placedBoxes: LabelBox[] = [];
    const showLabelIds = new Set<string>();
    const showFullNames = zoom >= 11.4;

    candidates.forEach(({ station, passingLines, isSelected, isInterchange, isTerminus, isUnassigned }) => {
      // Zoom LOD: when zoomed far out, show labels ONLY for selected / interchange hubs
      if (zoom < 11.0 && !isSelected && !isInterchange && !isUnassigned) return;
      if (zoom < 11.8 && !isSelected && !isInterchange && !isTerminus && !isUnassigned) return;

      const pt = map.project(station.coordinates);
      const thLines = splitPipeLines(station.nameTh);
      const enLines = splitPipeLines(station.nameEn);
      const longestTh = Math.max(0, ...thLines.map((l) => l.length));
      const longestEn = Math.max(0, ...enLines.map((l) => l.length));
      const totalNameLines = thLines.length + (station.nameEn ? enLines.length : 0);
      const displayCodes = getCombinedStationCodes(
        station,
        passingLines.map((l) => l.id)
      );
      const estW = showFullNames
        ? Math.min(200, Math.max(66, Math.max(longestTh * 6.8, longestEn * 6.0, displayCodes.length * 6.6) + 22))
        : Math.max(40, displayCodes.length * 7.2 + (isInterchange ? 26 : 14));
      const estH = showFullNames ? 18 + totalNameLines * 13 : 22;

      const box: LabelBox = {
        left: pt.x - estW / 2 - 4,
        right: pt.x + estW / 2 + 4,
        top: pt.y - 14 - estH - 4,
        bottom: pt.y - 6,
      };

      const collides = placedBoxes.some((b) => boxesOverlap(box, b));
      if (isSelected || !collides) {
        showLabelIds.add(station.id);
        placedBoxes.push(box);
      }
    });

    candidates.forEach(({ station, passingLines, isSelected, isSelfInterchange, isInterchange, isUnassigned, effectiveSize }) => {
      validIds.add(station.id);
      let marker = existing.get(station.id);
      const primaryColor = passingLines[0]?.color ?? '#64748b';

      if (!marker) {
        const el = document.createElement('div');
        el.className = 'mp-station-marker';
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const st = useTransitStore.getState();
          if (ev.shiftKey) {
            st.toggleSelectStation(station.id);
            return;
          }
          if (st.toolMode === 'draw' && st.activeLineId) {
            st.connectExistingStationToActiveLine(station.id);
          } else {
            st.setSelectedStationId(station.id);
          }
        });

        marker = new maplibregl.Marker({
          element: el,
          draggable: true,
          anchor: 'center',
        })
          .setLngLat(station.coordinates)
          .addTo(map);

        marker.on('dragstart', () => {
          useTransitStore.getState().recordHistorySnapshot();
        });

        marker.on('drag', () => {
          const pos = marker!.getLngLat();
          useTransitStore.getState().moveStation(station.id, [pos.lng, pos.lat]);
        });

        existing.set(station.id, marker);
      } else {
        const cur = marker.getLngLat();
        if (
          Math.abs(cur.lng - station.coordinates[0]) > 1e-7 ||
          Math.abs(cur.lat - station.coordinates[1]) > 1e-7
        ) {
          marker.setLngLat(station.coordinates);
        }
      }

      const isClosed = !isStationOpenAt(station, clockMinutes);
      const closedPill = isClosed
        ? `<span class="mp-closed-pill">${language === 'th' ? 'ปิด' : 'Closed'}</span>`
        : '';

      const el = marker.getElement();
      el.classList.toggle('is-selected', isSelected);
      el.classList.toggle('is-interchange', isInterchange);
      el.classList.toggle('is-self-interchange', isSelfInterchange);
      el.classList.toggle('is-tier-junction', false);
      el.classList.toggle('is-tier-central', effectiveSize === 'central');
      el.classList.toggle('is-size-compact', effectiveSize === 'compact');
      el.classList.toggle('is-size-normal', effectiveSize === 'normal');
      el.classList.toggle('is-size-large', effectiveSize === 'large');
      el.classList.toggle('is-unassigned', isUnassigned);
      el.classList.toggle('is-closed', isClosed);
      el.style.borderColor = isInterchange ? '' : primaryColor;
      const cleanTh = stripPipeBreaks(station.nameTh).trim();
      const cleanEn = stripPipeBreaks(station.nameEn).trim();
      const displayCodes = getCombinedStationCodes(
        station,
        passingLines.map((l) => l.id)
      );
      el.title = [
        displayCodes,
        cleanTh,
        cleanEn && cleanEn !== cleanTh ? `(${cleanEn})` : '',
        isClosed ? (language === 'th' ? '[ปิดให้บริการ]' : '[Closed]') : '',
      ]
        .filter(Boolean)
        .join(' · ');

      if (!showLabelIds.has(station.id)) {
        el.innerHTML = '';
        return;
      }

      const distinctColors = new Set(
        passingLines.map((l) => l.color.trim().toLowerCase())
      );
      const showHubDots = passingLines.length >= 2 && distinctColors.size >= 2;
      const dotsHtml = showHubDots
        ? passingLines
            .slice(0, 4)
            .map((l) => `<span class="mp-hub-dot" style="background:${l.color}"></span>`)
            .join('')
        : '';

      const hasTh = Boolean(station.nameTh.trim());
      const showEn =
        Boolean(station.nameEn.trim()) &&
        station.nameEn.trim().toLowerCase() !== station.nameTh.trim().toLowerCase();

      if (showFullNames && (hasTh || showEn)) {
        el.innerHTML = `
          <span class="mp-station-label is-bilingual ${isInterchange ? 'is-hub' : ''}">
            <span class="mp-station-code-row">${dotsHtml}<span class="mp-code-text">${escapeHtml(displayCodes)}</span>${closedPill}</span>
            ${hasTh ? `<span class="mp-name-th">${formatPipeHtml(station.nameTh)}</span>` : ''}
            ${showEn ? `<span class="mp-name-en">${formatPipeHtml(station.nameEn)}</span>` : ''}
          </span>
        `;
      } else {
        el.innerHTML = `<span class="mp-station-label ${isInterchange ? 'is-hub' : ''}">${dotsHtml}<span>${escapeHtml(displayCodes)}</span>${closedPill}</span>`;
      }
    });

    existing.forEach((marker, id) => {
      if (!validIds.has(id)) {
        marker.remove();
        existing.delete(id);
      }
    });
  }, [stations, lines, modeFilters, selectedStationIds, language, viewportTick, clockMinutes]);

  // Waypoint markers for both transit segments and transfer links (instant right-click delete)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const existing = waypointMarkersRef.current;
    const validKeys = new Set<string>();

    if (showWaypoints) {
      Object.values(lines).forEach((line) => {
        if (!isLineShown(line, modeFilters)) return;
        line.segments.forEach((seg) => {
          seg.waypoints.forEach((wp, idx) => {
            const key = `${line.id}__${seg.id}__${idx}`;
            validKeys.add(key);

            let marker = existing.get(key);
            if (!marker) {
              const el = document.createElement('div');
              el.className = 'mp-waypoint-marker';
              el.dataset.wpKind = 'segment';
              el.dataset.lineId = line.id;
              el.dataset.segId = seg.id;
              el.dataset.wpIdx = String(idx);
              el.addEventListener('click', (ev) => ev.stopPropagation());
              el.addEventListener('contextmenu', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                const lId = el.dataset.lineId;
                const sId = el.dataset.segId;
                const wIdx = Number(el.dataset.wpIdx);
                if (lId && sId && Number.isInteger(wIdx)) {
                  useTransitStore.getState().removeWaypoint(lId, sId, wIdx);
                }
              });

              marker = new maplibregl.Marker({
                element: el,
                draggable: true,
                anchor: 'center',
              })
                .setLngLat(wp)
                .addTo(map);

              marker.on('dragstart', () => {
                useTransitStore.getState().recordHistorySnapshot();
              });

              marker.on('drag', () => {
                const pos = marker!.getLngLat();
                const mEl = marker!.getElement();
                const lId = mEl.dataset.lineId;
                const sId = mEl.dataset.segId;
                const wIdx = Number(mEl.dataset.wpIdx);
                if (lId && sId && Number.isInteger(wIdx)) {
                  useTransitStore
                    .getState()
                    .moveWaypoint(lId, sId, wIdx, [pos.lng, pos.lat]);
                }
              });

              existing.set(key, marker);
            } else {
              const mEl = marker.getElement();
              mEl.dataset.lineId = line.id;
              mEl.dataset.segId = seg.id;
              mEl.dataset.wpIdx = String(idx);
              const cur = marker.getLngLat();
              if (Math.abs(cur.lng - wp[0]) > 1e-7 || Math.abs(cur.lat - wp[1]) > 1e-7) {
                marker.setLngLat(wp);
              }
            }

            marker.getElement().style.setProperty('--wp-color', line.color);
          });
        });
      });

      // Transfer link curve waypoints
      transfers.forEach((tr) => {
        const wps = tr.waypoints ?? [];
        wps.forEach((wp, idx) => {
          const key = `tr__${tr.id}__${idx}`;
          validKeys.add(key);

          let marker = existing.get(key);
          if (!marker) {
            const el = document.createElement('div');
            el.className = 'mp-waypoint-marker';
            el.dataset.wpKind = 'transfer';
            el.dataset.trId = tr.id;
            el.dataset.wpIdx = String(idx);
            el.addEventListener('click', (ev) => ev.stopPropagation());
            el.addEventListener('contextmenu', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              const tId = el.dataset.trId;
              const wIdx = Number(el.dataset.wpIdx);
              if (tId && Number.isInteger(wIdx)) {
                useTransitStore.getState().removeTransferWaypoint(tId, wIdx);
              }
            });

            marker = new maplibregl.Marker({
              element: el,
              draggable: true,
              anchor: 'center',
            })
              .setLngLat(wp)
              .addTo(map);

            marker.on('dragstart', () => {
              useTransitStore.getState().recordHistorySnapshot();
            });

            marker.on('drag', () => {
              const pos = marker!.getLngLat();
              const mEl = marker!.getElement();
              const tId = mEl.dataset.trId;
              const wIdx = Number(mEl.dataset.wpIdx);
              if (tId && Number.isInteger(wIdx)) {
                useTransitStore
                  .getState()
                  .moveTransferWaypoint(tId, wIdx, [pos.lng, pos.lat]);
              }
            });

            existing.set(key, marker);
          } else {
            const mEl = marker.getElement();
            mEl.dataset.trId = tr.id;
            mEl.dataset.wpIdx = String(idx);
            const cur = marker.getLngLat();
            if (Math.abs(cur.lng - wp[0]) > 1e-7 || Math.abs(cur.lat - wp[1]) > 1e-7) {
              marker.setLngLat(wp);
            }
          }

          marker.getElement().style.setProperty('--wp-color', '#475569');
        });
      });
    }

    existing.forEach((marker, key) => {
      if (!validKeys.has(key)) {
        marker.remove();
        existing.delete(key);
      }
    });
  }, [lines, transfers, modeFilters, showWaypoints]);

  // Live animated vehicles & ferry boats loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastStoreClock = useTransitStore.getState().clockMinutes;
    let smoothClockMin = lastStoreClock;
    type CachedLineGeom = {
      span: ReturnType<typeof getActiveLineSpan>;
      polyline: LngLat[];
      lengthKm: number;
      stationFracs: number[];
      orderedIds: string[];
      skippedFlags: boolean[];
      totalTravelMin: number;
      dwellIntervals: DwellInterval[] | null;
    };
    const lineGeomCache = new Map<string, CachedLineGeom>();
    let cacheLinesRef: typeof lines | null = null;
    let cacheStationsRef: typeof stations | null = null;
    let cacheClockInt = -1;

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const map = mapRef.current;
      const state = useTransitStore.getState();
      const clockInt = Math.floor(state.clockMinutes);
      if (
        state.lines !== cacheLinesRef ||
        state.stations !== cacheStationsRef ||
        clockInt !== cacheClockInt
      ) {
        lineGeomCache.clear();
        cacheLinesRef = state.lines;
        cacheStationsRef = state.stations;
        cacheClockInt = clockInt;
      }

      // Sync silky-smooth 60fps clock directly with state.clockMinutes (snaps on slider scrub)
      if (state.clockMinutes !== lastStoreClock) {
        const rawDelta = state.clockMinutes - lastStoreClock;
        const wrappedDelta =
          rawDelta < -720 ? rawDelta + 1440 : rawDelta > 720 ? rawDelta - 1440 : rawDelta;
        lastStoreClock = state.clockMinutes;
        if (Math.abs(wrappedDelta) > 3) {
          smoothClockMin = state.clockMinutes;
        } else {
          // Gently correct tiny drift without visible snapping
          const err = state.clockMinutes - smoothClockMin;
          const wrappedErr = err < -720 ? err + 1440 : err > 720 ? err - 1440 : err;
          smoothClockMin = ((smoothClockMin + wrappedErr * 0.25) % 1440 + 1440) % 1440;
        }
      }

      if (state.isPlaying) {
        simTimeRef.current += dt * state.simSpeed;
        smoothClockMin = ((smoothClockMin + dt * state.simSpeed) % 1440 + 1440) % 1440;
      }

      if (map && map.getStyle()) {
        const existing = vehicleMarkersRef.current;
        const validKeys = new Set<string>();
        const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
        const followState = useFollowStore.getState();
        const followKey = followState.followedVehicleKey;
        const pendingNearest = followState.pendingNearest;
        let followedSnap: FollowedVehicleSnapshot | null = null;
        const nearestCandidates: Array<{ score: number; snap: FollowedVehicleSnapshot }> = [];

        const zoom = map.getZoom();
        const lanePx = zoom < 8 ? 0.9 : zoom < 11 ? 1.5 : 2.1;
        const offsetByPx = (
          coord: LngLat,
          bearingDeg: number,
          offsetPx: number
        ): LngLat => {
          const latRad = (coord[1] * Math.PI) / 180;
          const metersPerPx =
            (156543.03392 * Math.max(0.2, Math.cos(latRad))) / Math.pow(2, zoom);
          const distM = offsetPx * metersPerPx;
          // Perpendicular right-hand vector to bearingDeg
          const perpRad = ((bearingDeg + 90) * Math.PI) / 180;
          const dxM = Math.sin(perpRad) * distM;
          const dyM = Math.cos(perpRad) * distM;
          const dLng = dxM / (111320 * Math.max(0.2, Math.cos(latRad)));
          const dLat = dyM / 110540;
          return [coord[0] + dLng, coord[1] + dLat];
        };

        // Real per-station dwell pause (PATCH 37A) when dwellMinutes or train mode applies;
        // falls back to crisp merged-express visual end-pads for metro lines without custom dwell.
        const applyStationDwell = (
          rawU: number,
          fracs: number[],
          skippedFlags?: boolean[],
          dwellIntervals?: DwellInterval[] | null
        ): number => {
          if (dwellIntervals && dwellIntervals.length >= 2) {
            return mapTimeFracToDistFrac(rawU, dwellIntervals);
          }
          if (fracs.length < 2) return rawU;
          let i = 0;
          while (i < fracs.length - 2 && rawU > fracs[i + 1]) {
            i++;
          }
          let stopStartIdx = i;
          while (stopStartIdx > 0 && skippedFlags?.[stopStartIdx]) {
            stopStartIdx--;
          }
          let stopEndIdx = i + 1;
          while (stopEndIdx < fracs.length - 1 && skippedFlags?.[stopEndIdx]) {
            stopEndIdx++;
          }
          const start = fracs[stopStartIdx];
          const end = fracs[stopEndIdx];
          const segSpan = end - start;
          if (segSpan <= 1e-6) return start;
          const frac = Math.max(0, Math.min(1, (rawU - start) / segSpan));
          if (frac < 0.06) return start;
          if (frac > 0.94) return end;
          const inner = Math.max(0, Math.min(1, (frac - 0.06) / 0.88));
          const eased = inner * inner * (3 - 2 * inner);
          return start + eased * segSpan;
        };

        Object.values(state.lines).forEach((line) => {
          if (!isLineShown(line, state.modeFilters)) return;
          const profile = resolveTimetableProfile(line);
          let geom = lineGeomCache.get(line.id);
          if (!geom) {
            const span = getActiveLineSpan(line, state.stations, state.clockMinutes);
            if (!span.canOperate) return;
            const polyline = buildFullLinePolyline(
              line,
              state.stations,
              span.startIdx,
              span.endIdx
            );
            if (polyline.length < 2) return;
            const orderedIds = getLineStationIds(line).slice(span.startIdx, span.endIdx + 1);
            if (orderedIds.length < 2) return;
            const skippedSet = new Set(line.skippedStationIds ?? []);
            const skippedFlags = orderedIds.map((sid) => skippedSet.has(sid));
            const totalTravelMin = computeTotalLineTravelMin(
              line,
              state.stations,
              orderedIds,
              profile
            );
            const stationFracs = computeStationFracs(
              line,
              state.stations,
              span.startIdx,
              span.endIdx
            );
            const hasCustomDwell = orderedIds.some((sid, idx) => {
              if (idx === 0 || idx === orderedIds.length - 1 || skippedFlags[idx]) return false;
              const dm = state.stations[sid]?.dwellMinutes;
              return dm !== undefined && Number.isFinite(dm) && dm > 0;
            });
            const dwellMins = orderedIds.map((sid, idx) =>
              getEffectiveStationDwellMin(
                state.stations[sid],
                line,
                idx === 0 || idx === orderedIds.length - 1,
                skippedFlags[idx],
                profile
              )
            );
            const dwellIntervals = buildDwellIntervals(
              stationFracs,
              skippedFlags,
              dwellMins,
              totalTravelMin,
              hasCustomDwell || line.mode === 'train'
            );
            geom = {
              span,
              polyline,
              lengthKm: Math.max(0.2, polylineDistanceKm(polyline)),
              stationFracs,
              orderedIds,
              skippedFlags,
              totalTravelMin,
              dwellIntervals,
            };
            lineGeomCache.set(line.id, geom);
          }

          const { span, polyline, lengthKm, stationFracs, skippedFlags, totalTravelMin, dwellIntervals } = geom;
          const spriteId = ensureVehicleSprite(map, line.mode, line.color, line.flagColor);
          const speedKmPerSec = (MODE_META[line.mode].defaultSpeedKmh / 60) * 0.45;
          const oneWayDuration = Math.max(4, lengthKm / speedKmPerSec);
          const lineName = state.language === 'th' ? line.nameTh : line.nameEn;
          const prefix = line.routeNumber
            ? `[${line.routeNumber}]`
            : line.code
              ? `${line.code}`
              : '';
          const baseLabel = prefix ? `${prefix} · ${lineName}` : lineName;

          // PATCH 17B/18A/45A/45F: Timetable-driven dispatch locked to TTS & trainSim events
          if (line.customTrips && line.customTrips.length > 0) {
            const activeTrips = getActiveScheduledTrips(line, smoothClockMin);
            activeTrips.forEach((tr) => {
              const key = `${line.id}__trip_${tr.tripId}`;
              validKeys.add(key);

              let trU = dwellIntervals ? mapTimeFracToDistFrac(tr.u, dwellIntervals) : tr.u;
              let livePhase = tr.phase ?? 'enroute';
              let liveDelayMin = tr.delayMinutes;

              if (line.mode === 'train') {
                const fullTrip = line.customTrips?.find((ct) => ct.id === tr.tripId);
                const dirOrderedIds = tr.goingForward
                  ? geom.orderedIds
                  : [...geom.orderedIds].reverse();
                const dirFracs = tr.goingForward
                  ? stationFracs
                  : [...stationFracs].reverse().map((f) => 1 - f);
                const pDep = parseHHMMToMinutes(tr.departTime);
                const pArr = parseHHMMToMinutes(tr.arriveTime);
                if (fullTrip && pDep !== null && dirOrderedIds.length >= 2) {
                  const sDur =
                    pArr !== null
                      ? pArr >= pDep
                        ? pArr - pDep
                        : pArr + 1440 - pDep
                      : totalTravelMin;
                  const skipSet = new Set(line.skippedStationIds ?? []);
                  const rawOffs = dirOrderedIds.map((sid, i) => {
                    const rOff = computeStationOffsetMin(
                      line,
                      state.stations,
                      dirOrderedIds,
                      sid,
                      profile,
                      i
                    );
                    const f = i / Math.max(1, dirOrderedIds.length - 1);
                    return Math.round(Math.min(sDur, Math.max(rOff, f * sDur)));
                  });
                  const dMins = dirOrderedIds.map((sid, i) => {
                    const isTerm = i === 0 || i === dirOrderedIds.length - 1;
                    const isSk = !isTerm && skipSet.has(sid);
                    return Math.round(
                      getEffectiveStationDwellMin(state.stations[sid], line, isTerm, isSk, profile)
                    );
                  });
                  const resSched = computeResolvedTripSchedule(
                    dirOrderedIds,
                    rawOffs,
                    dMins,
                    pDep,
                    fullTrip.stationTimes,
                    skipSet
                  );
                  const vari = computeTrainTripVariance(
                    fullTrip,
                    dirOrderedIds,
                    state.dayOfWeek,
                    state.trainSimSeed,
                    state.trainSimEnabled
                  );
                  const dirSkippedFlags = dirOrderedIds.map(
                    (sid, i) => i > 0 && i < dirOrderedIds.length - 1 && skipSet.has(sid)
                  );
                  const livePos = resolveLiveTrainPosition(
                    smoothClockMin,
                    dirFracs,
                    resSched,
                    vari,
                    pDep,
                    dirSkippedFlags
                  );
                  if (livePos) {
                    trU = tr.goingForward ? livePos.dirU : 1 - livePos.dirU;
                    livePhase = livePos.phase;
                    liveDelayMin = Math.max(0, livePos.currentDeltaMin);
                  }
                }
              }

              const { coord, bearing } = samplePolylineAt(polyline, trU);
              const heading = tr.goingForward ? bearing : (bearing + 180) % 360;
              const laneCoord = offsetByPx(coord, bearing, tr.goingForward ? lanePx : -lanePx);
              const delayTag =
                line.mode === 'train' && liveDelayMin > 0
                  ? state.language === 'th'
                    ? ` · ช้า +${liveDelayMin} นาที`
                    : ` · +${liveDelayMin}m delay`
                  : '';
              const headName = tr.label || '';
              const tripTitle = headName
                ? `${headName}${delayTag} · ${baseLabel}`
                : `${baseLabel}${delayTag}`;

              existing.set(key, {
                lineId: line.id,
                goingForward: tr.goingForward,
                u: trU,
                oneWayDuration,
                draining: false,
                lastPolyline: polyline,
                spriteId,
                label: tripTitle,
              });

              if (followKey === key) {
                followedSnap = {
                  key,
                  lineId: line.id,
                  mode: line.mode,
                  goingForward: tr.goingForward,
                  u: trU,
                  startIdx: span.startIdx,
                  endIdx: span.endIdx,
                  stationFracs,
                  tripId: tr.tripId,
                  tripLabel: tr.label,
                  serviceTier: tr.serviceTier,
                  delayMinutes: tr.delayMinutes,
                  departTime: tr.departTime,
                  arriveTime: tr.arriveTime,
                  coord: laneCoord,
                };
              }

              const holdStationId =
                livePhase === 'origin-hold'
                  ? geom.orderedIds[0]
                  : livePhase === 'terminus-hold'
                    ? geom.orderedIds[geom.orderedIds.length - 1]
                    : undefined;
              let segPairKey = '';
              let segProgress = trU;
              if (line.mode === 'train' && geom.orderedIds.length >= 2) {
                const dirOrderedIds = tr.goingForward
                  ? geom.orderedIds
                  : [...geom.orderedIds].reverse();
                const dirFracs = tr.goingForward
                  ? stationFracs
                  : [...stationFracs].reverse().map((f) => 1 - f);
                const dirU = tr.goingForward ? trU : 1 - trU;
                let sIdx = 0;
                for (let k = 0; k < dirFracs.length - 1; k++) {
                  if (dirU >= dirFracs[k]) sIdx = k;
                }
                const aId = dirOrderedIds[sIdx];
                const bId = dirOrderedIds[Math.min(sIdx + 1, dirOrderedIds.length - 1)];
                segPairKey = `${aId}>${bId}`;
                const f0 = dirFracs[sIdx] ?? 0;
                const f1 = dirFracs[Math.min(sIdx + 1, dirFracs.length - 1)] ?? 1;
                segProgress = f1 > f0 ? (dirU - f0) / (f1 - f0) : dirU;
              }
              const phaseTag =
                livePhase === 'origin-hold'
                  ? state.language === 'th'
                    ? ' · รอออก'
                    : ' · Staging'
                  : livePhase === 'terminus-hold'
                    ? state.language === 'th'
                      ? ' · ถึงปลายทาง'
                      : ' · Arrived'
                    : '';

              features.push({
                type: 'Feature',
                properties: {
                  vehicleKey: key,
                  lineId: line.id,
                  spriteId,
                  bearing: heading,
                  draining: false,
                  label: `${tripTitle}${phaseTag}`,
                  holdStationId: holdStationId ?? '',
                  holdPhase: livePhase,
                  holdOrderMin: tr.holdOrderMin ?? 0,
                  isTrain: line.mode === 'train',
                  segPairKey,
                  segProgress,
                },
                geometry: {
                  type: 'Point',
                  coordinates: laneCoord,
                },
              });
            });
            return;
          }

          const count = line.vehicleCount ?? 2;
          if (count <= 0) return;

          const activeLoops = computeActiveLoopVehicles(
            smoothClockMin,
            profile,
            totalTravelMin,
            count,
            isLineClosedLoop(line)
          );
          if (activeLoops.length === 0) return;

          const lastTag = state.language === 'th' ? ' · ขบวนสุดท้าย' : ' · Last service';
          const lastMap = new Map<number, boolean>();
          const rawPositions: Array<{ i: number; goingForward: boolean; u: number }> = [];

          activeLoops.forEach((v) => {
            lastMap.set(v.i, v.isLastTrain);
            const u = applyStationDwell(v.rawU, stationFracs, skippedFlags, dwellIntervals);
            rawPositions.push({ i: v.i, goingForward: v.goingForward, u });
          });

          // Silent same-direction anti-overlap spacing (prevents vehicles stacking/ghosting)
          const minGap = Math.min(0.06, 0.55 / Math.max(2, rawPositions.length));
          (['forward', 'reverse'] as const).forEach((dir) => {
            const group = rawPositions
              .filter((p) => (dir === 'forward' ? p.goingForward : !p.goingForward))
              .sort((a, b) => (dir === 'forward' ? b.u - a.u : a.u - b.u));
            for (let k = 1; k < group.length; k++) {
              if (dir === 'forward') {
                if (group[k - 1].u - group[k].u < minGap) {
                  group[k].u = Math.max(0, group[k - 1].u - minGap);
                }
              } else {
                if (group[k].u - group[k - 1].u < minGap) {
                  group[k].u = Math.min(1, group[k - 1].u + minGap);
                }
              }
            }
          });

          rawPositions.forEach(({ i, goingForward, u }) => {
            const key = `${line.id}__v_${i}`;
            const label = lastMap.get(i) ? `${baseLabel}${lastTag}` : baseLabel;
            validKeys.add(key);

            const { coord, bearing } = samplePolylineAt(polyline, u);
            const heading = goingForward ? bearing : (bearing + 180) % 360;
            const laneCoord = offsetByPx(coord, bearing, goingForward ? lanePx : -lanePx);

            let rt = existing.get(key);
            if (!rt) {
              rt = {
                lineId: line.id,
                goingForward,
                u,
                oneWayDuration,
                draining: false,
                lastPolyline: polyline,
                spriteId,
                label,
              };
              existing.set(key, rt);
            } else {
              rt.goingForward = goingForward;
              rt.u = u;
              rt.oneWayDuration = oneWayDuration;
              rt.draining = false;
              rt.lastPolyline = polyline;
              rt.spriteId = spriteId;
              rt.label = label;
            }

            if (pendingNearest && pendingNearest.lineId === line.id) {
              const spanIds = getLineStationIds(line).slice(span.startIdx, span.endIdx + 1);
              const targetIdx = pendingNearest.stationId
                ? spanIds.indexOf(pendingNearest.stationId)
                : -1;
              const stationU =
                targetIdx >= 0 && targetIdx < stationFracs.length
                  ? stationFracs[targetIdx]
                  : null;

              let score: number;
              if (stationU !== null) {
                const sameDir = goingForward === pendingNearest.goingForward;
                if (sameDir) {
                  // Approaching check along the exact track polyline:
                  // outbound approaches from u <= stationU; return approaches from u >= stationU
                  const gapToArrival = pendingNearest.goingForward
                    ? stationU - u
                    : u - stationU;
                  if (gapToArrival >= -0.025) {
                    // Best possible tier: genuinely approaching this station!
                    score = Math.max(0, gapToArrival);
                  } else {
                    // Already passed this station heading away — rank behind approaching trains
                    score = 10 + Math.abs(gapToArrival);
                  }
                } else {
                  // Opposite direction — last-resort fallback only
                  score = 100 + Math.abs(stationU - u);
                }
              } else {
                const dLng = laneCoord[0] - pendingNearest.stationCoord[0];
                const dLat = laneCoord[1] - pendingNearest.stationCoord[1];
                const distSq = dLng * dLng + dLat * dLat;
                score = goingForward === pendingNearest.goingForward ? distSq : distSq + 100;
              }

              nearestCandidates.push({
                score,
                snap: {
                  key,
                  lineId: line.id,
                  mode: line.mode,
                  goingForward,
                  u,
                  startIdx: span.startIdx,
                  endIdx: span.endIdx,
                  stationFracs,
                  coord: laneCoord,
                },
              });
            }

            if (followKey === key) {
              followedSnap = {
                key,
                lineId: line.id,
                mode: line.mode,
                goingForward,
                u,
                startIdx: span.startIdx,
                endIdx: span.endIdx,
                stationFracs,
                coord: laneCoord,
              };
            }

            features.push({
              type: 'Feature',
              properties: {
                vehicleKey: key,
                lineId: line.id,
                spriteId,
                bearing: heading,
                draining: false,
                label,
              },
              geometry: {
                type: 'Point',
                coordinates: laneCoord,
              },
            });
          });
        });

        existing.forEach((rt, key) => {
          if (validKeys.has(key)) return;

          const line = state.lines[rt.lineId];
          // If the line itself was deleted or hidden via filter/visibility, remove immediately
          if (!line || !isLineShown(line, state.modeFilters) || rt.lastPolyline.length < 2) {
            existing.delete(key);
            return;
          }

          // Graceful drain: continue traveling to the terminus before disappearing
          rt.draining = true;
          const stepU = (dt * Math.max(1, state.simSpeed)) / Math.max(4, rt.oneWayDuration);
          rt.u += rt.goingForward ? stepU : -stepU;

          if (rt.u <= 0 || rt.u >= 1) {
            existing.delete(key);
            return;
          }

          const spriteId = ensureVehicleSprite(map, line.mode, line.color, line.flagColor);
          const { coord, bearing } = samplePolylineAt(rt.lastPolyline, rt.u);
          const heading = rt.goingForward ? bearing : (bearing + 180) % 360;
          const lastTag = state.language === 'th' ? ' · ขบวนสุดท้าย' : ' · Last service';

          features.push({
            type: 'Feature',
            properties: {
              vehicleKey: key,
              lineId: rt.lineId,
              spriteId,
              bearing: heading,
              draining: true,
              label: rt.label.includes(lastTag) ? rt.label : `${rt.label}${lastTag}`,
            },
            geometry: {
              type: 'Point',
              coordinates: coord,
            },
          });
        });

        // PATCH 45B: Line up multiple trains parked at the same origin/terminus station
        const holdQueues = new Map<string, GeoJSON.Feature<GeoJSON.Point>[]>();
        features.forEach((f) => {
          const stId = f.properties?.holdStationId as string | undefined;
          const phase = f.properties?.holdPhase as string | undefined;
          if (!stId || (phase !== 'origin-hold' && phase !== 'terminus-hold')) return;
          const qKey = `${phase}|${stId}`;
          const arr = holdQueues.get(qKey);
          if (arr) arr.push(f);
          else holdQueues.set(qKey, [f]);
        });
        holdQueues.forEach((queue) => {
          if (queue.length < 2) return;
          queue.sort(
            (a, b) =>
              Number(a.properties?.holdOrderMin ?? 0) -
              Number(b.properties?.holdOrderMin ?? 0)
          );
          queue.forEach((f, idx) => {
            if (idx === 0) return;
            const c = f.geometry.coordinates as LngLat;
            const bearing = Number(f.properties?.bearing ?? 0);
            // Offset trailing train backward along its heading so front train sits at platform head
            const backRad = ((bearing + 180) * Math.PI) / 180;
            const latRad = (c[1] * Math.PI) / 180;
            const metersPerPx =
              (156543.03392 * Math.max(0.2, Math.cos(latRad))) / Math.pow(2, zoom);
            const distM = idx * 24 * metersPerPx;
            const dLng = (Math.sin(backRad) * distM) / (111320 * Math.max(0.2, Math.cos(latRad)));
            const dLat = (Math.cos(backRad) * distM) / 110540;
            f.geometry.coordinates = [c[0] + dLng, c[1] + dLat];
          });
        });

        // PATCH 46A: Anti-overtake safe-spacing guard for trains on the same corridor segment
        const trainEnroute = features.filter(
          (f) => f.properties?.holdPhase === 'enroute' && f.properties?.isTrain === true
        );
        const byCorridor = new Map<string, GeoJSON.Feature<GeoJSON.Point>[]>();
        trainEnroute.forEach((f) => {
          const segKey = f.properties?.segPairKey as string | undefined;
          if (!segKey) return;
          const arr = byCorridor.get(segKey);
          if (arr) arr.push(f);
          else byCorridor.set(segKey, [f]);
        });
        byCorridor.forEach((group) => {
          if (group.length < 2) return;
          // Sort lead train first (higher segment progress u)
          group.sort(
            (a, b) => Number(b.properties?.segProgress ?? 0) - Number(a.properties?.segProgress ?? 0)
          );
          for (let i = 1; i < group.length; i++) {
            const lead = group[i - 1];
            const trail = group[i];
            const cLead = lead.geometry.coordinates as LngLat;
            const cTrail = trail.geometry.coordinates as LngLat;
            const bearing = Number(trail.properties?.bearing ?? 0);
            const latRad = (cLead[1] * Math.PI) / 180;
            const metersPerPx =
              (156543.03392 * Math.max(0.2, Math.cos(latRad))) / Math.pow(2, zoom);
            const minGapM = 30 * metersPerPx;
            const dxM = (cLead[0] - cTrail[0]) * 111320 * Math.max(0.2, Math.cos(latRad));
            const dyM = (cLead[1] - cTrail[1]) * 110540;
            const distM = Math.hypot(dxM, dyM);
            if (distM < minGapM) {
              // Hold trailing train smoothly behind the lead train along its heading
              const backRad = ((bearing + 180) * Math.PI) / 180;
              const dLng = (Math.sin(backRad) * minGapM) / (111320 * Math.max(0.2, Math.cos(latRad)));
              const dLat = (Math.cos(backRad) * minGapM) / 110540;
              trail.geometry.coordinates = [cLead[0] + dLng, cLead[1] + dLat];
              if (trail.properties) {
                trail.properties.isWaitingBehind = true;
              }
              const trailKey = trail.properties?.vehicleKey as string | undefined;
              if (followedSnap && trailKey && followedSnap.key === trailKey) {
                followedSnap.isWaitingBehind = true;
                followedSnap.coord = trail.geometry.coordinates as LngLat;
              }
            }
          }
        });

        const vehSource = map.getSource(VEHICLES_SOURCE_ID) as
          | maplibregl.GeoJSONSource
          | undefined;
        if (vehSource) {
          vehSource.setData({ type: 'FeatureCollection', features });
        }

        // Resolve ranked nearest-vehicle follow request from LED Departure Board
        let activeFollowKey = followKey;
        if (pendingNearest) {
          if (nearestCandidates.length > 0) {
            nearestCandidates.sort((a, b) => a.score - b.score);
            const idx = Math.max(
              0,
              Math.min(pendingNearest.rank ?? 0, nearestCandidates.length - 1)
            );
            const nearest = nearestCandidates[idx].snap;
            activeFollowKey = nearest.key;
            followedSnap = nearest;
            lastFollowSnapRef.current = now;
            useFollowStore.getState().followVehicle(nearest.key);
            useFollowStore.getState().updateSnapshot(nearest);
          } else {
            useFollowStore.getState().clearPendingNearest();
          }
        }

        // Lock camera directly to the followed vehicle coordinate (prevents frame-chasing jitter;
        // moveend viewport ticks are throttled during follow; drag cancels follow immediately)
        if (activeFollowKey) {
          const snap = followedSnap as FollowedVehicleSnapshot | null;
          if (snap) {
            const cur = map.getCenter();
            const dLng = snap.coord[0] - cur.lng;
            const dLat = snap.coord[1] - cur.lat;
            if (Math.abs(dLng) > 1e-6 || Math.abs(dLat) > 1e-6) {
              map.setCenter(snap.coord);
            }
            if (now - lastFollowSnapRef.current > 180) {
              lastFollowSnapRef.current = now;
              useFollowStore.getState().updateSnapshot(snap);
            }
          } else if (now - lastFollowSnapRef.current > 400) {
            // Vehicle ended its run or became hidden — exit follow cleanly
            useFollowStore.getState().stopFollowing();
          }
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  let hintText = t.hints.select;
  if (toolMode === 'draw') {
    hintText = activeLineId ? t.hints.drawReady : t.hints.drawNoLine;
  } else if (toolMode === 'waypoint') {
    hintText = t.hints.waypoint;
  }

  return (
    <div className="mp-map-wrapper">
      <div ref={containerRef} className="mp-map-canvas" />

      {!hasAnyLines && (
        <div className="mp-empty-overlay">
          <div className="mp-empty-card">
            <h2>{t.emptyState.title}</h2>
            <p>{t.emptyState.subtitle}</p>
            <ul>
              <li>{t.emptyState.step1}</li>
              <li>{t.emptyState.step2}</li>
              <li>{t.emptyState.step3}</li>
            </ul>
          </div>
        </div>
      )}

      <div className="mp-map-compass-bar" aria-label={language === 'th' ? 'เข็มทิศและมุมมองแผนที่' : 'Compass & view controls'}>
        <button
          type="button"
          className={`mp-compass-btn ${Math.abs(mapBearing) > 1 ? 'is-rotated' : ''}`}
          onClick={() => {
            if (useTransitStore.getState().soundEnabled) sfx.click();
            mapRef.current?.easeTo({ bearing: 0, duration: 400 });
          }}
          title={
            language === 'th'
              ? `รีเซ็ตทิศเหนือ (N) · ${Math.round(mapBearing)}°`
              : `Reset North (N) · ${Math.round(mapBearing)}°`
          }
          aria-label={language === 'th' ? 'รีเซ็ตทิศเหนือ' : 'Reset North'}
        >
          <span
            className="mp-compass-dial"
            style={{ transform: `rotate(${-mapBearing}deg)` }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <polygon points="12,2 15.5,12 12,10.5 8.5,12" fill="#ef4444" />
              <polygon points="12,22 15.5,12 12,13.5 8.5,12" fill="currentColor" opacity="0.45" />
              <circle cx="12" cy="12" r="1.6" fill="currentColor" />
            </svg>
          </span>
        </button>

        <button
          type="button"
          className={`mp-dim-btn ${mapPitch >= 15 ? 'is-3d' : ''}`}
          onClick={() => {
            const map = mapRef.current;
            if (!map) return;
            if (useTransitStore.getState().soundEnabled) sfx.click();
            const is3D = map.getPitch() >= 15;
            map.easeTo({ pitch: is3D ? 0 : 52, duration: 450 });
          }}
          title={
            mapPitch >= 15
              ? language === 'th'
                ? 'กลับเป็นมุมมอง 2D'
                : 'Switch to 2D view'
              : language === 'th'
                ? 'เอียงมุมมองเป็น 3D'
                : 'Tilt to 3D view'
          }
          aria-label={mapPitch >= 15 ? '2D' : '3D'}
        >
          {mapPitch >= 15 ? '2D' : '3D'}
        </button>
      </div>

      <div className="mp-hint-pill">{hintText}</div>
    </div>
  );
}
