import type { PlayerProgress } from '@domain/quests/calculate-player-progress';
import { getLevelRank } from '@domain/quests/get-level-rank';
import { getLevelTitle } from '@domain/quests/get-level-title';
import { QuestPlayerHudFrame } from './quest-player-hud-frame.component';
import './quest-player-hud.component.css';

interface QuestPlayerHudProps {
  progress: PlayerProgress;
  celebrationMessage: string | null;
}

export const QuestPlayerHud = ({ progress, celebrationMessage }: QuestPlayerHudProps) => {
  const { level } = progress;
  const rank = getLevelRank(level);
  const title = getLevelTitle(level);

  return (
    <div
      className="quest-player-hud rounded-[6px] border"
      data-rank={rank}
      style={{
        background: 'var(--color-surface-dark)',
        borderColor: 'var(--color-primary-strong)',
        color: 'var(--ficha-texto)',
        boxShadow: 'inset 0 0 0 4px var(--color-surface-dark), inset 0 0 0 5px var(--ficha-borda)',
      }}>
      <QuestPlayerHudFrame rank={rank} />
      <div className="quest-player-hud__content flex flex-wrap items-center gap-x-[28px] gap-y-[20px]">
        <div className="flex min-w-0 items-center gap-[14px]">
          <div
            className="font-secondary flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-2 text-[18px] font-bold"
            style={{
              background: 'var(--color-cta-medium)',
              borderColor: 'var(--color-primary-medium)',
              color: 'var(--avatar-texto)',
            }}>
            {title.charAt(0)}
          </div>
          <div>
            <div className="font-secondary text-[19px] font-bold" style={{ color: 'var(--ficha-nome)' }}>
              {title}
            </div>
            <div className="text-[15px] italic" style={{ color: 'var(--ficha-apoio)' }}>
              {title} da Guilda Taqtile · Nível {level}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-[6px]">
          <div className="flex justify-between text-[15px]" style={{ color: 'var(--ficha-xp-rotulo)' }}>
            <span>Experiência</span>
            <span className="font-secondary text-[13px]" style={{ color: 'var(--color-primary-soft)' }}>
              {progress.levelXp} / 100 XP
            </span>
          </div>
          <div
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="progressbar"
            aria-label="Experiência até o próximo nível"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.levelXp}
            className="h-[12px] overflow-hidden rounded-[6px] border"
            style={{ background: 'var(--ficha-xp-trilho)', borderColor: 'var(--ficha-borda)' }}>
            <div
              className="h-full"
              style={{ width: `${progress.levelXp}%`, background: 'var(--color-primary-medium)' }}
            />
          </div>
          <output className="text-[16px] font-bold" style={{ color: 'var(--ficha-nome)' }}>
            {celebrationMessage !== null && (
              <span key={celebrationMessage} className="quest-player-hud-level-up inline-block">
                {celebrationMessage}
              </span>
            )}
          </output>
        </div>
      </div>
    </div>
  );
};
