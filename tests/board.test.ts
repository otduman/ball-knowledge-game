import { describe, expect, it } from 'vitest';
import { softBreak } from '../src/ui/board';

const SHY = '­';

describe('softBreak', () => {
  it('leaves names that fit a phone cell alone', () => {
    expect(softBreak('Vlahovic')).toBe('Vlahovic');
    expect(softBreak('Antetokounm')).toBe('Antetokounm');
  });

  it('offers one break near the middle of a very long surname', () => {
    expect(softBreak('Papastathopoulos')).toBe(`Papasta${SHY}thopoulos`);
    expect(softBreak('Andriuskevicius').split(SHY)).toHaveLength(2);
  });

  it('never leaves a stub of one or two letters on either side', () => {
    for (const word of ['Papastathopoulos', 'Andriuskevicius', 'Antetokounmpo', 'Abcdefghijklmnop']) {
      const [left, right] = softBreak(word).split(SHY);
      if (right === undefined) continue;
      expect(left!.length).toBeGreaterThanOrEqual(3);
      expect(right.length).toBeGreaterThanOrEqual(3);
    }
  });
});
