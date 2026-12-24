export type DistanceUnit = 'km' | 'mi';
export type SpeedUnit = 'kmh' | 'mph';

const KM_TO_MI = 0.621371;

export function formatDistanceValue(km: number, unit: DistanceUnit): number {
  return unit === 'mi' ? km * KM_TO_MI : km;
}

export function getDistanceUnitLabel(unit: DistanceUnit, lang: 'th' | 'en'): string {
  if (unit === 'mi') {
    return lang === 'th' ? 'ไมล์' : 'mi';
  }
  return lang === 'th' ? 'กม.' : 'km';
}

export function formatSpeed(kmh: number, unit: SpeedUnit, lang: 'th' | 'en'): string {
  const val = unit === 'mph' ? kmh * KM_TO_MI : kmh;
  const label =
    unit === 'mph'
      ? lang === 'th'
        ? 'ไมล์/ชม.'
        : 'mph'
      : lang === 'th'
        ? 'กม./ชม.'
        : 'km/h';
  return `${Math.round(val)} ${label}`;
}
