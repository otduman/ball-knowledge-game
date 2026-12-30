import type { SportId } from '../data/types';
import { SIDES } from '../engine/daily';
import { SUPER_RARE, LEAST_POINTS } from '../engine/scoring';
import geo from '../paint/geo.json';
import { SuperRare } from './superrare';
import { Hill } from './hill';
import type { Layout } from './layout';
import { loadPaint } from './paint';

export const COLOUR: Record<SportId, string> = { football: '#7fc9ae', nba: '#f28c2a' };
const PAPER = '#efe6cf';

/** What the game needs from the scale. The tests use a stand-in: jsdom cannot draw. */
export interface Weighing {
  /** A ball falls into a sport's bowl. No points is a wrong name: it bounces out. */
  drop(sport: SportId, points: number): void;
  /** Puts balls straight in at rest, for a run picked up where it was left. */
  fill(balls: ReadonlyArray<{ sport: SportId; points: number }>): void;
  /** The run is over: the scale makes way for the hill, with you on it. `fill` brings the scale back. */
  rank(total: number, stronger: SportId): void;
  /** Called when a ball lands. */
  onLand: (sport: SportId, points: number) => void;
}

type Vec = [number, number, number];

/**
 * A ball lives in its bowl's own space: x along the beam, y away from us, z up,
 * with the origin at the centre of the sphere the bowl is cut from.
 */
interface Ball {
  points: number;
  radius: number;
  at: Vec;
  speed: Vec;
  /** Which of the three painted balls. */
  look: number;
  turn: number;
  landed: boolean;
  /** Bounced out: a wrong name on its way off the scale. */
  gone: boolean;
  alpha: number;
}

interface Bowl {
  balls: Ball[];
  /** Swing of the hanging bowl, and how fast it is swinging. */
  swing: number;
  swingSpeed: number;
}

interface Speck { x: number; y: number; vx: number; vy: number; length: number; width: number; colour: string; left: number }
interface Label { x: number; y: number; text: string; size: number; colour: string; left: number }

const [PIVOT_X, PIVOT_Y] = geo.pivot as [number, number];
const [HOOK_X, HOOK_Y] = geo.hook as [number, number];
const [BOWL_X, BOWL_Y] = geo.c as [number, number];
const BOXES = geo.box as unknown as Record<string, [number, number, number, number]>;

const INSIDE = geo.RC - geo.th;
const RIM = geo.RC - geo.DEP;
/** The radius the balls were painted at. */
const PAINTED_RADIUS = 0.44;
/** Difference in points that tips the beam all the way. */
const FULL_TIP = 130;
const MOST_TILT = 0.33;
/** The size on a phone, which the specks and labels were drawn for. */
const PHONE_SIZE = 0.345;

const sign = (sport: SportId) => (sport === 'football' ? -1 : 1);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

const PIECES = Object.keys(BOXES).flatMap((name) => (name === 'stand' ? ['stand_0'] : [0, 1, 2].map((i) => `${name}_${i}`)));

/**
 * The painted scale. Everything is a loose painting moved about on a canvas:
 * the beam is a spring, the bowls swing from it, and the balls are spheres
 * rolling in a round bowl. Each piece was painted three times and the paintings
 * take turns, so that the picture is never quite still.
 */
export class Scale implements Weighing {
  onLand: Weighing['onLand'] = () => {};

