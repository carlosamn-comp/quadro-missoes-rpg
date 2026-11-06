import { style as buttonStyle } from '@atomic/atm.button/button.component.style';
import { TextInput } from '@atomic/atm.text-input';
import { InputLabel } from '@atomic/atm.typography';
import type { QuestDifficulty } from '@domain/model/quest.model';
import type { QuestSortOrder } from '@domain/quests/sort-quests';
import { QUEST_DIFFICULTY_LABEL } from './quest-presentation';

interface QuestBoardToolbarProps {
  sortOrder: QuestSortOrder;
  onSortOrderChange: (order: QuestSortOrder) => void;
  selectedDifficulties: readonly QuestDifficulty[];
  onDifficultyToggle: (difficulty: QuestDifficulty) => void;
  search: string;
  onSearchChange: (value: string) => void;
}

export function QuestBoardToolbar({
  sortOrder,
  onSortOrderChange,
  selectedDifficulties,
  onDifficultyToggle,
  search,
  onSearchChange,
}: QuestBoardToolbarProps) {
  return (
    <div className="mb-md flex flex-wrap items-end gap-md">
      <div className="flex w-full flex-col gap-xs sm:w-auto">
        <InputLabel htmlFor="quest-sort-order">Ordenar por</InputLabel>
        <select
          id="quest-sort-order"
          value={sortOrder}
          onChange={event => onSortOrderChange(event.target.value as QuestSortOrder)}
          className="border-background-strong bg-pergaminho-campo text-neutral-strong font-primary h-[44px] min-w-[180px] rounded-[4px] border px-sm text-sm focus:ring-2 focus:ring-primary/50 focus:outline-hidden dark:border-neutral-soft">
          <option value="recent">Mais recentes</option>
          <option value="xp-asc">XP crescente</option>
          <option value="xp-desc">XP decrescente</option>
        </select>
      </div>
      <fieldset className="min-w-0">
        <legend className="text-neutral-xstrong mb-xs text-sm font-medium">Dificuldade</legend>
        <div className="flex flex-wrap gap-xs">
          {Object.entries(QUEST_DIFFICULTY_LABEL).map(([value, label]) => {
            const difficulty = value as QuestDifficulty;
            const isSelected = selectedDifficulties.includes(difficulty);
            return (
              <button
                key={difficulty}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onDifficultyToggle(difficulty)}
                className={buttonStyle({
                  variant: 'secondary',
                  outlined: !isSelected,
                  className: 'dark:border-neutral-soft',
                })}>
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex w-full flex-col gap-xs sm:w-auto sm:flex-1">
        <InputLabel htmlFor="quest-search">Buscar missões</InputLabel>
        <TextInput
          id="quest-search"
          type="search"
          value={search}
          maxLength={200}
          placeholder="Buscar pelo título"
          className="bg-pergaminho-campo dark:border-neutral-soft dark:bg-pergaminho-campo dark:placeholder:text-tinta-3"
          onChange={eventOrValue =>
            onSearchChange(typeof eventOrValue === 'string' ? eventOrValue : eventOrValue.target.value)
          }
        />
      </div>
    </div>
  );
}
