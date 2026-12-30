/**
 * What a score is called, one level per hundred points. A score out of 100 read
 * like a failed exam: five rare names are nearly out of reach, so a good run
 * came out at 40.
 */
export const LEVELS = [
  { from: 0, title: 'Bench' },
  { from: 100, title: 'Starter' },
  { from: 200, title: 'All-Star' },
  { from: 300, title: 'MVP' },
  { from: 400, title: 'GOAT' },
] as const;
