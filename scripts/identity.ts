/**
 * Deciding whether a Wikipedia page is the athlete we mean.
 *
 * Matching on a name alone is what put Sergio Ramos in 1941 and Xavi in 2004:
 * the real player's label had moved, a namesake's had not, and the namesake was
 * accepted because nothing else was checked.
 */
import type { Athlete } from '../src/data/types';
import type { Page } from './wiki';

const FOLD: Record<string, string> = {
  ı: 'i', ø: 'o', æ: 'ae', ð: 'd', þ: 'th', ß: 'ss', ł: 'l', đ: 'd', œ: 'oe',
};

export function fold(text: string): string {
  return text
    .replace(/\(.*?\)/g, '')
    .toLowerCase()
    .replace(/[ıøæðþßłđœ]/g, (c) => FOLD[c] ?? c)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/-/g, ' ')
    .replace(/[^a-z ]/g, '')
    .trim();
}

const SUFFIX = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);
const lastName = (name: string): string =>
  fold(name).split(/\s+/).filter((t) => !SUFFIX.has(t)).pop() ?? '';

/** Every franchise that has been in the NBA; G League affiliates deliberately absent. */
const NBA_TEAM =
  /^(Atlanta Hawks|St\. Louis Hawks|Boston Celtics|Brooklyn Nets|New Jersey Nets|New York Nets|Charlotte (Hornets|Bobcats)|Chicago Bulls|Cleveland Cavaliers|Dallas Mavericks|Denver Nuggets|Detroit Pistons|(Golden State|San Francisco|Philadelphia) Warriors|(San Diego|Houston) Rockets|Indiana Pacers|(Los Angeles|San Diego) Clippers|Buffalo Braves|(Los Angeles|Minneapolis) Lakers|(Memphis|Vancouver) Grizzlies|Miami Heat|Milwaukee Bucks|Minnesota Timberwolves|New Orleans (Hornets|Pelicans|Jazz)|New York Knicks|Oklahoma City Thunder|Seattle SuperSonics|Orlando Magic|Philadelphia 76ers|Syracuse Nationals|Phoenix Suns|Portland Trail Blazers|Sacramento Kings|Kansas City Kings|Cincinnati Royals|San Antonio Spurs|Toronto Raptors|Utah Jazz|Washington (Wizards|Bullets)|Baltimore Bullets.*|Capital Bullets) players$/;

export function playsSport(page: Page, athlete: Athlete): boolean {
  return athlete.sport === 'nba'
    ? page.categories.some((c) => NBA_TEAM.test(c))
    : page.categories.some((c) => /footballers|association football|women's soccer|men's soccer/i.test(c));
}

export function sameName(page: Page, athlete: Athlete): boolean {
  const title = ` ${fold(page.title)} `;
  return [athlete.name, ...athlete.aliases].some((form) => {
    const last = lastName(form);
    return last.length > 0 && title.includes(` ${last} `);
  });
}

export function birthYearOf(page: Page): number | undefined {
  const hit = page.categories.find((c) => /^\d{4} births$/.test(c));
  return hit ? Number(hit.slice(0, 4)) : undefined;
}
