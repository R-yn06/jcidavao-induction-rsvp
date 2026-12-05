export const CATEGORIES = [
  ['national_board', 'National Board / Officers'],
  ['partners', 'Partners'],
  ['sister_chapter', 'Sister Chapter'],
  ['visiting_chapter', 'Visiting Chapters'],
  ['others', 'Others'],
] as const;
export type Category = (typeof CATEGORIES)[number][0];
export const categoryLabel = (c: string | null | undefined) => CATEGORIES.find(([k]) => k === c)?.[1] ?? '';

export const inviteLink = (id: string, code: string) => `${window.location.origin}/invite#invitation=${id}&code=${code}`;
