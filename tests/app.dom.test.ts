// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { questionIn } from '../src/engine/categories';
import { buildBoard } from '../src/engine/grid';
import { MAX_DEPTH, STARTING_GUESSES } from '../src/engine/levels';
import { poolFor } from '../src/engine/pools';
import { EPOCH_UTC } from '../src/engine/rng';
import { start } from '../src/ui/app';

// The real index.html is the fixture, so a markup change that breaks the app
// fails here instead of only in a browser.
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const BODY = /<body[^>]*>([\s\S]*?)<\/body>/.exec(html)?.[1] ?? '';

/** Day 1, so the DOM test drives the same board every run. */
const DAY_ONE = new Date(EPOCH_UTC);
const board = buildBoard(1);

function mount(): void {
  document.body.innerHTML = BODY.replace(/<script[\s\S]*?<\/script>/g, '');
  window.localStorage.clear();
  // jsdom defines scrollTo but throws "Not implemented" from it.
  window.scrollTo = () => {};
}

function cells(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('#board .cell'));
}

function rowHeadings(): string[] {
  return Array.from(document.querySelectorAll('#board .rowhead .lbl')).map((n) => n.textContent ?? '');
}

function type(value: string): void {
  const input = document.getElementById('search') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function options(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('#sugg [role="option"]'));
}

function solvedNames(): string[] {
  return Array.from(document.querySelectorAll('#board .cell.solved')).map(
    (n) => n.getAttribute('aria-label') ?? '',
  );
}

/** Fills open row `depth`, cell by cell, through the real UI. */
function fillRow(depth: number): void {
  const row = board.rows[depth - 1]!;
  for (let i = 0; i < board.cols.length; i++) {
    const col = board.cols[i]!;
    const used = solvedNames();
    const answer = poolFor(row, col).find((a) => !used.some((label) => label.includes(a.name)))!;
    const index = (depth - 1) * board.cols.length + i;

    cells()[index]?.click();
    type(answer.name);
    options().find((o) => o.textContent?.includes(answer.name))?.click();
  }
}

