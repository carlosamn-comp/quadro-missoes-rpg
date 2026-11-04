import { ApiError } from '@core/http/http-client';
import { updateQuest } from '@data/quests/quests.datasource';
import type { Quest } from '@domain/model/quest.model';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUpdateQuest } from './use-update-quest.use-case';

vi.mock('@data/quests/quests.datasource', () => ({
  updateQuest: vi.fn(),
}));

const updateQuestMock = vi.mocked(updateQuest);

const QUEST: Quest = {
  id: 'q_1',
  title: 'Enfrentar o dragão',
  description: 'Derrote a besta',
  status: 'in_progress',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  updateQuestMock.mockReset();
});

describe('useUpdateQuest', () => {
  it('forwards the quest id and partial input and returns the updated quest on success', async () => {
    const input = { status: 'in_progress' as const };
    updateQuestMock.mockResolvedValueOnce(QUEST);

    const { result } = renderHook(() => useUpdateQuest());

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();

    let updated: Quest | null = null;
    await act(async () => {
      updated = await result.current.updateQuest(QUEST.id, input);
    });

    expect(updateQuestMock).toHaveBeenCalledTimes(1);
    expect(updateQuestMock).toHaveBeenCalledWith(QUEST.id, input);
    expect(updated).toEqual(QUEST);
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('keeps isLoading true until the update finishes', async () => {
    let resolveUpdate: (quest: Quest) => void = () => {};
    updateQuestMock.mockReturnValueOnce(new Promise(resolve => (resolveUpdate = resolve)));

    const { result } = renderHook(() => useUpdateQuest());

    act(() => {
      void result.current.updateQuest(QUEST.id, { status: 'in_progress' });
    });

    expect(result.current.isLoading).toBe(true);

    await act(async () => resolveUpdate(QUEST));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('returns null, preserves the ApiError and clears loading when the datasource rejects', async () => {
    const error = new ApiError('Missão não encontrada', 'QST_01');
    updateQuestMock.mockRejectedValueOnce(error);

    const { result } = renderHook(() => useUpdateQuest());

    let updated: Quest | null = QUEST;
    await act(async () => {
      updated = await result.current.updateQuest(QUEST.id, { status: 'in_progress' });
    });

    expect(updated).toBeNull();
    expect(result.current.error).toBe(error);
    expect(result.current.isLoading).toBe(false);
  });

  it('returns null and wraps a non-ApiError rejection in a generic ApiError', async () => {
    updateQuestMock.mockRejectedValueOnce(new Error('Invalid quest response'));

    const { result } = renderHook(() => useUpdateQuest());

    let updated: Quest | null = QUEST;
    await act(async () => {
      updated = await result.current.updateQuest(QUEST.id, { status: 'in_progress' });
    });

    expect(updated).toBeNull();
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error?.message).toBe('Falha ao atualizar a missão');
    expect(result.current.isLoading).toBe(false);
  });

  it('clears the previous error as soon as a new update starts', async () => {
    const error = new ApiError('Falha ao atualizar a missão');
    updateQuestMock.mockRejectedValueOnce(error);

    const { result } = renderHook(() => useUpdateQuest());

    await act(async () => {
      await result.current.updateQuest(QUEST.id, { status: 'in_progress' });
    });
    expect(result.current.error).toBe(error);

    let resolveUpdate: (quest: Quest) => void = () => {};
    updateQuestMock.mockReturnValueOnce(new Promise(resolve => (resolveUpdate = resolve)));

    act(() => {
      void result.current.updateQuest(QUEST.id, { status: 'in_progress' });
    });

    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);

    await act(async () => resolveUpdate(QUEST));

    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });
});
