/**
 * Builds the two files the game runs on:
 *
 *  - src/data/players.json: everybody the search box knows
 *  - src/data/stats.json: who answers each daily question, and the number or
 *    year that makes them an answer
 *
 * Run: npx vite-node scripts/build-stats.ts [--show] [--tables]
 *
 * --tables only reads the tables and prints them, which takes a minute.
 *
 * Every answer is read from a Wikipedia table or category, never typed in.
 * People are matched by their Wikidata id, not by spelling, so a namesake cannot
 * slip in, and every answer is put in players.json: a correct name the search
 * box cannot find would read as the game being wrong.
 *
 * Delete `.cache/wiki` to pick up new results and transfers. Run build-views.ts
 * afterwards.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ATHLETES } from '../src/data/rosters';
import { normalize, slugify } from '../src/util/text';
import { CLUB_SOURCES } from './career-sources';
import type { Person } from './pool';
import { bornIn, lookUp, membersBelow, membersOf, wellKnownFootballers } from './pool';
import { getJson, pagesByTitle } from './wiki';

interface Found {
  /** Article title. */
  title: string;
  /** What the table says about them: goals, points, a year. */
  note: string;
}

interface Source {
  id: string;
  sport: 'football' | 'nba';
  article: string;
  /** How many different people the article itself says there are, where it does. */
  expect?: number;
  /** Named in the article but not asked for, by article title. */
  leaveOut?: readonly string[];
  /** For people listed more than once: count the times, or keep the first and best. */
  repeats?: 'count' | 'best';
  read(text: string): Found[];
}

/** The text from one heading to the next of the same level. */
function section(text: string, heading: string): string {
  const lines = text.split('\n');
  const level = (/^=+/.exec(heading) as RegExpExecArray)[0].length;
  const start = lines.findIndex((l) => l.replace(/\s/g, '') === heading.replace(/\s/g, ''));
  if (start < 0) throw new Error(`no section ${heading}`);
  let end = lines.findIndex((l, i) => i > start && (/^=+/.exec(l)?.[0].length ?? 99) <= level);
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join('\n');
}

function clean(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[\s\S]*?<\/ref>/g, '');
}

const rowsOf = (text: string): string[] => clean(text).split(/\n\|-[^\n]*/);

/** The first person named in a piece of a table row, as an article title. */
function person(row: string): string | null {
  // Seasons and tournaments are links too: [[1973–74 in English football|1973–74]].
  const text = row.replace(/\[\[\d{4}[^\]]*\]\]/g, '');
  const sort = /\{\{sort ?name\|([^{}]*)\}\}/i.exec(text);
  if (sort && /nolink=1/.test(sort[1] as string)) return null;
  const link = /\[\[(?!File:)([^\]|]+)(?:\|[^\]]*)?\]\]/.exec(text);
  if (sort && (!link || sort.index < link.index)) {
    const parts = (sort[1] as string).split('|').map((p) => p.trim());
    const plain = parts.filter((p) => !p.includes('='));
    const dab = parts.find((p) => p.startsWith('dab='))?.slice(4);
    const name = `${plain[0] ?? ''} ${plain[1] ?? ''}`.trim();
    return plain[2] || (dab ? `${name} (${dab})` : name);
  }
  return link ? (link[1] as string).trim() : null;
}

const NAME_CELL = /sortname|data-sort-value="[^"]+"[^\n]*\[\[|scope="?row"?[^\n]*\[\[/i;

/** People in rows that pass, one entry per row; the note comes from the whole row. */
function read(text: string, note: (row: string) => string | null, nameCell: RegExp = NAME_CELL): Found[] {
  const out: Found[] = [];
  for (const row of rowsOf(text)) {
    const line = row.split('\n').find((l) => nameCell.test(l));
    const title = line ? person(line) : null;
    const says = title ? note(row) : null;
    if (title && says !== null) out.push({ title, note: says });
  }
  return out;
}

const YEAR = /\b(?:19|20)\d\d\b/;

/** NBA season templates name the year a season starts in unless told "end". */
function seasonEnd(row: string): string | null {
  const m = /\{\{nba ?y(?:ear)?\|(\d{4})([^}]*)\}\}/i.exec(row);
  return m ? String(Number(m[1]) + 1) : null;
}

/** A table that spans one year or tournament over several rows only names it once. */
function carried(find: (row: string) => string | null): (row: string) => string | null {
  let last: string | null = null;
  return (row) => (last = find(row) ?? last);
}

