import { SPORTS } from '../data/sports';

/** The painted pieces, by name. They are made by art/paint.py. */
const FILES = import.meta.glob<string>('../paint/*.webp', { eager: true, query: '?url', import: 'default' });

export function paint(name: string): string {
  const url = FILES[`../paint/${name}.webp`];
  if (!url) throw new Error(`no painting called ${name}`);
  return url;
}

function fetchImage(src: string): Promise<HTMLImageElement> {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error(`could not load ${src}`));
    img.src = src;
  });
}

const loaded = new Map<string, Promise<HTMLImageElement>>();

export function loadPaint(name: string): Promise<HTMLImageElement> {
  let image = loaded.get(name);
  if (!image) {
    // A phone can lose its connection for a moment, so a failed one is asked for once more.
    image = fetchImage(paint(name)).catch(async () => {
      await new Promise((done) => window.setTimeout(done, 1000));
      return fetchImage(`${paint(name)}?again`);
    });
    loaded.set(name, image);
  }
  return image;
}

/** What choosing two sports shows: every sport's ball, and the splash under it. */
export async function loadPicker(): Promise<void> {
  await Promise.all(SPORTS.flatMap(({ id }) => [loadPaint(`ball_${id}0_0`), loadPaint(`dab_${id}`)]));
}
