export type LevelRank = 'recruit' | 'adventurer' | 'hero' | 'legend';

export function getLevelRank(level: number): LevelRank {
  if (level >= 5) {
    return 'legend';
  }
  if (level >= 3) {
    return 'hero';
  }
  if (level >= 2) {
    return 'adventurer';
  }
  return 'recruit';
}
