import type { Question } from '../data/daily';
import { THEMES } from '../data/daily';
import type { Player } from '../data/players';
import { PLAYERS } from '../data/players';
import type { Sides } from '../data/sports';
import { FIRST_SIDES, otherSides, sidesOf, sportById, SPORTS } from '../data/sports';
import type { SportId } from '../data/types';
import { bestStreak, dayNumber, streak, untilNext } from '../engine/calendar';
import { challengeIn, challengeLink, challengeText, comparable, duelOf } from '../engine/challenge';
import type { Run, Verdict } from '../engine/daily';
import {
  answersTo,
  canPick,
  chooseSides,
  chosenSides,
  daysPlayed,
  isNobody,
  isOver,
  lighterSide,
  loadRun,
  nextExtra,
  NOBODIES,
  pick,
  PICKS,
  questionFor,
  saveRun,
  scoreOf,
  shareText,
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
import { SECONDS } from './clock';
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
/** From the second sport chosen to the game: its ball lands, then the page clears. */
const CHOSEN_MS = 750;
const CLEAR_MS = 250;
/** Lets the search close before the ball falls. */
const DROP_MS = 350;

const NAMES = new Set(PLAYERS.map((a) => a.name));

/** The surname, unless that is somebody else's whole name: "C. Ronaldo". */
function shortName(name: string): string {
  if (NOBODIES.some((p) => p.name === name)) return name;
  const at = name.indexOf(' ');
  if (at < 0) return name;
  const rest = name.slice(at + 1);
  return NAMES.has(rest) ? `${name[0]}. ${rest}` : rest;
}

/** The game's own address, without the challenge or practice theme it was opened with. */
const HOME = () => window.location.origin + window.location.pathname;

const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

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
function dab(icon: 'share' | 'list' | 'next' | 'swap', text: string, act: (label: HTMLElement) => void): HTMLButtonElement {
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
  private totals: [number, number] = [0, 0];
  private endTimer: number | undefined;

  constructor(
    private readonly scale: Weighing,
    private day: number,
    private readonly practice: boolean,
    /** A friend's finished run to beat. */
    private readonly challenge: Run | null,
    /** The day it was when the page opened. */
    private readonly today: number,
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
    byId('change').addEventListener('click', () => this.openSports());
    window.setInterval(() => this.tick(), 30_000);
  }

  /** Opens today's page, or a practice theme, with these two sports. */
  async open(sides: Sides): Promise<void> {
    await this.begin(this.practice ? startRun(this.day, sides) : loadRun(this.day, sides, this.late));
    if (this.rival && this.run.picks.length === 0) this.openInvite();
  }

  /** An earlier day, from a friend or for more to play. It adds nothing to a streak. */
  private get late(): boolean {
    return !this.practice && this.day < this.today;
  }

  /** The friend's run, while the page shows the same day and sports. */
  private get rival(): Run | null {
    return this.challenge && comparable(this.run, this.challenge) ? this.challenge : null;
  }

  private verdict(): Verdict {
    return this.rival ? duelOf(this.run, this.rival) : verdictOf(scoreOf(this.run));
  }

  private async begin(run: Run): Promise<void> {
    window.clearTimeout(this.endTimer);
    await this.scale.use(run.sides);
    this.run = run;
    this.day = run.day;
    this.ended = isOver(run);
    this.totals = [...scoreOf(run).weights];
    this.typing.nextName();
    this.scale.fill(run.picks.map((p) => ({ sport: p.sport, points: p.answer?.points ?? 0 })));
    this.render();
  }

  private question(sport: SportId): Question {
    return questionFor(themeFor(this.day), sport);
  }

  /* ---- playing ---- */

  private render(): void {
    byId('stage').classList.toggle('ended', this.ended);
    byId('brand').textContent = this.practice ? 'Ballium · Practice' : `Ballium · No. ${this.day}`;
    // Once a day is finished, a new pair could be asked something already answered.
    byId('change').hidden = this.rival !== null || this.ended || this.run.picks.length > 0 || (!this.practice && !this.late && daysPlayed().includes(this.day));
    this.tellStreak();
    if (this.ended) return this.renderEnd();

    byId('scale').setAttribute('aria-label', 'A painted balance scale. It tips toward the sport you have named rarer players for.');
    byId('title').textContent = themeFor(this.day).title;
    const aim = this.rival ? `Beat ${scoreOf(this.rival).total}.` : 'Go for rare names.';
    byId('line').textContent = `${aim} The lighter side scores ×2.`;
    this.play.replaceChildren(el('div', { className: 'sides' }, this.run.sides.map((sport, at) => this.side(sport, at))), this.foot());
  }

  private side(sport: SportId, at: number): HTMLElement {
    const question = this.question(sport);
    const button = el(
      'button',
      {
        className: `side ${at ? 'right' : 'left'}`,
        attrs: { type: 'button', 'data-sport': sport, 'aria-label': `Name a player for ${sportById(sport).label}: ${question.ask}` },
      },
      [
        this.named(sport, at),
        el('span', { className: 'question', text: question.short }),
        el('span', { className: 'add' }, [
          el('span', { className: 'plus', attrs: { style: `background-image:url(${paint(`dab_${sport}`)})` } }),
          el('span', { className: 'total', text: this.run.picks.some((p) => p.sport === sport) ? String(this.totals[at]) : '' }),
          this.twice(at, this.totals),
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
  private twice(at: number, weights: readonly [number, number]): HTMLElement {
    const mark = el('span', { className: 'twice', text: '×2' });
    mark.hidden = lighterSide(weights) !== at;
    return mark;
  }

  /** The names so far, each with its points. */
  private named(sport: SportId, at: number): HTMLElement {
    const list = this.run.picks.filter((p) => p.sport === sport);
    return el('span', { className: 'names' }, list.map(({ athlete, answer }) => {
      const name = shortName(athlete.name);
      if (!answer) return el('span', { className: isNobody(athlete) ? 'slow' : 'wrong', text: name });
      const points = el('b', { text: String(answer.points) });
      return el('span', { className: answer.points >= SUPER_RARE ? 'rarest' : '' }, at ? [points, name] : [name, points]);
    }));
  }

  private foot(): HTMLElement {
    const made = this.run.picks;
    const open = this.run.sides.filter((sport) => canPick(this.run, sport));
    let hint = '';
    if (made.length === 0) hint = this.keepGoing() ?? `Press a plus. You get ${SECONDS} seconds a name`;
    else if (open.length === 1) hint = `Your last name has to be ${sportById(open[0] as SportId).one}`;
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

  /** What finishing today does for a streak. Null when there is none to keep. */
  private keepGoing(): string | null {
    if (this.practice || this.late) return null;
    const { days, atRisk } = streak(daysPlayed(), this.day);
    if (days === 0 || daysPlayed().includes(this.day)) return null;
    return `${atRisk ? 'Missed day forgiven. ' : ''}Finish for a ${days + 1} day streak`;
  }

  /** The streak on a paper tag, once a game is over. */
  private tellStreak(): void {
    const played = this.ended && !this.practice ? daysPlayed() : [];
    const { days } = streak(played, this.today);
    const best = bestStreak(played);
    const tag = byId('streak');
    tag.hidden = days === 0;
    tag.replaceChildren(el('b', { text: `${days} day streak` }), best > days ? `Best: ${best}` : '');
  }

  private name(sport: SportId, athlete: Player): void {
    const next = pick(this.run, sport, athlete);
    if (!next) return;
    this.run = next;
    this.typing.nextName();
    if (!this.practice) saveRun(next, this.late);
    const points = next.picks[next.picks.length - 1]?.answer?.points ?? 0;
    if (isNobody(athlete)) byId('said').textContent = 'Time’s up. That name is lost.';
    else byId('said').textContent = points ? `${shotFor(sport, points)}! ${athlete.name}: ${points} points` : `${athlete.name} is not on the list`;
    this.render();
    window.setTimeout(() => {
      if (this.run === next) this.scale.drop(sport, points, isNobody(athlete));
    }, DROP_MS);
    if (!isOver(next)) return;
    if (!this.practice) count('finished');
    this.endTimer = window.setTimeout(() => {
      this.ended = true;
      this.render();
      const { total } = scoreOf(next);
      const { title, line } = this.verdict();
      countUp(this.play.querySelector('.score strong') as HTMLElement, 0, total, 900);
      byId('said').textContent = `${total} points. ${title}. ${line}`;
    }, LAST_LOOK_MS + (points >= SUPER_RARE ? SUPER_RARE_MS : 0));
  }

  private landed(sport: SportId): void {
    const at = this.run.sides[0] === sport ? 0 : 1;
    const from = this.totals[at];
    const to = scoreOf(this.run).weights[at];
    this.totals[at] = to;
    const node = this.play.querySelector<HTMLElement>(`.side[data-sport="${sport}"] .total`);
    if (node) countUp(node, from, to, 500);
    this.play.querySelectorAll<HTMLElement>('.side .twice').forEach((mark, i) => (mark.hidden = lighterSide(this.totals) !== i));
  }

  /* ---- the end ---- */

  private renderEnd(): void {
    const score = scoreOf(this.run);
    const verdict = this.verdict();
    const { rival } = this;
    byId('title').textContent = verdict.title;
    byId('line').textContent = verdict.line;
    this.scale.rank({ total: score.total, sport: strongerSide(this.run) }, rival && { total: scoreOf(rival).total, sport: strongerSide(rival) });
    byId('scale').setAttribute('aria-label', `A painted hill of a hundred players, by estimate, from Bench to GOAT. You are at ${score.total} points${rival ? `, your friend at ${scoreOf(rival).total}` : ''}: ${verdict.title}.`);

    const sum = (at: 0 | 1) => {
      const sport = this.run.sides[at];
      const node = el('div', { className: `sum ${at ? 'right' : 'left'}` }, [
        this.named(sport, at),
        el('div', { className: 'weight' }, [el('strong', { text: String(score.weights[at]) }), this.twice(at, score.weights)]),
        el('span', { text: sportById(sport).label }),
      ]);
      node.style.setProperty('--colour', COLOUR[sport]);
      return node;
    };
    this.play.replaceChildren(
      el('div', { className: 'sums' }, [
        sum(0),
        el('div', { className: 'score' }, [
          el('strong', { text: String(score.total) }),
          el('span', { text: 'points' }),
        ]),
        sum(1),
      ]),
      el('p', { className: 'advice' }, [el('span', { text: verdict.next }), el('span', { className: 'until' })]),
      el('div', { className: 'actions' }, [
        dab('share', this.shareWord, (label) => void this.share(label)),
        dab('list', 'Answers', () => this.openAnswers()),
        this.practice
          ? dab('next', 'Next', () => void this.begin(startRun((this.day % THEMES.length) + 1, this.run.sides)))
          : dab('swap', 'Other two', () => void this.begin(loadRun(this.day, otherSides(this.run.sides), this.late))),
      ]),
    );
    this.tick();
  }

  /** Says when the next theme comes. Offers today's until it has been played, and after that an earlier one. */
  private tick(): void {
    const next = this.play.querySelector('.until');
    if (!next || this.practice) return;
    const now = new Date();
    const today = dayNumber(now);
    const played = daysPlayed().includes(today);
    next.textContent = played ? `Next in ${untilNext(now)}` : '';

    const word = played ? 'More' : 'New theme';
    const last = this.play.querySelector('.actions .onward');
    if (last?.textContent === word) return;
    last?.remove();
    const { sides } = this.run;
    const extra = nextExtra(today, sides);
    if (played && extra === null) return;
    const onward = played && extra !== null
      ? dab('next', word, () => void this.begin(loadRun(extra, sides, true)))
      : dab('next', word, () => window.location.assign(HOME()));
    onward.classList.add('onward');
    this.play.querySelector('.actions')?.append(onward);
  }

  private get shareWord(): string {
    if (this.practice) return 'Share';
    return this.rival ? 'Reply' : 'Challenge';
  }

  /** The phone's own share sheet where there is one, or a copy to paste. */
  private async share(label: HTMLElement): Promise<void> {
    const text = this.practice ? shareText(this.run, `I got ${scoreOf(this.run).total}!`) : challengeText(this.run, this.rival, this.late ? 0 : streak(daysPlayed(), this.day).days);
    const url = this.practice ? HOME() : challengeLink(this.run, HOME());
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        // Apart from the text, the link can turn into its picture in chats that do that.
        return await navigator.share({ text, url });
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    label.textContent = (await copyText(`${text}\n${url}`)) ? 'Copied' : 'Could not copy';
    window.setTimeout(() => (label.textContent = this.shareWord), 1800);
  }

  private openAnswers(): void {
    const mine = new Set(this.run.picks.map((p) => p.athlete.id));
    const { rival } = this;
    const theirs = rival ? this.run.sides.map((sport) => {
      const named = rival.picks.filter((p) => p.sport === sport);
      const list = el('section', { className: 'theirs' }, [
        el('h4', { text: 'Your friend named' }),
        el('ul', {}, named.map(({ athlete, answer }) =>
          el('li', { className: answer ? '' : isNobody(athlete) ? 'slow' : 'wrong' }, [
            el('span', { text: athlete.name }),
            el('b', { text: String(answer?.points ?? 0) }),
          ]),
        )),
      ]);
      list.style.setProperty('--colour', COLOUR[sport]);
      return list;
    }) : [];
    byId('lists').replaceChildren(...theirs, ...this.run.sides.map((sport) => {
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

  /** What somebody sees first who opens a friend's link. */
  private openInvite(): void {
    const page = byId('invite');
    const { rival } = this;
    if (!rival) return;
    byId('invite-title').textContent = `${scoreOf(rival).total} to beat`;
    byId('invite-theme').textContent = themeFor(rival.day).title;
    byId('invite-sports').replaceChildren(...rival.sides.map((sport) => {
      const node = el('span', {}, [el('img', { attrs: { src: paint(`ball_${sport}0_0`), alt: '' } }), sportById(sport).label]);
      node.style.setProperty('--colour', COLOUR[sport]);
      return node;
    }));
    const play = dab('next', 'Play', () => {
      page.hidden = true;
      byId('game').inert = false;
    });
    byId('invite-play').replaceChildren(play);
    page.hidden = false;
    byId('game').inert = true;
    play.focus({ preventScroll: true });
  }

  /** Two taps, two sports: the second one starts the game. */
  openSports(): void {
    const page = byId('sports');
    page.classList.remove('chosen', 'leaving');
    const chosen = new Set<SportId>();
    byId('sport-list').replaceChildren(...SPORTS.map(({ id, label }) => {
      const button = el('button', { attrs: { type: 'button', 'aria-pressed': 'false' } }, [
        el('span', { className: 'ball' }, [
          el('i', { attrs: { style: `background-image:url(${paint(`dab_${id}`)})` } }),
          el('img', { attrs: { src: paint(`ball_${id}0_0`), alt: '' } }),
        ]),
        el('span', { className: 'label', text: label }),
      ]);
      button.style.setProperty('--colour', COLOUR[id]);
      button.addEventListener('click', () => {
        if (chosen.size > 1) return;
        if (!chosen.delete(id)) {
          chosen.add(id);
          navigator.vibrate?.(25);
        }
        button.setAttribute('aria-pressed', String(chosen.has(id)));
        const sides = sidesOf([...chosen]);
        if (!sides) return;
        if (!this.practice) chooseSides(sides);
        page.classList.add('chosen');
        void Promise.all([this.open(sides), pause(CHOSEN_MS)]).then(async () => {
          page.classList.add('leaving');
          byId('game').inert = false;
          await pause(CLEAR_MS);
          page.hidden = true;
        });
      });
      return button;
    }));
    page.hidden = false;
    byId('game').inert = true;
    byId('sport-list').querySelector('button')?.focus({ preventScroll: true });
  }

  private closeAnswers(): void {
    byId('answers').hidden = true;
    byId('game').inert = false;
    this.play.querySelector<HTMLElement>('.actions button:nth-of-type(2)')?.focus({ preventScroll: true });
  }
}

export interface StartOptions {
  now?: Date;
  /** `?try=3` plays a theme for practice: nothing is saved or counted. `?try=3&sports=f1+ufc` picks the sports. */
  query?: string;
  /** Called when the search closes, since the window may have changed under it. */
  onTyped?: () => void;
}

/** The two sports to open with. Not `sure` for somebody new, who is asked first. */
export function openingSides(query = window.location.search, now = new Date()): { sides: Sides; sure: boolean } {
  const challenge = challengeIn(query, dayNumber(now));
  if (challenge) return { sides: challenge.sides, sure: true };
  // A plus in an address is a space.
  const asked = sidesOf((new URLSearchParams(query).get('sports') ?? '').split(/[ +]/));
  const sides = asked ?? chosenSides();
  return { sides: sides ?? FIRST_SIDES, sure: sides !== null || daysPlayed(FIRST_SIDES).length > 0 };
}

export async function start(scale: Weighing, options: StartOptions = {}): Promise<void> {
  const { now = new Date(), query = window.location.search, onTyped = () => {} } = options;
  const wanted = Number(new URLSearchParams(query).get('try'));
  const practice = Number.isInteger(wanted) && wanted >= 1 && wanted <= THEMES.length;
  const today = dayNumber(now);
  count('/');
  if (daysPlayed().some((day) => day < today)) count('came back another day');
  const challenge = practice ? null : challengeIn(query, today);
  if (challenge) count('opened a challenge');
  const day = practice ? wanted : (challenge?.day ?? today);
  const { sides, sure } = openingSides(query, now);
  const game = new Game(scale, day, practice, challenge, today, onTyped);
  await game.open(sides);
  if (!sure && !practice) game.openSports();
}
