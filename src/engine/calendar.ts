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

/**
 * Days played in a row. A streak survives a today that has not been played yet;
 * it only breaks once a whole day has gone by.
 */
export function streak(days: readonly number[], today: number): number {
  const played = new Set(days);
  let day = played.has(today) ? today : today - 1;
  let n = 0;
  while (played.has(day)) {
    n++;
    day--;
  }
  return n;
}
