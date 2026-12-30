// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sides } from '../src/data/sports';
import type { SportId } from '../src/data/types';
import { EPOCH_UTC } from '../src/engine/calendar';
import type { Run } from '../src/engine/daily';
import { answersTo, scoreOf, loadRun, pick, startRun, themeFor } from '../src/engine/daily';
import { start } from '../src/ui/game';
import { SUPER_RARE } from '../src/engine/scoring';
import type { Standing } from '../src/ui/hill';
import type { Weighing } from '../src/ui/scale';
import { challengeLink } from '../src/engine/challenge';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const BODY = /<body[^>]*>([\s\S]*?)<\/body>/.exec(html)?.[1] ?? '';

/** Balls land the moment they are dropped. */
class InstantScale implements Weighing {
  dropped: Array<[SportId, number]> = [];
  sides: Sides | null = null;
  filled = 0;
  ranked: [number, SportId] | null = null;
  friend: number | null = null;
  onLand: Weighing['onLand'] = () => {};
  async use(sides: Sides): Promise<void> {
    this.sides = sides;
  }
  drop(sport: SportId, points: number): void {
    this.dropped.push([sport, points]);
    this.onLand(sport, points);
  }
  fill(balls: readonly unknown[]): void {
    this.filled = balls.length;
    this.ranked = null;
  }
  posed = false;
  pose(): void {
    this.fill([]);
    this.posed = true;
  }
  clear(): void {
    this.posed = false;
  }
  rank(you: Standing, friend: Standing | null): void {
    this.ranked = [you.total, you.sport];
    this.friend = friend && friend.total;
  }
}

let scale: InstantScale;
async function mount(query = '?sports=football+nba'): Promise<void> {
  await arrive(query);
  if ($('#home')?.hidden) return;
  $('#home .main')?.click();
  await vi.advanceTimersByTimeAsync(10);
}
/** Opens the page and touches nothing. */
function arrive(query = '?sports=football+nba'): Promise<void> {
  document.body.innerHTML = BODY.replace(/<script[\s\S]*?<\/script>/g, '');
  scale = new InstantScale();
  return start(scale, { now: new Date(), query });
}

const $ = <T extends HTMLElement>(css: string) => document.querySelector<T>(css);
const text = (css: string) => $(css)?.textContent ?? '';
const answer = (sport: SportId, at: number) => answersTo(themeFor(1)[sport])[at]?.athlete.name ?? '';

function type(sport: SportId, who: string): HTMLInputElement {
  $(`[data-sport="${sport}"]`)?.click();
  const input = $<HTMLInputElement>('#name') as HTMLInputElement;
  input.value = who;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
}
function name(sport: SportId, who: string): void {
  type(sport, who);
  $('#matches button')?.click();
  vi.advanceTimersByTime(1200);
}
/** Follows the link to the other page, which the tests cannot open. */
function readAbout(): void {
  const link = $('#answers .about');
  link?.addEventListener('click', (e) => e.preventDefault());
  link?.click();
}
function playAll(): void {
  name('football', answer('football', 0));
  name('nba', answer('nba', 0));
  name('nba', answer('nba', 5));
  name('football', answer('football', 5));
  name('football', 'Gianluigi Buffon');
  vi.advanceTimersByTime(4000);
}

