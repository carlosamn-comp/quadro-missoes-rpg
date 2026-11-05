import type { Quest } from '@domain/model/quest.model';

export interface PlayerProgress {
  totalXp: number;
  level: number;
  levelXp: number;
}

export function calculatePlayerProgress(quests: readonly Quest[]): PlayerProgress {
  const totalXp = quests.reduce((xp, quest) => (quest.status === 'resolved' ? xp + quest.xpReward : xp), 0);

  return {
    totalXp,
    level: Math.floor(totalXp / 100) + 1,
    levelXp: totalXp % 100,
  };
}
