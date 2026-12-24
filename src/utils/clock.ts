import { MODE_META, type TransitLine } from '../types/transit';

export function formatClockHHMM(totalMinutes: number): string {
  const norm = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(norm / 60);
  const mm = norm % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Estimates upcoming departure times (HH:MM) from a station based on the line's
 * vehicle count, mode speed, route distance, and current 24h sim clock.
 */
export function computeNextDepartures(
  line: TransitLine,
  routeDistanceKm: number,
  clockMinutes: number,
  count = 3
): string[] {
  const vehicles = line.vehicleCount ?? 2;
  if (vehicles <= 0) return [];
  const speedKmh = MODE_META[line.mode].defaultSpeedKmh;
  const roundTripMin = Math.max(6, (Math.max(1, routeDistanceKm) * 2 / speedKmh) * 60);
  const headwayMin = Math.max(2, Math.round(roundTripMin / vehicles));

  const nextStart = Math.ceil(clockMinutes / headwayMin) * headwayMin;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(formatClockHHMM(nextStart + i * headwayMin));
  }
  return out;
}
