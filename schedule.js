// Review dates: 1, 3, 7, 16, 35 days. A miss goes back to 1 day.
export const GAPS = [1, 3, 7, 16, 35];
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addDays(iso, n) { const [y, m, d] = iso.split('-').map(Number); return day(new Date(y, m - 1, d + n)); }
export const fresh = today => ({ stage: 0, due: addDays(today, GAPS[0]) });
export function next(card, gotIt, today) {
  const stage = gotIt ? Math.min(card.stage + 1, GAPS.length - 1) : 0;
  return { stage, due: addDays(today, GAPS[stage]) };
}
