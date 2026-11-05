import type { Quest } from '@domain/model/quest.model';

export type QuestSortOrder = 'recent' | 'xp-asc' | 'xp-desc';

export function sortQuests(quests: readonly Quest[], order: QuestSortOrder): Quest[] {
  const sorted = [...quests];
  if (order === 'recent') {
    return sorted;
  }

  const direction = order === 'xp-asc' ? 1 : -1;
  return sorted.sort((a, b) => {
    const xpDifference = (a.xpReward - b.xpReward) * direction;
    return xpDifference || Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}
