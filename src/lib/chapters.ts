/** Mirrors chapter_key / chapter_display in migration 0007 so the form shows matches before saving. */
const SMALL = new Set(['de', 'del', 'dela', 'la', 'las', 'los', 'ng', 'of', 'and', 'the', 'sa']);
const squash = (n: string) => n.trim().replace(/\s+/g, ' ');

/** Comparison key: lowercase, single spaces, without the "JCI" prefix. "jci  Cebu" -> "cebu". */
export const chapterKey = (n: string) => squash(n).toLowerCase().replace(/^jci( |$)/, '');

/** Display name: "JCI " prefix, Title Case when typed all lowercase. "cagayan de oro" -> "JCI Cagayan de Oro". */
export function chapterDisplay(n: string) {
  const x = squash(n);
  if (!x) return '';
  let rest = x.replace(/^jci( |$)/i, '').trim();
  if (!rest) return 'JCI';
  if (rest === rest.toLowerCase()) {
    rest = rest.split(' ').map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  }
  return `JCI ${rest}`;
}
