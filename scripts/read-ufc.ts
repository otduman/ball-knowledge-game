/** Who answers the UFC questions, men and women alike. */
import { bornIn, boxLine, membersOf, those, topsOf } from './pool';
import type { Found, Group, People, Source } from './tables';
import { article, both, clean, flagged, person, rowsOf, section } from './tables';
import { pagesByTitle } from './wiki';

const FIGHTERS = ['Ultimate Fighting Championship male fighters', 'Ultimate Fighting Championship female fighters'];
let everyone: Promise<People> | null = null;
/** Everybody with an article who has fought in the UFC, by Wikidata id. The categories miss a few dozen, and some of the newest stars. */
export function inTheUfc(): Promise<People> {
  everyone ??= (async () => {
    const filed = await membersOf(...FIGHTERS);
    const tabled = [...(await pagesByTitle(await inTables())).values()].flatMap((p) => p.qid ?? []).filter((q) => !filed.has(q));
    // The tables link to events as well.
    return new Set([...filed, ...(await those(tabled, '?p wdt:P31 wd:Q5 . ?a schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> .'))]);
  })();
  return everyone;
}
/** Everybody the UFC's own tables name: title fights, bonuses, tournaments and those under contract who have had a fight. */
async function inTables(): Promise<string[]> {
  const titles = new Set<string>();
  for (const source of UFC_SOURCES.filter((s) => ['ufctitle', 'ufcfight', 'ufcfinish', 'ufctuf', 'ufcnow'].includes(s.id))) {
    for (const { title } of source.read((await article(source.article)).text)) titles.add(title);
  }
  return [...titles].sort();
}

