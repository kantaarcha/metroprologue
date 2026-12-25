import type maplibregl from 'maplibre-gl';
import {
  MODE_META,
  type LngLat,
  type MapTheme,
  type Station,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import { getLinesPassingStation, isLineShown } from '../store/useTransitStore';
import { smoothPolyline } from './geometry';

export interface ExportPngOptions {
  map: maplibregl.Map;
  lines: Record<string, TransitLine>;
  stations: Record<string, Station>;
  modeFilters: Record<TransitMode, boolean>;
  theme: MapTheme;
  filename?: string;
}

/**
 * Composites the MapLibre WebGL canvas plus crisp vector lines, station hubs,
 * and labels directly onto an offscreen canvas (waypoints excluded automatically).
 */
export function exportMapToPng({
  map,
  lines,
  stations,
  modeFilters,
  theme,
  filename = 'metroprologue-network.png',
}: ExportPngOptions): void {
  const mapCanvas = map.getCanvas();
  const width = mapCanvas.width;
  const height = mapCanvas.height;
  const dpr = width / Math.max(1, mapCanvas.clientWidth);

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  // 1. Base map layer
  ctx.drawImage(mapCanvas, 0, 0, width, height);

  const project = (coord: LngLat) => {
    const p = map.project(coord);
    return { x: p.x * dpr, y: p.y * dpr };
  };

  // Collect visible segments grouped by grade so layer order matches live map
  const drawSegmentsForGrade = (grade: 'underground' | 'at-grade' | 'elevated') => {
    Object.values(lines).forEach((line) => {
      if (!isLineShown(line, modeFilters)) return;
      const baseW = MODE_META[line.mode].lineWidth * dpr;

      line.segments.forEach((seg) => {
        if (seg.fromStationId === seg.toStationId || seg.grade !== grade) return;
        const fromSt = stations[seg.fromStationId];
        const toSt = stations[seg.toStationId];
        if (!fromSt || !toSt) return;

        const raw: LngLat[] = [fromSt.coordinates, ...seg.waypoints, toSt.coordinates];
        const pts = (line.lineStyle === 'smooth' ? smoothPolyline(raw, 10) : raw).map(project);
        if (pts.length < 2) return;

        const strokePath = () => {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
        };

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (grade === 'underground') {
          ctx.strokeStyle = line.color;
          ctx.lineWidth = baseW;
          ctx.globalAlpha = 0.72;
          ctx.setLineDash([baseW * 2, baseW * 1.4]);
          strokePath();
        } else if (grade === 'at-grade') {
          ctx.strokeStyle = theme === 'dark' ? '#0f172a' : '#ffffff';
          ctx.lineWidth = baseW + 2.5 * dpr;
          ctx.globalAlpha = 0.9;
          strokePath();

          ctx.strokeStyle = line.color;
          ctx.lineWidth = baseW;
          ctx.globalAlpha = 0.96;
          strokePath();
        } else {
          ctx.strokeStyle = theme === 'dark' ? '#e2e8f0' : '#0f172a';
          ctx.lineWidth = baseW + 4.2 * dpr;
          ctx.globalAlpha = theme === 'dark' ? 0.55 : 0.45;
          strokePath();

          ctx.strokeStyle = line.color;
          ctx.lineWidth = baseW + 0.8 * dpr;
          ctx.globalAlpha = 1;
          strokePath();
        }

        ctx.restore();
      });
    });
  };

  drawSegmentsForGrade('underground');
  drawSegmentsForGrade('at-grade');
  drawSegmentsForGrade('elevated');

  // 2. Stations & Auto-Interchange hubs + clean code labels
  ctx.font = `700 ${10 * dpr}px "Google Sans", "Noto Sans Thai", sans-serif`;
  ctx.textBaseline = 'middle';

  Object.values(stations).forEach((station) => {
    const passing = getLinesPassingStation(lines, station.id).filter(
      (l) => isLineShown(l, modeFilters) && !l.skippedStationIds?.includes(station.id)
    );
    if (passing.length === 0) return;

    const pt = project(station.coordinates);
    const isHub = passing.length >= 2;
    const radius = (isHub ? 9 : 7) * dpr;

    ctx.save();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3 * dpr;
    ctx.strokeStyle = isHub ? '#0f172a' : passing[0].color;
    ctx.stroke();

    // Label pill above station
    const label = station.code || '';
    if (label) {
      const textW = ctx.measureText(label).width;
      const dotsW = isHub ? Math.min(4, passing.length) * 9 * dpr : 0;
      const padX = 6 * dpr;
      const pillW = textW + dotsW + padX * 2;
      const pillH = 18 * dpr;
      const pillX = pt.x - pillW / 2;
      const pillY = pt.y - radius - pillH - 4 * dpr;

      ctx.fillStyle = theme === 'dark' ? 'rgba(15,23,42,0.92)' : 'rgba(255,255,255,0.94)';
      ctx.strokeStyle = theme === 'dark' ? 'rgba(248,250,252,0.28)' : 'rgba(15,23,42,0.2)';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 5 * dpr);
      ctx.fill();
      ctx.stroke();

      let cursorX = pillX + padX;
      if (isHub) {
        passing.slice(0, 4).forEach((l) => {
          ctx.beginPath();
          ctx.arc(cursorX + 3 * dpr, pillY + pillH / 2, 3 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = l.color;
          ctx.fill();
          cursorX += 9 * dpr;
        });
      }

      ctx.fillStyle = theme === 'dark' ? '#f8fafc' : '#0f172a';
      ctx.fillText(label, cursorX, pillY + pillH / 2);
    }

    ctx.restore();
  });

  // Trigger download
  const link = document.createElement('a');
  link.download = filename;
  link.href = out.toDataURL('image/png');
  link.click();
}
