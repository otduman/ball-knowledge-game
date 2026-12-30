import type { Sides } from '../data/sports';
import { FIRST_SIDES } from '../data/sports';
import type { SportId } from '../data/types';
import { LEAST_POINTS, SUPER_RARE, tierOf } from '../engine/scoring';
import geo from '../paint/geo.json';
import { Fanfare } from './fanfare';
import type { Standing } from './hill';
import { Hill } from './hill';
import type { Layout } from './layout';
import { loadPaint } from './paint';
import { drawTag, shotFor, tagReach } from './tag';

export const COLOUR: Record<SportId, string> = { football: '#7fc9ae', nba: '#f28c2a', f1: '#ff6a5c', ufc: '#9db2ff' };
const PAPER = '#efe6cf';

/** What the game needs from the scale. The tests use a stand-in: jsdom cannot draw. */
export interface Weighing {
  /** Puts two sports on the scale, left and right. `fill` it afterwards. */
  use(sides: Sides): Promise<void>;
  /** A ball falls into a sport's bowl. No points is a wrong name, or a late one: it bounces out. */
  drop(sport: SportId, points: number, late?: boolean): void;
  /** Puts balls straight in at rest, for a run picked up where it was left. */
  fill(balls: ReadonlyArray<{ sport: SportId; points: number }>): void;
  /** The run is over: the scale makes way for the hill, with you on it and a friend to compare with. `fill` brings the scale back. */
  rank(you: Standing, friend: Standing | null): void;
  /** One ball at rest in each bowl, for the first screen. */
  pose(): void;
  /** Whatever is in the bowls hops out of them. */
  clear(): void;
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
  /** The time ran out before a name was given. */
  late: boolean;
}

interface Bowl {
  balls: Ball[];
  /** Swing of the hanging bowl, and how fast it is swinging. */
  swing: number;
  swingSpeed: number;
}

interface Speck { x: number; y: number; vx: number; vy: number; length: number; width: number; colour: string; left: number }
/** The paper tag over a bowl: which shot it was, and the points. */
interface Label { sport: SportId; word: string; points: number; x: number; y: number; size: number; age: number }
const LABEL_LASTS = 2;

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
/** Dots per unit. The paintings have no more detail than this, and more would only be slower. */
const SHARPEST = 2;
/** Seconds between two paintings of the same piece: while things move, and at rest. */
const REPAINT = 0.11;
const REPAINT_AT_REST = 0.34;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** How far these weights pull everything to the right, -1 to 1. */
export const leanOf = ([left, right]: readonly [number, number]) => clamp((right - left) / FULL_TIP, -1, 1);

/** The paintings of everything that moves with these two sports on the scale. */
const piecesFor = (sides: Sides) => [
  'stand_0',
  ...['beam', ...sides.flatMap((s) => [`pan_${s}`, `panF_${s}`, `ball_${s}0`, `ball_${s}1`, `ball_${s}2`])].flatMap((name) => [0, 1, 2].map((i) => `${name}_${i}`)),
];

/** The painting of each piece that is there from the start, and one ball for all three. */
const FIRST_PAINTING = /^(stand|beam|panF?_[a-z0-9]+|ball_(football|nba|f1|ufc)0)_0$/;

