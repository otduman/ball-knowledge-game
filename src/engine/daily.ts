import type { Question, Theme } from '../data/daily';
import { statFor, THEMES } from '../data/daily';
import type { Player } from '../data/players';
import { playerById } from '../data/players';
import type { Sides } from '../data/sports';
import { FIRST_SIDES, sidesOf, sportById, SPORTS } from '../data/sports';
import type { SportId } from '../data/types';
import { beats } from './crowd';
import { fameOf } from './fame';
import { countHigher, rarityScores, tierOf } from './scoring';
import { storage } from './storage';

/** Picks for the whole run, spread over both sports however the player likes. */
export const PICKS = 5;

export interface Answer {
  athlete: Player;
  /** The goals, points or year that make it an answer, ready to print. Empty for a club: having played there is all of it. */
  note: string;
  points: number;
}

export interface Pick {
  sport: SportId;
  /** The one called, or `nobody` when the time ran out. */
  athlete: Player;
  /** Undefined when the name was wrong. */
  answer: Answer | undefined;
}

export interface Run {
  day: number;
  sides: Sides;
  picks: readonly Pick[];
}

/** Takes the place of a name when the time ran out, one for each sport. */
export const NOBODIES: readonly Player[] = SPORTS.map(({ id }) => ({
  id: `${id}:-`, name: 'Too slow', sport: id, aliases: [], languages: 0, reads: 0, allStar: false,
}));

export function nobody(sport: SportId): Player {
  return NOBODIES.find((p) => p.sport === sport) as Player;
}

export const isNobody = (athlete: Player) => NOBODIES.includes(athlete);

export function themeFor(day: number): Theme {
  const at = (((day - 1) % THEMES.length) + THEMES.length) % THEMES.length;
  return THEMES[at] as Theme;
}

export function questionFor(theme: Theme, sport: SportId): Question {
  return theme[sport];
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

export function startRun(day: number, sides: Sides = FIRST_SIDES): Run {
  return { day, sides, picks: [] };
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
  if (isOver(run) || !run.sides.includes(sport)) return false;
  return picksLeft(run) > 1 || run.sides.every((side) => side === sport || picksIn(run, side).length > 0);
}

/** Null when the pick cannot be played, which costs nothing. */
export function pick(run: Run, sport: SportId, athlete: Player): Run | null {
  if (!canPick(run, sport) || athlete.sport !== sport) return null;
  if (!isNobody(athlete) && run.picks.some((p) => p.athlete.id === athlete.id)) return null;
  const question = questionFor(themeFor(run.day), sport);
  const answer = answersTo(question).find((a) => a.athlete.id === athlete.id);
  return { ...run, picks: [...run.picks, { sport, athlete, answer }] };
}

export interface Score {
  /** What each side weighs, left and right. */
  weights: readonly [number, number];
  /** The weaker sport, counted a second time. */
  bonus: number;
  /** The score: both sides added up, the weaker one twice. */
  total: number;
}

export function scoreOf(run: Run): Score {
  const sum = (sport: SportId) => picksIn(run, sport).reduce((n, p) => n + (p.answer?.points ?? 0), 0);
  const [left, right] = [sum(run.sides[0]), sum(run.sides[1])];
  const bonus = Math.min(left, right);
  return { weights: [left, right], bonus, total: left + right + bonus };
}

/** The sport you did better in. The last name decides a tie. */
export function strongerSide(run: Run): SportId {
  const [left, right] = scoreOf(run).weights;
  if (left === right) return run.picks[run.picks.length - 1]?.sport ?? run.sides[0];
  return run.sides[left > right ? 0 : 1];
}

/** The side that counts twice as things stand, 0 or 1. None while they weigh the same. */
export function lighterSide([left, right]: readonly [number, number]): 0 | 1 | undefined {
  if (left === right) return undefined;
  return left < right ? 0 : 1;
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

/** One for each step in rarity. */
const TIER_MARKS = ['🟩', '🟦', '🟪', '🟨'];

/** What to say about a run: a first line, then a square for each name. Never names an answer, so posting it cannot spoil the day. */
export function shareText(run: Run, say: string, days = 0): string {
  const marks = run.sides.map((sport) => {
    const squares = picksIn(run, sport).map((p) => (p.answer ? TIER_MARKS[tierOf(p.answer.points)] : '⬜'));
    return `${sportById(sport).icon} ${squares.join('')}`;
  });
  return [`${say}${days > 1 ? ` 🔥${days}` : ''}`, marks.join('  '), `Ballium No. ${run.day}`].join('\n');
}

/* ---- kept in the browser ---- */

const KEY = 'bk:daily:v1';

/**
 * Picks by day, as athlete ids in the order they were made. Scores are worked out
 * again on load. A day of football and the NBA is under its number alone, as all
 * were before there were more sports; other pairs are under "364:f1+ufc". A friend's
 * challenge taken up after its day is under "364:f1+ufc:late", and adds nothing to a streak.
 */
type Saved = Record<string, string[]>;

const keyOf = (day: number, sides: Sides, late = false) => {
  if (late) return `${day}:${sides.join('+')}:late`;
  return sides.join() === FIRST_SIDES.join() ? String(day) : `${day}:${sides.join('+')}`;
};

function readAll(): Saved {
  try {
    const parsed = JSON.parse(storage()?.getItem(KEY) ?? '{}') as unknown;
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Saved) : {};
  } catch {
    return {};
  }
}

export function saveRun(run: Run, late = false): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ ...readAll(), [keyOf(run.day, run.sides, late)]: run.picks.map((p) => p.athlete.id) }));
  } catch {
    // A full quota should never cost the player their run.
  }
}

