import type { ApiError } from '@core/http/http-client';
import type { Quest, QuestStatus } from '@domain/model/quest.model';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUpdateQuest } from './use-update-quest.use-case';

interface StatusChange {
  status: QuestStatus;
  isPending: boolean;
}

interface UseAdvanceQuestResult {
  quests: Quest[];
  advanceQuest: (id: string, status: QuestStatus) => Promise<void>;
  pendingQuestIds: ReadonlySet<string>;
  error: ApiError | null;
}

export function useAdvanceQuest(serverQuests: Quest[], refetch: () => Promise<boolean>): UseAdvanceQuestResult {
  const { updateQuest, error } = useUpdateQuest();
  const [statusChanges, setStatusChanges] = useState(new Map<string, StatusChange>());
  // The ref locks immediately, including multiple calls before React renders the pending state.
  const pendingIdsRef = useRef(new Set<string>());
  const serverQuestsRef = useRef(serverQuests);

  useEffect(() => {
    serverQuestsRef.current = serverQuests;
    // A later successful read replaces fallbacks retained after a failed or cancelled refresh.
    setStatusChanges(current => {
      const next = new Map([...current].filter(([, change]) => change.isPending));
      return next.size === current.size ? current : next;
    });
  }, [serverQuests]);

  const advanceQuest = async (id: string, status: QuestStatus): Promise<void> => {
    if (pendingIdsRef.current.has(id)) {
      return;
    }

    const previousChange = statusChanges.get(id);
    const previousQuests = serverQuests;
    pendingIdsRef.current.add(id);
    setStatusChanges(current => new Map(current).set(id, { status, isPending: true }));

    const updated = await updateQuest(id, { status });
    if (!updated) {
      pendingIdsRef.current.delete(id);
      // Removing only this override preserves other pending moves and refreshed quest fields.
      setStatusChanges(current => {
        const next = new Map(current);
        if (previousChange && serverQuestsRef.current === previousQuests) {
          next.set(id, previousChange);
        } else {
          next.delete(id);
        }
        return next;
      });
      return;
    }

    setStatusChanges(current => new Map(current).set(id, { status: updated.status, isPending: true }));
    const refreshSnapshot = serverQuestsRef.current;
    let refreshed = false;
    try {
      // This read starts after the PATCH: even a different status is authoritative.
      refreshed = await refetch();
    } finally {
      pendingIdsRef.current.delete(id);
      setStatusChanges(current => {
        const next = new Map(current);
        if (refreshed || serverQuestsRef.current !== refreshSnapshot) {
          next.delete(id);
        } else {
          // Keep the confirmed status on read failure, but allow every card action again.
          next.set(id, { status: updated.status, isPending: false });
        }
        return next;
      });
    }
  };

  const quests = useMemo(
    () =>
      serverQuests.map(quest => {
        const change = statusChanges.get(quest.id);
        return change ? { ...quest, status: change.status } : quest;
      }),
    [serverQuests, statusChanges],
  );
  const pendingQuestIds = useMemo(
    () => new Set([...statusChanges].filter(([, change]) => change.isPending).map(([id]) => id)),
    [statusChanges],
  );

  return { quests, advanceQuest, pendingQuestIds, error };
}
