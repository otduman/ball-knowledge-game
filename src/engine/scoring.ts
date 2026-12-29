import type { Athlete } from '../data/types';
import { fameOf } from './fame';
import { MAX_DEPTH } from './levels';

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

/** Average points that count as answering in deep cuts: past two thirds of every list. */
const DEEP_CUTS = 70;

export interface Verdict {
  title: string;
  blurb: string;
}

/**
 * The headline number is how far down the board opened. Rarity is the
 * tiebreaker between two players who got equally deep.
 */
export function verdictFor(rowsCleared: number, averageRarity: number): Verdict {
  if (rowsCleared >= MAX_DEPTH) {
    return {
      title: averageRarity >= DEEP_CUTS ? 'The whole board, on deep cuts' : 'The whole board',
      blurb:
        averageRarity >= DEEP_CUTS
          ? 'Every row, and barely a household name among them. There is nothing left to teach you.'
          : 'Every row open and filled. Try again and see how obscure you can go.',
    };
  }
  if (rowsCleared === 0) {
    return {
      title: 'Stuck on the first row',
      blurb: 'The board never opened. The names below would have worked.',
    };
  }
  return {
    title: `${rowsCleared} of ${MAX_DEPTH} rows`,
    blurb: `Row ${rowsCleared + 1} is where it stopped. Each row down has fewer answers than the last.`,
  };
}
