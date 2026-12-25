/**
 * Splits user text by the `|` delimiter so typing `|` inserts a manual line break.
 * Example: "สายสีเขียว | สุขุมวิท" -> ["สายสีเขียว", "สุขุมวิท"]
 */
export function splitPipeLines(text: string): string[] {
  if (!text) return [];
  const parts = text
    .split('|')
    .map((part) => part.trim())
    .filter((part, idx, arr) => part.length > 0 || (arr.length === 1 && idx === 0));
  return parts.length > 0 ? parts : [text];
}

export function stripPipeBreaks(text: string): string {
  return splitPipeLines(text).join(' ');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatPipeHtml(text: string): string {
  return splitPipeLines(text).map(escapeHtml).join('<br />');
}

type WordSegmenter = {
  segment(input: string): Iterable<{ segment: string; isWordLike?: boolean }>;
};

let cachedThaiSegmenter: WordSegmenter | null | undefined;

function getThaiSegmenter(): WordSegmenter | null {
  if (cachedThaiSegmenter !== undefined) return cachedThaiSegmenter;
  try {
    const Seg = (
      Intl as unknown as {
        Segmenter?: new (
          locale: string,
          opts: { granularity: 'word' }
        ) => WordSegmenter;
      }
    ).Segmenter;
    cachedThaiSegmenter = Seg ? new Seg('th', { granularity: 'word' }) : null;
  } catch {
    cachedThaiSegmenter = null;
  }
  return cachedThaiSegmenter;
}

/**
 * Splits Thai/mixed text into real word tokens using native Intl.Segmenter
 * so long station names wrap cleanly at word boundaries instead of cutting mid-character.
 */
export function segmentThaiWords(text: string): string[] {
  if (!text) return [];
  const seg = getThaiSegmenter();
  if (!seg || !/[\u0E00-\u0E7F]/.test(text)) {
    return [text];
  }
  const tokens: string[] = [];
  for (const part of seg.segment(text)) {
    if (part.segment) tokens.push(part.segment);
  }
  return tokens.length > 0 ? tokens : [text];
}
