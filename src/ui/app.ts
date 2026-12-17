import { questionIn } from '../engine/categories';
import type { DiveState } from '../engine/dive';
import { applyGuess, boardFor, cellKey, createDive, totalScore, usedAthleteIds } from '../engine/dive';
import type { Board } from '../engine/grid';
import { loadHistory, streaksFor } from '../engine/history';
import { MAX_DEPTH, STARTING_GUESSES } from '../engine/levels';
import { puzzleNumberFor } from '../engine/rng';
import { loadDive, saveDive } from '../engine/storage';
import { previewInCell, renderBoard } from './board';
import { byId, toast } from './dom';
import { InfoSheet } from './info';
import { Picker } from './picker';
import { renderResult } from './results';

export class App {
  private readonly boardEl = byId<HTMLDivElement>('board');
  private readonly picker = new Picker();
  private readonly info = new InfoSheet();
  private state: DiveState;
  private board: Board;
  /** Set for one render only, so the newly opened row animates and nothing else does. */
  private openingRow = 0;
  /** Likewise for the cell a wrong guess was just spent on. */
  private missCell = '';
  /** The cell whose ticket is open for guessing, as a `rowId|colId` key, or ''. */
  private openKey = '';
  /** What the score readout currently shows, so it can be counted up rather than snapped. */
  private shownScore = 0;

  constructor(private readonly day: number) {
    this.state = loadDive(day, 0) ?? createDive(day, 0);
    this.board = boardFor(this.state);

    byId<HTMLButtonElement>('next').addEventListener('click', () => this.newBoard());
    this.render();
  }

  private render(): void {
    const ended = this.state.status === 'ended';

    byId('issue').textContent = this.board.label;
    byId('left').textContent = String(this.state.guessesLeft);
    this.countScoreTo(totalScore(this.state, this.board));
    byId('strap-rules').textContent = ended
      ? 'Board over.'
      : `Row ${this.state.openRows} of ${MAX_DEPTH}. Fill it to open the next.`;

    renderBoard(
      this.boardEl,
      {
        board: this.board,
        solved: this.state.solved,
        openRows: this.state.openRows,
        openingRow: this.openingRow,
        missCell: this.missCell,
        revealed: ended,
        openCell: this.openKey,
      },
      {
        onOpenCell: (rowId, colId) => this.openCell(rowId, colId),
        onExplain: (categoryId) => {
          const category = [...this.board.rows, ...this.board.cols].find((c) => c.id === categoryId);
          if (category) this.info.open(category);
        },
      },
    );
    this.openingRow = 0;
    this.missCell = '';

    // The board was rebuilt around the open ticket; put the drawer back in it.
    const host = this.openHost();
    if (host && this.picker.isOpen) {
      this.picker.remount(host, {
        exclude: usedAthleteIds(this.state),
        guessesLeft: this.state.guessesLeft,
      });
    }

    // Results record the day before the streak is read, so finishing a board
    // updates the masthead in the same paint that shows the verdict.
    renderResult(this.board, this.state);
    this.renderStreak();
  }

  private renderStreak(): void {
    const { current } = streaksFor(loadHistory(), this.day);
    const slot = byId('streak');
    slot.textContent = current > 0 ? `Streak ${current}` : '';
  }

