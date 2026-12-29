import type { Athlete } from '../data/types';
import { fameOf } from './fame';

export const LEAST_POINTS = 10;
export const MOST_POINTS = 100;

/**
 * Rarity score for an answer, against the other answers to the same question:
 * the best-known one is worth 10, the least-known 100, the rest fall between by
 * rank. Equally famous answers are worth the same.
 *
 * It used to be a fixed, hand-estimated number per athlete. Nine in ten scored
 * over 90, so John Terry and Pepe Reina were worth the same, and the most
 * obvious answer to a question could still look like a deep cut.
 *
 * `known` is how well known an answer is, higher for better known.
 */
export function rarityScore(
  athlete: Athlete,
  pool: readonly Athlete[],
  known: (athlete: Athlete) => number = fameOf,
): number {
  const betterKnownThan = (level: number) => pool.filter((other) => known(other) > level).length;
  const last = betterKnownThan(Math.min(...pool.map(known)));
  if (last === 0) return LEAST_POINTS;
  return Math.round(LEAST_POINTS + ((MOST_POINTS - LEAST_POINTS) * betterKnownThan(known(athlete))) / last);
}
