import type maplibregl from 'maplibre-gl';
import type { LngLat } from '../types/transit';

let activeMapInstance: maplibregl.Map | null = null;

export function registerMapInstance(map: maplibregl.Map | null) {
  activeMapInstance = map;
}

export function getMapInstance(): maplibregl.Map | null {
  return activeMapInstance;
}

export function flyToLocation(center: LngLat, zoom: number) {
  if (!activeMapInstance) return;
  activeMapInstance.flyTo({ center, zoom, speed: 1.4, curve: 1.25 });
}

export function panToKeepingZoom(center: LngLat, minZoom = 13.5) {
  if (!activeMapInstance) return;
  const zoom = Math.max(activeMapInstance.getZoom(), minZoom);
  activeMapInstance.easeTo({ center, zoom, duration: 380 });
}
