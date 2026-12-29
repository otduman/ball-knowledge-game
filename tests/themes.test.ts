import { describe, expect, it } from 'vitest';
import people from '../scripts/people.json';
import { CLUB_SOURCES, HONOUR_SOURCES } from '../scripts/career-sources';
import { CLUBS, HONOURS } from '../src/data/career';
import { ATHLETES } from '../src/data/rosters';
import type { SportId } from '../src/data/types';
import { nameParts, questionIn, questionKeys, usesDecade } from '../src/engine/categories';
import { famousCount, isFamous } from '../src/engine/fame';
import { buildBoard, isSpelling, nested } from '../src/engine/grid';
import { LEVELS, THEMED_FROM } from '../src/engine/levels';
import { poolFor } from '../src/engine/pools';
import { THEMES, isThemed, questionsFor } from '../src/engine/themes';

const named = (name: string) => {
  const hit = ATHLETES.find((a) => a.name === name);
  if (!hit) throw new Error(`${name} is not in the roster`);
  return hit;
};
const YEAR = Array.from({ length: 365 }, (_, i) => buildBoard(i + 1));

describe('which word is the surname', () => {
  const family = (name: string) => nameParts(name).at(-1);

  it('keeps a hyphen or apostrophe inside the surname', () => {
    expect(family('Shai Gilgeous-Alexander')).toBe('gilgeousalexander');
    expect(family('Kentavious Caldwell-Pope')).toBe('caldwellpope');
    expect(family("Shaquille O'Neal")).toBe('oneal');
  });

  it('ignores Jr, and reads family-name-first names in the right order', () => {
    expect(family('Michael Porter Jr')).toBe('porter');
    expect(nameParts('Son Heung-min')).toEqual(['heungmin', 'son']);
    expect(nameParts('Yao Ming')).toEqual(['ming', 'yao']);
  });
});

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

describe('themed rows', () => {
  it('asks each sport its own question, and judges each by that question', () => {
    const board = YEAR.find((b) => b.rows.some((r) => r.group === 'switched'))!;
    const row = board.rows.find((r) => r.group === 'switched')!;
    const [football, nba] = board.cols.map((col) => questionIn(row, col).label);
    expect(football).not.toBe(nba);
    for (const col of board.cols) {
      const sport = col.id.replace('sport:', '') as SportId;
      for (const athlete of poolFor(row, col)) {
        expect(row.parts!.filter((p) => athlete.clubs?.includes(p)), athlete.name).toHaveLength(2);
        expect(athlete.sport).toBe(sport);
      }
    }
  });

  it('has plenty to ask on the two hardest rows', () => {
    for (const level of LEVELS.filter((l) => l.depth >= THEMED_FROM)) {
      for (const sport of ['football', 'nba'] as const) {
        const total = THEMES.reduce((n, theme) => n + questionsFor(theme, sport, level).length, 0);
        expect(total, `row ${level.depth} ${sport}`).toBeGreaterThanOrEqual(60);
      }
    }
  });
});

describe('a year of boards', () => {
  it('can always be drawn, years out and for practice boards too', () => {
    // A board that cannot be drawn is a blank page for everyone that day.
    for (let day = 1; day <= 2000; day++) expect(() => buildBoard(day), `day ${day}`).not.toThrow();
    for (let variant = 1; variant <= 200; variant++) expect(() => buildBoard(350, variant)).not.toThrow();
  }, 30_000);

  it('gives every cell enough answers a casual fan has heard of', () => {
    const thin: string[] = [];
    for (const board of YEAR) {
      board.rows.forEach((row, i) => {
        for (const col of board.cols) {
          const n = famousCount(poolFor(row, col));
          if (n < LEVELS[i]!.minFamous) thin.push(`day ${board.number} row ${i + 1}: ${questionIn(row, col).label} (${n})`);
        }
      });
    }
    expect(thin).toEqual([]);
  });

  it('themes the bottom rows and at least one above them', () => {
    for (const board of YEAR) {
      const themed = board.rows.map(isThemed);
      expect(themed.slice(THEMED_FROM - 1).every(Boolean), `day ${board.number}`).toBe(true);
      expect(themed.slice(0, THEMED_FROM - 1).some(Boolean), `day ${board.number}`).toBe(true);
    }
  });

  it('never repeats a theme, a club or an honour on one board', () => {
    for (const board of YEAR) {
      const parts = board.rows.flatMap((r) => r.parts ?? []);
      expect(new Set(parts).size, `day ${board.number}`).toBe(parts.length);
      expect(new Set(board.rows.map((r) => r.group)).size, `day ${board.number}`).toBe(board.rows.length);
    }
  });

  it('never lets one cell give away another in its column', () => {
    for (const board of YEAR) {
      board.rows.forEach((row, i) => {
        for (const other of board.rows.slice(i + 1)) {
          expect(nested(row, other, board.cols), `day ${board.number}: ${row.id} / ${other.id}`).toBe(false);
        }
      });
    }
  });

  it('rations spelling to one row, near the top, on about half the boards', () => {
    const perBoard = YEAR.map((b) => b.rows.filter(isSpelling).length);
    expect(Math.max(...perBoard)).toBe(1);
    for (const board of YEAR) expect(board.rows.slice(THEMED_FROM - 1).some(isSpelling)).toBe(false);
    const share = perBoard.filter(Boolean).length / YEAR.length;
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.6);
  });

  it('asks about a decade at most once, and not on every board', () => {
    const perBoard = YEAR.map((b) => b.rows.filter(usesDecade).length);
    expect(Math.max(...perBoard)).toBe(1);
    const share = perBoard.filter(Boolean).length / YEAR.length;
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.75);
    for (const row of YEAR.flatMap((b) => b.rows)) {
      const text = [row.label, ...Object.values(row.ask ?? {}).map((ask) => ask.label)].join(' ');
      expect(/\b(19|20)\d0s?\b/.test(text), text).toBe(usesDecade(row));
    }
  });

  it('does not end every board the same way', () => {
    const last = YEAR.filter((b) => b.rows.at(-1)!.group === 'switched').length / YEAR.length;
    expect(last).toBeLessThan(0.7);
  });

  it('almost never asks the same question twice in a week', () => {
    let repeats = 0;
    let asked = 0;
    YEAR.forEach((board, i) => {
      const recent = new Set(YEAR.slice(Math.max(0, i - 6), i).flatMap((b) => b.rows.flatMap(questionKeys)));
      for (const key of board.rows.flatMap(questionKeys)) {
        asked++;
        if (recent.has(key)) repeats++;
      }
    });
    expect(repeats / asked).toBeLessThan(0.02);
  });

  it('spreads the themes around', () => {
    const seen = new Map<string, number>();
    for (const row of YEAR.flatMap((b) => b.rows).filter(isThemed)) seen.set(row.group, (seen.get(row.group) ?? 0) + 1);
    for (const theme of THEMES) expect(seen.get(theme.id) ?? 0, theme.label).toBeGreaterThan(20);
  });
});

describe('fame', () => {
  it('means someone a casual fan would name', () => {
    for (const name of ['Lionel Messi', 'David Beckham', 'LeBron James', 'Michael Jordan', 'Stephen Curry']) {
      expect(isFamous(named(name)), name).toBe(true);
    }
    expect(isFamous(named('Zaza Pachulia'))).toBe(false);
  });
});
