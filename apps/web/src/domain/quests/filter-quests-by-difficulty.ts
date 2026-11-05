import type { Quest, QuestDifficulty } from '@domain/model/quest.model';

export function filterQuestsByDifficulty(quests: readonly Quest[], difficulties: readonly QuestDifficulty[]): Quest[] {
  return quests.filter(quest => difficulties.includes(quest.difficulty));
}