let tops: Promise<Map<string, string>> | null = null;
/** Those whose own article says so at the top. Categories and Wikidata lag behind it by a year or more. */
async function saying(says: (top: string) => boolean): Promise<People> {
  tops ??= inTables().then((titles) => topsOf(FIGHTERS, titles));
  return new Set([...(await tops)].filter(([, top]) => says(top)).map(([qid]) => qid));
}
/** Born in one of these countries, as the article has it. American towns are named after half the world. */
const bornAt = (countries: RegExp) => saying((top) => {
  const place = boxLine(top, 'birth_place').split(/<br|\{\{/)[0] as string;
  const country = place.replace(/\(.*/, '').split(',').pop() as string;
  return countries.test(country) && !/U\.\s?S|United States|America/.test(place);
});

const CHAMPIONS = 'List of UFC champions';
const BONUSES = 'List of UFC bonus award recipients';

/** Everybody named by a table, once each, with how many times. */
function tally(titles: readonly string[]): Found[] {
  const times = new Map<string, number>();
  for (const title of titles) times.set(title, (times.get(title) ?? 0) + 1);
  return [...times].map(([title, n]) => ({ title, note: String(n) }));
}
const links = (text: string) => [...text.matchAll(/\[\[(?!File:)([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((m) => (m[1] as string).trim());
/** Not a fighter but an event or a season. */
const EVENT = /^(?:UFC|TUF|Ultimate|The Ultimate|Road to|Strikeforce|Pride|Dana White|List of|#)/;

const HEAVY = ['===Heavyweight Championship===', '===Light Heavyweight Championship==='];
const MIDDLE = ['===Middleweight Championship===', '===Welterweight Championship==='];
const LIGHT = ['===Lightweight Championship===', '===Featherweight Championship==='];
const SMALL = [
  '===Bantamweight Championship===', '===Flyweight Championship===',
  "===Women's Bantamweight Championship===", "===Women's Flyweight Championship===", "===Women's Strawweight Championship===",
];
const EVERY_BELT = [...HEAVY, ...MIDDLE, ...LIGHT, ...SMALL, '===Superfight Championship===', "===Women's Featherweight Championship==="];

interface Reign { champion: string; beaten: string[]; defended: boolean }
function reigns(text: string, belts: readonly string[]): Reign[] {
  return belts.flatMap((belt) => rowsOf(section(text, belt)).flatMap((row) => {
    const champion = flagged(row)[0];
    if (!champion) return [];
    const beaten = [...row.matchAll(/\bdef\.\s*(?:\{\{flag ?icon\|[^{}]*\}\})?\s*\[\[([^\]|]+)/gi)].map((m) => (m[1] as string).trim());
    // The defences are a numbered list.
    return [{ champion, beaten, defended: /\b1\.\s*(?:def|drew)/i.test(row) }];
  }));
}
const belts = (id: string, find: (all: Reign[]) => string[], which: readonly string[] = EVERY_BELT): Source => ({
  id, sport: 'ufc', article: CHAMPIONS, among: inTheUfc,
  read: (text) => tally(find(reigns(text, which))).map(({ title }) => ({ title, note: '' })),
});

/** The two finalists in each row of a table of tournaments. */
const finals = (id: string, heading: string, which: (row: string[]) => string[]): Source => ({
  id, sport: 'ufc', article: CHAMPIONS, among: inTheUfc,
  read: (text) => tally(rowsOf(section(text, heading)).flatMap((row) => which(flagged(row)))).map(({ title }) => ({ title, note: '' })),
});

/** Splits the bonuses of one row: the fight of the night, and the fighters who got one for a finish. */
function bonuses(text: string): { fights: string[]; finishes: string[] } {
  const fights: string[] = [];
  const finishes: string[] = [];
  for (const row of rowsOf(section(text, '==Award recipients==')).slice(1)) {
    const cells = row.split(/\n\|(?!\|)/).slice(1);
    for (const cell of cells) {
      const names = links(cell).filter((title) => !EVENT.test(title));
      if (/\|\|\s*'*vs\b/.test(cell)) fights.push(...names);
      else finishes.push(...names);
    }
  }
  return { fights, finishes };
}

export const UFC_SOURCES: Source[] = [
  belts('ufcheavy', (all) => all.map((r) => r.champion), HEAVY),
  belts('ufcmid', (all) => all.map((r) => r.champion), MIDDLE),
  belts('ufclight', (all) => all.map((r) => r.champion), LIGHT),
  belts('ufcsmall', (all) => all.map((r) => r.champion), SMALL),
  belts('ufcdefend', (all) => all.filter((r) => r.defended).map((r) => r.champion)),
  belts('ufclost', (all) => all.flatMap((r) => r.beaten)),
  belts('ufctitle', (all) => all.flatMap((r) => [r.champion, ...r.beaten])),
  finals('ufctourn', '==Tournament winners==', (both) => both),
  finals('ufctuf', "==''The Ultimate Fighter''==", (both) => both.slice(0, 1)),
  {
    id: 'ufccoach', sport: 'ufc', article: 'The Ultimate Fighter', among: inTheUfc,
    read: (text) => tally(['===Main seasons===', '===International versions==='].flatMap((heading) =>
      rowsOf(section(text, heading)).flatMap((row) => {
        // The coaches are in the second cell, after the season.
        const cell = row.trim().split(/\n\|/)[1];
        return cell ? links(cell).filter((title) => !EVENT.test(title)) : [];
      }))).map(({ title }) => ({ title, note: '' })),
  },
  {
    id: 'ufchof', sport: 'ufc', article: 'UFC Hall of Fame', among: inTheUfc,
    read: (text) => [
      ...['===Pioneer wing===', '===Modern wing==='].flatMap((wing) => rowsOf(section(text, wing)).flatMap((row) => {
        const name = person(row.split('\n').filter((l) => /^\|\s*'*\[\[(?!File:)/.test(l))[0] ?? '');
        return name ? [name] : [];
      })),
      ...rowsOf(section(text, '===Fight wing===')).flatMap((row) => links(row.trim().split('\n')[0] ?? '').filter((t) => !EVENT.test(t) && !/ vs\.? /.test(t))),
    ].map((title) => ({ title, note: '' })),
  },
  {
    id: 'ufcbonus', sport: 'ufc', article: BONUSES, among: inTheUfc,
    read: (text) => ['===Male award recipients (with eight or more awards)===', '===Female award recipients (with three or more awards)==='].flatMap((heading) =>
      rowsOf(section(text, heading)).flatMap((row) => {
        const title = links(row)[0];
        const total = /(\d+)\s*$/.exec(row.replace(/\n\|\}[\s\S]*/, '').trim())?.[1];
        return title && total ? [{ title, note: total }] : [];
      })),
  },
  { id: 'ufcfight', sport: 'ufc', article: BONUSES, among: inTheUfc, read: (text) => tally(bonuses(text).fights) },
  { id: 'ufcfinish', sport: 'ufc', article: BONUSES, among: inTheUfc, read: (text) => tally(bonuses(text).finishes) },
  {
    id: 'ufcnow', sport: 'ufc', article: 'List of current UFC fighters', among: inTheUfc,
    read: (text) => rowsOf(section(text, '==Debuted fighters==')).flatMap((row) => {
      const title = person(row.split('\n').find((l) => /sort ?name|^\|\s*'*\[\[(?!File:)/i.test(l)) ?? '');
      return title && !EVENT.test(title) ? [{ title, note: '' }] : [];
    }),
  },
];

/** Born in these countries, or filed under one of these nationalities: some fight for the country they grew up in. */
const from = (id: string, countries: readonly string[], named: RegExp, ...nationalities: string[]): Group => ({
  id, sport: 'ufc', from: 'Wikidata place of birth, categories of fighters by nationality',
  who: async () => {
    const all = await inTheUfc();
    const born = await those(all, `VALUES ?land { ${countries.map((q) => `wd:${q}`).join(' ')} } ?p wdt:P19/wdt:P17 ?land .`);
    const filed = await membersOf(...nationalities.flatMap((n) => [`${n} male mixed martial artists`, `${n} female mixed martial artists`]));
    return new Set([...born, ...both(filed, all), ...(await bornAt(named))]);
  },
});
const SOVIET = ['Q159', 'Q230', 'Q399', 'Q227', 'Q232', 'Q813', 'Q863', 'Q265', 'Q874', 'Q212', 'Q184', 'Q217', 'Q37', 'Q211', 'Q191'];
const LATIN = ['Q96', 'Q414', 'Q298', 'Q419', 'Q736', 'Q739', 'Q717', 'Q750', 'Q733', 'Q77', 'Q241', 'Q786', 'Q1183', 'Q800', 'Q804', 'Q774', 'Q783', 'Q792', 'Q811'];

const EUROPE = /England|Scotland|Wales|United Kingdom|Ireland|France|Germany|Spain|Italy|Portugal|Netherlands|Belgium|Sweden|Norway|Denmark|Finland|Iceland|Poland|Czech|Slovak|Hungary|Romania|Bulgaria|Greece|Croatia|Serbia|Bosnia|Slovenia|Macedonia|Albania|Kosovo|Montenegro|Yugoslavia|Austria(?!l)|Switzerland|Russia|Ukrain|Belarus|Moldova|Lithuania|Latvia|Estonia|Luxembourg/;

/** Champions of the promotions people remember, by the tables of their titles. */
const ELSEWHERE: Record<string, string[]> = {
  'List of Bellator MMA champions': ["==Men's championship history==", "==Women's championship history=="],
  'List of Strikeforce champions': ['==World champions==', '==U.S. champions =='],
  'List of World Extreme Cagefighting champions': ['==World Title histories=='],
  'List of Pride Fighting Championships champions': ['==World champions==', '==Grand Prix Winners=='],
};
async function championsElsewhere(): Promise<People> {
  const titles = new Set<string>();
  for (const [list, headings] of Object.entries(ELSEWHERE)) {
    const { text } = await article(list);
    for (const heading of headings) for (const row of rowsOf(section(text, heading))) if (flagged(row)[0]) titles.add(flagged(row)[0] as string);
  }
  return new Set([...(await pagesByTitle([...titles])).values()].flatMap((p) => p.qid ?? []));
}

/** A black belt in jiu-jitsu, told from one in karate and a purple one in jiu-jitsu on the next line. */
const BLACK_BELT = /(?:black|coral|red)[^\n]*belt[^\n]*(?:jiu|bjj)|(?:jiu|bjj)[^\n]*black belt/i;
const hasBlackBelt = (top: string) => clean(top).split('\n').filter((l) => /^\s*\|\s*rank\s*=/.test(l))
  .some((l) => l.replace(/\{\{color ?box\|[^{}]*\}\}/gi, '').split(/<br\s*\/?>|\*|•/i).some((belt) => BLACK_BELT.test(belt) && !/purple|brown|blue|japanese|traditional|ryu/i.test(belt)));

/** Wikidata's word for what somebody does or has taken part in. */
const does = (id: string, condition: string): Group => ({ id, sport: 'ufc', from: 'Wikidata', who: async () => those(await inTheUfc(), condition) });

export const UFC_GROUPS: Group[] = [
  {
    // The category waits for somebody to add the newest champions.
    id: 'ufcchamp', sport: 'ufc', from: 'Category: Ultimate Fighting Championship champions, and the list of them',
    who: async () => {
      const listed = await pagesByTitle(reigns((await article(CHAMPIONS)).text, EVERY_BELT).map((r) => r.champion));
      return both(new Set([...(await membersOf('Ultimate Fighting Championship champions')), ...[...listed.values()].flatMap((p) => p.qid ?? [])]), await inTheUfc());
    },
  },
  { id: 'ufcwomen', sport: 'ufc', from: 'Category: Ultimate Fighting Championship female fighters', who: () => membersOf('Ultimate Fighting Championship female fighters') },
  {
    id: 'ufcelse', sport: 'ufc', from: 'Categories: champions of Strikeforce, World Extreme Cagefighting, Bellator, Pride',
    who: async () => both(new Set([
      ...(await membersOf('Strikeforce (mixed martial arts) champions', 'World Extreme Cagefighting champions', 'Bellator MMA champions', 'Pride Fighting Championships champions')),
      ...(await championsElsewhere()),
    ]), await inTheUfc()),
  },
  { id: 'ufcbelt', sport: 'ufc', from: 'Category: People awarded a black belt in Brazilian jiu-jitsu, and the fighters’ own articles', who: async () => new Set([...both(await membersOf('People awarded a black belt in Brazilian jiu-jitsu'), await inTheUfc()), ...(await saying(hasBlackBelt))]) },
  from('ufcbrazil', ['Q155'], /Brazil/, 'Brazilian'),
  from('ufcsoviet', SOVIET, /Soviet|USSR|SSR|Russia|Georgia|Ukraine|Kazakh|Kyrgyz|Armenia|Azerbaijan|Uzbek|Tajik|Turkmen|Belarus|Moldova|Lithuania|Latvia|Estonia/, 'Russian', 'Georgian', 'Ukrainian', 'Kazakhstani', 'Kyrgyzstani', 'Armenian', 'Azerbaijani', 'Uzbekistani', 'Tajikistani', 'Belarusian', 'Moldovan', 'Lithuanian', 'Latvian', 'Estonian'),
  from('ufcbritish', ['Q145', 'Q27'], /England|Scotland|Wales|United Kingdom|\bUK\b|Ireland/, 'British', 'English', 'Scottish', 'Welsh', 'Irish', 'Northern Irish', 'Male mixed martial artists from Northern Ireland'),
  from('ufcdown', ['Q408', 'Q664'], /Australia|New Zealand/, 'Australian', 'New Zealand'),
  from('ufclatin', LATIN, /^\s*(?:Mexico|Argentina|Chile|Peru|Ecuador|Colombia|Venezuela|Bolivia|Paraguay|Uruguay|Cuba|Dominican Republic|Puerto Rico|Costa Rica|Panama|Guatemala|Honduras|El Salvador|Nicaragua|Haiti)/, 'Mexican', 'Argentine', 'Chilean', 'Peruvian', 'Ecuadorian', 'Colombian', 'Venezuelan', 'Bolivian', 'Paraguayan', 'Uruguayan', 'Cuban', 'Dominican Republic', 'Puerto Rican', 'Costa Rican', 'Panamanian', 'Guatemalan', 'Honduran', 'Salvadoran', 'Nicaraguan'),
  { id: 'ufcafrica', sport: 'ufc', from: 'Wikidata place of birth', who: async () => new Set([...(await bornIn('africa', await inTheUfc())), ...(await bornAt(/South Africa|Nigeria|Cameroon|Morocco|Egypt|Congo|Zaire|Angola|Algeria|Tunisia|Ghana|Senegal|Zimbabwe|Uganda|Kenya/))]) },
  { id: 'ufceurope', sport: 'ufc', from: 'Wikidata place of birth', who: async () => new Set([...(await bornIn('europe', await inTheUfc())), ...(await bornAt(EUROPE))]) },
  // Olympedia lists everybody who went, which Wikidata's own list of events does not.
  does('ufcolympic', '?p wdt:P8286 ?olympedia .'),
  {
    // Called an actor, or in the cast of a film or a series that is not a documentary. Two questions, because one of both is too slow for Wikidata.
    id: 'ufcactor', sport: 'ufc', from: 'Wikidata',
    who: async () => {
      const all = await inTheUfc();
      return new Set([
        ...(await those(all, '?p wdt:P106 ?job . VALUES ?job { wd:Q33999 wd:Q10800557 wd:Q10798782 }')),
        ...(await those(all, '?film wdt:P161 ?p ; wdt:P31 ?kind . VALUES ?kind { wd:Q11424 wd:Q5398426 wd:Q24869 wd:Q506240 wd:Q29168811 wd:Q202866 } FILTER NOT EXISTS { ?film wdt:P136 wd:Q93204 }')),
      ]);
    },
  },
  does('ufcwrestler', '?p wdt:P106 wd:Q13474373 .'),
];

/** What people call them, by article title, where the article's name is another. */
export const NICKNAMES: Record<string, string[]> = {
  'Alex Albon': ['Alexander Albon'],
  'Mirko Cro Cop': ['Mirko Filipović', 'Cro Cop'],
  'Maurício Rua': ['Shogun Rua'],
  'Antônio Rodrigo Nogueira': ['Minotauro Nogueira', 'Big Nog'],
  'Antônio Rogério Nogueira': ['Minotouro', 'Little Nog'],
  'Ronaldo Souza': ['Jacaré Souza'],
  'Antônio Silva (fighter)': ['Bigfoot Silva'],
  'Benson Henderson': ['Ben Henderson', 'Smooth Henderson'],
  'Georges St-Pierre': ['GSP', 'George St Pierre'],
  'Zhang Weili': ['Weili Zhang'],
  'Yan Xiaonan': ['Xiaonan Yan'],
  'Li Jingliang': ['Jingliang Li'],
  'Song Yadong': ['Yadong Song'],
  'Alexander Volkanovski': ['Alex Volkanovski', 'Volk'],
  'Zhou Guanyu': ['Guanyu Zhou'],
  'Sergio Pérez': ['Checo Perez'],
  'Birabongse Bhanudej': ['Prince Bira'],
  'Rampage Jackson': ['Quinton Jackson'],
  'Donald Cerrone': ['Cowboy Cerrone'],
  'Stephen Thompson (fighter)': ['Wonderboy Thompson'],
  'Jon Jones': ['Bones Jones'],
  'Israel Adesanya': ['Izzy Adesanya', 'The Last Stylebender'],
  'Demetrious Johnson': ['Mighty Mouse', 'DJ Johnson'],
  'Junior dos Santos': ['JDS', 'Cigano'],
  'Rafael dos Anjos': ['RDA'],
  "Sean O'Malley (fighter)": ['Suga Sean'],
  'Paddy Pimblett': ['Paddy the Baddy'],
  'Charles Oliveira': ['Do Bronx'],
  'Joanna Jędrzejczyk': ['Joanna Champion'],
  'Tony Ferguson': ['El Cucuy'],
  'Chuck Liddell': ['The Iceman'],
  'Daniel Cormier': ['DC Cormier'],
  'Khamzat Chimaev': ['Borz'],
  'Alex Pereira': ['Poatan'],
  'Dricus du Plessis': ['DDP', 'Stillknocks'],
  'Jan Błachowicz': ['Jan Blachowicz'],
  'Robert Whittaker (fighter)': ['Bobby Knuckles'],
  'Mark Hunt': ['Super Samoan'],
  'Derrick Lewis': ['The Black Beast'],
  'Roy Nelson': ['Big Country'],
  'Matt Riddle': ['Riddle'],
  'Anderson Silva': ['The Spider'],
  'Wanderlei Silva': ['The Axe Murderer'],
  'Randy Couture': ['The Natural'],
  'Tito Ortiz': ['Huntington Beach Bad Boy'],
  'Conor McGregor': ['The Notorious'],
  'Khabib Nurmagomedov': ['The Eagle'],
  'Dustin Poirier': ['The Diamond'],
  'Justin Gaethje': ['The Highlight'],
  'Max Holloway': ['Blessed Holloway'],
  'José Aldo': ['Jose Aldo Junior'],
  'Kamaru Usman': ['The Nigerian Nightmare'],
  'Francis Ngannou': ['The Predator'],
  'Cris Cyborg': ['Cristiane Justino', 'Cris Justino'],
  'Valentina Shevchenko': ['Bullet Shevchenko'],
  'Michelle Waterson-Gomez': ['Karate Hottie'],
  'The Korean Zombie': ['Chan Sung Jung', 'Jung Chan-sung'],
};
