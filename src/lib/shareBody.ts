/**
 * Combine Web Share Target params into one inbox body. Android apps fill
 * these inconsistently (URL often inside `text`), so de-duplicate.
 */
export function buildShareBody(params: { title?: string | null; text?: string | null; url?: string | null }) {
  const parts: string[] = [];
  for (const raw of [params.title, params.text, params.url]) {
    const v = raw?.trim();
    if (!v) continue;
    if (parts.some((p) => p === v || p.includes(v))) continue;
    // A later, longer part that contains an earlier one replaces it.
    const idx = parts.findIndex((p) => v.includes(p));
    if (idx >= 0) parts.splice(idx, 1);
    parts.push(v);
  }
  return parts.join("\n").slice(0, 5000);
}
