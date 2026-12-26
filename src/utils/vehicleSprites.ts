import type maplibregl from 'maplibre-gl';
import type { TransitMode } from '../types/transit';

/**
 * Generates a deterministic MapLibre image ID for a mode + color (+ ferry flag) sprite.
 */
export function getVehicleSpriteId(
  mode: TransitMode,
  color: string,
  flagColor?: string
): string {
  const c = (color || '#2563eb').replace('#', '').toLowerCase();
  const f = mode === 'ferry' ? (flagColor || color || '#f97316').replace('#', '').toLowerCase() : 'none';
  return `mp_veh_${mode}_${c}_${f}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function renderSpriteImageData(
  mode: TransitMode,
  color: string,
  flagColor?: string
): ImageData {
  // 48x64 canvas (or taller 48x108 for multi-coach bogie trains), pixelRatio: 2, pointing NORTH (0 deg)
  const w = 48;
  const h = mode === 'train' ? 108 : 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const cx = w / 2;

  ctx.clearRect(0, 0, w, h);

  // Soft drop shadow for map legibility
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1.5;

  if (mode === 'ferry') {
    // Tapered boat hull pointing north
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.quadraticCurveTo(cx + 14, 18, cx + 12, 46);
    ctx.lineTo(cx + 9, 57);
    ctx.lineTo(cx - 9, 57);
    ctx.lineTo(cx - 12, 46);
    ctx.quadraticCurveTo(cx - 14, 18, cx, 6);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Inner deck
    ctx.beginPath();
    ctx.moveTo(cx, 13);
    ctx.quadraticCurveTo(cx + 8, 22, cx + 7, 45);
    ctx.lineTo(cx - 7, 45);
    ctx.quadraticCurveTo(cx - 8, 22, cx, 13);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();

    // Distinct ferry flag badge
    ctx.beginPath();
    ctx.arc(cx, 35, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = flagColor || color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  } else if (mode === 'train') {
    // Multi-coach articulated train: Locomotive + 2 coupled bogie coaches (PATCH 45B)
    // Gangway / coupler connectors (drawn underneath car bodies)
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#0f172a';
    drawRoundedRect(ctx, cx - 5, 36, 10, 7, 2);
    ctx.fill();
    drawRoundedRect(ctx, cx - 5, 68, 10, 7, 2);
    ctx.fill();

    // Re-enable soft shadow for car bodies
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;

    // 1. Lead Locomotive
    ctx.beginPath();
    ctx.moveTo(cx, 4);
    ctx.quadraticCurveTo(cx + 10.5, 9, cx + 10.5, 20);
    ctx.lineTo(cx + 10.5, 35);
    ctx.quadraticCurveTo(cx + 10.5, 38, cx + 7.5, 38);
    ctx.lineTo(cx - 7.5, 38);
    ctx.quadraticCurveTo(cx - 10.5, 38, cx - 10.5, 35);
    ctx.lineTo(cx - 10.5, 20);
    ctx.quadraticCurveTo(cx - 10.5, 9, cx, 4);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Twin warm headlights
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx - 4.5, 9, 1.8, 0, Math.PI * 2);
    ctx.arc(cx + 4.5, 9, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Front cab windshield
    drawRoundedRect(ctx, cx - 6.5, 13, 13, 6.5, 2.5);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fill();

    // Roof vents / detail on locomotive
    drawRoundedRect(ctx, cx - 4, 23, 8, 10, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();

    // 2. Middle Passenger Bogie Coach
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    drawRoundedRect(ctx, cx - 10, 41, 20, 29, 3.5);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Side windows strip (middle coach)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.fillRect(cx - 8, 45, 2.2, 21);
    ctx.fillRect(cx + 5.8, 45, 2.2, 21);
    // Roof AC pods (middle coach)
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    drawRoundedRect(ctx, cx - 3.5, 45, 7, 6, 1.5);
    ctx.fill();
    drawRoundedRect(ctx, cx - 3.5, 59, 7, 6, 1.5);
    ctx.fill();

    // 3. Rear Passenger Bogie Coach
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    drawRoundedRect(ctx, cx - 10, 73, 20, 29, 4.5);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Side windows strip (rear coach)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.fillRect(cx - 8, 77, 2.2, 20);
    ctx.fillRect(cx + 5.8, 77, 2.2, 20);
    // Roof AC pods (rear coach)
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    drawRoundedRect(ctx, cx - 3.5, 77, 7, 6, 1.5);
    ctx.fill();
    drawRoundedRect(ctx, cx - 3.5, 90, 7, 6, 1.5);
    ctx.fill();
    // Rear tail lamps
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.arc(cx - 5, 99.5, 1.4, 0, Math.PI * 2);
    ctx.arc(cx + 5, 99.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (mode === 'metro') {
    // Sleek rounded EMU metro car
    drawRoundedRect(ctx, cx - 11, 7, 22, 50, 8);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Front windshield
    drawRoundedRect(ctx, cx - 7.5, 11.5, 15, 6.5, 3);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();

    // Side highlight bar
    drawRoundedRect(ctx, cx - 5, 24, 10, 20, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fill();
  } else if (mode === 'tram') {
    // Compact light-rail tram with pantograph crossbar
    drawRoundedRect(ctx, cx - 10, 11, 20, 42, 7);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    drawRoundedRect(ctx, cx - 6.5, 15, 13, 5.5, 2.5);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    ctx.fill();

    // Pantograph bar
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 7, 32);
    ctx.lineTo(cx + 7, 32);
    ctx.stroke();
  } else {
    // Road transit modes (bus, van, songthaew, redtruck, subaru, popbus)
    const isSmall = mode === 'subaru' || mode === 'van' || mode === 'songthaew' || mode === 'redtruck';
    const bw = isSmall ? 18 : 20;
    const bh = isSmall ? 34 : 40;
    const y0 = (h - bh) / 2;

    drawRoundedRect(ctx, cx - bw / 2, y0, bw, bh, isSmall ? 5.5 : 6.5);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Windshield facing north
    drawRoundedRect(ctx, cx - bw / 2 + 3, y0 + 3.5, bw - 6, 6, 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();

    // Subtle roof rack / indicator
    if (mode === 'redtruck' || mode === 'songthaew') {
      drawRoundedRect(ctx, cx - bw / 2 + 3.5, y0 + 13, bw - 7, bh - 17, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fill();
    } else {
      drawRoundedRect(ctx, cx - 4, y0 + 14, 8, 8, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.fill();
    }
  }

  return ctx.getImageData(0, 0, w, h);
}

/**
 * Ensures the sprite image for a mode/color(/flagColor) combo is registered on the MapLibre map.
 */
export function ensureVehicleSprite(
  map: maplibregl.Map,
  mode: TransitMode,
  color: string,
  flagColor?: string
): string {
  const id = getVehicleSpriteId(mode, color, flagColor);
  if (!map.hasImage(id)) {
    const imgData = renderSpriteImageData(mode, color, flagColor);
    map.addImage(id, imgData, { pixelRatio: 2 });
  }
  return id;
}
