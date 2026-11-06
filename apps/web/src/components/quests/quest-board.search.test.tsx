import { ApiError } from '@core/http/http-client';
import { listQuests, updateQuest } from '@data/quests/quests.datasource';
import type { Paginated, Quest } from '@domain/model/quest.model';
import { useCreateQuest } from '@domain/quests/use-create-quest.use-case';
import { useListQuests } from '@domain/quests/use-list-quests.use-case';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import QuestBoardPage from './quest-board.page';

vi.mock('@domain/quests/use-list-quests.use-case', () => ({ useListQuests: vi.fn() }));
vi.mock('@domain/quests/use-create-quest.use-case', () => ({ useCreateQuest: vi.fn() }));
vi.mock('@data/quests/quests.datasource', () => ({ listQuests: vi.fn(), updateQuest: vi.fn(), deleteQuest: vi.fn() }));

const listQuestsMock = vi.mocked(listQuests);
const useListQuestsMock = vi.mocked(useListQuests);
const updateQuestMock = vi.mocked(updateQuest);
const refetch = vi.fn<() => Promise<boolean>>();
const OPEN_QUEST: Quest = {
  id: 'open',
  title: 'Patrulhar a floresta',
  description: 'Proteja os viajantes',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-03T00:00:00.000Z',
};
const EASY_QUEST: Quest = {
  ...OPEN_QUEST,
  id: 'easy',
  title: 'Mapear a floresta',
  difficulty: 'easy',
  xpReward: 10,
  createdAt: '2026-01-02T00:00:00.000Z',
};
const HIGH_QUEST: Quest = {
  ...OPEN_QUEST,
  id: 'high',
  title: 'Explorar a floresta',
  status: 'in_progress',
  difficulty: 'high',
  xpReward: 50,
};
const QUESTS: Quest[] = [
  OPEN_QUEST,
  EASY_QUEST,
  HIGH_QUEST,
  { ...HIGH_QUEST, id: 'resolved', title: 'Vencer o dragão', status: 'resolved' },
  { ...OPEN_QUEST, id: 'completed', title: 'Proteger a vila', status: 'resolved' },
];

function page(nodes: Quest[]): Paginated<Quest> {
  return {
    nodes,
    count: nodes.length,
    pageInfo: { limit: 100, offset: 0, hasNextPage: false, hasPreviousPage: false },
  };
}

async function finishDebounce() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 300));
  });
}

function getColumnTitles(title: string) {
  const section = screen.getByRole('heading', { name: title }).closest('section')!;
  return within(section)
    .queryAllByRole('article')
    .map(card => within(card).getByRole('heading', { level: 3 }).textContent);
}

beforeEach(() => {
  vi.resetAllMocks();
  useListQuestsMock.mockReturnValue({ quests: QUESTS, isLoading: false, error: null, refetch });
  vi.mocked(useCreateQuest).mockReturnValue({ createQuest: vi.fn(), isLoading: false, error: null });
  listQuestsMock.mockResolvedValue(page([OPEN_QUEST]));
  refetch.mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  cleanup();
});

