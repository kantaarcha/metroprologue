import type { LngLat, TransitLine } from '../types/transit';

/**
 * Given a polyline of points [from, ...waypoints, to] and a clicked point P,
 * returns the waypoint insertIndex (0..waypoints.length) corresponding to the
 * closest sub-segment.
 */
export function findBestWaypointInsertIndex(points: LngLat[], clickPoint: LngLat): number {
  let bestSegmentIdx = 0;
  let bestDistSq = Infinity;

  const [px, py] = clickPoint;

  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;

    let t = 0;
    if (abLenSq > 0) {
      t = ((px - ax) * abx + (py - ay) * aby) / abLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const projX = ax + t * abx;
    const projY = ay + t * aby;
    const dx = px - projX;
    const dy = py - projY;
    const distSq = dx * dx + dy * dy;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestSegmentIdx = i;
    }
  }

  return bestSegmentIdx;
}

/**
 * Returns the minimum distance (in km) from `clickPoint` to any sub-segment of `points`,
 * along with the sub-segment index and normalized projection parameter `t` in [0, 1].
 */
export function pointToPolylineDistanceKm(
  points: LngLat[],
  clickPoint: LngLat
): { distKm: number; segmentIdx: number; t: number } {
  let bestDistKm = Infinity;
  let bestIdx = 0;
  let bestT = 0;
  const [px, py] = clickPoint;

  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;

    let t = 0;
    if (abLenSq > 0) {
      t = ((px - ax) * abx + (py - ay) * aby) / abLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const proj: LngLat = [ax + t * abx, ay + t * aby];
    const d = haversineDistanceKm(clickPoint, proj);
    if (d < bestDistKm) {
      bestDistKm = d;
      bestIdx = i;
      bestT = t;
    }
  }

  return { distKm: bestDistKm, segmentIdx: bestIdx, t: bestT };
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function polylineDistanceKm(points: LngLat[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += haversineDistanceKm(points[i], points[i + 1]);
  }
  return total;
}

/**
 * Generates a smooth curve through control points using Catmull-Rom interpolation.
 */
export function smoothPolyline(points: LngLat[], samplesPerSegment = 10): LngLat[] {
  if (points.length <= 2) return points;

  const result: LngLat[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;

      const lng =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const lat =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      result.push([lng, lat]);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

/**
 * Returns interpolated [lng, lat] and bearing angle (deg) at fraction u in [0, 1] along polyline.
 */
export function samplePolylineAt(
  points: LngLat[],
  u: number
): { coord: LngLat; bearing: number } {
  if (points.length === 0) return { coord: [0, 0], bearing: 0 };
  if (points.length === 1) return { coord: points[0], bearing: 0 };

  const clampedU = Math.max(0, Math.min(1, u));
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const d = haversineDistanceKm(points[i], points[i + 1]);
    segLengths.push(d);
    total += d;
  }

  if (total === 0) return { coord: points[0], bearing: 0 };
  const target = clampedU * total;
  let acc = 0;

  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (acc + len >= target || i === segLengths.length - 1) {
      const localT = len > 0 ? (target - acc) / len : 0;
      const a = points[i];
      const b = points[i + 1];
      const coord: LngLat = [
        a[0] + (b[0] - a[0]) * localT,
        a[1] + (b[1] - a[1]) * localT,
      ];
      const bearing = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
      return { coord, bearing };
    }
    acc += len;
  }

  return { coord: points[points.length - 1], bearing: 0 };
}

export function lineDistanceKm(
  line: TransitLine,
  stations: Record<string, { coordinates: LngLat }>
): number {
  let total = 0;
  line.segments.forEach((seg) => {
    if (seg.fromStationId === seg.toStationId) return;
    const fromSt = stations[seg.fromStationId];
    const toSt = stations[seg.toStationId];
    if (!fromSt || !toSt) return;
    total += polylineDistanceKm([fromSt.coordinates, ...seg.waypoints, toSt.coordinates]);
  });
  return total;
}



