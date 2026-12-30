import { prepareSearch } from './engine/search';
import { openingSides, start } from './ui/game';
import { layoutFor } from './ui/layout';
import { byId } from './ui/dom';
import { loadPicker } from './ui/paint';
import { Scale } from './ui/scale';

const stage = byId('stage');
const scale = new Scale(byId<HTMLCanvasElement>('scale'));

let width = 0;
/** Fits the page to the window. */
async function fit(): Promise<void> {
  // A phone's keyboard can shrink the window. That is not a reason to redraw everything.
  if (!byId('typing').hidden && window.innerWidth === width) return;
  width = window.innerWidth;
  const page = layoutFor(window.innerWidth, window.innerHeight);
  stage.classList.toggle('wide', page.wide);
  stage.classList.toggle('short', page.short);
  stage.style.width = `${page.width}px`;
  stage.style.height = `${page.height}px`;
  stage.style.transform = `scale(${page.zoom})`;
  // Where the painted scale is, for the words that go with it.
  stage.style.setProperty('--size', String(page.size));
  stage.style.setProperty('--left', `${page.left}px`);
  stage.style.setProperty('--top', `${page.top}px`);
  await scale.show(page);
}

async function open(): Promise<void> {
  const { sides, sure } = openingSides();
  await scale.use(sides);
  // Somebody new sees all four sports first, so none of them may come late.
  const picker = sure ? undefined : loadPicker().catch(() => {});
  await Promise.all([fit(), picker, document.fonts.load("40px 'League Gothic'").catch(() => {})]);
  await start(scale, { onTyped: () => void fit() });
  window.addEventListener('resize', () => void fit());
  byId('wait').remove();
  // By the time a plus is pressed, the names are ready.
  window.setTimeout(prepareSearch, 300);
  window.setTimeout(() => void loadPicker().catch(() => {}), 1500);
}

open().catch((error: unknown) => {
  byId('wait').textContent = 'The scale did not load. Check your connection and reload the page.';
  throw error;
});
