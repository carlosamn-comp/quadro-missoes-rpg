import { Button } from '@atomic/atm.button';
import { Modal } from '@atomic/obj.modal';
import type { Quest } from '@domain/model/quest.model';
import { useDeleteQuest } from '@domain/quests/use-delete-quest.use-case';

interface DeleteQuestModalProps {
  quest: Quest;
  onClose: () => void;
  onSuccess: () => void;
}

export function DeleteQuestModal({ quest, onClose, onSuccess }: DeleteQuestModalProps) {
  const { deleteQuest, isLoading, error } = useDeleteQuest();

  const handleClose = () => {
    if (!isLoading) {
      onClose();
    }
  };

  const handleDelete = async () => {
    if (isLoading) {
      return;
    }

    const deleted = await deleteQuest(quest.id);
    if (deleted) {
      onSuccess();
    }
  };

  return (
    <Modal opened onClose={handleClose} title="Remover missão" small>
      <p className="text-neutral-strong mb-md">
        Deseja remover a missão <strong>{quest.title}</strong> do quadro?
      </p>
      {error && (
        <p role="alert" className="text-feedback-danger mb-md text-sm dark:text-feedback-danger-soft">
          {error.message}
        </p>
      )}
      <div className="flex justify-end gap-sm">
        <Button type="button" variant="secondary" disabled={isLoading} onClick={handleClose}>
          Cancelar
        </Button>
        <Button type="button" variant="danger" loading={isLoading} onClick={handleDelete}>
          Remover missão
        </Button>
      </div>
    </Modal>
  );
}
