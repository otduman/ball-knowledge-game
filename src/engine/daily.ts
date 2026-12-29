import type { Question, Theme } from '../data/daily';
import { statFor, THEMES } from '../data/daily';
import { athleteById } from '../data/rosters';
import type { Athlete, SportId } from '../data/types';
import { fameOf } from './fame';
import { rarityScore } from './scoring';
import { storage } from './storage';

/** Picks for the whole run, spread over both sports however the player likes. */
export const PICKS = 5;
export const SIDES: readonly SportId[] = ['football', 'nba'];

/**
 * The most a run can score, for the score out of 100: five rarest answers split
 * 3 and 2, with the weaker side counted twice.
 */
const PERFECT = 700;

export interface Answer {
  athlete: Athlete;
  /** The goals, points or year that make it an answer, ready to print. */
  note: string;
  points: number;
}

export interface Pick {
  sport: SportId;
  athlete: Athlete;
  /** Undefined when the name was wrong. */
  answer: Answer | undefined;
}

export interface Run {
  day: number;
  picks: readonly Pick[];
}

export function themeFor(day: number): Theme {
  const at = (((day - 1) % THEMES.length) + THEMES.length) % THEMES.length;
  return THEMES[at] as Theme;
}

export function questionFor(theme: Theme, sport: SportId): Question {
  return sport === 'football' ? theme.football : theme.nba;
}

const answerCache = new Map<string, readonly Answer[]>();

/** Every right answer to a question, best known first. */
export function answersTo(question: Question): readonly Answer[] {
  const cached = answerCache.get(question.id);
  if (cached) return cached;

  const { answers } = statFor(question);
  const pool = Object.keys(answers).map((id) => {
    const athlete = athleteById(id);
    if (!athlete) throw new Error(`${question.id}: ${id} is not on the roster`);
    return athlete;
  });
  // Obvious means famous or, on a ranked question, near the top of the ranking.
  const amount = (a: Athlete) => Number((answers[a.id] as string).replace(/\D/g, ''));
  const place = (a: Athlete, by: (a: Athlete) => number) => pool.filter((other) => by(other) > by(a)).length;
  const known = question.ranked
    ? (a: Athlete) => -Math.min(place(a, fameOf), place(a, amount))
    : fameOf;
  const list = pool
    .map((athlete) => ({
      athlete,
      note: question.tell(answers[athlete.id] as string),
      points: rarityScore(athlete, pool, known),
    }))
    .sort((a, b) => a.points - b.points || a.athlete.name.localeCompare(b.athlete.name));
  answerCache.set(question.id, list);
  return list;
}

export function startRun(day: number): Run {
  return { day, picks: [] };
}

export function picksLeft(run: Run): number {
  return PICKS - run.picks.length;
}

export function isOver(run: Run): boolean {
  return picksLeft(run) <= 0;
}

const picksIn = (run: Run, sport: SportId) => run.picks.filter((p) => p.sport === sport);

/** The last pick is held for a sport that has had none: both have to be played. */
export function canPick(run: Run, sport: SportId): boolean {
  if (isOver(run)) return false;
  return picksLeft(run) > 1 || SIDES.every((side) => side === sport || picksIn(run, side).length > 0);
}

/** Null when the pick cannot be played, which costs nothing. */
export function pick(run: Run, sport: SportId, athlete: Athlete): Run | null {
  if (!canPick(run, sport) || athlete.sport !== sport) return null;
  if (run.picks.some((p) => p.athlete.id === athlete.id)) return null;
  const question = questionFor(themeFor(run.day), sport);
  const answer = answersTo(question).find((a) => a.athlete.id === athlete.id);
  return { ...run, picks: [...run.picks, { sport, athlete, answer }] };
}

export interface Score {
  football: number;
  nba: number;
  /** The weaker sport, counted a second time. */
  bonus: number;
  total: number;
  /** Ball Knowledge score, 0 to 100. */
  rating: number;
}

export function scoreOf(run: Run): Score {
  const sum = (sport: SportId) => picksIn(run, sport).reduce((n, p) => n + (p.answer?.points ?? 0), 0);
  const football = sum('football');
  const nba = sum('nba');
  const bonus = Math.min(football, nba);
  const total = football + nba + bonus;
  return { football, nba, bonus, total, rating: Math.round((total / PERFECT) * 100) };
}

/** What kind of fan the run says you are. Total points decide it, not picks spent. */
export function fanType(score: Score): string {
  const { football, nba } = score;
  if (football + nba === 0) return 'Off day';
  if (nba === 0) return 'Football only';
  if (football === 0) return 'NBA only';
  const weaker = Math.min(football, nba) / Math.max(football, nba);
  if (weaker >= 0.6) return 'All-rounder';
  return football > nba ? 'Football first' : 'NBA first';
}

const ICON: Record<SportId, string> = { football: '⚽', nba: '🏀' };

/** Never names an answer, so posting it cannot spoil the day. */
export function shareText(run: Run): string {
  const score = scoreOf(run);
  const marks = SIDES.map(
    (sport) =>
      `${ICON[sport]} ${score[sport]} ${picksIn(run, sport)
        .map((p) => (!p.answer ? '⬜' : p.answer.points >= 70 ? '🟪' : p.answer.points >= 40 ? '🟦' : '🟩'))
        .join('')}`,
  );
  return [`Ball Knowledge No. ${run.day}: ${score.rating}/100`, ...marks, fanType(score)].join('\n');
}

/* ---- kept in the browser ---- */

const KEY = 'bk:daily:v1';

/** Picks by day, as athlete ids in the order they were made. Scores are worked out again on load. */
type Saved = Record<string, string[]>;

function readAll(): Saved {
  try {
    const parsed = JSON.parse(storage()?.getItem(KEY) ?? '{}') as unknown;
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Saved) : {};
  } catch {
    return {};
  }
}

export function saveRun(run: Run): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ ...readAll(), [run.day]: run.picks.map((p) => p.athlete.id) }));
  } catch {
    // A full quota should never cost the player their run.
  }
}

export function loadRun(day: number): Run {
  const ids = readAll()[day];
  let run = startRun(day);
  if (!Array.isArray(ids)) return run;
  for (const id of ids) {
    const athlete = typeof id === 'string' ? athleteById(id) : undefined;
    const next = athlete ? pick(run, athlete.sport, athlete) : null;
    if (next) run = next;
  }
  return run;
}

export interface TrackRecord {
  played: number;
  best: number;
  /** Average points per pick in each sport, or null before the first one. */
  average: Record<SportId, number | null>;
  days: Array<{ day: number }>;
}

/** Everything finished so far. */
export function recordSoFar(): TrackRecord {
  const runs = Object.keys(readAll()).map(Number).filter((d) => d > 0).map(loadRun).filter(isOver);
  const average = (sport: SportId) => {
    const all = runs.flatMap((r) => picksIn(r, sport));
    return all.length === 0 ? null : Math.round(all.reduce((n, p) => n + (p.answer?.points ?? 0), 0) / all.length);
  };
  return {
    played: runs.length,
    best: Math.max(0, ...runs.map((r) => scoreOf(r).rating)),
    average: { football: average('football'), nba: average('nba') },
    days: runs.map((r) => ({ day: r.day })),
  };
}
