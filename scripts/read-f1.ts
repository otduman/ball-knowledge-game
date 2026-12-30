/** Who answers the F1 questions. Most come from one table: every driver there has been, with their numbers. */
import { membersOf } from './pool';
import type { Found, Group, People, Source } from './tables';
import { article, both, clean, person, rowsOf, section } from './tables';
import { pagesByTitle, sparql } from './wiki';

const DRIVERS = 'List of Formula One drivers';

interface Driver {
  title: string;
  /** The country on the licence. */
  country: string;
  seasons: number[];
  titles: number;
  starts: number;
  poles: number;
  wins: number;
  podiums: number;
  fastest: number;
}

/** Drivers of today have their numbers kept in a template, so that every page agrees. */
const today = new Map<string, string>();
for (const [, code, numbers] of (await article('Template:F1stat')).text.matchAll(/^ \| ([A-Z]{3}) = \{\{[^\n]*\n([\s\S]*?)^\}\}/gm)) {
  for (const [, what, n] of (numbers as string).matchAll(/\|\s*(\w+)\s*=\s*([\d.]+)/g)) today.set(`${code}|${what}`, n as string);
}

function readDrivers(text: string): Driver[] {
  const table = section(text, '==Drivers{{sticky header}}==').split('!scope=col|Driver name')[1] as string;
  return rowsOf(table).slice(1).flatMap((row) => {
    const cells = row.trim().split('\n');
    const title = person(cells[0] ?? '');
    if (!title || cells.length < 10) return [];
    const number = (at: number) => {
      const cell = (cells[at] ?? '').replace(/\{\{F1stat\|([A-Z]{3})\|(\w+)\}\}/i, (_, code, what) => today.get(`${code}|${what}`) ?? '?');
      const n = /^\|+\s*(?:\{\{(?:sort|nts)\|)?(\d+)/i.exec(cell)?.[1];
      if (n === undefined) throw new Error(`${title}: no number in ${cell}`);
      return Number(n);
    };
    const seasons = [...(cells[2] as string).matchAll(/\{\{F1\|(\d{4})\}\}(?:–\{\{F1\|(\d{4})\}\})?/gi)].flatMap(([, from, to]) =>
      Array.from({ length: Number(to ?? from) - Number(from) + 1 }, (_, i) => Number(from) + i));
    const country = /\{\{flagu\|([^|}]+)/i.exec(cells[1] as string)?.[1]?.trim() ?? 'Russia';
    return [{ title, country, seasons, titles: number(3), starts: number(5), poles: number(6), wins: number(7), podiums: number(8), fastest: number(9) }];
  });
}

/** A question about those who raced, by their row in the table. The note says how many. */
const drivers = (id: string, is: (d: Driver) => boolean, note: (d: Driver) => string | number = () => ''): Source => ({
  id, sport: 'f1', article: DRIVERS,
  read: (text) => readDrivers(text).filter((d) => d.starts > 0 && is(d)).map((d) => ({ title: d.title, note: String(note(d)) })),
});
const racedIn = (id: string, from: number, to: number) => drivers(id, (d) => d.seasons.some((year) => year >= from && year <= to));

/** Winners of one Grand Prix since it was part of the world championship. */
const winnersOf = (id: string, name: string, heading: string): Source => ({
  id, sport: 'f1', article: name,
  read: (text) => {
    const wins = new Map<string, number>();
    for (const row of rowsOf(section(text, heading))) {
      const year = /\[\[(\d{4}) Formula One season|\{\{F1\|(\d{4})\}\}/i.exec(row);
      // Races run in the championship years but not for it are on pink.
      if (!year || Number(year[1] ?? year[2]) < 1950) continue;
      // Two drivers shared the winning car in 1957.
      for (const [, title] of clean(row).matchAll(/\{\{flag ?icon\|[^{}]*\}\}[\s']*\[\[([^\]|]+)/gi)) {
        if (title && !/Grand Prix|Circuit|Silverstone|Brands|Aintree|Monza|Imola/.test(title)) wins.set(title.trim(), (wins.get(title.trim()) ?? 0) + 1);
      }
    }
    return [...wins].map(([title, n]): Found => ({ title, note: String(n) }));
  },
});

export const F1_SOURCES: Source[] = [
  drivers('f1win10', (d) => d.wins >= 10, (d) => d.wins),
  drivers('f1champ', (d) => d.titles > 0, (d) => d.titles),
  drivers('f1win', (d) => d.wins > 0, (d) => d.wins),
  drivers('f1onewin', (d) => d.wins === 1),
  drivers('f1pole', (d) => d.poles > 0, (d) => d.poles),
  drivers('f1fast', (d) => d.fastest > 0, (d) => d.fastest),
  drivers('f1podium', (d) => d.podiums > 0, (d) => d.podiums),
  drivers('f1nowin', (d) => d.podiums > 0 && d.wins === 0, (d) => d.podiums),
  drivers('f1chaser', (d) => d.starts >= 75 && d.wins === 0, (d) => d.starts),
  drivers('f1starts', (d) => d.starts >= 200, (d) => d.starts),
  racedIn('f180s', 1980, 1989),
  racedIn('f190s', 1990, 1999),
  racedIn('f100s', 2000, 2009),
  racedIn('f110s', 2010, 2019),
  racedIn('f120s', 2020, 2029),
  drivers('f1uk', (d) => d.country === 'United Kingdom'),
  drivers('f1americas', (d) => ['Argentina', 'Brazil', 'Canada', 'Chile', 'Colombia', 'Mexico', 'United States', 'Uruguay', 'Venezuela'].includes(d.country)),
  drivers('f1far', (d) => ['South Africa', 'Rhodesia', 'Rhodesia and Nyasaland', 'Morocco', 'Australia', 'New Zealand', 'Japan', 'Thailand', 'India', 'Indonesia', 'Malaysia', 'China'].includes(d.country)),
  winnersOf('f1monaco', 'Monaco Grand Prix', '===By year==='),
  winnersOf('f1british', 'British Grand Prix', '===By year==='),
  winnersOf('f1italian', 'Italian Grand Prix', '=== By year ==='),
];

let everyone: Promise<People> | null = null;
/** Everybody who has started a race, by Wikidata id. */
export function inF1(): Promise<People> {
  everyone ??= (async () => {
    const raced = readDrivers((await article(DRIVERS)).text).filter((d) => d.starts > 0).map((d) => d.title);
    const pages = await pagesByTitle(raced);
    const without = raced.filter((title) => !pages.get(title)?.qid);
    if (without.length > 0) console.log(`  F1 drivers without an article: ${without.join(', ')}`);
    return new Set([...pages.values()].flatMap((p) => p.qid ?? []));
  })();
  return everyone;
}

const team = (...names: string[]) => names.map((name) => `${name} Formula One drivers`);
const TOP_TEAMS = [team('Ferrari'), team('McLaren'), team('Williams'), team('Red Bull')];
const teams = (id: string, ...names: string[]): Group => ({
  id, sport: 'f1', from: `Category: ${team(...names).join(', ')}`,
  who: async () => both(await membersOf(...team(...names)), await inF1()),
});

export const F1_GROUPS: Group[] = [
  teams('at-ferrari', 'Ferrari'),
  teams('at-mclaren', 'McLaren'),
  teams('at-williams', 'Williams'),
  teams('at-lotus', 'Team Lotus'),
  teams('at-redbull', 'Red Bull', 'Toro Rosso', 'AlphaTauri', 'Racing Bulls'),
  teams('at-renault', 'Renault', 'Alpine'),
  teams('at-jordan', 'Jordan', 'Force India', 'Racing Point', 'Aston Martin'),
  {
    id: 'f1two', sport: 'f1', from: 'Categories: drivers of Ferrari, McLaren, Williams, Red Bull',
    who: async () => {
      const once = new Set<string>();
      const twice = new Set<string>();
      for (const one of TOP_TEAMS) for (const q of await membersOf(...one)) (once.has(q) ? twice : once).add(q);
      return both(twice, await inF1());
    },
  },
  { id: 'f1lemans', sport: 'f1', from: 'Category: 24 Hours of Le Mans winning drivers', who: async () => both(await membersOf('24 Hours of Le Mans winning drivers'), await inF1()) },
  { id: 'f1f2', sport: 'f1', from: 'Categories: GP2 Series drivers, FIA Formula 2 Championship drivers', who: async () => both(await membersOf('GP2 Series drivers', 'FIA Formula 2 Championship drivers'), await inF1()) },
  {
    id: 'f1family', sport: 'f1', from: 'Wikidata family relations',
    who: async () => {
      const all = await inF1();
      const values = [...all].sort().map((q) => `wd:${q}`);
      const family = new Set<string>();
      for (let i = 0; i < values.length; i += 250) {
        const rows = await sparql(`SELECT ?p ?kin WHERE { VALUES ?p { ${values.slice(i, i + 250).join(' ')} } ?p wdt:P22|wdt:P40|wdt:P3373 ?kin }`);
        for (const { p, kin } of rows) {
          const [a, b] = [p, kin].map((x) => x?.value.split('/').pop() ?? '') as [string, string];
          // Wikidata may say it on one of their pages only.
          if (all.has(b)) family.add(a).add(b);
        }
      }
      return family;
    },
  },
];