describe('the board boots', () => {
  beforeEach(mount);

  it('shows only the first row', () => {
    start(DAY_ONE);

    expect(cells()).toHaveLength(board.cols.length);
    expect(rowHeadings()).toEqual([board.rows[0]!.label]);
    expect(document.getElementById('left')?.textContent).toBe(String(STARTING_GUESSES));
    expect(document.getElementById('issue')?.textContent).toBe(board.label);
  });

  it('says how many rows are still below', () => {
    start(DAY_ONE);
    expect(document.querySelector('#board .locked')?.textContent).toContain(
      `${MAX_DEPTH - 1} more rows`,
    );
  });

  it('marks the row with its depth on the ticket stub', () => {
    start(DAY_ONE);
    const stub = document.querySelector('#board .ticket:not(.locked) .stub');
    expect(stub?.getAttribute('aria-label')).toBe(`Row 1 of ${MAX_DEPTH}`);
    expect(stub?.querySelector('b')?.textContent).toBe('1');
  });

  it('tags the row with the kind of question it asks', () => {
    start(DAY_ONE);
    expect(document.querySelector('#board .rowhead .tag')?.textContent).not.toBe('');
  });

  it('says a refused guess on the cell it was aimed at', () => {
    start(DAY_ONE);
    const row = board.rows[0]!;
    const col = board.cols[0]!;
    const wrong = poolFor(row, board.cols[1]!).find((a) => !poolFor(row, col).includes(a))!;

    cells()[0]?.click();
    type(wrong.name);
    options().find((o) => o.textContent?.includes(wrong.name))?.click();

    const missed = document.querySelector('#board .cell.miss');
    expect(missed).not.toBeNull();
    expect(missed?.textContent).toContain('Not a fit');
  });

  it('opens the guess drawer inside the ticket that was tapped', () => {
    start(DAY_ONE);
    cells()[0]?.click();

    const drawer = document.getElementById('sheet')!;
    const ticket = drawer.closest('.ticket');
    expect(ticket).not.toBeNull();
    expect(ticket?.classList.contains('open')).toBe(true);
    expect(ticket?.textContent).toContain(board.rows[0]!.label);
    expect(document.getElementById('board')?.classList.contains('picking')).toBe(true);
    expect(document.querySelector('#board .cell.aim')).toBe(cells()[0]);
  });

  it('keeps the ticket open after a wrong guess and closes it on a right one', () => {
    start(DAY_ONE);
    const row = board.rows[0]!;
    const col = board.cols[0]!;
    const wrong = poolFor(row, board.cols[1]!).find((a) => !poolFor(row, col).includes(a))!;

    cells()[0]?.click();
    type(wrong.name);
    options().find((o) => o.textContent?.includes(wrong.name))?.click();

    const drawer = document.getElementById('sheet') as HTMLElement;
    expect(drawer.hidden).toBe(false);
    expect(drawer.closest('.ticket.open')).not.toBeNull();
    expect(document.getElementById('guess-count')?.textContent).toContain(String(STARTING_GUESSES - 1));

    const right = poolFor(row, col)[0]!;
    type(right.name);
    options().find((o) => o.textContent?.includes(right.name))?.click();

    expect(drawer.hidden).toBe(true);
    expect(document.querySelector('#board .ticket.open')).toBeNull();
    expect(document.querySelectorAll('#board .cell.solved')).toHaveLength(1);
  });

  it('folds the ticket on Escape and hands focus back to the cell', () => {
    start(DAY_ONE);
    cells()[1]?.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect((document.getElementById('sheet') as HTMLElement).hidden).toBe(true);
    expect(document.querySelector('#board .ticket.open')).toBeNull();
    expect(document.activeElement).toBe(cells()[1]);
  });

  it("lists the column's own sport first", () => {
    start(DAY_ONE);
    // NBA column; "luka" matches footballers and NBA players alike.
    cells()[1]?.click();
    type('luka');
    const sports = options().map((o) => o.dataset.sport);
    expect(sports.length).toBeGreaterThan(1);
    const firstOther = sports.findIndex((s) => s !== 'nba');
    if (firstOther >= 0) expect(sports.slice(firstOther).every((s) => s !== 'nba')).toBe(true);
  });

  it('colours each answer by its sport and marks a cleared row', () => {
    start(DAY_ONE);
    fillRow(1);
    const first = document.querySelectorAll<HTMLElement>('#board .ticket')[0]!;
    expect(first.classList.contains('done')).toBe(true);
    const sports = Array.from(first.querySelectorAll<HTMLElement>('.cell.solved')).map(
      (c) => c.dataset.sport,
    );
    expect(sports).toEqual(board.cols.map((c) => c.id.replace(/^sport:/, '')));
  });

  it('opens the picker and scores a correct answer', () => {
    start(DAY_ONE);
    cells()[0]?.click();
    expect((document.getElementById('sheet') as HTMLElement).hidden).toBe(false);
    expect(document.getElementById('prompt')?.textContent).toContain(
      questionIn(board.rows[0]!, board.cols[0]!).label,
    );

    const answer = poolFor(board.rows[0]!, board.cols[0]!)[0]!;
    type(answer.name);
    options().find((o) => o.textContent?.includes(answer.name))?.click();

    expect(document.querySelectorAll('#board .cell.solved')).toHaveLength(1);
    expect(document.getElementById('left')?.textContent).toBe(String(STARTING_GUESSES - 1));
  });
});

describe('themed rows', () => {
  beforeEach(mount);

  it('prints each sport its own question, in the cell, the drawer and the info panel', () => {
    start(DAY_ONE);
    const depth = board.rows.findIndex((r) => r.ask) + 1;
    for (let d = 1; d < depth; d++) fillRow(d);

    const row = board.rows[depth - 1]!;
    const pair = cells().slice((depth - 1) * board.cols.length);
    const asked = board.cols.map((col) => questionIn(row, col));
    pair.forEach((cell, i) => {
      const ask = asked[i]!;
      expect(cell.querySelector('.ask-main')?.textContent).toBe(ask.main ?? ask.label);
      expect(cell.querySelector('.ask-detail')?.textContent ?? '').toBe(ask.detail ?? '');
      expect(cell.getAttribute('aria-label')).toContain(ask.label);
      // One stripe per club or prize, so the colours match the question.
      expect(cell.querySelectorAll('.band i')).toHaveLength(ask.parts?.length ?? 0);
    });

    pair[1]?.click();
    expect(document.getElementById('qualify')?.textContent).toContain(asked[1]!.hint);

    const headings = document.querySelectorAll<HTMLButtonElement>('#board .rowhead');
    headings[depth - 1]?.click();
    const body = document.getElementById('info-body')?.textContent;
    for (const question of asked) expect(body).toContain(question.hint);
  });

  it('keeps the question on a cell once it is answered', () => {
    start(DAY_ONE);
    const depth = board.rows.findIndex((r) => r.ask) + 1;
    for (let d = 1; d <= depth; d++) fillRow(d);
    const solved = cells()[(depth - 1) * board.cols.length]!;
    expect(solved.classList.contains('solved')).toBe(true);
    const ask = questionIn(board.rows[depth - 1]!, board.cols[0]!);
    expect(solved.textContent).toContain(ask.main ?? ask.label);
    expect(solved.querySelector('.band')).not.toBeNull();
  });
});

