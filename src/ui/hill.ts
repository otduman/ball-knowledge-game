import type { SportId } from '../data/types';
import { CROWD } from '../engine/crowd';
import { LEVELS } from '../engine/levels';
import type { HillBox } from './layout';

/** The hill runs from no points to this. The few scores beyond it stand at its end. */
const MOST = LEVELS.length * 100;
const GOLD = ['#d9a441', '#f0c766', '#b9791f', '#8f5a17', '#f7dfa0', '#c98d2c'];
const SLATE = ['#3a4345', '#4b5557', '#2b3234', '#5d6868', '#222829', '#465153'];
const PAPER = '#efe6cf';
const INK = '#14100f';

/* When things happen, in seconds from the end of the run. */
const SCALE_GONE = 0.6;
const GROWN = 1.7;
const DROPPED = 1.6;
const GRAVITY = 1700;
/** By now the ball lies still on the slope, with its name over it. */
const AT_REST = 4.5;

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
/** The same "random" number for the same n, so that the hill is painted the same way every time. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** The hill's height, 0 to 1, at even steps along it: a smooth curve through the crowd's scores. */
const STEPS = 200;
const SHAPE = (() => {
  const crowdAt = (points: number) =>
    CROWD.reduce((n, score) => {
      const spread = 16 + score * 0.07;
      return n + Math.exp(-((points - score) ** 2) / (2 * spread ** 2)) / spread;
    }, 0);
  // Brought down to the ground at both ends, so that it is exactly as wide as the levels.
  const heights = Array.from({ length: STEPS + 1 }, (_, i) => crowdAt((i / STEPS) * MOST) * clamp(Math.min(i, STEPS - i) / 12) ** 0.6);
  const top = Math.max(...heights);
  return heights.map((h) => h / top);
})();
const heightAt = (along: number) => SHAPE[Math.round(clamp(along) * STEPS)] as number;

/** Somebody on the hill: their score, and the sport they did better in, whose ball it is. */
export interface Standing {
  total: number;
  sport: SportId;
}

/** The players' scores as a painted hill, gold as far as you got, with your ball on the slope. */
export class Hill {
  private you: Standing = { total: 0, sport: 'football' };
  private friend: Standing | null = null;
  private time = -1;
  private painted: { key: string; gold: HTMLCanvasElement; slate: HTMLCanvasElement } | null = null;

  begin(you: Standing, friend: Standing | null): void {
    this.you = you;
    this.friend = friend;
    this.time = 0;
  }

  clear(): void {
    this.time = -1;
  }

  step(dt: number): void {
    if (this.time >= 0) this.time += dt;
  }

  /** Whether anything about it still changes. */
  get moving(): boolean {
    return this.time >= 0 && this.time < AT_REST;
  }

  /** How far the hill has taken the scale's place, 0 to 1. */
  get arrived(): number {
    return clamp(this.time / SCALE_GONE);
  }

  draw(ctx: CanvasRenderingContext2D, box: HillBox, density: number, ballOf: (sport: SportId) => HTMLImageElement): void {
    const { left, width, base, ball: r } = box;
    const { total } = this.you;
    const { gold, slate } = this.paint(box, density);
    const level = Math.min(LEVELS.length - 1, Math.floor(total / 100));
    // A ball stays over the hill at either end, and the gold ends under yours.
    const placeOf = (score: number) => clamp(score / MOST, r / width, 1 - r / width) * width;
    const goldTo = total >= MOST ? width : total ? placeOf(total) : 0;

    const show = (layer: HTMLCanvasElement, to: number) => {
      if (to <= 0) return;
      const tall = layer.height / density;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, base - tall, to, tall + 6);
      ctx.clip();
      ctx.drawImage(layer, left, base - tall + 4, width, tall);
      ctx.restore();
    };
    show(slate, width * ease((this.time - 0.2) / 1.3));
    show(gold, goldTo * ease((this.time - 1) / (GROWN - 1)));

    ctx.save();
    ctx.globalAlpha = this.arrived;
    this.levels(ctx, box, level);
    ctx.restore();

    // Yours is last, so that it falls last and lies on top.
    const all = [
      ...(this.friend ? [{ ...this.friend, word: 'FRIEND', after: DROPPED - 0.8 }] : []),
      { ...this.you, word: 'YOU', after: DROPPED },
    ].map((who) => ({ ...who, x: placeOf(who.total) }));
    const [one, two] = all;
    if (one && two) spread(one, two, 1.5 * r, r, width - r);
    const balls = all.map((who) => ({ ...who, x: left + who.x, rest: base - box.tall * heightAt(who.x / width) - r * 0.72 }));

    for (const { sport, x, rest, after } of balls) {
      const y = this.fall(rest, after);
      if (y === null) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.shadowColor = '#0b0c0d';
      ctx.shadowBlur = 8 * density;
      ctx.rotate(0.35);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(ballOf(sport), -r, -r, 2 * r, 2 * r);
      ctx.restore();
    }

