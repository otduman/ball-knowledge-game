import { describe, expect, it } from 'vitest';
import { ATHLETES } from '../src/data/rosters';
import { applyGuess, createDive, totalScore } from '../src/engine/dive';
import { buildBoard } from '../src/engine/grid';
import { poolFor } from '../src/engine/pools';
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

  it('uses the whole scale on every cell of two months of boards', () => {
    for (let day = 1; day <= 60; day++) {
      const board = buildBoard(day);
      for (const row of board.rows) {
        for (const col of board.cols) {
          const pool = poolFor(row, col);
          const scores = pool.map((a) => rarityScore(a, pool));
          expect(scores[0], row.label).toBe(LEAST_POINTS);
          expect(scores.at(-1), row.label).toBe(MOST_POINTS);
          expect([...scores].sort((a, b) => a - b), row.label).toEqual(scores);
        }
      }
    }
  });

  it('adds up to the total shown in the bar', () => {
    const board = buildBoard(5);
    const row = board.rows[0]!;
    let state = createDive(5);
    let expected = 0;
    for (const col of board.cols) {
      const outcome = applyGuess(board, state, row.id, col.id, poolFor(row, col).at(-1)!.id);
      if (outcome.kind !== 'hit') throw new Error('expected a hit');
      expected += outcome.points;
      state = outcome.state;
    }
    expect(totalScore(state, board)).toBe(expected);
  });
});
