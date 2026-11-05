import { ApiError } from '@core/http/http-client';
import { deleteQuest } from '@data/quests/quests.datasource';
import type { Quest } from '@domain/model/quest.model';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeleteQuest } from './use-delete-quest.use-case';

vi.mock('@data/quests/quests.datasource', () => ({
  deleteQuest: vi.fn(),
}));

const deleteQuestMock = vi.mocked(deleteQuest);
const QUEST: Quest = {
  id: 'q_1',
  title: 'Enfrentar o dragão',
  description: 'Derrote a besta',
  status: 'resolved',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  deleteQuestMock.mockReset();
});

describe('useDeleteQuest', () => {
  it('forwards the quest id and returns the deleted quest on success', async () => {
    deleteQuestMock.mockResolvedValueOnce(QUEST);
    const { result } = renderHook(() => useDeleteQuest());

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();

    let deleted: Quest | null = null;
    await act(async () => {
      deleted = await result.current.deleteQuest(QUEST.id);
    });

    expect(deleteQuestMock).toHaveBeenCalledTimes(1);
    expect(deleteQuestMock).toHaveBeenCalledWith(QUEST.id);
    expect(deleted).toEqual(QUEST);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('keeps isLoading true until the deletion finishes', async () => {
    let resolveDelete: (quest: Quest) => void = () => {};
    deleteQuestMock.mockReturnValueOnce(new Promise(resolve => (resolveDelete = resolve)));
    const { result } = renderHook(() => useDeleteQuest());

    act(() => {
      void result.current.deleteQuest(QUEST.id);
    });
    expect(result.current.isLoading).toBe(true);

    await act(async () => resolveDelete(QUEST));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('returns null and preserves the ApiError when deletion fails', async () => {
    const error = new ApiError('Missão não encontrada.', 'QST_01');
    deleteQuestMock.mockRejectedValueOnce(error);
    const { result } = renderHook(() => useDeleteQuest());

    let deleted: Quest | null = QUEST;
    await act(async () => {
      deleted = await result.current.deleteQuest(QUEST.id);
    });

    expect(deleted).toBeNull();
    expect(result.current.error).toBe(error);
    expect(result.current.isLoading).toBe(false);
  });

  it('returns null and wraps unexpected errors in a generic ApiError', async () => {
    deleteQuestMock.mockRejectedValueOnce(new Error('Invalid quest response'));
    const { result } = renderHook(() => useDeleteQuest());

    let deleted: Quest | null = QUEST;
    await act(async () => {
      deleted = await result.current.deleteQuest(QUEST.id);
    });

    expect(deleted).toBeNull();
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.message).toBe('Falha ao remover a missão');
    expect(result.current.isLoading).toBe(false);
  });

  it('clears the previous error when a new deletion starts', async () => {
    deleteQuestMock.mockRejectedValueOnce(new ApiError('Falha ao remover a missão'));
    const { result } = renderHook(() => useDeleteQuest());

    await act(async () => {
      await result.current.deleteQuest(QUEST.id);
    });
    expect(result.current.error).not.toBeNull();

    let resolveDelete: (quest: Quest) => void = () => {};
    deleteQuestMock.mockReturnValueOnce(new Promise(resolve => (resolveDelete = resolve)));
    act(() => {
      void result.current.deleteQuest(QUEST.id);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);

    await act(async () => resolveDelete(QUEST));
    expect(result.current.isLoading).toBe(false);
  });
});
