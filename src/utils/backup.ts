import type {
  Station,
  StationTransferLink,
  TransitLine,
  TransitProjectData,
} from '../types/transit';

const AUTOBACKUP_KEY = 'metroprologue_autobackup_v1';

export interface AutoBackupSnapshot {
  savedAt: number;
  data: TransitProjectData;
}

export interface AutoBackupMeta {
  savedAt: number;
  lineCount: number;
  stationCount: number;
}

export function saveAutoBackup(data: TransitProjectData): void {
  try {
    const snap: AutoBackupSnapshot = {
      savedAt: Date.now(),
      data,
    };
    window.localStorage.setItem(AUTOBACKUP_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getAutoBackupMeta(): AutoBackupMeta | null {
  try {
    const raw = window.localStorage.getItem(AUTOBACKUP_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as AutoBackupSnapshot;
    if (!snap || typeof snap.savedAt !== 'number' || !snap.data) return null;
    return {
      savedAt: snap.savedAt,
      lineCount: Object.keys(snap.data.lines ?? {}).length,
      stationCount: Object.keys(snap.data.stations ?? {}).length,
    };
  } catch {
    return null;
  }
}

export function loadAutoBackup(): TransitProjectData | null {
  try {
    const raw = window.localStorage.getItem(AUTOBACKUP_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as AutoBackupSnapshot;
    if (!snap || !snap.data || typeof snap.data !== 'object') return null;
    return snap.data;
  } catch {
    return null;
  }
}

/**
 * Downloads a single line along with its referenced stations & internal transfers as JSON.
 */
export function exportSingleLineJson(
  line: TransitLine,
  stations: Record<string, Station>,
  transfers: StationTransferLink[]
): void {
  const usedIds = new Set<string>();
  line.segments.forEach((seg) => {
    usedIds.add(seg.fromStationId);
    usedIds.add(seg.toStationId);
  });

  const lineStations: Record<string, Station> = {};
  usedIds.forEach((id) => {
    if (stations[id]) lineStations[id] = stations[id];
  });

  const lineTransfers = transfers.filter(
    (tr) => usedIds.has(tr.stationAId) && usedIds.has(tr.stationBId)
  );

  const payload: TransitProjectData = {
    schemaVersion: 1,
    stations: lineStations,
    lines: { [line.id]: line },
    transfers: lineTransfers,
  };

  const slug = (line.code || line.routeNumber || line.nameEn || line.id)
    .replace(/[^a-zA-Z0-9ก-๙_-]+/g, '-')
    .toLowerCase();
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `metroprologue-line-${slug}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
