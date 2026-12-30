import type { Player } from '../data/players';
import { PLAYERS } from '../data/players';
import { sidesOf } from '../data/sports';
import type { Run, Verdict } from './daily';
import { isOver, NOBODIES, pick, scoreOf, shareText, startRun, verdictOf } from './daily';

/**
 * A challenge is a finished run inside a link: "?364-" and four letters or digits for
 * each of the five names. Whoever opens it plays the same theme with the same two sports.
 * Scores are worked out again from the names, so both are counted the same way.
 */
const CODE_LENGTH = 4;
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** The first links, sent on 30 December 2026, were "?vs=364-" and seven for each name. */
const FIRST_LENGTH = 7;

/** cyrb53, a public domain hash. */
function hashOf(id: string): number {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < id.length; i++) {
    const letter = id.charCodeAt(i);
    a = Math.imul(a ^ letter, 2654435761);
    b = Math.imul(b ^ letter, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

export const firstCodeOf = (id: string) => (hashOf(id) % 36 ** FIRST_LENGTH).toString(36).padStart(FIRST_LENGTH, '0');

function shortCode(id: string): string {
  let left = hashOf(id);
  let code = '';
  while (code.length < CODE_LENGTH) {
    code += DIGITS[left % DIGITS.length];
    left = Math.floor(left / DIGITS.length);
  }
  return code;
}

let codes: { of: Map<string, string>; to: Map<string, Player>; first: Map<string, Player> } | undefined;

/** A short code for every player, so that a link does not give the names away to whoever reads it. */
function allCodes() {
  if (codes) return codes;
  codes = { of: new Map(), to: new Map(), first: new Map() };
  for (const player of [...NOBODIES, ...PLAYERS]) {
    // About twenty players in 25,000 would share a code, so the second of each two gets another.
    let { id } = player;
    while (codes.to.has(shortCode(id))) id += '+';
    codes.to.set(shortCode(id), player);
    codes.of.set(player.id, shortCode(id));
    codes.first.set(firstCodeOf(player.id), player);
  }
  return codes;
}

export function challengeLink(run: Run, home: string): string {
  return `${home}?${run.day}-${run.picks.map((p) => allCodes().of.get(p.athlete.id)).join('')}`;
}

/** The run in an address. Null when there is none, or it is broken, unfinished or from a day still to come. */
export function challengeIn(query: string, today: number): Run | null {
  // Apps add things of their own to a link, such as "&fbclid=…".
  const [, first, day, letters] = /^\?(vs=)?(\d{1,6})-([0-9a-zA-Z]+)=?(?:&|$)/.exec(query) ?? [];
  if (!day || !letters || Number(day) < 1 || Number(day) > today) return null;
  const [length, players] = first ? [FIRST_LENGTH, allCodes().first] : [CODE_LENGTH, allCodes().to];
  const named = (letters.match(new RegExp(`.{1,${length}}`, 'g')) ?? []).map((code) => players.get(code));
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

/** What goes to a friend with the link: a dare, or after their challenge, how it went. */
export function challengeText(run: Run, rival: Run | null, days = 0): string {
  const me = scoreOf(run).total;
  if (!rival) return shareText(run, `Can you beat my ${me}?`, days);
  const them = scoreOf(rival).total;
  return shareText(run, me === them ? `We drew at ${me}!` : `I ${me > them ? 'won' : 'lost'} ${me} to ${them}!`, days);
}
