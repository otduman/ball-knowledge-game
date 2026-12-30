import { describe, expect, it } from 'vitest';
import { searchPlayers } from '../src/engine/search';
import { findTyped, normalize, slugify } from '../src/util/text';

describe('text normalisation', () => {
  it('folds diacritics', () => {
    expect(normalize('Luka Modrić')).toBe('lukamodric');
    expect(normalize('Darwin Núñez')).toBe('darwinnunez');
    expect(normalize('Kylian Mbappé')).toBe('kylianmbappe');
  });

  it('folds letters that are not just a letter with a mark on it', () => {
    expect(normalize('Martin Ødegaard')).toBe('martinodegaard');
    expect(normalize('Łukasz Fabiański')).toBe('lukaszfabianski');
    expect(normalize('Hakan Çalhanoğlu İ ı')).toBe('hakancalhanogluii');
  });

  it('finds what was typed in a name, whatever its accents and spaces', () => {
    const part = (name: string, typed: string) => name.slice(...(findTyped(name, typed) ?? [0, 0]));
    expect(part('Nikola Jokić', 'jokic')).toBe('Jokić');
    expect(part('Martin Ødegaard', 'odeg')).toBe('Ødeg');
    expect(part("Shaquille O'Neal", 'oneal')).toBe("O'Neal");
    expect(findTyped('Pelé', 'messi')).toBeNull();
  });

  it('produces hyphenated slugs', () => {
    expect(slugify("Samuel Eto'o")).toBe('samuel-eto-o');
    expect(slugify('Žydrūnas Ilgauskas')).toBe('zydrunas-ilgauskas');
  });
});

describe('searchPlayers', () => {
  it('stays silent until the query is long enough to be a real guess', () => {
    // The picker used to answer the board for you: "ha" listed Haaland and
    // Harden, so an unknown cell was solvable by reading the options.
    expect(searchPlayers('m')).toEqual([]);
    expect(searchPlayers('ha')).toEqual([]);
    expect(searchPlayers('mes')).toEqual([]);
    expect(searchPlayers('mess').map((a) => a.name)).toContain('Lionel Messi');
  });

  it('finds a player by surname prefix', () => {
    const names = searchPlayers('haal').map((a) => a.name);
    expect(names).toContain('Erling Haaland');
  });

  it('matches accented names typed without accents', () => {
    expect(searchPlayers('modric').map((a) => a.name)).toContain('Luka Modrić');
    expect(searchPlayers('nunez').map((a) => a.name)).toContain('Darwin Núñez');
  });

  it('matches nicknames and alternate spellings', () => {
    expect(searchPlayers('chicharito').map((a) => a.name)).toContain('Javier Hernández');
    expect(searchPlayers('greek freak').map((a) => a.name)).toContain('Giannis Antetokounmpo');
  });

  it('ranks the exact name above incidental substring matches', () => {
    const first = searchPlayers('messi')[0];
    expect(first?.name).toBe('Lionel Messi');
  });

  it('honours the exclude set so a used athlete cannot reappear', () => {
    const messi = searchPlayers('messi')[0]!;
    const again = searchPlayers('messi', { exclude: new Set([messi.id]) });
    expect(again.map((a) => a.id)).not.toContain(messi.id);
  });

  it('finds a very short name once all of it is typed', () => {
    expect(searchPlayers('edu', { sport: 'football' }).map((a) => a.name)).toContain('Edu');
  });

  it('knows far more than the players who answer something today', () => {
    for (const [sport, name] of [['football', 'Emile Heskey'], ['football', 'Titus Bramble'], ['nba', 'Brian Scalabrine'], ['nba', 'Kwame Brown'], ['nba', 'Boban Marjanović'], ['football', 'Martin Ødegaard']] as const) {
      expect(searchPlayers(name, { sport, limit: 4 }).map((a) => a.name), name).toContain(name);
    }
  });

  it('puts the famous one first when several share a word', () => {
    expect(searchPlayers('bellingham')[0]?.name).toBe('Jude Bellingham');
    expect(searchPlayers('curry', { sport: 'nba' })[0]?.name).toBe('Stephen Curry');
    expect(searchPlayers('james', { sport: 'nba' })[0]?.name).toBe('LeBron James');
    expect(searchPlayers('ronaldo', { sport: 'football', limit: 4 }).map((a) => a.name)).toEqual(expect.arrayContaining(['Ronaldo', 'Cristiano Ronaldo']));
  });

  it('respects the result limit', () => {
    expect(searchPlayers('ande', { limit: 3 }).length).toBeLessThanOrEqual(3);
  });
});

describe('who can be found', () => {
  const finds = (name: string, sport: string) => searchPlayers(name, { sport, limit: 4 }).some((p) => p.name === name);

  it('includes good players who answer nothing', () => {
    expect(finds('Jan Oblak', 'football')).toBe(true);
    expect(finds('Naz Reid', 'nba')).toBe(true);
  });

  it('leaves out people famous for something else', () => {
    for (const name of ['Albert Camus', 'Niels Bohr', 'Sean Connery', 'Jason Statham', 'O. J. Simpson']) {
      expect(finds(name, 'football'), name).toBe(false);
    }
  });
});
