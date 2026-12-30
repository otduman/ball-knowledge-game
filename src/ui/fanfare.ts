import type { SportId } from '../data/types';
import { BEATS, drawSlogan, GOLD } from './tag';

const GOLDS = [GOLD, '#d9a441', '#f7dfa0', '#b9791f', '#fff3d0'];

/** How big a scene to make. Times are seconds from the ball hitting the bowl. */
interface Scale {
  /** Everything stops dead for this long. */
  freeze: number;
  /** When the wall starts to go back to how it was, and when it is all over. */
  fades: number;
  over: number;
  /** How much of the page the wall's new colour reaches, and how strong it is. */
  reach: number;
  strength: number;
  shake: number;
  drops: number;
  flash: number;
}
const RARE: Scale = { freeze: 0.05, fades: 0.7, over: 1.5, reach: 0.42, strength: 0.8, shake: 0.4, drops: 46, flash: 0 };
const RAREST: Scale = { freeze: 0.11, fades: 2.3, over: 3.1, reach: 1.05, strength: 1, shake: 1, drops: 130, flash: 0.22 };

interface Drop {
  x: number; y: number; vx: number; vy: number;
  size: number; colour: string;
  left: number; life: number;
  /** How hard it is pulled down, and how fast it is slowed. */
  weight: number; drag: number;
}

/** Where and how the ball hit. `k` is the size of things compared with a phone. */
export interface Hit { x: number; y: number; points: number; sport: SportId; colour: string; k: number }

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const easeOut = (n: number) => 1 - (1 - clamp(n)) ** 4;
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const oneOf = (colours: readonly string[]) => colours[Math.floor(Math.random() * colours.length)] as string;

/**
 * What happens when a rare name is played. The painted wall floods with the
 * sport's colour around the bowl that was hit. For the rarest names of all the
 * room first goes dark while the ball falls burning, and then the whole wall
 * turns to gold.
 */
export class Fanfare {
  private scene: Scale = RARE;
  private falling = false;
  /** Seconds since the hit, or less than nothing before it. */
  private time = -1;
  private dark = 0;
  private drops: Drop[] = [];
  private hitAt: Hit | null = null;
  /** The wall, repainted in one colour. */
  private wall: HTMLCanvasElement | null = null;

  /** The ball is on its way. The wall is repainted now, so that nothing stutters as it lands. */
  begin(rarest: boolean, wall: HTMLImageElement, colour: string): void {
    this.clear();
    this.scene = rarest ? RAREST : RARE;
    this.falling = true;
    this.wall = repaint(wall, rarest ? '#f2ae2e' : colour);
  }

  clear(): void {
    this.falling = false;
    this.time = -1;
    this.dark = 0;
    this.drops = [];
    this.wall = null;
  }

  get playing(): boolean {
    return this.falling || this.time >= 0;
  }

  /** The whole page is gold. */
  get golden(): boolean {
    return this.time >= 0 && this.time < this.scene.fades && this.rarest;
  }

  private get rarest(): boolean {
    return this.scene === RAREST;
  }

  /** How fast the scale's own time runs: slowly while the rarest ball hangs, not at all as it hits. */
  pace(height: number): number {
    if (this.falling) return !this.rarest ? 1 : height > 1.6 ? 0.55 : 1.7;
    return this.time >= 0 && this.time < this.scene.freeze ? 0 : 1;
  }

  /** Burning paint, left behind where the rarest ball has just been. */
  trail(x: number, y: number, radius: number, k: number): void {
    if (!this.rarest) return;
    for (let i = 0; i < 3; i++) {
      this.drops.push({
        x: x + between(-0.8, 0.8) * radius, y: y - between(0, 1.4) * radius,
        vx: between(-14, 14) * k, vy: between(-150, -40) * k,
        size: between(3, 8) * k, colour: oneOf(GOLDS), left: between(0.25, 0.6), life: 0.6, weight: 0, drag: 0,
      });
    }
  }

  hit(at: Hit): void {
    const { x, y, k, colour } = at;
    this.falling = false;
    this.time = 0;
    this.hitAt = at;
    this.drops = Array.from({ length: this.scene.drops }, (_, i) => {
      const angle = between(-Math.PI, 0) + between(-0.3, 0.3);
      const speed = between(140, this.rarest ? 900 : 560) * k;
      const life = between(0.7, this.rarest ? 2 : 1.3);
      const own = this.rarest ? i % 6 === 0 : i % 4 !== 0;
      return {
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: between(2, 7) * k, colour: own ? colour : oneOf(GOLDS),
        left: life, life, weight: between(260, 620) * k, drag: 1.6,
      };
    });
  }

  /** Runs on real time, not the scale's. */
  step(dt: number): void {
    const to = !this.rarest ? 0 : this.falling ? 0.72 : this.time >= 0 && this.time < this.scene.fades ? 0.6 : 0;
    this.dark += (to - this.dark) * Math.min(1, dt * (this.falling ? 5 : 3.5));
    if (this.time >= 0) this.time += dt;
    if (this.time > this.scene.over && this.dark < 0.01) this.clear();
    if (this.time >= 0 && this.time < this.scene.freeze) return;
    for (const d of this.drops) {
      const slow = 1 - Math.min(1, d.drag * dt);
      d.vx *= slow;
      d.vy = d.vy * slow + d.weight * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.left -= dt;
    }
    this.drops = this.drops.filter((d) => d.left > 0);
  }

