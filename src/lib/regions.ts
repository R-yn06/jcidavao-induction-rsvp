/** Region codes stored in the database (see migration 0006). XI = Davao Region: no travel details asked. */
export const DAVAO_REGION = 'XI';
export const REGIONS: [code: string, label: string][] = [
  ['XI', 'Davao Region (Region XI)'],
  ['NCR', 'National Capital Region (NCR)'],
  ['CAR', 'Cordillera Administrative Region (CAR)'],
  ['I', 'Ilocos Region (Region I)'],
  ['II', 'Cagayan Valley (Region II)'],
  ['III', 'Central Luzon (Region III)'],
  ['IV-A', 'CALABARZON (Region IV-A)'],
  ['IV-B', 'MIMAROPA (Region IV-B)'],
  ['V', 'Bicol Region (Region V)'],
  ['VI', 'Western Visayas (Region VI)'],
  ['NIR', 'Negros Island Region (NIR)'],
  ['VII', 'Central Visayas (Region VII)'],
  ['VIII', 'Eastern Visayas (Region VIII)'],
  ['IX', 'Zamboanga Peninsula (Region IX)'],
  ['X', 'Northern Mindanao (Region X)'],
  ['XII', 'SOCCSKSARGEN (Region XII)'],
  ['XIII', 'Caraga (Region XIII)'],
  ['BARMM', 'Bangsamoro (BARMM)'],
  ['INTL', 'Outside the Philippines'],
];
export const regionLabel = (code: string | null | undefined) => REGIONS.find(([c]) => c === code)?.[1] ?? '—';
export const shortRegion = (code: string | null | undefined) => (code === 'XI' ? 'Davao Region' : code === 'INTL' ? 'International' : code ? (regionLabel(code).match(/\(([^)]+)\)/)?.[1] ?? code) : '—');
export const isTravelling = (code: string | null | undefined) => !!code && code !== DAVAO_REGION;
/** Plain region name without the code, e.g. "Central Visayas". */
export const regionName = (code: string | null | undefined) => regionLabel(code).replace(/\s*\([^)]*\)\s*$/, '');