/** Everybody with a flag beside their name, for lists that put several people in one row. */
function flagged(row: string): string[] {
  return [...row.matchAll(/\{\{flag ?icon\|[^{}]*\}\}[\s']*\[\[([^\]|]+)/gi)].map((m) => (m[1] as string).trim());
}

/** The first person with a flag beside their name in each row. */
function readFlagged(text: string, note: (row: string) => string | null): Found[] {
  return rowsOf(text).flatMap((row) => {
    const says = note(row);
    // Only as far as the end of that cell: a repeated name is often not a link, and the next link is a club.
    const title = person(row.slice(row.search(/\{\{flag ?icon\|/i)).split(/\|\|(?![^{]*\}\})|\n\|/)[0] as string);
    return title && says !== null ? [{ title, note: says }] : [];
  });
}

/** Award tables name the winner in a sort template or, now and then, as a plain link. */
const WINNER = /sortname|scope="?row"?[^\n]*\[\[/;

const year = (row: string): string | null => YEAR.exec(row)?.[0] ?? null;

/** The year a season starts, wherever the row says "2019–20". */
const season = (row: string): string | null => /\b((?:19|20)\d\d)[–-]\d\d/.exec(row)?.[1] ?? null;

/**
 * Career leaders, best first, with their totals. Players level on a total share
 * one cell, so the next number along in their rows is something else, such as
 * games played. It gives itself away by going up, or by falling much too far.
 */
function leaders(text: string, amount: RegExp, nameCell: RegExp = /sortname/): Found[] {
  let last = Infinity;
  return read(text, (row) => {
    const after = row.slice(row.search(nameCell)).replace(/\{\{#expr[^{}]*\}\}/g, '');
    const n = Number(amount.exec(after)?.[1]?.replace(',', '') ?? NaN);
    if (n <= last && !(n < last * 0.6 && last !== Infinity)) last = n;
    return last === Infinity ? null : last.toLocaleString('en-US');
  }, nameCell);
}
const THOUSANDS = /(?:^|\|)\s*'*(\d{1,2},\d{3})'*\s*(?:\||$)/m;

const SOURCES: Source[] = [
  {
    id: 'pl100', sport: 'football', expect: 35,
    article: 'List of footballers with 100 or more Premier League goals',
    read: (t) => read(section(t, '== Players =='), carried((r) => /'''(\d{3})'''/.exec(r)?.[1] ?? null)),
  },
  {
    id: 'pts50', sport: 'nba', expect: 50,
    article: 'List of NBA career scoring leaders',
    read: (t) => read(section(t, '==Scoring leaders=='), (r) => /^\|\s*(\d\d,\d{3})\s*$/m.exec(r)?.[1] ?? null).slice(0, 50),
  },
  {
    id: 'wchat', sport: 'football', repeats: 'count',
    article: 'List of FIFA World Cup hat-tricks',
    read: (t) => {
      const year = carried((r) => /\[\[(\d{4}) FIFA World Cup\|/.exec(r)?.[1] ?? null);
      // Rows for the tournament name it in the same row as its first scorer.
      return read(section(t, '==List=='), year, /scope="?row"?[^\n]*\[\[/);
    },
  },
  {
    // The introduction says 38, but its own table of games names 40.
    id: 'pts60', sport: 'nba', expect: 40, repeats: 'best',
    article: 'List of NBA single-game scoring leaders',
    read: (t) => {
      // Rank and points both come before the name, and ties leave either out.
      const points = carried((r) => {
        const before = r.slice(0, r.indexOf('sortname')).split('\n').slice(0, -1);
        const cells = before.map((l) => /(?:^|\|)\s*(\d{2,3})(?:\]\])?\s*$/.exec(l)?.[1]).filter((c) => Number(c) >= 60);
        return cells.pop() ?? null;
      });
      return read(section(t, '== Single-game leaders =='), points, /sortname/);
    },
  },
  {
    id: 'wctop', sport: 'football', repeats: 'count',
    article: 'List of FIFA World Cup top goalscorers',
    read: (t) => {
      const year = carried((r) => /\[\[(\d{4}) FIFA World Cup\|/.exec(r)?.[1] ?? null);
      return read(section(t, '== Top goalscorers for each tournament =='), year, /^\|\s*data-sort-value="[^"]+"[^\n]*\[\[/);
    },
  },
  {
    id: 'scoring', sport: 'nba', repeats: 'count',
    article: 'List of NBA annual scoring leaders',
    read: (t) => read(section(t, '== Annual leaders =='), seasonEnd, /sortname/),
  },
  {
    id: 'bdo', sport: 'football',
    article: "Ballon d'Or",
    read: (t) => {
      const wins = section(t, '=== Wins by player ===');
      return read(wins, (r) => {
        const wins = /^\|\s*(\d) \((.*)\)/m.exec(r.split('\n').find((l) => /^\|/.test(l)) ?? '');
        if (!wins) return null;
        return wins[1] === '1' ? (YEAR.exec(wins[2] as string)?.[0] ?? null) : wins[1] === '2' ? 'twice' : `${wins[1]} times`;
      }, /scope="row"/);
    },
  },
  {
    id: 'mvp', sport: 'nba', repeats: 'count',
    article: 'NBA Most Valuable Player',
    read: (t) => read(section(t, '== Winners =='), seasonEnd, /sortname/),
  },
  {
    id: 'cl2', sport: 'football', expect: 27,
    article: 'List of footballers who won the UEFA Champions League with more than one club',
    read: (t) =>
      read(section(t, '==Players=='), (r) => {
        const clubs = r.split('\n').filter((l) => l.includes('[[')).pop() as string;
        return [...clubs.matchAll(/\[\[(?:[^\]|]*\|)?([^\]|]+)\]\]/g)].map((m) => m[1]).join(', ');
      }),
  },
  {
    id: 'rings3', sport: 'nba', expect: 84,
    article: 'List of NBA players with most championships',
    read: (t) => {
      const count = carried((r) => /'''(\d+)'''/.exec(r)?.[1] ?? null);
      return read(section(t, '==List=='), count, /sortname|^\|\s*align="left"[^|]*\|\s*\[\[/);
    },
  },
  {
    id: 'fee100', sport: 'football',
    article: 'List of most expensive association football transfers',
    read: (t) =>
      read(section(t, '==Highest transfer records in association football=='), (r) => {
        const fee = /^\|\s*(\d{2,3}(?:\.\d+)?)\s*(?:\{\{|$)/m.exec(r)?.[1];
        return fee && Number(fee) >= 100 ? `€${Math.round(Number(fee))}m` : null;
      }, /sortname/),
  },
  {
    id: 'pick1', sport: 'nba',
    article: 'List of first overall NBA draft picks',
    read: (t) => read(section(t, '==List of first overall picks=='), (r) => YEAR.exec(r)?.[0] ?? null, /sortname/),
  },
  {
    id: 'golden', sport: 'football',
    article: 'Golden Boy (award)',
    read: (t) => read(section(t, '==Winners=='), (r) => YEAR.exec(r)?.[0] ?? null, /scope=row/),
  },
  {
    id: 'roy', sport: 'nba',
    article: 'NBA Rookie of the Year',
    read: (t) => {
      const year = carried(seasonEnd);
      return read(section(t, '== Winners =='), year, /sortname/);
    },
  },
  {
    id: 'wcfinal', sport: 'football',
    article: 'List of FIFA World Cup final goalscorers',
    read: (t) => {
      const when = carried((r) => /\[\[(\d{4}) FIFA World Cup final\|/i.exec(r)?.[1] ?? null);
      // 1950 had no final, and the article counts the match that decided it.
      const list = section(t, '== FIFA World Cup Final goalscorers ==').replace(/\[\[[^\]|]*\(1950 FIFA World Cup\)\|[^\]]*\]\][^|]*(?:\|[^|]+){2}\}\}/, '[[1950 FIFA World Cup final|1950]]');
      return rowsOf(list).flatMap((row) => {
        const note = when(row);
        // The name comes right after the year, and is only a link the first time.
        const title = /^\|\s*(?:[^\n]*?World Cup final\|[^\n]*?\|\|)?\s*'*\[\[([^\]|]+)/im.exec(row.trim())?.[1];
        return title && note ? [{ title: title.trim(), note }] : [];
      });
    },
  },
  {
    id: 'fmvp', sport: 'nba', repeats: 'count',
    article: 'NBA Finals Most Valuable Player',
    read: (t) => read(section(t, '== Winners =='), carried(year), WINNER),
  },
  {
    id: 'gotm', sport: 'football', repeats: 'count',
    article: 'Premier League Goal of the Month',
    read: (t) => read(section(t, '== Winners =='), carried(season), /sortname/),
  },
  {
    id: 'dunk', sport: 'nba', repeats: 'count',
    article: 'Slam Dunk Contest',
    read: (t) => readFlagged(section(t, '== Slam Dunk Contest champions =='), (r) => /\[\[(\d{4}) NBA All-Star Game/.exec(r)?.[1] ?? null),
  },
  {
    id: 'fifa100', sport: 'football', expect: 123,
    article: 'FIFA 100',
    // The two women on the list. The rest of the football roster is the men's game.
    leaveOut: ['Michelle Akers', 'Mia Hamm'],
    read: (t) => read(section(t, '== Players =='), () => '2004', /^\|\s*'*\[\[(?!File:|Forward|Midfielder|Defender|Goalkeeper)/),
  },
  {
    id: 'nba75', sport: 'nba', expect: 76,
    article: 'NBA 75th Anniversary Team',
    read: (t) => read(section(t, '=== List ==='), () => '2021', /sortname/),
  },
  {
    id: 'fifpro', sport: 'football', repeats: 'count',
    article: 'FIFPRO World 11',
    read: (t) =>
      rowsOf(section(section(t, "== FIFPRO Men's World 11 =="), '=== Winners ===')).flatMap((row) =>
        flagged(row).map((title) => ({ title, note: year(row) ?? '' }))),
  },
  {
    id: 'allnba', sport: 'nba', repeats: 'count',
    article: 'All-NBA Team',
    read: (t) =>
      ['=== 1988–89 to 2022–23 ===', '=== 2023–24 to present ==='].flatMap((heading) =>
        readFlagged(section(t, heading), carried(seasonEnd)).filter((f) => Number(f.note) >= 2005)),
  },
  {
    id: 'pfa', sport: 'football', expect: 45, repeats: 'count',
    article: "PFA Players' Player of the Year",
    read: (t) => read(section(t, '== Winners ==').split(/===\s*By country/)[0] as string, season, /sortname|in English football/),
  },
  {
    id: 'mip', sport: 'nba',
    article: 'NBA Most Improved Player',
    read: (t) => read(section(t, '== Winners =='), carried(seasonEnd), WINNER),
  },
  {
    id: 'wc4', sport: 'football',
    article: 'List of players who have appeared in the most FIFA World Cups',
    read: (t) => read(section(t, '== Tournaments =='), (r) => String((r.match(/\b(?:19|20)\d\d\b(?=\)?(?:,|\s*\|))/g) ?? []).length), /sortname/),
  },
  {
    id: 'old40', sport: 'nba',
    article: 'List of oldest and youngest NBA players',
    read: (t) =>
      read(section(section(t, '== Oldest players =='), '=== All-time ==='), (r) => {
        // Birthday, then the last game, which an active player has not had yet.
        const dates = /\{\{ayd\|([\d|]+)\}\}/.exec(r)?.[1]?.split('|').map(Number);
        if (!dates) return null;
        const now = new Date();
        const [y = 0, m = 0, d = 0, y2 = now.getFullYear(), m2 = now.getMonth() + 1, d2 = now.getDate()] = dates;
        const years = y2 - y - (m2 < m || (m2 === m && d2 < d) ? 1 : 0);
        return years >= 40 ? String(years) : null;
      }, /sortname/),
  },
  {
    // The introduction says 47, but 53 awards with five double winners is 48.
    id: 'pfay', sport: 'football', expect: 48, repeats: 'count',
    article: 'PFA Young Player of the Year',
    read: (t) => read(section(t, '== Winners ==').split(/==\s*Breakdown/)[0] as string, season, /sortname|in English football/),
  },
  {
    id: 'hs', sport: 'nba',
    article: 'NBA high school draftees',
    read: (t) => read(section(t, '== List =='), carried((r) => /\[\[(\d{4}) NBA draft/i.exec(r)?.[1] ?? null), /sortname/),
  },
  {
    // The introduction says 124, but it lags the table: 173 hat-tricks to the table's 177.
    id: 'clhat', sport: 'football', expect: 128, repeats: 'count',
    article: 'List of UEFA Champions League hat-tricks',
    read: (t) => read(section(t, '== Hat-tricks =='), carried((r) => /\{\{dts\|[^{}]*?(\d{4})/.exec(r)?.[1] ?? null), /scope="row" data/),
  },
  {
    id: 'td', sport: 'nba',
    article: 'List of NBA career triple-double leaders',
    read: (t) => leaders(section(t, '== Triple-double leaders =='), /\|\s*(\d{2,3})\s*(?:\||$)/m, /sortname|bgcolor="[^"]+"\s*\|\s*\[\[/),
  },
  {
    id: 'cltop', sport: 'football',
    article: 'List of UEFA Champions League top scorers',
    read: (t) => read(section(t, '== All-time top scorers =='), (r) => /^\|\s*'*(\d{2,3})'*\s*$/m.exec(r.slice(r.indexOf('scope="row"')))?.[1] ?? null, /scope="row"/),
  },
  {
    id: 'potop', sport: 'nba', expect: 25,
    article: 'List of NBA career playoff scoring leaders',
    read: (t) => leaders(section(t, '== Scoring leaders =='), THOUSANDS),
  },
  {
    id: 'shoe', sport: 'football', repeats: 'count',
    article: 'European Golden Shoe',
    read: (t) => readFlagged(section(t, '== Winners ==').split('=== Multiple winners')[0] as string, carried(season)),
  },
  {
    id: 'threes', sport: 'nba', expect: 50,
    article: 'List of NBA career 3-point scoring leaders',
    read: (t) => leaders(section(t, '== List of 3-point scoring leaders =='), THOUSANDS),
  },
  {
    id: 'plboot', sport: 'football', repeats: 'count',
    article: 'Premier League Golden Boot',
    read: (t) => read(section(t, '== Winners =='), carried(season), WINNER),
  },
  {
    id: 'contest3', sport: 'nba', repeats: 'count',
    article: 'Three-Point Contest',
    read: (t) => readFlagged(section(t, '== Winners =='), (r) => /\[\[(\d{4}) NBA All-Star Game/.exec(r)?.[1] ?? null),
  },
  {
    id: 'record', sport: 'football',
    article: 'List of most expensive association football transfers',
    read: (t) =>
      readFlagged(section(t, '=== Historical progression ==='), (r) => /^\|\s*(\d{4})\b/m.exec(r)?.[1] ?? null)
        .filter((f) => Number(f.note) >= 1960),
  },
  {
    id: 'paid', sport: 'nba', repeats: 'count',
    article: 'List of highest-paid NBA players by season',
    read: (t) =>
      [...t.matchAll(/^===\s*(\d{4})–(\d{4})\s*===$/gm)].flatMap(([heading, , end]) =>
        read(section(t, heading), (r) => (/\$\d|\[\[[^\n]*\[\[/.test(r) ? (end as string) : null), /^\|[^\n]*\[\[/)),
  },
  {
    id: 'apps1000', sport: 'football',
    article: "List of men's footballers with 1,000 or more official appearances",
    read: (t) =>
      rowsOf(section(t, '== Ranking ==')).flatMap((row) => {
        const name = /align="left"\s*\|\s*\{\{#invoke:flag\|icon\|[^{}]*\}\}\s*'*\[\[([^\]|]+)/.exec(row.replace(/\n\| align="left" \|[\s\S]*/, ''))?.[1];
        const apps = /\|\s*'*(1,\d{3})\+?'*\s*$/m.exec(row)?.[1];
        return name && apps ? [{ title: name.trim(), note: apps }] : [];
      }),
  },
  {
    id: 'games50', sport: 'nba', expect: 50,
    article: 'List of NBA career games played leaders',
    read: (t) => leaders(section(t, '== Games played leaders =='), THOUSANDS),
  },
  {
    id: 'ppots', sport: 'football', repeats: 'count',
    article: 'Premier League Player of the Season',
    read: (t) => read(section(t, '== Winners =='), carried(season), WINNER),
  },
  {
    id: 'asmvp', sport: 'nba', repeats: 'count',
    article: 'NBA All-Star Game Most Valuable Player',
    read: (t) => read(section(t, '== Winners =='), carried((r) => /\[\[(\d{4}) NBA All-Star/.exec(r)?.[1] ?? null), WINNER),
  },
  {
    id: 'oneclub', sport: 'football',
    article: 'List of one-club men in association football',
    read: (t) => ['==Retired players==', '==Active players=='].flatMap((h) => read(section(t, h), () => '', /sortname/)),
  },
  {
    id: 'oneteam', sport: 'nba',
    article: 'List of NBA players who have spent their entire career with one franchise',
    read: (t) => read(section(t, '==All-time list=='), () => '', /sortname/),
  },
  {
    id: 'intl50', sport: 'football',
    article: "List of men's footballers with 50 or more international goals",
    read: (t) => {
      // Goals are the first two or three figures left once the notes, flags and names are gone.
      const goals = carried((r) => {
        let plain = r.slice(r.search(/sort ?name/i));
        plain = plain.slice(plain.indexOf('}}') + 2);
        for (let was = ''; was !== plain;) [was, plain] = [plain, plain.replace(/\{\{[^{}]*\}\}/g, '')];
        return /\|\s*'*(\d{2,3})'*\s*(?:\||\n|$)/.exec(plain.replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1'))?.[1] ?? null;
      });
      return read(section(t, '== By player =='), goals, /sort ?name/i);
    },
  },
  {
    id: 'reb50', sport: 'nba', expect: 50,
    article: 'List of NBA career rebounding leaders',
    read: (t) => leaders(section(t, '==Rebounding leaders=='), THOUSANDS),
  },
  {
    id: 'plhat', sport: 'football', repeats: 'count',
    article: 'List of Premier League hat-tricks',
    read: (t) => read(section(t, '==Hat-tricks=='), carried((r) => /\{\{dts\|[^{}]*?((?:19|20)\d\d)/.exec(r)?.[1] ?? null), /sortname/),
  },
  {
    id: 'ast50', sport: 'nba', expect: 50,
    article: 'List of NBA career assists leaders',
    read: (t) => leaders(section(t, '==Assist leaders=='), THOUSANDS),
  },
];

type People = Set<string>;
const both = (a: People, b: People): People => new Set([...a].filter((q) => b.has(q)));
/**
 * In a club's category for their years in its academy, without a match for the
 * first team. Found by reading the clubs in the infobox of everybody well known.
 */
const ACADEMY_ONLY: Record<string, string[]> = {
  bar: ['Takefusa Kubo', 'Mauro Icardi', 'André Onana', 'Xavi Simons'],
  mci: ['Ryan Giggs', 'Jadon Sancho', 'Loris Karius', 'Jeremie Frimpong', 'Wayne Hennessey'],
  psg: ['Patrice Evra', 'Abou Diaby', 'Steven Nzonzi', 'Yacine Brahimi'],
  ars: ['Jonjo Shelvey', 'Jay Bothroyd', 'Hal Robson-Kanu', 'Donyell Malen'],
  che: ['Declan Rice'],
  bay: ['Kenan Yıldız'],
  mil: ['Enzo Maresca'],
};
/** Everybody who played for a club, from the men's categories. */
const club = async (id: string): Promise<People> => {
  const all = await membersOf(...(CLUB_SOURCES[id] as string[]).filter((c) => !/W\.F\.C|Women|women|Femen|Fémin|Femení/.test(c)));
  for (const page of (await pagesByTitle(ACADEMY_ONLY[id] ?? [])).values()) if (page.qid) all.delete(page.qid);
  return all;
};
/** Everybody who played for at least two of these clubs. */
async function twoOf(...ids: string[]): Promise<People> {
  const once = new Set<string>();
  const twice = new Set<string>();
  for (const id of ids) for (const q of await club(id)) (once.has(q) ? twice : once).add(q);
  return twice;
}

interface Group {
  id: string;
  sport: 'football' | 'nba';
  /** Where it comes from, for the record. */
  from: string;
  who(): Promise<People>;
  /** For a category that is not only for players: leave out whoever Wikidata does not call one. */
  playersOnly?: true;
}

const clubGroup = (id: string, sport: Group['sport']): Group => ({
  id: `at-${id}`, sport, from: `Category: ${(CLUB_SOURCES[id] as string[])[0]}`, who: () => club(id),
});

/** Everybody who has played in the NBA, by the categories of its teams, folded ones included. */
const inTheNba = () => membersBelow('NBA players by team', 2);
const inThePremierLeague = () => membersOf('Premier League players');

/** Questions answered by belonging to a category, or to two of several. */
const GROUPS: Group[] = [
  ...['rma', 'bar', 'mun', 'liv', 'ars', 'che', 'mci', 'bay', 'psg', 'mil'].map((id) => clubGroup(id, 'football')),
  ...['lal', 'gsw', 'chi', 'bos', 'nyk', 'mia', 'cle', 'sas', 'bkn', 'phi'].map((id) => clubGroup(id, 'nba')),
  { id: 'giants2', sport: 'football', from: 'Categories: players of Real Madrid CF, FC Barcelona, FC Bayern Munich, Paris Saint-Germain FC, AC Milan', who: () => twoOf('rma', 'bar', 'bay', 'psg', 'mil') },
  { id: 'old2', sport: 'nba', from: 'Categories: players of the Los Angeles Lakers, Boston Celtics, Chicago Bulls, New York Knicks', who: () => twoOf('lal', 'bos', 'chi', 'nyk') },
  { id: 'england2', sport: 'football', from: 'Categories: players of Manchester United, Liverpool, Arsenal, Chelsea, Manchester City', who: () => twoOf('mun', 'liv', 'ars', 'che', 'mci') },
  { id: 'champs2', sport: 'nba', from: 'Categories: players of the Golden State Warriors, Miami Heat, Cleveland Cavaliers, San Antonio Spurs', who: () => twoOf('gsw', 'mia', 'cle', 'sas') },
  { id: 'plboss', sport: 'football', from: 'Category: Premier League managers', who: () => membersOf('Premier League managers'), playersOnly: true },
  { id: 'nbaboss', sport: 'nba', from: 'Category: NBA head coaches by team', who: async () => both(await membersBelow('NBA head coaches by team', 1), await inTheNba()) },
  { id: 'wcwin', sport: 'football', from: 'Category: FIFA World Cup–winning players', who: () => membersOf('FIFA World Cup–winning players') },
  { id: 'gold', sport: 'nba', from: 'Category: Olympic gold medalists for the United States in basketball', who: async () => both(await membersOf('Olympic gold medalists for the United States in basketball'), await inTheNba()) },
  { id: 'clwin', sport: 'football', from: 'Category: UEFA Champions League–winning players', who: () => membersOf('UEFA Champions League–winning players') },
  { id: 'allstar', sport: 'nba', from: 'Category: NBA All-Stars', who: () => membersOf('NBA All-Stars') },
  { id: 'enghof', sport: 'football', from: 'Category: English Football Hall of Fame inductees', who: () => membersOf('English Football Hall of Fame inductees'), playersOnly: true },
  { id: 'hof', sport: 'nba', from: 'Category: Naismith Memorial Basketball Hall of Fame inductees', who: async () => both(await membersOf('Naismith Memorial Basketball Hall of Fame inductees'), await inTheNba()) },
  { id: 'eurowin', sport: 'football', from: 'Category: UEFA European Championship–winning players', who: () => membersOf('UEFA European Championship–winning players') },
  { id: 'fromeurope', sport: 'nba', from: 'Wikidata place of birth', who: async () => bornIn('europe', await inTheNba()) },
  { id: 'plafrica', sport: 'football', from: 'Category: Premier League players, Wikidata place of birth', who: async () => bornIn('africa', await inThePremierLeague()) },
  { id: 'fromafrica', sport: 'nba', from: 'Wikidata place of birth', who: async () => bornIn('africa', await inTheNba()) },
];

/** Footballers with this many Wikipedias are in the search box whether or not they answer anything. */
const WELL_KNOWN = 25;
/** Footballers according to Wikidata, but nobody would look for them here. */
const NOT_REALLY = [
  'Albert Camus', 'Niels Bohr', 'Sean Connery', 'Viktor Orbán', 'Julio Iglesias', 'Boyko Borisov', 'Edvard Beneš', 'Terry Crews',
  'Jo Nesbø', 'O. J. Simpson', 'Carl Weathers', 'Olli Rehn', 'Sepp Blatter', 'Gianni Infantino', 'Stanley Rous', 'Szymon Marciniak',
];
/** Nobody will type a reserve from 1905. Older players need this many Wikipedias, unless a table names them. */
const MODERN = 1950;
const OLD_LANGUAGES = 8;

interface Revision { timestamp: string; slots: { main: { content: string } } }

async function article(title: string): Promise<{ text: string; asOf: string }> {
  const data = await getJson<{ query: { pages: Array<{ missing?: boolean; revisions?: Revision[] }> } }>(
    'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1' +
      `&prop=revisions&rvprop=content|timestamp&rvslots=main&titles=${encodeURIComponent(title)}`,
  );
  const revision = data.query.pages[0]?.revisions?.[0];
  if (!revision) throw new Error(`no article ${title}`);
  return { text: revision.slots.main.content, asOf: revision.timestamp.slice(0, 10) };
}

/** Where each player's Wikipedia article is, for the scripts. Also keeps ids the same from one run to the next. */
const ARTICLES = 'scripts/players.json';
const OUT = 'src/data/players.json';
const SPORTS = ['football', 'nba'] as const;

/** "Ronaldo (Brazilian footballer)" is Ronaldo. */
const nameIn = (title: string): string => title.replace(/\s*\([^)]*\)$/, '');

async function main(): Promise<void> {
  const problems: string[] = [];
  const lists: Array<{ source: Source; asOf: string; found: Found[] }> = [];
  for (const source of SOURCES) {
    const { text, asOf } = await article(source.article);
    lists.push({ source, asOf, found: source.read(text).filter((f) => !source.leaveOut?.includes(f.title)) });
  }
  if (process.argv.includes('--tables')) {
    for (const { source, found } of lists) console.log(`\n${source.id} (${found.length}): ${found.map((f) => `${f.title} (${f.note})`).join(', ')}`);
    return;
  }
  const groups: Array<{ group: Group; who: People }> = [];
  for (const group of GROUPS) groups.push({ group, who: await group.who() });

  const curated = JSON.parse(readFileSync('scripts/people.json', 'utf8')) as Record<string, string>;
  // Asked for in the same order as enrich-roster.ts, so both share one cache.
  const roster = await pagesByTitle(ATHLETES.map((a) => curated[a.id] as string));
  const pages = await pagesByTitle([...new Set(lists.flatMap((l) => l.found.map((f) => f.title)))]);

  /* ---- everybody the search box should know ---- */

  const ours = new Map<string, (typeof ATHLETES)[number]>();
  for (const a of ATHLETES) {
    const qid = roster.get(curated[a.id] as string)?.qid;
    if (qid) ours.set(`${a.sport} ${qid}`, a);
    else problems.push(`no Wikidata item for ${a.id}`);
  }
  const tabled = (sport: string) =>
    new Set(lists.filter((l) => l.source.sport === sport).flatMap((l) => l.found.map((f) => pages.get(f.title)?.qid ?? '')).filter(Boolean));
  const grouped = (sport: string) => new Set(groups.filter((g) => g.group.sport === sport).flatMap((g) => [...g.who]));
  const wide = {
    football: new Set([...(await wellKnownFootballers(WELL_KNOWN)), ...(await inThePremierLeague())]),
    nba: await inTheNba(),
  };
  const allStars = groups.find((g) => g.group.id === 'allstar')?.who as People;

  const before = existsSync(ARTICLES) ? (JSON.parse(readFileSync(ARTICLES, 'utf8')) as Record<string, string>) : {};
  const idBefore = new Map(Object.entries(before).map(([id, title]) => [`${id.split(':')[0]} ${title}`, id]));
  const readsBefore = new Map<string, number>();
  if (existsSync(OUT)) {
    for (const [sport, rows] of Object.entries(JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, string[]>)) {
      for (const row of rows) {
        const [name = '', , , reads = '', , slug = ''] = row.split('|');
        readsBefore.set(`${sport}:${slug || slugify(name)}`, Number(reads));
      }
    }
  }

  const articles: Record<string, string> = {};
  const file: Record<string, string[]> = {};
  /** "sport qid" to where the player stands in the file. */
  const at = new Map<string, number>();
  const notPlayers = new Set<string>();
  for (const sport of SPORTS) {
    const fromTables = tabled(sport);
    const mine = new Set([...ours.keys()].filter((k) => k.startsWith(sport)).map((k) => k.split(' ')[1] as string));
    const people = await lookUp(sport, [...wide[sport], ...fromTables, ...grouped(sport), ...mine]);
    // The roster was checked by hand, so Wikidata not calling somebody a footballer does not drop them.
    for (const q of mine) {
      const a = ours.get(`${sport} ${q}`) as (typeof ATHLETES)[number];
      if (!people.has(q)) people.set(q, { qid: q, title: curated[a.id] as string, languages: a.wikipediaLanguages ?? 1, plays: true, ...(a.birthYear ? { born: a.birthYear } : {}) });
    }
    for (const q of fromTables) if (!people.has(q)) console.log(`  not a man: ${[...pages.values()].find((p) => p.qid === q)?.title}`);

    const keep = [...people.values()].filter((p) => !NOT_REALLY.includes(p.title)).filter((p) =>
      mine.has(p.qid) || fromTables.has(p.qid) || (p.born ?? 0) >= MODERN || p.languages >= OLD_LANGUAGES);
    for (const p of keep) if (!p.plays) notPlayers.add(p.qid);
    const taken = new Set<string>();
    const idFor = (p: Person): string => {
      const known = ours.get(`${sport} ${p.qid}`)?.id ?? idBefore.get(`${sport} ${p.title}`);
      if (known && !taken.has(known)) return known;
      const plain = `${sport}:${slugify(nameIn(p.title))}`;
      return [plain, `${plain}-${p.born ?? 'x'}`, `${plain}-${p.qid.toLowerCase()}`].find((id) => !taken.has(id)) as string;
    };
    // Those with an id already choose first, then the best known.
    const first = (p: Person) => (ours.has(`${sport} ${p.qid}`) ? 0 : idBefore.has(`${sport} ${p.title}`) ? 1 : 2);
    const rows = keep.sort((a, b) => first(a) - first(b) || b.languages - a.languages || (a.qid < b.qid ? -1 : 1)).map((p) => {
      const id = idFor(p);
      taken.add(id);
      articles[id] = p.title;
      const by = ours.get(`${sport} ${p.qid}`);
      // The article's spelling, accents and all, where it is the name the roster uses.
      const title = nameIn(p.title);
      const name = by && normalize(by.name) !== normalize(title) ? by.name : title;
      const other = [...new Set([title, by?.name ?? '', ...(by?.aliases ?? [])])].filter((n) => n && normalize(n) !== normalize(name));
      const slug = id.slice(sport.length + 1);
      const cells = [name, p.languages, p.born ?? '', readsBefore.get(id) || '', other.join(';'), slug === slugify(name) ? '' : slug, sport === 'nba' && allStars.has(p.qid) ? 'A' : ''];
      return { id, qid: p.qid, row: cells.join('|').replace(/\|+$/, '') };
    });
    rows.sort((a, b) => (a.id < b.id ? -1 : 1));
    rows.forEach(({ qid }, i) => at.set(`${sport} ${qid}`, i));
    file[sport] = rows.map((r) => r.row);
    console.log(`${sport}: ${rows.length} players`);
  }

  /* ---- who answers what ---- */

  const out: Record<string, { source: string; asOf: string; who: number[]; notes?: string[] }> = {};
  for (const { source, asOf, found } of lists) {
    const answers = new Map<number, string>();
    const different = new Set<string>();
    for (const { title, note } of found) {
      const qid = pages.get(title)?.qid;
      different.add(qid ?? title);
      const place = qid ? at.get(`${source.sport} ${qid}`) : undefined;
      // One-club men are often from leagues nobody follows; the rest must all be there.
      if (place === undefined) {
        if (source.id !== 'oneclub') problems.push(`${source.id}: cannot place ${title}`);
      } else if (!answers.has(place)) {
        const times = found.filter((f) => pages.get(f.title)?.qid === qid).length;
        answers.set(place, source.repeats === 'count' && times > 1 ? (times === 2 ? 'twice' : `${times} times`) : note);
      }
    }
    if (source.expect && different.size !== source.expect) {
      problems.push(`${source.id}: read ${different.size} people, the article says ${source.expect}`);
    }
    const who = [...answers.keys()].sort((a, b) => a - b);
    const notes = who.map((i) => answers.get(i) as string);
    out[source.id] = { source: source.article, asOf, who, ...(notes.some(Boolean) ? { notes } : {}) };
    console.log(`${source.id}: ${different.size} people, ${who.length} in the game (${asOf})`);
  }
  const today = new Date().toISOString().slice(0, 10);
  for (const { group, who } of groups) {
    const left = [...who].filter((q) => !group.playersOnly || !notPlayers.has(q));
    const places = left.map((q) => at.get(`${group.sport} ${q}`)).filter((i): i is number => i !== undefined).sort((a, b) => a - b);
    out[group.id] = { source: group.from, asOf: today, who: places };
    console.log(`${group.id}: ${who.size} people, ${places.length} in the game`);
  }

  if (process.argv.includes('--show')) {
    for (const { source, found } of lists) {
      console.log(`\n${source.id}: ${found.map((f) => `${f.title} (${f.note})`).join(', ')}`);
    }
  }
  if (problems.length > 0) {
    console.log(`\nNothing written:\n  ${problems.join('\n  ')}`);
    process.exitCode = 1;
    return;
  }
  writeFileSync(OUT, `${JSON.stringify(file, null, 0).replaceAll('","', '",\n"')}\n`);
  writeFileSync('src/data/stats.json', `{\n${Object.entries(out).map(([id, v]) => `"${id}":${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  writeFileSync(ARTICLES, `${JSON.stringify(articles, null, 1)}\n`);
}

await main();