describe('rows opening', () => {
  beforeEach(mount);

  it('adds the next row once the first is full, and animates only that row', () => {
    start(DAY_ONE);
    fillRow(1);

    expect(rowHeadings()).toEqual([board.rows[0]!.label, board.rows[1]!.label]);
    expect(cells()).toHaveLength(board.cols.length * 2);

    // Only the new row carries the opening animation. The row above holds
    // answers the player is still reading and must not move again.
    const opening = Array.from(document.querySelectorAll('#board .opening'));
    expect(opening).toHaveLength(1);
    expect(opening[0]?.textContent).toContain(board.rows[1]!.label);
  });

  it('numbers each ticket one deeper than the last', () => {
    start(DAY_ONE);
    fillRow(1);

    const stubs = Array.from(document.querySelectorAll('#board .ticket:not(.locked) .stub b'));
    expect(stubs.map((s) => s.textContent)).toEqual(['1', '2']);
  });

  it('keeps the animation to the one render that opened the row', () => {
    start(DAY_ONE);
    fillRow(1);
    expect(document.querySelectorAll('#board .opening').length).toBeGreaterThan(0);

    // Any later guess re-renders; nothing should still be animating.
    const row2 = board.rows[1]!;
    const used = solvedNames();
    const answer = poolFor(row2, board.cols[0]!).find(
      (a) => !used.some((label) => label.includes(a.name)),
    )!;
    cells()[board.cols.length]?.click();
    type(answer.name);
    options().find((o) => o.textContent?.includes(answer.name))?.click();

    expect(document.querySelectorAll('#board .opening')).toHaveLength(0);
  });

  it('resumes at the right row after a reload', () => {
    start(DAY_ONE);
    fillRow(1);
    fillRow(2);

    document.body.innerHTML = BODY.replace(/<script[\s\S]*?<\/script>/g, '');
    start(DAY_ONE);

    expect(rowHeadings()).toHaveLength(3);
    expect(document.querySelectorAll('#board .cell.solved')).toHaveLength(4);
    expect(document.querySelectorAll('#board .opening')).toHaveLength(0);
  });
});

/** Burns every guess on a name that cannot fit, ending the board at 0/6. */
function exhaustGuesses(): void {
  const row = board.rows[0]!;
  const col = board.cols[0]!;
  const wrong = poolFor(row, board.cols[1]!).find((a) => !(row.matches(a) && col.matches(a)))!;

  for (let i = 0; i < STARTING_GUESSES; i++) {
    cells()[0]?.click();
    type(wrong.name);
    options().find((o) => o.textContent?.includes(wrong.name))?.click();
  }
}

describe('running out', () => {
  beforeEach(mount);

  it('ends the board and shows how many names would have counted', () => {
    start(DAY_ONE);
    exhaustGuesses();

    expect(document.getElementById('left')?.textContent).toBe('0');
    expect(document.getElementById('result')?.className).toContain('on');
    expect(document.getElementById('verdict')?.textContent).toContain(`0/${MAX_DEPTH}`);
    expect(document.querySelector('#reveal .count')?.textContent).toContain('would have counted');
  });
});

describe('the record', () => {
  beforeEach(mount);

  it('stays out of the way until a board has been finished', () => {
    start(DAY_ONE);
    expect(document.getElementById('streak')?.textContent).toBe('');
    expect(document.getElementById('record')?.children).toHaveLength(0);
  });

  it('counts a finished board and shows the streak', () => {
    start(DAY_ONE);
    exhaustGuesses();

    expect(document.getElementById('streak')?.textContent).toBe('Streak 1');
    const tally = document.querySelectorAll('#record .tally b');
    expect(Array.from(tally).map((n) => n.textContent)).toEqual(['1', '1', '1']);
  });

  it('does not count the same board twice across a reload', () => {
    start(DAY_ONE);
    exhaustGuesses();

    document.body.innerHTML = BODY.replace(/<script[\s\S]*?<\/script>/g, '');
    start(DAY_ONE);

    // Played stays at one: the day is upserted, not appended.
    expect(document.getElementById('streak')?.textContent).toBe('Streak 1');
    expect(document.querySelectorAll('#record .tally b')[2]?.textContent).toBe('1');
  });
});
