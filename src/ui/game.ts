import type { Question } from '../data/daily';
import { THEMES } from '../data/daily';
import type { Player } from '../data/players';
import { PLAYERS } from '../data/players';
import { sportById } from '../data/sports';
import type { SportId } from '../data/types';
import { dayNumber, streak, untilNext } from '../engine/calendar';
import type { Run } from '../engine/daily';
import {
  answersTo,
  canPick,
  daysPlayed,
  isOver,
  lighterSide,
  loadRun,
  pick,
  PICKS,
  questionFor,
  saveRun,
  scoreOf,
  shareText,
  SIDES,
  startRun,
  strongerSide,
  themeFor,
  verdictOf,
} from '../engine/daily';
import { SUPER_RARE, tierOf } from '../engine/scoring';
import { copyText } from './clipboard';
import { byId, el } from './dom';
import { paint } from './paint';
import type { Weighing } from './scale';
import { COLOUR } from './scale';
import { shotFor } from './tag';
import { Typing } from './typing';
import { count } from './visits';

/** From the last ball falling to the result, long enough to watch the scale settle. */
const LAST_LOOK_MS = 3200;
/** A super rare name takes this much longer to play out. */
const SUPER_RARE_MS = 3000;
/** Names on the answers page for each sport, before it only says how many more there are. */
const MOST_LISTED = 120;
/** Lets the search close before the ball falls. */
const DROP_MS = 350;

const NAMES = new Set(PLAYERS.map((a) => a.name));

