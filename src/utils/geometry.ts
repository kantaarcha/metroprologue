import type { LngLat } from '../types/transit';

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
