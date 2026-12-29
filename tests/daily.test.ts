import { describe, expect, it } from 'vitest';
import type { Question } from '../src/data/daily';
import { statFor, THEMES } from '../src/data/daily';
import type { Athlete, SportId } from '../src/data/types';
import { answersTo, canPick, fanType, isOver, pick, picksLeft, readsOf, scoreOf, shareText, startRun, themeFor } from '../src/engine/daily';
import type { Run } from '../src/engine/daily';
import { isFamous } from '../src/engine/fame';
import { searchAthletes } from '../src/engine/search';

const QUESTIONS: Question[] = THEMES.flatMap((t) => [t.football, t.nba]);
const theme = themeFor(1);
const right = (sport: SportId, at: number): Athlete =>
  (answersTo(theme[sport]).at(at) as { athlete: Athlete }).athlete;

function play(...picks: Array<[SportId, Athlete]>): Run {
  return picks.reduce((run, [sport, athlete]) => {
    const next = pick(run, sport, athlete);
    if (!next) throw new Error(`${athlete.name} could not be played`);
    return next;
  }, startRun(1));
}

describe('the questions', () => {
  it('have data, a source and enough answers to play with', () => {
    for (const q of QUESTIONS) {
      expect(statFor(q).source, q.id).toBeTruthy();
      expect(answersTo(q).length, q.id).toBeGreaterThanOrEqual(20);
      expect(answersTo(q).every((a) => a.athlete.sport === q.sport && a.note !== ''), q.id).toBe(true);
    }
  });

  it('can each be answered by a casual fan', () => {
    for (const q of QUESTIONS) {
      expect(answersTo(q).filter((a) => isFamous(a.athlete)).length, q.id).toBeGreaterThanOrEqual(5);
    }
  });

  it('only want names the search box can find', () => {
    for (const q of QUESTIONS) {
      for (const { athlete } of answersTo(q)) {
        const found = searchAthletes(athlete.name, { sport: q.sport, limit: 5 });
        expect(found.map((a) => a.id), athlete.name).toContain(athlete.id);
      }
    }
  });

  it('pay 10 for the most obvious answer and 100 for the rarest', () => {
    for (const q of QUESTIONS) {
      const list = answersTo(q);
      expect(list[0]?.points, q.id).toBe(10);
      expect(list.at(-1)?.points, q.id).toBe(100);
    }
  });

  it('treat the top of a famous ranking as obvious', () => {
    const goals = answersTo(THEMES[0]?.football as Question);
    expect(goals.find((a) => a.athlete.name === 'Alan Shearer')?.points).toBe(10);
  });

  it('count who people look up now, not only lasting fame', () => {
    const points = (at: number, sport: SportId, name: string) =>
      answersTo((THEMES[at] as (typeof THEMES)[number])[sport]).find((a) => a.athlete.name === name)?.points ?? NaN;
    expect(points(6, 'football', 'Jude Bellingham')).toBeLessThan(points(6, 'football', 'Eden Hazard'));
    expect(points(2, 'nba', 'Nikola Jokic')).toBeLessThan(points(2, 'nba', 'Bill Walton'));
  });

  it('know how often every answer is looked up', () => {
    for (const q of QUESTIONS) {
      for (const { athlete } of answersTo(q)) expect(readsOf(athlete), athlete.name).toBeGreaterThan(0);
    }
  });
});

describe('a run', () => {
  it('spends a pick on a wrong name and scores it nothing', () => {
    const wrong = searchAthletes('Buffon', { sport: 'football' })[0] as Athlete;
    const run = play(['football', wrong]);
    expect(picksLeft(run)).toBe(4);
    expect(scoreOf(run).total).toBe(0);
  });

  it('refuses the same player twice and the wrong sport, for free', () => {
    const run = play(['football', right('football', 0)]);
    expect(pick(run, 'football', right('football', 0))).toBeNull();
    expect(pick(run, 'nba', right('football', 1))).toBeNull();
  });

  it('holds the last pick for a sport that has had none', () => {
    const run = play(...[0, 1, 2, 3].map((i) => ['football', right('football', i)] as [SportId, Athlete]));
    expect(canPick(run, 'football')).toBe(false);
    expect(canPick(run, 'nba')).toBe(true);
  });

  it('counts the weaker sport twice and tops out at 100', () => {
    const lists = { football: answersTo(theme.football), nba: answersTo(theme.nba) };
    const run = play(
      ['football', right('football', -1)], ['football', right('football', -2)], ['football', right('football', -3)],
      ['nba', right('nba', -1)], ['nba', right('nba', -2)],
    );
    const nba = (lists.nba.at(-1)?.points ?? 0) + (lists.nba.at(-2)?.points ?? 0);
    const score = scoreOf(run);
    expect(isOver(run)).toBe(true);
    expect(score.nba).toBe(nba);
    expect(score.bonus).toBe(Math.min(score.football, score.nba));
    expect(score.rating).toBeGreaterThan(90);
    expect(score.rating).toBeLessThanOrEqual(100);
  });

  it('says what kind of fan you are and never names an answer when shared', () => {
    expect(fanType({ football: 150, nba: 120, bonus: 120, total: 390, rating: 56 })).toBe('All-rounder');
    expect(fanType({ football: 150, nba: 0, bonus: 0, total: 150, rating: 21 })).toBe('Football only');
    const run = play(['football', right('football', 3)], ['nba', right('nba', 3)]);
    const text = shareText(run);
    for (const p of run.picks) expect(text).not.toContain(p.athlete.name);
  });
});
