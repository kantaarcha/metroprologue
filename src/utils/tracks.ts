import type { LineTrackRef, LngLat, RouteSegment, TransitTrack } from '../types/transit';

/**
 * Extracts ordered station IDs along a sequence of segments.
 */
export function getOrderedSegmentStationIds(segments: RouteSegment[]): string[] {
  const real = segments.filter((s) => s.fromStationId !== s.toStationId);
  if (real.length === 0) return [];
  const ids: string[] = [real[0].fromStationId];
  for (const seg of real) {
    if (ids[ids.length - 1] !== seg.toStationId) {
      ids.push(seg.toStationId);
    }
  }
  return ids;
}

/**
 * Resolves a single LineTrackRef against a TransitTrack, slicing between optional
 * fromStationId and toStationId (supports both forward and reverse traversal!).
 */
export function resolveTrackRefSegments(
  track: TransitTrack,
  ref: LineTrackRef,
  idPrefix: string
): RouteSegment[] {
  const real = track.segments.filter((s) => s.fromStationId !== s.toStationId);
  if (real.length === 0) return [];

  const stationIds = getOrderedSegmentStationIds(real);
  const startIdx = ref.fromStationId ? stationIds.indexOf(ref.fromStationId) : 0;
  const endIdx = ref.toStationId
    ? stationIds.indexOf(ref.toStationId)
    : stationIds.length - 1;

  if (startIdx < 0 || endIdx < 0 || startIdx === endIdx) {
    // Fallback to full track forward if endpoints are missing or identical
    return real.map((s, idx) => ({
      ...s,
      id: `${idPrefix}_${idx}`,
      waypoints: s.waypoints.map((w) => [w[0], w[1]] as LngLat),
    }));
  }

  if (startIdx < endIdx) {
    return real.slice(startIdx, endIdx).map((s, idx) => ({
      ...s,
      id: `${idPrefix}_${idx}`,
      waypoints: s.waypoints.map((w) => [w[0], w[1]] as LngLat),
    }));
  }

  // Reverse traversal
  const sliced = real.slice(endIdx, startIdx).reverse();
  return sliced.map((s, idx) => ({
    ...s,
    id: `${idPrefix}_rev_${idx}`,
    fromStationId: s.toStationId,
    toStationId: s.fromStationId,
    waypoints: [...s.waypoints].reverse().map((w) => [w[0], w[1]] as LngLat),
  }));
}

/**
 * Resolves a chained list of LineTrackRefs into a flat ordered RouteSegment array.
 */
export function resolveChainedTrackSegments(
  tracks: Record<string, TransitTrack>,
  refs: LineTrackRef[],
  lineId: string
): RouteSegment[] {
  const out: RouteSegment[] = [];
  refs.forEach((ref, rIdx) => {
    const tr = tracks[ref.trackId];
    if (!tr) return;
    const segs = resolveTrackRefSegments(tr, ref, `${lineId}_tr${rIdx}`);
    segs.forEach((seg) => out.push(seg));
  });
  return out;
}

/**
 * Returns a canonical undirected key for a station pair so overlapping segments
 * from different lines can be offset in parallel on the map.
 */
export function getStationPairKey(aId: string, bId: string): string {
  return aId < bId ? `${aId}__${bId}` : `${bId}__${aId}`;
}

/**
 * Offsets a polyline perpendicular to its travel direction by `offsetMeters`.
 * Used for automatic parallel lane rendering when multiple lines share a track.
 */
export function offsetPolylineMeters(coords: LngLat[], offsetMeters: number): LngLat[] {
  if (Math.abs(offsetMeters) < 0.01 || coords.length < 2) return coords;

  const out: LngLat[] = [];
  for (let i = 0; i < coords.length; i++) {
    const prev = coords[Math.max(0, i - 1)];
    const next = coords[Math.min(coords.length - 1, i + 1)];
    const latRad = (coords[i][1] * Math.PI) / 180;
    const mPerDegLng = 111320 * Math.max(0.2, Math.cos(latRad));
    const mPerDegLat = 110540;

    const dx = (next[0] - prev[0]) * mPerDegLng;
    const dy = (next[1] - prev[1]) * mPerDegLat;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) {
      out.push(coords[i]);
      continue;
    }
    // Right-hand perpendicular normal
    const nx = dy / len;
    const ny = -dx / len;
    out.push([
      coords[i][0] + (nx * offsetMeters) / mPerDegLng,
      coords[i][1] + (ny * offsetMeters) / mPerDegLat,
    ]);
  }
  return out;
}