  private openCell(rowId: string, colId: string): void {
    if (this.state.status === 'ended') return;

    const row = this.board.rows.find((c) => c.id === rowId);
    const col = this.board.cols.find((c) => c.id === colId);
    if (!row || !col) return;

    const key = cellKey(rowId, colId);
    if (key === this.openKey && this.picker.isOpen) return;

    // Switching straight from one open ticket to another: fold the first away
    // quietly so the render below does not try to put it back.
    this.picker.close();
    this.openKey = key;
    this.render();

    const host = this.openHost();
    if (!host) return;
    const sport = col.id.replace(/^sport:/, '');
    const fine = window.matchMedia?.('(pointer: fine)')?.matches ?? false;

    this.picker.open(
      {
        rowLabel: questionIn(row, col).label,
        colLabel: col.label,
        rowHint: questionIn(row, col).hint,
        sport,
        exclude: usedAthleteIds(this.state),
        guessesLeft: this.state.guessesLeft,
        maxGuesses: STARTING_GUESSES,
        onPick: (athlete) => this.submit(rowId, colId, athlete.id),
        onPreview: (athlete) =>
          previewInCell(this.boardEl, athlete, fine ? 'Enter to place' : 'Top match'),
        onDismiss: () => this.closeTicket(),
      },
      host,
    );

    // Bring the open ticket to the top of the screen, where the drawer has room
    // above a phone keyboard.
    host.closest<HTMLElement>('.ticket')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  /** The body of the open ticket, where the drawer lives. */
  private openHost(): HTMLElement | null {
    if (!this.openKey) return null;
    return this.cellByKey(this.openKey)?.closest<HTMLElement>('.ticket-body') ?? null;
  }

  /** Row and category ids carry colons and pipes, so match on the attribute rather than a selector. */
  private cellByKey(key: string): HTMLElement | undefined {
    return Array.from(this.boardEl.querySelectorAll<HTMLElement>('.cell')).find((c) => c.dataset.key === key);
  }

  /** Folds the open ticket and hands focus back to the cell it was opened from. */
  private closeTicket(): void {
    const key = this.openKey;
    this.picker.close();
    this.openKey = '';
    this.render();
    if (key) {
      this.cellByKey(key)?.focus();
    }
  }

  private submit(rowId: string, colId: string, athleteId: string): void {
    const before = this.state;
    const outcome = applyGuess(this.board, before, rowId, colId, athleteId);

    if (outcome.kind === 'rejected') {
      toast(
        outcome.reason === 'already-used'
          ? 'That athlete is already on the board'
          : 'That guess could not be played',
      );
      return;
    }

    this.state = outcome.state;
    saveDive(this.state);

    // A hit closes the ticket so the answer lands on the board; a miss leaves
    // it open for another try, unless that was the last guess.
    if (outcome.kind === 'hit' || this.state.status === 'ended') {
      this.picker.close();
      this.openKey = '';
    }

    if (outcome.kind === 'hit') {
      toast(`${outcome.athlete.name} — +${outcome.points}`);
      if (outcome.opened) this.openingRow = this.state.openRows;
    } else {
      this.missCell = cellKey(rowId, colId);
      this.flashMiss();
      toast(`${outcome.athlete.name} does not fit that cell`);
    }

    this.render();

    if (this.state.status === 'ended' && before.status !== 'ended') {
      byId('result').scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }

  private flashMiss(): void {
    const bar = document.querySelector<HTMLElement>('.bar');
    if (!bar) return;
    bar.classList.add('flash-miss');
    window.setTimeout(() => bar.classList.remove('flash-miss'), 320);
  }

  /**
   * Walks the score up instead of snapping it. A rarity score is the one number
   * on screen that rewards a good answer, and a jump from 0 to 88 reads as a
   * re-render rather than as something earned.
   */
  private countScoreTo(target: number): void {
    const node = byId('score');
    const from = this.shownScore;
    this.shownScore = target;

    if (from === target) {
      node.textContent = String(target);
      return;
    }
    // jsdom has no rAF worth driving, and a player who asked for less motion
    // should not watch a number tick either.
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced || typeof window.requestAnimationFrame !== 'function') {
      node.textContent = String(target);
      return;
    }

    const started = performance.now();
    const step = (now: number) => {
      // A frame's timestamp can predate `started`, which would count backwards.
      const t = Math.min(1, Math.max(0, (now - started) / 420));
      // Ease out, so it lands softly rather than stopping dead.
      const eased = 1 - (1 - t) * (1 - t);
      node.textContent = String(Math.round(from + (target - from) * eased));
      if (t < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }

  /** A fresh practice board for the same day. The daily board stays at variant 0. */
  private newBoard(): void {
    this.picker.close();
    this.openKey = '';
    const variant = this.state.variant + 1;
    this.state = loadDive(this.day, variant) ?? createDive(this.day, variant);
    this.board = boardFor(this.state);
    this.render();
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
    toast(`${this.board.label} — back to the top row`);
  }
}

export function start(now: Date = new Date()): App {
  return new App(puzzleNumberFor(now));
}
