import type { Category, CategoryGroup } from './categories';
import { DECADE, colsForSports, questionKeys, rowsForSports } from './categories';
import type { Level } from './levels';
import { famousCount } from './fame';
import { COLUMN_SPORTS, DECADE_BOARDS, LEVELS, MAX_ROWS_PER_GROUP, SPELLING_BOARDS, THEMED_FROM, levelAt } from './levels';
import { poolFor } from './pools';
import { hashString, mulberry32, shuffle } from './rng';
import { DECADE_THEMES, findThemedRow } from './themes';

export interface Board {
  /** Puzzle number, 1-based from the epoch. */
  number: number;
  /** 0 for the day's board; 1+ for extra practice boards. */
  variant: number;
  label: string;
  /** One row per level, easiest first. */
  rows: Category[];
  cols: Category[];
}

/** How many valid answers the tightest cell of a row offers. */
export function rowFloor(row: Category, cols: readonly Category[]): number {
  return Math.min(...cols.map((col) => poolFor(row, col).length));
}

/**
 * Shared rows — one question put to both sports — whose cells all sit inside a
 * level's window and hold enough famous answers. Computed once per level, since
 * the windows never change at runtime.
 */
const WINDOW_CACHE = new Map<number, Category[]>();

export function rowsForLevel(level: Level): Category[] {
  const cached = WINDOW_CACHE.get(level.depth);
  if (cached) return cached;

  const cols = colsForSports(COLUMN_SPORTS);
  const rows = rowsForSports(COLUMN_SPORTS).filter((row) =>
    cols.every((col) => {
      const pool = poolFor(row, col);
      return (
        pool.length >= level.minPool &&
        pool.length <= level.maxPool &&
        famousCount(pool) >= level.minFamous
      );
    }),
  );
  WINDOW_CACHE.set(level.depth, rows);
  return rows;
}

const REDRAWS = 40;

/** What a board may contain, as opposed to which rows it happens to draw. */
interface Allowed {
  spelling: boolean;
  decade: boolean;
  /** Give up rather than ask a question from the days around it. */
  freshOnly: boolean;
}

/** Draws held to every rule, before a repeat or an unplanned spelling or decade row is allowed. */
const FRESH_DRAWS = 16;

/**
 * The rows for a board, redrawn from the next seed when the rows picked so far
 * leave nothing for the next one: nothing fresh in the first few draws, nothing
 * at all after that. As repeatable as the first draw.
 *
 * Whether the board gets a spelling row or a decade is settled once, before any
 * draw, and holds unless the board cannot be filled that way. Settling it again
 * each time would favour whichever is easier to fill, and spelling always is:
 * it crept from half of the boards to two thirds.
 */
function drawRows(number: number, variant: number, recent: ReadonlySet<string>): Category[] {
  const coin = mulberry32(hashString(`allowed:${number}:${variant}`));
  const spelling = coin() < SPELLING_BOARDS;
  const decade = coin() < DECADE_BOARDS;
  for (let attempt = 0; attempt < REDRAWS; attempt++) {
    const seed = `board:${number}:${variant}${attempt > 0 ? `:${attempt}` : ''}`;
    const rows = tryRows(
      seed,
      recent,
      attempt < FRESH_DRAWS
        ? { spelling, decade, freshOnly: true }
        : { spelling: attempt % 2 === 0, decade: true, freshOnly: false },
    );
    if (rows) return rows;
  }
  throw new Error(`No board could be drawn for ${number}:${variant} with the current roster.`);
}

/**
 * Whether one row gives another away: in some column, every answer to one is an
 * answer to the other. Checked per column because a themed row asks each sport
 * something different, and "World Cup winner" above "World Cup winner, born in
 * the 1980s" is the same question twice whatever the NBA half says.
 */
export function nested(a: Category, b: Category, cols: readonly Category[]): boolean {
  return cols.some((col) => {
    const left = poolFor(a, col);
    const right = poolFor(b, col);
    const [small, large] = left.length <= right.length ? [left, right] : [right, left];
    const ids = new Set(large.map((athlete) => athlete.id));
    return small.every((athlete) => ids.has(athlete.id));
  });
}

/** Rows about how a name is spelled rather than about the athlete. */
export function isSpelling(row: Category): boolean {
  return row.group === 'letter';
}

/** The theme with the tightest questions, kept for the last two rows. */
const CLOSER: CategoryGroup = 'switched';

/**
 * The themes with a deep stock of questions narrow enough for row four. At
 * least one is kept back for it: a theme appears once a board and every row
 * must be tighter than the last, so spending them early runs the board dry.
 */
const FOURTH_ROW: readonly CategoryGroup[] = ['club-prize', 'club-role'];

/**
 * Draws one board's rows. With `freshOnly` it gives up rather than ask a
 * question in `recent`; without, a repeat is the last resort.
 *
 * The bottom rows are always themed, and so is one of the top three. The rest
 * are shared questions, with spelling rationed: it is the largest family by
 * far, and left to chance it would be most of what a player sees.
 */
