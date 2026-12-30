import { describe, expect, it } from 'vitest';
import type { Question } from '../src/data/daily';
import { THEMES } from '../src/data/daily';
import type { Player } from '../src/data/players';
import { PLAYERS } from '../src/data/players';
import { answersTo } from '../src/engine/daily';
import { fameOf } from '../src/engine/fame';
import { countHigher, DEEP, LEAST_POINTS, MOST_POINTS, rarityScores } from '../src/engine/scoring';

const question = (id: string) => THEMES.flatMap((t) => [t.football, t.nba]).find((q) => q.id === id) as Question;
const points = (id: string, name: string) => {
  const hit = answersTo(question(id)).find((a) => a.athlete.name === name);
  if (!hit) throw new Error(`${name} does not answer ${id}`);
  return hit.points;
};

describe('rarity score', () => {
  it('runs from 10 for the best known to 100 for the least', () => {
    expect(rarityScores([5, 1, 9])).toEqual([55, MOST_POINTS, LEAST_POINTS]);
    expect(rarityScores([7, 7, 3])).toEqual([LEAST_POINTS, LEAST_POINTS, MOST_POINTS]);
    expect(rarityScores([4, 4])).toEqual([LEAST_POINTS, LEAST_POINTS]);
  });

  it('counts how many are higher', () => {
    const higher = countHigher([3, 8, 8, 1]);
    expect([8, 3, 1].map(higher)).toEqual([0, 2, 3]);
  });

  it('stops rising so far down, so a super rare name on a long list still pays', () => {
    const long = rarityScores(Array.from({ length: 1000 }, (_, i) => -i));
    expect(long[0]).toBe(LEAST_POINTS);
    // Quickly at first, then slowly.
    expect(long[20]).toBeGreaterThan(30);
    expect(long[DEEP / 2]).toBeLessThan(75);
    expect(long[DEEP]).toBe(MOST_POINTS);
    expect(long[999]).toBe(MOST_POINTS);
  });

  it('rises evenly on a short list', () => {
    const short = rarityScores(Array.from({ length: 41 }, (_, i) => -i));
    expect(short[20]).toBe(55);
  });

  it('is lowest for the answer everyone thinks of', () => {
    expect(points('at-mun', 'Cristiano Ronaldo')).toBeLessThan(15);
    expect(points('at-mun', 'Wayne Rooney')).toBeLessThan(points('at-mun', 'Park Ji-sung'));
    expect(points('at-mun', 'Park Ji-sung')).toBeLessThan(points('at-mun', 'Quinton Fortune'));
  });

  it('depends on the question, not only on the player', () => {
    // First name on a list of Warriors, but not of MVPs.
    expect(points('mvp', 'Stephen Curry')).toBeGreaterThan(points('at-gsw', 'Stephen Curry'));
  });

  it('ranks every NBA All-Star as better known than anyone who was not one', () => {
    const fame = (star: boolean) => PLAYERS.filter((p: Player) => p.sport === 'nba' && p.allStar === star).map(fameOf);
    expect(Math.min(...fame(true))).toBeGreaterThan(Math.max(...fame(false)));
  });
});
