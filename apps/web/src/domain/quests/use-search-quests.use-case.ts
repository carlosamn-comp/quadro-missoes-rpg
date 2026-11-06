import { ApiError } from '@core/http/http-client';
import { listQuests } from '@data/quests/quests.datasource';
import type { Quest } from '@domain/model/quest.model';
import { useEffect, useState } from 'react';

const SEARCH_DELAY_MS = 300;
const PAGE_SIZE = 100;

interface SearchQuestsResult {
  matchingIds: ReadonlySet<string> | null;
  isLoading: boolean;
  error: ApiError | null;
}

interface SearchState extends SearchQuestsResult {
  term: string;
  sourceQuests: readonly Quest[];
}

export function useSearchQuests(search: string, sourceQuests: readonly Quest[]): SearchQuestsResult {
  const term = search.trim();
  const [state, setState] = useState<SearchState>({
    term: '',
    sourceQuests,
    matchingIds: null,
    isLoading: false,
    error: null,
  });

  useEffect(() => {
    if (!term) {
      setState({ term, sourceQuests, matchingIds: null, isLoading: false, error: null });
      return;
    }

    const request = new AbortController();
    // Keep the last complete result visible while the new term or refreshed list is being searched.
    setState(current => ({ ...current, term, sourceQuests, isLoading: true, error: null }));

    const load = async () => {
      try {
        const matchingIds = new Set<string>();
        let offset = 0;
        let hasNextPage = true;

        while (hasNextPage && !request.signal.aborted) {
          const page = await listQuests({ search: term, limit: PAGE_SIZE, offset }, request.signal);
          for (const quest of page.nodes) {
            matchingIds.add(quest.id);
          }
          hasNextPage = page.pageInfo.hasNextPage;
          offset += PAGE_SIZE;
        }

        if (!request.signal.aborted) {
          setState({ term, sourceQuests, matchingIds, isLoading: false, error: null });
        }
      } catch (err) {
        if (!request.signal.aborted) {
          setState(current => ({
            ...current,
            isLoading: false,
            error: err instanceof ApiError ? err : new ApiError('Falha ao buscar as missões'),
          }));
        }
      }
    };

    const timer = setTimeout(() => void load(), SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [term, sourceQuests]);

  if (!term) {
    return { matchingIds: null, isLoading: false, error: null };
  }

  // A changed input is pending even before its Effect runs; an older empty result must not flash as final.
  const isCurrent = state.term === term && state.sourceQuests === sourceQuests;
  return {
    matchingIds: state.matchingIds,
    isLoading: !isCurrent || state.isLoading,
    error: isCurrent ? state.error : null,
  };
}
