import { sportById } from '../data/sports';
import type { Athlete } from '../data/types';
import { MIN_QUERY_LENGTH, searchAthletes } from '../engine/search';
import { byId, clear, el } from './dom';

export interface PickerRequest {
  rowLabel: string;
  colLabel: string;
  /** What the row accepts, shown inline so a guess is never a gamble on wording. */
  rowHint: string;
  /** The sport of the column being answered; its results come first, the other sport's fade. */
  sport: string;
  exclude: ReadonlySet<string>;
  guessesLeft: number;
  maxGuesses: number;
  /** What a try is called. The board spends guesses, the daily run picks. */
  unit?: 'guess' | 'pick';
  /** Leaves the other sport out of the list rather than fading it. */
  onlySport?: boolean;
  onPick(athlete: Athlete): void;
  /** The result a pick would place right now, for the cell to preview. */
  onPreview(athlete: Athlete | undefined): void;
  /** The player dismissed the ticket (close button, Escape, or a tap elsewhere). */
  onDismiss(): void;
}

/** Five, not eight: a long list is a menu to browse rather than a spelling check. */
const RESULT_LIMIT = 5;

/**
 * The guess drawer. It is not a sheet over the board any more: it unfolds
 * inside the ticket the player tapped, under that ticket's cells, so the
 * question, the other half of the row and the answer being chosen are all in
 * one place. The board renders the ticket; this class owns the one drawer
 * element and moves it into whichever ticket is open.
 */
export class Picker {
  private readonly drawer = byId<HTMLDivElement>('sheet');
  private readonly prompt = byId<HTMLElement>('prompt');
  private readonly qualify = byId<HTMLElement>('qualify');
  private readonly input = byId<HTMLInputElement>('search');
  private readonly list = byId<HTMLUListElement>('sugg');
  private readonly hint = byId<HTMLElement>('hint');
  private readonly count = byId<HTMLElement>('guess-count');
  private readonly pips = byId<HTMLElement>('pips');
  private readonly closeButton = byId<HTMLButtonElement>('sheet-close');

  private request: PickerRequest | null = null;
  private results: Athlete[] = [];
  private activeIndex = -1;

