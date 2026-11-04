import { Modal } from '@atomic/obj.modal';
import type { Quest, QuestInput } from '@domain/model/quest.model';
import { useUpdateQuest } from '@domain/quests/use-update-quest.use-case';
import { QuestForm } from './quest-form.component';

interface EditQuestModalProps {
  quest: Quest;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditQuestModal(props: EditQuestModalProps) {
  const { quest, onClose, onSuccess } = props;
  const { updateQuest, isLoading, error } = useUpdateQuest();

  const handleSubmit = async ({ title, description, difficulty }: QuestInput) => {
    const updated = await updateQuest(quest.id, { title, description, difficulty });
    if (updated) {
      onSuccess();
    }
    return Boolean(updated);
  };

  return (
    <Modal opened onClose={onClose} title="Editar missão" small>
      <QuestForm
        initialValues={{ title: quest.title, description: quest.description, difficulty: quest.difficulty }}
        submitLabel="Salvar alterações"
        onSubmit={handleSubmit}
        isSubmitting={isLoading}
        errorMessage={error?.message}
      />
    </Modal>
  );
}