function tryRows(seed: string, recent: ReadonlySet<string>, { spelling, decade, freshOnly }: Allowed): Category[] | undefined {
  const cols = colsForSports(COLUMN_SPORTS);
  const rng = mulberry32(hashString(seed));

  // Which of the open rows is themed, and which may be spelling, is settled
  // before any row is drawn so it cannot depend on what happened to fit.
  const openRows = LEVELS.filter((level) => level.depth < THEMED_FROM).map((level) => level.depth);
  const [themedDepth, spellingDepth] = shuffle(openRows, rng);

  const rows: Category[] = [];
  const perGroup = new Map<CategoryGroup, number>();
  const usedParts = new Set<string>(decade ? [] : [DECADE]);
  let ceiling = Infinity;

  for (const level of LEVELS) {
    const full = (group: CategoryGroup) => (perGroup.get(group) ?? 0) >= MAX_ROWS_PER_GROUP;
    const fits = (row: Category): boolean =>
      !full(row.group) &&
      !(row.parts ?? []).some((part) => usedParts.has(part)) &&
      // Strictly tighter than the row above, which is what lets the windows
      // overlap and stay well stocked.
      rowFloor(row, cols) < ceiling &&
      rows.every((chosen) => !nested(row, chosen, cols));
    const early = level.depth < THEMED_FROM;
    const noDecade = usedParts.has(DECADE);
    const skip = (theme: CategoryGroup) =>
      full(theme) ||
      (theme === CLOSER && early) ||
      (early && FOURTH_ROW.includes(theme) && FOURTH_ROW.some((other) => other !== theme && full(other))) ||
      (noDecade && DECADE_THEMES.includes(theme));
    const fresh = (row: Category) => !questionKeys(row).some((key) => recent.has(key)) && fits(row);

    let shared: Category[] = [];
    if (level.depth < THEMED_FROM && level.depth !== themedDepth) {
      const wantsSpelling = spelling && level.depth === spellingDepth;
      shared = shuffle(rowsForLevel(level), rng).filter((row) => isSpelling(row) === wantsSpelling);
    }
    // Not repeating matters more than staying shared: there are few good shared
    // questions for row three and themes to spare.
    let pick = shared.find(fresh) ?? findThemedRow(level, rng, { skip, ceiling }, fresh);
    if (!pick && !freshOnly) pick = shared.find(fits) ?? findThemedRow(level, rng, { skip, ceiling }, fits);
    if (!pick) return undefined;

    rows.push(pick);
    perGroup.set(pick.group, (perGroup.get(pick.group) ?? 0) + 1);
    for (const part of pick.parts ?? []) usedParts.add(part);
    ceiling = rowFloor(pick, cols);
  }
  return rows;
}

const WEEK = 7;
const WEEK_CACHE = new Map<number, Category[][]>();

/**
 * A week of daily boards that do not repeat each other's questions, nor those
 * of the weeks either side.
 *
 * Having every board avoid the one before it would chain back to day one. So
 * even weeks are drawn knowing only themselves, and odd weeks are drawn around
 * their two even neighbours: no board ever needs more than three weeks drawn.
 */
function weekOf(week: number): Category[][] {
  const cached = WEEK_CACHE.get(week);
  if (cached) return cached;

  const asked = new Set<string>();
  const remember = (rows: readonly Category[]) => {
    for (const key of rows.flatMap(questionKeys)) asked.add(key);
  };
  if (week % 2 !== 0) [...weekOf(week - 1), ...weekOf(week + 1)].forEach(remember);

  const days: Category[][] = [];
  for (let i = 0; i < WEEK; i++) {
    const rows = drawRows(week * WEEK + i + 1, 0, asked);
    remember(rows);
    days.push(rows);
  }
  WEEK_CACHE.set(week, days);
  return days;
}

/** The day's board. Deterministic: the same number always yields the same rows. */
export function buildBoard(number: number, variant = 0): Board {
  const daily = weekOf(Math.floor((number - 1) / WEEK))[(number - 1) % WEEK] as Category[];
  return {
    number,
    variant,
    label:
      variant === 0 ? `No. ${String(number).padStart(3, '0')}` : `Practice ${variant}`,
    // Practice comes straight after the daily, so it should not ask it again.
    rows: variant === 0 ? [...daily] : drawRows(number, variant, new Set(daily.flatMap(questionKeys))),
    cols: [...colsForSports(COLUMN_SPORTS)],
  };
}

/** Shared-row counts per level, for the probe and the feasibility tests. */
export function windowSizes(): Array<{ depth: number; rows: number }> {
  return LEVELS.map((level) => ({ depth: level.depth, rows: rowsForLevel(level).length }));
}

export { levelAt };
