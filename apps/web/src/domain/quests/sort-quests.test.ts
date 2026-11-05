import type { Quest } from '@domain/model/quest.model';
import { describe, expect, it } from 'vitest';
import { sortQuests } from './sort-quests';

const QUEST: Quest = {
  id: 'quest',
  title: 'Explore the forest',
  description: 'Find the safe path',
  status: 'open',
  difficulty: 'normal',
  xpReward: 37,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const QUESTS: readonly Quest[] = Object.freeze(
  [
    { ...QUEST, id: 'older-tie' },
    { ...QUEST, id: 'highest', xpReward: 88, createdAt: '2026-01-02T00:00:00.000Z' },
    { ...QUEST, id: 'lowest', xpReward: 12, createdAt: '2026-01-05T00:00:00.000Z' },
    { ...QUEST, id: 'z-newer-tie', createdAt: '2026-01-03T23:30:00.000-03:00' },
    { ...QUEST, id: 'a-newer-tie', createdAt: '2026-01-04T02:30:00.000Z' },
  ].map(quest => Object.freeze(quest)),
);

describe('sortQuests', () => {
  it('preserves the received order for the recent mode', () => {
    expect(sortQuests(QUESTS, 'recent')).toEqual(QUESTS);
  });

  it.each([
    {
      order: 'xp-asc',
      expectedIds: ['lowest', 'z-newer-tie', 'a-newer-tie', 'older-tie', 'highest'],
    },
    {
      order: 'xp-desc',
      expectedIds: ['highest', 'z-newer-tie', 'a-newer-tie', 'older-tie', 'lowest'],
    },
  ] as const)('sorts by $order with newest XP ties first and stable full ties', ({ order, expectedIds }) => {
    expect(sortQuests(QUESTS, order).map(quest => quest.id)).toEqual(expectedIds);
  });

  it.each(['recent', 'xp-asc', 'xp-desc'] as const)('does not mutate quests or the input array for %s', order => {
    const original = QUESTS.map(quest => ({ ...quest }));

    sortQuests(QUESTS, order);

    expect(QUESTS).toEqual(original);
  });

  it.each(['recent', 'xp-asc', 'xp-desc'] as const)('handles empty and single-quest arrays for %s', order => {
    expect(sortQuests(Object.freeze([]), order)).toEqual([]);
    expect(sortQuests(Object.freeze([QUESTS[0]]), order)).toEqual([QUESTS[0]]);
  });
});
