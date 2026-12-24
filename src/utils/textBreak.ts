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
