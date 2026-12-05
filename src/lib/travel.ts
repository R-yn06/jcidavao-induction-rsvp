/** Formatting helpers for flights and stays (dates are plain YYYY-MM-DD, times HH:MM local). */
export function fmtDay(d: string | null | undefined) {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
export function fmtClock(t: string | null | undefined) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
}
export function nights(a: string | null, b: string | null) {
  if (!a || !b) return null;
  const n = Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  return n >= 0 ? n : null;
}
/** Live status page for a flight number. */
export const trackUrl = (flightNo: string) => `https://www.flightradar24.com/data/flights/${flightNo.replace(/\s+/g, '').toLowerCase()}`;
export const mapsSearch = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
