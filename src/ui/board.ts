import { athleteById } from '../data/rosters';
import type { Athlete } from '../data/types';
import type { Category, CategoryGroup } from '../engine/categories';
import { questionIn } from '../engine/categories';
import type { Ask } from '../engine/categories';
import { kitOf } from '../data/career';
import { cellKey } from '../engine/dive';
import type { Board } from '../engine/grid';
import { MAX_DEPTH } from '../engine/levels';
import { poolFor } from '../engine/pools';
import { rarityScore } from '../engine/scoring';
import { clear, el } from './dom';

export interface BoardHandlers {
  onOpenCell(rowId: string, colId: string): void;
  onExplain(categoryId: string): void;
}

export interface BoardView {
  board: Board;
  solved: Record<string, string>;
  /** How many rows are open. Rows below this are not rendered at all. */
  openRows: number;
  /** The row that just opened, animated in. 0 for none. */
  openingRow: number;
  /**
   * The cell a wrong guess was just spent on, as a `rowId|colId` key. The bar
   * flashing at the bottom of the screen is nowhere near where the player is
   * looking; the refusal belongs on the cell they aimed at.
   */
  missCell: string;
  revealed: boolean;
  /**
   * The cell whose ticket is open for guessing, as a `rowId|colId` key, or ''.
   * That ticket unfolds the guess drawer and the rest of the board steps back.
   */
  openCell: string;
}

/**
 * The kind of question a row asks, printed on its ticket. "Former Yugoslavia"
 * and "Surname has Z" were set in the same type, so a player read every
 * heading in full before knowing whether to think about places or spelling.
 */
const ROW_TAG: Record<CategoryGroup, string> = {
  region: 'Region',
  country: 'Country',
  cluster: 'Country group',
  era: 'Era',
  letter: 'Letters',
  reach: 'Fame',
  role: 'Position',
  blend: 'Two at once',
  giants: 'One club',
  prize: 'Honours',
  winners: 'Honours',
  'club-era': 'Two at once',
  'club-role': 'Two at once',
  'club-prize': 'Two at once',
  switched: 'Two clubs',
  sport: '',
};

/** Generational suffixes belong to the surname: "Porter Jr", never a big "Jr". */
const SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv']);

/** Runs at least this long, or this wide in em, cannot fit a phone cell on one line at a readable size. */
const SOFT_BREAK_FROM = 12;
const SOFT_BREAK_WIDTH = 9;

const VOWEL = /[aeiouy]/i;

/**
 * Offers one hyphenation point in a very long word: the vowel-to-consonant
 * boundary nearest its middle, so "Andriuskevicius" can wrap as
 * "Andriuske-vicius" rather than at whatever letter runs out of room. A soft
 * hyphen is invisible unless the line actually breaks there. CSS `hyphens:
 * auto` would do this, but it depends on the browser having a dictionary for
 * the page language, and Greek and Lithuanian surnames are not English words.
 */
export function softBreak(word: string): string {
  if (word.length < SOFT_BREAK_FROM && wordWidth(word) < SOFT_BREAK_WIDTH) return word;
  const middle = word.length / 2;
  let best = -1;
  for (let i = 2; i < word.length - 3; i++) {
    const here = word[i] as string;
    const next = word[i + 1] as string;
    if (VOWEL.test(here) && !VOWEL.test(next) && (best < 0 || Math.abs(i + 1 - middle) < Math.abs(best - middle))) {
      best = i + 1;
    }
  }
  return best < 0 ? word : `${word.slice(0, best)}­${word.slice(best)}`;
}

/** Capital widths in Archivo Black, in em, grouped because most letters share one. */
const CAPITALS: ReadonlyArray<[letters: string, width: number]> = [
  ["'", 0.28],
  ['.-', 0.34],
  ['i', 0.39],
  ['fjl', 0.67],
  ['epstz', 0.73],
  ['abcdrvxy', 0.78],
  ['m', 0.95],
  ['w', 1],
];
/** G, H, K, N, O, Q and U, and anything unlisted. */
const WIDE_CAPITAL = 0.84;

/**
 * How wide a word sets, in em. Counting letters was not enough: "Westbrook" and
 * "Bronckhorst" ran over by one letter while names full of I and L were shrunk
 * for nothing.
 */
export function wordWidth(word: string): number {
  return [...word.toLowerCase()].reduce(
    (sum, letter) => sum + (CAPITALS.find(([letters]) => letters.includes(letter))?.[1] ?? WIDE_CAPITAL),
    0,
  );
}

/**
 * A surname as a sized node. The type is fitted to the cell from the widest
 * unbreakable run of letters, so "Papastathopoulos" shrinks to fit on one line
 * instead of wrapping mid-word, while "Gilgeous-Alexander" keeps its size and
 * breaks at the hyphen.
 */
function surnameNode(text: string): HTMLElement {
  // A run keeps the hyphen it ends with, so the hyphen has to fit too.
  const widest = Math.max(...text.replace(/-/g, '- ').trim().split(/\s+/).map(wordWidth));
  const node = el('span', { className: 'surname', text: text.replace(/[^\s-]+/g, softBreak) });
  node.style.setProperty('--em', widest.toFixed(2));
  return node;
}

