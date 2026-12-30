/**
 * Everybody the search box knows, and who belongs to a Wikipedia category.
 * People are followed by their Wikidata id throughout, never by name.
 */
import type { SportId } from '../src/data/types';
import { clean } from './tables';
import { getJson, sparql } from './wiki';

export interface Person {
  qid: string;
  /** English Wikipedia article. */
  title: string;
  /** How many Wikipedias have an article. */
  languages: number;
  born?: number;
  /** Whether Wikidata calls them a player of this sport. Now and then it does not, wrongly. */
  plays: boolean;
}

const JOB: Record<SportId, string> = { football: 'Q937857', nba: 'Q3665646', f1: 'Q10841764', ufc: 'Q11607585' };
/** Football and the NBA are the men's game here. Women raced in F1, and are half the reason to watch the UFC. */
const MEN_ONLY: readonly SportId[] = ['football', 'nba'];
const BATCH = 250;

interface Member { ns: number; title: string; pageprops?: { wikibase_item?: string } }

async function listed(category: string, type: 'page' | 'subcat'): Promise<Member[]> {
  const out: Member[] = [];
  let next: Record<string, string> | undefined;
  do {
    const tail = next ? `&${new URLSearchParams(next)}` : '';
    const data = await getJson<{ continue?: Record<string, string>; query?: { pages: Member[] } }>(
      'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=categorymembers' +
        `&gcmlimit=500&gcmtype=${type}&prop=pageprops&ppprop=wikibase_item&gcmtitle=${encodeURIComponent(`Category:${category}`)}${tail}`,
    );
    out.push(...(data.query?.pages ?? []));
    next = data.continue;
  } while (next);
  return out;
}

/** Wikidata ids of the articles in a category or several. Throws when there is nobody: it has been renamed. */
export async function membersOf(...categories: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const category of categories) {
    for (const page of await listed(category, 'page')) if (page.pageprops?.wikibase_item) out.add(page.pageprops.wikibase_item);
  }
  if (out.size === 0) throw new Error(`nobody in ${categories.join(', ')}`);
  return out;
}

/** Everybody in the categories below this one, so many levels down. */
export async function membersBelow(category: string, levels: number): Promise<Set<string>> {
  const out = new Set<string>();
  for (const { title } of await listed(category, 'subcat')) {
    const name = title.replace(/^Category:/, '');
    for (const page of await listed(name, 'page')) if (page.pageprops?.wikibase_item) out.add(page.pageprops.wikibase_item);
    if (levels > 1) for (const q of await membersBelow(name, levels - 1)) out.add(q);
  }
  return out;
}

interface Top extends Member { revisions?: Array<{ slots: { main: { content: string } } }> }

/** The top of every article in these categories, and of these articles, by Wikidata id: the box beside it, and what comes before the first heading. */
export async function topsOf(categories: readonly string[], titles: readonly string[] = []): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const keep = (pages: readonly Top[] = []) => {
    for (const page of pages) {
      const text = page.revisions?.[0]?.slots.main.content;
      if (page.pageprops?.wikibase_item && text) out.set(page.pageprops.wikibase_item, text);
    }
  };
  const TOPS = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=pageprops|revisions&ppprop=wikibase_item&rvprop=content&rvslots=main&rvsection=0';
  for (let i = 0; i < titles.length; i += 50) {
    keep((await getJson<{ query?: { pages: Top[] } }>(`${TOPS}&redirects=1&titles=${encodeURIComponent(titles.slice(i, i + 50).join('|'))}`)).query?.pages);
  }
  for (const category of categories) {
    let next: Record<string, string> | undefined;
    do {
      const tail = next ? `&${new URLSearchParams(next)}` : '';
      const data = await getJson<{ continue?: Record<string, string>; query?: { pages: Top[] } }>(
        'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&generator=categorymembers&gcmlimit=50&gcmtype=page' +
          `&prop=pageprops|revisions&ppprop=wikibase_item&rvprop=content&rvslots=main&rvsection=0&gcmtitle=${encodeURIComponent(`Category:${category}`)}${tail}`,
      );
      keep(data.query?.pages);
      next = data.continue;
    } while (next);
  }
  return out;
}

