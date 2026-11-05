import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CreateQuestModal } from './create-quest-modal.component';

describe('CreateQuestModal', () => {
  it('does not show a status field when creating a quest', () => {
    render(<CreateQuestModal opened onClose={vi.fn()} onSubmit={vi.fn()} isLoading={false} />);

    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toBeInTheDocument();
  });

  it('marks both fields as required', () => {
    render(<CreateQuestModal opened onClose={vi.fn()} onSubmit={vi.fn()} isLoading={false} />);

    expect(screen.getByLabelText('Título da missão')).toBeRequired();
    expect(screen.getByLabelText('Descrição')).toBeRequired();
  });

  it('explains which fields are missing instead of submitting', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<CreateQuestModal opened onClose={vi.fn()} onSubmit={onSubmit} isLoading={false} />);

    expect(screen.getByRole('button', { name: 'Publicar missão' })).toBeEnabled();
    await user.type(screen.getByLabelText('Título da missão'), '   ');
    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Título da missão')).toHaveFocus();
    expect(screen.getByLabelText('Título da missão')).toHaveAccessibleDescription('Informe o título da missão.');
    expect(screen.getByLabelText('Título da missão')).toBeInvalid();
    expect(screen.getByLabelText('Descrição')).toHaveAccessibleDescription('Informe a descrição da missão.');

    await user.type(screen.getByLabelText('Título da missão'), 'Enfrentar o dragão');
    expect(screen.getByLabelText('Título da missão')).not.toHaveAccessibleDescription();

    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));
    expect(screen.getByLabelText('Descrição')).toHaveFocus();
  });

  it('clears the validation messages when the modal is closed', async () => {
    const user = userEvent.setup();
    render(<CreateQuestModal opened onClose={vi.fn()} onSubmit={vi.fn()} isLoading={false} />);

    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));
    expect(screen.getByText('Informe o título da missão.')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByText('Informe o título da missão.')).not.toBeInTheDocument();
  });

  it('submits the trimmed title and description with normal difficulty by default', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(<CreateQuestModal opened onClose={vi.fn()} onSubmit={onSubmit} isLoading={false} />);

    await user.type(screen.getByLabelText('Título da missão'), '  Enfrentar o dragão  ');
    await user.type(screen.getByLabelText('Descrição'), '  Derrote a besta  ');
    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Enfrentar o dragão',
      description: 'Derrote a besta',
      difficulty: 'normal',
    });
    expect(screen.getByLabelText('Título da missão')).toHaveValue('');
    expect(screen.getByLabelText('Descrição')).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toHaveValue('normal');
  });

  it.each(['easy', 'high'] as const)('submits %s difficulty and resets it to normal on success', async difficulty => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(<CreateQuestModal opened onClose={vi.fn()} onSubmit={onSubmit} isLoading={false} />);

    const difficultySelect = screen.getByRole('combobox', { name: 'Dificuldade' });
    expect(difficultySelect).toHaveValue('normal');
    expect(screen.getByRole('option', { name: 'Fácil' })).toHaveValue('easy');
    expect(screen.getByRole('option', { name: 'Normal' })).toHaveValue('normal');
    expect(screen.getByRole('option', { name: 'Difícil' })).toHaveValue('high');

    await user.type(screen.getByLabelText('Título da missão'), 'Enfrentar o dragão');
    await user.type(screen.getByLabelText('Descrição'), 'Derrote a besta');
    await user.selectOptions(difficultySelect, difficulty);
    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));

    expect(onSubmit).toHaveBeenCalledWith({ title: 'Enfrentar o dragão', description: 'Derrote a besta', difficulty });
    expect(screen.getByLabelText('Título da missão')).toHaveValue('');
    expect(screen.getByLabelText('Descrição')).toHaveValue('');
    expect(difficultySelect).toHaveValue('normal');
  });

  it('keeps the form filled when the submission fails', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(false);
    render(<CreateQuestModal opened onClose={vi.fn()} onSubmit={onSubmit} isLoading={false} />);

    await user.type(screen.getByLabelText('Título da missão'), 'Enfrentar o dragão');
    await user.type(screen.getByLabelText('Descrição'), 'Derrote a besta');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Dificuldade' }), 'high');
    await user.click(screen.getByRole('button', { name: 'Publicar missão' }));

    expect(screen.getByLabelText('Título da missão')).toHaveValue('Enfrentar o dragão');
    expect(screen.getByLabelText('Descrição')).toHaveValue('Derrote a besta');
    expect(screen.getByRole('combobox', { name: 'Dificuldade' })).toHaveValue('high');
  });

  it('shows the error message when one is given', () => {
    render(
      <CreateQuestModal
        opened
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        isLoading={false}
        errorMessage="Falha ao publicar a missão"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao publicar a missão');
  });
});
