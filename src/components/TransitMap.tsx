import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  BANGKOK_CENTER,
  MODE_META,
  type LngLat,
  type MapTheme,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import {
  getLinesPassingStation,
  isLineShown,
  useTransitStore,
} from '../store/useTransitStore';
import {
  findBestWaypointInsertIndex,
  polylineDistanceKm,
  samplePolylineAt,
  smoothPolyline,
} from '../utils/geometry';
import { TRANSLATIONS } from '../i18n/translations';
import { registerMapInstance } from '../utils/mapBridge';

const STYLE_URLS: Record<MapTheme, string> = {
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
};

const LINES_SOURCE_ID = 'transit-lines-source';
const UNDERGROUND_LAYER_ID = 'transit-lines-underground';
const AT_GRADE_OUTLINE_ID = 'transit-lines-at-grade-outline';
const AT_GRADE_LAYER_ID = 'transit-lines-at-grade';
const ELEVATED_CASING_ID = 'transit-lines-elevated-casing';
const ELEVATED_LAYER_ID = 'transit-lines-elevated';
const LINES_HIT_LAYER_ID = 'transit-lines-hit-layer';

function buildFullLinePolyline(
  line: TransitLine,
  stations: Record<string, { coordinates: LngLat }>
): LngLat[] {
  const realSegs = line.segments.filter((s) => s.fromStationId !== s.toStationId);
  if (realSegs.length === 0) return [];
  const points: LngLat[] = [];
  realSegs.forEach((seg, idx) => {
    const fromSt = stations[seg.fromStationId];
    const toSt = stations[seg.toStationId];
    if (!fromSt || !toSt) return;
    if (idx === 0) points.push(fromSt.coordinates);
    seg.waypoints.forEach((wp) => points.push(wp));
    points.push(toSt.coordinates);
  });
  return line.lineStyle === 'smooth' ? smoothPolyline(points, 8) : points;
}

function buildLinesGeoJSON(
  lines: Record<string, TransitLine>,
  stations: Record<string, { coordinates: LngLat }>,
  modeFilters: Record<TransitMode, boolean>
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  const features: GeoJSON.Feature<GeoJSON.LineString>[] = [];

  Object.values(lines).forEach((line) => {
    if (!isLineShown(line, modeFilters)) return;
    line.segments.forEach((seg) => {
      if (seg.fromStationId === seg.toStationId) return;
      const fromSt = stations[seg.fromStationId];
      const toSt = stations[seg.toStationId];
      if (!fromSt || !toSt) return;

      const rawCoords: LngLat[] = [
        fromSt.coordinates,
        ...seg.waypoints,
        toSt.coordinates,
      ];
      const coords =
        line.lineStyle === 'smooth' ? smoothPolyline(rawCoords, 10) : rawCoords;

      features.push({
        type: 'Feature',
        properties: {
          lineId: line.id,
          segmentId: seg.id,
          color: line.color,
          width: MODE_META[line.mode].lineWidth,
          mode: line.mode,
          grade: seg.grade,
        },
        geometry: {
          type: 'LineString',
          coordinates: coords,
        },
      });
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
        'line-opacity': 0.72,
        'line-dasharray': [2, 1.4],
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
        'line-opacity': 0.9,
      },
    });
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
        'line-opacity': 0.96,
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
        'line-opacity': theme === 'dark' ? 0.55 : 0.45,
      },
    });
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
        'line-opacity': 1,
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
}

