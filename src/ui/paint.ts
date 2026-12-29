/** The painted pieces, by name. They are made by art/paint.py. */
const FILES = import.meta.glob<string>('../paint/*.webp', { eager: true, query: '?url', import: 'default' });

export function paint(name: string): string {
  const url = FILES[`../paint/${name}.webp`];
  if (!url) throw new Error(`no painting called ${name}`);
  return url;
}

const loaded = new Map<string, Promise<HTMLImageElement>>();

export function loadPaint(name: string): Promise<HTMLImageElement> {
  let image = loaded.get(name);
  if (!image) {
    image = new Promise((done, fail) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => fail(new Error(`could not load ${name}`));
      img.src = paint(name);
    });
    loaded.set(name, image);
  }
  return image;
}
