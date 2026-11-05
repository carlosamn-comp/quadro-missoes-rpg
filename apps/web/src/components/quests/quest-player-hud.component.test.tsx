import type { PlayerProgress } from '@domain/quests/calculate-player-progress';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuestPlayerHud } from './quest-player-hud.component';

function progressAt(level: number, levelXp = 0): PlayerProgress {
  return { totalXp: (level - 1) * 100 + levelXp, level, levelXp };
}

describe('QuestPlayerHud', () => {
  it.each([
    { level: 1, levelXp: 0, title: 'Recruta', initial: 'R' },
    { level: 2, levelXp: 25, title: 'Aventureiro', initial: 'A' },
    { level: 3, levelXp: 0, title: 'Herói', initial: 'H' },
    { level: 4, levelXp: 75, title: 'Herói', initial: 'H' },
    { level: 5, levelXp: 10, title: 'Lenda', initial: 'L' },
  ])(
    'shows $title at level $level with its initial and matching accessible and visual progress',
    ({ level, levelXp, title, initial }) => {
      render(<QuestPlayerHud progress={progressAt(level, levelXp)} celebrationMessage={null} />);

      expect(screen.getByText(title)).toBeInTheDocument();
      expect(screen.getByText(initial)).toBeInTheDocument();
      expect(screen.getByText(`${title} da Guilda Taqtile · Nível ${level}`)).toBeInTheDocument();
      expect(screen.getByText(`${levelXp} / 100 XP`)).toBeInTheDocument();

      const progressbar = screen.getByRole('progressbar', { name: 'Experiência até o próximo nível' });
      expect(progressbar).toHaveAttribute('aria-valuemin', '0');
      expect(progressbar).toHaveAttribute('aria-valuemax', '100');
      expect(progressbar).toHaveAttribute('aria-valuenow', String(levelXp));
      expect(progressbar.firstElementChild).toHaveStyle({ width: `${levelXp}%` });
    },
  );

  describe('celebration presentation', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('announces the celebration message supplied by its parent without needing a level change', () => {
      render(<QuestPlayerHud progress={progressAt(3)} celebrationMessage="Subiu para o nível 3: Herói!" />);

      expect(screen.getByRole('status')).toHaveTextContent('Subiu para o nível 3: Herói!');
    });

    it('does not create a celebration when level increases but the supplied message is null', () => {
      const { rerender } = render(<QuestPlayerHud progress={progressAt(1)} celebrationMessage={null} />);

      rerender(<QuestPlayerHud progress={progressAt(2)} celebrationMessage={null} />);

      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('clears the announced message when its parent supplies null without changing the level', () => {
      const { rerender } = render(<QuestPlayerHud progress={progressAt(1)} celebrationMessage={null} />);
      rerender(<QuestPlayerHud progress={progressAt(2)} celebrationMessage="Subiu para o nível 2: Aventureiro!" />);
      expect(screen.getByRole('status')).toHaveTextContent('Subiu para o nível 2: Aventureiro!');

      rerender(<QuestPlayerHud progress={progressAt(2)} celebrationMessage={null} />);

      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('keeps the supplied message visible until its parent clears it instead of expiring it locally', () => {
      const { rerender } = render(<QuestPlayerHud progress={progressAt(1)} celebrationMessage={null} />);
      rerender(<QuestPlayerHud progress={progressAt(2)} celebrationMessage="Subiu para o nível 2: Aventureiro!" />);
      expect(screen.getByRole('status')).toHaveTextContent('Subiu para o nível 2: Aventureiro!');

      act(() => vi.advanceTimersByTime(5000));

      expect(screen.getByRole('status')).toHaveTextContent('Subiu para o nível 2: Aventureiro!');
    });
  });
});
