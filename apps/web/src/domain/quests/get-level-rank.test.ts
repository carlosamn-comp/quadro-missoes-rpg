import { describe, expect, it } from 'vitest';
import { getLevelRank } from './get-level-rank';

describe('getLevelRank', () => {
  it.each([
    { level: 1, rank: 'recruit' },
    { level: 2, rank: 'adventurer' },
    { level: 3, rank: 'hero' },
    { level: 4, rank: 'hero' },
    { level: 5, rank: 'legend' },
    { level: 10, rank: 'legend' },
  ])('returns $rank for level $level', ({ level, rank }) => {
    expect(getLevelRank(level)).toBe(rank);
  });
});
