import type { Quest } from '@domain/model/quest.model';
import { describe, expect, it } from 'vitest';
import { filterQuestsByDifficulty } from './filter-quests-by-difficulty';
import { sortQuests } from './sort-quests';

const QUEST: Quest = {
  id: 'quest',
  title: 'Explore the forest',
  description: 'Find the safe path',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-03T00:00:00.000Z',
};

const QUESTS: readonly Quest[] = Object.freeze([
  { ...QUEST, id: 'high', difficulty: 'high', xpReward: 50, createdAt: '2026-01-04T00:00:00.000Z' },
  { ...QUEST, id: 'easy-older', difficulty: 'easy', xpReward: 10, createdAt: '2026-01-02T00:00:00.000Z' },
  { ...QUEST, id: 'normal' },
  { ...QUEST, id: 'easy-newer', difficulty: 'easy', xpReward: 10, createdAt: '2026-01-05T00:00:00.000Z' },
]);

describe('filterQuestsByDifficulty', () => {
  it.each([
    { difficulty: 'easy', expectedIds: ['easy-older', 'easy-newer'] },
    { difficulty: 'normal', expectedIds: ['normal'] },
    { difficulty: 'high', expectedIds: ['high'] },
  ] as const)('filters quests by one difficulty: $difficulty', ({ difficulty, expectedIds }) => {
    expect(filterQuestsByDifficulty(QUESTS, [difficulty]).map(quest => quest.id)).toEqual(expectedIds);
  });

  it('combines two selected difficulties without duplicating quests or changing their order', () => {
    expect(filterQuestsByDifficulty(QUESTS, ['easy', 'high']).map(quest => quest.id)).toEqual([
      'high',
      'easy-older',
      'easy-newer',
    ]);
  });

  it('preserves every quest and its received order when all difficulties are selected', () => {
    expect(filterQuestsByDifficulty(QUESTS, ['easy', 'normal', 'high'])).toEqual(QUESTS);
  });

  it('returns no quests when no difficulty is selected', () => {
    expect(filterQuestsByDifficulty(QUESTS, [])).toEqual([]);
  });

  it('handles an empty quest list', () => {
    expect(filterQuestsByDifficulty(Object.freeze([]), ['easy', 'normal', 'high'])).toEqual([]);
  });

  it('does not mutate quests, their input array or the selected difficulties', () => {
    const quests = Object.freeze(QUESTS.map(quest => Object.freeze({ ...quest })));
    const selectedDifficulties = Object.freeze(['easy', 'high'] as const);
    const originalQuests = quests.map(quest => ({ ...quest }));

    filterQuestsByDifficulty(quests, selectedDifficulties);

    expect(quests).toEqual(originalQuests);
    expect(selectedDifficulties).toEqual(['easy', 'high']);
  });

  it.each([
    { order: 'recent', expectedIds: ['high', 'easy-older', 'easy-newer'] },
    { order: 'xp-asc', expectedIds: ['easy-newer', 'easy-older', 'high'] },
    { order: 'xp-desc', expectedIds: ['high', 'easy-newer', 'easy-older'] },
  ] as const)('combines difficulty filtering with $order sorting', ({ order, expectedIds }) => {
    const filteredQuests = filterQuestsByDifficulty(QUESTS, ['easy', 'high']);

    expect(sortQuests(filteredQuests, order).map(quest => quest.id)).toEqual(expectedIds);
  });
});