  /** The page jumps with the hit. Grown a little meanwhile, so that no edge shows. */
  shake(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.time < 0) return;
    let force = this.scene.shake * Math.exp(-this.time * 5.5);
    // A smaller thump for every word after the first.
    if (this.rarest) for (const beat of BEATS.slice(1)) force += this.time > beat + this.scene.freeze ? 0.32 * Math.exp((beat + this.scene.freeze - this.time) * 9) : 0;
    if (force < 0.01) return;
    const far = Math.min(width, 700) * 0.026 * force;
    const grown = 1 + 0.075 * force;
    ctx.translate(width / 2 + Math.sin(this.time * 71) * far, height / 2 + Math.cos(this.time * 83) * far);
    ctx.scale(grown, grown);
    ctx.translate(-width / 2, -height / 2);
  }

  /** Behind the scale: the dark, and the wall in its new colour. */
  drawBehind(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.dark > 0.003) {
      ctx.fillStyle = `rgb(6 6 7 / ${this.dark})`;
      ctx.fillRect(-40, -40, width + 80, height + 80);
    }
    this.drawWall(ctx, width, height);
    if (this.falling) this.drawDrops(ctx);
  }

  /** In front of it: the flash, the flying paint and, for the rarest, the words. */
  drawFront(ctx: CanvasRenderingContext2D, width: number, height: number, type: number): void {
    if (this.time < 0 || !this.hitAt) return;
    const { flash, freeze, over } = this.scene;
    this.drawDrops(ctx);
    if (this.time < flash) {
      ctx.fillStyle = `rgb(255 243 208 / ${0.8 * (1 - this.time / flash) ** 1.5})`;
      ctx.fillRect(-40, -40, width + 80, height + 80);
    }
    if (!this.rarest) return;
    ctx.save();
    ctx.globalAlpha = 1 - clamp((this.time - over + 0.35) / 0.35);
    ctx.translate(width / 2, height * (width > height ? 0.4 : 0.36));
    drawSlogan(ctx, this.hitAt.points, type, this.time - freeze);
    ctx.restore();
  }

  /** The new colour spreads from the bowl with a ragged edge. */
  private drawWall(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const { wall, hitAt } = this;
    if (!wall || !hitAt || this.time < 0) return;
    const { reach, strength, fades, over } = this.scene;
    const { x, y } = hitAt;
    const out = easeOut(this.time / 0.6) * Math.hypot(width, height) * reach;
    ctx.save();
    ctx.globalAlpha = strength * (1 - clamp((this.time - fades) / (over - fades)));
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const r = out * (1 + 0.09 * Math.sin(a * 5 + 1) + 0.06 * Math.sin(a * 11) + 0.035 * Math.sin(a * 23 + 2));
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.clip();
    const across = Math.max(width, (wall.width / wall.height) * height) + 60;
    ctx.drawImage(wall, (width - across) / 2, -30, across, height + 60);
    // Dark where the page's own words are.
    const edge = ctx.createLinearGradient(0, 0, 0, height);
    for (const [at, a] of [[0, 0.72], [0.17, 0.1], [0.6, 0], [0.76, 0.72], [1, 0.88]] as const) edge.addColorStop(at, `rgb(18 12 6 / ${a})`);
    ctx.fillStyle = edge;
    ctx.fillRect(-40, -40, width + 80, height + 80);
    ctx.restore();
  }

  private drawDrops(ctx: CanvasRenderingContext2D): void {
    for (const d of this.drops) {
      ctx.save();
      ctx.globalAlpha *= clamp((d.left / d.life) * 2.2);
      ctx.translate(d.x, d.y);
      ctx.rotate(Math.atan2(d.vy, d.vx));
      ctx.fillStyle = d.colour;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.size * 0.95, d.size * 0.62, 0, 0, 7);
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * The painted wall in shades of one colour. Done with blending alone: Safari
 * has no canvas filters.
 */
function repaint(wall: HTMLImageElement, colour: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  // Half the detail is plenty for a wall seen for two seconds behind everything else.
  c.width = Math.round(wall.width / 2);
  c.height = Math.round(wall.height / 2);
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const fill = (blend: GlobalCompositeOperation, alpha: number, style: string) => {
    ctx.globalCompositeOperation = blend;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = style;
    ctx.fillRect(0, 0, c.width, c.height);
  };
  ctx.drawImage(wall, 0, 0, c.width, c.height);
  fill('color', 1, '#808080');
  // Much brighter: the wall added to itself.
  for (const alpha of [1, 0.3]) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(c, 0, 0);
  }
  fill('source-over', 0.2, '#808080');
  fill('multiply', 1, colour);
  return c;
}
