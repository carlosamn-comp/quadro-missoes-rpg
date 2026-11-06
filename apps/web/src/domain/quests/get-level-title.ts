import { getLevelRank, type LevelRank } from './get-level-rank';

const LEVEL_TITLES: Record<LevelRank, string> = {
  recruit: 'Recruta',
  adventurer: 'Aventureiro',
  hero: 'Herói',
  legend: 'Lenda',
};

export function getLevelTitle(level: number): string {
  return LEVEL_TITLES[getLevelRank(level)];
}
