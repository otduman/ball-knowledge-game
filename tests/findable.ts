import { expect, it } from 'vitest';
import { THEMES } from '../src/data/daily';
import type { SportId } from '../src/data/types';
import { answersTo } from '../src/engine/daily';
import { searchPlayers } from '../src/engine/search';

/**
 * Every right answer in a sport can be found by typing its name. This is slow, so
 * it is shared out over a few files, which run side by side, and a player on many
 * lists is looked up once: the search does not depend on the question.
 */
export function everyAnswerCanBeFound(sport: SportId, part = 1, parts = 1): void {
  it(`every ${sport} answer can be found in the search box, part ${part} of ${parts}`, () => {
    const answers = new Map(THEMES.flatMap((t) => answersTo(t[sport])).map(({ athlete }) => [athlete.id, athlete]));
    expect(answers.size).toBeGreaterThan(500);
    for (const [i, athlete] of [...answers.values()].entries()) {
      if (i % parts !== part - 1) continue;
      // As many as the page shows.
      const found = searchPlayers(athlete.name, { sport, limit: 4 });
      if (!found.some((a) => a.id === athlete.id)) expect.fail(`${athlete.name} cannot be found`);
    }
  }, 120_000);
}
