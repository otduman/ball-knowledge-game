// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://example.com/game/" }
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { count } from '../src/ui/visits';

describe('counting visits', () => {
  let asked: URL[] = [];
  beforeEach(() => {
    asked = [];
    vi.stubGlobal('Image', class { set src(url: string) { asked.push(new URL(url)); } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends nothing until a counter is set up', () => {
    count('/', '');
    expect(asked).toEqual([]);
  });

  it('counts opened pages, and marks the rest as events', () => {
    count('/', 'demo');
    count('finished', 'demo');
    expect(asked.map((url) => url.origin + url.pathname)).toEqual(Array(2).fill('https://demo.goatcounter.com/count'));
    expect(asked.map((url) => [url.searchParams.get('p'), url.searchParams.get('e')])).toEqual([['/', null], ['finished', 'true']]);
  });
});
