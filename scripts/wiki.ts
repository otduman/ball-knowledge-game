/**
 * Polite, cached access to Wikipedia and Wikidata, shared by the roster scripts.
 *
 * Wikimedia rate-limits anonymous clients, so requests are spaced out and a 429
 * waits as long as the server asks. Responses are cached on disk because a full
 * run takes around fifteen minutes and almost never fails on the first request.
 * Delete `.cache/wiki` to refetch — that is how transfers are picked up.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const UA = 'trivia-data-script/1.0';
const CACHE = resolve(process.cwd(), '.cache/wiki');
/** Wikimedia lets a script without a name and address ask ten times a minute. */
const SPACING_MS = 6200;
const ATTEMPTS = 8;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
let lastRequest = 0;

/** Wikidata sometimes stops sending in the middle of a long answer. */
function parsed<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** Throws when every attempt fails: a silently dropped batch looks like missing data. */
export async function getJson<T>(url: string, { fresh = false } = {}): Promise<T> {
  const file = resolve(CACHE, `${createHash('sha1').update(url).digest('hex')}.json`);
  if (!fresh && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as T;

  let status = 'no response';
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    await sleep(Math.max(0, lastRequest + SPACING_MS - Date.now()));
    lastRequest = Date.now();
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    }).catch(() => null);
    if (res?.ok) {
      const text = await res.text();
      const data = parsed<T & { error?: { info: string } }>(text);
      if (data && !data.error) {
        if (!fresh) {
          mkdirSync(CACHE, { recursive: true });
          writeFileSync(file, text, 'utf8');
        }
        return data;
      }
      // "Search is currently too busy" arrives as a 200 with an error inside.
      status = data?.error?.info ?? 'cut off halfway';
    } else {
      status = `HTTP ${res?.status ?? 'error'}`;
    }
    const asked = Number(res?.headers.get('retry-after') ?? 0);
    await sleep(Math.max(asked, 10 * attempt) * 1000);
  }
  throw new Error(`gave up (${status}): ${url.slice(0, 140)}`);
}

export interface Page {
  title: string;
  qid?: string;
  /** Visible categories, without the "Category:" prefix. */
  categories: string[];
}

interface ApiPage {
  title: string;
  missing?: boolean;
  pageprops?: { wikibase_item?: string };
  categories?: Array<{ title: string }>;
}
interface ApiResponse {
  continue?: Record<string, string>;
  query?: {
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
    pages?: ApiPage[];
  };
}

const PROPS =
  'format=json&formatversion=2&prop=categories|pageprops&ppprop=wikibase_item&clshow=!hidden&cllimit=max';

async function collect(params: string): Promise<{ pages: Map<string, Page>; follow: (t: string) => string }> {
  const pages = new Map<string, Page>();
  const moved = new Map<string, string>();
  let next: Record<string, string> | undefined;
  do {
    const tail = next ? `&${new URLSearchParams(next)}` : '';
    const data = await getJson<ApiResponse>(
      `https://en.wikipedia.org/w/api.php?action=query&${PROPS}&${params}${tail}`,
    );
    for (const m of [...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])]) moved.set(m.from, m.to);
    for (const p of data.query?.pages ?? []) {
      if (p.missing) continue;
      const page = pages.get(p.title) ?? { title: p.title, categories: [] };
      page.qid = p.pageprops?.wikibase_item ?? page.qid;
      page.categories.push(...(p.categories ?? []).map((c) => c.title.replace(/^Category:/, '')));
      pages.set(p.title, page);
    }
    next = data.continue;
  } while (next);
  const follow = (title: string): string => {
    let at = title;
    for (let hops = 0; hops < 4 && moved.has(at); hops++) at = moved.get(at) as string;
    return at;
  };
  return { pages, follow };
}

/** Pages by title, following redirects. Keyed by the title that was asked for. */
export async function pagesByTitle(titles: readonly string[]): Promise<Map<string, Page>> {
  const out = new Map<string, Page>();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const { pages, follow } = await collect(`redirects=1&titles=${encodeURIComponent(batch.join('|'))}`);
    for (const title of batch) {
      const page = pages.get(follow(title));
      if (page) out.set(title, page);
    }
    console.log(`  pages ${Math.min(i + 50, titles.length)}/${titles.length}`);
  }
  return out;
}

export async function searchPages(text: string): Promise<Page[]> {
  const { pages } = await collect(`generator=search&gsrlimit=6&gsrsearch=${encodeURIComponent(text)}`);
  return [...pages.values()];
}

export type Binding = Record<string, { value: string } | undefined>;

export async function sparql(query: string): Promise<Binding[]> {
  const data = await getJson<{ results: { bindings: Binding[] } }>(
    `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`,
  );
  return data.results.bindings;
}
