import { describe, expect, it } from 'vitest';
import raw from '../src/data/enrichment.json';
import { ENRICHMENT_STATS } from '../src/data/enrichment';
import { ATHLETES } from '../src/data/rosters';

const entries = raw.entries as unknown as Record<string, unknown>;

describe('enrichment data', () => {
  it('stores every entry as a 10-field tuple of the right types', () => {
    const malformed: string[] = [];
    for (const [id, value] of Object.entries(entries)) {
      if (!Array.isArray(value) || value.length !== 10) {
        malformed.push(`${id}: bad shape`);
        continue;
      }
      const [height, year, gender, reach, citizenships, city, capital, positions, clubs, honours] =
        value as unknown[];
      if (height !== null && typeof height !== 'number') malformed.push(`${id}: height`);
      if (year !== null && typeof year !== 'number') malformed.push(`${id}: year`);
      if (gender !== null && gender !== 'f' && gender !== 'm') malformed.push(`${id}: gender`);
      if (reach !== null && (typeof reach !== 'number' || reach < 1)) malformed.push(`${id}: reach`);
      if (citizenships !== null && (typeof citizenships !== 'number' || citizenships < 1)) {
        malformed.push(`${id}: citizenships`);
      }
      if (city !== null && typeof city !== 'string') malformed.push(`${id}: city`);
      if (capital !== 0 && capital !== 1) malformed.push(`${id}: capital`);
      if (positions !== null && (typeof positions !== 'string' || positions.length === 0)) {
        malformed.push(`${id}: positions`);
      }
      if ([clubs, honours].some((v) => v !== null && (typeof v !== 'string' || v.length === 0))) {
        malformed.push(`${id}: career`);
      }
    }
    expect(malformed).toEqual([]);
  });

  it('never records a birth city as a bare Wikidata QID', () => {
    // Unlabelled items come back as "Q20518844"; keyed as a city they would
    // silently clump unrelated athletes into one fake shared-birthplace group.
    const bare = ATHLETES.filter((a) => a.birthCity !== undefined && /^Q\d+$/.test(a.birthCity));
    expect(bare.map((a) => `${a.name}=${a.birthCity}`)).toEqual([]);
  });

  it('restricts "born in a capital" to national capitals', () => {
    const capitalBorn = (name: string) => ATHLETES.find((a) => a.name === name)?.bornInCapital === true;
    expect(capitalBorn('Kylian Mbappe')).toBe(true);   // Paris
    expect(capitalBorn('Robert Lewandowski')).toBe(true); // Warsaw
    // Regional capitals must NOT count. Manchester is the capital of Greater
    // Manchester, which once made 68% of footballers read as capital-born.
    expect(capitalBorn('Marcus Rashford')).toBe(false); // Manchester
    expect(capitalBorn('Wayne Rooney')).toBe(false);    // Liverpool
    expect(capitalBorn('Erling Haaland')).toBe(false);  // Leeds

    const share = ATHLETES.filter((a) => a.bornInCapital).length / ATHLETES.length;
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.35);
  });

  it('only references athletes that exist in the roster', () => {
    const ids = new Set(ATHLETES.map((a) => a.id));
    expect(Object.keys(entries).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('keeps positions inside their own sport', () => {
    // P413 is not confined to the sport an athlete is filed under: Michael
    // Jordan carries "outfielder" from his baseball detour. Anything outside
    // the fetch vocabulary is dropped, so no NBA player should read as a
    // goalkeeper and no footballer as a point guard.
    const BASKETBALL = new Set(['point guard', 'shooting guard', 'small forward',
      'power forward', 'center', 'guard', 'swingman', 'point forward']);
    // "Winger" is deliberately absent: basketball uses it for a wing player, so
    // it is genuinely shared rather than a football value leaking across.
    const FOOTBALL_ONLY = new Set(['goalkeeper', 'centre-back', 'full-back', 'defender',
      'midfielder', 'attacking midfielder', 'defensive midfielder', 'striker']);

    const strays: string[] = [];
    for (const a of ATHLETES) {
      for (const p of a.positions ?? []) {
        if (a.sport === 'nba' && FOOTBALL_ONLY.has(p)) strays.push(`${a.name}=${p}`);
        if (a.sport === 'football' && BASKETBALL.has(p)) strays.push(`${a.name}=${p}`);
      }
    }
    expect(strays).toEqual([]);
  });

  it('knows where the obvious players play', () => {
    // Wikidata calls van Dijk a "defender" some days and a "centre-back" others.
    const plays = (name: string) => ATHLETES.find((a) => a.name === name)?.positions ?? [];
    expect(plays('Gianluigi Buffon')).toEqual(['goalkeeper']);
    expect(plays('Virgil van Dijk').some((p) => p === 'defender' || p === 'centre-back')).toBe(true);
    expect(plays('Stephen Curry')).toContain('point guard');
    expect(plays('Erling Haaland').some((p) => p === 'forward' || p === 'striker')).toBe(true);
  });

  it('knows the position of most players in both sports', () => {
    for (const sport of ['football', 'nba'] as const) {
      const pool = ATHLETES.filter((a) => a.sport === sport);
      const placed = pool.filter((a) => a.positions !== undefined).length;
      expect(placed / pool.length, sport).toBeGreaterThan(0.85);
    }
  });

  it('keeps heights and birth years physically plausible', () => {
    const badHeight = ATHLETES.filter(
      (a) => a.heightCm !== undefined && (a.heightCm < 140 || a.heightCm > 240),
    );
    const badYear = ATHLETES.filter(
      (a) => a.birthYear !== undefined && (a.birthYear < 1900 || a.birthYear > 2012),
    );
    expect(badHeight.map((a) => `${a.name}=${a.heightCm}`)).toEqual([]);
    expect(badYear.map((a) => `${a.name}=${a.birthYear}`)).toEqual([]);
  });

  it('is filled in for nearly everyone', () => {
    const withHeight = ATHLETES.filter((a) => a.heightCm !== undefined).length;
    const withYear = ATHLETES.filter((a) => a.birthYear !== undefined).length;
    const withGender = ATHLETES.filter((a) => a.gender !== undefined).length;
    expect(withHeight / ATHLETES.length).toBeGreaterThan(0.8);
    expect(withYear / ATHLETES.length).toBeGreaterThan(0.95);
    expect(withGender / ATHLETES.length).toBeGreaterThan(0.95);
    expect(ENRICHMENT_STATS.athletes).toBe(ATHLETES.length);
  });

  it('keeps gender values to the two recorded codes', () => {
    const bad = ATHLETES.filter((a) => a.gender !== undefined && a.gender !== 'f' && a.gender !== 'm');
    expect(bad.map((a) => a.name)).toEqual([]);
  });

  it('gets the extremes right, so a bad re-run cannot pass silently', () => {
    const height = (name: string) => ATHLETES.find((a) => a.name === name)?.heightCm;
    expect(height('Yao Ming')).toBeGreaterThan(220);
    expect(height('Manute Bol')).toBeGreaterThan(220);
    expect(height('Lionel Messi')).toBeLessThan(175);
    // Two Wikidata entities share this label; the basketballer must win.
    expect(height('Michael Jordan')).toBeGreaterThan(190);
    expect(ATHLETES.find((a) => a.name === 'Michael Jordan')?.birthYear).toBe(1963);
  });
});

describe('Wikipedia reach', () => {
  it('covers nearly the whole roster', () => {
    const withReach = ATHLETES.filter((a) => a.wikipediaLanguages !== undefined).length;
    expect(withReach / ATHLETES.length).toBeGreaterThan(0.95);
  });

  it('ranks the household names at the top', () => {
    const top = [...ATHLETES]
      .sort((a, b) => (b.wikipediaLanguages ?? 0) - (a.wikipediaLanguages ?? 0))
      .slice(0, 12)
      .map((a) => a.name);
    // A fame proxy that does not surface these is not measuring fame.
    expect(top).toContain('Lionel Messi');
    expect(top).toContain('Cristiano Ronaldo');
    expect(top.some((n) => ['LeBron James', 'Michael Jordan', 'Kobe Bryant', 'Pele',
      'Diego Maradona', 'Zinedine Zidane'].includes(n))).toBe(true);
  });
});
