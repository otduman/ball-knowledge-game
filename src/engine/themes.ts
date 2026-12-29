import type { Club, Honour } from '../data/career';
import { CLUBS, HONOURS } from '../data/career';
import { ATHLETES } from '../data/rosters';
import type { Athlete, SportId } from '../data/types';
import type { Ask, Category, CategoryGroup } from './categories';
import { DECADE, ROLES, ROLE_ASK, roleMatcher } from './categories';
import { famousCount } from './fame';
import type { Level } from './levels';
import type { Rng } from './rng';
import { shuffle } from './rng';

/**
 * Rows where each sport gets its own question under one heading.
 *
 * Football and the NBA share very little beyond country, age and the letters in
 * a name, so a single question asked of both ran out of good material exactly
 * where the board gets hard: three usable rows for the bottom ticket, all of
 * them about spelling. A shared *theme* has no such limit, and lets the bottom
 * of the board ask two things a casual fan already knows.
 */
export type ThemeId = Extract<
  CategoryGroup,
  'giants' | 'prize' | 'winners' | 'club-era' | 'club-role' | 'club-prize' | 'switched'
>;

interface Question extends Ask {
  id: string;
  sport: SportId;
  /** Clubs and honours used, so that one board never leans on the same one twice. */
  parts: readonly string[];
  /** Both halves of a row must agree on this: the same decade, or the same job. */
  key: string;
  matches(athlete: Athlete): boolean;
}

interface Theme {
  id: ThemeId;
  label: string;
  questions: Record<SportId, readonly Question[]>;
}

interface Decade {
  id: string;
  label: string;
  from: number;
  to: number;
}

const DECADES: readonly Decade[] = [1970, 1980, 1990, 2000].map((from) => ({
  id: String(from),
  label: `born in the ${from}s`,
  from,
  to: from + 10,
}));

const clubName = (club: Club): string => (club.sport === 'nba' ? `the ${club.label}` : club.label);
const notes = (...clubs: Club[]): string =>
  clubs.filter((c) => c.note).map((c) => ` ${c.label}: ${c.note}.`).join('');

const playedFor = (club: Club) => (a: Athlete) => a.clubs?.includes(club.id) ?? false;
const holds = (honour: Honour) => (a: Athlete) => a.honours?.includes(honour.id) ?? false;
const bornIn = (decade: Decade) => (a: Athlete) =>
  a.birthYear !== undefined && a.birthYear >= decade.from && a.birthYear < decade.to;

function pairs<T>(items: readonly T[]): Array<[T, T]> {
  return items.flatMap((a, i) => items.slice(i + 1).map((b): [T, T] => [a, b]));
}

type Draft = Omit<Question, 'sport'>;

const BUILDERS: ReadonlyArray<{
  id: ThemeId;
  label: string;
  build(clubs: readonly Club[], honours: readonly Honour[]): Draft[];
}> = [
  {
    id: 'giants',
    label: 'Giants',
    build: (clubs) =>
      clubs.map((club) => ({
        id: club.id,
        parts: [club.id],
        key: '',
        label: `Played for ${clubName(club)}`,
        main: club.label,
        detail: 'at any point',
        hint: `Played for ${clubName(club)} at any point.${notes(club)}`,
        matches: playedFor(club),
      })),
  },
  {
    id: 'prize',
    label: 'The prize',
    build: (_, honours) =>
      honours.map((honour) => ({
        id: honour.id,
        parts: [honour.id],
        key: '',
        label: honour.label,
        main: honour.short,
        hint: `A player who ${honour.phrase}.`,
        matches: holds(honour),
      })),
  },
  {
    id: 'winners',
    label: 'Winners',
    build: (_, honours) =>
      honours.flatMap((honour) =>
        DECADES.map((decade) => ({
          id: `${honour.id}-${decade.id}`,
          parts: [honour.id],
          key: decade.id,
          label: `${honour.short}, ${decade.label}`,
          main: honour.short,
          detail: decade.label,
          hint: `A player ${decade.label} who ${honour.phrase}.`,
          matches: (a: Athlete) => holds(honour)(a) && bornIn(decade)(a),
        })),
      ),
  },
  {
    id: 'club-era',
    label: 'Club and decade',
    build: (clubs) =>
      clubs.flatMap((club) =>
        DECADES.map((decade) => ({
          id: `${club.id}-${decade.id}`,
          parts: [club.id],
          key: decade.id,
          label: `${club.label}, ${decade.label}`,
          main: club.label,
          detail: decade.label,
          hint: `A player ${decade.label} who played for ${clubName(club)} at any point.${notes(club)}`,
          matches: (a: Athlete) => playedFor(club)(a) && bornIn(decade)(a),
        })),
      ),
  },
  {
    id: 'club-role',
    label: 'Club and position',
    build: (clubs) =>
      clubs.flatMap((club) =>
        ROLES.map((role) => {
          const ask = ROLE_ASK[role.id]![club.sport];
          const plays = roleMatcher(role.any);
          return {
            id: `${club.id}-${role.id}`,
            parts: [club.id],
            key: role.id,
            label: `${club.label}, ${ask.label.toLowerCase()}`,
            main: club.label,
            detail: ask.label.toLowerCase(),
            hint: `Played for ${clubName(club)} at any point. ${ask.hint}${notes(club)}`,
            matches: (a: Athlete) => playedFor(club)(a) && plays(a),
          };
        }),
      ),
  },
  {
    id: 'club-prize',
    label: 'Big club, big prize',
    build: (clubs, honours) =>
      clubs.flatMap((club) =>
        honours.map((honour) => ({
          id: `${club.id}-${honour.id}`,
          parts: [club.id, honour.id],
          key: '',
          label: `${club.label} + ${honour.short}`,
          main: club.label,
          detail: `+ ${honour.short}`,
          hint: `Played for ${clubName(club)} and ${honour.phrase}. The two need not have happened together.${notes(club)}`,
          matches: (a: Athlete) => playedFor(club)(a) && holds(honour)(a),
        })),
      ),
  },
  {
    id: 'switched',
    label: 'Switched sides',
    build: (clubs) =>
      pairs(clubs).map(([one, two]) => ({
        id: `${one.id}-${two.id}`,
        parts: [one.id, two.id],
        key: '',
        label: `${one.label} + ${two.label}`,
        main: one.label,
        detail: `+ ${two.label}`,
        equal: true,
        hint: `Played for both ${clubName(one)} and ${clubName(two)}, at any point.${notes(one, two)}`,
        matches: (a: Athlete) => playedFor(one)(a) && playedFor(two)(a),
      })),
  },
];

