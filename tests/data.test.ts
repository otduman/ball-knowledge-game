import { describe, expect, it } from 'vitest';
import { COUNTRY_REGION, REGIONS } from '../src/data/regions';
import { ATHLETES } from '../src/data/rosters';
import { PLAYERS_OF } from '../src/data/players';
import { SPORTS } from '../src/data/sports';

describe('roster integrity', () => {
  it('loads a substantial database', () => {
    expect(ATHLETES.length).toBeGreaterThan(600);
  });

  it('gives every athlete a unique id', () => {
    const ids = new Set(ATHLETES.map((a) => a.id));
    expect(ids.size).toBe(ATHLETES.length);
  });

  it('maps every country used by the roster to exactly one region', () => {
    const unmapped = ATHLETES.filter((a) => !COUNTRY_REGION.has(a.country));
    expect(unmapped.map((a) => `${a.name} (${a.country})`)).toEqual([]);
  });

  it('keeps pop within the documented 1-99 range', () => {
    const bad = ATHLETES.filter((a) => a.pop < 1 || a.pop > 99);
    expect(bad.map((a) => a.name)).toEqual([]);
  });

  it('never lists the same person twice within a sport', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const athlete of ATHLETES) {
      const key = `${athlete.sport}:${athlete.name.toLowerCase()}`;
      if (seen.has(key)) dupes.push(athlete.name);
      seen.set(key, athlete.id);
    }
    expect(dupes).toEqual([]);
  });

  it('does not reuse an alias as another athlete display name in the same sport', () => {
    const names = new Set(ATHLETES.map((a) => `${a.sport}:${a.name.toLowerCase()}`));
    const collisions: string[] = [];
    for (const athlete of ATHLETES) {
      for (const alias of athlete.aliases) {
        const key = `${athlete.sport}:${alias.toLowerCase()}`;
        if (names.has(key)) collisions.push(`${athlete.name} -> ${alias}`);
      }
    }
    expect(collisions).toEqual([]);
  });
});

describe('coverage', () => {
  it('has at least one athlete in every region', () => {
    const empty = REGIONS.filter((r) => !ATHLETES.some((a) => a.region === r.id));
    expect(empty.map((r) => r.label)).toEqual([]);
  });

  it('has players in every sport', () => {
    const few = SPORTS.filter((s) => PLAYERS_OF[s.id].length < 500);
    expect(few.map((s) => s.label)).toEqual([]);
  });
});
