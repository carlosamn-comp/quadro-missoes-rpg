import type { ApiError } from '@core/http/http-client';
import type { Quest, QuestStatus } from '@domain/model/quest.model';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUpdateQuest } from './use-update-quest.use-case';

interface StatusChange {
  status: QuestStatus;
  confirmed: boolean;
}

interface UseAdvanceQuestResult {
  quests: Quest[];
  advanceQuest: (id: string, status: QuestStatus) => Promise<void>;
  pendingQuestIds: ReadonlySet<string>;
  error: ApiError | null;
}

export function useAdvanceQuest(serverQuests: Quest[], refetch: () => void): UseAdvanceQuestResult {
  const { updateQuest, error } = useUpdateQuest();
  const [statusChanges, setStatusChanges] = useState(new Map<string, StatusChange>());
  // The ref locks immediately, including multiple calls before React renders the pending state.
  const pendingIdsRef = useRef(new Set<string>());

  useEffect(() => {
    const synchronizedIds = [...statusChanges].filter(([id, change]) => {
      const quest = serverQuests.find(quest => quest.id === id);
      return change.confirmed && (!quest || quest.status === change.status);
    });
    if (synchronizedIds.length === 0) {
      return;
    }

    for (const [id] of synchronizedIds) {
      pendingIdsRef.current.delete(id);
    }
    setStatusChanges(current => {
      const next = new Map(current);
      for (const [id, change] of synchronizedIds) {
        if (next.get(id) === change) {
          next.delete(id);
        }
      }
      return next;
    });
  }, [serverQuests, statusChanges]);

  const advanceQuest = async (id: string, status: QuestStatus): Promise<void> => {
    if (pendingIdsRef.current.has(id)) {
      return;
    }

    pendingIdsRef.current.add(id);
    setStatusChanges(current => new Map(current).set(id, { status, confirmed: false }));

    const updated = await updateQuest(id, { status });
    if (!updated) {
      pendingIdsRef.current.delete(id);
      // Removing only this override preserves other pending moves and refreshed quest fields.
      setStatusChanges(current => {
        const next = new Map(current);
        next.delete(id);
        return next;
      });
      return;
    }

    // Keep the override until a refreshed list acknowledges the PATCH, avoiding a backward flash.
    setStatusChanges(current => new Map(current).set(id, { status: updated.status, confirmed: true }));
    refetch();
  };

  const quests = useMemo(
    () =>
      serverQuests.map(quest => {
        const change = statusChanges.get(quest.id);
        return change ? { ...quest, status: change.status } : quest;
      }),
    [serverQuests, statusChanges],
  );
  const pendingQuestIds = useMemo(() => new Set(statusChanges.keys()), [statusChanges]);

  return { quests, advanceQuest, pendingQuestIds, error };
}
