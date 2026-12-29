import { describe, expect, it } from 'vitest';
import { dayNumber, streak, untilNext } from '../src/engine/calendar';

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
    expect(streak([3, 4, 5], 5)).toBe(3);
    expect(streak([3, 4], 5)).toBe(2);
    expect(streak([], 5)).toBe(0);
  });

  it('breaks after a missed day, whatever came before', () => {
    expect(streak([1, 2, 3], 5)).toBe(0);
    expect(streak([1, 2, 3, 5], 5)).toBe(1);
  });
});
