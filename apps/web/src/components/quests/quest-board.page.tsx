import { Button } from '@atomic/atm.button';
import { Body } from '@atomic/atm.typography';
import { LoadingCentered } from '@atomic/mol.loading';
import { Col, Grid } from '@atomic/obj.grid';
import type { Quest, QuestInput } from '@domain/model/quest.model';
import { calculatePlayerProgress } from '@domain/quests/calculate-player-progress';
import { useCreateQuest } from '@domain/quests/use-create-quest.use-case';
import { useListQuests } from '@domain/quests/use-list-quests.use-case';
import { useUpdateQuest } from '@domain/quests/use-update-quest.use-case';
import { useMemo, useState } from 'react';
import { CreateQuestModal } from './create-quest-modal.component';
import { DeleteQuestModal } from './delete-quest-modal.component';
import { EditQuestModal } from './edit-quest-modal.component';
import { QuestBoardHeader } from './quest-board-header.component';
import { QuestColumn } from './quest-column.component';
import { QuestPlayerHud } from './quest-player-hud.component';
import { NEXT_STATUS, QUEST_STATUS_COLUMNS } from './quest-presentation';

const QuestBoardPage = () => {
  const { quests, isLoading, error, refetch } = useListQuests();
  const { createQuest, isLoading: isCreating, error: createError } = useCreateQuest();
  const { updateQuest, isLoading: isUpdating, error: updateError } = useUpdateQuest();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [questToEdit, setQuestToEdit] = useState<Quest | null>(null);
  const [questToDelete, setQuestToDelete] = useState<Quest | null>(null);
  // Only the first load replaces the board with a spinner; refetches keep the current columns on screen.
  const isInitialLoading = isLoading && quests.length === 0;
  const isAdvanceDisabled = isUpdating || isLoading;
  const progress = calculatePlayerProgress(quests);

  const handleAdvance = async (quest: Quest) => {
    const next = NEXT_STATUS[quest.status];
    if (!next || isAdvanceDisabled) {
      return;
    }

    const updated = await updateQuest(quest.id, { status: next });
    if (updated) {
      refetch();
    }
  };

  const columns = useMemo(
    () =>
      QUEST_STATUS_COLUMNS.map(column => ({
        ...column,
        quests: quests.filter(quest => quest.status === column.status),
      })),
    [quests],
  );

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
    setQuestToDelete(null);
    refetch();
  };

  return (
    <Grid className="max-w-[1100px] py-lg">
      <Col sm={12} className="mb-lg">
        <QuestBoardHeader onCreateClick={() => setIsCreateModalOpen(true)} />
      </Col>

      <Col sm={12} className="mb-lg">
        <QuestPlayerHud progress={progress} />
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

      {!isInitialLoading && !error && (
        <Col sm={12}>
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
                isAdvanceDisabled={isAdvanceDisabled}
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
