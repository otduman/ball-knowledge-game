/**
 * Builds src/data/enrichment.json: biography, fame, positions, clubs and
 * honours for every athlete.
 *
 * Run: npx vite-node scripts/resolve-people.ts   (after any roster change)
 *      npx vite-node scripts/enrich-roster.ts
 *
 * The output is committed so builds stay offline and reproducible. Who each
 * athlete *is* gets decided once, in resolve-people.ts; everything here is
 * looked up from that article, so a namesake cannot slip in.
 *
 *  - Clubs, honours and birth years come from Wikipedia categories, which are
 *    far more complete than Wikidata: Wikidata missed 13 of 72 Lakers.
 *  - Heights go through the statement node (`psv:`) because `wdt:P2048` returns
 *    a bare number, and Tacko Fall comes back as "93".
 *  - Labels are asked for in "en,mul". Wikidata has been moving names out of
 *    English into "mul", and asking for English alone quietly returns nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLUBS, HONOURS } from '../src/data/career';
import { ATHLETES } from '../src/data/rosters';
import { CLUB_SOURCES, HONOUR_FIXES, HONOUR_SOURCES, POSITION_SOURCES } from './career-sources';
import { birthYearOf } from './identity';
import type { Binding, Page } from './wiki';
import { pagesByTitle, sparql } from './wiki';

const BATCH_SIZE = 80;
const HEIGHT_MIN_CM = 120;
const HEIGHT_MAX_CM = 260;

/**
 * P413 values kept, lowercased. A vocabulary rather than "whatever comes back"
 * because P413 is not confined to the sport an athlete is filed under: Michael
 * Jordan carries "outfielder" from his baseball detour, and taking it whole
 * would put him in a row about basketball positions under a baseball label.
 *
 * Stored raw rather than pre-bucketed into attacker/playmaker/anchor, so that
 * grouping can be rethought in the engine without paying for another fetch.
 */
const POSITION_VOCABULARY: ReadonlySet<string> = new Set([
  // association football
  'goalkeeper', 'defender', 'centre-back', 'center back', 'full-back', 'left-back',
  'right-back', 'sweeper', 'wing-back', 'midfielder', 'defensive midfielder',
  'central midfielder', 'attacking midfielder', 'winger', 'forward', 'centre-forward',
  'striker', 'second striker', 'inside forward', 'wide midfielder',
  // basketball
  'point guard', 'shooting guard', 'small forward', 'power forward', 'center',
  'guard', 'swingman', 'point forward', 'combo guard', 'stretch four',
]);

function toCentimetres(amount: number, unit: string): number | undefined {
  const cm =
    unit === 'metre' ? amount * 100 :
    unit === 'inch' ? amount * 2.54 :
    unit === 'foot' ? amount * 30.48 :
    amount;
  return cm >= HEIGHT_MIN_CM && cm <= HEIGHT_MAX_CM ? Math.round(cm) : undefined;
}

interface Facts {
  heights: number[];
  birthYears: number[];
  gender?: 'f' | 'm';
  sitelinks: number;
  citizenships: Set<string>;
  countries: Set<string>;
  birthCity?: string;
  bornInCapital: boolean;
  positions: Set<string>;
}

const LABELS = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }';

/**
 * One property per query rather than one query with every OPTIONAL: the rows of
 * a combined query multiply together, and a player with four positions and
 * three citizenships came back dozens of times over.
 *
 * Two traps in the birthplace query, both found by measurement. Capitals must
 * be derived country-first (P36), because P1376 counts historic capitals and
 * claims New York City is one. And the country must be a sovereign state, or
 * Manchester counts as the capital of Greater Manchester.
 */