/** The surname, unless that is somebody else's whole name: "C. Ronaldo". */
function shortName(name: string): string {
  const at = name.indexOf(' ');
  if (at < 0) return name;
  const rest = name.slice(at + 1);
  return NAMES.has(rest) ? `${name[0]}. ${rest}` : rest;
}

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Counts a number up on the page. Stops if the page moves on. */
function countUp(node: HTMLElement, from: number, to: number, ms: number): void {
  if (calm()) {
    node.textContent = String(to);
    return;
  }
  const began = performance.now();
  const tick = () => {
    const t = Math.min(1, (performance.now() - began) / ms);
    node.textContent = String(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
    if (t < 1 && node.isConnected) requestAnimationFrame(tick);
  };
  tick();
}

/** A round dab of paint with an icon on it and a word underneath. */
function dab(icon: 'share' | 'list' | 'next', text: string, act: (label: HTMLElement) => void): HTMLButtonElement {
  const label = el('span', { text });
  const node = el('button', { className: 'dab', attrs: { type: 'button' } }, [
    el('i', { className: icon, attrs: { style: `background-image:url(${paint('dab_paper')})` } }),
    label,
  ]);
  node.addEventListener('click', () => act(label));
  return node;
}

/** The daily run on the page: two questions, five names, and what the scale says at the end. */
class Game {
  private readonly play = byId('play');
  private readonly typing: Typing;
  private run: Run;
  private ended = false;
  /** What each side weighs on the page, which waits for the ball to land. */
  private totals: Partial<Record<SportId, number>> = {};
  private endTimer: number | undefined;

  constructor(
    private readonly scale: Weighing,
    private day: number,
    private readonly practice: boolean,
    onTyped: () => void,
  ) {
    this.run = startRun(day);
    this.typing = new Typing((sport, athlete) => this.name(sport, athlete), (sport) => {
      byId('game').inert = false;
      onTyped();
      if (sport) this.play.querySelector<HTMLElement>(`[data-sport="${sport}"]`)?.focus({ preventScroll: true });
    });
    scale.onLand = (sport, points) => {
      this.landed(sport);
      // Phones that can, thump: for the rarest, once with every word.
      const thump = [0, 0, 60, [70, 340, 50, 250, 50, 400, 140]][points ? tierOf(points) : 0];
      if (thump) navigator.vibrate?.(thump);
    };
    byId('answers-close').style.backgroundImage = `url(${paint('dab_paper')})`;
    byId('answers-close').addEventListener('click', () => this.closeAnswers());
    byId('answers').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeAnswers();
    });
    this.begin(practice ? startRun(day) : loadRun(day));
    window.setInterval(() => this.tick(), 30_000);
  }

  private begin(run: Run): void {
    window.clearTimeout(this.endTimer);
    this.run = run;
    this.day = run.day;
    this.ended = isOver(run);
    this.totals = {};
    for (const { sport } of run.picks) this.totals[sport] = scoreOf(run)[sport];
    this.scale.fill(run.picks.map((p) => ({ sport: p.sport, points: p.answer?.points ?? 0 })));
    this.render();
  }

  private question(sport: SportId): Question {
    return questionFor(themeFor(this.day), sport);
  }

  /* ---- playing ---- */

  private render(): void {
    byId('stage').classList.toggle('ended', this.ended);
    byId('brand').textContent = this.practice ? 'Ball Knowledge · Practice' : `Ball Knowledge · No. ${this.day}`;
    if (this.ended) return this.renderEnd();

    byId('scale').setAttribute('aria-label', 'A painted balance scale. It tips toward the sport you have named rarer players for.');
    byId('title').textContent = themeFor(this.day).title;
    byId('line').textContent = 'Go for rare names. The lighter side scores ×2.';
    this.play.replaceChildren(el('div', { className: 'sides' }, SIDES.map((sport) => this.side(sport))), this.foot());
  }

  private side(sport: SportId): HTMLElement {
    const question = this.question(sport);
    const total = this.totals[sport];
    const button = el(
      'button',
      {
        className: `side ${sport}`,
        attrs: { type: 'button', 'data-sport': sport, 'aria-label': `Name a player for ${sportById(sport).label}: ${question.ask}` },
      },
      [
        this.named(sport),
        el('span', { className: 'question', text: question.short }),
        el('span', { className: 'add' }, [
          el('span', { className: 'plus', attrs: { style: `background-image:url(${paint(`dab_${sport}`)})` } }),
          el('span', { className: 'total', text: total === undefined ? '' : String(total) }),
          this.twice(sport, this.totals),
        ]),
      ],
    );
    button.style.setProperty('--colour', COLOUR[sport]);
    button.disabled = !canPick(this.run, sport);
    button.addEventListener('click', () => {
      this.typing.open(sport, question, new Set(this.run.picks.map((p) => p.athlete.id)));
      byId('game').inert = true;
    });
    return button;
  }

  /** Marks the lighter side, whose points count twice. It moves as the scale tips. */
  private twice(sport: SportId, weight: Partial<Record<SportId, number>>): HTMLElement {
    const mark = el('span', { className: 'twice', text: '×2' });
    mark.hidden = lighterSide(weight) !== sport;
    return mark;
  }

  /** The names so far, each with its points. */
  private named(sport: SportId): HTMLElement {
    const list = this.run.picks.filter((p) => p.sport === sport);
    return el('span', { className: 'names' }, list.map(({ athlete, answer }) => {
      const name = shortName(athlete.name);
      if (!answer) return el('span', { className: 'wrong', text: name });
      const points = el('b', { text: String(answer.points) });
      return el('span', { className: answer.points >= SUPER_RARE ? 'rarest' : '' }, sport === 'nba' ? [points, name] : [name, points]);
    }));
  }

  private foot(): HTMLElement {
    const made = this.run.picks;
    const shut = SIDES.find((sport) => !canPick(this.run, sport));
    let hint = '';
    if (made.length === 0) hint = 'Press a plus to name a player';
    else if (shut && !isOver(this.run)) hint = `Your last name has to be ${shut === 'football' ? 'an NBA player' : 'a footballer'}`;
    if (hint) return el('p', { className: 'foot', text: hint });

    const dots = Array.from({ length: PICKS }, (_, i) => {
      const dot = el('i');
      const done = made[i];
      if (done) dot.style.background = COLOUR[done.sport];
      dot.classList.toggle('done', done !== undefined);
      return dot;
    });
    return el('div', { className: 'foot', attrs: { role: 'img', 'aria-label': `${made.length} of ${PICKS} names used` } }, dots);
  }

  private name(sport: SportId, athlete: Player): void {
    const next = pick(this.run, sport, athlete);
    if (!next) return;
    this.run = next;
    if (!this.practice) saveRun(next);
    const points = next.picks[next.picks.length - 1]?.answer?.points ?? 0;
    byId('said').textContent = points ? `${shotFor(sport, points)}! ${athlete.name}: ${points} points` : `${athlete.name} is not on the list`;
    this.render();
    window.setTimeout(() => {
      if (this.run.day === next.day) this.scale.drop(sport, points);
    }, DROP_MS);
    if (!isOver(next)) return;
    if (!this.practice) count('finished');
    this.endTimer = window.setTimeout(() => {
      this.ended = true;
      this.render();
      const score = scoreOf(next);
      countUp(this.play.querySelector('.score strong') as HTMLElement, 0, score.total, 900);
      byId('said').textContent = `${score.total} points. ${verdictOf(score).title}. ${verdictOf(score).line}`;
    }, LAST_LOOK_MS + (points >= SUPER_RARE ? SUPER_RARE_MS : 0));
  }

  private landed(sport: SportId): void {
    const from = this.totals[sport] ?? 0;
    const to = scoreOf(this.run)[sport];
    this.totals[sport] = to;
    const node = this.play.querySelector<HTMLElement>(`.side.${sport} .total`);
    if (node) countUp(node, from, to, 500);
    for (const side of SIDES) {
      const mark = this.play.querySelector<HTMLElement>(`.side.${side} .twice`);
      if (mark) mark.hidden = lighterSide(this.totals) !== side;
    }
  }

  /* ---- the end ---- */

  private renderEnd(): void {
    const score = scoreOf(this.run);
    const verdict = verdictOf(score);
    byId('title').textContent = verdict.title;
    byId('line').textContent = verdict.line;
    this.scale.rank(score.total, strongerSide(this.run));
    byId('scale').setAttribute('aria-label', `A painted hill of a hundred players, by estimate, from Bench to GOAT. You are at ${score.total} points: ${verdict.title}.`);

    const sum = (sport: SportId) => {
      const node = el('div', { className: `sum ${sport}` }, [
        this.named(sport),
        el('div', { className: 'weight' }, [el('strong', { text: String(score[sport]) }), this.twice(sport, score)]),
        el('span', { text: sportById(sport).label }),
      ]);
      node.style.setProperty('--colour', COLOUR[sport]);
      return node;
    };
    this.play.replaceChildren(
      el('div', { className: 'sums' }, [
        sum('football'),
        el('div', { className: 'score' }, [
          el('strong', { text: String(score.total) }),
          el('span', { text: 'points' }),
        ]),
        sum('nba'),
      ]),
      el('p', { className: 'advice', text: verdict.next }),
      el('div', { className: 'actions' }, [
        dab('share', 'Share', (label) => void this.share(label)),
        dab('list', 'Answers', () => this.openAnswers()),
        this.practice
          ? dab('next', 'Next', () => this.begin(startRun((this.day % THEMES.length) + 1)))
          : el('p', { className: 'next' }),
      ]),
    );
    this.tick();
  }

  /** Says when the next theme comes, and offers it once it is here. */
  private tick(): void {
    const next = this.play.querySelector('p.next');
    if (!next) return;
    const now = new Date();
    if (dayNumber(now) !== this.day) {
      next.replaceWith(dab('next', 'New theme', () => window.location.reload()));
      return;
    }
    const days = streak(daysPlayed(), this.day);
    next.replaceChildren(el('b', { text: days === 1 ? '1 day streak' : `${days} days in a row` }), `Next in ${untilNext(now)}`);
  }

  /** The phone's own share sheet where there is one, or a copy to paste. */
  private async share(label: HTMLElement): Promise<void> {
    const home = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? '';
    const text = shareText(this.run, home);
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        return await navigator.share({ text });
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    label.textContent = (await copyText(text)) ? 'Copied' : 'Could not copy';
    window.setTimeout(() => (label.textContent = 'Share'), 1800);
  }

  private openAnswers(): void {
    const mine = new Set(this.run.picks.map((p) => p.athlete.id));
    byId('lists').replaceChildren(...SIDES.map((sport) => {
      const all = answersTo(this.question(sport));
      // A thousand Arsenal players is not a page anyone reads. Yours are always on it.
      const shown = all.length <= MOST_LISTED ? all : all.filter((a, i) => i < MOST_LISTED || mine.has(a.athlete.id));
      const list = el('section', {}, [
        el('h3', { text: this.question(sport).short }),
        el('ul', {}, shown.map(({ athlete, points }) =>
          el('li', { className: mine.has(athlete.id) ? 'mine' : '' }, [
            el('span', { text: athlete.name }),
            el('b', { text: String(points) }),
          ]),
        )),
        ...(shown.length < all.length ? [el('p', { text: `And ${(all.length - shown.length).toLocaleString('en-US')} more, worth ${all[MOST_LISTED]?.points} or over` })] : []),
      ]);
      list.style.setProperty('--colour', COLOUR[sport]);
      return list;
    }));
    byId('answers').hidden = false;
    byId('answers-page').scrollTop = 0;
    byId('answers-close').focus({ preventScroll: true });
    byId('game').inert = true;
  }

  private closeAnswers(): void {
    byId('answers').hidden = true;
    byId('game').inert = false;
    this.play.querySelector<HTMLElement>('.actions button:nth-of-type(2)')?.focus({ preventScroll: true });
  }
}

export interface StartOptions {
  now?: Date;
  /** `?try=3` plays a theme for practice: nothing is saved or counted. */
  query?: string;
  /** Called when the search closes, since the window may have changed under it. */
  onTyped?: () => void;
}

export function start(scale: Weighing, options: StartOptions = {}): void {
  const { now = new Date(), query = window.location.search, onTyped = () => {} } = options;
  const wanted = Number(new URLSearchParams(query).get('try'));
  const practice = Number.isInteger(wanted) && wanted >= 1 && wanted <= THEMES.length;
  const today = dayNumber(now);
  count('/');
  if (daysPlayed().some((day) => day < today)) count('came back another day');
  new Game(scale, practice ? wanted : today, practice, onTyped);
}
