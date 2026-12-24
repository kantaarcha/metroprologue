/**
 * Returns true if a hex color is light enough that dark text should be used on top.
 */
export function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return null;
}

export function getRelativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

/**
 * Picks dark text (#0f172a) on light/white/yellow backgrounds and white (#ffffff) on dark ones.
 */
export function getContrastTextColor(bgHex: string): '#0f172a' | '#ffffff' {
  const lum = getRelativeLuminance(bgHex);
  return lum > 0.45 ? '#0f172a' : '#ffffff';
}

/**
 * Returns inline style for a line-code badge ensuring legible text contrast
 * and a subtle border when the badge color is very light/white.
 */
export function getLineBadgeStyle(bgHex: string): {
  backgroundColor: string;
  color: '#0f172a' | '#ffffff';
  boxShadow?: string;
} {
  const lum = getRelativeLuminance(bgHex);
  const color: '#0f172a' | '#ffffff' = lum > 0.45 ? '#0f172a' : '#ffffff';
  if (lum > 0.78) {
    return {
      backgroundColor: bgHex,
      color,
      boxShadow: 'inset 0 0 0 1px rgba(15, 23, 42, 0.28)',
    };
  }
  return { backgroundColor: bgHex, color };
}
