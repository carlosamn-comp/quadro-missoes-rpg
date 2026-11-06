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

  describe('rank ornaments', () => {
    it.each([
      { level: 1, rank: 'recruit', plaques: 0, stems: 0, corners: 0, lines: 0, sideDiamonds: 0, baseDiamonds: 0 },
      { level: 2, rank: 'adventurer', plaques: 1, stems: 2, corners: 0, lines: 0, sideDiamonds: 0, baseDiamonds: 0 },
      { level: 3, rank: 'hero', plaques: 1, stems: 2, corners: 4, lines: 0, sideDiamonds: 0, baseDiamonds: 0 },
      { level: 4, rank: 'hero', plaques: 1, stems: 2, corners: 4, lines: 0, sideDiamonds: 0, baseDiamonds: 0 },
      { level: 5, rank: 'legend', plaques: 1, stems: 0, corners: 4, lines: 4, sideDiamonds: 2, baseDiamonds: 1 },
      { level: 10, rank: 'legend', plaques: 1, stems: 0, corners: 4, lines: 4, sideDiamonds: 2, baseDiamonds: 1 },
    ])('shows the $rank ornaments at level $level', expected => {
      const { container } = render(
        <QuestPlayerHud progress={progressAt(expected.level, 25)} celebrationMessage={null} />,
      );
      const prefix = '.quest-player-hud-frame__';

      expect(container.querySelectorAll(`${prefix}plaque`)).toHaveLength(expected.plaques);
      expect(container.querySelectorAll(`${prefix}stem`)).toHaveLength(expected.stems);
      expect(container.querySelectorAll(`${prefix}corner`)).toHaveLength(expected.corners);
      expect(container.querySelectorAll(`${prefix}line`)).toHaveLength(expected.lines);
      expect(container.querySelectorAll(`${prefix}plaque-diamond`)).toHaveLength(expected.plaques * 2);
      expect(container.querySelectorAll(`${prefix}side-diamond`)).toHaveLength(expected.sideDiamonds);
      expect(container.querySelectorAll(`${prefix}base-diamond`)).toHaveLength(expected.baseDiamonds);
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');

      const frame = container.querySelector('.quest-player-hud-frame');
      if (expected.rank === 'recruit') {
        expect(frame).not.toBeInTheDocument();
      } else {
        expect(frame).toHaveAttribute('aria-hidden', 'true');
        for (const svg of frame!.querySelectorAll('svg')) {
          expect(svg).toHaveAttribute('focusable', 'false');
        }
        expect(frame!.querySelector('button, a, input, [tabindex="0"]')).toBeNull();
      }
    });

    it('updates and removes ornaments when the supplied level rises or falls without changing XP', () => {
      const { container, rerender } = render(<QuestPlayerHud progress={progressAt(1, 25)} celebrationMessage={null} />);

      for (const level of [2, 3, 4, 5, 2, 1]) {
        rerender(<QuestPlayerHud progress={progressAt(level, 25)} celebrationMessage={null} />);

        expect(container.querySelectorAll('.quest-player-hud-frame__plaque')).toHaveLength(level === 1 ? 0 : 1);
        expect(container.querySelectorAll('.quest-player-hud-frame__corner')).toHaveLength(level >= 3 ? 4 : 0);
        expect(container.querySelectorAll('.quest-player-hud-frame__line')).toHaveLength(level >= 5 ? 4 : 0);
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
        expect(screen.getByRole('progressbar').firstElementChild).toHaveStyle({ width: '25%' });
      }
    });
  });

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