describe('QuestBoardPage search', () => {
  it('places a labeled search field after the difficulty buttons with keyboard access', async () => {
    const user = userEvent.setup();
    render(<QuestBoardPage />);
    const input = screen.getByRole('searchbox', { name: 'Buscar missões' });

    expect(input).toHaveAttribute('maxlength', '200');
    screen.getByRole('button', { name: 'Difícil' }).focus();
    await user.tab();

    expect(input).toHaveFocus();
    expect(screen.getAllByRole('article')).toHaveLength(QUESTS.length);
    expect(listQuestsMock).not.toHaveBeenCalled();
  });

  it('shows only quests returned by the search using current board objects instead of response fields', async () => {
    const user = userEvent.setup();
    listQuestsMock.mockResolvedValueOnce(
      page([
        { ...OPEN_QUEST, title: 'Título antigo no servidor', status: 'resolved', difficulty: 'high', xpReward: 999 },
        { ...OPEN_QUEST, id: 'unknown', title: 'Missão ausente da lista principal' },
      ]),
    );
    render(<QuestBoardPage />);

    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'floresta');
    expect(listQuestsMock).not.toHaveBeenCalled();
    await finishDebounce();

    expect(listQuestsMock).toHaveBeenCalledWith({ search: 'floresta', limit: 100, offset: 0 }, expect.any(AbortSignal));
    expect(getColumnTitles('Pergaminhos Novos')).toEqual([OPEN_QUEST.title]);
    expect(getColumnTitles('Lendas Concluídas')).toEqual([]);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByText('Título antigo no servidor')).not.toBeInTheDocument();
    expect(screen.queryByText('Missão ausente da lista principal')).not.toBeInTheDocument();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('keeps player XP and level unchanged when searching', async () => {
    const user = userEvent.setup();
    render(<QuestBoardPage />);
    expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'floresta');
    await finishDebounce();

    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
    expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();
    const progressbar = screen.getByRole('progressbar');
    expect(progressbar).toHaveAttribute('aria-valuenow', '75');
    expect(progressbar.firstElementChild).toHaveStyle({ width: '75%' });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('restores all quests immediately when the search is cleared without requesting again', async () => {
    const user = userEvent.setup();
    render(<QuestBoardPage />);
    const input = screen.getByRole('searchbox', { name: 'Buscar missões' });
    await user.type(input, 'floresta');
    await finishDebounce();
    expect(screen.getAllByRole('article')).toHaveLength(1);

    await user.clear(input);

    expect(screen.getAllByRole('article')).toHaveLength(QUESTS.length);
    expect(screen.queryByText('Nenhuma missão encontrada')).not.toBeInTheDocument();
    await user.type(input, '   ');
    await finishDebounce();
    expect(screen.getAllByRole('article')).toHaveLength(QUESTS.length);
    expect(listQuestsMock).toHaveBeenCalledTimes(1);
  });

  it('combines search with the difficulty filter and preserves that filter when clearing', async () => {
    const user = userEvent.setup();
    listQuestsMock.mockResolvedValueOnce(page([OPEN_QUEST, EASY_QUEST, HIGH_QUEST]));
    render(<QuestBoardPage />);
    const input = screen.getByRole('searchbox', { name: 'Buscar missões' });
    await user.type(input, 'floresta');
    await finishDebounce();

    await user.click(screen.getByRole('button', { name: 'Normal' }));
    await user.click(screen.getByRole('button', { name: 'Difícil' }));

    expect(getColumnTitles('Pergaminhos Novos')).toEqual([EASY_QUEST.title]);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await user.clear(input);
    expect(getColumnTitles('Pergaminhos Novos')).toEqual([EASY_QUEST.title]);
    expect(screen.getByRole('button', { name: 'Normal' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
    expect(listQuestsMock).toHaveBeenCalledTimes(1);
  });

  it('shows no-results text when difficulty filters hide all search matches', async () => {
    const user = userEvent.setup();
    listQuestsMock.mockResolvedValueOnce(page([OPEN_QUEST]));
    render(<QuestBoardPage />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'floresta');
    await finishDebounce();

    expect(getColumnTitles('Pergaminhos Novos')).toEqual([OPEN_QUEST.title]);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByText('Nenhuma missão encontrada')).not.toBeInTheDocument();

    const normalButton = screen.getByRole('button', { name: 'Normal' });
    await user.click(normalButton);

    expect(normalButton).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Fácil' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Difícil' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(screen.getByText('Nenhuma missão encontrada')).toBeInTheDocument();
    for (const title of ['Pergaminhos Novos', 'Em Jornada', 'Lendas Concluídas']) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('Recruta da Guilda Taqtile · Nível 1')).toBeInTheDocument();

    await user.click(normalButton);
    await finishDebounce();

    expect(normalButton).toHaveAttribute('aria-pressed', 'true');
    expect(getColumnTitles('Pergaminhos Novos')).toEqual([OPEN_QUEST.title]);
    expect(screen.queryByText('Nenhuma missão encontrada')).not.toBeInTheDocument();
    expect(listQuestsMock).toHaveBeenCalledTimes(1);
    expect(refetch).not.toHaveBeenCalled();
  });

  it.each([
    { order: 'XP crescente', titles: [EASY_QUEST.title, OPEN_QUEST.title] },
    { order: 'XP decrescente', titles: [OPEN_QUEST.title, EASY_QUEST.title] },
  ])('combines matching IDs with $order sorting', async ({ order, titles }) => {
    const user = userEvent.setup();
    listQuestsMock.mockResolvedValueOnce(page([EASY_QUEST, OPEN_QUEST]));
    render(<QuestBoardPage />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar por' }), order);

    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'floresta');
    await finishDebounce();

    expect(getColumnTitles('Pergaminhos Novos')).toEqual(titles);
    expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveDisplayValue(order);
  });

  it('shows no-results text only after a successful empty search while retaining every column', async () => {
    const user = userEvent.setup();
    listQuestsMock.mockResolvedValueOnce(page([]));
    render(<QuestBoardPage />);

    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'inexistente');
    expect(screen.getByText('Buscando missões...')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma missão encontrada')).not.toBeInTheDocument();
    await finishDebounce();

    expect(screen.getByText('Nenhuma missão encontrada')).toBeInTheDocument();
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    for (const title of ['Pergaminhos Novos', 'Em Jornada', 'Lendas Concluídas']) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
  });

  it('shows a search error without presenting a failed request as no results', async () => {
    const user = userEvent.setup();
    listQuestsMock.mockRejectedValueOnce(new ApiError('Não foi possível buscar as missões'));
    render(<QuestBoardPage />);

    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'floresta');
    await finishDebounce();

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível buscar as missões');
    expect(screen.queryByText('Nenhuma missão encontrada')).not.toBeInTheDocument();
    expect(screen.queryByText('Buscando missões...')).not.toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(QUESTS.length);
    expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
  });

  it('repeats the active search when edited main-list data arrives with the same number of quests', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<QuestBoardPage />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'floresta');
    await finishDebounce();
    listQuestsMock.mockResolvedValueOnce(page([EASY_QUEST]));
    const refreshedQuests = QUESTS.map(quest =>
      quest.id === OPEN_QUEST.id ? { ...quest, title: 'Missão revisada' } : quest,
    );

    useListQuestsMock.mockReturnValue({ quests: refreshedQuests, isLoading: false, error: null, refetch });
    rerender(<QuestBoardPage />);
    await finishDebounce();

    expect(listQuestsMock).toHaveBeenCalledTimes(2);
    expect(getColumnTitles('Pergaminhos Novos')).toEqual([EASY_QUEST.title]);
    expect(screen.getByRole('searchbox', { name: 'Buscar missões' })).toHaveValue('floresta');
  });

  it('keeps optimistic advancement and rollback while search results contain the old server status', async () => {
    const user = userEvent.setup();
    listQuestsMock.mockResolvedValueOnce(page([HIGH_QUEST]));
    let rejectUpdate!: (error: Error) => void;
    updateQuestMock.mockReturnValueOnce(new Promise((_, reject) => (rejectUpdate = reject)));
    render(<QuestBoardPage />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar missões' }), 'floresta');
    await finishDebounce();

    await user.click(screen.getByRole('button', { name: 'Selar a vitória' }));

    expect(getColumnTitles('Em Jornada')).toEqual([]);
    expect(getColumnTitles('Lendas Concluídas')).toEqual([HIGH_QUEST.title]);
    expect(screen.getByText('25 / 100 XP')).toBeInTheDocument();
    expect(screen.getByText('Aventureiro da Guilda Taqtile · Nível 2')).toBeInTheDocument();
    expect(updateQuestMock).toHaveBeenCalledWith(HIGH_QUEST.id, { status: 'resolved' });
    await finishDebounce();
    expect(listQuestsMock).toHaveBeenCalledTimes(1);

    await act(async () => rejectUpdate(new ApiError('Não foi possível salvar a missão')));

    expect(getColumnTitles('Em Jornada')).toEqual([HIGH_QUEST.title]);
    expect(getColumnTitles('Lendas Concluídas')).toEqual([]);
    expect(screen.getByText('75 / 100 XP')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar a missão');
    expect(refetch).not.toHaveBeenCalled();
  });
});
