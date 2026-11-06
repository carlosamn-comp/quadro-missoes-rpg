import { ApiError } from '@core/http/http-client';
import { listQuests } from '@data/quests/quests.datasource';
import type { Paginated, Quest } from '@domain/model/quest.model';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSearchQuests } from './use-search-quests.use-case';

vi.mock('@data/quests/quests.datasource', () => ({ listQuests: vi.fn() }));

const listQuestsMock = vi.mocked(listQuests);
const QUEST: Quest = {
  id: 'q_1',
  title: 'Explorar a floresta',
  description: 'Encontre o caminho seguro',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};
const SOURCE: readonly Quest[] = [QUEST];
const OTHER_QUEST: Quest = { ...QUEST, id: 'q_2', title: 'Enfrentar o dragão' };

function page(nodes: Quest[], offset = 0, hasNextPage = false): Paginated<Quest> {
  return {
    nodes,
    count: hasNextPage ? 101 : offset + nodes.length,
    pageInfo: { limit: 100, offset, hasNextPage, hasPreviousPage: offset > 0 },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function advance(milliseconds = 300) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

function renderSearch(search: string) {
  return renderHook(({ search, quests }) => useSearchQuests(search, quests), {
    initialProps: { search, quests: SOURCE },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  listQuestsMock.mockReset();
  listQuestsMock.mockResolvedValue(page([QUEST]));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useSearchQuests', () => {
  it.each(['', ' \t\n '])('does not request an empty search %j and leaves the list unfiltered', async search => {
    const { result } = renderSearch(search);

    await advance();

    expect(listQuestsMock).not.toHaveBeenCalled();
    expect(result.current.matchingIds).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('debounces for 300 ms and requests the trimmed term with a signal', async () => {
    const { result } = renderSearch('  floresta  ');

    await advance(299);
    expect(listQuestsMock).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);

    await advance(1);

    expect(listQuestsMock).toHaveBeenCalledTimes(1);
    expect(listQuestsMock).toHaveBeenCalledWith({ search: 'floresta', limit: 100, offset: 0 }, expect.any(AbortSignal));
    expect(result.current.matchingIds).toEqual(new Set([QUEST.id]));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('restarts the debounce when typing and does not repeat an unchanged normalized term', async () => {
    const { rerender } = renderSearch('f');
    await advance(290);
    rerender({ search: 'flo', quests: SOURCE });
    await advance(299);
    expect(listQuestsMock).not.toHaveBeenCalled();

    rerender({ search: 'floresta', quests: SOURCE });
    await advance();
    expect(listQuestsMock).toHaveBeenCalledTimes(1);

    rerender({ search: ' floresta ', quests: SOURCE });
    await advance();
    expect(listQuestsMock).toHaveBeenCalledTimes(1);
  });

  it.each(['success', 'failure'] as const)(
    'ignores an obsolete %s during the next debounce without clearing its loading state',
    async outcome => {
      const oldRequest = deferred<Paginated<Quest>>();
      listQuestsMock.mockReturnValueOnce(oldRequest.promise).mockResolvedValueOnce(page([OTHER_QUEST]));
      const { result, rerender } = renderSearch('floresta');
      await advance();
      const oldSignal = listQuestsMock.mock.calls[0]![1]!;

      rerender({ search: 'dragão', quests: SOURCE });
      expect(oldSignal.aborted).toBe(true);
      await act(async () => {
        if (outcome === 'success') {
          oldRequest.resolve(page([QUEST]));
        } else {
          oldRequest.reject(new ApiError('Erro antigo'));
        }
      });

      expect(result.current.matchingIds).toBeNull();
      expect(result.current.error).toBeNull();
      expect(result.current.isLoading).toBe(true);
      expect(listQuestsMock).toHaveBeenCalledTimes(1);

      await advance();
      expect(result.current.matchingIds).toEqual(new Set([OTHER_QUEST.id]));
      expect(result.current.isLoading).toBe(false);
    },
  );

  it('ignores a response that resolves after the newer search has finished', async () => {
    const oldRequest = deferred<Paginated<Quest>>();
    listQuestsMock.mockReturnValueOnce(oldRequest.promise).mockResolvedValueOnce(page([OTHER_QUEST]));
    const { result, rerender } = renderSearch('floresta');
    await advance();
    rerender({ search: 'dragão', quests: SOURCE });
    await advance();

    await act(async () => oldRequest.resolve(page([QUEST])));

    expect(result.current.matchingIds).toEqual(new Set([OTHER_QUEST.id]));
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('cancels a scheduled request when cleared before the debounce finishes', async () => {
    const { result, rerender } = renderSearch('floresta');
    await advance(299);

    rerender({ search: '', quests: SOURCE });
    await advance();

    expect(listQuestsMock).not.toHaveBeenCalled();
    expect(result.current.matchingIds).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it.each(['success', 'failure'] as const)('ignores a pending %s after the field is cleared', async outcome => {
    const request = deferred<Paginated<Quest>>();
    listQuestsMock.mockReturnValueOnce(request.promise);
    const { result, rerender } = renderSearch('floresta');
    await advance();
    const signal = listQuestsMock.mock.calls[0]![1]!;

    rerender({ search: ' \t ', quests: SOURCE });

    expect(signal.aborted).toBe(true);
    expect(result.current.matchingIds).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    await act(async () => {
      if (outcome === 'success') {
        request.resolve(page([QUEST]));
      } else {
        request.reject(new ApiError('Erro antigo'));
      }
    });
    await advance();

    expect(result.current.matchingIds).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(listQuestsMock).toHaveBeenCalledTimes(1);
  });

  it.each(['scheduled', 'pending'] as const)('cancels a %s search on unmount', async phase => {
    listQuestsMock.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderSearch('floresta');
    if (phase === 'pending') {
      await advance();
    }
    const signal = listQuestsMock.mock.calls[0]?.[1];

    unmount();
    await advance();

    expect(listQuestsMock).toHaveBeenCalledTimes(phase === 'pending' ? 1 : 0);
    if (signal) {
      expect(signal.aborted).toBe(true);
    }
  });

  it('loads every search page and publishes only the complete set of matching IDs', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ ...QUEST, id: `q_${index}` }));
    const lastQuest = { ...QUEST, id: 'last-page-match' };
    const lastPage = deferred<Paginated<Quest>>();
    listQuestsMock.mockResolvedValueOnce(page(firstPage, 0, true)).mockReturnValueOnce(lastPage.promise);
    const { result } = renderSearch('floresta');

    await advance();

    const signal = listQuestsMock.mock.calls[0]![1]!;
    expect(listQuestsMock).toHaveBeenCalledTimes(2);
    expect(listQuestsMock).toHaveBeenNthCalledWith(2, { search: 'floresta', limit: 100, offset: 100 }, signal);
    expect(result.current.matchingIds).toBeNull();
    expect(result.current.isLoading).toBe(true);

    await act(async () => lastPage.resolve(page([lastQuest], 100)));

    expect(result.current.matchingIds).toEqual(new Set([...firstPage.map(quest => quest.id), lastQuest.id]));
    expect(result.current.isLoading).toBe(false);
  });

  it('does not publish partial IDs when a later page fails', async () => {
    const error = new ApiError('Falha ao carregar a segunda página');
    listQuestsMock.mockResolvedValueOnce(page([QUEST], 0, true)).mockRejectedValueOnce(error);
    const { result } = renderSearch('floresta');

    await advance();

    expect(listQuestsMock).toHaveBeenCalledTimes(2);
    expect(result.current.matchingIds).toBeNull();
    expect(result.current.error).toBe(error);
    expect(result.current.isLoading).toBe(false);
  });

  it('repeats the search after a same-sized main list is refreshed with edited quest data', async () => {
    const { result, rerender } = renderSearch('floresta');
    await advance();
    expect(result.current.matchingIds).toEqual(new Set([QUEST.id]));
    listQuestsMock.mockResolvedValueOnce(page([]));

    rerender({ search: 'floresta', quests: [{ ...QUEST, title: 'Missão revisada' }] });
    expect(result.current.isLoading).toBe(true);
    await advance();

    expect(listQuestsMock).toHaveBeenCalledTimes(2);
    expect(result.current.matchingIds).toEqual(new Set());
    expect(result.current.isLoading).toBe(false);
  });

  it('invalidates an in-flight search when the main list changes', async () => {
    const oldRequest = deferred<Paginated<Quest>>();
    listQuestsMock.mockReturnValueOnce(oldRequest.promise).mockResolvedValueOnce(page([]));
    const { result, rerender } = renderSearch('floresta');
    await advance();
    const signal = listQuestsMock.mock.calls[0]![1]!;

    rerender({ search: 'floresta', quests: [{ ...QUEST, title: 'Missão revisada' }] });
    await act(async () => oldRequest.resolve(page([QUEST])));

    expect(signal.aborted).toBe(true);
    expect(result.current.matchingIds).toBeNull();
    expect(result.current.isLoading).toBe(true);
    await advance();
    expect(result.current.matchingIds).toEqual(new Set());
  });

  it.each([
    { error: new ApiError('Busca indisponível'), message: 'Busca indisponível' },
    { error: new Error('Unexpected response'), message: 'Falha ao buscar as missões' },
  ])('reports $message without replacing the last successful results', async ({ error, message }) => {
    const { result, rerender } = renderSearch('floresta');
    await advance();
    listQuestsMock.mockRejectedValueOnce(error);

    rerender({ search: 'dragão', quests: SOURCE });
    await advance();

    expect(result.current.matchingIds).toEqual(new Set([QUEST.id]));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.message).toBe(message);
    expect(result.current.isLoading).toBe(false);

    rerender({ search: '', quests: SOURCE });
    expect(result.current.error).toBeNull();
    expect(result.current.matchingIds).toBeNull();
  });
});
