import type { Athlete } from '../data/types';
import { fameOf } from './fame';

export const LEAST_POINTS = 30;
export const MOST_POINTS = 100;
/** Under 1, the first steps away from the obvious names pay the most. */
const CURVE = 0.7;

/**
 * Rarity score for an answer, against the other answers to the same question:
 * the best-known one is worth 30, the least-known 100, the rest fall between by
 * rank. Equally famous answers are worth the same.
 *
 * A straight line from 10 to 100 felt harsh: five right but famous names ended on
 * about 10 out of 100, and a casual fan on about 20.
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
  const depth = betterKnownThan(known(athlete)) / last;
  return Math.round(LEAST_POINTS + (MOST_POINTS - LEAST_POINTS) * depth ** CURVE);
}
