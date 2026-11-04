import { Modal } from '@atomic/obj.modal';
import type { QuestInput } from '@domain/model/quest.model';
import { useState } from 'react';
import { QuestForm } from './quest-form.component';

interface CreateQuestModalProps {
  opened: boolean;
  onClose: () => void;
  onSubmit: (input: QuestInput) => Promise<boolean>;
  isLoading: boolean;
  errorMessage?: string | null;
}

export function CreateQuestModal(props: CreateQuestModalProps) {
  const [draft, setDraft] = useState<QuestInput>({ title: '', description: '', difficulty: 'normal' });
  const [formVersion, setFormVersion] = useState(0);

  const handleClose = () => {
    // Reset validation while keeping the draft outside the modal's unmounted content.
    setFormVersion(previous => previous + 1);
    props.onClose();
  };

  return (
    <Modal opened={props.opened} onClose={handleClose} title="Nova missão" small>
      <QuestForm
        key={formVersion}
        initialValues={draft}
        submitLabel="Publicar missão"
        onSubmit={props.onSubmit}
        isSubmitting={props.isLoading}
        onValuesChange={setDraft}
        errorMessage={props.errorMessage}
      />
    </Modal>
  );
}
