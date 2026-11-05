import { ApiError } from '@core/http/http-client';
import { updateQuest } from '@data/quests/quests.datasource';
import type { Quest } from '@domain/model/quest.model';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAdvanceQuest } from './use-advance-quest.use-case';

vi.mock('@data/quests/quests.datasource', () => ({ updateQuest: vi.fn() }));

const updateQuestMock = vi.mocked(updateQuest);
const refetch = vi.fn();
const QUEST: Quest = {
  id: 'q_1',
  title: 'Enfrentar o dragão',
  description: 'Derrote a besta',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  updateQuestMock.mockReset();
  refetch.mockReset();
});

describe('useAdvanceQuest', () => {
  it('locks a quest synchronously while allowing another quest through the same render callback', async () => {
    const otherQuest = { ...QUEST, id: 'q_2' };
    const first = deferred<Quest>();
    const second = deferred<Quest>();
    updateQuestMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useAdvanceQuest([QUEST, otherQuest], refetch));
    const advanceQuest = result.current.advanceQuest;

    act(() => {
      void advanceQuest(QUEST.id, 'in_progress');
      void advanceQuest(QUEST.id, 'resolved');
      void advanceQuest(otherQuest.id, 'in_progress');
    });

    expect(updateQuestMock).toHaveBeenCalledTimes(2);
    expect(updateQuestMock).toHaveBeenNthCalledWith(1, QUEST.id, { status: 'in_progress' });
    expect(updateQuestMock).toHaveBeenNthCalledWith(2, otherQuest.id, { status: 'in_progress' });
    expect(result.current.quests.map(quest => quest.status)).toEqual(['in_progress', 'in_progress']);

    await act(async () => first.reject(new ApiError('Não foi possível salvar a missão')));
    expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(false);
    expect(result.current.pendingQuestIds.has(otherQuest.id)).toBe(true);
    expect(result.current.quests.map(quest => quest.status)).toEqual(['open', 'in_progress']);

    await act(async () => second.resolve({ ...otherQuest, status: 'in_progress' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('rolls back only the status and preserves fields refreshed while the update was pending', async () => {
    const request = deferred<Quest>();
    updateQuestMock.mockReturnValueOnce(request.promise);
    const { result, rerender } = renderHook(({ quests }) => useAdvanceQuest(quests, refetch), {
      initialProps: { quests: [QUEST] },
    });

    act(() => {
      void result.current.advanceQuest(QUEST.id, 'in_progress');
    });

    const refreshedQuest: Quest = { ...QUEST, title: 'Título revisado', difficulty: 'easy', xpReward: 10 };
    rerender({ quests: [refreshedQuest] });
    expect(result.current.quests).toEqual([{ ...refreshedQuest, status: 'in_progress' }]);

    await act(async () => request.reject(new ApiError('Não foi possível salvar a missão')));

    expect(result.current.quests).toEqual([refreshedQuest]);
    expect(result.current.error?.message).toBe('Não foi possível salvar a missão');
    expect(refetch).not.toHaveBeenCalled();
  });

  it('does not unlock an in-flight PATCH even when a refresh already contains the optimistic status', async () => {
    const request = deferred<Quest>();
    updateQuestMock.mockReturnValueOnce(request.promise);
    const { result, rerender } = renderHook(({ quests }) => useAdvanceQuest(quests, refetch), {
      initialProps: { quests: [QUEST] },
    });

    act(() => {
      void result.current.advanceQuest(QUEST.id, 'in_progress');
    });

    const refreshedQuest: Quest = { ...QUEST, status: 'in_progress' };
    rerender({ quests: [refreshedQuest] });
    expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(true);

    act(() => {
      void result.current.advanceQuest(QUEST.id, 'resolved');
    });
    expect(updateQuestMock).toHaveBeenCalledTimes(1);

    await act(async () => request.resolve(refreshedQuest));
    expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(false);
    expect(result.current.quests).toEqual([refreshedQuest]);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('uses the status returned by the PATCH until the refreshed list confirms it', async () => {
    const updatedQuest: Quest = { ...QUEST, status: 'resolved' };
    updateQuestMock.mockResolvedValueOnce(updatedQuest);
    const { result, rerender } = renderHook(({ quests }) => useAdvanceQuest(quests, refetch), {
      initialProps: { quests: [QUEST] },
    });

    await act(async () => {
      await result.current.advanceQuest(QUEST.id, 'in_progress');
    });

    expect(result.current.quests[0]?.status).toBe('resolved');
    expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(true);
    expect(refetch).toHaveBeenCalledTimes(1);

    rerender({ quests: [updatedQuest] });
    expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(false);

    rerender({ quests: [] });
    expect(result.current.quests).toEqual([]);
  });
});
