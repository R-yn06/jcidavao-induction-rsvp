/** Small line icons for the Explore Davao cards (inherit text colour; decorative, hidden from screen readers). */
type P = { className?: string };
const base = (className = 'h-3.5 w-3.5') => ({
  className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
});

export const PinIcon = ({ className }: P) => <svg {...base(className)}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
export const PhoneIcon = ({ className }: P) => <svg {...base(className)}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></svg>;
export const MailIcon = ({ className }: P) => <svg {...base(className)}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;
export const ExternalIcon = ({ className }: P) => <svg {...base(className)}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>;
export const DirectionsIcon = ({ className }: P) => <svg {...base(className)}><path d="m3 11 18-8-8 18-2-8-8-2Z" /></svg>;
export const SearchIcon = ({ className }: P) => <svg {...base(className)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
export const ClockIcon = ({ className }: P) => <svg {...base(className)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const TicketIcon = ({ className }: P) => <svg {...base(className)}><path d="M3 8a2 2 0 0 0 0 8v3h18v-3a2 2 0 0 1 0-8V5H3v3Z" /><path d="M14 5v14" strokeDasharray="2 2" /></svg>;
export const BuildingIcon = ({ className }: P) => <svg {...base(className)}><path d="M4 21V5l8-2v18M12 7l8 3v11M3 21h18M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2" /></svg>;
export const HomeIcon = ({ className }: P) => <svg {...base(className)}><path d="M3 11 12 4l9 7M5 10v10h14V10M10 20v-5h4v5" /></svg>;
export const LandmarkIcon = ({ className }: P) => <svg {...base(className)}><path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10h20L12 3 2 10Z" /></svg>;

const Wave = ({ className }: P) => <svg {...base(className)}><path d="M2 15c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M2 19c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M8 13V5a2 2 0 0 1 4 0M16 13V5" /></svg>;
const Dumbbell = ({ className }: P) => <svg {...base(className)}><path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" /></svg>;
const Wifi = ({ className }: P) => <svg {...base(className)}><path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><circle cx="12" cy="19.5" r=".8" fill="currentColor" /></svg>;
const Parking = ({ className }: P) => <svg {...base(className)}><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M10 17V7h3a3 3 0 0 1 0 6h-3" /></svg>;
const Dining = ({ className }: P) => <svg {...base(className)}><path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v5a2 2 0 0 0 4 0V3M17 21V3c-2 1-3 4-3 7h3" /></svg>;
const People = ({ className }: P) => <svg {...base(className)}><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5M21 20a6 6 0 0 0-4-5.6" /></svg>;
const Snow = ({ className }: P) => <svg {...base(className)}><path d="M12 2v20M4 6l16 12M20 6 4 18M9 3l3 3 3-3M9 21l3-3 3 3" /></svg>;
const Bell = ({ className }: P) => <svg {...base(className)}><path d="M4 18h16M6 18a6 6 0 0 1 12 0M12 9V7M10 7h4" /></svg>;
const Shield = ({ className }: P) => <svg {...base(className)}><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>;
const Leaf = ({ className }: P) => <svg {...base(className)}><path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15M5 19l8-8" /></svg>;
const Door = ({ className }: P) => <svg {...base(className)}><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12h.01" /></svg>;
const Bag = ({ className }: P) => <svg {...base(className)}><path d="M5 8h14l-1 13H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2" /></svg>;
const Ball = ({ className }: P) => <svg {...base(className)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3.5 3.5 3.5 9.3 0 12.8M18.4 5.6c-3.5 3.5-3.5 9.3 0 12.8" /></svg>;
const Star = ({ className }: P) => <svg {...base(className)}><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3Z" /></svg>;
const Check = ({ className }: P) => <svg {...base(className)}><path d="m5 12 5 5 9-10" /></svg>;

/** Picks an icon for an amenity by keyword, e.g. "Swimming pool" → wave. */
const RULES: [RegExp, (p: P) => JSX.Element][] = [
  [/pool|swim/i, Wave], [/gym|fitness/i, Dumbbell], [/wi-?fi/i, Wifi], [/parking/i, Parking],
  [/dining|restaurant|kitchen|breakfast|food/i, Dining], [/meeting|conference|function|business/i, People],
  [/air-?condition/i, Snow], [/front desk|assistance|clubhouse/i, Bell], [/secur/i, Shield],
  [/landscap|garden|gazebo|open space/i, Leaf], [/studio|bedroom|unit|balcon/i, Door], [/shopping/i, Bag],
  [/basketball|court/i, Ball], [/children|play/i, Star],
];
export function AmenityIcon({ name, className }: { name: string; className?: string }) {
  const Icon = RULES.find(([re]) => re.test(name))?.[1] ?? Check;
  return <Icon className={className} />;
}
