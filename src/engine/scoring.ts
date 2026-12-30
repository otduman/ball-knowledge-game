export const LEAST_POINTS = 10;
export const MOST_POINTS = 100;
/** A name worth this much is a super rare name, and the page makes a scene of it. */
export const SUPER_RARE = 95;
/** Where each step up in rarity starts, from the most obvious names to the rarest. */
const TIERS = [LEAST_POINTS, 40, 70, SUPER_RARE] as const;

/** Which step a right name is on: 0 is obvious, 3 is super rare. */
export function tierOf(points: number): number {
  return Math.max(0, TIERS.filter((from) => points >= from).length - 1);
}

/**
 * How far down a list the points stop rising. Past this many better-known
 * answers a name is as rare as it gets.
 */
export const DEEP = 200;
/** Up to this many answers, points rise evenly from the best known to the least. */
const EVEN = 50;
/**
 * On a list of hundreds they rise quickly at first and slowly later. The same
 * fan knows twenty names on a list of forty and twenty on a list of a thousand:
 * rising evenly, the long list would pay half as much for them.
 */
const BEND = 0.55;

/** For each number, how many of them are higher. */
export function countHigher(numbers: readonly number[]): (n: number) => number {
  const above = new Map<number, number>();
  [...numbers].sort((a, b) => b - a).forEach((n, i) => {
    if (!above.has(n)) above.set(n, i);
  });
  return (n) => above.get(n) as number;
}

/**
 * Points for every answer to a question, from how well known each one is: the
 * best known is worth 10, the least known 100, the rest fall between by rank,
 * bent on a long list as above.
 * Equally famous answers are worth the same.
 *
 * It used to be a fixed, hand-estimated number per athlete. Nine in ten scored
 * over 90, so John Terry and Pepe Reina were worth the same, and the most
 * obvious answer to a question could still look like a super rare name.
 */
export function rarityScores(known: readonly number[]): number[] {
  const better = countHigher(known);
  const ranks = known.map(better);
  const last = Math.min(DEEP, Math.max(...ranks));
  if (last === 0) return known.map(() => LEAST_POINTS);
  const bend = 1 - (1 - BEND) * Math.max(0, Math.log(last / EVEN) / Math.log(DEEP / EVEN));
  return ranks.map((rank) => Math.round(LEAST_POINTS + (MOST_POINTS - LEAST_POINTS) * (Math.min(rank, last) / last) ** bend));
}