describe('the game on the page', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: EPOCH_UTC + 12 * 3600_000 });
    window.localStorage.clear();
    window.sessionStorage.clear();
    await mount();
  });
  afterEach(() => vi.useRealTimers());

  it('opens with the theme and a question for each sport', () => {
    expect(text('#title')).toBe(themeFor(1).title);
    expect(document.querySelectorAll('.side .question')).toHaveLength(2);
    expect(text('.foot')).toContain('Press a plus');
  });

  it('drops a ball for a name and keeps a running total for its side', () => {
    const [first, sixth] = [answersTo(themeFor(1).football)[0], answersTo(themeFor(1).football)[5]];
    name('football', first?.athlete.name ?? '');
    expect(scale.dropped).toEqual([['football', first?.points]]);
    expect(text('.side.left .total')).toBe(String(first?.points));
    name('football', sixth?.athlete.name ?? '');
    expect(text('.side.left .total')).toBe(String((first?.points ?? 0) + (sixth?.points ?? 0)));
    expect(text('.side.right .total')).toBe('');
    expect(document.querySelectorAll('.foot .done')).toHaveLength(2);
    expect($('#typing')?.hidden).toBe(true);
  });

  it('marks the lighter side, whose points count twice, and moves the mark as the scale tips', () => {
    const marked = () => [...document.querySelectorAll<HTMLElement>('.twice')].filter((m) => !m.hidden).map((m) => (m.closest('.side, .sum')?.classList[1] === 'left' ? 'football' : 'nba'));
    expect(text('#line')).toContain('×2');
    expect(marked()).toEqual([]);
    name('football', answer('football', 0));
    expect(marked()).toEqual(['nba']);
    name('nba', answer('nba', 5));
    expect(marked()).toEqual(['football']);
  });

  it('strikes out a wrong name and weighs it nothing', () => {
    name('football', 'Gianluigi Buffon');
    expect(scale.dropped).toEqual([['football', 0]]);
    expect(text('.side.left .wrong')).toBe('Buffon');
    expect(text('.side.left .total')).toBe('0');
  });

  it('makes a scene of a super rare name, keeps it gold, and gives it time to finish', () => {
    const rarest = answersTo(themeFor(1).football).at(-1);
    expect(rarest?.points).toBeGreaterThanOrEqual(SUPER_RARE);
    for (const i of [0, 1]) name('football', answer('football', i));
    for (const i of [0, 1]) name('nba', answer('nba', i));
    expect(document.querySelectorAll('.rarest')).toHaveLength(0);
    name('football', rarest?.athlete.name ?? '');
    expect(text('#said')).toContain('You know ball!');
    expect(document.querySelectorAll('.rarest')).toHaveLength(1);
    vi.advanceTimersByTime(3300);
    expect($('.score')).toBeNull();
    vi.advanceTimersByTime(3000);
    expect($('.score')).not.toBeNull();
    expect(document.querySelectorAll('.rarest')).toHaveLength(1);
  });

  it('only offers players of the sport being answered', () => {
    type('nba', 'Ronaldo');
    expect(document.querySelectorAll('#matches button')).toHaveLength(0);
    expect(text('#tip')).toContain('No player');
  });

  it('can be played from the keyboard, and closed without spending a name', () => {
    const press = (key: string) => $('#name')?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    type('football', answer('football', 0));
    press('Escape');
    expect($('#typing')?.hidden).toBe(true);
    expect(loadRun(1).picks).toHaveLength(0);
    type('football', answer('football', 0));
    press('Enter');
    expect(loadRun(1).picks).toHaveLength(1);
  });

  it('gives a minute for the first name, which closing the search does not win back', () => {
    const open = () => !$('#typing')?.hidden;
    type('football', '');
    expect(text('#seconds')).toBe('60');
    vi.advanceTimersByTime(40_000);
    expect(text('#seconds')).toBe('20');
    $('#typing-close')?.click();
    vi.advanceTimersByTime(30_000);
    type('nba', 'a name half typ');
    expect(text('#seconds')).toBe('20');
    vi.advanceTimersByTime(20_000);
    expect($<HTMLInputElement>('#name')?.value).toBe('Time’s up');
    // Closing now does not save the name either.
    $('#typing-close')?.click();
    vi.advanceTimersByTime(5000);
    expect(open()).toBe(false);
    expect(loadRun(1).picks.map((p) => [p.sport, p.athlete.name, p.answer])).toEqual([['nba', 'Too slow', undefined]]);
    expect(scale.dropped).toEqual([['nba', 0]]);
    expect(text('.side.right .names')).toBe('Too slow');
    // Each later name has five seconds less, and can be lost the same way.
    for (const [made, seconds] of [[1, 55], [2, 50], [3, 45]] as const) {
      type('nba', '');
      expect(text('#seconds')).toBe(String(seconds));
      vi.advanceTimersByTime((seconds + 2) * 1000);
      expect(open()).toBe(false);
      expect(loadRun(1).picks).toHaveLength(made + 1);
    }
    type('football', '');
    expect(text('#seconds')).toBe('40');
  });

  it('holds the last name for a sport that has had none', () => {
    for (const i of [0, 1, 2, 3]) name('football', answer('football', i));
    expect($<HTMLButtonElement>('.side.left')?.disabled).toBe(true);
    expect(text('.foot')).toContain('an NBA player');
  });

  it('ends with a score, a verdict and the streak, and is still there on reload', async () => {
    playAll();
    const total = String(scoreOf(loadRun(1)).total);
    expect(text('.score strong')).toBe(total);
    const [football, nba] = scoreOf(loadRun(1)).weights;
    expect(scale.ranked).toEqual([Number(total), football > nba ? 'football' : 'nba']);
    expect(text('#line')).toContain('estimate');
    expect(text('#streak')).toBe('1 day streak');
    expect(text('.until')).toContain('Next in 12h');
    const title = text('#title');
    await mount();
    expect(scale.filled).toBe(5);
    expect(scale.ranked?.[0]).toBe(Number(total));
    expect(text('.score strong')).toBe(total);
    expect(text('#title')).toBe(title);
  });

  it('shows every answer with the named ones marked, and closes again', () => {
    playAll();
    ($('.actions button:nth-of-type(2)') as HTMLElement).click();
    expect($('#answers')?.hidden).toBe(false);
    expect(document.querySelectorAll('#lists li')).toHaveLength(
      answersTo(themeFor(1).football).length + answersTo(themeFor(1).nba).length,
    );
    expect(document.querySelectorAll('#lists .mine')).toHaveLength(4);
    $('#answers-close')?.click();
    expect($('#answers')?.hidden).toBe(true);
  });

  it('asks somebody new which two sports, and remembers', async () => {
    window.sessionStorage.clear();
    await mount('');
    expect($('#sports')?.hidden).toBe(false);
    const sport = (at: number) => document.querySelectorAll<HTMLElement>('#sport-list button')[at] as HTMLElement;
    sport(3).click();
    sport(3).click();
    expect(sport(3).getAttribute('aria-pressed')).toBe('false');
    sport(3).click();
    sport(2).click();
    await vi.advanceTimersByTimeAsync(1100);
    expect($('#sports')?.hidden).toBe(true);
    expect(scale.sides).toEqual(['f1', 'ufc']);
    expect([...document.querySelectorAll<HTMLElement>('.side')].map((s) => s.dataset.sport)).toEqual(['f1', 'ufc']);
    await mount('');
    expect($('#sports')?.hidden).toBe(true);
    expect(scale.sides).toEqual(['f1', 'ufc']);
  });

  const DAY = 24 * 3600_000;
  const homeButtons = () => [...document.querySelectorAll('#home .dab')].map((b) => b.textContent);
  const goHome = async () => {
    $('#brand')?.click();
    await vi.advanceTimersByTimeAsync(10);
  };

  it('starts a visit on the first screen, which says how far they are', async () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    await arrive();
    expect($('#home')?.hidden).toBe(false);
    expect($('#game')?.inert).toBe(true);
    expect(text('#home-theme strong')).toBe(themeFor(1).title);
    expect(text('#home-sports')).toBe('FootballNBA');
    expect(homeButtons()).toEqual(['Sports', 'Play']);
    expect(scale.posed).toBe(true);
    // No button is picked out before anything is touched.
    expect(document.activeElement).toBe($('#home'));
    $('#home .main')?.click();
    expect(scale.posed).toBe(false);
    expect($('#home')?.hidden).toBe(true);
    expect($('#game')?.inert).toBe(false);

    name('football', answer('football', 0));
    // Closed and opened again.
    await arrive();
    expect(homeButtons()).toEqual(['Continue, 1 of 5']);
    expect(scale.filled).toBe(1);
    $('#home .main')?.click();
    await vi.advanceTimersByTimeAsync(10);
    expect(document.querySelectorAll('.foot .done')).toHaveLength(1);
    playAll();
    await arrive();
    expect(homeButtons()).toEqual(['Other two', 'See result']);
    expect(text('#home-line')).toContain('Next theme in');
    expect(scale.ranked).toBeNull();
    $('#home .main')?.click();
    await vi.advanceTimersByTimeAsync(10);
    expect($('.score')).not.toBeNull();
    expect(scale.ranked).not.toBeNull();
  });

  it('goes back to the first screen from the name at the top, which wins no time', async () => {
    type('football', '');
    vi.advanceTimersByTime(30_000);
    $('#typing-close')?.click();
    await goHome();
    expect($('#home')?.hidden).toBe(false);
    $('#home .main')?.click();
    await vi.advanceTimersByTimeAsync(10);
    type('football', '');
    expect(text('#seconds')).toBe('30');
  });

  it('has the end wait when they leave for the first screen after the last name', async () => {
    name('football', answer('football', 0));
    for (const i of [0, 1, 2]) name('nba', answer('nba', i));
    type('football', answer('football', 1));
    $('#matches button')?.click();
    await goHome();
    vi.advanceTimersByTime(8000);
    expect($('#home')?.hidden).toBe(false);
    expect(scale.ranked).toBeNull();
    $('#home .main')?.click();
    await vi.advanceTimersByTimeAsync(10);
    expect($('.score')).not.toBeNull();
  });

  it('opens the first screen for somebody back after a long time, not a short one', () => {
    const awayFor = (ms: number) => {
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(ms);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      hidden.mockRestore();
    };
    awayFor(5 * 60_000);
    expect($('#home')?.hidden).toBe(true);
    awayFor(40 * 60_000);
    expect($('#home')?.hidden).toBe(false);
  });

  it('lets the sports be changed from the first screen, before the first name', async () => {
    await goHome();
    $('#home .dab')?.click();
    expect($('#home')?.hidden).toBe(true);
    expect($('#sports')?.hidden).toBe(false);
    for (const at of [2, 3]) document.querySelectorAll<HTMLElement>('#sport-list button')[at]?.click();
    await vi.advanceTimersByTimeAsync(1100);
    expect($('#sports')?.hidden).toBe(true);
    expect(scale.sides).toEqual(['f1', 'ufc']);
    expect($('#game')?.inert).toBe(false);
    name('f1', answer('f1', 0));
    await goHome();
    expect(homeButtons()).toEqual(['Continue, 1 of 5']);
  });

  it('leads to an earlier theme from the first screen, and back to today’s', async () => {
    vi.setSystemTime(EPOCH_UTC + 2.5 * DAY);
    await arrive();
    expect(homeButtons()).toEqual(['Sports', 'Play', 'Earlier']);
    $('#home .dab:last-child')?.click();
    await vi.advanceTimersByTimeAsync(10);
    expect($('#home')?.hidden).toBe(true);
    expect(text('#brand')).toContain('No. 2');
    await goHome();
    expect(text('#home-theme small')).toBe('Yesterday’s theme');
    expect(homeButtons().at(-1)).toBe('Today');
    $('#home .dab:last-child')?.click();
    await vi.advanceTimersByTimeAsync(10);
    expect(text('#home-theme')).toBe(`Today’s theme${themeFor(3).title}`);
    // An unfinished one is taken up again. A finished one makes way for today's.
    $('#home .dab:last-child')?.click();
    await vi.advanceTimersByTimeAsync(10);
    name('football', answersTo(themeFor(2).football)[0]?.athlete.name ?? '');
    await arrive();
    expect(text('#home-theme strong')).toBe(themeFor(2).title);
    expect(homeButtons()[0]).toBe('Continue, 1 of 5');
  });

  it('offers the other two sports after the first two, and keeps both runs', async () => {
    playAll();
    const first = text('.score strong');
    const swap = async () => {
      ($('.actions button:nth-of-type(3)') as HTMLElement).click();
      await vi.advanceTimersByTimeAsync(10);
    };
    await swap();
    expect(scale.sides).toEqual(['f1', 'ufc']);
    // Not a free choice: it could be asked something already answered.
    await goHome();
    expect(homeButtons()).toEqual(['Play']);
    $('#home .main')?.click();
    for (const i of [0, 1, 2]) name('f1', answer('f1', i));
    for (const i of [0, 1]) name('ufc', answer('ufc', i));
    vi.advanceTimersByTime(4000);
    expect(text('#streak')).toBe('1 day streak');
    await swap();
    expect(text('.score strong')).toBe(first);
  });

  it('offers the new theme once the day has changed', () => {
    playAll();
    vi.advanceTimersByTime(13 * 3600_000);
    expect(text('.actions .dab:last-child')).toBe('New theme');
  });

  /** Plays the best known answers of a day. */
  const playDay = (day: number) => {
    const known = (sport: SportId, at: number) => name(sport, answersTo(themeFor(day)[sport])[at]?.athlete.name ?? '');
    for (const at of [0, 1, 2]) known('football', at);
    for (const at of [0, 1]) known('nba', at);
    vi.advanceTimersByTime(4000);
  };

  it('keeps a streak going past one missed day, and says so', async () => {
    playDay(1);
    vi.setSystemTime(EPOCH_UTC + 1.5 * DAY);
    await mount();
    expect(text('.foot')).toBe('Finish for a 2 day streak');
    playDay(2);
    vi.setSystemTime(EPOCH_UTC + 3.5 * DAY);
    await mount();
    expect(text('.foot')).toBe('Missed day forgiven. Finish for a 3 day streak');
    playDay(4);
    expect(text('#streak')).toBe('3 day streak');
    vi.setSystemTime(EPOCH_UTC + 9.5 * DAY);
    await mount();
    expect(text('.foot')).toContain('Press a plus');
    playDay(10);
    expect(text('#streak')).toBe('1 day streakBest: 3');
  });

  it('offers earlier themes after today, latest first, which do not count towards a streak', async () => {
    vi.setSystemTime(EPOCH_UTC + 2.5 * DAY);
    await mount();
    playDay(3);
    const more = async () => {
      expect(text('.actions .onward')).toBe('More');
      $('.actions .onward')?.click();
      await vi.advanceTimersByTimeAsync(10);
    };
    await more();
    expect(text('#title')).toBe(themeFor(2).title);
    expect($('#streak')?.hidden).toBe(true);
    playDay(2);
    expect(text('#streak')).toBe('1 day streak');
    await more();
    expect(text('#title')).toBe(themeFor(1).title);
    playDay(1);
    // Day 1 is as far back as there is.
    expect($('.actions .onward')).toBeNull();
    // Opened afresh, in another tab.
    window.sessionStorage.clear();
    await mount();
    expect(text('#brand')).toContain('No. 3');
    expect($('.score')).not.toBeNull();
    expect(text('#streak')).toBe('1 day streak');
  });

  it('comes back to the game that was open, after another page', async () => {
    vi.setSystemTime(EPOCH_UTC + 2.5 * DAY);
    await mount();
    playDay(3);
    $('.actions .onward')?.click();
    await vi.advanceTimersByTimeAsync(10);
    // Back through a plain link, which has lost what followed the address.
    readAbout();
    await arrive('');
    expect($('#home')?.hidden).toBe(true);
    expect(text('#brand')).toContain('No. 2');
    playDay(2);
    readAbout();
    await arrive('');
    expect(text('#brand')).toContain('No. 2');
    expect($('.score')).not.toBeNull();
    // Only once: after that it is a new visit, and today's theme.
    await arrive('');
    expect(text('#home-theme strong')).toBe(themeFor(3).title);
    await mount('');
    $('.actions button:nth-of-type(3)')?.click();
    await vi.advanceTimersByTimeAsync(10);
    readAbout();
    await arrive('');
    expect(scale.sides).toEqual(['f1', 'ufc']);
    expect($('#sports')?.hidden).toBe(true);
    // The next day starts with its own theme.
    vi.setSystemTime(EPOCH_UTC + 3.5 * DAY);
    await mount();
    expect(text('#brand')).toContain('No. 4');
  });

  it('goes no further back than five days', async () => {
    vi.setSystemTime(EPOCH_UTC + 19.5 * DAY);
    await mount();
    playDay(20);
    for (const day of [19, 18, 17, 16, 15]) {
      $('.actions .onward')?.click();
      await vi.advanceTimersByTimeAsync(10);
      expect(text('#brand')).toContain(`No. ${day}`);
      playDay(day);
    }
    expect($('.actions .onward')).toBeNull();
  });

  it('does not save or count practice, and moves on to the next theme', async () => {
    await mount('?try=1');
    playAll();
    expect(window.localStorage.length).toBe(0);
    ($('.actions button:nth-of-type(3)') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(10);
    expect(text('#title')).toBe(themeFor(2).title);
    expect(scale.ranked).toBeNull();
  });
});

