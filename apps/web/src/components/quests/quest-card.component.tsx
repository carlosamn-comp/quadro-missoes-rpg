import { FaIcon } from '@atomic/atm.fa-icon';
import type { Quest, QuestStatus } from '@domain/model/quest.model';
import { style } from './quest-card.component.style';
import { ADVANCE_LABEL, QUEST_DIFFICULTY_LABEL, formatQuestAge } from './quest-presentation';

interface QuestCardProps {
  quest: Quest;
  columnStatus: QuestStatus;
  onAdvance: (quest: Quest) => void;
  onEdit: (quest: Quest) => void;
  onRemove: (quest: Quest) => void;
  isPending: boolean;
}

export function QuestCard(props: QuestCardProps) {
  const { quest, columnStatus, onAdvance, onEdit, onRemove, isPending } = props;
  const advanceLabel = ADVANCE_LABEL[columnStatus];
  const classes = style({ columnStatus });

  return (
    <article className={classes.card()}>
      <div className={classes.header()}>
        <h3 className={classes.title()}>{quest.title}</h3>
        <div className={classes.actions()}>
          <button
            type="button"
            aria-label={`Editar missão: ${quest.title}`}
            onClick={() => onEdit(quest)}
            disabled={isPending}
            className={classes.editButton()}>
            Editar
          </button>
          <button
            type="button"
            aria-label={`Remover missão: ${quest.title}`}
            onClick={() => onRemove(quest)}
            disabled={isPending}
            className={classes.removeButton()}>
            Remover
          </button>
        </div>
      </div>
      <p className={classes.description()}>{quest.description}</p>
      <div className={classes.tags()}>
        <span className={classes.difficulty()}>{QUEST_DIFFICULTY_LABEL[quest.difficulty]}</span>
      </div>
      <div className={classes.footer()}>
        <span className={classes.meta()}>
          <FaIcon.StarFull className={classes.xpIcon()} />
          {quest.xpReward} XP
        </span>
        <span className={classes.meta()}>{formatQuestAge(quest.createdAt)}</span>
      </div>
      {advanceLabel ? (
        <button type="button" onClick={() => onAdvance(quest)} disabled={isPending} className={classes.advanceButton()}>
          {advanceLabel}
        </button>
      ) : (
        <div className={classes.completed()}>
          <FaIcon.Check className={classes.completedIcon()} />
          Cantada pelos bardos
        </div>
      )}
    </article>
  );
}
