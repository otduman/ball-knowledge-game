/**
 * Compares every club question with a second source. The game's lists come from
 * Wikipedia's categories; this asks Wikidata's career records about the same
 * clubs. The career table in the player's own article decides, which tells the
 * first team from the youth and reserve teams.
 *
 * Run: npx vite-node scripts/check-clubs.ts
 *
 * Neither is always right, so nothing is changed: read the names and decide.
 */
import { readFileSync } from 'node:fs';
import { PLAYERS_OF } from '../src/data/players';
import type { SportId } from '../src/data/types';
import { getJson, sparql } from './wiki';

const CLUBS: Record<string, [sport: SportId, wikidata: string]> = {
  rma: ['football', 'Q8682'], bar: ['football', 'Q7156'], mun: ['football', 'Q18656'], liv: ['football', 'Q1130849'],
  ars: ['football', 'Q9617'], che: ['football', 'Q9616'], mci: ['football', 'Q50602'], bay: ['football', 'Q15789'],
  psg: ['football', 'Q483020'], mil: ['football', 'Q1543'],
  lal: ['nba', 'Q121783'], gsw: ['nba', 'Q157376'], chi: ['nba', 'Q128109'], bos: ['nba', 'Q131371'], nyk: ['nba', 'Q131364'],
  mia: ['nba', 'Q169138'], cle: ['nba', 'Q162990'], sas: ['nba', 'Q159729'], bkn: ['nba', 'Q572134'], phi: ['nba', 'Q138089'],
};
/** The club as career tables write it. */
const WRITTEN: Record<string, RegExp> = {
  rma: /Real Madrid/, bar: /Barcelona/, mun: /Manchester United|Newton Heath/, liv: /Liverpool/, ars: /Arsenal/, che: /Chelsea/,
  mci: /Manchester City/, bay: /Bayern/, psg: /Paris Saint-Germain|PSG/, mil: /Milan/,
  lal: /Lakers/, gsw: /Warriors/, chi: /Bulls/, bos: /Celtics/, nyk: /Knicks/, mia: /Heat/, cle: /Cavaliers/, sas: /Spurs/, bkn: /Nets|New Jersey Americans/, phi: /76ers|Syracuse Nationals/,
};
const RESERVES = /Castilla|Atl[eè]tic|\b(B|C|II)\b|Women|Femen|handbol|Bàsquet|Baloncesto|Basket|Inter|Guernica|Santa Cruz|Windy City|South Bay|Westchester|Austin|Long Island|Maine/i;

/** Of these articles, the ones whose career table has the club's first team. */
async function playedThere(names: readonly string[], id: string): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < names.length; i += 50) {
    const data = await getJson<{ query: { pages: Array<{ title: string; revisions?: Array<{ slots: { main: { content: string } } }> }> } }>(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=revisions&rvprop=content&rvslots=main&rvsection=0&titles=${encodeURIComponent(names.slice(i, i + 50).join('|'))}`,
    );
    for (const { title, revisions } of data.query.pages) {
      const rows = [...(revisions?.[0]?.slots.main.content ?? '').matchAll(/\|\s*(?:clubs|team)\d+\s*=\s*(.*?)(?=\s*\|\s*(?:years|caps|goals|clubs|team)\d|\n)/g)].map((m) => m[1] as string);
      // What the reader sees, without "F.C.", whose C is not a third team.
      const seen = rows.map((row) => row.replace(/<!--.*?-->/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1').replace(/\b[AF]\.C\./g, ''));
      if (seen.some((row) => (WRITTEN[id] as RegExp).test(row) && !RESERVES.test(row))) out.push(title);
    }
  }
  return out;
}

/** Only people known in this many languages: a mistake about anyone else would hardly be noticed. */
const LANGUAGES: Partial<Record<SportId, number>> = { football: 20, nba: 12 };

const stats = JSON.parse(readFileSync('src/data/stats.json', 'utf8')) as Record<string, { who: number[] }>;
const titles = JSON.parse(readFileSync('scripts/players.json', 'utf8')) as Record<string, string>;

for (const [id, [sport, club]] of Object.entries(CLUBS)) {
  const rows = await sparql(
    `SELECT DISTINCT ?title ?links ?club WHERE { wd:${club} rdfs:label ?club . FILTER(LANG(?club) = "en") ?p p:P54/ps:P54 wd:${club} ; wikibase:sitelinks ?links . FILTER(?links >= ${LANGUAGES[sport] ?? 0}) ` +
      '?a schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title . FILTER NOT EXISTS { ?p wdt:P21 wd:Q6581072 } }',
  );
  const theirs = new Map(rows.map((r) => [r.title?.value ?? '', Number(r.links?.value)]));
  const ours = new Map((stats[`at-${id}`]?.who ?? []).map((i) => {
    const player = PLAYERS_OF[sport][i];
    if (!player) throw new Error(`no player ${i}`);
    return [titles[player.id] ?? player.name, player.languages];
  }));
  const list = (from: Map<string, number>, not: Map<string, number>) =>
    [...from].filter(([title, languages]) => languages >= (LANGUAGES[sport] ?? 0) && !not.has(title)).sort((a, b) => b[1] - a[1]).map(([title]) => title);
  console.log(`\n${id} = ${rows[0]?.club?.value}: ${ours.size} here, ${theirs.size} well known there`);
  const missing = list(theirs, ours);
  const extra = list(ours, theirs);
  // Wikidata counts the academy too, so agreeing is no proof: read the table of everybody well known.
  const known = list(ours, new Map());
  const agreed = new Set(await playedThere(known, id));
  console.log(`  MISSING HERE: ${(await playedThere(missing, id)).join(', ') || '-'} (of ${missing.length} only Wikidata has)`);
  console.log(`  WRONG HERE?   ${known.filter((title) => !agreed.has(title)).join(', ') || '-'} (of ${known.length} read, ${extra.length} of them only in Wikipedia's category)`);
}