    ctx.save();
    ctx.font = `400 ${box.type}px 'League Gothic', Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.fillStyle = PAPER;
    const words = balls.map(({ x, rest, word, after }) => {
      const wide = ctx.measureText(word).width;
      return { x: clamp(x - left, wide / 2, width - wide / 2), y: rest - r - 5, word, after, wide };
    });
    const [first, second] = words;
    if (first && second) {
      const apart = (first.wide + second.wide) / 2 + 10;
      // Side by side when they would run into each other, or into the other ball.
      if (Math.abs(first.x - second.x) < apart + r && Math.abs(first.y - second.y) < box.type + 2 * r + 8) {
        first.y = second.y = Math.min(first.y, second.y);
        const half = Math.max(first.wide, second.wide) / 2;
        spread(first, second, apart, half, width - half);
      }
    }
    for (const { x, y, word, after } of words) {
      ctx.globalAlpha = clamp((this.time - after - 0.8) * 4);
      ctx.strokeText(word, left + x, y);
      ctx.fillText(word, left + x, y);
    }
    ctx.restore();
  }

  /** Where the ball is on its way down to `rest`, with one small bounce. Null before it is let go. */
  private fall(rest: number, after: number): number | null {
    const time = this.time - after;
    if (time < 0) return null;
    const from = -60;
    const down = Math.sqrt((2 * (rest - from)) / GRAVITY);
    if (time < down) return from + (GRAVITY * time ** 2) / 2;
    const up = GRAVITY * down * 0.16;
    const since = time - down;
    return since < (2 * up) / GRAVITY ? rest - (up * since - (GRAVITY * since ** 2) / 2) : rest;
  }

  /** The level names, spread along the whole foot of the hill. Yours is on a paper tag. */
  private levels(ctx: CanvasRenderingContext2D, { left, width, base, type }: HillBox, reached: number): void {
    const each = width / LEVELS.length;
    const y = base + 12 + type * 0.8;
    // The ground, marked where one level ends and the next begins.
    ctx.fillStyle = '#efe6cfb0';
    ctx.fillRect(left, base, width, 2);
    for (let i = 0; i <= LEVELS.length; i++) ctx.fillRect(left + (i * (width - 2)) / LEVELS.length, base, 2, 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${type}px 'League Gothic', Impact, sans-serif`;
    LEVELS.forEach(({ title }, i) => {
      const x = left + (i + 0.5) * each;
      const name = title.toUpperCase();
      ctx.save();
      ctx.translate(x, y);
      if (i === reached) {
        ctx.rotate(-0.04);
        const across = Math.min(each + 2, ctx.measureText(name).width + type * 0.6);
        ctx.fillStyle = PAPER;
        ctx.fillRect(-across / 2, -type * 0.66, across, type * 1.28);
        ctx.fillStyle = INK;
      } else {
        ctx.fillStyle = '#efe6cfcc';
      }
      ctx.fillText(name, 0, type * 0.04);
      ctx.restore();
    });
  }

  /** Both colours of the whole hill, painted once for each size of the page. */
  private paint(box: HillBox, density: number): { gold: HTMLCanvasElement; slate: HTMLCanvasElement } {
    const key = [box.width, box.tall, density].join();
    if (this.painted?.key !== key) {
      this.painted = { key, gold: brushwork(box, density, GOLD, 0), slate: brushwork(box, density, SLATE, 7) };
    }
    return this.painted;
  }
}

/** Moves two things on the hill at least so far apart, evenly, and keeps both between the ends. */
function spread(one: { x: number }, two: { x: number }, apart: number, from: number, to: number): void {
  const [low, high] = one.x < two.x || (one.x === two.x && one.x < (from + to) / 2) ? [one, two] : [two, one];
  if (high.x - low.x >= apart) return;
  const middle = clamp((low.x + high.x) / 2, from + apart / 2, to - apart / 2);
  low.x = middle - apart / 2;
  high.x = middle + apart / 2;
}

/** The hill in short strokes that follow the slope at its edge. */
function brushwork({ width, tall }: HillBox, density: number, colours: readonly string[], seed: number): HTMLCanvasElement {
  const above = 14;
  const layer = document.createElement('canvas');
  layer.width = Math.round(width * density);
  layer.height = Math.round((tall + above) * density);
  const ctx = layer.getContext('2d') as CanvasRenderingContext2D;
  ctx.scale(layer.width / width, density);
  const foot = tall + above;
  const k = Math.sqrt(width / 358);
  const strokes = Math.round((width * tall) / 42 / k ** 2);
  for (let i = 0; i < strokes; i++) {
    const at = chance(i + seed);
    const high = tall * heightAt(at);
    const down = chance(i * 3.3) ** 0.85 * high;
    const slope = ((heightAt(at + 0.02) - heightAt(at - 0.02)) * tall) / (0.04 * width);
    const edge = 1 - clamp(down / (70 * k));
    const long = Math.min((9 + chance(i * 2.7) * 17) * k, 8 + high * 0.6);
    const thick = Math.min((3 + chance(i * 4.9) * 5) * k, 2 + high * 0.3);
    ctx.save();
    ctx.translate(at * width, foot - high + down);
    ctx.rotate(-Math.atan(slope) * edge + (chance(i * 5.1) - 0.5) * 0.5);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = colours[Math.floor(chance(i * 6.7) * colours.length)] as string;
    // Four hairs to a brush, each lifting a little earlier or later.
    for (let hair = 0; hair < 4; hair++) {
      ctx.fillRect(-long / 2 + chance(i + hair) * 4, -thick / 2 + (hair * thick) / 4, long - chance(i - hair) * 5, thick / 4 - 0.25);
    }
    ctx.restore();
  }
  return layer;
}