  private readonly ctx: CanvasRenderingContext2D;
  /** The right-hand ground, cut to its ragged edge before it goes on the page. */
  private readonly over = document.createElement('canvas');
  private readonly overCtx: CanvasRenderingContext2D;
  private readonly art = new Map<string, HTMLImageElement>();
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)');

  private page: Layout | null = null;
  private shape: 'tall' | 'wide' = 'tall';
  private bowls: Record<SportId, Bowl> = { football: emptyBowl(), nba: emptyBowl() };
  private tilt = 0;
  private tiltSpeed = 0;
  /** How far the colours have moved toward the lighter side, -1 to 1. */
  private flood = 0;
  private specks: Speck[] = [];
  private labels: Label[] = [];

  private readonly hill = new Hill();
  private readonly fanfare = new SuperRare((paint) => this.image(`swipe_${paint}`));

  private last = 0;
  private sinceRepaint = 0;
  private painting = 0;
  private restedFor = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.overCtx = this.over.getContext('2d') as CanvasRenderingContext2D;
  }

  /** Loads what this layout needs, then draws it. Safe to call on every resize. */
  async show(page: Layout): Promise<void> {
    const shape = page.width / page.height > 0.8 ? 'wide' : 'tall';
    const names = [...PIECES, 'swipe_gold', ...SIDES.map((s) => `swipe_${s}`), ...SIDES.map((s) => `bg_${s}_${shape}`), `mask_${shape}`];
    await Promise.all(names.filter((n) => !this.art.has(n)).map(async (n) => this.art.set(n, await loadPaint(n))));
    const first = this.page === null;
    this.page = page;
    this.shape = shape;

    const density = Math.min(3, page.zoom * (window.devicePixelRatio || 1));
    for (const c of [this.canvas, this.over]) {
      c.width = Math.round(page.width * density);
      c.height = Math.round(page.height * density);
    }
    this.draw();
    if (first) {
      this.still.addEventListener('change', () => this.run());
      this.run();
    }
  }

  drop(sport: SportId, points: number): void {
    const { balls } = this.bowls[sport];
    const n = balls.length;
    const side = n % 2 ? 0.3 : -0.3;
    balls.push({
      points,
      radius: points ? 0.27 + (0.2 * points) / 100 : 0.26,
      at: [side + (Math.random() - 0.5) * 0.1, [0.1, -0.28, 0.25, -0.05][n % 4] as number, 4.6],
      speed: [0, 0, 0],
      look: n % 3,
      turn: (Math.random() - 0.5) * 0.5,
      landed: false,
      gone: false,
      alpha: 1,
    });
    if (points >= SUPER_RARE) this.fanfare.begin();
    if (this.still.matches) this.settle();
  }

  fill(balls: ReadonlyArray<{ sport: SportId; points: number }>): void {
    this.bowls = { football: emptyBowl(), nba: emptyBowl() };
    this.hill.clear();
    this.tilt = this.tiltSpeed = this.flood = 0;
    const tell = this.onLand;
    this.onLand = () => {};
    for (const { sport, points } of balls) {
      this.drop(sport, points);
      for (let i = 0; i < 300; i++) this.step(0.006);
    }
    this.settle();
    this.onLand = tell;
  }

  rank(total: number, stronger: SportId): void {
    this.hill.begin(total, stronger);
    if (this.still.matches) this.settle();
  }

  private settle(): void {
    for (let i = 0; i < 1200; i++) this.step(0.006);
    this.specks = [];
    this.labels = [];
    this.fanfare.clear();
    if (this.page) this.draw();
  }

  private weight(sport: SportId): number {
    return this.bowls[sport].balls.reduce((n, b) => n + (b.landed ? b.points : 0), 0);
  }

  /* ---- movement ---- */

  private run(): void {
    if (this.still.matches) return this.settle();
    const frame = (now: number) => {
      if (this.still.matches) return;
      const dt = Math.min(0.04, (now - this.last) / 1000);
      this.last = now;
      if (this.fanfare.playing) this.burn(dt);
      const pace = this.fanfare.playing ? this.fanfare.pace(this.falling()?.ball.at[2] ?? 0) : 1;
      for (let i = 0; i < 4; i++) this.step((dt / 4) * pace);
      const moving =
        Math.abs(this.tiltSpeed) > 0.02 ||
        SIDES.some((s) => this.bowls[s].balls.some((b) => !b.landed || (b.gone && b.alpha > 0)));
      this.restedFor = moving ? 0 : this.restedFor + dt;
      this.sinceRepaint += dt;
      if (this.sinceRepaint > (moving ? 0.11 : 0.34)) {
        this.sinceRepaint = 0;
        this.painting = (this.painting + 1) % 3;
      }
      this.draw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame((now) => {
      this.last = now;
      frame(now);
    });
  }

  /** The super rare ball on its way down, if there is one. */
  private falling(): { sport: SportId; ball: Ball } | undefined {
    for (const sport of SIDES) {
      const ball = this.bowls[sport].balls.find((b) => !b.landed && b.points >= SUPER_RARE);
      if (ball) return { sport, ball };
    }
    return undefined;
  }

  private burn(dt: number): void {
    this.fanfare.step(dt);
    const down = this.falling();
    if (!down || !this.page) return;
    const { size } = this.page;
    const [x, y] = this.bowlAt(down.sport);
    const { at, radius } = down.ball;
    this.fanfare.trail(x + at[0] * geo.k * size, y - at[2] * geo.kz * size - at[1] * geo.ky * size, radius * geo.k * size, size / PHONE_SIZE);
  }

  private step(dt: number): void {
    this.hill.step(dt);
    const lean = clamp((this.weight('nba') - this.weight('football')) / FULL_TIP, -1, 1);
    const pull = (lean * 0.25 - this.tilt) * 26 - this.tiltSpeed * 2.6;
    this.tiltSpeed += pull * dt;
    this.tilt = clamp(this.tilt + this.tiltSpeed * dt, -MOST_TILT, MOST_TILT);
    this.flood += (lean - this.flood) * Math.min(1, dt * 1.7);

    for (const sport of SIDES) {
      const bowl = this.bowls[sport];
      bowl.swingSpeed += (-bowl.swing * 30 - bowl.swingSpeed * 1.8 - sign(sport) * pull * 0.16) * dt;
      bowl.swing += bowl.swingSpeed * dt;
      this.roll(sport, dt);
    }

    for (const p of this.specks) {
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.left -= dt;
    }
    this.specks = this.specks.filter((p) => p.left > 0);
    for (const l of this.labels) {
      l.y -= dt * 46 * Math.min(1, l.left);
      l.left -= dt;
    }
    this.labels = this.labels.filter((l) => l.left > 0);
  }

  private roll(sport: SportId, dt: number): void {
    const { balls, swing } = this.bowls[sport];
    for (const b of balls) {
      b.speed[2] -= 11 * dt;
      if (b.gone) {
        for (const i of [0, 1, 2] as const) b.at[i] += b.speed[i] * dt;
        b.alpha = Math.max(0, b.alpha - dt * 0.9);
        b.turn += b.speed[0] * dt * 2;
        continue;
      }
      b.speed[0] -= Math.sin(swing) * 6 * dt;
      for (const i of [0, 1, 2] as const) {
        b.speed[i] *= 1 - (b.landed ? 2.2 : 0.05) * dt;
        b.at[i] += b.speed[i] * dt;
      }
      // Against the inside of the bowl.
      const far = Math.hypot(...b.at);
      const most = INSIDE - b.radius;
      if (b.at[2] >= 0 || far <= most) continue;
      const out = b.at.map((c) => c / far) as Vec;
      const into = b.speed[0] * out[0] + b.speed[1] * out[1] + b.speed[2] * out[2];
      if (!b.landed) this.land(sport, b);
      if (!b.points) {
        b.gone = true;
        b.speed = [sign(sport) * 2.3, -1.4, 4.2];
        continue;
      }
      for (const i of [0, 1, 2] as const) {
        b.at[i] = out[i] * most;
        if (into > 0) b.speed[i] -= out[i] * into * (into > 0.8 ? 1.28 : 1);
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      balls.forEach((a, i) => balls.slice(0, i).forEach((b) => this.collide(sport, a, b)));
    }
  }

  private collide(sport: SportId, a: Ball, b: Ball): void {
    if (a.gone || b.gone) return;
    const gap = [a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]] as Vec;
    const far = Math.hypot(...gap) || 1e-3;
    const overlap = a.radius + b.radius - far;
    if (overlap <= 0) return;
    const share = b.radius ** 3 / (a.radius ** 3 + b.radius ** 3);
    for (const ball of [a, b]) if (!ball.landed) this.land(sport, ball);
    const closing = [0, 1, 2].reduce((n, i) => n + ((a.speed[i] as number) - (b.speed[i] as number)) * ((gap[i] as number) / far), 0);
    for (const i of [0, 1, 2] as const) {
      const n = gap[i] / far;
      a.at[i] += n * overlap * share;
      b.at[i] -= n * overlap * (1 - share);
      if (closing < 0) {
        a.speed[i] -= n * closing * 1.25 * share;
        b.speed[i] += n * closing * 1.25 * (1 - share);
      }
    }
    for (const ball of [a, b]) {
      if (ball.points) continue;
      ball.gone = true;
      ball.speed = [sign(sport) * 2.3, -1.4, 4];
    }
  }

  private land(sport: SportId, ball: Ball): void {
    ball.landed = true;
    this.tiltSpeed += sign(sport) * (ball.points ? 0.25 + (ball.points / 100) * 0.75 : 0.12);
    this.bowls[sport].swingSpeed += (Math.random() - 0.5) * 1.2;
    this.onLand(sport, ball.points);
    if (!this.page) return;

    const k = this.page.size / PHONE_SIZE;
    const [x, y] = this.bowlAt(sport);
    if (ball.points >= SUPER_RARE) {
      const { width, height } = this.page;
      this.fanfare.hit(x, y + 40 * k, ball.points, Math.hypot(width, height) * 0.62, k, sport, COLOUR[sport]);
      this.tiltSpeed += sign(sport) * 1.1;
      // Everything else on the scale jumps.
      for (const s of SIDES) for (const b of this.bowls[s].balls) if (b !== ball && b.landed && !b.gone) b.speed[2] += 1.6 + Math.random();
      return;
    }
    this.labels.push({
      x: clamp(x, 74 * k, this.page.width - 74 * k),
      y: y + 40 * k,
      text: ball.points ? `+${ball.points}` : 'Not on the list',
      size: (ball.points ? 44 + ball.points * 0.26 : 30) * Math.sqrt(k),
      colour: ball.points ? COLOUR[sport] : PAPER,
      left: 1.7,
    });
    const splash = ball.points ? 7 + (ball.points - LEAST_POINTS) / 9 : 4;
    for (let i = 0; i < splash; i++) {
      this.specks.push({
        x: x + (Math.random() - 0.5) * 60 * k,
        y: y + 40 * k,
        vx: (Math.random() - 0.5) * 190 * k,
        vy: (-60 - Math.random() * 170) * k,
        length: (4 + Math.random() * 12) * k,
        width: (1.5 + Math.random() * 3) * k,
        colour: Math.random() < 0.25 ? PAPER : COLOUR[sport],
        left: 0.5 + Math.random() * 0.5,
      });
    }
  }

  /* ---- drawing ---- */

  private image(name: string): HTMLImageElement {
    return this.art.get(name) as HTMLImageElement;
  }

  /** A point of the painting, on the page. */
  private place(x: number, y: number): [number, number] {
    const { left, top, size } = this.page as Layout;
    return [left + x * size, top + y * size];
  }

  /** The end of the beam that a bowl hangs from. */
  private hookAt(sport: SportId): [number, number] {
    const [x, y] = this.place(PIVOT_X, PIVOT_Y);
    const arm = (PIVOT_X - HOOK_X) * (this.page as Layout).size * sign(sport);
    return [x + arm * Math.cos(this.tilt), y + arm * Math.sin(this.tilt)];
  }

  private bowlAt(sport: SportId): [number, number] {
    const [x, y] = this.hookAt(sport);
    const { size } = this.page as Layout;
    return [x - sign(sport) * (BOWL_X - HOOK_X) * size, y + (BOWL_Y - HOOK_Y) * size];
  }

  private piece(name: string, painting: number): void {
    const [x, y, w, h] = BOXES[name] as [number, number, number, number];
    const { size } = this.page as Layout;
    this.ctx.drawImage(this.image(`${name}_${painting}`), ...this.place(x, y), w * size, h * size);
  }

  private draw(): void {
    const { ctx } = this;
    const density = this.canvas.width / (this.page as Layout).width;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    this.fanfare.shake(ctx, (this.page as Layout).width, (this.page as Layout).height);
    this.ground(density);
    this.fanfare.drawBehind(ctx, (this.page as Layout).width, (this.page as Layout).height);

    const { arrived } = this.hill;
    if (arrived > 0) {
      ctx.fillStyle = `rgb(11 12 13 / ${0.42 * arrived})`;
      ctx.fillRect(0, 0, (this.page as Layout).width, (this.page as Layout).height);
      const ball = this.image(`ball_${this.hill.sport}0_${this.painting}`);
      this.hill.draw(ctx, (this.page as Layout).hill, density, ball);
    }
    if (arrived < 1) this.drawScale(1 - arrived);
    this.drawSplash();
    const { width, height, size } = this.page as Layout;
    const middle = (this.place(0, PIVOT_Y)[1] + this.bowlAt('football')[1]) / 2;
    this.fanfare.drawFront(ctx, width, height, middle, 88 * Math.min(2, Math.sqrt(size / PHONE_SIZE) * 1.1));
  }

  private drawScale(alpha: number): void {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    this.piece('stand', 0);
    const [px, py] = this.place(PIVOT_X, PIVOT_Y);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(this.tilt);
    ctx.translate(-px, -py);
    this.piece('beam', this.painting);
    ctx.restore();
    for (const sport of SIDES) this.drawBowl(sport);
    ctx.globalAlpha = 1;
  }

  /** Paint thrown up by a ball, and what the ball was worth. */
  private drawSplash(): void {
    const { ctx } = this;
    for (const p of this.specks) {
      const speed = Math.hypot(p.vx, p.vy) || 1;
      ctx.globalAlpha = Math.min(1, p.left * 3);
      ctx.strokeStyle = p.colour;
      ctx.lineWidth = p.width;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - (p.vx / speed) * p.length, p.y - (p.vy / speed) * p.length);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#0b0c0de0';
    for (const l of this.labels) {
      ctx.globalAlpha = clamp(l.left * 2.5, 0, 1);
      ctx.font = `400 ${l.size}px 'League Gothic', Impact, sans-serif`;
      ctx.strokeText(l.text, l.x, l.y);
      ctx.fillStyle = l.colour;
      ctx.fillText(l.text, l.x, l.y);
    }
    ctx.globalAlpha = 1;
  }

  /** Football's colours, the NBA's over them from the right, and shade behind the words. */
  private ground(density: number): void {
    const { ctx, overCtx: over } = this;
    const { width, height } = this.page as Layout;
    const left = this.image(`bg_football_${this.shape}`);
    // Cut the sides off a ground that is too broad; stretch one that is too narrow.
    const across = Math.max(width, (left.width / left.height) * height);
    const x = (width - across) / 2;
    ctx.drawImage(left, x, 0, across, height);

    over.setTransform(density, 0, 0, density, 0, 0);
    over.globalCompositeOperation = 'source-over';
    over.clearRect(0, 0, width, height);
    over.save();
    over.translate(width, 0);
    over.scale(-1, 1);
    over.drawImage(this.image(`bg_nba_${this.shape}`), x, 0, across, height);
    over.restore();
    over.globalCompositeOperation = 'destination-in';
    const slide = this.flood * across * (this.shape === 'tall' ? 0.3 : 0.2);
    over.drawImage(this.image(`mask_${this.shape}`), width / 2 - across - slide, 0, across * 2, height);
    ctx.drawImage(this.over, 0, 0, width, height);

    this.shade(0, 160, '#0b0c0dcc', '#0b0c0d00');
    this.shade(height - 300, height, '#0b0c0d00', '#0b0c0dd9');
  }

  private shade(from: number, to: number, a: string, b: string): void {
    const fade = this.ctx.createLinearGradient(0, from, 0, to);
    fade.addColorStop(0, a);
    fade.addColorStop(1, b);
    this.ctx.fillStyle = fade;
    this.ctx.fillRect(0, from, (this.page as Layout).width, to - from);
  }

  /** The pieces were painted for the left; the right is their mirror image. */
  private drawBowl(sport: SportId): void {
    const { ctx } = this;
    const [x, y] = this.hookAt(sport);
    const [hx, hy] = this.place(HOOK_X, HOOK_Y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.bowls[sport].swing);
    if (sport === 'nba') ctx.scale(-1, 1);
    ctx.translate(-hx, -hy);
    this.piece(`pan_${sport}`, this.painting);
    const back = [...this.bowls[sport].balls].sort((a, b) => b.at[1] - a.at[1]);
    for (const b of back) if (!b.gone) this.drawBall(sport, b);
    this.piece(`panF_${sport}`, this.painting);
    for (const b of back) if (b.gone) this.drawBall(sport, b);
    ctx.restore();
  }

  private drawBall(sport: SportId, ball: Ball): void {
    const { ctx } = this;
    const { size } = this.page as Layout;
    const [cx, cy] = this.place(BOWL_X, BOWL_Y);
    // Undo the mirror so that the light still falls on the ball from the left.
    const mirror = sport === 'nba' ? -1 : 1;
    const x = cx + mirror * ball.at[0] * geo.k * size;
    const y = cy - ball.at[2] * geo.kz * size - ball.at[1] * geo.ky * size;
    const r = ball.radius * geo.k * size;

    ctx.save();
    ctx.globalAlpha *= ball.alpha;
    if (ball.landed && !ball.gone) {
      const shadow = ctx.createRadialGradient(x, y + r * 0.75, 1, x, y + r * 0.75, r * 1.25);
      shadow.addColorStop(0, '#0b0908cc');
      shadow.addColorStop(1, '#0b090800');
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy + RIM * geo.kz * size, geo.A * geo.k * size * 0.95, geo.A * geo.ky * size * 1.1 + r * 0.46, 0, 0, 7);
      ctx.clip();
      ctx.fillStyle = shadow;
      ctx.fillRect(x - r * 1.3, y - r * 0.6, r * 2.6, r * 2.7);
      ctx.restore();
    }
    if (ball.points >= SUPER_RARE && !ball.gone) {
      const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * (ball.landed ? 1.45 : 2.4));
      glow.addColorStop(0, '#ffd977e6');
      glow.addColorStop(1, '#f0c76600');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r * 2.5, y - r * 2.5, r * 5, r * 5);
    }
    const name = `ball_${sport}${ball.look}`;
    const [, , w, h] = BOXES[name] as [number, number, number, number];
    const k = (ball.radius / PAINTED_RADIUS) * size;
    const painting = ball.landed && this.restedFor > 0.6 ? 0 : this.painting;
    ctx.translate(x, y);
    ctx.scale(mirror, 1);
    ctx.rotate(ball.turn);
    ctx.drawImage(this.image(`${name}_${painting}`), (-w * k) / 2, (-h * k) / 2, w * k, h * k);
    ctx.restore();
  }
}

function emptyBowl(): Bowl {
  return { balls: [], swing: 0, swingSpeed: 0 };
}
