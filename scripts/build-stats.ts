/**
 * Builds src/data/stats.json: who answers each daily stat question, and the
 * number or year that makes them an answer.
 *
 * Run: npx vite-node scripts/build-stats.ts
 *
 * Every list is read from a Wikipedia table, never typed in. Names are matched
 * to the roster by article, not by spelling, so a namesake cannot slip in. An
 * answer who is not on the roster stops the build: a correct name the search
 * box cannot find would read as the game being wrong.
 *
 * Delete `.cache/wiki` to pick up new results.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ATHLETES } from '../src/data/rosters';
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
function person(text: string): string | null {
  const sort = /\{\{sort ?name\|([^{}]*)\}\}/i.exec(text);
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
];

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

async function main(): Promise<void> {
  const lists: Array<{ source: Source; asOf: string; found: Found[] }> = [];
  for (const source of SOURCES) {
    const { text, asOf } = await article(source.article);
    lists.push({ source, asOf, found: source.read(text) });
  }

  const people = JSON.parse(readFileSync('scripts/people.json', 'utf8')) as Record<string, string>;
  // Asked for in the same order as enrich-roster.ts, so both share one cache.
  const roster = await pagesByTitle(ATHLETES.map((a) => people[a.id] as string));
  const idOf = new Map<string, string>();
  for (const { id, sport } of ATHLETES) {
    const qid = roster.get(people[id] as string)?.qid;
    if (qid) idOf.set(`${sport} ${qid}`, id);
  }
  const pages = await pagesByTitle([...new Set(lists.flatMap((l) => l.found.map((f) => f.title)))]);

  const problems: string[] = [];
  const missing = new Map<string, string>();
  const out: Record<string, { source: string; asOf: string; answers: Record<string, string> }> = {};
  for (const { source, asOf, found } of lists) {
    const answers: Record<string, string> = {};
    const different = new Set<string>();
    for (const { title, note } of found) {
      const qid = pages.get(title)?.qid;
      different.add(qid ?? title);
      const id = qid ? idOf.get(`${source.sport} ${qid}`) : undefined;
      if (!id) missing.set(`${source.sport} | ${pages.get(title)?.title ?? `?? ${title}`}`, source.id);
      else if (!(id in answers)) {
        const times = found.filter((f) => pages.get(f.title)?.qid === qid).length;
        answers[id] = source.repeats === 'count' && times > 1 ? (times === 2 ? 'twice' : `${times} times`) : note;
      }
    }
    if (source.expect && different.size !== source.expect) {
      problems.push(`${source.id}: read ${different.size} people, the article says ${source.expect}`);
    }
    out[source.id] = { source: source.article, asOf, answers };
    console.log(`${source.id}: ${different.size} people, ${Object.keys(answers).length} on the roster (${asOf})`);
  }

  if (process.argv.includes('--show')) {
    for (const { source, found } of lists) {
      console.log(`\n${source.id}: ${found.map((f) => `${f.title} (${f.note})`).join(', ')}`);
    }
  }
  for (const [who, list] of [...missing].sort()) problems.push(`not on the roster: ${who}  [${list}]`);
  if (problems.length > 0) {
    console.log(`\nNothing written:\n  ${problems.join('\n  ')}`);
    process.exitCode = 1;
    return;
  }
  writeFileSync('src/data/stats.json', `${JSON.stringify(out, null, 1)}\n`);
}

await main();
