import { applyEnrichment } from '../enrichment';
import type { Athlete } from '../types';
import { FOOTBALL } from './football';
import { NBA } from './nba';
import { FOOTBALL_ANSWERS, NBA_ANSWERS } from './stat-answers';

/**
 * The roster as the game sees it: hand-authored rows merged with the generated
 * height/birth-year data so consumers never have to remember to join the two.
 */
export const ATHLETES: readonly Athlete[] = [
  ...FOOTBALL,
  ...NBA,
  ...FOOTBALL_ANSWERS,
  ...NBA_ANSWERS,
].map(applyEnrichment);

const BY_ID = new Map<string, Athlete>(ATHLETES.map((a) => [a.id, a]));

export function athleteById(id: string): Athlete | undefined {
  return BY_ID.get(id);
}

export { FOOTBALL, NBA };