/** The sport a column stands for, used to colour its cells. */
function sportOf(col: Category): string {
  return col.id.replace(/^sport:/, '');
}

/** Renders the surname on its own, larger line, the way the prototype did. */
function nameNode(athlete: Athlete): HTMLElement {
  const node = el('span', { className: 'nm' });
  const parts = athlete.name.split(' ');
  let cut = parts.length - 1;
  while (cut > 1 && SUFFIXES.has((parts[cut] as string).toLowerCase())) cut--;

  if (parts.length > 1 && cut > 0) {
    node.append(`${parts.slice(0, cut).join(' ')} `, surnameNode(parts.slice(cut).join(' ')));
  } else {
    node.append(surnameNode(athlete.name));
  }
  return node;
}

/**
 * A sport's own question inside its cell, on two lines: what it is about, then
 * the condition. On one line "Chelsea + Champions League winner" wrapped
 * wherever it ran out of room, and nothing in it stood out.
 */
function askNode(ask: Ask): HTMLElement {
  const node = el('span', { className: ask.equal ? 'ask equal' : 'ask' });
  node.append(el('span', { className: 'ask-main', text: ask.main ?? ask.label }));
  if (ask.detail) node.append(' ', el('span', { className: 'ask-detail', text: ask.detail }));
  return node;
}

/**
 * The band across the top of a cell, in the colours of the clubs it asks about
 * and gold for a prize. With no club or prize it is the sport's own colour.
 */
function bandNode(parts: readonly string[]): HTMLElement {
  const band = el('span', { className: 'band', attrs: { 'aria-hidden': 'true' } });
  for (const id of parts.length > 0 ? parts : ['']) {
    const stripe = el('i');
    const kit = kitOf(id);
    if (kit) {
      stripe.className = 'kit';
      stripe.style.setProperty('--main', kit[0]);
      stripe.style.setProperty('--second', kit[1]);
    } else if (id) {
      stripe.className = 'prize';
    }
    band.append(stripe);
  }
  return band;
}

function solvedCellNode(athlete: Athlete, points: number, rowLabel: string, colLabel: string): HTMLButtonElement {
  const button = el('button', {
    className: 'cell solved',
    attrs: {
      type: 'button',
      disabled: '',
      'aria-label': `${rowLabel}, ${colLabel}: ${athlete.name}, ${points} points`,
    },
  });
  button.append(nameNode(athlete), el('span', { className: 'stamp', text: `+${points}` }));
  return button;
}

function deadCellNode(example: Athlete | undefined, rowLabel: string, colLabel: string): HTMLButtonElement {
  const button = el('button', {
    className: 'cell dead',
    attrs: {
      type: 'button',
      disabled: '',
      'aria-label': example
        ? `${rowLabel}, ${colLabel}: unsolved. Example answer: ${example.name}`
        : `${rowLabel}, ${colLabel}: unsolved`,
    },
  });
  button.append(
    el('span', { className: 'cap', text: 'e.g.' }),
    el('span', { className: 'miss-nm', text: example?.name ?? '—' }),
  );
  return button;
}

function openCellNode(
  rowLabel: string,
  colLabel: string,
  missed: boolean,
  aimed: boolean,
  onOpen: () => void,
): HTMLButtonElement {
  const button = el('button', {
    className: `cell${missed ? ' miss' : ''}${aimed ? ' aim' : ''}`,
    attrs: {
      type: 'button',
      'aria-label': `Name an athlete from ${rowLabel} in ${colLabel}.`,
    },
  });
  button.append(el('span', { className: 'plus', text: '+', attrs: { 'aria-hidden': 'true' } }));
  if (aimed) {
    // While the ticket is open the cell previews the name a pick would place,
    // so the answer is seen in its slot before a guess is spent on it.
    const ghost = el('span', { className: 'ghost', attrs: { 'aria-hidden': 'true' } });
    ghost.append(
      el('span', { className: 'ghost-first' }),
      el('span', { className: 'ghost-last', text: 'Type a name' }),
      el('span', { className: 'ghost-hint', text: missed ? 'Not a fit' : colLabel }),
    );
    button.append(ghost);
  } else if (missed) {
    // The shake says "no"; the words say what kind of no, without a trip to the toast.
    button.append(el('span', { className: 'nofit', text: 'Not a fit' }));
  }
  button.addEventListener('click', onOpen);
  return button;
}

/**
 * Shows `athlete` in the open cell's preview, or the empty prompt when there
 * is nothing to place. `hint` is the small line under the name.
 */
export function previewInCell(container: HTMLElement, athlete: Athlete | undefined, hint: string): void {
  const ghost = container.querySelector('.cell.aim .ghost');
  if (!ghost) return;
  const first = ghost.querySelector('.ghost-first');
  const last = ghost.querySelector('.ghost-last');
  const note = ghost.querySelector('.ghost-hint');
  if (!first || !last || !note) return;
  ghost.classList.toggle('has', Boolean(athlete));
  if (!athlete) {
    first.textContent = '';
    last.textContent = 'Type a name';
    return;
  }
  const parts = athlete.name.split(' ');
  first.textContent = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
  last.textContent = parts[parts.length - 1] ?? athlete.name;
  note.textContent = hint;
  ghost.closest('.cell')?.classList.remove('miss');
}

