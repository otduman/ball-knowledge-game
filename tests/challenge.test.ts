import { describe, expect, it } from 'vitest';
import { PLAYERS } from '../src/data/players';
import type { Sides } from '../src/data/sports';
import { SPORTS } from '../src/data/sports';
import { challengeIn, challengeLink, challengeText, firstCodeOf } from '../src/engine/challenge';
import type { Run } from '../src/engine/daily';
import { answersTo, nobody, NOBODIES, pick, scoreOf, startRun, themeFor } from '../src/engine/daily';

const wrong = (sport: string, day: number) =>
  PLAYERS.find((p) => p.sport === sport && !answersTo(themeFor(day)[p.sport]).some((a) => a.athlete.id === p.id));

function runOf(day: number, sides: Sides, from = 0): Run {
  let run = startRun(day, sides);
  for (const at of [from, from + 1]) for (const sport of sides) run = pick(run, sport, answersTo(themeFor(day)[sport])[at]!.athlete)!;
  return pick(run, sides[1], wrong(sides[1], day)!)!;
}
const HOME = 'https://example.com/game/';
const PAIRS = SPORTS.flatMap((a, i) => SPORTS.slice(i + 1).map((b): Sides => [a.id, b.id]));

describe('a challenge link', () => {
  it('has a code of its own for every player', () => {
    const run = startRun(1);
    const all = [...PLAYERS, ...NOBODIES].map((athlete) => challengeLink({ ...run, picks: [{ sport: athlete.sport, athlete, answer: undefined }] }, ''));
    expect(new Set(all).size).toBe(all.length);
  });

  it('brings back the whole run, wrong names too, on any day and with any two sports', () => {
    for (const day of [1, 20, 42, 364]) {
      for (const sides of PAIRS) {
        const run = runOf(day, sides);
        const link = challengeLink(run, HOME);
        expect(link).toMatch(/^https:\/\/example\.com\/game\/\?\d+-[0-9a-zA-Z]{20}$/);
        expect(challengeIn(new URL(link).search, 364)).toEqual(run);
      }
    }
  });

  it('still opens the first, longer links, and one an app has added to', () => {
    const run = runOf(5, PAIRS[0]!);
    expect(challengeIn(`?vs=5-${run.picks.map((p) => firstCodeOf(p.athlete.id)).join('')}`, 5)).toEqual(run);
    const { search } = new URL(challengeLink(run, HOME));
    for (const more of ['&fbclid=x1', '=', '=&utm_source=chat']) expect(challengeIn(search + more, 5)).toEqual(run);
  });

  it('brings back a name lost to the clock', () => {
    let run = runOf(5, PAIRS[0]!);
    run = { ...run, picks: run.picks.slice(0, 3) };
    for (const sport of PAIRS[0]!) run = pick(run, sport, nobody(sport))!;
    expect(challengeIn(new URL(challengeLink(run, HOME)).search, 5)).toEqual(run);
  });

  it('is refused before its day, and when it is cut short', () => {
    const { search } = new URL(challengeLink(runOf(5, PAIRS[0]!), HOME));
    expect(challengeIn(search, 4)).toBeNull();
    expect(challengeIn(search.slice(0, -4), 5)).toBeNull();
    expect(challengeIn(search + 'z', 5)).toBeNull();
    expect(challengeIn('', 5)).toBeNull();
  });

  it('goes out with a dare, or with how the challenge went, and never a name', () => {
    const [mine, theirs] = [runOf(5, PAIRS[0]!, 3), runOf(5, PAIRS[0]!)];
    const [me, them] = [scoreOf(mine).total, scoreOf(theirs).total];
    expect(challengeText(mine, null).split('\n')[0]).toBe(`Can you beat my ${me}?`);
    expect(challengeText(mine, theirs)).toContain(`I ${me > them ? 'won' : 'lost'} ${me} to ${them}`);
    expect(challengeText(mine, null, 5).split('\n')[0]).toContain('🔥5');
    for (const p of mine.picks) expect(challengeText(mine, theirs)).not.toContain(p.athlete.name);
  });
});
