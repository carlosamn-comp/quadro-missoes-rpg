import { ApiError } from '@core/http/http-client';
import { updateQuest } from '@data/quests/quests.datasource';
import type { Quest } from '@domain/model/quest.model';
import { useCreateQuest } from '@domain/quests/use-create-quest.use-case';
import { useListQuests } from '@domain/quests/use-list-quests.use-case';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import QuestBoardPage from './quest-board.page';

vi.mock('@domain/quests/use-list-quests.use-case', () => ({
  useListQuests: vi.fn(),
}));

vi.mock('@domain/quests/use-create-quest.use-case', () => ({
  useCreateQuest: vi.fn(),
}));

vi.mock('@data/quests/quests.datasource', () => ({
  updateQuest: vi.fn(),
}));

const useListQuestsMock = vi.mocked(useListQuests);
const useCreateQuestMock = vi.mocked(useCreateQuest);
const updateQuestMock = vi.mocked(updateQuest);

const OPEN_QUEST: Quest = {
  id: 'q_1',
  title: 'Enfrentar o dragão',
  description: 'Derrote a besta',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const STATUS_TRANSITIONS = [
  { status: 'open', label: 'Aceitar missão', nextStatus: 'in_progress', nextColumn: 'Em Jornada' },
  { status: 'in_progress', label: 'Selar a vitória', nextStatus: 'resolved', nextColumn: 'Lendas Concluídas' },
] as const;

const refetch = vi.fn();
const createQuest = vi.fn();

beforeEach(() => {
  refetch.mockReset();
  createQuest.mockReset();
  updateQuestMock.mockReset();
  useListQuestsMock.mockReturnValue({ quests: [OPEN_QUEST], isLoading: false, error: null, refetch });
  useCreateQuestMock.mockReturnValue({ createQuest, isLoading: false, error: null });
});

describe('QuestBoardPage', () => {
  it('shows the loading state while quests are being fetched', () => {
    useListQuestsMock.mockReturnValue({ quests: [], isLoading: true, error: null, refetch });

    render(<QuestBoardPage />);

    expect(screen.queryByText(OPEN_QUEST.title)).not.toBeInTheDocument();
  });

  it('keeps the board on screen while refetching', () => {
    useListQuestsMock.mockReturnValue({ quests: [OPEN_QUEST], isLoading: true, error: null, refetch });

    render(<QuestBoardPage />);

    expect(screen.getByText(OPEN_QUEST.title)).toBeInTheDocument();
  });

  it('shows the error state and retries on demand', async () => {
    const user = userEvent.setup();
    useListQuestsMock.mockReturnValue({
      quests: [],
      isLoading: false,
      error: new ApiError('Falha ao carregar as missões'),
      refetch,
    });

    render(<QuestBoardPage />);

    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao carregar as missões');

    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('lists each quest under its status column', () => {
    render(<QuestBoardPage />);

    expect(screen.getByText(OPEN_QUEST.title)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pergaminhos Novos' })).toBeInTheDocument();
  });

  it.each(STATUS_TRANSITIONS)(
    'persists $status as $nextStatus and refetches the board on success',
    async ({ status, label, nextStatus, nextColumn }) => {
      const user = userEvent.setup();
      const quest = { ...OPEN_QUEST, status };
      const updatedQuest = { ...quest, status: nextStatus };
      useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
      updateQuestMock.mockResolvedValueOnce(updatedQuest);

      const { rerender } = render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: label }));

      await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
      expect(updateQuestMock).toHaveBeenCalledTimes(1);
      expect(updateQuestMock).toHaveBeenCalledWith(quest.id, { status: nextStatus });
      expect(createQuest).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();

      useListQuestsMock.mockReturnValue({ quests: [updatedQuest], isLoading: false, error: null, refetch });
      rerender(<QuestBoardPage />);

      expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);
    },
  );

  it.each(STATUS_TRANSITIONS)(
    'disables "$label" while saving and prevents duplicate updates',
    async ({ status, label, nextStatus }) => {
      const user = userEvent.setup();
      const quest = { ...OPEN_QUEST, status };
      let resolveUpdate: (updated: Quest) => void = () => {};
      useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
      updateQuestMock.mockReturnValueOnce(new Promise(resolve => (resolveUpdate = resolve)));

      render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: label }));

      const button = screen.getByRole('button', { name: label });
      expect(button).toBeDisabled();
      expect(updateQuestMock).toHaveBeenCalledTimes(1);
      expect(refetch).not.toHaveBeenCalled();

      await user.click(button);

      expect(updateQuestMock).toHaveBeenCalledTimes(1);

      await act(async () => resolveUpdate({ ...quest, status: nextStatus }));

      await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
    },
  );

  it.each(STATUS_TRANSITIONS)(
    'shows an alert and keeps the $status quest in place when saving fails',
    async ({ status, label, nextStatus }) => {
      const user = userEvent.setup();
      const quest = { ...OPEN_QUEST, status };
      useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
      updateQuestMock.mockRejectedValueOnce(new ApiError('Não foi possível salvar a missão'));

      render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: label }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar a missão');
      expect(screen.getByRole('button', { name: label })).toBeEnabled();
      expect(updateQuestMock).toHaveBeenCalledTimes(1);
      expect(updateQuestMock).toHaveBeenCalledWith(quest.id, { status: nextStatus });
      expect(refetch).not.toHaveBeenCalled();
    },
  );

  it.each(STATUS_TRANSITIONS)(
    'disables "$label" while refetching and enables it after the refresh finishes',
    async ({ status, label }) => {
      const user = userEvent.setup();
      const quest = { ...OPEN_QUEST, status };
      useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: true, error: null, refetch });

      const { rerender } = render(<QuestBoardPage />);

      const button = screen.getByRole('button', { name: label });
      expect(button).toBeDisabled();

      await user.click(button);

      expect(updateQuestMock).not.toHaveBeenCalled();

      useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
      rerender(<QuestBoardPage />);

      expect(screen.getByRole('button', { name: label })).toBeEnabled();
    },
  );

  it.each(['normal', 'high'] as const)('creates a %s quest and refetches the board on success', async difficulty => {
    const user = userEvent.setup();
    createQuest.mockResolvedValue({
      ...OPEN_QUEST,
      id: 'q_2',
      title: 'Nova missão criada',
      difficulty,
      xpReward: difficulty === 'high' ? 50 : 25,
    });

    render(<QuestBoardPage />);

    await user.click(screen.getByRole('button', { name: 'Nova missão' }));
    await user.type(screen.getByLabelText('Título da missão'), 'Nova missão criada');
    await user.type(screen.getByLabelText('Descrição'), 'Descrição da missão');
    if (difficulty !== 'normal') {
      await user.selectOptions(screen.getByRole('combobox', { name: 'Dificuldade' }), difficulty);
    }
    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));

    expect(createQuest).toHaveBeenCalledWith({
      title: 'Nova missão criada',
      description: 'Descrição da missão',
      difficulty,
    });
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
