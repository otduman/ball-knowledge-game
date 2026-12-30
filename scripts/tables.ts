/** What the list builders share: reading Wikipedia's tables, and the shapes of a question's sources. */
import type { SportId } from '../src/data/types';
import { getJson } from './wiki';

export type People = Set<string>;
export const both = (a: People, b: People): People => new Set([...a].filter((q) => b.has(q)));

export interface Found {
  /** Article title. */
  title: string;
  /** What the table says about them: goals, points, a year. */
  note: string;
}

export interface Source {
  id: string;
  sport: SportId;
  article: string;
  /** How many different people the article itself says there are, where it does. */
  expect?: number;
  /** Named in the article but not asked for, by article title. */
  leaveOut?: readonly string[];
  /** For people listed more than once: count the times, or keep the first and best. */
  repeats?: 'count' | 'best';
  read(text: string): Found[];
  /** Only these people count: for tables that name others too, or by a name somebody else has. */
  among?(): Promise<Set<string>>;
}

/** The text from one heading to the next of the same level. */
export function section(text: string, heading: string): string {
  const lines = text.split('\n');
  const level = (/^=+/.exec(heading) as RegExpExecArray)[0].length;
  const start = lines.findIndex((l) => l.replace(/\s/g, '') === heading.replace(/\s/g, ''));
  if (start < 0) throw new Error(`no section ${heading}`);
  let end = lines.findIndex((l, i) => i > start && (/^=+/.exec(l)?.[0].length ?? 99) <= level);
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join('\n');
}

export function clean(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[\s\S]*?<\/ref>/g, '');
}

export const rowsOf = (text: string): string[] => clean(text).split(/\n\|-[^\n]*/);

/** The first person named in a piece of a table row, as an article title. */
export function person(row: string): string | null {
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

export const NAME_CELL = /sortname|data-sort-value="[^"]+"[^\n]*\[\[|scope="?row"?[^\n]*\[\[/i;

/** People in rows that pass, one entry per row; the note comes from the whole row. */
export function read(text: string, note: (row: string) => string | null, nameCell: RegExp = NAME_CELL): Found[] {
  const out: Found[] = [];
  for (const row of rowsOf(text)) {
    const line = row.split('\n').find((l) => nameCell.test(l));
    const title = line ? person(line) : null;
    const says = title ? note(row) : null;
    if (title && says !== null) out.push({ title, note: says });
  }
  return out;
}

export const YEAR = /\b(?:19|20)\d\d\b/;

/** A table that spans one year or tournament over several rows only names it once. */
export function carried(find: (row: string) => string | null): (row: string) => string | null {
  let last: string | null = null;
  return (row) => (last = find(row) ?? last);
}

/** Everybody with a flag beside their name, for lists that put several people in one row. */
export function flagged(row: string): string[] {
  return [...row.matchAll(/\{\{flag ?icon\|[^{}]*\}\}[\s']*\[\[([^\]|]+)/gi)].map((m) => (m[1] as string).trim());
}

export interface Group {
  id: string;
  sport: SportId;
  /** Where it comes from, for the record. */
  from: string;
  who(): Promise<People>;
  /** For a category that is not only for players: leave out whoever Wikidata does not call one. */
  playersOnly?: true;
}

export interface Revision { timestamp: string; slots: { main: { content: string } } }

/** Everybody a table of an article names, one to a row, by article title. */
export const rowNames = (text: string): string[] => rowsOf(text).flatMap((row) => person(row) ?? []);

export async function article(title: string): Promise<{ text: string; asOf: string }> {
  const data = await getJson<{ query: { pages: Array<{ missing?: boolean; revisions?: Revision[] }> } }>(
    'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1' +
      `&prop=revisions&rvprop=content|timestamp&rvslots=main&titles=${encodeURIComponent(title)}`,
  );
  const revision = data.query.pages[0]?.revisions?.[0];
  if (!revision) throw new Error(`no article ${title}`);
  return { text: revision.slots.main.content, asOf: revision.timestamp.slice(0, 10) };
}