/** What the box at the top of an article says after a word like "birth_place", without links and references. */
export function boxLine(top: string, field: string): string {
  const line = new RegExp(`^[ \\t]*\\|[ \\t]*${field}[ \\t]*=[ \\t]*(.*)$`, 'm').exec(clean(top))?.[1] ?? '';
  return line.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').trim();
}

const idOf = (uri: string | undefined) => uri?.split('/').pop() ?? '';

/**
 * Male footballers with an article in this many languages or more. Wikidata
 * calls anyone a footballer who ever played as an amateur, so they also need a
 * position or a Transfermarkt page, which Albert Camus has not got.
 */
export async function wellKnownFootballers(languages: number): Promise<Set<string>> {
  const out = new Set<string>();
  const bands = [languages, languages + 3, languages + 7, languages + 15, 1000];
  for (let i = 0; i + 1 < bands.length; i++) {
    const rows = await sparql(
      `SELECT ?p WHERE { ?p wdt:P106 wd:${JOB.football} ; wikibase:sitelinks ?l . FILTER(?l >= ${bands[i]} && ?l < ${bands[i + 1]}) FILTER(EXISTS { ?p wdt:P413 [] } || EXISTS { ?p wdt:P2446 [] }) }`,
    );
    for (const r of rows) out.add(idOf(r.p?.value));
  }
  return out;
}

/** Looks people up, dropping women's footballers and pages that are not people. */
export async function lookUp(sport: SportId, ids: Iterable<string>): Promise<Map<string, Person>> {
  const all = [...new Set(ids)].sort();
  const out = new Map<string, Person>();
  for (let i = 0; i < all.length; i += BATCH) {
    const values = all.slice(i, i + BATCH).map((q) => `wd:${q}`).join(' ');
    const rows = await sparql(
      `SELECT ?p ?title ?links ?dob ?plays WHERE { VALUES ?p { ${values} } ?p wdt:P31 wd:Q5 ; wikibase:sitelinks ?links . ` +
        '?a schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title . ' +
        `OPTIONAL { ?p wdt:P569 ?dob } BIND(EXISTS { ?p wdt:P106 wd:${JOB[sport]} } AS ?plays) ` +
        `${MEN_ONLY.includes(sport) ? 'FILTER NOT EXISTS { ?p wdt:P21 wd:Q6581072 }' : ''} }`,
    );
    for (const r of rows) {
      const qid = idOf(r.p?.value);
      const born = Number(r.dob?.value.slice(0, 4));
      out.set(qid, { qid, title: r.title?.value ?? '', languages: Number(r.links?.value), plays: r.plays?.value === 'true', ...(born > 1800 ? { born } : {}) });
    }
    console.log(`  ${sport} ${Math.min(i + BATCH, all.length)}/${all.length}`);
  }
  return out;
}

const CONTINENT = { europe: 'Q46', africa: 'Q15' };

/** Which of these people fit a condition in Wikidata's own language, where they are ?p. */
export async function those(ids: Iterable<string>, condition: string): Promise<Set<string>> {
  const all = [...new Set(ids)].sort();
  const out = new Set<string>();
  for (let i = 0; i < all.length; i += BATCH) {
    const values = all.slice(i, i + BATCH).map((q) => `wd:${q}`).join(' ');
    for (const r of await sparql(`SELECT DISTINCT ?p WHERE { VALUES ?p { ${values} } ${condition} }`)) out.add(idOf(r.p?.value));
  }
  return out;
}

/** Which of these people were born on a continent, by the country their birthplace is in today. */
export async function bornIn(continent: keyof typeof CONTINENT, ids: Iterable<string>): Promise<Set<string>> {
  // Spain and France own land in Africa and are filed under it as well.
  const only = continent === 'africa' ? `FILTER NOT EXISTS { ?country wdt:P30 wd:${CONTINENT.europe} }` : '';
  return those(ids, `?p wdt:P19/wdt:P17 ?country . ?country wdt:P30 wd:${CONTINENT[continent]} . ${only}`);
}
