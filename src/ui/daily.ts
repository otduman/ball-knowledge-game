import type { Question } from '../data/daily';
import { THEMES } from '../data/daily';
import { sportById } from '../data/sports';
import type { Athlete, SportId } from '../data/types';
import type { Answer, Pick, Run } from '../engine/daily';
import {
  answersTo,
  canPick,
  fanType,
  isOver,
  loadRun,
  pick,
  picksLeft,
  PICKS,
  questionFor,
  recordSoFar,
  saveRun,
  scoreOf,
  shareText,
  SIDES,
  startRun,
  themeFor,
} from '../engine/daily';
import { streaksFor } from '../engine/history';
import { puzzleNumberFor } from '../engine/rng';
import { copyText } from '../engine/share';
import { byId, clear, el, toast } from './dom';
import { Picker } from './picker';

/** Names shown for each sport at the end before "Show all". */
const SHOWN = 12;

/**
 * The daily run: one theme, a question for each sport, five picks between them.
 * `practice` runs are for trying out other days; they are not saved or counted.
 */
export class DailyApp {
  private readonly questions = byId<HTMLDivElement>('questions');
  private readonly picker = new Picker();
  private run: Run;
  private open: SportId | null = null;
  /** Lists opened out in full at the end. */
  private readonly expanded = new Set<SportId>();

  constructor(
    private readonly day: number,
    private readonly practice: boolean,
  ) {
    this.run = practice ? startRun(day) : loadRun(day);
    byId('copy').addEventListener('click', async () => {
      toast((await copyText(shareText(this.run))) ? 'Result copied' : 'Copy failed');
    });
    this.render();
  }

  private render(): void {
    const theme = themeFor(this.day);
    const over = isOver(this.run);
    const score = scoreOf(this.run);

    byId('issue').textContent = this.practice ? 'Test run' : `No. ${this.day}`;
    byId('theme').textContent = theme.title;
    byId('rules').textContent = over
      ? 'Every answer is below.'
      : `${PICKS} picks for both sports. The rarer the name, the more points.`;

    clear(this.questions);
    this.questions.classList.toggle('picking', this.open !== null);
    for (const sport of SIDES) this.questions.append(this.ticket(questionFor(theme, sport)));

    this.renderBar();
    this.renderResult(over, score);
    this.renderDays();
  }

  /* ---- a sport's ticket ---- */

  private ticket(question: Question): HTMLElement {
    const { sport } = question;
    const over = isOver(this.run);
    const mine = this.run.picks.filter((p) => p.sport === sport);
    const isOpen = this.open === sport;

    const node = el('section', { className: isOpen ? 'ticket ask-ticket open' : 'ticket ask-ticket' });
    node.dataset.sport = sport;

    const body = el('div', { className: 'ticket-body' });
    const head = el('div', { className: 'ask-head' }, [
      el('span', { className: 'ask-sport', text: sportById(sport).label }),
      el('span', { className: 'ask-points', text: `${scoreOf(this.run)[sport]} pts` }),
    ]);
    body.append(head, el('h3', { text: question.ask }), el('p', { className: 'ask-rule', text: question.rule }));

    if (mine.length > 0) {
      const list = el('ul', { className: 'names' });
      for (const p of mine) list.append(this.pickRow(p));
      body.append(list);
    }

    if (over) body.append(...this.answers(question, mine));
    else if (!isOpen) body.append(this.nameButton(sport, mine.length));

    node.append(body);
    return node;
  }

  private nameButton(sport: SportId, made: number): HTMLElement {
    const allowed = canPick(this.run, sport);
    const button = el('button', {
      className: 'name-one',
      text: allowed ? (made === 0 ? 'Name a player' : 'Name another') : 'Last pick is for the other sport',
      attrs: { type: 'button' },
    });
    button.disabled = !allowed;
    button.addEventListener('click', () => this.openTicket(sport));
    return button;
  }

  private pickRow({ athlete, answer }: Pick): HTMLElement {
    return answer
      ? this.answerRow(answer, 'got')
      : el('li', { className: 'wrong' }, [
          el('b', { text: athlete.name }),
          el('span', { className: 'note', text: 'Not on the list' }),
          el('span', { className: 'pts', text: '0' }),
        ]);
  }

  private answerRow(answer: Answer, className = ''): HTMLElement {
    return el('li', { className }, [
      el('b', { text: answer.athlete.name }),
      el('span', { className: 'note', text: answer.note }),
      el('span', { className: 'pts', text: String(answer.points) }),
    ]);
  }

