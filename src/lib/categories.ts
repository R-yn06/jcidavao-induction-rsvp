export const CATEGORIES = [
  ['national_board', 'National Board / Officers'],
  ['partners', 'Partners'],
  ['sister_chapter', 'Sister Chapter'],
  ['daughter_chapter', 'Daughter Chapter'],
  ['visiting_chapter', 'Visiting Chapters'],
  ['others', 'Others'],
] as const;
export type Category = (typeof CATEGORIES)[number][0];
export const categoryLabel = (c: string | null | undefined) => CATEGORIES.find(([k]) => k === c)?.[1] ?? '';

export const inviteLink = (shortCode: string) => `${window.location.origin}/i/${shortCode}`;
