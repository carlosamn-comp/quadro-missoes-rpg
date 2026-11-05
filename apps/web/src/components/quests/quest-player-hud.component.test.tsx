import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QuestPlayerHud } from './quest-player-hud.component';

describe('QuestPlayerHud', () => {
  it.each([
    { totalXp: 0, level: 1, levelXp: 0 },
    { totalXp: 125, level: 2, levelXp: 25 },
    { totalXp: 200, level: 3, levelXp: 0 },
  ])('shows level $level and $levelXp / 100 XP with matching accessible and visual progress', progress => {
    render(<QuestPlayerHud progress={progress} />);

    expect(screen.getByText(`Recruta da Guilda Taqtile · Nível ${progress.level}`)).toBeInTheDocument();
    expect(screen.getByText(`${progress.levelXp} / 100 XP`)).toBeInTheDocument();

    const progressbar = screen.getByRole('progressbar', { name: 'Experiência até o próximo nível' });
    expect(progressbar).toHaveAttribute('aria-valuemin', '0');
    expect(progressbar).toHaveAttribute('aria-valuemax', '100');
    expect(progressbar).toHaveAttribute('aria-valuenow', String(progress.levelXp));
    expect(progressbar.firstElementChild).toHaveStyle({ width: `${progress.levelXp}%` });
  });
});
