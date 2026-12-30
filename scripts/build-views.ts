/**
 * Fills in how often people look up the better known answers to each question, in
 * src/data/players.json. It is what "popular right now" means in the points.
 *
 * Run: npx vite-node scripts/build-views.ts [--missing]
 *
 * The number is the reads of the player's English Wikipedia article on a typical
 * day of the last sixty. The middle day rather than the average, so that one
 * big match or one obituary does not make somebody famous.
 *
 * Run it again every month or two to keep it current; it takes about half an
 * hour. With --missing it only asks about players without a number, for after a
 * change to the lists.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import stats from '../src/data/stats.json';
import { THEMES } from '../src/data/daily';
import { PLAYERS_OF } from '../src/data/players';
import { SPORTS } from '../src/data/sports';
import type { SportId } from '../src/data/types';
import { fameOf } from '../src/engine/fame';
import { getJson } from './wiki';

const DAYS = 60;
const BATCH = 50;
/**
 * How far down each list to ask, by lasting fame. The 200th best known pays
 * the most there is, so whoever is further down than this is a deep cut anyway.
 */
const KNOWN = 200;
const FILE = 'src/data/players.json';

interface Answer {
  continue?: Record<string, string>;
  query: {
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
    pages: Array<{ title: string; pageviews?: Record<string, number | null> }>;
  };
}

/** Reads on a typical day for each article. One nobody has read has 0. */
async function readsOf(titles: readonly string[]): Promise<Map<string, number>> {
  const reads = new Map<string, number>();
  const moved = new Map<string, string>();
  let next: Record<string, string> | undefined;
  do {
    const tail = next ? `&${new URLSearchParams(next)}` : '';
    const data = await getJson<Answer>(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageviews&pvipdays=${DAYS}` +
        `&titles=${encodeURIComponent(titles.join('|'))}${tail}`,
      { fresh: true },
    );
    for (const m of [...(data.query.normalized ?? []), ...(data.query.redirects ?? [])]) moved.set(m.from, m.to);
    for (const page of data.query.pages) {
      if (!page.pageviews) continue;
      const days = Object.values(page.pageviews).map((n) => n ?? 0).sort((a, b) => a - b);
      reads.set(page.title, days[Math.floor(days.length / 2)] ?? 0);
    }
    next = data.continue;
  } while (next);
  const follow = (title: string): string => {
    let at = title;
    for (let hops = 0; hops < 4 && moved.has(at); hops++) at = moved.get(at) as string;
    return at;
  };
  return new Map(titles.flatMap((title) => {
    const n = reads.get(follow(title));
    return n === undefined ? [] : [[title, n] as const];
  }));
}

const file = JSON.parse(readFileSync(FILE, 'utf8')) as Record<SportId, string[]>;
const articles = JSON.parse(readFileSync('scripts/players.json', 'utf8')) as Record<string, string>;

const wanted = SPORTS.flatMap(({ id: sport }) => {
  const fame = PLAYERS_OF[sport].map(fameOf);
  const places = new Set(THEMES.flatMap((t) =>
    [...((stats as Record<string, { who: number[] }>)[t[sport].id]?.who ?? [])]
      .sort((a, b) => (fame[b] as number) - (fame[a] as number))
      .slice(0, KNOWN)));
  return [...places].map((at) => {
    const player = PLAYERS_OF[sport][at] as (typeof PLAYERS_OF)[SportId][number];
    const title = articles[player.id];
    if (!title) throw new Error(`no article for ${player.id}`);
    return { sport, at, title, fame: fameOf(player), known: Boolean((file[sport][at] as string).split('|')[3]) };
  });
})
  .filter((w) => !process.argv.includes('--missing') || !w.known)
  // The best known first: theirs are the numbers that matter if it is cut short.
  .sort((a, b) => b.fame - a.fame);
console.log(`${wanted.length} players to ask about`);

const without: string[] = [];
for (let i = 0; i < wanted.length; i += BATCH) {
  const batch = wanted.slice(i, i + BATCH);
  const reads = await readsOf(batch.map((w) => w.title));
  for (const { sport, at, title } of batch) {
    const n = reads.get(title);
    if (n === undefined) without.push(title);
    const cells = (file[sport][at] as string).split('|');
    while (cells.length < 4) cells.push('');
    cells[3] = String(n ?? 0);
    file[sport][at] = cells.join('|');
  }
  if ((i / BATCH) % 4 === 0 || i + BATCH >= wanted.length) {
    console.log(`  ${Math.min(i + BATCH, wanted.length)}/${wanted.length}`);
    writeFileSync(FILE, `${JSON.stringify(file).replaceAll('","', '",\n"')}\n`);
  }
}
if (without.length > 0) console.log(`no numbers for ${without.length}: ${without.slice(0, 20).join(', ')}`);