export function loadRun(day: number, sides: Sides = FIRST_SIDES, late = false): Run {
  const all = readAll();
  // Coming back late to a day already played shows how it went.
  const ids = (late ? all[keyOf(day, sides, true)] : undefined) ?? all[keyOf(day, sides)];
  let run = startRun(day, sides);
  if (!Array.isArray(ids)) return run;
  for (const id of ids) {
    const athlete = typeof id === 'string' ? playerById(id) ?? NOBODIES.find((p) => p.id === id) : undefined;
    const next = athlete ? pick(run, athlete.sport, athlete) : null;
    if (next) run = next;
  }
  return run;
}

/** The days finished so far, with any two sports or only with these. */
export function daysPlayed(only?: Sides): number[] {
  const days = Object.keys(readAll()).flatMap((key) => {
    const [day, pair, late] = key.split(':');
    const sides = pair ? sidesOf(pair.split('+')) : FIRST_SIDES;
    if (late || (only && sides?.join() !== only.join())) return [];
    return Number(day) > 0 && sides && isOver(loadRun(Number(day), sides)) ? [Number(day)] : [];
  });
  return [...new Set(days)];
}

/** How many days back the themes can still be played after today's, with any two sports. */
export const EXTRA_GAMES = 5;

/** The latest of those days not finished with these sports. Null once they have all been played. */
export function nextExtra(today: number, sides: Sides): number | null {
  for (let day = today - 1; day >= Math.max(1, today - EXTRA_GAMES); day--) {
    if (!isOver(loadRun(day, sides, true))) return day;
  }
  return null;
}

const SIDES_KEY = 'bk:sides:v1';

/** The two sports last played, for next time. Null until some have been chosen. */
export function chosenSides(): Sides | null {
  try {
    return sidesOf((storage()?.getItem(SIDES_KEY) ?? '').split('+'));
  } catch {
    return null;
  }
}

export function chooseSides(sides: Sides): void {
  try {
    storage()?.setItem(SIDES_KEY, sides.join('+'));
  } catch {
    // They will be asked again, that is all.
  }
}

const PLACE_KEY = 'bk:place:v1';

/** The game open in this tab, so that reading another page or reloading does not lose it. */
export interface Place {
  /** The day it was then. The next day starts afresh. */
  today: number;
  day: number;
  sides: Sides;
  /** What followed the address, which is where a friend's challenge is. */
  query: string;
}

export function keepPlace(place: Place): void {
  try {
    window.sessionStorage.setItem(PLACE_KEY, JSON.stringify(place));
  } catch {
    // They come back to today's game instead.
  }
}

export function forgetPlace(): void {
  try {
    window.sessionStorage.removeItem(PLACE_KEY);
  } catch {
    // Then there was none.
  }
}

const AWAY_KEY = 'bk:away:v1';

/** Called when they leave a game to read another page. */
export function stepAway(): void {
  try {
    window.sessionStorage.setItem(AWAY_KEY, '1');
  } catch {
    // They come back to the first screen instead.
  }
}

/** Whether they are back from another page, and should go straight on. True once. */
export function steppedBack(): boolean {
  try {
    const away = window.sessionStorage.getItem(AWAY_KEY) !== null;
    window.sessionStorage.removeItem(AWAY_KEY);
    return away;
  } catch {
    return false;
  }
}

/** Null on another day, or when the address asks for something else. */
export function keptPlace(query: string, today: number): Place | null {
  try {
    const place = JSON.parse(window.sessionStorage.getItem(PLACE_KEY) ?? 'null') as Partial<Place> | null;
    const sides = sidesOf(Array.isArray(place?.sides) ? place.sides : []);
    if (!place || !sides || place.today !== today || typeof place.query !== 'string') return null;
    if (!Number.isInteger(place.day) || (place.day as number) < 1 || (place.day as number) > today) return null;
    return query && query !== place.query ? null : { today, day: place.day as number, sides, query: place.query };
  } catch {
    return null;
  }
}
