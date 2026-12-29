import { describe, expect, it } from 'vitest';
import { ATHLETES } from '../src/data/rosters';
import { LEAST_POINTS, MOST_POINTS, rarityScore } from '../src/engine/scoring';

const named = (name: string) => ATHLETES.find((a) => a.name === name)!;
const unitedWinners = ATHLETES.filter((a) => a.clubs?.includes('mun') && a.honours?.includes('cl'));
const warriors = ATHLETES.filter((a) => a.clubs?.includes('gsw'));
const mvps = ATHLETES.filter((a) => a.honours?.includes('mvp'));

describe('rarity score', () => {
  it('is lowest for the answer everyone thinks of and highest for the one nobody does', () => {
    const score = (name: string) => rarityScore(named(name), unitedWinners);
    expect(score('Cristiano Ronaldo')).toBe(LEAST_POINTS);
    expect(score('Wayne Rooney')).toBeLessThan(score('Park Ji-sung'));
    expect(score('Park Ji-sung')).toBeLessThan(score('Teddy Sheringham'));
    expect(Math.max(...unitedWinners.map((a) => rarityScore(a, unitedWinners)))).toBe(MOST_POINTS);
  });

  it('depends on the question, not only on the player', () => {
    // First name on a list of Warriors, but not of MVPs.
    const curry = named('Stephen Curry');
    expect(rarityScore(curry, mvps)).toBeGreaterThan(rarityScore(curry, warriors));
  });

  it('ranks every NBA All-Star as better known than anyone who was not one', () => {
    const stars = warriors.filter((a) => a.honours?.includes('as')).map((a) => rarityScore(a, warriors));
    const rest = warriors.filter((a) => !a.honours?.includes('as')).map((a) => rarityScore(a, warriors));
    expect(Math.max(...stars)).toBeLessThan(Math.min(...rest));
  });
});
