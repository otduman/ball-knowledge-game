import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { softBreak, wordWidth } from '../src/ui/board';

describe('styles.css', () => {
  // An unclosed rule does not fail loudly: browsers that support CSS nesting
  // read everything after it as nested inside it. A dropped "}" after the toast
  // once silently switched off the row-opening animation and the
  // reduced-motion guard together.
  it('closes every brace it opens', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0;
    let topLevelRules = 0;
    for (const ch of css) {
      if (ch === '{') depth++;
      if (ch === '}') {
        depth--;
        if (depth === 0) topLevelRules++;
      }
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
    expect(topLevelRules).toBeGreaterThan(50);
  });
});

const SHY = '­';

describe('wordWidth', () => {
  it('knows that letters are not equally wide', () => {
    expect(wordWidth('Westbrook')).toBeGreaterThan(wordWidth('Filipelli'));
    expect(wordWidth('Bronckhorst')).toBeCloseTo(8.72, 0);
    expect(wordWidth('WWW')).toBe(wordWidth('www'));
  });
});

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
