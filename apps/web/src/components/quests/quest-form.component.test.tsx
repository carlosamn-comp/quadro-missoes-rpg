import type { QuestInput } from '@domain/model/quest.model';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { QuestForm } from './quest-form.component';

describe('QuestForm', () => {
  it('renders and submits the supplied initial values', async () => {
    const user = userEvent.setup();
    const initialValues: QuestInput = {
      title: 'Enfrentar o dragão',
      description: 'Derrote a besta',
      difficulty: 'high',
    };
    const onSubmit = vi.fn().mockResolvedValue(false);

    render(
      <QuestForm initialValues={initialValues} submitLabel="Salvar missão" onSubmit={onSubmit} isSubmitting={false} />,
    );

    expect(screen.getByLabelText('Título da missão')).toHaveValue(initialValues.title);
    expect(screen.getByLabelText('Descrição')).toHaveValue(initialValues.description);
    expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toHaveValue('high');

    await user.click(screen.getByRole('button', { name: 'Salvar missão' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(initialValues);
  });
});
