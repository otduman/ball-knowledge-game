/**
 * Ties every athlete to one Wikipedia article and writes scripts/people.json.
 *
 * Run: npx vite-node scripts/resolve-people.ts
 *
 * Entries already in people.json are kept as long as they still pass the
 * checks, so a correction made by hand survives a re-run. Anything missing or
 * failing is searched for. Whatever is left is printed, and must be filled in
 * by hand: a title in people.json is enough.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ATHLETES } from '../src/data/rosters';
import type { Athlete } from '../src/data/types';
import { birthYearOf, fold, playsSport, sameName } from './identity';
import type { Page } from './wiki';
import { pagesByTitle, searchPages } from './wiki';

const FILE = 'scripts/people.json';

async function main(): Promise<void> {
  const people: Record<string, string> = existsSync(FILE)
    ? (JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>)
    : {};
  const pages = await pagesByTitle([...new Set(ATHLETES.map((a) => people[a.id] ?? a.name))]);

  const found = new Map<string, Page>();
  const owner = new Map<string, string>();
  const claim = (athlete: Athlete, page: Page): void => {
    found.set(athlete.id, page);
    owner.set(page.title, athlete.id);
  };

  // The exact title first, so Cristiano Ronaldo keeps his page when a plain
  // "Ronaldo" has also been pointed at it.
  const exact = (a: Athlete, p: Page) => (fold(p.title) === fold(a.name) ? 0 : 1);
  const seeded = ATHLETES.flatMap((athlete) => {
    const page = pages.get(people[athlete.id] ?? athlete.name);
    return page ? [{ athlete, page }] : [];
  }).sort((x, y) => exact(x.athlete, x.page) - exact(y.athlete, y.page));

  for (const { athlete, page } of seeded) {
    // A title written into people.json is trusted on the name (Romerito, Metta
    // Sandiford-Artest); one guessed from the roster name is not.
    const named = people[athlete.id] !== undefined || sameName(page, athlete);
    if (named && playsSport(page, athlete) && !owner.has(page.title)) claim(athlete, page);
  }

  const missing = ATHLETES.filter((a) => !found.has(a.id));
  console.log(`${found.size} already tied to a page, searching for ${missing.length}`);
  const unresolved: string[] = [];
  for (const athlete of missing) {
    const kind = athlete.sport === 'nba' ? 'basketball player' : 'footballer';
    const hit = (await searchPages(`${athlete.name} ${kind} ${athlete.country}`)).find(
      (p) => playsSport(p, athlete) && sameName(p, athlete) && !owner.has(p.title),
    );
    if (hit) claim(athlete, hit);
    else unresolved.push(`${athlete.id} (${athlete.country})`);
    console.log(`  ${athlete.name} (${athlete.country}) -> ${hit ? `${hit.title}, ${birthYearOf(hit)}` : 'NOT FOUND'}`);
  }

  const out = Object.fromEntries(
    ATHLETES.flatMap((a) => {
      const page = found.get(a.id);
      return page ? [[a.id, page.title]] : [];
    }),
  );
  writeFileSync(FILE, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  console.log(`\nresolved ${Object.keys(out).length}/${ATHLETES.length}`);
  if (unresolved.length > 0) {
    console.log(`fill in by hand:\n  ${unresolved.join('\n  ')}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('resolve failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