/**
 * The torn-off end of a row's ticket: its depth, in figures large enough to
 * read without counting. Five faint ticks said the same thing and nobody could
 * tell row 2 from row 4 at a glance.
 */
function stubNode(depth: number): HTMLElement {
  const stub = el('div', {
    className: 'stub',
    attrs: { 'aria-label': `Row ${depth} of ${MAX_DEPTH}` },
  });
  stub.append(
    el('span', { className: 'stub-cap', text: 'Row', attrs: { 'aria-hidden': 'true' } }),
    el('b', { text: String(depth), attrs: { 'aria-hidden': 'true' } }),
  );
  return stub;
}

/**
 * Only ambiguous headings become buttons. "Spain" and "Surname F" say what they
 * mean, so decorating every heading with an affordance was noise that buried
 * the one case ("Southern Europe") where it mattered.
 */
function headingNode(
  category: Category,
  className: string,
  labelClass: string,
  handlers: BoardHandlers,
  tag?: string,
): HTMLElement {
  const label = el('span', { className: labelClass, text: category.label });
  const tagNode = tag ? el('span', { className: 'tag', text: tag }) : undefined;

  if (!category.explain) {
    const plain = el('div', { className: `${className} plain` });
    if (tagNode) plain.append(tagNode);
    plain.append(label);
    return plain;
  }

  const button = el('button', {
    className,
    attrs: { type: 'button', 'aria-label': `${category.label}. What counts: ${category.hint}` },
  });
  if (tagNode) button.append(tagNode);
  button.append(label);
  if (category.shortHint && !category.ask) button.append(el('span', { className: 'sub', text: category.shortHint }));
  button.addEventListener('click', () => handlers.onExplain(category.id));
  return button;
}

export function renderBoard(container: HTMLElement, view: BoardView, handlers: BoardHandlers): void {
  const { board, solved, openRows, openingRow, missCell, revealed, openCell } = view;
  clear(container);
  container.classList.toggle('picking', openCell !== '');
  const columns = `repeat(${board.cols.length}, minmax(0, 1fr))`;

  const colhead = el('div', { className: 'colhead' });
  colhead.style.gridTemplateColumns = columns;
  for (const col of board.cols) {
    const head = headingNode(col, 'head', 'txt', handlers);
    head.dataset.sport = sportOf(col);
    colhead.append(head);
  }
  container.append(colhead);

  for (let depth = 1; depth <= openRows; depth++) {
    const row = board.rows[depth - 1];
    if (!row) continue;

    const ticket = el('div', { className: 'ticket' });
    if (depth === openingRow) ticket.classList.add('opening');
    if (board.cols.every((col) => solved[cellKey(row.id, col.id)])) ticket.classList.add('done');
    if (openCell && board.cols.some((col) => cellKey(row.id, col.id) === openCell)) {
      ticket.classList.add('open');
    }

    const body = el('div', { className: 'ticket-body' });
    body.append(headingNode(row, 'rowhead', 'lbl', handlers, ROW_TAG[row.group]));

    const cells = el('div', { className: row.ask ? 'cells asks' : 'cells' });
    cells.style.gridTemplateColumns = columns;

    for (const col of board.cols) {
      const key = cellKey(row.id, col.id);
      const solvedId = solved[key];
      const pool = poolFor(row, col);
      const ask = questionIn(row, col);
      const question = ask.label;
      let node: HTMLElement | undefined;

      if (solvedId) {
        const athlete = athleteById(solvedId);
        if (athlete) node = solvedCellNode(athlete, rarityScore(athlete, pool), question, col.label);
      }
      if (!node && revealed) {
        // Reveal from just inside the pool rather than the very top name.
        const example = pool[Math.min(Math.floor(pool.length / 3), Math.max(0, pool.length - 1))];
        node = deadCellNode(example, question, col.label);
      }
      if (!node) {
        node = openCellNode(question, col.label, key === missCell, key === openCell, () =>
          handlers.onOpenCell(row.id, col.id),
        );
      }

      // The two halves ask different things, so each carries its own question.
      // It stays on an answered cell: the name alone does not say what it answered.
      if (row.ask) node.prepend(askNode(ask));
      // Answered cells always wear a band; open ones only when there are colours to show.
      if (solvedId || ask.parts) node.prepend(bandNode(ask.parts ?? []));
      node.dataset.sport = sportOf(col);
      node.dataset.key = key;
      cells.append(node);
    }

    body.append(cells);
    ticket.append(stubNode(depth), body);
    container.append(ticket);
  }

  if (!revealed && openRows < MAX_DEPTH) {
    const remaining = MAX_DEPTH - openRows;
    const locked = el('div', { className: 'ticket locked' });
    locked.append(
      stubNode(openRows + 1),
      el('div', {
        className: 'ticket-body',
        text: `Locked · ${remaining} more ${remaining === 1 ? 'row' : 'rows'} below`,
      }),
    );
    container.append(locked);
  }
}
