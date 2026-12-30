/**
 * Which sports and which game somebody had open. Apart from the players on purpose: the
 * page asks this first, to start painting while the names are still on their way.
 */
import type { Sides } from '../data/sports';
import { sidesOf } from '../data/sports';
import { storage } from './storage';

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

/** Whether an address holds a friend's challenge, going by its look. */
export const looksLikeChallenge = (query: string) => /^\?(vs=)?\d{1,6}-/.test(query);

/** The two sports from last time, or those the address asks for. Null for somebody new. */
export function knownSides(query: string, today: number): Sides | null {
  // A plus in an address is a space.
  const asked = sidesOf((new URLSearchParams(query).get('sports') ?? '').split(/[ +]/));
  return keptPlace(query, today)?.sides ?? asked ?? chosenSides();
}
