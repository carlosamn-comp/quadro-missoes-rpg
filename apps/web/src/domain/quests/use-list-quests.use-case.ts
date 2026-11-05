import { ApiError } from '@core/http/http-client';
import { listQuests } from '@data/quests/quests.datasource';
import type { Quest } from '@domain/model/quest.model';
import { useCallback, useEffect, useRef, useState } from 'react';

const BOARD_SIZE = 100;

interface UseListQuestsResult {
  quests: Quest[];
  isLoading: boolean;
  error: ApiError | null;
  refetch: () => Promise<boolean>;
}

export function useListQuests(): UseListQuestsResult {
  const [quests, setQuests] = useState<Quest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const load = useCallback(async (): Promise<boolean> => {
    // Only the latest request may update the state: a slower, older response must not overwrite it.
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;

    setIsLoading(true);
    setError(null);

    try {
      const allQuests: Quest[] = [];
      let offset = 0;
      let hasNextPage = true;

      while (hasNextPage && !request.signal.aborted) {
        const result = await listQuests({ limit: BOARD_SIZE, offset }, request.signal);
        allQuests.push(...result.nodes);
        hasNextPage = result.pageInfo.hasNextPage;
        offset += BOARD_SIZE;
      }

      if (!request.signal.aborted) {
        setQuests(allQuests);
        return true;
      }
    } catch (err) {
      if (!request.signal.aborted) {
        setError(err instanceof ApiError ? err : new ApiError('Falha ao carregar as missões'));
      }
    } finally {
      if (!request.signal.aborted) {
        setIsLoading(false);
      }
    }
    return false;
  }, []);

  useEffect(() => {
    load();
    return () => requestRef.current?.abort();
  }, [load]);

  return { quests, isLoading, error, refetch: load };
}