async function factsFor(qids: string[]): Promise<Map<string, Facts>> {
  const out = new Map<string, Facts>(
    qids.map((q) => [
      q,
      { heights: [], birthYears: [], sitelinks: 0, citizenships: new Set(), countries: new Set(), bornInCapital: false, positions: new Set() },
    ]),
  );
  const ask = async (name: string, select: string, where: string, take: (f: Facts, row: Binding) => void) => {
    for (let i = 0; i < qids.length; i += BATCH_SIZE) {
      const values = qids.slice(i, i + BATCH_SIZE).map((q) => `wd:${q}`).join(' ');
      const rows = await sparql(`SELECT ?item ${select} WHERE { VALUES ?item { ${values} } ${where} ${LABELS} }`);
      for (const row of rows) {
        const facts = out.get(row.item?.value.split('/').pop() ?? '');
        if (facts) take(facts, row);
      }
    }
    console.log(`  ${name} done`);
  };

  await ask('height', '?amount ?unitLabel',
    '?item p:P2048/psv:P2048 [ wikibase:quantityAmount ?amount ; wikibase:quantityUnit ?unit ] .',
    (f, r) => {
      const cm = toCentimetres(Number(r.amount?.value), r.unitLabel?.value ?? '');
      if (cm && !f.heights.includes(cm)) f.heights.push(cm);
    });
  await ask('birth, gender, reach', '?dob ?gender ?links',
    'OPTIONAL { ?item wdt:P569 ?dob } OPTIONAL { ?item wdt:P21 ?gender } OPTIONAL { ?item wikibase:sitelinks ?links }',
    (f, r) => {
      const year = Number(r.dob?.value.slice(0, 4));
      if (year > 1900) f.birthYears.push(year);
      const gender = r.gender?.value.split('/').pop();
      if (gender === 'Q6581072') f.gender = 'f';
      if (gender === 'Q6581097') f.gender = 'm';
      f.sitelinks = Math.max(f.sitelinks, Number(r.links?.value ?? 0));
    });
  await ask('citizenship', '?cit ?citLabel',
    '?item wdt:P27 ?cit . FILTER NOT EXISTS { ?cit wdt:P576 ?dissolved }',
    (f, r) => {
      if (r.cit) f.citizenships.add(r.cit.value);
      if (r.citLabel) f.countries.add(r.citLabel.value);
    });
  await ask('represents', '?forLabel', '?item wdt:P1532 ?for .', (f, r) => {
    if (r.forLabel) f.countries.add(r.forLabel.value);
  });
  await ask('birthplace', '?city ?cityLabel ?capitalOf',
    `?item wdt:P19 ?city . OPTIONAL { ?capitalOf wdt:P36 ?city . ?capitalOf wdt:P31/wdt:P279* wd:Q3624078 .
      FILTER NOT EXISTS { ?capitalOf wdt:P576 ?dissolved } }`,
    (f, r) => {
      // Unlabelled items come back as bare QIDs; they are useless as a key.
      const city = r.cityLabel?.value;
      if (city && !f.birthCity && !/^Q\d+$/.test(city)) f.birthCity = city;
      if (r.capitalOf) f.bornInCapital = true;
    });
  await ask('position', '?posLabel', '?item wdt:P413 ?pos .', (f, r) => {
    const pos = r.posLabel?.value.toLowerCase().trim() ?? '';
    if (POSITION_VOCABULARY.has(pos)) f.positions.add(pos);
  });
  return out;
}

/** Conflicting height statements: take the median rather than whichever arrived first. */
function medianHeight(heights: number[]): number | null {
  if (heights.length === 0) return null;
  const sorted = [...heights].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] as number;
}

function idsFrom(page: Page, sport: string, defs: ReadonlyArray<{ id: string; sport: string }>, sources: Record<string, string[]>, extra: string[] = []): string | null {
  const have = new Set(page.categories);
  const ids = defs.filter((d) => d.sport === sport && (extra.includes(d.id) || (sources[d.id] ?? []).some((c) => have.has(c)))).map((d) => d.id);
  return ids.length > 0 ? ids.join('/') : null;
}

/** Wikipedia's positions and Wikidata's together: each misses some the other has. */
function positionsOf(page: Page, sport: string, fromWikidata: ReadonlySet<string>): string | null {
  const have = new Set(page.categories);
  const all = new Set(fromWikidata);
  for (const [position, sources] of Object.entries(POSITION_SOURCES[sport] ?? {})) {
    if (sources.some((c) => have.has(c))) all.add(position);
  }
  return all.size > 0 ? [...all].sort().join('/') : null;
}

