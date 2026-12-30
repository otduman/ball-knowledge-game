import { describe, expect, it } from 'vitest';
import people from '../scripts/people.json';
import { CLUB_SOURCES, HONOUR_SOURCES } from '../scripts/career-sources';
import { CLUBS, HONOURS } from '../src/data/career';
import { ATHLETES } from '../src/data/rosters';
import { PLAYERS } from '../src/data/players';
import { isFamous } from '../src/engine/fame';

const named = (name: string) => {
  const hit = ATHLETES.find((a) => a.name === name);
  if (!hit) throw new Error(`${name} is not in the roster`);
  return hit;
};

describe('who each athlete is', () => {
  it('ties every athlete to one article, and no two to the same one', () => {
    const map = people as Record<string, string>;
    expect(ATHLETES.filter((a) => !map[a.id]).map((a) => a.id)).toEqual([]);
    const owner = new Map<string, string>();
    const shared: string[] = [];
    for (const [id, title] of Object.entries(map)) {
      if (owner.has(title)) shared.push(`${title}: ${owner.get(title)} and ${id}`);
      owner.set(title, id);
    }
    expect(shared).toEqual([]);
  });

  it('has the right birth year for players once confused with a namesake', () => {
    const years = Object.fromEntries(
      ['Sergio Ramos', 'Harry Maguire', 'Rodri', 'Marcelo', 'Rafael Marquez', 'Michael Owen', 'Xavi',
        'Park Ji-sung', 'David Beckham', 'Ronaldo', 'Ronaldinho', 'Cristiano Ronaldo', 'Larry Nance',
      ].map((n) => [n, named(n).birthYear]),
    );
    expect(years).toEqual({
      'Sergio Ramos': 1986, 'Harry Maguire': 1993, Rodri: 1996, Marcelo: 1988, 'Rafael Marquez': 1979,
      'Michael Owen': 1979, Xavi: 1980, 'Park Ji-sung': 1981, 'David Beckham': 1975, Ronaldo: 1976,
      Ronaldinho: 1980, 'Cristiano Ronaldo': 1985, 'Larry Nance': 1959,
    });
  });

  it('knows every birth year, and none is out of range', () => {
    const bad = ATHLETES.filter((a) => !a.birthYear || a.birthYear < 1900 || a.birthYear > 2010);
    expect(bad.map((a) => `${a.name}=${a.birthYear}`)).toEqual([]);
  });
});

describe('clubs and honours', () => {
  it('has a source for every one, and enough players in each to be worth asking', () => {
    for (const club of CLUBS) {
      expect(CLUB_SOURCES[club.id], club.label).toBeDefined();
      expect(ATHLETES.filter((a) => a.clubs?.includes(club.id)).length, club.label).toBeGreaterThanOrEqual(20);
    }
    for (const honour of HONOURS) {
      expect(HONOUR_SOURCES[honour.id], honour.label).toBeDefined();
      expect(ATHLETES.filter((a) => a.honours?.includes(honour.id)).length, honour.label).toBeGreaterThanOrEqual(20);
    }
  });

  it('keeps each athlete to the clubs of their own sport', () => {
    const sportOf = new Map([...CLUBS, ...HONOURS].map((x) => [x.id, x.sport]));
    const stray = ATHLETES.filter((a) => [...(a.clubs ?? []), ...(a.honours ?? [])].some((id) => sportOf.get(id) !== a.sport));
    expect(stray.map((a) => a.name)).toEqual([]);
  });

  // Clifton McNeely, the first No. 1 pick, never played professionally.
  it('knows where everyone plays', () => {
    expect(ATHLETES.filter((a) => !a.positions?.length && a.name !== 'Clifton McNeely').map((a) => a.name)).toEqual([]);
    for (const name of ['Neymar', 'Luis Figo', 'Gareth Bale', 'George Best']) {
      expect(named(name).positions, name).toContain('winger');
    }
    expect(named('Kaka').positions).toContain('midfielder');
  });

  it('accepts the careers everyone knows', () => {
    const clubs: Record<string, string[]> = {
      'David Beckham': ['rma', 'mun', 'mil', 'psg'],
      'Cristiano Ronaldo': ['rma', 'mun', 'juv'],
      Ronaldo: ['rma', 'bar', 'int', 'mil'],
      Ronaldinho: ['bar', 'mil', 'psg'],
      'Lionel Messi': ['bar', 'psg'],
      'Thierry Henry': ['ars', 'bar', 'juv'],
      'LeBron James': ['cle', 'mia', 'lal'],
      "Shaquille O'Neal": ['lal', 'mia', 'cle', 'bos', 'phx'],
      'Michael Jordan': ['chi'],
      'Kevin Durant': ['okc', 'gsw', 'bkn', 'phx'],
      'Jason Kidd': ['dal', 'phx', 'bkn', 'nyk'],
      'Wilt Chamberlain': ['gsw', 'phi', 'lal'],
    };
    for (const [name, ids] of Object.entries(clubs)) {
      expect(named(name).clubs ?? [], name).toEqual(expect.arrayContaining(ids));
    }
    const honours: Record<string, string[]> = {
      'Lionel Messi': ['wc', 'cl', 'bdo'],
      'Zinedine Zidane': ['wc', 'cl', 'eur', 'bdo'],
      'LeBron James': ['as', 'mvp', 'fmvp', 'gold', 'no1'],
      'Kobe Bryant': ['as', 'mvp', 'fmvp', 'gold', 'hof'],
    };
    for (const [name, ids] of Object.entries(honours)) {
      expect(named(name).honours ?? [], name).toEqual(expect.arrayContaining(ids));
    }
  });

  it('does not hand out careers nobody had', () => {
    expect(named('Lionel Messi').clubs).not.toContain('rma');
    expect(named('Ronaldinho').clubs).not.toContain('rma');
    expect(named('Cristiano Ronaldo').honours).not.toContain('wc');
    expect(named('Michael Jordan').clubs).not.toContain('lal');
    expect(named('Charles Barkley').honours).not.toContain('fmvp');
    expect(named('Larry Nance').honours ?? []).not.toContain('mvp');
  });
});

describe('fame', () => {
  it('means someone a casual fan would name', () => {
    const famous = (name: string) => PLAYERS.some((p) => p.name === name && isFamous(p));
    for (const name of ['Lionel Messi', 'David Beckham', 'LeBron James', 'Michael Jordan', 'Stephen Curry']) {
      expect(famous(name), name).toBe(true);
    }
    expect(famous('Zaza Pachulia')).toBe(false);
  });
});
