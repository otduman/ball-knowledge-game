/**
 * Wikipedia categories behind each club and honour in `src/data/career.ts`.
 *
 * Read generously where a fan would: women's sides count for their club, and a
 * franchise that moved keeps its earlier cities when it kept its name. Seattle
 * is the exception — nobody calls Gary Payton a Thunder player.
 */
export const CLUB_SOURCES: Record<string, string[]> = {
  rma: ['Real Madrid CF players', 'Real Madrid Femenino players'],
  bar: ['FC Barcelona players', 'FC Barcelona Femení players'],
  atm: ['Atlético Madrid footballers', 'Atlético Madrid players', 'Atlético Madrid Femenino players'],
  mun: ['Manchester United F.C. players', 'Manchester United W.F.C. players', 'Newton Heath F.C. players'],
  mci: ['Manchester City F.C. players', 'Manchester City W.F.C. players'],
  che: ['Chelsea F.C. players', 'Chelsea F.C. Women players'],
  ars: ['Arsenal F.C. players', 'Arsenal W.F.C. players'],
  liv: ['Liverpool F.C. players', 'Liverpool F.C. Women players'],
  tot: ['Tottenham Hotspur F.C. players', 'Tottenham Hotspur F.C. Women players'],
  bay: ['FC Bayern Munich footballers', 'FC Bayern Munich players', 'FC Bayern Munich (women) players'],
  dor: ['Borussia Dortmund players'],
  juv: ['Juventus FC players', 'Juventus FC (women) players'],
  int: ['Inter Milan players', 'Inter Milan (women) players'],
  mil: ['AC Milan players', 'AC Milan Women players'],
  psg: ['Paris Saint-Germain FC players', 'Paris Saint-Germain FC (women) players', 'Paris Saint-Germain Féminine players'],
  lal: ['Los Angeles Lakers players', 'Minneapolis Lakers players'],
  bos: ['Boston Celtics players'],
  chi: ['Chicago Bulls players'],
  gsw: ['Golden State Warriors players', 'San Francisco Warriors players', 'Philadelphia Warriors players'],
  mia: ['Miami Heat players'],
  nyk: ['New York Knicks players'],
  sas: ['San Antonio Spurs players'],
  hou: ['Houston Rockets players', 'San Diego Rockets players'],
  cle: ['Cleveland Cavaliers players'],
  phi: ['Philadelphia 76ers players'],
  dal: ['Dallas Mavericks players'],
  okc: ['Oklahoma City Thunder players'],
  phx: ['Phoenix Suns players'],
  lac: ['Los Angeles Clippers players', 'San Diego Clippers players', 'Buffalo Braves players'],
  bkn: ['Brooklyn Nets players', 'New Jersey Nets players', 'New York Nets players'],
  'mil-b': ['Milwaukee Bucks players'],
  tor: ['Toronto Raptors players'],
  den: ['Denver Nuggets players'],
};

export const HONOUR_SOURCES: Record<string, string[]> = {
  wc: ['FIFA World Cup–winning players', "FIFA Women's World Cup–winning players"],
  cl: ['UEFA Champions League–winning players', 'European Cup–winning players', "UEFA Women's Champions League–winning players"],
  eur: ['UEFA European Championship–winning players', "UEFA Women's Championship–winning players"],
  bdo: ["Ballon d'Or winners", "Ballon d'Or Féminin winners"],
  as: ['NBA All-Stars'],
  mvp: ['NBA Most Valuable Player Award winners'],
  fmvp: ['NBA Finals Most Valuable Player Award winners'],
  gold: ['Olympic gold medalists for the United States in basketball'],
  hof: ['Naismith Memorial Basketball Hall of Fame inductees'],
  no1: ['First overall NBA draft picks'],
};

const football = (kind: string) => [`Men's association football ${kind}`, `Women's association football ${kind}`];

/**
 * Wikipedia's category for each position. Every player in the roster has at
 * least one, where Wikidata had none for Neymar, Figo and Bale and knew Kaka
 * only as a winger. The two are merged.
 */
export const POSITION_SOURCES: Record<string, Record<string, string[]>> = {
  football: {
    goalkeeper: football('goalkeepers'),
    defender: football('defenders'),
    'centre-back': football('central defenders'),
    'full-back': football('full-backs'),
    sweeper: football('sweepers'),
    midfielder: football('midfielders'),
    winger: football('wingers'),
    forward: football('forwards'),
  },
  nba: {
    'point guard': ['Point guards'],
    'shooting guard': ['Shooting guards'],
    'small forward': ['Small forwards'],
    'power forward': ['Power forwards'],
    center: ['Centers (basketball)'],
  },
};

/**
 * Honours Wikipedia's categories leave out, found by comparing them with its
 * list articles ("List of NBA All-Stars" and so on) in December 2026.
 */
export const HONOUR_FIXES: Record<string, string[]> = {
  'nba:patrick-ewing': ['no1'],
  'nba:jalen-brunson': ['as'],
  'nba:paolo-banchero': ['as'],
  'nba:carmelo-anthony': ['hof'],
  'nba:dwight-howard': ['hof'],
  'nba:paul-pierce': ['hof'],
  'nba:chris-bosh': ['hof'],
  'nba:toni-kukoc': ['hof'],
  'nba:ben-wallace': ['hof'],
  'nba:chris-webber': ['hof'],
};
