import { ApiError } from '@core/http/http-client';
import { listQuests, updateQuest } from '@data/quests/quests.datasource';
import type { Paginated, Quest } from '@domain/model/quest.model';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAdvanceQuest } from './use-advance-quest.use-case';
import { useListQuests } from './use-list-quests.use-case';

vi.mock('@data/quests/quests.datasource', () => ({ listQuests: vi.fn(), updateQuest: vi.fn() }));

const listQuestsMock = vi.mocked(listQuests);
const updateQuestMock = vi.mocked(updateQuest);
const refetch = vi.fn<() => Promise<boolean>>();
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
  listQuestsMock.mockReset();
  updateQuestMock.mockReset();
  refetch.mockReset();
  refetch.mockImplementation(() => new Promise(() => {}));
});

function page(quests: Quest[]): Paginated<Quest> {
  return {
    nodes: quests,
    count: quests.length,
    pageInfo: { limit: 100, offset: 0, hasNextPage: false, hasPreviousPage: false },
  };
}

function useBoardQuests() {
  const list = useListQuests();
  return { ...useAdvanceQuest(list.quests, list.refetch), isLoading: list.isLoading, loadError: list.error };
}

describe('useAdvanceQuest', () => {
  describe('refresh reconciliation', () => {
    it('adopts a different status returned by the refresh started after the PATCH', async () => {
      const refresh = deferred<Paginated<Quest>>();
      listQuestsMock.mockResolvedValueOnce(page([QUEST])).mockReturnValueOnce(refresh.promise);
      updateQuestMock.mockResolvedValueOnce({ ...QUEST, status: 'in_progress' });
      const { result } = renderHook(useBoardQuests);
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      act(() => {
        void result.current.advanceQuest(QUEST.id, 'in_progress');
      });
      await waitFor(() => expect(listQuestsMock).toHaveBeenCalledTimes(2));
      expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(true);
      expect(result.current.quests[0]?.status).toBe('in_progress');

      const resolvedQuest: Quest = { ...QUEST, title: 'Concluída em outra aba', status: 'resolved', xpReward: 50 };
      await act(async () => refresh.resolve(page([resolvedQuest])));

      expect(result.current.quests).toEqual([resolvedQuest]);
      expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(false);
    });

    it('unlocks after a failed refresh and preserves the confirmed status if the next PATCH fails', async () => {
      const refresh = deferred<Paginated<Quest>>();
      listQuestsMock.mockResolvedValueOnce(page([QUEST])).mockReturnValueOnce(refresh.promise);
      updateQuestMock.mockResolvedValueOnce({ ...QUEST, status: 'in_progress' });
      const { result } = renderHook(useBoardQuests);
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      act(() => {
        void result.current.advanceQuest(QUEST.id, 'in_progress');
      });
      await waitFor(() => expect(listQuestsMock).toHaveBeenCalledTimes(2));
      await act(async () => refresh.reject(new ApiError('Falha ao carregar as missões')));

      expect(result.current.loadError?.message).toBe('Falha ao carregar as missões');
      expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(false);
      expect(result.current.quests[0]?.status).toBe('in_progress');

      updateQuestMock.mockRejectedValueOnce(new ApiError('Não foi possível salvar a missão'));
      await act(async () => result.current.advanceQuest(QUEST.id, 'resolved'));

      expect(updateQuestMock).toHaveBeenCalledTimes(2);
      expect(result.current.quests[0]?.status).toBe('in_progress');
      expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(false);
      expect(result.current.error?.message).toBe('Não foi possível salvar a missão');
    });

    it('releases a cancelled refresh without overwriting the newer authoritative list', async () => {
      const otherQuest = { ...QUEST, id: 'q_2' };
      const cancelledRefresh = deferred<Paginated<Quest>>();
      const latestRefresh = deferred<Paginated<Quest>>();
      listQuestsMock
        .mockResolvedValueOnce(page([QUEST, otherQuest]))
        .mockReturnValueOnce(cancelledRefresh.promise)
        .mockReturnValueOnce(latestRefresh.promise);
      updateQuestMock
        .mockResolvedValueOnce({ ...QUEST, status: 'in_progress' })
        .mockResolvedValueOnce({ ...otherQuest, status: 'in_progress' });
      const { result } = renderHook(useBoardQuests);
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      act(() => {
        void result.current.advanceQuest(QUEST.id, 'in_progress');
      });
      await waitFor(() => expect(listQuestsMock).toHaveBeenCalledTimes(2));
      act(() => {
        void result.current.advanceQuest(otherQuest.id, 'in_progress');
      });
      await waitFor(() => expect(listQuestsMock).toHaveBeenCalledTimes(3));
      expect(listQuestsMock.mock.calls[1]![1]!.aborted).toBe(true);

      const resolvedQuests: Quest[] = [QUEST, otherQuest].map(quest => ({ ...quest, status: 'resolved' }));
      await act(async () => latestRefresh.resolve(page(resolvedQuests)));
      await act(async () => cancelledRefresh.resolve(page([QUEST, otherQuest])));

      expect(result.current.quests).toEqual(resolvedQuests);
      expect(result.current.pendingQuestIds.size).toBe(0);
    });
  });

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
    refetch.mockResolvedValueOnce(true);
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
    const refresh = deferred<boolean>();
    refetch.mockReturnValueOnce(refresh.promise);
    const updatedQuest: Quest = { ...QUEST, status: 'resolved' };
    updateQuestMock.mockResolvedValueOnce(updatedQuest);
    const { result, rerender } = renderHook(({ quests }) => useAdvanceQuest(quests, refetch), {
      initialProps: { quests: [QUEST] },
    });

    await act(async () => {
      void result.current.advanceQuest(QUEST.id, 'in_progress');
    });

    expect(result.current.quests[0]?.status).toBe('resolved');
    expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(true);
    expect(refetch).toHaveBeenCalledTimes(1);

    rerender({ quests: [updatedQuest] });
    await act(async () => refresh.resolve(true));
    expect(result.current.pendingQuestIds.has(QUEST.id)).toBe(false);

    rerender({ quests: [] });
    expect(result.current.quests).toEqual([]);
  });
});
