import { describe, expect, it } from 'vitest';
import type { Question } from '../src/data/daily';
import { sourceOf, statFor, THEMES } from '../src/data/daily';
import type { Player } from '../src/data/players';
import { PLAYERS } from '../src/data/players';
import type { SportId } from '../src/data/types';
import { answersTo, canPick, isOver, pick, picksLeft, scoreOf, shareText, startRun, strongerSide, themeFor, verdictOf } from '../src/engine/daily';
import { beats, CROWD } from '../src/engine/crowd';
import type { Run } from '../src/engine/daily';
import { isFamous } from '../src/engine/fame';
import { searchPlayers } from '../src/engine/search';

const QUESTIONS: Question[] = THEMES.flatMap((t) => [t.football, t.nba]);
const theme = themeFor(1);
const right = (sport: SportId, at: number): Player =>
  (answersTo(theme[sport]).at(at) as { athlete: Player }).athlete;

function play(...picks: Array<[SportId, Player]>): Run {
  return picks.reduce((run, [sport, athlete]) => {
    const next = pick(run, sport, athlete);
    if (!next) throw new Error(`${athlete.name} could not be played`);
    return next;
  }, startRun(1));
}

describe('the questions', () => {
  it('have data, a source and enough answers to play with', () => {
    for (const q of QUESTIONS) {
      expect(sourceOf(q).source, q.id).toBeTruthy();
      expect(answersTo(q).length, q.id).toBeGreaterThanOrEqual(20);
      expect(answersTo(q).every((a) => a.athlete.sport === q.sport), q.id).toBe(true);
    }
  });

  it('can each be answered by a casual fan', () => {
    for (const q of QUESTIONS) {
      expect(answersTo(q).filter((a) => isFamous(a.athlete)).length, q.id).toBeGreaterThanOrEqual(5);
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
    const points = (title: string, sport: SportId, name: string) =>
      answersTo((THEMES.find((t) => t.title === title) as (typeof THEMES)[number])[sport]).find((a) => a.athlete.name === name)?.points ?? NaN;
    expect(points('The price of hype', 'football', 'Jude Bellingham')).toBeLessThan(points('The price of hype', 'football', 'Eden Hazard'));
    expect(points('Best in the world', 'nba', 'Nikola Jokić')).toBeLessThan(points('Best in the world', 'nba', 'Bill Walton'));
  });

  it('know how often every answer anyone would name is looked up', () => {
    for (const q of QUESTIONS) {
      for (const { athlete } of answersTo(q)) if (isFamous(athlete)) expect(athlete.reads, athlete.name).toBeGreaterThan(0);
    }
  });

  it('have plenty of both kinds, and never the same question twice', () => {
    expect(THEMES).toHaveLength(42);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    expect(new Set(THEMES.map((t) => t.title)).size).toBe(THEMES.length);
  });

  it('get the well-known facts right', () => {
    const answers = (id: string) => {
      const names = new Set(statFor(QUESTIONS.find((q) => q.id === id) as Question).map((a) => a.player.name));
      return (name: string) => names.has(name);
    };
    const facts: Array<[string, string[], string[]]> = [
      ['at-rma', ['Cristiano Ronaldo', 'David Beckham', 'Thomas Gravesen'], ['Lionel Messi', 'Wayne Rooney']],
      ['at-lal', ['Kobe Bryant', 'Magic Johnson', 'Smush Parker'], ['Michael Jordan', 'Larry Bird']],
      ['giants2', ['Luís Figo', 'Ronaldinho', 'Zlatan Ibrahimović', 'Toni Kroos'], ['Zinedine Zidane', 'Xavi', 'Takefusa Kubo']],
      ['old2', ["Shaquille O'Neal", 'Rajon Rondo', 'Dennis Rodman', 'Derrick Rose'], ['Kobe Bryant', 'Paul Pierce']],
      ['england2', ['Robin van Persie', 'Fernando Torres', 'Carlos Tevez', 'Mohamed Salah'], ['Ryan Giggs', 'Steven Gerrard', 'Declan Rice']],
      ['champs2', ['LeBron James', 'Dwyane Wade', 'Kevin Love'], ['Stephen Curry', 'Tim Duncan']],
      ['wcwin', ['Pelé', 'Lionel Messi', 'Zinedine Zidane'], ['Cristiano Ronaldo', 'Johan Cruyff']],
      ['gold', ['Michael Jordan', 'LeBron James', 'Carmelo Anthony'], ['Dirk Nowitzki', 'Manu Ginóbili']],
      ['fromeurope', ['Nikola Jokić', 'Luka Dončić', 'Giannis Antetokounmpo'], ['LeBron James', 'Joel Embiid']],
      ['fromafrica', ['Joel Embiid', 'Hakeem Olajuwon', 'Steve Nash'], ['Giannis Antetokounmpo', 'Tony Parker']],
      ['plafrica', ['Mohamed Salah', 'Didier Drogba', 'Sadio Mané'], ['Harry Kane', 'Thierry Henry']],
      ['plboss', ['Pep Guardiola', 'Frank Lampard'], ['Lionel Messi']],
      ['nbaboss', ['Steve Kerr', 'Jason Kidd', 'Larry Bird'], ['LeBron James']],
      ['oneclub', ['Paolo Maldini', 'Francesco Totti', 'Ryan Giggs'], ['Cristiano Ronaldo', 'Steven Gerrard']],
      ['oneteam', ['Kobe Bryant', 'Tim Duncan', 'Dirk Nowitzki'], ['LeBron James', 'Michael Jordan']],
    ];
    for (const [id, yes, no] of facts) {
      const has = answers(id);
      expect([...yes.filter((n) => !has(n)), ...no.filter(has)], id).toEqual([]);
    }
  });

  it('are all asked of real, separate people', () => {
    expect(new Set(PLAYERS.map((p) => p.id)).size).toBe(PLAYERS.length);
    for (const q of QUESTIONS) {
      const people = statFor(q).map((a) => a.player);
      expect(people.every(Boolean), q.id).toBe(true);
      expect(new Set(people).size, q.id).toBe(people.length);
    }
  });
});

describe('a run', () => {
  it('spends a pick on a wrong name and scores it nothing', () => {
    const wrong = searchPlayers('Buffon', { sport: 'football' })[0] as Player;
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
    const run = play(...[0, 1, 2, 3].map((i) => ['football', right('football', i)] as [SportId, Player]));
    expect(canPick(run, 'football')).toBe(false);
    expect(canPick(run, 'nba')).toBe(true);
  });

  it('counts the weaker sport twice', () => {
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
    expect(score.total).toBe(score.football + 2 * score.nba);
    expect(verdictOf(score).title).toBe('GOAT');
  });

  it('names the level, the way up and where that puts you', () => {
    const verdict = (football: number, nba: number) => {
      const bonus = Math.min(football, nba);
      return verdictOf({ football, nba, bonus, total: football + nba + bonus });
    };
    expect(verdict(0, 0)).toEqual({ title: 'Bench', line: 'Everyone starts somewhere.', next: '100 more for Starter' });
    expect(verdict(33, 33).title).toBe('Bench');
    expect(verdict(40, 30)).toMatchObject({ title: 'Starter', next: '100 more for All-Star' });
    expect(verdict(110, 45)).toMatchObject({ title: 'All-Star', line: expect.stringMatching(/^Better than \d+ in 100 players \(estimate\)$/) });
    expect(verdict(45, 210)).toMatchObject({ title: 'MVP', next: '100 more for GOAT' });
    expect(verdict(150, 130)).toMatchObject({ title: 'GOAT', next: 'Nobody ranks higher' });
    expect(verdict(500, 200).line).toContain('Better than 99 in 100');
  });

  it('marks you with a ball of your stronger sport, the last one named on a tie', () => {
    const [obvious, rare] = [0, 5];
    const name = (sport: 'football' | 'nba', at: number) => [sport, answersTo(themeFor(1)[sport])[at]?.athlete as Player] as const;
    expect(strongerSide(play([...name('football', rare)], [...name('nba', obvious)]))).toBe('football');
    expect(strongerSide(play([...name('football', obvious)], [...name('nba', rare)]))).toBe('nba');
    expect(strongerSide(play([...name('football', obvious)], [...name('nba', obvious)]))).toBe('nba');
  });

  it('has a crowd of a hundred, in order', () => {
    expect(CROWD).toHaveLength(100);
    expect([...CROWD].sort((a, b) => a - b)).toEqual(CROWD);
    expect(beats(0)).toBe(0);
    expect(beats(CROWD[50] as number)).toBeLessThanOrEqual(50);
  });

  it('never names an answer when shared', () => {
    const run = play(['football', right('football', 3)], ['nba', right('nba', 3)]);
    const text = shareText(run, 'https://example.com/');
    for (const p of run.picks) expect(text).not.toContain(p.athlete.name);
    expect(text.split('\n').pop()).toBe('https://example.com/');
  });
});
