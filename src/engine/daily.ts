import type { Question, Theme } from '../data/daily';
import { statFor, THEMES } from '../data/daily';
import type { Player } from '../data/players';
import { playerById } from '../data/players';
import type { SportId } from '../data/types';
import { beats } from './crowd';
import { fameOf } from './fame';
import { countHigher, rarityScores, tierOf } from './scoring';
import { storage } from './storage';

/** Picks for the whole run, spread over both sports however the player likes. */
export const PICKS = 5;
export const SIDES: readonly SportId[] = ['football', 'nba'];

export interface Answer {
  athlete: Player;
  /** The goals, points or year that make it an answer, ready to print. Empty for a club: having played there is all of it. */
  note: string;
  points: number;
}

export interface Pick {
  sport: SportId;
  athlete: Player;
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

  const pool = statFor(question);
  // How well known an answer is: half lasting fame, half how much people look
  // them up now. Lasting fame alone left Jude Bellingham rarer than Eden Hazard.
  // On a ranked question the leaders are obvious anyway, less so further down.
  const fame = countHigher(pool.map(({ player }) => fameOf(player)));
  const reads = countHigher(pool.map(({ player }) => player.reads));
  const amount = ({ note }: { note: string }) => Number(note.replace(/\D/g, ''));
  const place = countHigher(pool.map(amount));
  const points = rarityScores(pool.map((answer) => {
    const popular = (fame(fameOf(answer.player)) + reads(answer.player.reads)) / 2;
    return -(question.ranked ? Math.min(popular, 2 * place(amount(answer))) : popular);
  }));
  const list = pool
    .map(({ player, note }, i) => ({ athlete: player, note: note && question.tell(note), points: points[i] as number }))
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
export function pick(run: Run, sport: SportId, athlete: Player): Run | null {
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
  /** The score: both sides added up, the weaker one twice. */
  total: number;
}

export function scoreOf(run: Run): Score {
  const sum = (sport: SportId) => picksIn(run, sport).reduce((n, p) => n + (p.answer?.points ?? 0), 0);
  const football = sum('football');
  const nba = sum('nba');
  const bonus = Math.min(football, nba);
  return { football, nba, bonus, total: football + nba + bonus };
}

/** The side you did better on. The last name decides a tie. */
export function strongerSide(run: Run): SportId {
  const { football, nba } = scoreOf(run);
  if (football === nba) return run.picks[run.picks.length - 1]?.sport ?? 'football';
  return football > nba ? 'football' : 'nba';
}

/** The side that counts twice as things stand. None while they weigh the same. */
export function lighterSide(weight: Partial<Record<SportId, number>>): SportId | undefined {
  const { football = 0, nba = 0 } = weight;
  if (football === nba) return undefined;
  return football < nba ? 'football' : 'nba';
}

/**
 * What a score is called, one level per hundred points. A score out of 100 read
 * like a failed exam: five rare names are nearly out of reach, so a good run
 * came out at 40.
 */
export const LEVELS = [
  { from: 0, title: 'Bench' },
  { from: 100, title: 'Starter' },
  { from: 200, title: 'All-Star' },
  { from: 300, title: 'MVP' },
  { from: 400, title: 'GOAT' },
] as const;

export interface Verdict {
  /** The level reached. */
  title: string;
  /** Where that puts you among other players, by estimate. */
  line: string;
  /** The way to the next level. */
  next: string;
}

export function verdictOf(score: Score): Verdict {
  const { title } = [...LEVELS].reverse().find(({ from }) => score.total >= from) ?? LEVELS[0];
  const above = LEVELS.find(({ from }) => from > score.total);
  const next = above ? `${above.from - score.total} more for ${above.title}` : 'Nobody ranks higher';
  const beaten = beats(score.total);
  const line = beaten ? `Better than ${beaten} in 100 players (estimate)` : 'Everyone starts somewhere.';
  return { title, line, next };
}

const ICON: Record<SportId, string> = { football: '⚽', nba: '🏀' };
/** One for each step in rarity. */
const TIER_MARKS = ['🟩', '🟦', '🟪', '🟨'];

/** Never names an answer, so posting it cannot spoil the day. */
export function shareText(run: Run, link: string): string {
  const score = scoreOf(run);
  const marks = SIDES.map(
    (sport) =>
      `${ICON[sport]} ${score[sport]}${lighterSide(score) === sport ? ' ×2' : ''} ${picksIn(run, sport)
        .map((p) => (p.answer ? TIER_MARKS[tierOf(p.answer.points)] : '⬜'))
        .join('')}`,
  );
  return [`Ball Knowledge No. ${run.day}: ${score.total} points, ${verdictOf(score).title}`, ...marks, link].join('\n').trim();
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
    const athlete = typeof id === 'string' ? playerById(id) : undefined;
    const next = athlete ? pick(run, athlete.sport, athlete) : null;
    if (next) run = next;
  }
  return run;
}

/** The days finished so far. */
export function daysPlayed(): number[] {
  return Object.keys(readAll()).map(Number).filter((day) => day > 0 && isOver(loadRun(day)));
}
