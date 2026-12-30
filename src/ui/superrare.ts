import type { SportId } from '../data/types';

const GOLD = ['#f0c766', '#d9a441', '#f7dfa0', '#b9791f', '#fff3d0'];
const INK = '#14100f';
const WORDS = 'BALL KNOWLEDGE';

/* When things happen, in seconds from the ball hitting the bowl. */
const FREEZE = 0.11;
const FLASH = 0.22;
const RAYS_GONE = 1.5;
const STAMPED = 0.16;
const OVER = 2.3;

/** A painted swipe, in gold or in a sport's own colour. */
type Paint = 'gold' | SportId;

interface Stroke {
  x: number; y: number; vx: number; vy: number;
  long: number; thick: number; colour: string;
  left: number; life: number;
  /** How hard it is pulled down, and how fast it is slowed. */
  weight: number; drag: number;
}
interface Ray { angle: number; from: number; long: number; thick: number; paint: Paint; late: number }

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const easeOut = (n: number) => 1 - (1 - clamp(n)) ** 4;
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const oneOf = (colours: readonly string[]) => colours[Math.floor(Math.random() * colours.length)] as string;

/**
 * What happens when a name worth 95 or more is played: the room goes dark while
 * the ball falls burning, everything stops for a moment as it hits, and then
 * gold paint is thrown over the whole page.
 */
export class SuperRare {
  private falling = false;
  /** Seconds since the hit, or less than nothing before it. */
  private time = -1;
  private dark = 0;
  private strokes: Stroke[] = [];
  private rays: Ray[] = [];
  private x = 0;
  private y = 0;
  private points = 0;

  constructor(private readonly swipe: (paint: Paint) => HTMLImageElement) {}

  begin(): void {
    this.clear();
    this.falling = true;
  }

  clear(): void {
    this.falling = false;
    this.time = -1;
    this.dark = 0;
    this.strokes = [];
    this.rays = [];
  }

  get playing(): boolean {
    return this.falling || this.time >= 0;
  }

  /** How fast the scale's own time runs: slowly while the ball hangs, not at all as it hits. */
  pace(height: number): number {
    if (this.falling) return height > 1.6 ? 0.55 : 1.7;
    return this.time >= 0 && this.time < FREEZE ? 0 : 1;
  }

  /** Burning paint, left behind where the ball has just been. */
  trail(x: number, y: number, radius: number, k: number): void {
    for (let i = 0; i < 3; i++) {
      this.strokes.push({
        x: x + between(-0.8, 0.8) * radius, y: y - between(0, 1.4) * radius,
        vx: between(-14, 14) * k, vy: between(-150, -40) * k,
        long: between(16, 46) * k, thick: between(3, 8) * k, colour: oneOf(GOLD),
        left: between(0.25, 0.6), life: 0.6, weight: 0, drag: 0,
      });
    }
  }