describe('a challenge from a friend', () => {
  /** What a friend named: the best known F1 and UFC answers of a day, scoring as little as can be. */
  function friendsRun(day = 1): Run {
    let run = startRun(day, ['f1', 'ufc']);
    for (const [sport, at] of [['f1', 0], ['f1', 1], ['f1', 2], ['ufc', 0], ['ufc', 1]] as const) {
      const athlete = answersTo(themeFor(day)[sport])[at]?.athlete;
      run = (athlete && pick(run, sport, athlete)) as Run;
    }
    return run;
  }
  const query = (run: Run) => new URL(challengeLink(run, 'https://example.com/')).search;
  const rare = (sport: SportId, at: number, day = 1) => answersTo(themeFor(day)[sport]).at(at)?.athlete.name ?? '';
  const playRare = (day = 1) => {
    for (const at of [-1, -2]) name('f1', rare('f1', at, day));
    for (const at of [-1, -2, -3]) name('ufc', rare('ufc', at, day));
    vi.advanceTimersByTime(8000);
  };
  const HOURS = 3600_000;
  beforeEach(() => {
    vi.useFakeTimers({ now: EPOCH_UTC + 12 * HOURS });
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('opens with the score to beat and the same two sports, without asking for any', async () => {
    const friend = friendsRun();
    await mount(query(friend));
    expect($('#sports')?.hidden).toBe(true);
    expect($('#invite')?.hidden).toBe(false);
    expect(text('#invite-title')).toBe(`${scoreOf(friend).total} to beat`);
    expect(scale.sides).toEqual(['f1', 'ufc']);
    for (const p of friend.picks) expect(document.body.innerHTML).not.toContain(p.athlete.name);
    $('#invite button')?.click();
    expect($('#invite')?.hidden).toBe(true);
    expect(text('#line')).toContain(`Beat ${scoreOf(friend).total}`);
    // The first screen knows about the friend too, and keeps the two sports.
    $('#brand')?.click();
    await vi.advanceTimersByTimeAsync(10);
    expect(text('#home-theme small')).toContain(`${scoreOf(friend).total} to beat`);
    expect([...document.querySelectorAll('#home .dab')].map((b) => b.textContent)).toEqual(['Play']);
  });

  it('ends with both scores, and shows what the friend named', async () => {
    const friend = friendsRun();
    await mount(query(friend));
    $('#invite button')?.click();
    playRare();
    expect(text('#title')).toBe('You win');
    expect(text('#line')).toContain(`${text('.score strong')} to ${scoreOf(friend).total}`);
    expect(scale.friend).toBe(scoreOf(friend).total);
    expect(text('.actions .dab')).toBe('Reply');
    $('.actions button:nth-of-type(2)')?.click();
    expect([...document.querySelectorAll('.theirs span')].map((s) => s.textContent)).toEqual(friend.picks.map((p) => p.athlete.name));
  });

  it('shows the comparison at once to somebody who has already played', async () => {
    await mount('?sports=f1+ufc');
    playRare();
    expect(text('.actions .dab')).toBe('Challenge');
    await mount(query(friendsRun()));
    expect($('#invite')?.hidden).toBe(true);
    expect(text('#title')).toBe('You win');
  });

  it('is still there after reading another page', async () => {
    const friend = friendsRun();
    await mount(query(friend));
    await mount('');
    expect($('#invite')?.hidden).toBe(false);
    expect(text('#invite-title')).toBe(`${scoreOf(friend).total} to beat`);
  });

  it('is not a challenge to yourself', async () => {
    await mount('?sports=f1+ufc');
    playRare();
    await mount(query(loadRun(1, ['f1', 'ufc'])));
    expect(text('.actions .dab')).toBe('Challenge');
    expect(scale.friend).toBeNull();
  });

  it('can be taken up a day late, which adds nothing to a streak', async () => {
    vi.setSystemTime(EPOCH_UTC + 36 * HOURS);
    await mount(query(friendsRun(1)));
    expect(text('#title')).toBe(themeFor(1).title);
    $('#invite button')?.click();
    playRare();
    expect(text('#title')).toBe('You win');
    expect(text('.actions .dab:last-child')).toBe('New theme');
    expect(document.querySelectorAll('.actions .dab')).toHaveLength(4);
    expect($('#streak')?.hidden).toBe(true);
    await mount(query(friendsRun(1)));
    expect(text('#title')).toBe('You win');
    // In a new tab they are still new: asked for two sports, on today's theme.
    window.sessionStorage.clear();
    await mount('');
    expect($('#sports')?.hidden).toBe(false);
    expect(text('#title')).toBe(themeFor(2).title);
  });

  it('opens the day as usual when the link is broken', async () => {
    for (const broken of ['?vs=', '?vs=1-abc', '?1-abc', '?99999-' + 'a'.repeat(20), query(friendsRun()).slice(0, -1), query(friendsRun(2))]) {
      await mount(broken);
      expect($('#invite')?.hidden).toBe(true);
      expect(text('#title')).toBe(themeFor(1).title);
    }
  });
});
