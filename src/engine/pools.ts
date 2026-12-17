import { ATHLETES } from '../data/rosters';
import type { Athlete } from '../data/types';
import type { Category } from './categories';
import { ALL_CATEGORIES } from './categories';
import { fameOf } from './fame';

export function cellKey(rowId: string, colId: string): string {
  return `${rowId}|${colId}`;
}

/**
 * The roster, best known first, which is also the order answers are scored in. Sorted once here so that every pool filtered
 * from it is already in order: sorting each pool was most of the cost of a board.
 */
const RANKED: readonly Athlete[] = [...ATHLETES].sort(
  (a, b) => fameOf(b) - fameOf(a) || a.name.localeCompare(b.name),
);

/**
 * Athletes matching a single category, most-guessable first. Computed once for
 * every category, then intersected on demand — with two axes of 9 and 4 that is
 * cheaper and far less code than materialising all 36 cell pools eagerly.
 */
const BY_CATEGORY: Map<string, readonly Athlete[]> = (() => {
  const map = new Map<string, Athlete[]>();
  for (const category of ALL_CATEGORIES) map.set(category.id, []);
  for (const athlete of RANKED) {
    for (const category of ALL_CATEGORIES) {
      if (category.matches(athlete)) map.get(category.id)?.push(athlete);
    }
  }
  return map;
})();

export function categoryPool(category: Category): readonly Athlete[] {
  let pool = BY_CATEGORY.get(category.id);
  if (!pool) {
    // Themed rows are put together per board rather than listed up front, so
    // their pools are worked out the first time one is asked for.
    pool = RANKED.filter((athlete) => category.matches(athlete));
    BY_CATEGORY.set(category.id, pool);
  }
  return pool;
}

const INTERSECTION_CACHE = new Map<string, readonly Athlete[]>();

/** Athletes satisfying both categories, most-guessable first. */
export function poolFor(row: Category, col: Category): readonly Athlete[] {
  const key = cellKey(row.id, col.id);
  const cached = INTERSECTION_CACHE.get(key);
  if (cached) return cached;

  // Iterate the smaller side so the filter does the least work.
  const rowPool = categoryPool(row);
  const colPool = categoryPool(col);
  const [smaller, other] =
    rowPool.length <= colPool.length ? [rowPool, col] : [colPool, row];

  const pool = smaller.filter((athlete) => other.matches(athlete));
  INTERSECTION_CACHE.set(key, pool);
  return pool;
}

/** Rough "how many names could you reach for" signal, rendered as 1-3 dots. */
export function poolDepth(size: number): 1 | 2 | 3 {
  if (size >= 15) return 3;
  if (size >= 8) return 2;
  return 1;
}
