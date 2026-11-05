import type { Quest } from '@domain/model/quest.model';
import { describe, expect, it } from 'vitest';
import { calculatePlayerProgress } from './calculate-player-progress';

const RESOLVED_QUEST: Quest = {
  id: 'q_1',
  title: 'Explore the forest',
  description: 'Find the safe path',
  status: 'resolved',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('calculatePlayerProgress', () => {
  it.each([
    { xpRewards: [], totalXp: 0, level: 1, levelXp: 0 },
    { xpRewards: [50, 25, 10, 10], totalXp: 95, level: 1, levelXp: 95 },
    { xpRewards: [50, 50], totalXp: 100, level: 2, levelXp: 0 },
    { xpRewards: [50, 50, 25], totalXp: 125, level: 2, levelXp: 25 },
    { xpRewards: [50, 50, 50, 50], totalXp: 200, level: 3, levelXp: 0 },
  ])(
    'returns level $level and $levelXp XP within the level for $totalXp total XP',
    ({ xpRewards, totalXp, level, levelXp }) => {
      const quests = xpRewards.map((xpReward, index) => ({ ...RESOLVED_QUEST, id: `q_${index}`, xpReward }));

      expect(calculatePlayerProgress(quests)).toEqual({ totalXp, level, levelXp });
    },
  );

  it('uses API rewards only from resolved quests without mutating the input', () => {
    const quests: readonly Quest[] = Object.freeze([
      Object.freeze({ ...RESOLVED_QUEST, id: 'resolved_1', xpReward: 37 }),
      Object.freeze({ ...RESOLVED_QUEST, id: 'resolved_2', xpReward: 88 }),
      Object.freeze({ ...RESOLVED_QUEST, id: 'open', status: 'open', xpReward: 500 }),
      Object.freeze({ ...RESOLVED_QUEST, id: 'in_progress', status: 'in_progress', xpReward: 500 }),
    ]);

    expect(calculatePlayerProgress(quests)).toEqual({ totalXp: 125, level: 2, levelXp: 25 });
  });
});
