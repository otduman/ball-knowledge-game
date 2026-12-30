import type { Player } from '../data/players';
import { PLAYERS } from '../data/players';
import { sidesOf } from '../data/sports';
import type { Run, Verdict } from './daily';
import { isOver, NOBODIES, pick, scoreOf, shareText, startRun, verdictOf } from './daily';

/**
 * A challenge is a finished run inside a link: "?vs=364-" and a code for each of
 * the five names. Whoever opens it plays the same theme with the same two sports.
 * Scores are worked out again from the names, so both are counted the same way.
 */
const PARAM = 'vs';
const CODE_LENGTH = 7;

/** A short code for a player, so that the link does not give the names away to whoever reads it. */
export function codeOf(id: string): string {
  // cyrb53, a public domain hash.
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < id.length; i++) {
    const letter = id.charCodeAt(i);
    a = Math.imul(a ^ letter, 2654435761);
    b = Math.imul(b ^ letter, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const hash = 4294967296 * (2097151 & b) + (a >>> 0);
  return (hash % 36 ** CODE_LENGTH).toString(36).padStart(CODE_LENGTH, '0');
}

let byCode: Map<string, Player> | undefined;

export function challengeLink(run: Run, home: string): string {
  return `${home}?${PARAM}=${run.day}-${run.picks.map((p) => codeOf(p.athlete.id)).join('')}`;
}

/** The run in an address. Null when there is none, or it is broken, unfinished or from a day still to come. */
export function challengeIn(query: string, today: number): Run | null {
  const [, day, codes] = /^(\d{1,6})-([0-9a-z]+)$/.exec(new URLSearchParams(query).get(PARAM) ?? '') ?? [];
  if (!day || !codes || Number(day) < 1 || Number(day) > today) return null;
  byCode ??= new Map([...PLAYERS, ...NOBODIES].map((p) => [codeOf(p.id), p]));
  const named = (codes.match(new RegExp(`.{1,${CODE_LENGTH}}`, 'g')) ?? []).map((code) => byCode?.get(code));
  const sides = sidesOf([...new Set(named.map((p) => p?.sport ?? ''))]);
  if (!sides) return null;
  let run: Run | null = startRun(Number(day), sides);
  for (const athlete of named) run = run && athlete ? pick(run, athlete.sport, athlete) : null;
  return run && isOver(run) ? run : null;
}

/** Whether two runs can be compared: the same day and sports, and not one run opened from its own link. */
export function comparable(mine: Run, theirs: Run): boolean {
  const names = (run: Run) => run.picks.map((p) => p.athlete.id).join();
  return mine.day === theirs.day && mine.sides.join() === theirs.sides.join() && names(mine) !== names(theirs);
}

/** How a finished run did against a friend's. */
export function duelOf(mine: Run, theirs: Run): Verdict {
  const [me, them] = [scoreOf(mine).total, scoreOf(theirs).total];
  // A laptop starts a new line at each break, clear of the hill. A phone runs them together.
  return {
    title: me === them ? 'A draw' : me > them ? 'You win' : 'Friend\nwins',
    line: `${me} to ${them}.\nYour level: ${verdictOf(scoreOf(mine)).title}.`,
    next: 'Their five names are under Answers',
  };
}

/** What goes to a friend: a dare, or after their challenge, how it went. */
export function challengeText(run: Run, home: string, rival: Run | null, days = 0): string {
  const link = challengeLink(run, home);
  if (!rival) return shareText(run, `Can you beat me?\n${link}`, { days });
  const [me, them] = [scoreOf(run).total, scoreOf(rival).total];
  const result = me === them ? `we drew at ${me}` : `I ${me > them ? 'won' : 'lost'} ${me} to ${them}`;
  return shareText(run, `See how we compare:\n${link}`, { result, days });
}
