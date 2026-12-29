/**
 * Builds src/data/views.json: how often people look up each player who answers a
 * daily question. It is what "popular right now" means in the daily run's points.
 *
 * Run: npx vite-node scripts/build-views.ts
 *
 * The number is the reads of the player's English Wikipedia article on a typical
 * day of the last sixty. The middle day rather than the average, so that one
 * big match or one obituary does not make somebody famous.
 *
 * Delete `.cache/wiki` and run it again every month or two to keep it current.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import stats from '../src/data/stats.json';
import { getJson, pagesByTitle } from './wiki';

const DAYS = 60;

const people = JSON.parse(readFileSync('scripts/people.json', 'utf8')) as Record<string, string>;
const ids = [...new Set(Object.values(stats).flatMap((s) => Object.keys(s.answers)))].sort();
const unknown = ids.filter((id) => !people[id]);
if (unknown.length > 0) throw new Error(`not in people.json: ${unknown.join(', ')}`);

// Reads are counted against the article's own title, never a redirect to it.
const pages = await pagesByTitle(ids.map((id) => people[id] as string));
const titleOf = (id: string): string => {
  const page = pages.get(people[id] as string);
  if (!page) throw new Error(`${id}: no article called ${people[id]}`);
  return page.title;
};

interface Response {
  continue?: Record<string, string>;
  query: { pages: Array<{ title: string; pageviews?: Record<string, number | null> }> };
}

const daily = new Map<string, number[]>();
const titles = [...new Set(ids.map(titleOf))];
for (let i = 0; i < titles.length; i += 10) {
  const batch = encodeURIComponent(titles.slice(i, i + 10).join('|'));
  let next: Record<string, string> | undefined;
  do {
    const tail = next ? `&${new URLSearchParams(next)}` : '';
    const data = await getJson<Response>(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=pageviews&pvipdays=${DAYS}&titles=${batch}${tail}`,
    );
    for (const { title, pageviews } of data.query.pages) {
      if (!pageviews) continue;
      // The latest day or two are often not counted yet and come back null.
      daily.set(title, Object.values(pageviews).filter((n): n is number => n !== null).sort((a, b) => a - b));
    }
    next = data.continue;
  } while (next);
  console.log(`  views ${Math.min(i + 10, titles.length)}/${titles.length}`);
}

const views: Record<string, number> = {};
for (const id of ids) {
  const days = daily.get(titleOf(id)) ?? [];
  if (days.length < DAYS / 2) throw new Error(`${id}: only ${days.length} days of page views`);
  views[id] = days[Math.floor(days.length / 2)] as number;
}

const asOf = new Date().toISOString().slice(0, 10);
writeFileSync('src/data/views.json', `${JSON.stringify({ asOf, days: DAYS, views }, null, 1)}\n`, 'utf8');
console.log(`${ids.length} players`);
