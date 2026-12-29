import { describe, expect, it } from 'vitest';
import geo from '../src/paint/geo.json';
import { layoutFor } from '../src/ui/layout';

const WINDOWS: Array<[string, number, number, boolean]> = [
  ['small phone', 360, 560, false],
  ['phone', 390, 664, false],
  ['tall phone', 430, 932, false],
  ['tablet', 820, 1180, false],
  ['square', 900, 850, false],
  ['phone on its side', 844, 390, true],
  ['small laptop', 1024, 640, true],
  ['laptop', 1366, 650, true],
  ['big laptop', 1536, 730, true],
  ['monitor', 1920, 950, true],
  ['ultrawide', 3440, 1300, true],
];

describe('the layout', () => {
  it.each(WINDOWS)('fits a %s', (_, vw, vh, wide) => {
    const page = layoutFor(vw, vh);
    expect(page.wide).toBe(wide);
    expect(page.width * page.zoom).toBeCloseTo(vw);
    expect(page.height * page.zoom).toBeCloseTo(vh);
    // Room for the words: type is drawn for a page at least this broad.
    expect(page.width).toBeGreaterThanOrEqual(wide ? 1000 : 389);

    const [x, y, w, h] = geo.box.stand as [number, number, number, number];
    const foot = page.top + (y + h) * page.size;
    expect(page.size).toBeGreaterThan(0.2);
    expect(page.left + (x + w / 2) * page.size).toBeCloseTo(page.width / 2, -1);
    expect(foot).toBeLessThanOrEqual(page.height - (wide ? 80 : 230));

    // The hill at the end stays on the page, with room over it for your ball.
    const { left, width, base, tall, ball } = page.hill;
    expect(tall).toBeGreaterThan(60);
    expect(base - tall - 3 * ball).toBeGreaterThan(wide ? 0 : 110);
    expect(left).toBeGreaterThanOrEqual(wide ? 250 : 14);
    expect(left * 2 + width).toBeCloseTo(page.width);
  });
});