/** Ours -> any of Wikidata's. Only names that differ need a line. */
const COUNTRY_NAMES: Record<string, string[]> = {
  England: ['United Kingdom'], Scotland: ['United Kingdom'], Wales: ['United Kingdom'],
  'Northern Ireland': ['United Kingdom', 'Ireland'], Ireland: ['Republic of Ireland'],
  Turkiye: ['Turkey', 'Türkiye'], 'United States': ['United States of America', 'United States'],
  China: ["People's Republic of China"], 'DR Congo': ['Democratic Republic of the Congo'],
  Congo: ['Republic of the Congo'], Netherlands: ['Kingdom of the Netherlands'], Denmark: ['Kingdom of Denmark'],
  'Czech Republic': ['Czechia'], 'Ivory Coast': ["Côte d'Ivoire"],
  Bahamas: ['The Bahamas'], Gambia: ['The Gambia'], Curacao: ['Curaçao', 'Kingdom of the Netherlands'],
};

type Entry = [
  number | null, number | null, string | null, number | null, number | null,
  string | null, 0 | 1, string | null, string | null, string | null,
];

async function main(): Promise<void> {
  const people = JSON.parse(readFileSync('scripts/people.json', 'utf8')) as Record<string, string>;
  const lost = ATHLETES.filter((a) => !people[a.id]);
  if (lost.length > 0) {
    throw new Error(`run resolve-people.ts first; no article for ${lost.map((a) => a.id).join(', ')}`);
  }
  const pages = await pagesByTitle(ATHLETES.map((a) => people[a.id] as string));
  const pageOf = (id: string): Page => {
    const page = pages.get(people[id] as string);
    if (!page?.qid) throw new Error(`no Wikidata item for ${id} (${people[id]})`);
    return page;
  };
  const facts = await factsFor([...new Set(ATHLETES.map((a) => pageOf(a.id).qid as string))]);

  const entries: Record<string, Entry> = {};
  const check: string[] = [];
  for (const athlete of ATHLETES) {
    const page = pageOf(athlete.id);
    const f = facts.get(page.qid as string) as Facts;
    const year = birthYearOf(page);
    const other = f.birthYears[0];
    if (year && other && !f.birthYears.includes(year)) check.push(`${athlete.name}: born ${year} on Wikipedia, ${other} on Wikidata`);
    const names = [athlete.country, ...(COUNTRY_NAMES[athlete.country] ?? [])];
    if (f.countries.size > 0 && !names.some((n) => f.countries.has(n))) {
      check.push(`${athlete.name}: listed under ${athlete.country}, but ${page.title} is ${[...f.countries].join(', ')}`);
    }
    entries[athlete.id] = [
      medianHeight(f.heights),
      year ?? other ?? null,
      f.gender ?? null,
      f.sitelinks || null,
      f.citizenships.size || null,
      f.birthCity ?? null,
      f.bornInCapital ? 1 : 0,
      positionsOf(page, athlete.sport, f.positions),
      idsFrom(page, athlete.sport, CLUBS, CLUB_SOURCES),
      idsFrom(page, athlete.sport, HONOURS, HONOUR_SOURCES, HONOUR_FIXES[athlete.id]),
    ];
  }

  const count = (index: number) => Object.values(entries).filter((e) => e[index] !== null).length;
  const output = {
    $schema:
      'athleteId -> [heightCm, birthYear, gender "f"|"m", wikipediaLanguages, citizenships, birthCity, bornInCapital 0|1, positions "a/b", clubs "a/b", honours "a/b"] — null where unknown',
    source: 'Wikipedia categories (birth year, positions, clubs, honours) and Wikidata (the rest)',
    athletes: ATHLETES.length,
    withHeight: count(0),
    withBirthYear: count(1),
    withGender: count(2),
    entries,
  };
  writeFileSync(resolve(process.cwd(), 'src/data/enrichment.json'), `${JSON.stringify(output)}\n`, 'utf8');

  ['height', 'birth year', 'gender', 'reach', 'citizenship', 'birth city', '', 'position', 'a listed club', 'an honour'].forEach(
    (label, i) => label && console.log(`with ${label}: ${count(i)}/${ATHLETES.length}`),
  );
  for (const [kind, index, defs] of [['club', 8, CLUBS], ['honour', 9, HONOURS]] as const) {
    console.log(`${kind}s:`, defs.map((d) => `${d.label} ${Object.entries(entries).filter(([id, e]) => id.startsWith(d.sport) && (e[index] ?? '').split('/').includes(d.id)).length}`).join(', '));
  }
  console.log(`\nworth a look (${check.length}):\n  ${check.join('\n  ')}`);
}

main().catch((err) => {
  console.error('enrichment failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
