/** Region codes stored in the database (see migration 0006). XI = Davao Region: no travel details asked. */
export const DAVAO_REGION = 'XI';
export const REGIONS: [code: string, label: string][] = [
  ['XI', 'Davao Region'],
  ['CV', 'Cagayan Valley'],
  ['IL', 'Ilocandia'],
  ['PNS', 'Pangasinan'],
  ['CL', 'Central Luzon'],
  ['MN', 'Metro North'],
  ['ME', 'Metro East'],
  ['MS', 'Metro South'],
  ['MR', 'Metro Rizal'],
  ['CMT', 'Cavite'],
  ['LGN', 'Laguna'],
  ['BCL', 'Bicol'],
  ['PLW', 'Palawan'],
  ['ST', 'Southern Tagalog'],
  ['WV', 'Western Visayas'],
  ['CVY', 'Central Visayas'],
  ['EV', 'Eastern Visayas'],
  ['NM', 'Northern Mindanao'],
  ['CM', 'Central Mindanao'],
  ['SM', 'Southern Mindanao'],
  ['WM', 'Western Mindanao'],
  ['INTL', 'International'],
];
export const regionLabel = (code: string | null | undefined) => REGIONS.find(([c]) => c === code)?.[1] ?? '—';
export const shortRegion = (code: string | null | undefined) => (code === 'XI' ? 'Davao Region' : code === 'INTL' ? 'International' : code ? (regionLabel(code).match(/\(([^)]+)\)/)?.[1] ?? code) : '—');
export const isTravelling = (code: string | null | undefined) => !!code && code !== DAVAO_REGION;
/** Plain region name without the code, e.g. "Central Visayas". */
export const regionName = (code: string | null | undefined) => regionLabel(code).replace(/\s*\([^)]*\)\s*$/, '');
