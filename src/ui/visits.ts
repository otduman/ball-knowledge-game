/**
 * Counts visits with GoatCounter: no cookies, and nothing about who played.
 * Off until CODE is set to the name picked when signing up at goatcounter.com,
 * the "example" in example.goatcounter.com.
 */
const CODE = '';

const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

/** Counts one opened page (a path such as "/") or one event (a plain name). */
export function count(what: string, code = CODE): void {
  if (!code || LOCAL.includes(window.location.hostname) || navigator.webdriver) return;
  const query = new URLSearchParams({ p: what, r: document.referrer, rnd: String(Date.now()) });
  if (!what.startsWith('/')) query.set('e', 'true');
  new Image().src = `https://${code}.goatcounter.com/count?${query}`;
}
