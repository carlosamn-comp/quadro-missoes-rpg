import type { LevelRank } from '@domain/quests/get-level-rank';
import './quest-player-hud-frame.component.css';

const CORNER_POSITIONS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
const CORNER_EDGE = 'M1 31V13C1 6.4 6.4 1 13 1H31';

function FrameCorner({ position }: { position: (typeof CORNER_POSITIONS)[number] }) {
  return (
    <svg
      className={`quest-player-hud-frame__corner quest-player-hud-frame__corner--${position}`}
      width="32"
      height="32"
      viewBox="0 0 32 32"
      focusable="false"
      fill="none">
      <path d={CORNER_EDGE} stroke="var(--color-primary-strong)" strokeWidth="3" />
      <path d={CORNER_EDGE} stroke="var(--color-primary-medium)" strokeWidth="2" />
      <path d="M7 29C8 17 17 8 29 7" stroke="var(--color-primary-soft)" strokeWidth="1.5" />
      <path d="m7 6 5 1-4 5Z" fill="var(--color-primary-soft)" />
    </svg>
  );
}

function FrameDiamond({ className }: { className: string }) {
  return (
    <svg
      className={`quest-player-hud-frame__diamond ${className}`}
      width="20"
      height="20"
      viewBox="0 0 20 20"
      focusable="false">
      <path d="m10 1 9 9-9 9-9-9Z" fill="var(--color-primary-medium)" stroke="var(--color-primary-strong)" />
      <path d="m10 4 6 6-6 6-6-6Z" fill="var(--color-primary-soft)" />
    </svg>
  );
}

export function QuestPlayerHudFrame({ rank }: { rank: LevelRank }) {
  if (rank === 'recruit') {
    return null;
  }

  const hasCorners = rank === 'hero' || rank === 'legend';
  const hasFullFrame = rank === 'legend';

  return (
    <div className="quest-player-hud-frame" aria-hidden="true">
      {hasFullFrame && (
        <>
          <span className="quest-player-hud-frame__line quest-player-hud-frame__line--top" />
          <span className="quest-player-hud-frame__line quest-player-hud-frame__line--right" />
          <span className="quest-player-hud-frame__line quest-player-hud-frame__line--bottom" />
          <span className="quest-player-hud-frame__line quest-player-hud-frame__line--left" />
          <FrameDiamond className="quest-player-hud-frame__side-diamond quest-player-hud-frame__side-diamond--left" />
          <FrameDiamond className="quest-player-hud-frame__side-diamond quest-player-hud-frame__side-diamond--right" />
          <FrameDiamond className="quest-player-hud-frame__base-diamond" />
        </>
      )}

      {hasCorners && CORNER_POSITIONS.map(position => <FrameCorner key={position} position={position} />)}

      <div className="quest-player-hud-frame__crest">
        {!hasFullFrame && (
          <>
            <span className="quest-player-hud-frame__stem quest-player-hud-frame__stem--left" />
            <span className="quest-player-hud-frame__stem quest-player-hud-frame__stem--right" />
          </>
        )}
        <FrameDiamond className="quest-player-hud-frame__plaque-diamond quest-player-hud-frame__plaque-diamond--left" />
        <FrameDiamond className="quest-player-hud-frame__plaque-diamond quest-player-hud-frame__plaque-diamond--right" />
        <svg className="quest-player-hud-frame__plaque" width="144" height="32" viewBox="0 0 144 32" focusable="false">
          <path d="M0 16 22 0h100l22 16-22 16H22Z" fill="var(--color-primary-medium)" />
          <path d="m5 16 18-13h98l18 13-18 13H23Z" fill="var(--color-cta-medium)" />
          <path d="M2 16 23 1.5h98L142 16" fill="none" stroke="var(--color-primary-soft)" />
          <path d="m2 16 21 14.5h98L142 16" fill="none" stroke="var(--color-primary-strong)" />
        </svg>
      </div>
    </div>
  );
}
