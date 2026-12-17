import { ATHLETES } from '../data/rosters';
import { SPORTS } from '../data/sports';
import type { Athlete } from '../data/types';

/**
 * How well known an athlete is, for comparing two of the same sport: the number
 * of Wikipedias that cover them, with every NBA All-Star ahead of everyone who
 * never was one. Language count alone puts Zaza Pachulia above most All-Stars,
 * because role players from abroad are covered at home.
 */
export function fameOf(athlete: Athlete): number {
  return (athlete.wikipediaLanguages ?? 0) + (athlete.honours?.includes('as') ? 1000 : 0);
}

/** Household names per sport, ranked by how many Wikipedias cover them. */
const TOP = 150;

/**
 * Athletes a casual fan has heard of. Every question on the board has to be
 * answerable from this list, which is what makes a hard row hard to *connect*
 * rather than hard because the only answers are obscure.
 *
 * Language count alone flatters NBA role players from abroad — Zaza Pachulia
 * outranks most All-Stars — so an NBA player also has to have been an All-Star.
 */
const FAMOUS: ReadonlySet<string> = new Set(
  SPORTS.flatMap((sport) =>
    ATHLETES.filter((a) => a.sport === sport.id)
      .sort((a, b) => (b.wikipediaLanguages ?? 0) - (a.wikipediaLanguages ?? 0) || a.id.localeCompare(b.id))
      .slice(0, TOP)
      .filter((a) => sport.id !== 'nba' || a.honours?.includes('as'))
      .map((a) => a.id),
  ),
);

export function isFamous(athlete: Athlete): boolean {
  return FAMOUS.has(athlete.id);
}

export function famousCount(pool: readonly Athlete[]): number {
  return pool.reduce((n, athlete) => n + (FAMOUS.has(athlete.id) ? 1 : 0), 0);
}