  /** What was left on the table, the names anyone would kick themselves over first. */
  private answers(question: Question, mine: readonly Pick[]): HTMLElement[] {
    const all = answersTo(question);
    const named = new Set(mine.map((p) => p.athlete.id));
    const missed = all.filter((a) => !named.has(a.athlete.id));
    const open = this.expanded.has(question.sport);

    const list = el('ul', { className: 'names missed' });
    for (const answer of open ? missed : missed.slice(0, SHOWN)) list.append(this.answerRow(answer));
    const out: HTMLElement[] = [
      el('p', { className: 'missed-head', text: `You missed ${missed.length} of ${all.length}` }),
      list,
    ];
    if (!open && missed.length > SHOWN) {
      const more = el('button', {
        className: 'name-one quiet',
        text: `Show all ${missed.length}`,
        attrs: { type: 'button' },
      });
      more.addEventListener('click', () => {
        this.expanded.add(question.sport);
        this.render();
      });
      out.push(more);
    }
    return out;
  }

  /* ---- picking ---- */

  private openTicket(sport: SportId): void {
    this.picker.close();
    this.open = sport;
    this.render();
    const host = this.host();
    if (!host) return;
    const question = questionFor(themeFor(this.day), sport);
    this.picker.open(
      {
        rowLabel: question.ask,
        colLabel: sportById(sport).label,
        rowHint: question.rule,
        sport,
        onlySport: true,
        unit: 'pick',
        exclude: new Set(this.run.picks.map((p) => p.athlete.id)),
        guessesLeft: picksLeft(this.run),
        maxGuesses: PICKS,
        onPick: (athlete) => this.submit(sport, athlete),
        onPreview: () => {},
        onDismiss: () => this.closeTicket(),
      },
      host,
    );
    host.closest<HTMLElement>('.ticket')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  private host(): HTMLElement | null {
    return this.questions.querySelector<HTMLElement>('.ticket.open .ticket-body');
  }

  private closeTicket(): void {
    const sport = this.open;
    this.picker.close();
    this.open = null;
    this.render();
    if (sport) this.questions.querySelector<HTMLElement>(`[data-sport="${sport}"] .name-one`)?.focus();
  }

  private submit(sport: SportId, athlete: Athlete): void {
    const next = pick(this.run, sport, athlete);
    if (!next) return;
    this.run = next;
    if (!this.practice) saveRun(next);

    const made = next.picks[next.picks.length - 1] as Pick;
    toast(made.answer ? `${athlete.name}: +${made.answer.points}` : `${athlete.name} is not on the list`);

    this.closeTicket();
    if (!isOver(next)) return;
    (document.activeElement as HTMLElement | null)?.blur();
    byId('result').scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  /* ---- around the questions ---- */

  private renderBar(): void {
    const left = picksLeft(this.run);
    byId('left').textContent = String(left);
    byId('score').textContent = String(scoreOf(this.run).rating);
    const pips = byId('run-pips');
    clear(pips);
    for (let i = 0; i < PICKS; i++) {
      const made = this.run.picks[i];
      const pip = el('i', { className: !made ? 'todo' : made.answer ? 'hit' : 'miss' });
      if (made) pip.dataset.sport = made.sport;
      pips.append(pip);
    }
  }

  private renderResult(over: boolean, score: ReturnType<typeof scoreOf>): void {
    byId('result').classList.toggle('on', over);
    if (!this.practice) {
      const { current } = streaksFor(recordSoFar().days, this.day);
      byId('streak').textContent = current > 0 ? `Streak ${current}` : '';
    }
    if (!over) return;

    byId('rating').textContent = String(score.rating);
    byId('fan').textContent = fanType(score);

    const sums = byId('sums');
    clear(sums);
    const weaker = score.football === score.nba ? 'Both level' : score.football < score.nba ? 'Football' : 'NBA';
    for (const [label, value] of [
      ['Football', score.football],
      ['NBA', score.nba],
      [`Weaker sport again (${weaker})`, score.bonus],
    ] as const) {
      sums.append(el('li', {}, [label, el('b', { text: String(value) })]));
    }

    const record = byId('record');
    clear(record);
    if (this.practice) return;
    const { best, average, days } = recordSoFar();
    const show = (n: number | null) => (n === null ? '–' : String(n));
    const tally = el('div', { className: 'tally' });
    for (const [label, value] of [
      ['Streak', String(streaksFor(days, this.day).current)],
      ['Best day', String(best)],
      ['⚽ per pick', show(average.football)],
      ['🏀 per pick', show(average.nba)],
    ] as const) {
      tally.append(el('span', {}, [label, el('b', { text: value })]));
    }
    record.append(tally);
  }

  /** While this is being tried out: every theme, playable now. */
  private renderDays(): void {
    const nav = byId('days');
    clear(nav);
    THEMES.forEach((theme, i) => {
      nav.append(el('a', { text: theme.title, attrs: { href: `?try=${i + 1}` } }));
    });
    nav.append(el('a', { text: 'Back to today', attrs: { href: '?' } }));
  }
}

export function startDaily(now: Date = new Date(), query = window.location.search): DailyApp {
  const wanted = Number(new URLSearchParams(query).get('try'));
  const practice = Number.isInteger(wanted) && wanted >= 1 && wanted <= THEMES.length;
  return new DailyApp(practice ? wanted : puzzleNumberFor(now), practice);
}
