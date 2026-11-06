import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuestBoardHeader } from './quest-board-header.component';

describe('QuestBoardHeader theme toggle', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('dark');
    localStorage.clear();
  });

  it('toggles both themes, exposes the pressed state and persists each choice', async () => {
    const user = userEvent.setup();
    const onCreateClick = vi.fn();
    render(<QuestBoardHeader onCreateClick={onCreateClick} />);
    const toggle = screen.getByRole('button', { name: 'Tema escuro', pressed: false });

    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('quest-board-theme')).toBeNull();

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('quest-board-theme')).toBe('dark');

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('quest-board-theme')).toBe('light');
    expect(onCreateClick).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Quadro da Guilda' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nova missão' }));
    expect(onCreateClick).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard activation with Space and Enter', async () => {
    const user = userEvent.setup();
    render(<QuestBoardHeader onCreateClick={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: 'Tema escuro' });

    await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');

    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('uses the bootstrapped theme on the first render without overwriting storage in Strict Mode', () => {
    document.documentElement.classList.add('dark');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    render(
      <StrictMode>
        <QuestBoardHeader onCreateClick={vi.fn()} />
      </StrictMode>,
    );

    expect(screen.getByRole('button', { name: 'Tema escuro', pressed: true })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass('dark');
    expect(setItem).not.toHaveBeenCalled();
  });

  it('keeps switching themes when writing the preference fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is full', 'QuotaExceededError');
    });
    render(<QuestBoardHeader onCreateClick={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: 'Tema escuro' });

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('keeps switching themes when accessing localStorage throws', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage is blocked', 'SecurityError');
    });
    render(<QuestBoardHeader onCreateClick={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: 'Tema escuro' });

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).not.toHaveClass('dark');
  });
});