  hit(x: number, y: number, points: number, reach: number, k: number, sport: SportId, colour: string): void {
    this.falling = false;
    this.time = 0;
    this.x = x;
    this.y = y;
    this.points = points;
    this.strokes = [];
    this.rays = Array.from({ length: 34 }, (_, i) => ({
      angle: ((i + between(-0.4, 0.4)) / 34) * Math.PI * 2,
      from: between(0.05, 0.16) * reach,
      long: between(0.3, 0.95) * reach,
      thick: between(30, 92) * k,
      paint: i % 5 === 0 ? sport : 'gold',
      late: between(0, 0.09),
    }));
    for (let i = 0; i < 130; i++) {
      const angle = between(-Math.PI, 0) + between(-0.3, 0.3);
      const speed = between(140, 900) * k;
      const life = between(0.7, 2);
      this.strokes.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        long: between(7, 26) * k, thick: between(2, 7) * k,
        colour: i % 6 === 0 ? colour : oneOf(GOLD),
        left: life, life, weight: between(260, 620) * k, drag: 1.6,
      });
    }
  }

  /** Runs on real time, not the scale's. */
  step(dt: number): void {
    const to = this.falling ? 0.72 : this.time >= 0 && this.time < 1.3 ? 0.6 : 0;
    this.dark += (to - this.dark) * Math.min(1, dt * (this.falling ? 5 : 3.5));
    if (this.time >= 0) this.time += dt;
    if (this.time > OVER && this.dark < 0.01) this.clear();
    if (this.time >= 0 && this.time < FREEZE) return;
    for (const s of this.strokes) {
      const slow = 1 - Math.min(1, s.drag * dt);
      s.vx *= slow;
      s.vy = s.vy * slow + s.weight * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.left -= dt;
    }
    this.strokes = this.strokes.filter((s) => s.left > 0);
  }

  /** The page jumps with the hit. Grown a little meanwhile, so that no edge shows. */
  shake(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.time < 0) return;
    const force = Math.exp(-this.time * 5.5);
    if (force < 0.01) return;
    const far = Math.min(width, 700) * 0.026 * force;
    const grown = 1 + 0.075 * force;
    ctx.translate(width / 2 + Math.sin(this.time * 71) * far, height / 2 + Math.cos(this.time * 83) * far);
    ctx.scale(grown, grown);
    ctx.translate(-width / 2, -height / 2);
  }

  /** Behind the scale: the dark, and a burst of brushstrokes from where the ball hit. */
  drawBehind(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.dark > 0.003) {
      ctx.fillStyle = `rgb(6 6 7 / ${this.dark})`;
      ctx.fillRect(-40, -40, width + 80, height + 80);
    }
    if (this.time >= 0 && this.time < RAYS_GONE) {
      const fade = 1 - clamp((this.time - 0.45) / (RAYS_GONE - 0.45));
      for (const r of this.rays) {
        const out = easeOut((this.time - r.late) / 0.42);
        if (out <= 0) continue;
        // The near end leaves too, so that the burst flies apart as it fades.
        const near = r.from + r.long * 0.55 * clamp((this.time - 0.35) / 1.1);
        brush(ctx, this.swipe(r.paint), this.x, this.y, r.angle, near, r.from + r.long * out, r.thick, fade);
      }
    }
    if (this.falling) this.drawStrokes(ctx);
  }

  /** In front of it: the flash, the flying paint and the words. */
  drawFront(ctx: CanvasRenderingContext2D, width: number, height: number, middle: number, type: number): void {
    if (this.time < 0) return;
    this.drawStrokes(ctx);
    if (this.time < FLASH) {
      ctx.fillStyle = `rgb(255 243 208 / ${0.8 * (1 - this.time / FLASH) ** 1.5})`;
      ctx.fillRect(-40, -40, width + 80, height + 80);
    }

    const since = this.time - FREEZE;
    if (since < 0) return;
    const down = clamp(since / STAMPED);
    ctx.save();
    ctx.globalAlpha = down * (1 - clamp((this.time - OVER + 0.35) / 0.35));
    ctx.translate(width / 2, middle);
    ctx.rotate(-0.075);
    const size = 1 + 1.5 * (1 - down) ** 2 + 0.05 * clamp(since / OVER);
    ctx.scale(size, size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const big = type * 1.25;
    ctx.font = `400 ${type}px 'League Gothic', Impact, sans-serif`;
    // As big as asked for, unless the page is too narrow for the words.
    type *= Math.min(1, (width * 0.8) / ctx.measureText(WORDS).width);
    ctx.font = `400 ${type}px 'League Gothic', Impact, sans-serif`;
    const across = ctx.measureText(WORDS).width + type * 0.5;
    // Swiped on from the left as the words come down.
    const swiped = easeOut(since / 0.28);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-across * 0.75, -type, across * 1.5 * swiped, type * 2);
    ctx.clip();
    for (const [dx, dy, turn] of [[0.02, -0.1, 0.02], [0, 0.12, -0.015]] as const) {
      brush(ctx, this.swipe('gold'), across * dx, type * dy, turn, -across * 0.62, across * 0.72, type * 1.7, 1);
    }
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.fillText(WORDS, 0, type * 0.05);
    ctx.lineJoin = 'round';
    ctx.lineWidth = big * 0.13;
    ctx.strokeStyle = INK;
    ctx.fillStyle = GOLD[0] as string;
    ctx.font = `400 ${big}px 'League Gothic', Impact, sans-serif`;
    ctx.strokeText(`+${this.points}`, 0, type * 0.6 + big * 0.62);
    ctx.fillText(`+${this.points}`, 0, type * 0.6 + big * 0.62);
    ctx.restore();
  }

  private drawStrokes(ctx: CanvasRenderingContext2D): void {
    for (const s of this.strokes) {
      const fade = clamp((s.left / s.life) * 2.2);
      ctx.save();
      ctx.globalAlpha *= fade;
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.vy, s.vx));
      ctx.fillStyle = s.colour;
      // A fleck of paint: thick at the front, dragged out behind.
      ctx.beginPath();
      ctx.moveTo(s.long / 2, 0);
      ctx.quadraticCurveTo(s.long * 0.3, s.thick, -s.long / 2, s.thick * 0.12);
      ctx.quadraticCurveTo(s.long * 0.2, -s.thick, s.long / 2, 0);
      ctx.fill();
      ctx.restore();
    }
  }
}

/** One painted swipe, drawn from `from` to `to` along a line out of a point. */
function brush(ctx: CanvasRenderingContext2D, paint: HTMLImageElement, x: number, y: number, angle: number, from: number, to: number, thick: number, alpha: number): void {
  if (to <= from || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(paint, from, -thick / 2, to - from, thick);
  ctx.restore();
}