/** The ground behind each side. The right-hand ones are paintings of their own, so that nothing is mirrored. */
const grounds = ([left, right]: Sides, shape: string) => [`bg_${left}_${shape}`, `bg_${right}_${shape}_right`] as const;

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
  /** The whole wall as it was last put together, and how far the colours had moved then. */
  private readonly wall = document.createElement('canvas');
  private readonly wallCtx: CanvasRenderingContext2D;
  private wallSlide: number | null = null;
  private readonly art = new Map<string, HTMLImageElement>();
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)');

  private page: Layout | null = null;
  /** Whether to fetch every painting of every piece, or only what is needed to begin. */
  private whole = false;
  private shape: 'tall' | 'wide' = 'tall';
  private sides: Sides = FIRST_SIDES;
  private bowls = emptyBowls();
  private tilt = 0;
  private tiltSpeed = 0;
  /** How far the colours have moved toward the lighter side, -1 to 1. */
  private flood = 0;
  private specks: Speck[] = [];
  private labels: Label[] = [];

  private readonly hill = new Hill();
  private readonly fanfare = new Fanfare();

  private last = 0;
  private sinceRepaint = 0;
  private painting = 0;
  private restedFor = 0;
  /** Set while everything is still and the next frame is waiting its turn. */
  private nap = 0;
  private frame: FrameRequestCallback = () => {};

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.overCtx = this.over.getContext('2d') as CanvasRenderingContext2D;
    this.wallCtx = this.wall.getContext('2d') as CanvasRenderingContext2D;
  }

  /** What it takes to draw a scale. The other paintings of each piece can come later. */
  private async load(sides: Sides, shape: string): Promise<void> {
    await this.fetch([...grounds(sides, shape), `mask_${shape}`, ...piecesFor(sides).filter((name) => FIRST_PAINTING.test(name))]);
  }

  private async fetch(names: readonly string[]): Promise<void> {
    await Promise.all(names.filter((n) => !this.art.has(n)).map(async (n) => this.art.set(n, await loadPaint(n))));
  }

  /** Now there is time for the paintings that take turns. Until each is here, the first one stands in for it. */
  loadRest(): void {
    this.whole = true;
    // One that never comes is only missed as movement.
    this.fetch(piecesFor(this.sides)).catch(() => {});
  }

  async use(sides: Sides): Promise<void> {
    // The old pair stays up until the new paintings are here.
    if (this.page) await this.load(sides, this.shape);
    this.sides = sides;
    if (this.whole) this.loadRest();
    this.wallSlide = null;
    this.bowls = emptyBowls();
    this.wake();
  }

  /** Loads what this layout needs, then draws it. Safe to call on every resize. */
  async show(page: Layout): Promise<void> {
    const shape = page.width / page.height > 0.8 ? 'wide' : 'tall';
    await this.load(this.sides, shape);
    const first = this.page === null;
    this.page = page;
    this.shape = shape;

    const density = Math.min(SHARPEST, page.zoom * (window.devicePixelRatio || 1));
    this.wallSlide = null;
    for (const c of [this.canvas, this.over, this.wall]) {
      c.width = Math.round(page.width * density);
      c.height = Math.round(page.height * density);
    }
    this.draw();
    if (first) {
      this.still.addEventListener('change', () => this.run());
      this.run();
    }
  }

  drop(sport: SportId, points: number, late = false): void {
    this.wake();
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
      late,
    });
    if (this.still.matches) this.settle();
    else if (tierOf(points) >= 2 && this.page) this.fanfare.begin(points >= SUPER_RARE, this.image(grounds(this.sides, this.shape)[0]), COLOUR[sport]);
  }

  fill(balls: ReadonlyArray<{ sport: SportId; points: number }>): void {
    this.bowls = emptyBowls();
    this.wake();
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

  rank(you: Standing, friend: Standing | null): void {
    this.wake();
    this.hill.begin(you, friend);
    if (this.still.matches) this.settle();
  }

  pose(): void {
    this.fill(this.sides.map((sport) => ({ sport, points: 100 })));
  }

  clear(): void {
    this.wake();
    for (const sport of this.sides) {
      for (const ball of this.bowls[sport].balls) {
        ball.points = 0;
        ball.gone = true;
        ball.speed = [this.sign(sport) * 2.3, -1.4, 4.2];
      }
    }
    if (this.still.matches) this.settle();
  }

  private settle(): void {
    for (let i = 0; i < 1200; i++) this.step(0.006);
    this.specks = [];
    this.labels = [];
    this.fanfare.clear();
    this.lightUp();
    if (this.page) this.draw();
  }

  /** -1 on the left, 1 on the right. */
  private sign(sport: SportId): number {
    return sport === this.sides[0] ? -1 : 1;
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
        this.sides.some((s) => this.bowls[s].balls.some((b) => !b.landed || (b.gone && b.alpha > 0)));
      this.restedFor = moving ? 0 : this.restedFor + dt;
      this.sinceRepaint += dt;
      const asleep = this.asleep();
      if (asleep || this.sinceRepaint > (moving ? REPAINT : REPAINT_AT_REST)) {
        this.sinceRepaint = 0;
        this.painting = (this.painting + 1) % 3;
      }
      this.draw();
      // Nothing moves but the brushwork, so there is no need to draw every frame.
      if (asleep) this.nap = window.setTimeout(next, REPAINT_AT_REST * 1000);
      else next();
    };
    const next = () => {
      this.nap = 0;
      requestAnimationFrame(frame);
    };
    this.frame = frame;
    next();
  }

  /** Nothing moves, or will until the next ball. */
  private asleep(): boolean {
    if (this.fanfare.playing || this.hill.moving || this.labels.length > 0 || this.specks.length > 0) return false;
    if (Math.abs(this.tiltSpeed) > 0.002 || Math.abs(this.lean() - this.flood) > 0.004) return false;
    return this.sides.every((sport) => {
      const { swing, swingSpeed, balls } = this.bowls[sport];
      if (Math.abs(swing) > 0.002 || Math.abs(swingSpeed) > 0.01) return false;
      return balls.every((b) => (b.gone ? b.alpha === 0 : b.landed && Math.hypot(...b.speed) < 0.06));
    });
  }

  private wake(): void {
    if (!this.nap) return;
    window.clearTimeout(this.nap);
    this.nap = 0;
    requestAnimationFrame(this.frame);
  }

  /** How far the heavier side should pull everything, -1 to 1. */
  private lean(): number {
    return leanOf([this.weight(this.sides[0]), this.weight(this.sides[1])]);
  }

  /** A golden page needs less shade behind its words. */
  private lightUp(): void {
    this.canvas.parentElement?.classList.toggle('golden', this.fanfare.golden);
  }

  /** The super rare ball on its way down, if there is one. */
  private falling(): { sport: SportId; ball: Ball } | undefined {
    for (const sport of this.sides) {
      const ball = this.bowls[sport].balls.find((b) => !b.landed && b.points >= SUPER_RARE);
      if (ball) return { sport, ball };
    }
    return undefined;
  }

  private burn(dt: number): void {
    this.fanfare.step(dt);
    this.lightUp();
    const down = this.falling();
    if (!down || !this.page) return;
    const { size } = this.page;
    const [x, y] = this.bowlAt(down.sport);
    const { at, radius } = down.ball;
    this.fanfare.trail(x + at[0] * geo.k * size, y - at[2] * geo.kz * size - at[1] * geo.ky * size, radius * geo.k * size, size / PHONE_SIZE);
  }

  private step(dt: number): void {
    this.hill.step(dt);
    const lean = this.lean();
    const pull = (lean * 0.25 - this.tilt) * 26 - this.tiltSpeed * 2.6;
    this.tiltSpeed += pull * dt;
    this.tilt = clamp(this.tilt + this.tiltSpeed * dt, -MOST_TILT, MOST_TILT);
    this.flood += (lean - this.flood) * Math.min(1, dt * 1.7);

    for (const sport of this.sides) {
      const bowl = this.bowls[sport];
      bowl.swingSpeed += (-bowl.swing * 30 - bowl.swingSpeed * 1.8 - this.sign(sport) * pull * 0.16) * dt;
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
      l.age += dt;
      l.y -= dt * 22;
    }
    this.labels = this.labels.filter((l) => l.age < LABEL_LASTS);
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
        b.speed = [this.sign(sport) * 2.3, -1.4, 4.2];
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
      ball.speed = [this.sign(sport) * 2.3, -1.4, 4];
    }
  }

  private land(sport: SportId, ball: Ball): void {
    ball.landed = true;
    this.tiltSpeed += this.sign(sport) * (ball.points ? 0.25 + (ball.points / 100) * 0.75 : 0.12);
    this.bowls[sport].swingSpeed += (Math.random() - 0.5) * 1.2;
    this.onLand(sport, ball.points);
    if (!this.page) return;

    const k = this.page.size / PHONE_SIZE;
    const [x, y] = this.bowlAt(sport);
    const tier = tierOf(ball.points);
    if (ball.points && tier >= 2) this.fanfare.hit({ x, y: y + 40 * k, points: ball.points, sport, colour: COLOUR[sport], k });
    if (tier === 3) {
      this.tiltSpeed += this.sign(sport) * 1.1;
      // Everything else on the scale jumps.
      for (const s of this.sides) for (const b of this.bowls[s].balls) if (b !== ball && b.landed && !b.gone) b.speed[2] += 1.6 + Math.random();
      return;
    }
    this.labels.push({
      sport,
      word: ball.late ? 'Too slow' : shotFor(sport, ball.points),
      points: ball.points,
      x,
      y: y - 44 * k,
      size: ([40, 50, 64][ball.points ? tier : 0] as number) * Math.sqrt(k),
      age: 0,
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
    const first = name.replace(/_\d$/, '_0');
    return (this.art.get(name) ?? this.art.get(first) ?? this.art.get(first.replace(/\d_0$/, '0_0'))) as HTMLImageElement;
  }

  /** A point of the painting, on the page. */
  private place(x: number, y: number): [number, number] {
    const { left, top, size } = this.page as Layout;
    return [left + x * size, top + y * size];
  }

  /** The end of the beam that a bowl hangs from. */
  private hookAt(sport: SportId): [number, number] {
    const [x, y] = this.place(PIVOT_X, PIVOT_Y);
    const arm = (PIVOT_X - HOOK_X) * (this.page as Layout).size * this.sign(sport);
    return [x + arm * Math.cos(this.tilt), y + arm * Math.sin(this.tilt)];
  }

  private bowlAt(sport: SportId): [number, number] {
    const [x, y] = this.hookAt(sport);
    const { size } = this.page as Layout;
    return [x - this.sign(sport) * (BOWL_X - HOOK_X) * size, y + (BOWL_Y - HOOK_Y) * size];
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
      this.hill.draw(ctx, (this.page as Layout).hill, density, (sport) => this.image(`ball_${sport}0_${this.painting}`));
    }
    if (arrived < 1) this.drawScale(1 - arrived);
    this.drawSplash();
    const { width, height, size } = this.page as Layout;
    this.fanfare.drawFront(ctx, width, height, 88 * Math.min(2, Math.sqrt(size / PHONE_SIZE) * 1.1));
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
    for (const sport of this.sides) this.drawBowl(sport);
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
    for (const l of this.labels) {
      const reach = tagReach(ctx, l.word, l.size) + 10;
      ctx.save();
      ctx.globalAlpha = clamp((LABEL_LASTS - l.age) * 3, 0, 1);
      ctx.translate(clamp(l.x, reach, (this.page as Layout).width - reach), l.y);
      drawTag(ctx, l.word, l.points, COLOUR[l.sport], l.size, l.age, -this.sign(l.sport));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** The left sport's colours, the right one's over them, and shade behind the words. */
  private ground(density: number): void {
    const { wallCtx: ctx, overCtx: over } = this;
    const { width, height } = this.page as Layout;
    const [left, right] = grounds(this.sides, this.shape).map((name) => this.image(name)) as [HTMLImageElement, HTMLImageElement];
    // Cut the sides off a ground that is too broad; stretch one that is too narrow.
    const across = Math.max(width, (left.width / left.height) * height);
    const x = (width - across) / 2;
    const slide = this.flood * across * (this.shape === 'tall' ? 0.3 : 0.2);
    // Put together again only when the colours have moved enough to see.
    if (this.wallSlide !== null && Math.abs(this.wallSlide - slide) < 0.5) {
      this.ctx.drawImage(this.wall, 0, 0, width, height);
      return;
    }
    this.wallSlide = slide;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.drawImage(left, x, 0, across, height);

    over.setTransform(density, 0, 0, density, 0, 0);
    over.globalCompositeOperation = 'source-over';
    over.clearRect(0, 0, width, height);
    over.drawImage(right, x, 0, across, height);
    over.globalCompositeOperation = 'destination-in';
    over.drawImage(this.image(`mask_${this.shape}`), width / 2 - across - slide, 0, across * 2, height);
    ctx.drawImage(this.over, 0, 0, width, height);

    this.shade(0, 160, '#0b0c0dcc', '#0b0c0d00');
    this.shade(height - 300, height, '#0b0c0d00', '#0b0c0dd9');
    this.ctx.drawImage(this.wall, 0, 0, width, height);
  }

  private shade(from: number, to: number, a: string, b: string): void {
    const fade = this.wallCtx.createLinearGradient(0, from, 0, to);
    fade.addColorStop(0, a);
    fade.addColorStop(1, b);
    this.wallCtx.fillStyle = fade;
    this.wallCtx.fillRect(0, from, (this.page as Layout).width, to - from);
  }

  /** The pieces were painted for the left; the right is their mirror image. */
  private drawBowl(sport: SportId): void {
    const { ctx } = this;
    const [x, y] = this.hookAt(sport);
    const [hx, hy] = this.place(HOOK_X, HOOK_Y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.bowls[sport].swing);
    if (this.sign(sport) > 0) ctx.scale(-1, 1);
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
    const mirror = -this.sign(sport);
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

const emptyBowls = (): Record<SportId, Bowl> => ({ football: emptyBowl(), nba: emptyBowl(), f1: emptyBowl(), ufc: emptyBowl() });

function emptyBowl(): Bowl {
  return { balls: [], swing: 0, swingSpeed: 0 };
}
