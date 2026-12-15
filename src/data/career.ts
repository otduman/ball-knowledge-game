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
  /** What else counts, or pointedly does not, when the label leaves it open. */
  note?: string;
}

export const CLUBS: readonly Club[] = [
  { id: 'rma', sport: 'football', label: 'Real Madrid' },
  { id: 'bar', sport: 'football', label: 'Barcelona' },
  { id: 'atm', sport: 'football', label: 'Atletico Madrid' },
  { id: 'mun', sport: 'football', label: 'Man Utd' },
  { id: 'mci', sport: 'football', label: 'Man City' },
  { id: 'che', sport: 'football', label: 'Chelsea' },
  { id: 'ars', sport: 'football', label: 'Arsenal' },
  { id: 'liv', sport: 'football', label: 'Liverpool' },
  { id: 'tot', sport: 'football', label: 'Tottenham' },
  { id: 'bay', sport: 'football', label: 'Bayern Munich' },
  { id: 'dor', sport: 'football', label: 'Dortmund' },
  { id: 'juv', sport: 'football', label: 'Juventus' },
  { id: 'int', sport: 'football', label: 'Inter Milan' },
  { id: 'mil', sport: 'football', label: 'AC Milan' },
  { id: 'psg', sport: 'football', label: 'PSG' },
  { id: 'lal', sport: 'nba', label: 'Lakers', note: 'Minneapolis years count' },
  { id: 'bos', sport: 'nba', label: 'Celtics' },
  { id: 'chi', sport: 'nba', label: 'Bulls' },
  { id: 'gsw', sport: 'nba', label: 'Warriors', note: 'Philadelphia and San Francisco years count' },
  { id: 'mia', sport: 'nba', label: 'Heat' },
  { id: 'nyk', sport: 'nba', label: 'Knicks' },
  { id: 'sas', sport: 'nba', label: 'Spurs' },
  { id: 'hou', sport: 'nba', label: 'Rockets', note: 'San Diego years count' },
  { id: 'cle', sport: 'nba', label: 'Cavaliers' },
  { id: 'phi', sport: 'nba', label: '76ers' },
  { id: 'dal', sport: 'nba', label: 'Mavericks' },
  { id: 'okc', sport: 'nba', label: 'Thunder', note: 'Oklahoma City only, not Seattle' },
  { id: 'phx', sport: 'nba', label: 'Suns' },
  { id: 'lac', sport: 'nba', label: 'Clippers', note: 'Buffalo and San Diego years count' },
  { id: 'bkn', sport: 'nba', label: 'Nets', note: 'New Jersey years count' },
  { id: 'mil-b', sport: 'nba', label: 'Bucks' },
  { id: 'tor', sport: 'nba', label: 'Raptors' },
  { id: 'den', sport: 'nba', label: 'Nuggets' },
];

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
