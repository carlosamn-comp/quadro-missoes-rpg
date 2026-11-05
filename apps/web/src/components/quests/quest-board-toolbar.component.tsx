import { InputLabel } from '@atomic/atm.typography';
import type { QuestSortOrder } from '@domain/quests/sort-quests';

interface QuestBoardToolbarProps {
  sortOrder: QuestSortOrder;
  onSortOrderChange: (order: QuestSortOrder) => void;
}

export function QuestBoardToolbar({ sortOrder, onSortOrderChange }: QuestBoardToolbarProps) {
  return (
    <div className="mb-md flex flex-wrap items-end gap-md">
      <div className="flex w-full flex-col gap-xs sm:w-auto">
        <InputLabel htmlFor="quest-sort-order">Ordenar por</InputLabel>
        <select
          id="quest-sort-order"
          value={sortOrder}
          onChange={event => onSortOrderChange(event.target.value as QuestSortOrder)}
          className="border-background-strong text-neutral-strong font-primary h-[44px] min-w-[180px] rounded-[4px] border bg-[#f5ecd6] px-sm text-sm focus:ring-2 focus:ring-primary/50 focus:outline-hidden">
          <option value="recent">Mais recentes</option>
          <option value="xp-asc">XP crescente</option>
          <option value="xp-desc">XP decrescente</option>
        </select>
      </div>
    </div>
  );
}
