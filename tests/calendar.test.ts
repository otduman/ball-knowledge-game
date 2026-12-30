import { describe, expect, it } from 'vitest';
import { bestStreak, dayNumber, streak, untilNext } from '../src/engine/calendar';

const at = (iso: string) => new Date(`${iso}Z`);

describe('the calendar', () => {
  it('numbers days from the first of January 2026 and changes at midnight UTC', () => {
    expect(dayNumber(at('2026-01-01T00:00:00'))).toBe(1);
    expect(dayNumber(at('2026-01-01T23:59:59'))).toBe(1);
    expect(dayNumber(at('2026-01-02T00:00:00'))).toBe(2);
  });

  it('says how long the wait is', () => {
    expect(untilNext(at('2026-03-05T18:48:00'))).toBe('5h 12m');
    expect(untilNext(at('2026-03-05T23:59:30'))).toBe('1m');
    expect(untilNext(at('2026-03-05T00:00:00'))).toBe('24h 0m');
  });
});

describe('a streak', () => {
  it('counts days in a row, up to today or up to yesterday', () => {
    expect(streak([3, 4, 5], 5).days).toBe(3);
    expect(streak([3, 4], 5).days).toBe(2);
    expect(streak([], 5).days).toBe(0);
  });

  it('forgives one missed day, which does not count', () => {
    expect(streak([1, 2, 3, 5], 5)).toEqual({ days: 4, atRisk: false });
    expect(streak([1, 2, 3], 5)).toEqual({ days: 3, atRisk: true });
    expect(streak([1, 2, 3, 4], 5).atRisk).toBe(false);
  });

  it('breaks after two missed days, or a second one within a week', () => {
    expect(streak([1, 2, 3], 6).days).toBe(0);
    expect(streak([1, 2, 3, 6], 6).days).toBe(1);
    // Missed the 4th and the 10th, then the 4th and the 11th.
    expect(streak([1, 2, 3, 5, 6, 7, 8, 9, 11], 11).days).toBe(6);
    expect(streak([1, 2, 3, 5, 6, 7, 8, 9, 10, 12], 12).days).toBe(10);
  });

  it('remembers the best one', () => {
    expect(bestStreak([])).toBe(0);
    expect(bestStreak([1, 2, 3, 4, 20, 21])).toBe(4);
  });
});