export const THEMES: readonly Theme[] = BUILDERS.map(({ id, label, build }) => {
  const forSport = (sport: SportId): Question[] =>
    build(
      CLUBS.filter((c) => c.sport === sport),
      HONOURS.filter((h) => h.sport === sport),
    ).map((draft) => ({ ...draft, sport }));
  return { id, label, questions: { football: forSport('football'), nba: forSport('nba') } };
});

const THEME_IDS: ReadonlySet<string> = new Set(THEMES.map((t) => t.id));

/** Themes that ask about a decade of birth, which a board does only once. */
export const DECADE_THEMES: readonly CategoryGroup[] = ['winners', 'club-era'];

export function isThemed(row: Category): boolean {
  return THEME_IDS.has(row.group);
}

const ROSTER: Record<SportId, readonly Athlete[]> = {
  football: ATHLETES.filter((a) => a.sport === 'football'),
  nba: ATHLETES.filter((a) => a.sport === 'nba'),
};

const SIZES = new Map<Question, { size: number; famous: number }>();

function sizeOf(question: Question): { size: number; famous: number } {
  let known = SIZES.get(question);
  if (!known) {
    const pool = ROSTER[question.sport].filter((a) => question.matches(a));
    known = { size: pool.length, famous: famousCount(pool) };
    SIZES.set(question, known);
  }
  return known;
}

const FITTING = new Map<string, Question[]>();

/** The questions of one sport that are neither too wide, too narrow nor too obscure for a level. */
export function questionsFor(theme: Theme, sport: SportId, level: Level): readonly Question[] {
  const key = `${theme.id}:${sport}:${level.depth}`;
  let fitting = FITTING.get(key);
  if (!fitting) {
    fitting = theme.questions[sport].filter((question) => {
      const { size, famous } = sizeOf(question);
      return size >= level.minPool && size <= level.maxPool && famous >= level.minFamous;
    });
    FITTING.set(key, fitting);
  }
  return fitting;
}

function rowOf(theme: Theme, football: Question, nba: Question): Category {
  return {
    id: `theme:${theme.id}:${football.id}:${nba.id}`,
    label: theme.label,
    axis: 'row',
    group: theme.id,
    hint: `Football: ${football.hint} NBA: ${nba.hint}`,
    explain: true,
    ask: { football, nba },
    parts: [...football.parts, ...nba.parts, ...(DECADE_THEMES.includes(theme.id) ? [DECADE] : [])],
    keys: [`${theme.id}:${football.id}`, `${theme.id}:${nba.id}`],
    matches: (a) => (a.sport === 'nba' ? nba : football).matches(a),
  };
}

/**
 * The first themed row for a level that the caller will take. The theme is
 * drawn before the questions: "Big club, big prize" has ten times as many
 * questions as "The prize", and drawing from one pile would show little else.
 *
 * `skip` and `ceiling` repeat what `accept` would check anyway. They are here
 * because they can be answered without building the row, and this runs for every
 * board of three weeks before the first one can be drawn.
 */
export function findThemedRow(
  level: Level,
  rng: Rng,
  limits: { skip: (theme: CategoryGroup) => boolean; ceiling: number },
  accept: (row: Category) => boolean,
): Category | undefined {
  for (const theme of shuffle(THEMES, rng)) {
    if (limits.skip(theme.id)) continue;
    const football = shuffle(questionsFor(theme, 'football', level), rng);
    const nba = shuffle(questionsFor(theme, 'nba', level), rng);
    for (const left of football) {
      for (const right of nba) {
        if (left.key !== right.key) continue;
        if (Math.min(sizeOf(left).size, sizeOf(right).size) >= limits.ceiling) continue;
        const row = rowOf(theme, left, right);
        if (accept(row)) return row;
      }
    }
  }
  return undefined;
}