  constructor() {
    this.input.addEventListener('input', () => this.refresh());
    this.input.addEventListener('keydown', (event) => this.onInputKeydown(event));
    this.closeButton.addEventListener('click', () => this.dismiss());
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isOpen) {
        event.preventDefault();
        this.dismiss();
      }
    });
    // A tap anywhere outside the open ticket folds it back up. A tap on another
    // cell re-renders the board before this runs, which detaches its target,
    // so switching tickets is not mistaken for a dismissal.
    document.addEventListener('click', (event) => {
      if (!this.isOpen) return;
      const target = event.target as Node | null;
      if (!target || !target.isConnected) return;
      const ticket = this.drawer.closest('.ticket');
      if (ticket && !ticket.contains(target)) this.dismiss();
    });
  }

  get isOpen(): boolean {
    return !this.drawer.hidden;
  }

  /** Opens the drawer inside `host` for a new cell, with an empty search. */
  open(request: PickerRequest, host: HTMLElement): void {
    this.request = request;

    this.prompt.textContent = `Name a ${request.colLabel} athlete: ${request.rowLabel}.`;
    clear(this.qualify);
    this.qualify.append(el('b', { text: request.colLabel }), ` · ${request.rowHint}`);

    this.input.value = '';
    this.input.placeholder = `Type a ${request.colLabel === 'NBA' ? 'player' : 'name'}…`;
    this.drawer.dataset.sport = request.sport;
    this.setResults([]);
    this.syncGuesses();

    host.append(this.drawer);
    this.drawer.hidden = false;

    // iOS needs the focus call after the drawer is laid out or the keyboard
    // opens over a stale position.
    window.setTimeout(() => this.input.focus(), 40);
  }

  /**
   * Puts the drawer back after the board re-rendered around it — a wrong
   * guess re-renders the ticket and should leave it open with the failed name
   * selected, ready to be typed over.
   */
  remount(host: HTMLElement, update: Pick<PickerRequest, 'exclude' | 'guessesLeft'>): void {
    if (!this.request) return;
    this.request = { ...this.request, ...update };
    host.append(this.drawer);
    this.syncGuesses();
    // The list is left as it was: re-running the search would preview the name
    // that just failed straight back over the cell's "Not a fit".
    this.input.focus();
    this.input.select();
  }

  /** Folds the drawer away without telling anyone; the app closes it this way. */
  close(): void {
    if (!this.isOpen) return;
    this.request = null;
    this.drawer.hidden = true;
    this.setResults([]);
    // Parked outside the board so the next render cannot take it with it.
    document.body.append(this.drawer);
  }

  private dismiss(): void {
    const request = this.request;
    this.close();
    request?.onDismiss();
  }

  private refresh(): void {
    if (!this.request) return;
    const sport = this.request.sport;
    const found = searchAthletes(this.input.value, {
      exclude: this.request.exclude,
      limit: RESULT_LIMIT,
      ...(this.request.onlySport ? { sport: this.request.sport } : {}),
    });
    // The column's own sport first. Every name stays pickable, but a footballer
    // offered first for an NBA cell is a misclick waiting to cost a guess.
    this.setResults([
      ...found.filter((a) => a.sport === sport),
      ...found.filter((a) => a.sport !== sport),
    ]);
  }

  /**
   * Says what the list is waiting for. Without it a silent box reads as "no
   * such player" and the guess gets abandoned.
   */
  private syncHint(): void {
    const typed = this.input.value.trim().length;
    let text = '';
    if (typed === 0) text = `Start typing a name. A wrong one costs a ${this.request?.unit ?? 'guess'}.`;
    else if (typed < MIN_QUERY_LENGTH) text = `Keep going — ${MIN_QUERY_LENGTH} letters before the list appears`;
    else if (this.results.length === 0) text = 'No athlete by that name.';
    this.hint.textContent = text;
    this.hint.hidden = text === '';
  }

  private syncGuesses(): void {
    if (!this.request) return;
    const { guessesLeft, maxGuesses, unit = 'guess' } = this.request;
    clear(this.count);
    this.count.append(
      el('b', { text: String(guessesLeft) }),
      ` ${guessesLeft === 1 ? unit : unit === 'pick' ? 'picks' : 'guesses'} left`,
    );
    clear(this.pips);
    for (let i = 0; i < maxGuesses; i++) {
      this.pips.append(el('i', { className: i < guessesLeft ? '' : 'gone' }));
    }
  }

  private setResults(results: Athlete[]): void {
    this.results = results;
    this.activeIndex = results.length > 0 ? 0 : -1;
    this.input.setAttribute('aria-expanded', results.length > 0 ? 'true' : 'false');
    const query = this.input.value.trim();
    const sport = this.request?.sport;

    clear(this.list);
    results.forEach((athlete, index) => {
      const offSport = sport !== undefined && athlete.sport !== sport;
      const option = el('button', {
        className: offSport ? 'off' : '',
        attrs: {
          type: 'button',
          role: 'option',
          id: `sugg-opt-${index}`,
          'aria-selected': index === this.activeIndex ? 'true' : 'false',
        },
      });
      option.dataset.sport = athlete.sport;
      option.append(
        markMatch(athlete.name, query),
        el('span', { className: 'tag', text: sportById(athlete.sport).label }),
        el('span', { className: 'enter', text: 'Enter', attrs: { 'aria-hidden': 'true' } }),
      );
      option.addEventListener('click', () => this.pick(index));
      option.addEventListener('mouseenter', () => {
        this.activeIndex = index;
        this.syncActiveDescendant();
      });

      const item = el('li');
      item.append(option);
      this.list.append(item);
    });

    this.syncActiveDescendant();
    this.syncHint();
  }

  private syncActiveDescendant(): void {
    const options = Array.from(this.list.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    options.forEach((option, index) => {
      option.setAttribute('aria-selected', index === this.activeIndex ? 'true' : 'false');
    });

    if (this.activeIndex >= 0) {
      this.input.setAttribute('aria-activedescendant', `sugg-opt-${this.activeIndex}`);
      options[this.activeIndex]?.scrollIntoView?.({ block: 'nearest' });
    } else {
      this.input.removeAttribute('aria-activedescendant');
    }
    this.request?.onPreview(this.results[this.activeIndex]);
  }

  private move(delta: number): void {
    if (this.results.length === 0) return;
    const count = this.results.length;
    this.activeIndex = (this.activeIndex + delta + count) % count;
    this.syncActiveDescendant();
  }

  private onInputKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.move(-1);
        break;
      case 'Enter':
        event.preventDefault();
        if (this.activeIndex >= 0) this.pick(this.activeIndex);
        break;
      default:
        break;
    }
  }

  private pick(index: number): void {
    const athlete = this.results[index];
    if (!athlete || !this.request) return;
    // The app decides what happens next: a hit closes the ticket, a miss
    // leaves it open for another go.
    this.request.onPick(athlete);
  }
}

/** The name with the typed letters underlined, so the list reads as a spelling check. */
function markMatch(name: string, query: string): HTMLElement {
  const node = el('span', { className: 'nm' });
  const at = query ? name.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) {
    node.textContent = name;
    return node;
  }
  node.append(
    name.slice(0, at),
    el('mark', { text: name.slice(at, at + query.length) }),
    name.slice(at + query.length),
  );
  return node;
}

export { MIN_QUERY_LENGTH };
