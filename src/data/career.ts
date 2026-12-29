import type { SportId } from './types';

/**
 * The clubs and honours the themed rows ask about. Deliberately short lists: a
 * casual fan should recognise every name here, so this is the set of questions
 * worth asking rather than everything the data could answer.
 *
 * Which Wikipedia categories feed each id lives in `scripts/career-sources.ts`,
 * so none of that is shipped to the player.
 */
export interface Club {
  id: string;
  sport: SportId;
  label: string;
  /**
   * Main and second colour, for the band across a cell. Colours only: crests and
   * logos are trademarks, so none are used anywhere in the game.
   */
  kit: readonly [string, string];
  /** What else counts, or pointedly does not, when the label leaves it open. */
  note?: string;
}

export const CLUBS: readonly Club[] = [
  { id: 'rma', kit: ['#ffffff', '#f5b81c'], sport: 'football', label: 'Real Madrid' },
  { id: 'bar', kit: ['#0a4a9c', '#a5003f'], sport: 'football', label: 'Barcelona' },
  { id: 'atm', kit: ['#d0202e', '#ffffff'], sport: 'football', label: 'Atletico Madrid' },
  { id: 'mun', kit: ['#da1f26', '#fbd116'], sport: 'football', label: 'Man Utd' },
  { id: 'mci', kit: ['#7ab8e6', '#ffffff'], sport: 'football', label: 'Man City' },
  { id: 'che', kit: ['#0a3fa0', '#ffffff'], sport: 'football', label: 'Chelsea' },
  { id: 'ars', kit: ['#e0101b', '#ffffff'], sport: 'football', label: 'Arsenal' },
  { id: 'liv', kit: ['#c8102e', '#00a398'], sport: 'football', label: 'Liverpool' },
  { id: 'tot', kit: ['#ffffff', '#132257'], sport: 'football', label: 'Tottenham' },
  { id: 'bay', kit: ['#dc052d', '#0066b2'], sport: 'football', label: 'Bayern Munich' },
  { id: 'dor', kit: ['#fde100', '#111111'], sport: 'football', label: 'Dortmund' },
  { id: 'juv', kit: ['#111111', '#ffffff'], sport: 'football', label: 'Juventus' },
  { id: 'int', kit: ['#0b5fb0', '#111111'], sport: 'football', label: 'Inter Milan' },
  { id: 'mil', kit: ['#d8121f', '#111111'], sport: 'football', label: 'AC Milan' },
  { id: 'psg', kit: ['#0b2a5b', '#da291c'], sport: 'football', label: 'PSG' },
  { id: 'lal', kit: ['#552583', '#fdb927'], sport: 'nba', label: 'Lakers', note: 'Minneapolis years count' },
  { id: 'bos', kit: ['#007a33', '#ffffff'], sport: 'nba', label: 'Celtics' },
  { id: 'chi', kit: ['#ce1141', '#111111'], sport: 'nba', label: 'Bulls' },
  { id: 'gsw', kit: ['#1d428a', '#ffc72c'], sport: 'nba', label: 'Warriors', note: 'Philadelphia and San Francisco years count' },
  { id: 'mia', kit: ['#98002e', '#f9a01b'], sport: 'nba', label: 'Heat' },
  { id: 'nyk', kit: ['#006bb6', '#f58426'], sport: 'nba', label: 'Knicks' },
  { id: 'sas', kit: ['#c4ced4', '#111111'], sport: 'nba', label: 'Spurs' },
  { id: 'hou', kit: ['#ce1141', '#c4ced4'], sport: 'nba', label: 'Rockets', note: 'San Diego years count' },
  { id: 'cle', kit: ['#860038', '#fdbb30'], sport: 'nba', label: 'Cavaliers' },
  { id: 'phi', kit: ['#006bb6', '#ed174c'], sport: 'nba', label: '76ers' },
  { id: 'dal', kit: ['#00538c', '#b8c4ca'], sport: 'nba', label: 'Mavericks' },
  { id: 'okc', kit: ['#007ac1', '#ef3b24'], sport: 'nba', label: 'Thunder', note: 'Oklahoma City only, not Seattle' },
  { id: 'phx', kit: ['#2b1a78', '#e56020'], sport: 'nba', label: 'Suns' },
  { id: 'lac', kit: ['#c8102e', '#1d428a'], sport: 'nba', label: 'Clippers', note: 'Buffalo and San Diego years count' },
  { id: 'bkn', kit: ['#111111', '#ffffff'], sport: 'nba', label: 'Nets', note: 'New Jersey years count' },
  { id: 'mil-b', kit: ['#00471b', '#eee1c6'], sport: 'nba', label: 'Bucks' },
  { id: 'tor', kit: ['#ce1141', '#6b2fa0'], sport: 'nba', label: 'Raptors' },
  { id: 'den', kit: ['#0e2240', '#fec524'], sport: 'nba', label: 'Nuggets' },
];

const KITS = new Map(CLUBS.map((club) => [club.id, club.kit]));

/** A club's colours, or nothing for the id of an honour. */
export function kitOf(id: string): readonly [string, string] | undefined {
  return KITS.get(id);
}

export interface Honour {
  id: string;
  sport: SportId;
  /** Alone on a ticket: "Won the World Cup". */
  label: string;
  /** Joined to something else: "Barcelona + World Cup winner". */
  short: string;
  /** Inside a sentence: "has won the World Cup". */
  phrase: string;
}

export const HONOURS: readonly Honour[] = [
  { id: 'wc', sport: 'football', label: 'Won the World Cup', short: 'World Cup winner', phrase: 'has won the World Cup' },
  { id: 'cl', sport: 'football', label: 'Won the Champions League', short: 'Champions League winner', phrase: 'has won the Champions League or European Cup' },
  { id: 'eur', sport: 'football', label: 'Won the Euros', short: 'Euros winner', phrase: 'has won the European Championship' },
  { id: 'bdo', sport: 'football', label: "Won the Ballon d'Or", short: "Ballon d'Or winner", phrase: "has won the Ballon d'Or" },
  { id: 'as', sport: 'nba', label: 'NBA All-Star', short: 'All-Star', phrase: 'has been an NBA All-Star' },
  { id: 'mvp', sport: 'nba', label: 'Won MVP', short: 'MVP', phrase: 'has won the regular-season MVP award' },
  { id: 'fmvp', sport: 'nba', label: 'Won Finals MVP', short: 'Finals MVP', phrase: 'has been named Finals MVP' },
  { id: 'gold', sport: 'nba', label: 'Olympic gold with the USA', short: 'Olympic gold with the USA', phrase: 'has won Olympic gold with the USA' },
  { id: 'hof', sport: 'nba', label: 'Hall of Famer', short: 'Hall of Famer', phrase: 'is in the Basketball Hall of Fame' },
  { id: 'no1', sport: 'nba', label: 'No. 1 draft pick', short: 'No. 1 pick', phrase: 'was picked first overall in the NBA draft' },
];
