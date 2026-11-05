import { ApiError } from '@core/http/http-client';
import { listQuests } from '@data/quests/quests.datasource';
import type { Paginated, Quest } from '@domain/model/quest.model';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useListQuests } from './use-list-quests.use-case';

vi.mock('@data/quests/quests.datasource', () => ({
  listQuests: vi.fn(),
}));

const listQuestsMock = vi.mocked(listQuests);

const QUEST: Quest = {
  id: 'q_1',
  title: 'Enfrentar o dragão',
  description: 'Derrote a besta',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const FIRST_PAGE: Paginated<Quest> = {
  nodes: Array.from({ length: 100 }, (_, index) => ({ ...QUEST, id: `q_${index + 1}` })),
  count: 101,
  pageInfo: { limit: 100, offset: 0, hasNextPage: true, hasPreviousPage: false },
};

const SECOND_PAGE: Paginated<Quest> = {
  nodes: [{ ...QUEST, id: 'q_101', title: 'Explorar a floresta' }],
  count: 101,
  pageInfo: { limit: 100, offset: 100, hasNextPage: false, hasPreviousPage: true },
};

afterEach(() => {
  vi.resetAllMocks();
});

describe('useListQuests', () => {
  it('loads quests on mount', async () => {
    listQuestsMock.mockResolvedValue({
      nodes: [QUEST],
      count: 1,
      pageInfo: { limit: 100, offset: 0, hasNextPage: false, hasPreviousPage: false },
    });

    const { result } = renderHook(() => useListQuests());

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.quests).toEqual([QUEST]);
    expect(result.current.error).toBeNull();
  });

  it('sets the ApiError the datasource rejected with', async () => {
    listQuestsMock.mockRejectedValue(new ApiError('deu ruim'));

    const { result } = renderHook(() => useListQuests());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.message).toBe('deu ruim');
    expect(result.current.quests).toEqual([]);
  });

  it('wraps a non-ApiError rejection in a generic ApiError', async () => {
    listQuestsMock.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useListQuests());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.message).toBe('Falha ao carregar as missões');
  });

  it('refetch reloads the quests', async () => {
    listQuestsMock.mockResolvedValue({
      nodes: [],
      count: 0,
      pageInfo: { limit: 100, offset: 0, hasNextPage: false, hasPreviousPage: false },
    });

    const { result } = renderHook(() => useListQuests());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    listQuestsMock.mockClear();

    act(() => {
      result.current.refetch();
    });

    await waitFor(() => expect(listQuestsMock).toHaveBeenCalledTimes(1));
  });

  it('ignores a stale response that resolves after a newer one', async () => {
    const page = (nodes: Quest[]) => ({
      nodes,
      count: nodes.length,
      pageInfo: { limit: 100, offset: 0, hasNextPage: false, hasPreviousPage: false },
    });
    let resolveFirst: (value: ReturnType<typeof page>) => void = () => {};
    listQuestsMock
      .mockReturnValueOnce(new Promise(resolve => (resolveFirst = resolve)))
      .mockResolvedValueOnce(page([{ ...QUEST, id: 'q_new', title: 'Nova' }]));

    const { result } = renderHook(() => useListQuests());
    act(() => {
      result.current.refetch();
    });
    await waitFor(() => expect(result.current.quests).toHaveLength(1));

    await act(async () => resolveFirst(page([QUEST])));

    expect(result.current.quests.map(quest => quest.id)).toEqual(['q_new']);
    expect(result.current.isLoading).toBe(false);
  });

  it('aborts the pending request on unmount', () => {
    listQuestsMock.mockReturnValue(new Promise(() => {}));

    const { unmount } = renderHook(() => useListQuests());
    const signal = listQuestsMock.mock.calls[0]![1]!;
    unmount();

    expect(signal.aborted).toBe(true);
  });

  describe('pagination', () => {
    it('concatenates quests from two pages', async () => {
      let resolveSecond: (page: Paginated<Quest>) => void = () => {};
      listQuestsMock
        .mockResolvedValueOnce(FIRST_PAGE)
        .mockReturnValueOnce(new Promise(resolve => (resolveSecond = resolve)));

      const { result } = renderHook(() => useListQuests());

      await waitFor(() => expect(listQuestsMock).toHaveBeenCalledTimes(2));

      const signal = listQuestsMock.mock.calls[0]![1]!;
      expect(listQuestsMock).toHaveBeenNthCalledWith(1, { limit: 100, offset: 0 }, signal);
      expect(listQuestsMock).toHaveBeenNthCalledWith(2, { limit: 100, offset: 100 }, signal);
      expect(result.current.quests).toEqual([]);
      expect(result.current.isLoading).toBe(true);
      expect(result.current.error).toBeNull();

      await act(async () => resolveSecond(SECOND_PAGE));

      await waitFor(() => expect(result.current.isLoading).toBe(false));

      expect(result.current.quests).toEqual([...FIRST_PAGE.nodes, ...SECOND_PAGE.nodes]);
      expect(result.current.error).toBeNull();
      expect(listQuestsMock).toHaveBeenCalledTimes(2);
    });

    it('sets an error when the second page fails', async () => {
      const error = new ApiError('Falha ao carregar a segunda página');
      let rejectSecond: (error: ApiError) => void = () => {};
      listQuestsMock
        .mockResolvedValueOnce(FIRST_PAGE)
        .mockReturnValueOnce(new Promise((_, reject) => (rejectSecond = reject)));

      const { result } = renderHook(() => useListQuests());

      await waitFor(() => expect(listQuestsMock).toHaveBeenCalledTimes(2));

      expect(result.current.quests).toEqual([]);
      expect(result.current.isLoading).toBe(true);

      await act(async () => rejectSecond(error));

      await waitFor(() => expect(result.current.isLoading).toBe(false));

      expect(result.current.error).toBe(error);
      expect(result.current.quests).toEqual([]);
      expect(listQuestsMock).toHaveBeenCalledTimes(2);
    });
  });
});
