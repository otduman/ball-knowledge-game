/**
 * Counts visits with GoatCounter: no cookies, and nothing about who played.
 * The numbers are at ballium.goatcounter.com. An empty CODE turns it off.
 */
const CODE = 'ballium';

const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

/** Counts one opened page (a path such as "/") or one event (a plain name). */
export function count(what: string, code = CODE): void {
  if (!code || LOCAL.includes(window.location.hostname) || navigator.webdriver) return;
  const query = new URLSearchParams({ p: what, r: document.referrer, rnd: String(Date.now()) });
  if (!what.startsWith('/')) query.set('e', 'true');
  new Image().src = `https://${code}.goatcounter.com/count?${query}`;
}
