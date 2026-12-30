import type { SportId } from '../data/types';
import { byId, el } from './dom';
import { paint } from './paint';
import { COLOUR } from './scale';

/** The time for each name. A little less each time, since they have been thinking about both questions all along. */
export const SECONDS = [60, 55, 50, 45, 40] as const;
/** The whole stroke. A later name starts with a shorter one. */
const LONGEST = SECONDS[0];
/** From here the seconds are stamped on paper, one at a time. */
const HURRY = 10;

/**
 * A stroke of paint with a ball at its end, which rolls back over it as the time
 * runs. It moves by itself in the styles: nothing is drawn while somebody types.
 */
export class Clock {
  private readonly box = byId('clock');
  private readonly number = byId('seconds');
  private left = LONGEST * 1000;
  private until = 0;
  private ticking: number | undefined;
  private painted = '';

  constructor(private readonly onUp: () => void) {}

  /** The full time for a name: the first of the game is 0. */
  reset(name: number): void {
    this.stop();
    this.left = (SECONDS[name] ?? LONGEST) * 1000;
  }

  /** Runs from where it was stopped, so closing the search wins no time. The page has to be showing. */
  start(sport: SportId): void {
    this.stop();
    this.until = Date.now() + this.left;
    this.box.style.setProperty('--length', `${LONGEST}s`);
    this.box.style.setProperty('--gone', `${this.left - LONGEST * 1000}ms`);
    this.box.classList.remove('up', 'hurry');
    this.brush(sport);
    byId('clock-ball').style.backgroundImage = `url(${paint(`ball_${sport}0_0`)})`;
    this.number.textContent = '';
    this.ticking = window.setInterval(() => this.tick(), 100);
    this.tick();
  }

  stop(): void {
    if (this.ticking === undefined) return;
    window.clearInterval(this.ticking);
    this.ticking = undefined;
    this.left = Math.max(0, this.until - Date.now());
  }

  private tick(): void {
    // By the time of day, since a page in the background is hardly given any ticks.
    const seconds = Math.max(0, Math.ceil((this.until - Date.now()) / 1000));
    if (this.number.textContent !== String(seconds)) {
      // A new one each second, for the stamp to come down again.
      this.number.replaceChildren(el('b', { text: String(seconds) }));
      if (seconds === HURRY) navigator.vibrate?.(40);
    }
    this.box.classList.toggle('hurry', seconds <= HURRY);
    if (seconds > 0) return;
    this.stop();
    this.box.classList.add('up');
    this.onUp();
  }

  /** The stroke in the sport's colour, over the same stroke with its colour gone. */
  private brush(sport: SportId): void {
    const full = byId<HTMLCanvasElement>('clock-full');
    const width = full.offsetWidth;
    // As often as a ball of its size turns on the way.
    this.box.style.setProperty('--turns', `${(-width / (Math.PI * (byId('clock-ball').offsetWidth || 1))).toFixed(2)}turn`);
    const key = `${sport} ${width}`;
    if (width === 0 || key === this.painted) return;
    this.painted = key;
    stroke(full, COLOUR[sport]);
    stroke(byId<HTMLCanvasElement>('clock-empty'), '#3a4345');
  }
}

/** One long stroke of a dry brush: short dabs side by side, lighter and darker, ragged at the ends. */
function stroke(canvas: HTMLCanvasElement, colour: string): void {
  const [width, height] = [canvas.offsetWidth, canvas.offsetHeight];
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(2, 2);
  // The same "random" numbers every time, so that both strokes have one shape.
  const chance = (n: number) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let i = 0; i < width * 1.6; i++) {
    const long = 14 + chance(i * 2.7) * 26;
    const thick = 1.5 + chance(i * 4.9) * 3;
    const x = chance(i) * (width + 8) - long / 2;
    const y = 2 + chance(i * 3.3) * (height - 4 - thick) + Math.sin(x / 60) * 1.2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((chance(i * 5.1) - 0.5) * 0.09);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, long, thick);
    ctx.globalAlpha = chance(i * 6.7) * 0.42;
    ctx.fillStyle = chance(i * 8.3) > 0.42 ? '#0b0c0d' : '#fff';
    ctx.fillRect(0, 0, long, thick);
    ctx.restore();
  }
}
