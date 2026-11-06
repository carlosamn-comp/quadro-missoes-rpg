import { Button } from '@atomic/atm.button';
import { Body } from '@atomic/atm.typography';
import { LoadingCentered } from '@atomic/mol.loading';
import { Col, Grid } from '@atomic/obj.grid';
import type { Quest, QuestDifficulty, QuestInput } from '@domain/model/quest.model';
import { calculatePlayerProgress } from '@domain/quests/calculate-player-progress';
import { filterQuestsByDifficulty } from '@domain/quests/filter-quests-by-difficulty';
import { type QuestSortOrder, sortQuests } from '@domain/quests/sort-quests';
import { useAdvanceQuest } from '@domain/quests/use-advance-quest.use-case';
import { useCreateQuest } from '@domain/quests/use-create-quest.use-case';
import { useLevelUp } from '@domain/quests/use-level-up';
import { useListQuests } from '@domain/quests/use-list-quests.use-case';
import { useSearchQuests } from '@domain/quests/use-search-quests.use-case';
import { useMemo, useState } from 'react';
import { CreateQuestModal } from './create-quest-modal.component';
import { DeleteQuestModal } from './delete-quest-modal.component';
import { EditQuestModal } from './edit-quest-modal.component';
import { QuestBoardHeader } from './quest-board-header.component';
import { QuestBoardToolbar } from './quest-board-toolbar.component';
import { QuestColumn } from './quest-column.component';
import { QuestPlayerHud } from './quest-player-hud.component';
import { NEXT_STATUS, QUEST_STATUS_COLUMNS } from './quest-presentation';

const QuestBoardPage = () => {
  const { quests: serverQuests, isLoading, error, refetch } = useListQuests();
  const { createQuest, isLoading: isCreating, error: createError } = useCreateQuest();
  const {
    quests: advancedQuests,
    advanceQuest,
    pendingQuestIds,
    error: updateError,
  } = useAdvanceQuest(serverQuests, refetch);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [questToEdit, setQuestToEdit] = useState<Quest | null>(null);
  const [questToDelete, setQuestToDelete] = useState<Quest | null>(null);
  const [removedQuestIds, setRemovedQuestIds] = useState(new Set<string>());
  const [sortOrder, setSortOrder] = useState<QuestSortOrder>('recent');
  const [selectedDifficulties, setSelectedDifficulties] = useState<QuestDifficulty[]>(['easy', 'normal', 'high']);
  const [search, setSearch] = useState('');
  const { matchingIds, isLoading: isSearching, error: searchError } = useSearchQuests(search, serverQuests);
  // Confirmed deletions stay hidden even if the next read fails or returns an older list.
  const quests = useMemo(
    () => advancedQuests.filter(quest => !removedQuestIds.has(quest.id)),
    [advancedQuests, removedQuestIds],
  );
  // Only the first load replaces the board with a spinner; refetches keep the current columns on screen.
  const isInitialLoading = isLoading && serverQuests.length === 0;
  const progress = calculatePlayerProgress(quests);
  const celebrationMessage = useLevelUp(progress.level, !isLoading && !error);

  const handleDifficultyToggle = (difficulty: QuestDifficulty) => {
    setSelectedDifficulties(current =>
      current.includes(difficulty) ? current.filter(value => value !== difficulty) : [...current, difficulty],
    );
  };

  const handleAdvance = async (quest: Quest) => {
    const next = NEXT_STATUS[quest.status];
    if (!next) {
      return;
    }

    await advanceQuest(quest.id, next);
  };

  const columns = useMemo(() => {
    const searchedQuests = matchingIds === null ? quests : quests.filter(quest => matchingIds.has(quest.id));
    const visibleQuests = filterQuestsByDifficulty(searchedQuests, selectedDifficulties);
    return QUEST_STATUS_COLUMNS.map(column => ({
      ...column,
      quests: sortQuests(
        visibleQuests.filter(quest => quest.status === column.status),
        sortOrder,
      ),
    }));
  }, [quests, matchingIds, selectedDifficulties, sortOrder]);

  const hasNoSearchResults =
    Boolean(search.trim()) &&
    matchingIds !== null &&
    !isSearching &&
    !searchError &&
    columns.every(column => column.quests.length === 0);

  const handleCreateQuest = async (input: QuestInput) => {
    const created = await createQuest(input);
    if (created) {
      setIsCreateModalOpen(false);
      refetch();
    }
    return Boolean(created);
  };

  const handleEditSuccess = () => {
    setQuestToEdit(null);
    refetch();
  };

  const handleDeleteSuccess = () => {
    if (!questToDelete) {
      return;
    }

    const removedId = questToDelete.id;
    setRemovedQuestIds(current => new Set(current).add(removedId));
    setQuestToDelete(null);
    refetch();
  };

  return (
    <Grid className="max-w-[1100px] py-lg">
      <Col sm={12} className="mb-lg">
        <QuestBoardHeader onCreateClick={() => setIsCreateModalOpen(true)} />
      </Col>

      <Col sm={12} className="mb-lg">
        <QuestPlayerHud progress={progress} celebrationMessage={celebrationMessage} />
      </Col>

      {isInitialLoading && (
        <Col sm={12}>
          <LoadingCentered />
        </Col>
      )}

      {!isLoading && error && (
        <Col sm={12} className="text-center">
          <Body role="alert">{error.message}</Body>
          <Button variant="secondary" onClick={refetch} className="mt-md">
            Tentar de novo
          </Button>
        </Col>
      )}

      {updateError && (
        <Col sm={12} className="mb-md text-center">
          <Body role="alert">{updateError.message}</Body>
        </Col>
      )}

      {!isInitialLoading && (!error || serverQuests.length > 0) && (
        <Col sm={12}>
          <QuestBoardToolbar
            sortOrder={sortOrder}
            onSortOrderChange={setSortOrder}
            selectedDifficulties={selectedDifficulties}
            onDifficultyToggle={handleDifficultyToggle}
            search={search}
            onSearchChange={setSearch}
          />
          {isSearching && <output className="text-neutral-strong mb-md block">Buscando missões...</output>}
          {searchError && (
            <Body role="alert" className="mb-md">
              {searchError.message}
            </Body>
          )}
          {hasNoSearchResults && <output className="text-neutral-strong mb-md block">Nenhuma missão encontrada</output>}
          <div className="grid grid-cols-3 items-start gap-[18px]">
            {columns.map(column => (
              <QuestColumn
                key={column.status}
                status={column.status}
                title={column.title}
                subtitle={column.subtitle}
                quests={column.quests}
                onAdvance={handleAdvance}
                onEdit={setQuestToEdit}
                onRemove={setQuestToDelete}
                pendingQuestIds={pendingQuestIds}
              />
            ))}
          </div>
        </Col>
      )}

      <CreateQuestModal
        opened={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateQuest}
        isLoading={isCreating}
        errorMessage={createError?.message}
      />
      {questToEdit && (
        <EditQuestModal
          key={questToEdit.id}
          quest={questToEdit}
          onClose={() => setQuestToEdit(null)}
          onSuccess={handleEditSuccess}
        />
      )}
      {questToDelete && (
        <DeleteQuestModal
          key={questToDelete.id}
          quest={questToDelete}
          onClose={() => setQuestToDelete(null)}
          onSuccess={handleDeleteSuccess}
        />
      )}
    </Grid>
  );
};

export default QuestBoardPage;
