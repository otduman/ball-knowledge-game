import type { SportId } from '../data/types';
import { tierOf } from '../engine/scoring';

const PAPER = '#efe6cf';
const INK = '#14100f';
export const GOLD = '#f0c766';

/** Harder and harder shots, for rarer and rarer names. */
const SHOTS: Record<SportId, readonly [string, string, string]> = {
  football: ['Tap-in', 'Volley', 'Screamer'],
  nba: ['Free throw', 'Jumper', 'Dagger'],
  f1: ['On the grid', 'Fastest lap', 'Pole position'],
  ufc: ['Jab', 'Takedown', 'Knockout'],
};

/** What the page calls a name worth this much. */
export function shotFor(sport: SportId, points: number): string {
  if (!points) return 'Not on the list';
  return SHOTS[sport][tierOf(points)] ?? 'You know ball';
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const LANDS = 0.16;
/** The number's strip comes down this much after the word's. */
const LATER = 0.13;

const font = (px: number) => `400 ${px}px 'League Gothic', Impact, sans-serif`;
const WORD = 0.68;

/** Half the width of a tag, so that it can be kept on the page. */
export function tagReach(ctx: CanvasRenderingContext2D, word: string, type: number): number {
  ctx.font = font(type * WORD);
  return (ctx.measureText(word.toUpperCase()).width + type * WORD * 0.5) / 2 + type * 0.06;
}

/**
 * Two strips of paper slapped down one after the other: the shot, and what it
 * was worth. The number hangs to the right, or to the left if `side` is -1.
 */
export function drawTag(ctx: CanvasRenderingContext2D, word: string, points: number, colour: string, type: number, since: number, side = 1): void {
  strip(ctx, word.toUpperCase(), type * WORD, 0, 0, -0.045, PAPER, since);
  if (!points) return;
  const out = Math.min(type * 0.5, tagReach(ctx, word, type) * 0.45) * side;
  strip(ctx, `+${points}`, type * 0.95, out, type * 0.92, 0.05, colour, since - LATER);
}

/** When each word of "You know ball" comes down, and then the number, in seconds. */
export const BEATS = [0, 0.3, 0.6, 1.05] as const;

/** The rarest names get the words one at a time, each on a strip of its own. */
export function drawSlogan(ctx: CanvasRenderingContext2D, points: number, type: number, since: number): void {
  const at = (beat: 0 | 1 | 2 | 3) => since - BEATS[beat];
  strip(ctx, 'YOU', type * 0.8, type * -0.62, type * -1.32, -0.07, PAPER, at(0));
  strip(ctx, 'KNOW', type * 0.8, type * 0.42, type * -0.55, 0.04, PAPER, at(1));
  strip(ctx, 'BALL', type * 1.15, type * -0.16, type * 0.46, -0.045, PAPER, at(2));
  strip(ctx, `+${points}`, type * 0.95, type * 0.72, type * 1.46, 0.05, GOLD, at(3));
}

function strip(ctx: CanvasRenderingContext2D, text: string, px: number, x: number, y: number, turn: number, paper: string, since: number): void {
  const down = clamp(since / LANDS);
  if (down <= 0) return;
  const cut = cutStrip(text, px, paper);
  const width = cut.width / DETAIL;
  const height = cut.height / DETAIL;
  ctx.save();
  ctx.globalAlpha *= down;
  ctx.translate(x, y);
  ctx.rotate(turn);
  const size = 1 + 0.9 * (1 - down) ** 2;
  ctx.scale(size, size);
  ctx.drawImage(cut, -width / 2, -height / 2, width, height);
  ctx.restore();
}

/** Dots per unit. */
const DETAIL = 2;
/** Strips already made: a soft shadow is slow to draw anew for every frame. */
const made = new Map<string, HTMLCanvasElement>();

function cutStrip(text: string, px: number, paper: string): HTMLCanvasElement {
  const key = [text, px, paper].join('|');
  const before = made.get(key);
  if (before) return before;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.font = font(px);
  const width = ctx.measureText(text).width + px * 0.5;
  const height = px * 1.12;
  // Room around it for the shadow.
  const around = px * 0.6;
  canvas.width = Math.ceil((width + 2 * around) * DETAIL);
  canvas.height = Math.ceil((height + 2 * around) * DETAIL);
  ctx.setTransform(DETAIL, 0, 0, DETAIL, canvas.width / 2, canvas.height / 2);
  ctx.shadowColor = '#000a';
  // Shadows are measured in dots, whatever the scale.
  ctx.shadowBlur = px * 0.36 * DETAIL;
  ctx.shadowOffsetY = px * 0.12 * DETAIL;
  ctx.fillStyle = paper;
  ctx.fillRect(-width / 2, -height / 2, width, height);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = INK;
  ctx.font = font(px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, px * 0.05);
  if (made.size > 40) made.clear();
  made.set(key, canvas);
  return canvas;
}
