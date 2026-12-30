import type { Player } from '../data/players';
import { PLAYERS } from '../data/players';
import { normalize, tokens } from '../util/text';
import { fameOf } from './fame';

interface IndexEntry {
  player: Player;
  /** Normalised full name plus aliases, for substring matching. */
  haystacks: string[];
  /** Individual words across name and aliases, for prefix matching. */
  words: string[];
  fame: number;
}

let index: readonly IndexEntry[] | null = null;

/** Every player, ready to be searched. Takes a moment, so the page asks for it once it is up. */
export function prepareSearch(): readonly IndexEntry[] {
  index ??= PLAYERS.map((player) => {
    const forms = [player.name, ...player.aliases];
    return { player, haystacks: forms.map(normalize), words: forms.flatMap(tokens), fame: fameOf(player) };
  });
  return index;
}

/**
 * Four rather than two. At two characters the list was answering the question
 * for you: "ha" listed Haaland, Halland and Harden, so anyone stuck could type
 * two letters of a guess and read the options. Four means you have to arrive with a name in mind, and the list
 * confirms the spelling rather than supplying the answer.
 *
 * A name shorter than that, such as Edu, is found by typing all of it.
 */
export const MIN_QUERY_LENGTH = 4;

export interface SearchOptions {
  /** Player ids already named; they never appear again. */
  exclude?: ReadonlySet<string>;
  limit?: number;
  /** Only this sport's players. */
  sport?: string;
}

/**
 * Ranks by how directly the query hit the name, then by fame. Matching a word
 * from the start ("hala" -> Haaland) beats a mid-word hit ("aala"), which keeps
 * the list useful after two or three keystrokes.
 */
function scoreMatch(entry: IndexEntry, query: string): number {
  let best = -1;

  for (const haystack of entry.haystacks) {
    if (haystack === query) return 100;
    if (query.length < MIN_QUERY_LENGTH) continue;
    if (haystack.startsWith(query)) best = Math.max(best, 80);
    else if (haystack.includes(query)) best = Math.max(best, 40);
  }
  if (query.length < MIN_QUERY_LENGTH) return best;

  // The start of any word counts as much as the start of the name: "bellingham"
  // should not put a forgotten Bellingham Smith above Jude.
  for (const word of entry.words) if (word.startsWith(query)) best = Math.max(best, 80);
  return best;
}

export function searchPlayers(rawQuery: string, options: SearchOptions = {}): Player[] {
  const query = normalize(rawQuery);
  if (query.length < 2) return [];

  const exclude = options.exclude ?? new Set<string>();
  const hits: Array<{ entry: IndexEntry; rank: number }> = [];
  for (const entry of prepareSearch()) {
    if (options.sport && entry.player.sport !== options.sport) continue;
    if (exclude.has(entry.player.id)) continue;
    const rank = scoreMatch(entry, query);
    if (rank > 0) hits.push({ entry, rank });
  }

  hits.sort((a, b) => b.rank - a.rank || b.entry.fame - a.entry.fame || a.entry.player.name.localeCompare(b.entry.player.name));
  return hits.slice(0, options.limit ?? 8).map((h) => h.entry.player);
}
