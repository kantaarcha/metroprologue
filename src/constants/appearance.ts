export type AppearancePresetId =
  | 'ocean'
  | 'emerald'
  | 'sunset'
  | 'violet'
  | 'rose'
  | 'custom';

export interface AppearancePreset {
  id: Exclude<AppearancePresetId, 'custom'>;
  labelTh: string;
  labelEn: string;
  /** Primary / base tint color (Light / Dark) */
  primaryLight: string;
  primaryDark: string;
  /** Button / accent color */
  accent: string;
  accentHover: string;
}

export const APPEARANCE_PRESETS: AppearancePreset[] = [
  {
    id: 'ocean',
    labelTh: 'Ocean Blue (ค่าเริ่มต้น)',
    labelEn: 'Ocean Blue (Default)',
    primaryLight: '#eef5ff',
    primaryDark: '#000000',
    accent: '#2563eb',
    accentHover: '#1d4ed8',
  },
  {
    id: 'emerald',
    labelTh: 'Emerald Transit',
    labelEn: 'Emerald Transit',
    primaryLight: '#edfaf4',
    primaryDark: '#000000',
    accent: '#059669',
    accentHover: '#047857',
  },
  {
    id: 'sunset',
    labelTh: 'Bangkok Sunset',
    labelEn: 'Bangkok Sunset',
    primaryLight: '#fff4ec',
    primaryDark: '#000000',
    accent: '#ea580c',
    accentHover: '#c2410c',
  },
  {
    id: 'violet',
    labelTh: 'Royal Violet',
    labelEn: 'Royal Violet',
    primaryLight: '#f4f0ff',
    primaryDark: '#000000',
    accent: '#7c3aed',
    accentHover: '#6d28d9',
  },
  {
    id: 'rose',
    labelTh: 'Pop Rose',
    labelEn: 'Pop Rose',
    primaryLight: '#fff0f5',
    primaryDark: '#000000',
    accent: '#e11d48',
    accentHover: '#be123c',
  },
];

export function resolveAppearanceColors(
  presetId: AppearancePresetId,
  theme: 'light' | 'dark',
  customPrimary: string,
  customAccent: string
): { primary: string; accent: string; accentHover: string } {
  if (presetId === 'custom') {
    return {
      primary: customPrimary || (theme === 'dark' ? '#000000' : '#eef5ff'),
      accent: customAccent || '#2563eb',
      accentHover: customAccent || '#1d4ed8',
    };
  }
  const found =
    APPEARANCE_PRESETS.find((p) => p.id === presetId) ?? APPEARANCE_PRESETS[0];
  return {
    primary: theme === 'dark' ? found.primaryDark : found.primaryLight,
    accent: found.accent,
    accentHover: found.accentHover,
  };
}
