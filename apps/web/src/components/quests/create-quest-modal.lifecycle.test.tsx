import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CreateQuestModal } from './create-quest-modal.component';

describe('CreateQuestModal lifecycle', () => {
  it('preserves the draft and clears validation when the modal is reopened', async () => {
    const user = userEvent.setup();
    const props = { onClose: vi.fn(), onSubmit: vi.fn(), isLoading: false };
    const { rerender } = render(<CreateQuestModal {...props} opened />);

    await user.type(screen.getByLabelText('Título da missão'), '   ');
    await user.type(screen.getByLabelText('Descrição'), 'Derrote a besta');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Dificuldade' }), 'high');
    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));

    expect(screen.getByText('Informe o título da missão.')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(props.onClose).toHaveBeenCalledTimes(1);
    rerender(<CreateQuestModal {...props} opened={false} />);
    rerender(<CreateQuestModal {...props} opened />);

    expect(screen.getByLabelText('Título da missão')).toHaveValue('   ');
    expect(screen.getByLabelText('Descrição')).toHaveValue('Derrote a besta');
    expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toHaveValue('high');
    expect(screen.queryByText('Informe o título da missão.')).not.toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });
});
