import type { Sport, SportId } from './types';

/** Of any two sports, the one listed first goes on the left of the scale. */
export const SPORTS: readonly Sport[] = [
  { id: 'football', label: 'Football', icon: '⚽', one: 'a footballer', prompt: 'Footballer’s name' },
  { id: 'nba', label: 'NBA', icon: '🏀', one: 'an NBA player', prompt: 'NBA player’s name' },
  { id: 'f1', label: 'F1', icon: '🏎️', one: 'an F1 driver', prompt: 'F1 driver’s name' },
  { id: 'ufc', label: 'UFC', icon: '🥊', one: 'a UFC fighter', prompt: 'UFC fighter’s name' },
] as const;

const BY_ID = new Map<SportId, Sport>(SPORTS.map((s) => [s.id, s]));

export function sportById(id: SportId): Sport {
  const sport = BY_ID.get(id);
  if (!sport) throw new Error(`Unknown sport: ${id}`);
  return sport;
}

/** The two sports on the scale, left and right. */
export type Sides = readonly [SportId, SportId];
export const FIRST_SIDES: Sides = ['football', 'nba'];

/** Two different sports as the two sides of a scale, whichever way round they came. Null for anything else. */
export function sidesOf(sports: readonly string[]): Sides | null {
  const [left, right, ...more] = SPORTS.filter(({ id }) => sports.includes(id)).map(({ id }) => id);
  return left && right && more.length === 0 && sports.length === 2 ? [left, right] : null;
}

/** The two sports that are not on the scale. */
export function otherSides(sides: Sides): Sides {
  return sidesOf(SPORTS.map(({ id }) => id).filter((id) => !sides.includes(id))) as Sides;
}
