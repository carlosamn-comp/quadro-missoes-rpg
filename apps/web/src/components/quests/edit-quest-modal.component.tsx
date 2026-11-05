import { Modal } from '@atomic/obj.modal';
import type { Quest, QuestUpdateInput } from '@domain/model/quest.model';
import { useUpdateQuest } from '@domain/quests/use-update-quest.use-case';
import { QuestForm, type QuestFormValues } from './quest-form.component';

interface EditQuestModalProps {
  quest: Quest;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditQuestModal(props: EditQuestModalProps) {
  const { quest, onClose, onSuccess } = props;
  const { updateQuest, isLoading, error } = useUpdateQuest();

  const handleSubmit = async ({ title, description, difficulty, status }: QuestFormValues) => {
    const changes: QuestUpdateInput = {};
    if (title !== quest.title) {
      changes.title = title;
    }
    if (description !== quest.description) {
      changes.description = description;
    }
    if (difficulty !== undefined && difficulty !== quest.difficulty) {
      changes.difficulty = difficulty;
    }
    if (status !== undefined && status !== quest.status) {
      changes.status = status;
    }
    if (Object.keys(changes).length === 0) {
      onClose();
      return true;
    }

    const updated = await updateQuest(quest.id, changes);
    if (updated) {
      onSuccess();
    }
    return Boolean(updated);
  };

  return (
    <Modal opened onClose={onClose} title="Editar missão" small>
      <QuestForm
        initialValues={{
          title: quest.title,
          description: quest.description,
          difficulty: quest.difficulty,
          status: quest.status,
        }}
        submitLabel="Salvar alterações"
        onSubmit={handleSubmit}
        isSubmitting={isLoading}
        errorMessage={error?.message}
      />
    </Modal>
  );
}
