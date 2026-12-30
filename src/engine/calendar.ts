/** Day 1 of the game. Days count forward from here and change at midnight UTC. */
export const EPOCH_UTC = Date.UTC(2026, 0, 1);
const DAY_MS = 86400000;

/** The number of a date's game, from 1. */
export function dayNumber(date: Date): number {
  return Math.floor((date.getTime() - EPOCH_UTC) / DAY_MS) + 1;
}

/** How long until the next game, as "5h 12m". */
export function untilNext(date: Date): string {
  const minutes = Math.ceil((DAY_MS - (date.getTime() - EPOCH_UTC) % DAY_MS) / 60000);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

/** After a missed day is forgiven, the next one is only forgiven this many days away. */
const FORGIVEN_EVERY = 7;

export interface Streak {
  /** Days played. A forgiven day does not break it, but is not counted either. */
  days: number;
  /** Yesterday was missed and forgiven: today has to be played. */
  atRisk: boolean;
}

/**
 * Days played in a row, forgiving one missed day a week. A streak survives a
 * today that has not been played yet.
 */
export function streak(played: readonly number[], today: number): Streak {
  const on = new Set(played);
  let day = on.has(today) ? today : today - 1;
  let forgiven = Infinity;
  let days = 0;
  for (; ; day--) {
    if (on.has(day)) days++;
    else if (on.has(day - 1) && forgiven - day >= FORGIVEN_EVERY) forgiven = day;
    else break;
  }
  return { days, atRisk: forgiven === today - 1 && !on.has(today) };
}

/** The longest streak so far. */
export function bestStreak(played: readonly number[]): number {
  return Math.max(0, ...played.map((day) => streak(played, day).days));
}
