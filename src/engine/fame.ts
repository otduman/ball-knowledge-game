import type { Player } from '../data/players';
import { PLAYERS_OF } from '../data/players';
import { SPORTS } from '../data/sports';

/**
 * How well known a player is, for comparing two of the same sport: the number
 * of Wikipedias that cover them, with every NBA All-Star ahead of everyone who
 * never was one. Language count alone puts Zaza Pachulia above most All-Stars,
 * because role players from abroad are covered at home.
 */
export function fameOf(player: Player): number {
  return player.languages + (player.allStar ? 1000 : 0);
}

/** Household names per sport, ranked by how many Wikipedias cover them. */
const TOP = 150;

/**
 * Players a casual fan has heard of. Every question needs a few of these among
 * its answers, which the tests check. An NBA player also has to have been an
 * All-Star, for the reason above.
 */
let famous: ReadonlySet<string> | null = null;

export function isFamous(player: Player): boolean {
  famous ??= new Set(
    SPORTS.flatMap((sport) =>
      [...PLAYERS_OF[sport.id]]
        .sort((a, b) => b.languages - a.languages || a.id.localeCompare(b.id))
        .slice(0, TOP)
        .filter((p) => sport.id !== 'nba' || p.allStar)
        .map((p) => p.id),
    ),
  );
  return famous.has(player.id);
}
