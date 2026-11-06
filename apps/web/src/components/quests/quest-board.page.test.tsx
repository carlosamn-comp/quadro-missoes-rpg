import { ApiError } from '@core/http/http-client';
import { deleteQuest, updateQuest } from '@data/quests/quests.datasource';
import type { Quest } from '@domain/model/quest.model';
import { useCreateQuest } from '@domain/quests/use-create-quest.use-case';
import { useListQuests } from '@domain/quests/use-list-quests.use-case';
import { act, render, screen, waitFor, within } from '@testing-library/react';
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
  listQuests: vi.fn(),
  deleteQuest: vi.fn(),
  updateQuest: vi.fn(),
}));

const useListQuestsMock = vi.mocked(useListQuests);
const useCreateQuestMock = vi.mocked(useCreateQuest);
const updateQuestMock = vi.mocked(updateQuest);
const deleteQuestMock = vi.mocked(deleteQuest);

const OPEN_QUEST: Quest = {
  id: 'q_1',
  title: 'Enfrentar o dragão',
  description: 'Derrote a besta',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const RESOLVED_QUEST: Quest = {
  ...OPEN_QUEST,
  id: 'q_2',
  title: 'Explorar a floresta',
  description: 'Encontre o caminho seguro',
  status: 'resolved',
  difficulty: 'high',
  xpReward: 50,
};

const STATUS_TRANSITIONS = [
  {
    status: 'open',
    column: 'Pergaminhos Novos',
    label: 'Aceitar missão',
    nextStatus: 'in_progress',
    nextColumn: 'Em Jornada',
  },
  {
    status: 'in_progress',
    column: 'Em Jornada',
    label: 'Selar a vitória',
    nextStatus: 'resolved',
    nextColumn: 'Lendas Concluídas',
  },
] as const;

const refetch = vi.fn<() => Promise<boolean>>();
const createQuest = vi.fn();

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function getCard(quest: Quest) {
  return within(screen.getByRole('heading', { name: quest.title }).closest('article')!);
}

function getColumnQuestTitles(title: string) {
  const column = screen.getByRole('heading', { name: title }).closest('section')!;
  return within(column)
    .getAllByRole('article')
    .map(card => within(card).getByRole('heading', { level: 3 }).textContent);
}

beforeEach(() => {
  refetch.mockReset();
  refetch.mockImplementation(() => new Promise(() => {}));
  createQuest.mockReset();
  updateQuestMock.mockReset();
  deleteQuestMock.mockReset();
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

  describe('quest sorting', () => {
    const columns = [
      { status: 'open', title: 'Pergaminhos Novos' },
      { status: 'in_progress', title: 'Em Jornada' },
      { status: 'resolved', title: 'Lendas Concluídas' },
    ] as const;
    const rewards = [
      { difficulty: 'high', xpReward: 50, createdAt: '2026-01-04T00:00:00.000Z' },
      { difficulty: 'normal', xpReward: 25, createdAt: '2026-01-03T00:00:00.000Z' },
      { difficulty: 'easy', xpReward: 10, createdAt: '2026-01-02T00:00:00.000Z' },
      { difficulty: 'high', xpReward: 50, createdAt: '2026-01-01T00:00:00.000Z' },
    ] as const;
    const quests: Quest[] = columns.flatMap(column =>
      rewards.map((reward, index) => ({
        ...OPEN_QUEST,
        ...reward,
        id: `${column.status}_${index}`,
        title: `${column.title}: missão ${index + 1}`,
        status: column.status,
      })),
    );

    it('defaults to the current order with an accessible keyboard-focusable sort control', async () => {
      const user = userEvent.setup();
      render(<QuestBoardPage />);

      expect(screen.queryByRole('combobox', { name: 'Ordenar por' })).toBeInTheDocument();
      const select = screen.getByLabelText('Ordenar por');
      expect(select).toHaveDisplayValue('Mais recentes');
      expect(
        within(select)
          .getAllByRole('option')
          .map(option => option.textContent),
      ).toEqual(['Mais recentes', 'XP crescente', 'XP decrescente']);

      await user.tab();
      expect(screen.getByRole('button', { name: 'Tema escuro' })).toHaveFocus();
      await user.tab();
      await user.tab();

      expect(select).toHaveFocus();
      expect(getColumnQuestTitles('Pergaminhos Novos')).toEqual([OPEN_QUEST.title]);
    });

    it.each([
      { label: 'XP crescente', expectedIndices: [2, 1, 0, 3] },
      { label: 'XP decrescente', expectedIndices: [0, 3, 1, 2] },
    ])(
      'sorts each column by $label and restores the current order without changing progress',
      async ({ label, expectedIndices }) => {
        const user = userEvent.setup();
        useListQuestsMock.mockReturnValue({ quests, isLoading: false, error: null, refetch });
        render(<QuestBoardPage />);
        const select = screen.getByRole('combobox', { name: 'Ordenar por' });

        for (const column of columns) {
          expect(getColumnQuestTitles(column.title)).toEqual(
            quests.filter(quest => quest.status === column.status).map(quest => quest.title),
          );
        }
        expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '35');

        await user.selectOptions(select, label);

        for (const column of columns) {
          const columnQuests = quests.filter(quest => quest.status === column.status);
          expect(getColumnQuestTitles(column.title)).toEqual(expectedIndices.map(index => columnQuests[index].title));
        }
        expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
        expect(screen.getByText('35 / 100 XP')).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '35');
        expect(screen.getByRole('status')).toBeEmptyDOMElement();

        await user.selectOptions(select, 'Mais recentes');

        for (const column of columns) {
          expect(getColumnQuestTitles(column.title)).toEqual(
            quests.filter(quest => quest.status === column.status).map(quest => quest.title),
          );
        }
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '35');
        expect(refetch).not.toHaveBeenCalled();
        expect(updateQuestMock).not.toHaveBeenCalled();
      },
    );

    it('keeps the selected order and re-sorts new and edited quests after a refresh', async () => {
      const user = userEvent.setup();
      useListQuestsMock.mockReturnValue({ quests, isLoading: false, error: null, refetch });
      const { rerender } = render(<QuestBoardPage />);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar por' }), 'XP crescente');
      const newQuest: Quest = { ...OPEN_QUEST, id: 'new', title: 'Nova missão', difficulty: 'easy', xpReward: 10 };
      const updatedQuest: Quest = { ...quests[2], difficulty: 'high', xpReward: 50 };

      useListQuestsMock.mockReturnValue({
        quests: [newQuest, ...quests.map(quest => (quest.id === updatedQuest.id ? updatedQuest : quest))],
        isLoading: false,
        error: null,
        refetch,
      });
      rerender(<QuestBoardPage />);

      expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveDisplayValue('XP crescente');
      expect(getColumnQuestTitles('Pergaminhos Novos')).toEqual([
        newQuest.title,
        quests[1].title,
        quests[0].title,
        updatedQuest.title,
        quests[3].title,
      ]);
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '35');
    });

    it('places an optimistically advanced quest in sorted order in its destination column', async () => {
      const user = userEvent.setup();
      const movingQuest: Quest = {
        ...OPEN_QUEST,
        id: 'moving',
        title: 'Missão em avanço',
        status: 'in_progress',
        createdAt: '2026-01-06T00:00:00.000Z',
      };
      useListQuestsMock.mockReturnValue({ quests: [...quests, movingQuest], isLoading: false, error: null, refetch });
      updateQuestMock.mockReturnValueOnce(new Promise(() => {}));
      render(<QuestBoardPage />);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar por' }), 'XP decrescente');

      await user.click(getCard(movingQuest).getByRole('button', { name: 'Selar a vitória' }));

      const resolvedQuests = quests.filter(quest => quest.status === 'resolved');
      expect(getColumnQuestTitles('Lendas Concluídas')).toEqual([
        resolvedQuests[0].title,
        resolvedQuests[3].title,
        movingQuest.title,
        resolvedQuests[1].title,
        resolvedQuests[2].title,
      ]);
      expect(getColumnQuestTitles('Em Jornada')).not.toContain(movingQuest.title);
      expect(updateQuestMock).toHaveBeenCalledWith(movingQuest.id, { status: 'resolved' });
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
      expect(refetch).not.toHaveBeenCalled();
    });
  });

  describe('difficulty filtering', () => {
    const columns = [
      { status: 'open', title: 'Pergaminhos Novos' },
      { status: 'in_progress', title: 'Em Jornada' },
      { status: 'resolved', title: 'Lendas Concluídas' },
    ] as const;
    const rewards = [
      { difficulty: 'high', xpReward: 50, createdAt: '2026-01-04T00:00:00.000Z' },
      { difficulty: 'normal', xpReward: 25, createdAt: '2026-01-03T00:00:00.000Z' },
      { difficulty: 'easy', xpReward: 10, createdAt: '2026-01-02T00:00:00.000Z' },
      { difficulty: 'high', xpReward: 50, createdAt: '2026-01-01T00:00:00.000Z' },
    ] as const;
    const quests: Quest[] = columns.flatMap(column =>
      rewards.map((reward, index) => ({
        ...OPEN_QUEST,
        ...reward,
        id: `filter_${column.status}_${index}`,
        title: `${column.title}: filtro ${index + 1}`,
        status: column.status,
      })),
    );

    beforeEach(() => {
      useListQuestsMock.mockReturnValue({ quests, isLoading: false, error: null, refetch });
    });

    it('selects all difficulties by default and toggles a labeled button with the keyboard', async () => {
      const user = userEvent.setup();
      render(<QuestBoardPage />);
      const group = within(screen.getByRole('group', { name: 'Dificuldade' }));
      const buttons = group.getAllByRole('button');

      expect(buttons.map(button => button.textContent)).toEqual(['Fácil', 'Normal', 'Difícil']);
      for (const button of buttons) {
        expect(button).toHaveAttribute('aria-pressed', 'true');
        expect(button).toHaveAttribute('type', 'button');
      }
      for (const column of columns) {
        expect(getColumnQuestTitles(column.title)).toEqual(
          quests.filter(quest => quest.status === column.status).map(quest => quest.title),
        );
      }

      await user.tab();
      await user.tab();
      await user.tab();
      const easyButton = group.getByRole('button', { name: 'Fácil' });
      await user.tab();
      expect(easyButton).toHaveFocus();

      await user.keyboard(' ');
      expect(easyButton).toHaveAttribute('aria-pressed', 'false');
      await user.keyboard('{Enter}');
      expect(easyButton).toHaveAttribute('aria-pressed', 'true');
    });

    it('filters quests by one difficulty in every column', async () => {
      const user = userEvent.setup();
      render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: 'Normal' }));
      await user.click(screen.getByRole('button', { name: 'Difícil' }));

      expect(screen.getByRole('button', { name: 'Fácil' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Normal' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: 'Difícil' })).toHaveAttribute('aria-pressed', 'false');
      for (const column of columns) {
        const easyQuest = quests.find(quest => quest.status === column.status && quest.difficulty === 'easy')!;
        expect(getColumnQuestTitles(column.title)).toEqual([easyQuest.title]);
      }
    });

    it('combines two selected difficulties and restores all quests when re-enabled', async () => {
      const user = userEvent.setup();
      render(<QuestBoardPage />);
      const highButton = screen.getByRole('button', { name: 'Difícil' });

      await user.click(highButton);

      for (const column of columns) {
        expect(getColumnQuestTitles(column.title)).toEqual(
          quests
            .filter(quest => quest.status === column.status && quest.difficulty !== 'high')
            .map(quest => quest.title),
        );
      }

      await user.click(highButton);

      for (const column of columns) {
        expect(getColumnQuestTitles(column.title)).toEqual(
          quests.filter(quest => quest.status === column.status).map(quest => quest.title),
        );
      }
    });

    it('keeps player XP and level unchanged when filtering without making requests', async () => {
      const user = userEvent.setup();
      render(<QuestBoardPage />);
      expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
      expect(screen.getByText('35 / 100 XP')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Difícil' }));
      await user.click(screen.getByRole('button', { name: 'Normal' }));

      expect(getColumnQuestTitles('Lendas Concluídas')).toEqual([quests[10].title]);
      expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
      expect(screen.getByText('35 / 100 XP')).toBeInTheDocument();
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar).toHaveAttribute('aria-valuenow', '35');
      expect(progressbar.firstElementChild).toHaveStyle({ width: '35%' });
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      expect(refetch).not.toHaveBeenCalled();
      expect(updateQuestMock).not.toHaveBeenCalled();
      expect(deleteQuestMock).not.toHaveBeenCalled();
      expect(createQuest).not.toHaveBeenCalled();
    });

    it.each([
      { label: 'XP crescente', filteredIndices: [2, 0, 3], allIndices: [2, 1, 0, 3] },
      { label: 'XP decrescente', filteredIndices: [0, 3, 2], allIndices: [0, 3, 1, 2] },
    ])('combines difficulty filtering with $label sorting', async ({ label, filteredIndices, allIndices }) => {
      const user = userEvent.setup();
      render(<QuestBoardPage />);
      const normalButton = screen.getByRole('button', { name: 'Normal' });

      await user.click(normalButton);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar por' }), label);

      for (const column of columns) {
        const columnQuests = quests.filter(quest => quest.status === column.status);
        expect(getColumnQuestTitles(column.title)).toEqual(filteredIndices.map(index => columnQuests[index].title));
      }

      await user.click(normalButton);

      expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveDisplayValue(label);
      for (const column of columns) {
        const columnQuests = quests.filter(quest => quest.status === column.status);
        expect(getColumnQuestTitles(column.title)).toEqual(allIndices.map(index => columnQuests[index].title));
      }
      expect(refetch).not.toHaveBeenCalled();
    });

    it('keeps all columns visible with empty messages when no difficulty is selected', async () => {
      const user = userEvent.setup();
      render(<QuestBoardPage />);

      for (const label of ['Fácil', 'Normal', 'Difícil']) {
        await user.click(screen.getByRole('button', { name: label }));
      }

      for (const column of columns) {
        const section = screen.getByRole('heading', { name: column.title }).closest('section')!;
        expect(within(section).queryAllByRole('article')).toHaveLength(0);
        expect(within(section).getByText('Nenhum pergaminho aqui.')).toBeInTheDocument();
        expect(within(section).getByText('0')).toBeInTheDocument();
      }
      for (const button of within(screen.getByRole('group', { name: 'Dificuldade' })).getAllByRole('button')) {
        expect(button).toHaveAttribute('aria-pressed', 'false');
      }
      expect(screen.getByText('35 / 100 XP')).toBeInTheDocument();
      expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
    });

    it('keeps the selected difficulties and sorting when new and edited quests are refreshed', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<QuestBoardPage />);
      await user.click(screen.getByRole('button', { name: 'Normal' }));
      await user.click(screen.getByRole('button', { name: 'Difícil' }));
      await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar por' }), 'XP decrescente');
      const updatedQuest: Quest = { ...quests[1], difficulty: 'easy', xpReward: 10 };
      const newQuest: Quest = { ...OPEN_QUEST, id: 'new', title: 'Nova missão', difficulty: 'high', xpReward: 50 };

      useListQuestsMock.mockReturnValue({
        quests: [newQuest, ...quests.map(quest => (quest.id === updatedQuest.id ? updatedQuest : quest))],
        isLoading: false,
        error: null,
        refetch,
      });
      rerender(<QuestBoardPage />);

      expect(screen.getByRole('button', { name: 'Fácil' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Normal' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: 'Difícil' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveDisplayValue('XP decrescente');
      expect(getColumnQuestTitles('Pergaminhos Novos')).toEqual([updatedQuest.title, quests[2].title]);
      expect(screen.queryByRole('heading', { name: newQuest.title })).not.toBeInTheDocument();
      expect(refetch).not.toHaveBeenCalled();
    });
  });

  describe('player progress', () => {
    it.each(['success', 'retry'] as const)('does not celebrate the first successful quest load after %s', outcome => {
      useListQuestsMock.mockReturnValue({ quests: [], isLoading: true, error: null, refetch });
      const { rerender } = render(<QuestBoardPage />);
      expect(screen.getByRole('status')).toBeEmptyDOMElement();

      if (outcome === 'retry') {
        useListQuestsMock.mockReturnValue({
          quests: [],
          isLoading: false,
          error: new ApiError('Falha ao carregar as missões'),
          refetch,
        });
        rerender(<QuestBoardPage />);
        expect(screen.getByRole('status')).toBeEmptyDOMElement();

        useListQuestsMock.mockReturnValue({ quests: [], isLoading: true, error: null, refetch });
        rerender(<QuestBoardPage />);
      }

      useListQuestsMock.mockReturnValue({
        quests: [RESOLVED_QUEST, { ...RESOLVED_QUEST, id: 'resolved_2' }],
        isLoading: false,
        error: null,
        refetch,
      });
      rerender(<QuestBoardPage />);

      expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('shows the progress earned from loaded resolved quests', () => {
      useListQuestsMock.mockReturnValue({
        quests: [
          OPEN_QUEST,
          { ...OPEN_QUEST, id: 'in_progress', status: 'in_progress' },
          RESOLVED_QUEST,
          { ...RESOLVED_QUEST, id: 'resolved_2' },
          { ...OPEN_QUEST, id: 'resolved_3', status: 'resolved' },
        ],
        isLoading: false,
        error: null,
        refetch,
      });

      render(<QuestBoardPage />);

      expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
      expect(screen.getByText('25 / 100 XP')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it.each(['success', 'failure'] as const)(
      'updates XP and level before the server responds with %s',
      async outcome => {
        const user = userEvent.setup();
        const completedQuest: Quest = { ...OPEN_QUEST, id: 'completed', status: 'resolved' };
        const quest: Quest = {
          ...RESOLVED_QUEST,
          id: 'in_progress',
          title: 'Conquistar a montanha',
          status: 'in_progress',
        };
        const updatedQuest: Quest = { ...quest, status: 'resolved' };
        useListQuestsMock.mockReturnValue({
          quests: [RESOLVED_QUEST, completedQuest, quest],
          isLoading: false,
          error: null,
          refetch,
        });
        const request = deferred<Quest>();
        updateQuestMock.mockReturnValueOnce(request.promise);

        const { rerender } = render(<QuestBoardPage />);

        expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
        expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
        expect(screen.getByRole('status')).toBeEmptyDOMElement();

        await user.click(screen.getByRole('button', { name: 'Selar a vitória' }));

        expect(updateQuestMock).toHaveBeenCalledWith(quest.id, { status: 'resolved' });
        expect(refetch).not.toHaveBeenCalled();
        expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Subiu para o nível 2: Aventureiro!');
        expect(screen.getByText('25 / 100 XP')).toBeInTheDocument();
        const progressbar = screen.getByRole('progressbar');
        expect(progressbar).toHaveAttribute('aria-valuenow', '25');
        expect(progressbar.firstElementChild).toHaveStyle({ width: '25%' });

        if (outcome === 'failure') {
          await act(async () => request.reject(new ApiError('Não foi possível salvar a missão')));

          expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar a missão');
          expect(screen.getByText(quest.title).closest('section')).toHaveTextContent('Em Jornada');
          expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
          expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
          expect(progressbar).toHaveAttribute('aria-valuenow', '75');
          expect(progressbar.firstElementChild).toHaveStyle({ width: '75%' });
          expect(screen.getByRole('status')).toBeEmptyDOMElement();
          expect(refetch).not.toHaveBeenCalled();
          return;
        }

        await act(async () => request.resolve(updatedQuest));
        expect(refetch).toHaveBeenCalledTimes(1);
        expect(screen.getByText('25 / 100 XP')).toBeInTheDocument();

        useListQuestsMock.mockReturnValue({
          quests: [RESOLVED_QUEST, completedQuest, updatedQuest],
          isLoading: false,
          error: null,
          refetch,
        });
        rerender(<QuestBoardPage />);

        expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
        expect(screen.getByText('25 / 100 XP')).toBeInTheDocument();
        expect(progressbar).toHaveAttribute('aria-valuenow', '25');
        expect(progressbar.firstElementChild).toHaveStyle({ width: '25%' });
      },
    );
  });

  describe('quest removal', () => {
    it.each(['cancel', 'escape', 'close'] as const)(
      'identifies the selected quest and makes no request when dismissed with %s',
      async action => {
        const user = userEvent.setup();
        render(<QuestBoardPage />);

        await user.click(screen.getByRole('button', { name: `Remover missão: ${OPEN_QUEST.title}` }));

        expect(screen.getByRole('dialog', { name: 'Remover missão' })).toHaveTextContent(OPEN_QUEST.title);
        expect(deleteQuestMock).not.toHaveBeenCalled();

        if (action === 'escape') {
          await user.keyboard('{Escape}');
        } else {
          await user.click(screen.getByRole('button', { name: action === 'cancel' ? 'Cancelar' : 'Fechar' }));
        }

        expect(screen.queryByRole('dialog', { name: 'Remover missão' })).not.toBeInTheDocument();
        expect(screen.getByText(OPEN_QUEST.title)).toBeInTheDocument();
        expect(deleteQuestMock).not.toHaveBeenCalled();
        expect(refetch).not.toHaveBeenCalled();
      },
    );

    it('prevents duplicate deletions and keeps the confirmation open until the request finishes', async () => {
      const user = userEvent.setup();
      let resolveDelete: (quest: Quest) => void = () => {};
      deleteQuestMock.mockReturnValueOnce(new Promise(resolve => (resolveDelete = resolve)));
      const { rerender } = render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: `Remover missão: ${OPEN_QUEST.title}` }));
      const submitButton = screen.getByRole('button', { name: 'Remover missão' });
      await user.click(submitButton);

      expect(submitButton).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
      expect(deleteQuestMock).toHaveBeenCalledTimes(1);
      expect(deleteQuestMock).toHaveBeenCalledWith(OPEN_QUEST.id);
      expect(refetch).not.toHaveBeenCalled();

      await user.click(submitButton);
      await user.keyboard('{Escape}');

      expect(deleteQuestMock).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('dialog', { name: 'Remover missão' })).toBeInTheDocument();

      await act(async () => resolveDelete(OPEN_QUEST));

      await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
      expect(screen.queryByRole('dialog', { name: 'Remover missão' })).not.toBeInTheDocument();
      expect(screen.queryByText(OPEN_QUEST.title)).not.toBeInTheDocument();

      useListQuestsMock.mockReturnValue({ quests: [OPEN_QUEST], isLoading: true, error: null, refetch });
      rerender(<QuestBoardPage />);
      expect(screen.getByRole('heading', { name: 'Pergaminhos Novos' })).toBeInTheDocument();
      expect(screen.queryByText(OPEN_QUEST.title)).not.toBeInTheDocument();

      useListQuestsMock.mockReturnValue({ quests: [], isLoading: false, error: null, refetch });
      rerender(<QuestBoardPage />);

      expect(screen.queryByText(OPEN_QUEST.title)).not.toBeInTheDocument();
      expect(updateQuestMock).not.toHaveBeenCalled();
      expect(createQuest).not.toHaveBeenCalled();
    });

    it.each(['success', 'failure'] as const)(
      'keeps a removed quest hidden and other cards interactive through a refresh %s',
      async outcome => {
        const user = userEvent.setup();
        const quest: Quest = { ...OPEN_QUEST, status: 'in_progress' };
        const otherQuest = { ...OPEN_QUEST, id: 'other', title: 'Missão disponível' };
        const quests = [quest, otherQuest, RESOLVED_QUEST];
        const refresh = deferred<boolean>();
        refetch.mockReturnValueOnce(refresh.promise);
        deleteQuestMock.mockResolvedValueOnce(quest);
        updateQuestMock.mockReturnValueOnce(new Promise(() => {}));
        useListQuestsMock.mockReturnValue({ quests, isLoading: false, error: null, refetch });
        const { rerender } = render(<QuestBoardPage />);

        await user.click(screen.getByRole('button', { name: `Remover missão: ${quest.title}` }));
        await user.click(screen.getByRole('button', { name: 'Remover missão' }));

        expect(refetch).toHaveBeenCalledTimes(1);
        expect(screen.queryByText(quest.title)).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Selar a vitória' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: `Editar missão: ${quest.title}` })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: `Remover missão: ${quest.title}` })).not.toBeInTheDocument();
        expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
        expect(updateQuestMock).not.toHaveBeenCalled();

        useListQuestsMock.mockReturnValue({ quests, isLoading: true, error: null, refetch });
        rerender(<QuestBoardPage />);
        await user.click(getCard(otherQuest).getByRole('button', { name: 'Aceitar missão' }));

        expect(updateQuestMock).toHaveBeenCalledTimes(1);
        expect(updateQuestMock).toHaveBeenCalledWith(otherQuest.id, { status: 'in_progress' });
        expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();

        // Even a stale successful response must not bring a confirmed deletion back.
        useListQuestsMock.mockReturnValue({
          quests: [...quests],
          isLoading: false,
          error: outcome === 'failure' ? new ApiError('Falha ao carregar as missões') : null,
          refetch,
        });
        rerender(<QuestBoardPage />);
        await act(async () => refresh.resolve(outcome === 'success'));

        expect(screen.queryByText(quest.title)).not.toBeInTheDocument();
        expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
        expect(updateQuestMock).toHaveBeenCalledTimes(1);
        if (outcome === 'failure') {
          expect(screen.getByRole('alert')).toHaveTextContent('Falha ao carregar as missões');
          await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
          expect(refetch).toHaveBeenCalledTimes(2);
          expect(deleteQuestMock).toHaveBeenCalledTimes(1);
        }
      },
    );

    it.each([
      { totalXp: 75, initialLevel: 1, initialTitle: 'Recruta', initialLevelXp: 75, remainingLevelXp: 25 },
      { totalXp: 125, initialLevel: 2, initialTitle: 'Aventureiro', initialLevelXp: 25, remainingLevelXp: 75 },
    ])(
      'recalculates player XP and level immediately after deleting a resolved quest from $totalXp total XP',
      async ({ totalXp, initialLevel, initialTitle, initialLevelXp, remainingLevelXp }) => {
        const user = userEvent.setup();
        const remainingQuests: Quest[] = [
          { ...OPEN_QUEST, id: 'remaining', title: 'Missão mantida', status: 'resolved' },
        ];
        if (totalXp === 125) {
          remainingQuests.push({ ...RESOLVED_QUEST, id: 'another', title: 'Outra missão mantida' });
        }
        useListQuestsMock.mockReturnValue({
          quests: [...remainingQuests, RESOLVED_QUEST],
          isLoading: false,
          error: null,
          refetch,
        });
        deleteQuestMock.mockResolvedValueOnce(RESOLVED_QUEST);
        const { rerender } = render(<QuestBoardPage />);

        expect(screen.getByText(`${initialTitle} da Guilda Taqtile · Nível ${initialLevel}`)).toBeInTheDocument();
        expect(screen.getByText(`${initialLevelXp} / 100 XP`)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: `Remover missão: ${RESOLVED_QUEST.title}` }));
        await user.click(screen.getByRole('button', { name: 'Remover missão' }));

        await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
        expect(deleteQuestMock).toHaveBeenCalledTimes(1);
        expect(deleteQuestMock).toHaveBeenCalledWith(RESOLVED_QUEST.id);
        expect(screen.queryByRole('dialog', { name: 'Remover missão' })).not.toBeInTheDocument();
        expect(screen.queryByText(RESOLVED_QUEST.title)).not.toBeInTheDocument();
        expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
        expect(screen.getByText(`${remainingLevelXp} / 100 XP`)).toBeInTheDocument();
        expect(screen.getByRole('status')).toBeEmptyDOMElement();

        useListQuestsMock.mockReturnValue({ quests: remainingQuests, isLoading: false, error: null, refetch });
        rerender(<QuestBoardPage />);

        expect(screen.queryByText(RESOLVED_QUEST.title)).not.toBeInTheDocument();
        expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
        expect(screen.getByText(`${remainingLevelXp} / 100 XP`)).toBeInTheDocument();
        const progressbar = screen.getByRole('progressbar');
        expect(progressbar).toHaveAttribute('aria-valuenow', String(remainingLevelXp));
        expect(progressbar.firstElementChild).toHaveStyle({ width: `${remainingLevelXp}%` });
      },
    );

    it.each(['open', 'in_progress'] as const)('keeps player XP unchanged after deleting an %s quest', async status => {
      const user = userEvent.setup();
      const quest = { ...OPEN_QUEST, status };
      useListQuestsMock.mockReturnValue({ quests: [quest, RESOLVED_QUEST], isLoading: false, error: null, refetch });
      deleteQuestMock.mockResolvedValueOnce(quest);
      const { rerender } = render(<QuestBoardPage />);

      expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: `Remover missão: ${quest.title}` }));
      await user.click(screen.getByRole('button', { name: 'Remover missão' }));
      await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));

      useListQuestsMock.mockReturnValue({ quests: [RESOLVED_QUEST], isLoading: false, error: null, refetch });
      rerender(<QuestBoardPage />);

      expect(screen.queryByText(quest.title)).not.toBeInTheDocument();
      expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
      expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    });

    it('keeps the quest, XP and confirmation on failure and allows retrying', async () => {
      const user = userEvent.setup();
      useListQuestsMock.mockReturnValue({ quests: [RESOLVED_QUEST], isLoading: false, error: null, refetch });
      deleteQuestMock.mockRejectedValueOnce(new ApiError('Não foi possível remover a missão'));
      render(<QuestBoardPage />);
      const questTitle = screen.getByText(RESOLVED_QUEST.title);
      const progressbar = screen.getByRole('progressbar');

      await user.click(screen.getByRole('button', { name: `Remover missão: ${RESOLVED_QUEST.title}` }));
      await user.click(screen.getByRole('button', { name: 'Remover missão' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível remover a missão');
      expect(screen.getByRole('dialog', { name: 'Remover missão' })).toBeInTheDocument();
      expect(questTitle).toBeInTheDocument();
      expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
      expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
      expect(progressbar).toHaveAttribute('aria-valuenow', '50');
      expect(screen.getByRole('button', { name: 'Remover missão' })).toBeEnabled();
      expect(refetch).not.toHaveBeenCalled();

      deleteQuestMock.mockResolvedValueOnce(RESOLVED_QUEST);
      await user.click(screen.getByRole('button', { name: 'Remover missão' }));

      await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
      expect(deleteQuestMock).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('dialog', { name: 'Remover missão' })).not.toBeInTheDocument();
    });
  });

  describe('quest editing', () => {
    it('opens the selected quest for editing with its current values', async () => {
      const user = userEvent.setup();
      useListQuestsMock.mockReturnValue({
        quests: [OPEN_QUEST, RESOLVED_QUEST],
        isLoading: false,
        error: null,
        refetch,
      });

      render(<QuestBoardPage />);

      expect(screen.queryByRole('dialog', { name: 'Editar missão' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: `Editar missão: ${RESOLVED_QUEST.title}` }));

      expect(screen.getByRole('dialog', { name: 'Editar missão' })).toBeInTheDocument();
      expect(screen.getByLabelText('Título da missão')).toHaveValue(RESOLVED_QUEST.title);
      expect(screen.getByLabelText('Descrição')).toHaveValue(RESOLVED_QUEST.description);
      expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toHaveValue('high');
      const statusSelect = screen.getByRole('combobox', { name: 'Status' });
      expect(statusSelect).toHaveValue('resolved');
      expect(
        within(statusSelect)
          .getAllByRole('option')
          .map(option => ({ value: (option as HTMLOptionElement).value, label: option.textContent })),
      ).toEqual([
        { value: 'open', label: 'Pergaminhos Novos' },
        { value: 'in_progress', label: 'Em Jornada' },
        { value: 'resolved', label: 'Lendas Concluídas' },
      ]);
      expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();

      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog', { name: 'Editar missão' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: `Editar missão: ${OPEN_QUEST.title}` }));

      expect(screen.getByLabelText('Título da missão')).toHaveValue(OPEN_QUEST.title);
      expect(screen.getByLabelText('Descrição')).toHaveValue(OPEN_QUEST.description);
      expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toHaveValue('normal');
      expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('open');
      expect(updateQuestMock).not.toHaveBeenCalled();
      expect(refetch).not.toHaveBeenCalled();
    });

    it.each([
      { status: 'open', column: 'Pergaminhos Novos' },
      { status: 'in_progress', column: 'Em Jornada' },
    ] as const)(
      'reopens a resolved quest as $status and reduces player XP after refreshing',
      async ({ status, column }) => {
        const user = userEvent.setup();
        const remainingQuest: Quest = {
          ...OPEN_QUEST,
          id: 'remaining',
          title: 'Missão mantida',
          status: 'resolved',
        };
        const updatedQuest: Quest = { ...RESOLVED_QUEST, status };
        const request = deferred<Quest>();
        updateQuestMock.mockReturnValueOnce(request.promise);
        useListQuestsMock.mockReturnValue({
          quests: [RESOLVED_QUEST, remainingQuest],
          isLoading: false,
          error: null,
          refetch,
        });
        const { rerender } = render(<QuestBoardPage />);

        expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
        const questHeading = screen.getByRole('heading', { name: RESOLVED_QUEST.title });
        await user.click(screen.getByRole('button', { name: `Editar missão: ${RESOLVED_QUEST.title}` }));
        expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('resolved');
        await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), status);
        await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

        expect(updateQuestMock).toHaveBeenCalledTimes(1);
        expect(updateQuestMock).toHaveBeenCalledWith(RESOLVED_QUEST.id, { status });
        expect(screen.getByRole('dialog', { name: 'Editar missão' })).toBeInTheDocument();
        expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
        expect(questHeading.closest('section')).toHaveTextContent('Lendas Concluídas');
        expect(refetch).not.toHaveBeenCalled();

        await act(async () => request.resolve(updatedQuest));

        expect(screen.queryByRole('dialog', { name: 'Editar missão' })).not.toBeInTheDocument();
        expect(refetch).toHaveBeenCalledTimes(1);

        useListQuestsMock.mockReturnValue({
          quests: [updatedQuest, remainingQuest],
          isLoading: false,
          error: null,
          refetch,
        });
        rerender(<QuestBoardPage />);

        expect(screen.getByRole('heading', { name: RESOLVED_QUEST.title }).closest('section')).toHaveTextContent(
          column,
        );
        expect(getColumnQuestTitles('Lendas Concluídas')).toEqual([remainingQuest.title]);
        expect(screen.getByText('25 / 100 XP')).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
        expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
      },
    );

    it('saves quest changes, closes the modal and refetches the board', async () => {
      const user = userEvent.setup();
      const input = {
        title: 'Patrulhar a floresta',
        description: 'Proteja os viajantes',
        difficulty: 'easy' as const,
        status: 'in_progress' as const,
      };
      let resolveUpdate: (updated: Quest) => void = () => {};
      useListQuestsMock.mockReturnValue({
        quests: [OPEN_QUEST, RESOLVED_QUEST],
        isLoading: false,
        error: null,
        refetch,
      });
      updateQuestMock.mockReturnValueOnce(new Promise(resolve => (resolveUpdate = resolve)));

      render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: `Editar missão: ${RESOLVED_QUEST.title}` }));
      await user.clear(screen.getByLabelText('Título da missão'));
      await user.type(screen.getByLabelText('Título da missão'), `  ${input.title}  `);
      await user.clear(screen.getByLabelText('Descrição'));
      await user.type(screen.getByLabelText('Descrição'), `  ${input.description}  `);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Dificuldade' }), input.difficulty);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), input.status);

      const submitButton = screen.getByRole('button', { name: 'Salvar alterações' });
      await user.click(submitButton);

      expect(submitButton).toBeDisabled();
      expect(screen.getByRole('dialog', { name: 'Editar missão' })).toBeInTheDocument();
      expect(updateQuestMock).toHaveBeenCalledTimes(1);
      expect(updateQuestMock).toHaveBeenCalledWith(RESOLVED_QUEST.id, input);
      expect(refetch).not.toHaveBeenCalled();

      await user.click(submitButton);

      expect(updateQuestMock).toHaveBeenCalledTimes(1);

      await act(async () => resolveUpdate({ ...RESOLVED_QUEST, ...input, xpReward: 10 }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Editar missão' })).not.toBeInTheDocument();
      });
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(createQuest).not.toHaveBeenCalled();
    });

    it('sends only the changed title when the other quest fields are untouched', async () => {
      const user = userEvent.setup();
      const title = 'Missão revisada';
      updateQuestMock.mockResolvedValueOnce({ ...OPEN_QUEST, title });
      render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: `Editar missão: ${OPEN_QUEST.title}` }));
      await user.clear(screen.getByLabelText('Título da missão'));
      await user.type(screen.getByLabelText('Título da missão'), `  ${title}  `);
      await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      expect(updateQuestMock).toHaveBeenCalledTimes(1);
      expect(updateQuestMock).toHaveBeenCalledWith(OPEN_QUEST.id, { title });
      expect(screen.queryByRole('dialog', { name: 'Editar missão' })).not.toBeInTheDocument();
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('closes without a PATCH or refresh when quest values are unchanged after trimming', async () => {
      const user = userEvent.setup();
      updateQuestMock.mockResolvedValueOnce(OPEN_QUEST);
      render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: `Editar missão: ${OPEN_QUEST.title}` }));
      await user.clear(screen.getByLabelText('Título da missão'));
      await user.type(screen.getByLabelText('Título da missão'), `  ${OPEN_QUEST.title}  `);
      await user.clear(screen.getByLabelText('Descrição'));
      await user.type(screen.getByLabelText('Descrição'), `  ${OPEN_QUEST.description}  `);
      await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      expect(updateQuestMock).not.toHaveBeenCalled();
      expect(refetch).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog', { name: 'Editar missão' })).not.toBeInTheDocument();
    });

    it('shows an alert and keeps the edit modal open when saving fails', async () => {
      const user = userEvent.setup();
      const title = 'Missão revisada';
      useListQuestsMock.mockReturnValue({ quests: [RESOLVED_QUEST], isLoading: false, error: null, refetch });
      updateQuestMock.mockRejectedValueOnce(new ApiError('Não foi possível salvar as alterações'));

      render(<QuestBoardPage />);
      const questHeading = screen.getByRole('heading', { name: RESOLVED_QUEST.title });
      const progressbar = screen.getByRole('progressbar');

      await user.click(screen.getByRole('button', { name: `Editar missão: ${RESOLVED_QUEST.title}` }));
      await user.clear(screen.getByLabelText('Título da missão'));
      await user.type(screen.getByLabelText('Título da missão'), title);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'open');
      await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar as alterações');
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(screen.getByRole('dialog', { name: 'Editar missão' })).toBeInTheDocument();
      expect(screen.getByLabelText('Título da missão')).toHaveValue(title);
      expect(screen.getByLabelText('Descrição')).toHaveValue(RESOLVED_QUEST.description);
      expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toHaveValue('high');
      expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('open');
      expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
      expect(updateQuestMock).toHaveBeenCalledTimes(1);
      expect(updateQuestMock).toHaveBeenCalledWith(RESOLVED_QUEST.id, { title, status: 'open' });
      expect(questHeading.closest('section')).toHaveTextContent('Lendas Concluídas');
      expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
      expect(progressbar).toHaveAttribute('aria-valuenow', '50');
      expect(refetch).not.toHaveBeenCalled();
      expect(createQuest).not.toHaveBeenCalled();

      updateQuestMock.mockResolvedValueOnce({ ...RESOLVED_QUEST, title, status: 'open' });
      await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      expect(updateQuestMock).toHaveBeenCalledTimes(2);
      expect(updateQuestMock).toHaveBeenLastCalledWith(RESOLVED_QUEST.id, { title, status: 'open' });
      expect(screen.queryByRole('dialog', { name: 'Editar missão' })).not.toBeInTheDocument();
      expect(refetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('optimistic advancement', () => {
    it.each(STATUS_TRANSITIONS)(
      'moves the $status quest before the server responds and blocks only its pending actions',
      async ({ status, label, nextStatus, nextColumn }) => {
        const user = userEvent.setup();
        const refresh = deferred<boolean>();
        refetch.mockReturnValueOnce(refresh.promise);
        const quest = { ...OPEN_QUEST, status };
        const request = deferred<Quest>();
        useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
        updateQuestMock.mockReturnValueOnce(request.promise);
        const { rerender } = render(<QuestBoardPage />);

        await user.click(screen.getByRole('button', { name: label }));

        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);
        expect(updateQuestMock).toHaveBeenCalledWith(quest.id, { status: nextStatus });
        expect(refetch).not.toHaveBeenCalled();
        const editButton = screen.getByRole('button', { name: `Editar missão: ${quest.title}` });
        const removeButton = screen.getByRole('button', { name: `Remover missão: ${quest.title}` });
        expect(editButton).toBeDisabled();
        expect(removeButton).toBeDisabled();
        await user.click(editButton);
        await user.click(removeButton);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        if (nextStatus === 'in_progress') {
          const nextButton = screen.getByRole('button', { name: 'Selar a vitória' });
          expect(nextButton).toBeDisabled();
          await user.click(nextButton);
        }
        expect(updateQuestMock).toHaveBeenCalledTimes(1);

        const updatedQuest = { ...quest, status: nextStatus };
        await act(async () => request.resolve(updatedQuest));

        expect(refetch).toHaveBeenCalledTimes(1);
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);
        expect(editButton).toBeDisabled();

        useListQuestsMock.mockReturnValue({ quests: [updatedQuest], isLoading: false, error: null, refetch });
        rerender(<QuestBoardPage />);
        await act(async () => refresh.resolve(true));

        expect(screen.getByRole('button', { name: `Editar missão: ${quest.title}` })).toBeEnabled();
        expect(screen.getByRole('button', { name: `Remover missão: ${quest.title}` })).toBeEnabled();
        if (nextStatus === 'in_progress') {
          expect(screen.getByRole('button', { name: 'Selar a vitória' })).toBeEnabled();
        }
      },
    );

    it.each(STATUS_TRANSITIONS)(
      'rolls back the $status quest and shows an alert when the update fails',
      async ({ status, column, label, nextStatus, nextColumn }) => {
        const user = userEvent.setup();
        const quest = { ...OPEN_QUEST, status };
        const request = deferred<Quest>();
        useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
        updateQuestMock.mockReturnValueOnce(request.promise);
        render(<QuestBoardPage />);

        await user.click(screen.getByRole('button', { name: label }));
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);

        await act(async () => request.reject(new ApiError('Não foi possível salvar a missão')));

        expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar a missão');
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(column);
        expect(screen.getByRole('button', { name: label })).toBeEnabled();
        expect(screen.getByRole('button', { name: `Editar missão: ${quest.title}` })).toBeEnabled();
        expect(screen.getByRole('button', { name: `Remover missão: ${quest.title}` })).toBeEnabled();
        expect(refetch).not.toHaveBeenCalled();

        updateQuestMock.mockResolvedValueOnce({ ...quest, status: nextStatus });
        await user.click(screen.getByRole('button', { name: label }));

        expect(updateQuestMock).toHaveBeenCalledTimes(2);
        expect(refetch).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);
      },
    );

    it.each(STATUS_TRANSITIONS)(
      'preserves the $nextStatus status through stale refreshes and adopts the confirmed server data',
      async ({ status, column, label, nextStatus, nextColumn }) => {
        const user = userEvent.setup();
        const refresh = deferred<boolean>();
        refetch.mockReturnValueOnce(refresh.promise);
        const quest = { ...OPEN_QUEST, status };
        const updatedQuest = { ...quest, status: nextStatus };
        useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
        updateQuestMock.mockResolvedValueOnce(updatedQuest);
        const { rerender } = render(<QuestBoardPage />);

        await user.click(screen.getByRole('button', { name: label }));

        expect(refetch).toHaveBeenCalledTimes(1);
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);

        useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: true, error: null, refetch });
        rerender(<QuestBoardPage />);
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);

        useListQuestsMock.mockReturnValue({ quests: [{ ...quest }], isLoading: false, error: null, refetch });
        rerender(<QuestBoardPage />);
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);
        expect(screen.getByRole('button', { name: `Editar missão: ${quest.title}` })).toBeDisabled();

        const confirmedQuest = { ...updatedQuest, title: 'Título atualizado no servidor' };
        useListQuestsMock.mockReturnValue({ quests: [confirmedQuest], isLoading: false, error: null, refetch });
        rerender(<QuestBoardPage />);
        await act(async () => refresh.resolve(true));
        expect(screen.queryByText(quest.title)).not.toBeInTheDocument();
        expect(screen.getByText(confirmedQuest.title).closest('section')).toHaveTextContent(nextColumn);
        expect(screen.getByRole('button', { name: `Editar missão: ${confirmedQuest.title}` })).toBeEnabled();

        useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: false, error: null, refetch });
        rerender(<QuestBoardPage />);
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(column);
        expect(createQuest).not.toHaveBeenCalled();
      },
    );

    it.each(['before', 'after'] as const)(
      'preserves another quest when one update fails %s the other succeeds and refreshes',
      async failureOrder => {
        const user = userEvent.setup();
        const failingQuest: Quest = { ...OPEN_QUEST, status: 'in_progress' };
        const successfulQuest: Quest = { ...RESOLVED_QUEST, status: 'in_progress' };
        const updatedQuest: Quest = { ...successfulQuest, status: 'resolved' };
        const failedRequest = deferred<Quest>();
        const successfulRequest = deferred<Quest>();
        updateQuestMock.mockReturnValueOnce(failedRequest.promise).mockReturnValueOnce(successfulRequest.promise);
        useListQuestsMock.mockReturnValue({
          quests: [failingQuest, successfulQuest],
          isLoading: false,
          error: null,
          refetch,
        });
        const { rerender } = render(<QuestBoardPage />);

        await user.click(getCard(failingQuest).getByRole('button', { name: 'Selar a vitória' }));
        expect(getCard(successfulQuest).getByRole('button', { name: 'Selar a vitória' })).toBeEnabled();
        await user.click(getCard(successfulQuest).getByRole('button', { name: 'Selar a vitória' }));

        expect(updateQuestMock).toHaveBeenCalledTimes(2);
        expect(screen.getByText(failingQuest.title).closest('section')).toHaveTextContent('Lendas Concluídas');
        expect(screen.getByText(successfulQuest.title).closest('section')).toHaveTextContent('Lendas Concluídas');
        expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();

        if (failureOrder === 'before') {
          await act(async () => failedRequest.reject(new ApiError('Não foi possível salvar a missão')));
          expect(screen.getByText(failingQuest.title).closest('section')).toHaveTextContent('Em Jornada');
          expect(screen.getByText(successfulQuest.title).closest('section')).toHaveTextContent('Lendas Concluídas');
          expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
        }

        await act(async () => successfulRequest.resolve(updatedQuest));
        expect(refetch).toHaveBeenCalledTimes(1);
        useListQuestsMock.mockReturnValue({
          quests: [failingQuest, updatedQuest],
          isLoading: false,
          error: null,
          refetch,
        });
        rerender(<QuestBoardPage />);

        if (failureOrder === 'after') {
          expect(screen.getByText(failingQuest.title).closest('section')).toHaveTextContent('Lendas Concluídas');
          expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
          await act(async () => failedRequest.reject(new ApiError('Não foi possível salvar a missão')));
        }

        expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar a missão');
        expect(screen.getByText(failingQuest.title).closest('section')).toHaveTextContent('Em Jornada');
        expect(screen.getByText(successfulQuest.title).closest('section')).toHaveTextContent('Lendas Concluídas');
        expect(screen.getByText('50 / 100 XP')).toBeInTheDocument();
        expect(getCard(failingQuest).getByRole('button', { name: 'Selar a vitória' })).toBeEnabled();
        expect(updateQuestMock).toHaveBeenNthCalledWith(1, failingQuest.id, { status: 'resolved' });
        expect(updateQuestMock).toHaveBeenNthCalledWith(2, successfulQuest.id, { status: 'resolved' });
      },
    );

    it.each(STATUS_TRANSITIONS)(
      'allows advancing the $status quest while unrelated data is refetching',
      async ({ status, label, nextStatus, nextColumn }) => {
        const user = userEvent.setup();
        const quest = { ...OPEN_QUEST, status };
        const request = deferred<Quest>();
        useListQuestsMock.mockReturnValue({ quests: [quest], isLoading: true, error: null, refetch });
        updateQuestMock.mockReturnValueOnce(request.promise);
        render(<QuestBoardPage />);

        const button = screen.getByRole('button', { name: label });
        expect(button).toBeEnabled();
        await user.click(button);

        expect(updateQuestMock).toHaveBeenCalledWith(quest.id, { status: nextStatus });
        expect(screen.getByText(quest.title).closest('section')).toHaveTextContent(nextColumn);
        await act(async () => request.resolve({ ...quest, status: nextStatus }));
      },
    );

    it('keeps a confirmed update visible when refreshing fails and allows retrying synchronization', async () => {
      const user = userEvent.setup();
      const quests = [OPEN_QUEST];
      const refresh = deferred<boolean>();
      refetch.mockReturnValueOnce(refresh.promise);
      useListQuestsMock.mockReturnValue({ quests, isLoading: false, error: null, refetch });
      const updatedQuest: Quest = { ...OPEN_QUEST, status: 'in_progress' };
      updateQuestMock.mockResolvedValueOnce(updatedQuest);
      const { rerender } = render(<QuestBoardPage />);

      await user.click(screen.getByRole('button', { name: 'Aceitar missão' }));
      expect(refetch).toHaveBeenCalledTimes(1);

      useListQuestsMock.mockReturnValue({
        quests,
        isLoading: false,
        error: new ApiError('Falha ao carregar as missões'),
        refetch,
      });
      rerender(<QuestBoardPage />);
      await act(async () => refresh.resolve(false));

      expect(screen.getByRole('alert')).toHaveTextContent('Falha ao carregar as missões');
      expect(screen.getByText(OPEN_QUEST.title).closest('section')).toHaveTextContent('Em Jornada');
      expect(screen.getByRole('button', { name: 'Selar a vitória' })).toBeEnabled();
      expect(screen.getByRole('button', { name: `Editar missão: ${OPEN_QUEST.title}` })).toBeEnabled();
      expect(screen.getByRole('button', { name: `Remover missão: ${OPEN_QUEST.title}` })).toBeEnabled();
      await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
      expect(refetch).toHaveBeenCalledTimes(2);
      expect(updateQuestMock).toHaveBeenCalledTimes(1);

      useListQuestsMock.mockReturnValue({ quests: [updatedQuest], isLoading: false, error: null, refetch });
      rerender(<QuestBoardPage />);

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Selar a vitória' })).toBeEnabled();
    });
  });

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
