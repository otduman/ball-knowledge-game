// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SportId } from '../src/data/types';
import { answersTo, themeFor } from '../src/engine/daily';
import { EPOCH_UTC } from '../src/engine/rng';
import { startDaily } from '../src/ui/daily';

const html = readFileSync(resolve(process.cwd(), 'daily.html'), 'utf8');
const BODY = /<body[^>]*>([\s\S]*?)<\/body>/.exec(html)?.[1] ?? '';
const DAY_ONE = new Date(EPOCH_UTC);

function mount(query = ''): void {
  document.body.innerHTML = BODY.replace(/<script[\s\S]*?<\/script>/g, '');
  startDaily(DAY_ONE, query);
}
const text = (id: string) => document.getElementById(id)?.textContent ?? '';
const button = (sport: SportId) => document.querySelector<HTMLButtonElement>(`[data-sport="${sport}"] .name-one`);

function name(sport: SportId, who: string): void {
  button(sport)?.click();
  const input = document.getElementById('search') as HTMLInputElement;
  input.value = who;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector<HTMLButtonElement>('#sugg [role="option"]')?.click();
}
const answer = (sport: SportId, at: number) => answersTo(themeFor(1)[sport])[at]?.athlete.name ?? '';

function playAll(): void {
  name('football', answer('football', 0));
  name('nba', answer('nba', 0));
  name('nba', answer('nba', 5));
  name('football', answer('football', 5));
  name('football', 'Gianluigi Buffon');
}

describe('the daily run on screen', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mount();
  });

  it('opens with both questions showing', () => {
    expect(document.querySelectorAll('.ask-ticket h3')).toHaveLength(2);
    expect(text('left')).toBe('5');
    expect(document.getElementById('result')?.classList.contains('on')).toBe(false);
  });

  it('spends one shared pick per name and shows it on its ticket', () => {
    name('football', answer('football', 0));
    expect(text('left')).toBe('4');
    expect(document.querySelector('[data-sport="football"] .names .got')?.textContent).toContain(answer('football', 0));
    expect(document.getElementById('sheet')?.hidden).toBe(true);
  });

  it('only offers players of the sport being answered', () => {
    button('nba')?.click();
    const input = document.getElementById('search') as HTMLInputElement;
    input.value = 'Ronaldo';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const sports = [...document.querySelectorAll<HTMLElement>('#sugg [role="option"]')].map((o) => o.dataset.sport);
    expect(sports.every((s) => s === 'nba')).toBe(true);
  });

  it('ends after five with a score and the answers missed, and keeps it on reload', () => {
    playAll();
    expect(text('left')).toBe('0');
    expect(document.getElementById('result')?.classList.contains('on')).toBe(true);
    expect(document.querySelectorAll('.missed-head')).toHaveLength(2);
    expect(document.querySelector('.names .wrong')?.textContent).toContain('Buffon');
    expect(text('record')).toContain('Streak1');
    const rating = text('rating');
    mount();
    expect(text('rating')).toBe(rating);
    expect(button('football')?.textContent).toContain('Show all');
  });

  it('does not save or count a test run', () => {
    mount('?try=1');
    playAll();
    expect(document.getElementById('result')?.classList.contains('on')).toBe(true);
    expect(window.localStorage.length).toBe(0);
  });
});
