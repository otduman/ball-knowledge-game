import type { Question } from '../data/daily';
import type { Player } from '../data/players';
import { sportById } from '../data/sports';
import type { SportId } from '../data/types';
import { MIN_QUERY_LENGTH, searchPlayers } from '../engine/search';
import { nobody } from '../engine/daily';
import { findTyped, normalize } from '../util/text';
import { Clock } from './clock';
import { byId, el } from './dom';
import { paint } from './paint';
import { COLOUR } from './scale';

/** Four, not more: the list confirms a spelling, it is not a menu to browse. */
const LIMIT = 4;
/** How long "Time’s up" stays on the paper. */
const UP_MS = 1100;

/**
 * Naming a player. The question and the typed name sit at the top of the page,
 * where a phone's keyboard cannot cover them.
 */
export class Typing {
  private readonly panel = byId('typing');
  private readonly input = byId<HTMLInputElement>('name');
  private readonly list = byId('matches');
  private readonly tip = byId('tip');
  private sport: SportId | null = null;
  private exclude: ReadonlySet<string> = new Set();
  private found: Player[] = [];
  private active = 0;
  private readonly clock = new Clock(() => this.timeUp());
  private upTimer: number | undefined;

  constructor(
    private readonly onName: (sport: SportId, athlete: Player) => void,
    /** Given the sport when it was closed without naming anyone. */
    private readonly onClose: (sport: SportId | null) => void,
  ) {
    this.input.addEventListener('input', () => this.search());
    this.panel.addEventListener('keydown', (event) => this.onKey(event));
    byId('typing-close').addEventListener('click', () => this.close());
  }

  open(sport: SportId, question: Question, exclude: ReadonlySet<string>): void {
    this.sport = sport;
    this.exclude = exclude;
    this.panel.style.setProperty('--colour', COLOUR[sport]);
    byId('ask').textContent = question.ask;
    byId('rule').textContent = question.rule;
    this.input.value = '';
    this.input.readOnly = false;
    this.input.placeholder = sportById(sport).prompt;
    this.panel.hidden = false;
    this.search();
    // Straight away, inside the tap: iOS only brings up the keyboard then.
    this.input.focus();
    this.clock.start(sport);
  }

  /** A fresh clock for the next name, after this many. */
  nextName(made: number): void {
    this.clock.reset(made);
  }

  /** Says so where the name would have been, and then the name is lost. */
  private timeUp(): void {
    this.input.value = '';
    this.search();
    this.tip.textContent = '';
    this.input.value = 'Time’s up';
    this.input.readOnly = true;
    navigator.vibrate?.([60, 60, 60]);
    this.upTimer = window.setTimeout(() => this.lose(), UP_MS);
  }

  private lose(): void {
    const { sport } = this;
    if (!sport) return;
    this.shut(true);
    this.onName(sport, nobody(sport));
  }

  private close(): void {
    // Closing does not win back a name the time ran out on.
    if (this.upTimer !== undefined) this.lose();
    else this.shut(false);
  }

  private shut(named: boolean): void {
    window.clearTimeout(this.upTimer);
    this.upTimer = undefined;
    this.clock.stop();
    const { sport } = this;
    this.sport = null;
    this.panel.hidden = true;
    this.input.blur();
    this.onClose(named ? null : sport);
  }

  private choose(index: number): void {
    const athlete = this.found[index];
    const { sport } = this;
    if (!athlete || !sport) return;
    this.shut(true);
    this.onName(sport, athlete);
  }

  private search(): void {
    const { sport } = this;
    if (!sport) return;
    const typed = this.input.value.trim();
    this.found = searchPlayers(typed, { sport, limit: LIMIT, exclude: this.exclude });
    this.active = 0;
    const names = this.found.map((p) => normalize(p.name));
    const twice = (name: string) => names.filter((n) => n === normalize(name)).length > 1;
    this.list.replaceChildren(...this.found.map((athlete, i) => {
      const option = el('button', { attrs: { type: 'button', role: 'option', id: `match-${i}`, tabindex: '-1' } }, [
        el('img', { attrs: { src: paint(`ball_${sport}${i % 3}_0`), alt: '' } }),
        marked(athlete.name, typed),
        // Two players of one name are told apart by when they were born.
        ...(athlete.born && twice(athlete.name) ? [el('small', { text: `born ${athlete.born}` })] : []),
      ]);
      option.addEventListener('click', () => this.choose(i));
      return el('li', { attrs: { role: 'presentation' } }, [option]);
    }));
    this.input.setAttribute('aria-expanded', String(this.found.length > 0));
    this.showActive();

    const missing = MIN_QUERY_LENGTH - typed.length;
    if (this.found.length > 0) this.tip.textContent = '';
    else if (typed === '') this.tip.textContent = 'A wrong or late name uses up one of your five.';
    else if (missing > 0) this.tip.textContent = `${missing} more ${missing === 1 ? 'letter' : 'letters'} and names will show`;
    else this.tip.textContent = 'No player by that name. Check the spelling.';
  }

  private showActive(): void {
    this.list.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', String(i === this.active)));
    if (this.found.length > 0) this.input.setAttribute('aria-activedescendant', `match-${this.active}`);
    else this.input.removeAttribute('aria-activedescendant');
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.target !== this.input) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.choose(this.active);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && this.found.length > 0) {
      event.preventDefault();
      const by = event.key === 'ArrowDown' ? 1 : -1;
      this.active = (this.active + by + this.found.length) % this.found.length;
      this.showActive();
    }
  }
}

/** The name, with the typed letters picked out. */
function marked(name: string, typed: string): HTMLElement {
  const found = findTyped(name, typed);
  if (!found) return el('span', { text: name });
  const [at, end] = found;
  return el('span', {}, [name.slice(0, at), el('mark', { text: name.slice(at, end) }), name.slice(end)]);
}