export function TransitMap() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const stationMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const waypointMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const vehicleMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const loadedThemeRef = useRef<MapTheme | null>(null);
  const simTimeRef = useRef<number>(0);

  const theme = useTransitStore((s) => s.theme);
  const language = useTransitStore((s) => s.language);
  const toolMode = useTransitStore((s) => s.toolMode);
  const showWaypoints = useTransitStore((s) => s.showWaypoints);
  const modeFilters = useTransitStore((s) => s.modeFilters);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const activeLineId = useTransitStore((s) => s.activeLineId);
  const selectedStationId = useTransitStore((s) => s.selectedStationId);

  const t = TRANSLATIONS[language];
  const hasAnyLines = Object.keys(lines).length > 0;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URLS[theme],
      center: BANGKOK_CENTER,
      zoom: 12,
      preserveDrawingBuffer: true,
      attributionControl: false,
    });

    loadedThemeRef.current = theme;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    const syncSourceData = () => {
      const state = useTransitStore.getState();
      ensureLineLayers(map, state.theme);
      const source = map.getSource(LINES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (source) {
        source.setData(
          buildLinesGeoJSON(state.lines, state.stations, state.modeFilters)
        );
      }
    };

    map.on('style.load', syncSourceData);

    map.on('click', (e) => {
      const state = useTransitStore.getState();
      const clickCoord: LngLat = [e.lngLat.lng, e.lngLat.lat];

      if (state.toolMode === 'draw') {
        if (state.activeLineId) {
          state.addStationToActiveLine(clickCoord);
        }
        return;
      }

      if (state.toolMode === 'waypoint') {
        const hitFeatures = map.queryRenderedFeatures(e.point, {
          layers: map.getLayer(LINES_HIT_LAYER_ID) ? [LINES_HIT_LAYER_ID] : [],
        });
        if (hitFeatures.length > 0) {
          const props = hitFeatures[0].properties as {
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
              state.addWaypointToSegment(props.lineId, props.segmentId, clickCoord, insertIndex);
            }
          }
        }
        return;
      }

      state.setSelectedStationId(null);
    });

    map.on('mousemove', (e) => {
      const state = useTransitStore.getState();
      if (state.toolMode === 'draw') {
        map.getCanvas().style.cursor = state.activeLineId ? 'crosshair' : 'default';
      } else if (state.toolMode === 'waypoint') {
        const hits = map.getLayer(LINES_HIT_LAYER_ID)
          ? map.queryRenderedFeatures(e.point, { layers: [LINES_HIT_LAYER_ID] })
          : [];
        map.getCanvas().style.cursor = hits.length > 0 ? 'copy' : 'default';
      } else {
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
      vehicleMarkersRef.current.forEach((m) => m.remove());
      vehicleMarkersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (loadedThemeRef.current === theme) return;
    loadedThemeRef.current = theme;
    map.setStyle(STYLE_URLS[theme]);
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    ensureLineLayers(map, theme);
    const source = map.getSource(LINES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(buildLinesGeoJSON(lines, stations, modeFilters));
    }
  }, [lines, stations, modeFilters, theme]);

  // Station & Auto-Interchange markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const existing = stationMarkersRef.current;
    const validIds = new Set<string>();

    Object.values(stations).forEach((station) => {
      const passingLines = getLinesPassingStation(lines, station.id).filter((l) =>
        isLineShown(l, modeFilters)
      );
      if (passingLines.length === 0) return;

      validIds.add(station.id);
      let marker = existing.get(station.id);
      const isSelected = station.id === selectedStationId;
      const isInterchange = passingLines.length >= 2;
      const primaryColor = passingLines[0].color;

      if (!marker) {
        const el = document.createElement('div');
        el.className = 'mp-station-marker';
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const st = useTransitStore.getState();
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

      const el = marker.getElement();
      el.classList.toggle('is-selected', isSelected);
      el.classList.toggle('is-interchange', isInterchange);
      el.style.borderColor = isInterchange ? '' : primaryColor;
      const displayName = language === 'th' ? station.nameTh : station.nameEn;
      el.title = `${station.code} · ${displayName}`;

      if (isInterchange) {
        const dotsHtml = passingLines
          .slice(0, 4)
          .map(
            (l) => `<span class="mp-hub-dot" style="background:${l.color}"></span>`
          )
          .join('');
        el.innerHTML = `<span class="mp-station-label is-hub">${dotsHtml}<span>${station.code}</span></span>`;
      } else {
        el.innerHTML = `<span class="mp-station-label">${station.code}</span>`;
      }
    });

    existing.forEach((marker, id) => {
      if (!validIds.has(id)) {
        marker.remove();
        existing.delete(id);
      }
    });
  }, [stations, lines, modeFilters, selectedStationId, language]);

  // Waypoint markers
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
              el.addEventListener('click', (ev) => ev.stopPropagation());
              el.addEventListener('contextmenu', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                useTransitStore.getState().removeWaypoint(line.id, seg.id, idx);
              });

              marker = new maplibregl.Marker({
                element: el,
                draggable: true,
                anchor: 'center',
              })
                .setLngLat(wp)
                .addTo(map);

              marker.on('drag', () => {
                const pos = marker!.getLngLat();
                useTransitStore.getState().moveWaypoint(line.id, seg.id, idx, [pos.lng, pos.lat]);
              });

              existing.set(key, marker);
            } else {
              const cur = marker.getLngLat();
              if (Math.abs(cur.lng - wp[0]) > 1e-7 || Math.abs(cur.lat - wp[1]) > 1e-7) {
                marker.setLngLat(wp);
              }
            }

            marker.getElement().style.borderColor = line.color;
          });
        });
      });
    }

    existing.forEach((marker, key) => {
      if (!validKeys.has(key)) {
        marker.remove();
        existing.delete(key);
      }
    });
  }, [lines, modeFilters, showWaypoints]);

  // Live animated vehicles & ferry boats loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const map = mapRef.current;
      const state = useTransitStore.getState();

      if (state.isPlaying) {
        simTimeRef.current += dt * state.simSpeed;
      }

      if (map) {
        const existing = vehicleMarkersRef.current;
        const validKeys = new Set<string>();

        Object.values(state.lines).forEach((line) => {
          if (!isLineShown(line, state.modeFilters)) return;
          const count = line.vehicleCount ?? 2;
          if (count <= 0) return;

          const polyline = buildFullLinePolyline(line, state.stations);
          if (polyline.length < 2) return;

          const lengthKm = Math.max(0.2, polylineDistanceKm(polyline));
          // Visual speed factor so vehicles glide pleasantly across Bangkok-scale maps
          const speedKmPerSec = (MODE_META[line.mode].defaultSpeedKmh / 60) * 0.45;
          const oneWayDuration = Math.max(4, lengthKm / speedKmPerSec);

          for (let i = 0; i < count; i++) {
            const key = `${line.id}__v_${i}`;
            validKeys.add(key);

            const phase = (simTimeRef.current / oneWayDuration + (i * 2) / count) % 2;
            const u = phase <= 1 ? phase : 2 - phase;
            const { coord } = samplePolylineAt(polyline, u);

            let marker = existing.get(key);
            if (!marker) {
              const el = document.createElement('div');
              el.className = `mp-vehicle-marker is-${line.mode}`;
              if (line.mode === 'ferry') {
                el.innerHTML = `<span class="mp-vehicle-flag" style="background:${line.flagColor || line.color}"></span>`;
              }
              marker = new maplibregl.Marker({
                element: el,
                anchor: 'center',
              })
                .setLngLat(coord)
                .addTo(map);
              existing.set(key, marker);
            } else {
              marker.setLngLat(coord);
            }

            const el = marker.getElement();
            el.style.backgroundColor = line.color;
            el.title = `${line.code} · ${state.language === 'th' ? line.nameTh : line.nameEn}`;
            if (line.mode === 'ferry') {
              const flag = el.querySelector('.mp-vehicle-flag') as HTMLElement | null;
              if (flag) {
                flag.style.backgroundColor = line.flagColor || line.color;
              }
            }
          }
        });

        existing.forEach((marker, key) => {
          if (!validKeys.has(key)) {
            marker.remove();
            existing.delete(key);
          }
        });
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

      <div className="mp-hint-pill">{hintText}</div>
    </div>
  );
}
