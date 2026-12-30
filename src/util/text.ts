/** Letters that are not a plain letter with a mark on it, so taking the mark off leaves them as they are. */
const LETTERS: Record<string, string> = { ı: 'i', ø: 'o', æ: 'ae', œ: 'oe', ð: 'd', đ: 'd', þ: 'th', ß: 'ss', ł: 'l', ə: 'e' };

/**
 * Plain lower-case letters, so that "Modric" matches "Modrić" and "Odegaard"
 * matches "Ødegaard". `\p{M}` covers every combining mark class, which is why
 * the input is decomposed with NFD first.
 */
function plain(value: string): string {
  // Most names have no such letters, and this runs over all 22,000 of them.
  if (/^[\x20-\x7e]*$/.test(value)) return value.toLowerCase();
  return value.toLowerCase().replace(/[ıøæœðđþßłə]/g, (c) => LETTERS[c] as string).normalize('NFD').replace(/\p{M}/gu, '');
}

/** Search key: letters and digits only, diacritics folded, lowercased. */
export function normalize(value: string): string {
  return plain(value).replace(/[^a-z0-9]/g, '');
}

/** URL/id-safe slug with hyphen separators. */
export function slugify(value: string): string {
  return plain(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Splits a display name into searchable word tokens (diacritics folded). */
export function tokens(value: string): string[] {
  return plain(value).split(/[^a-z0-9]+/).filter(Boolean);
}

/** Where the typed letters are in a name, as [start, end), whatever its accents, spaces and dots. */
export function findTyped(name: string, typed: string): [number, number] | null {
  const query = normalize(typed);
  if (!query) return null;
  let folded = '';
  const from: number[] = [];
  let i = 0;
  for (const letter of name) {
    for (const c of normalize(letter)) {
      folded += c;
      from.push(i);
    }
    i += letter.length;
  }
  const at = folded.indexOf(query);
  if (at < 0) return null;
  return [from[at] as number, (from[at + query.length - 1] as number) + 1];
}
