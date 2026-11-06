import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQuest, deleteQuest, listQuests, updateQuest } from './quests.datasource';

const QUEST_RESPONSE = {
  id: 'q_1',
  title: 'Enfrentar o dragão',
  description: 'Derrote a besta',
  status: 'open',
  difficulty: 'normal',
  xpReward: 25,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function mockFetchOnce(body: unknown) {
  const response = { ok: true, status: 200, json: async () => body } as Response;
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('listQuests', () => {
  it('requests /quests with no query string when no params are given', async () => {
    mockFetchOnce({
      nodes: [QUEST_RESPONSE],
      count: 1,
      pageInfo: { limit: 10, offset: 0, hasNextPage: false, hasPreviousPage: false },
    });

    await listQuests();

    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/quests$/), expect.anything());
  });

  it('builds the query string from status/limit/offset', async () => {
    mockFetchOnce({
      nodes: [],
      count: 0,
      pageInfo: { limit: 5, offset: 10, hasNextPage: false, hasPreviousPage: false },
    });

    await listQuests({ status: 'open', limit: 5, offset: 10 });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/quests\?status=open&limit=5&offset=10$/),
      expect.anything(),
    );
  });

  it('throws when the response does not match the Quest schema', async () => {
    mockFetchOnce({
      nodes: [{ ...QUEST_RESPONSE, status: 'not-a-real-status' }],
      count: 1,
      pageInfo: { limit: 10, offset: 0, hasNextPage: false, hasPreviousPage: false },
    });

    await expect(listQuests()).rejects.toThrow();
  });

  it('encodes literal search text with status and pagination and forwards the abort signal', async () => {
    mockFetchOnce({
      nodes: [],
      count: 0,
      pageInfo: { limit: 100, offset: 100, hasNextPage: false, hasPreviousPage: true },
    });
    const search = " O'Brien + %_\\ & 日本語 ";
    const controller = new AbortController();

    await listQuests({ search, status: 'open', limit: 100, offset: 100 }, controller.signal);

    const url = new URL(vi.mocked(fetch).mock.calls[0]![0] as string);
    expect(url.pathname).toBe('/api/v1/quests');
    expect(Object.fromEntries(url.searchParams)).toEqual({ search, status: 'open', limit: '100', offset: '100' });
    expect(fetch).toHaveBeenCalledWith(url.toString(), expect.objectContaining({ signal: controller.signal }));
  });

  it('omits an empty search parameter', async () => {
    mockFetchOnce({
      nodes: [],
      count: 0,
      pageInfo: { limit: 10, offset: 0, hasNextPage: false, hasPreviousPage: false },
    });

    await listQuests({ search: '' });

    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/quests$/), expect.anything());
  });
});

describe('createQuest', () => {
  it.each([
    ['easy', 10],
    ['normal', 25],
    ['high', 50],
  ] as const)('POSTs %s difficulty as JSON and returns the parsed quest', async (difficulty, xpReward) => {
    const questResponse = { ...QUEST_RESPONSE, difficulty, xpReward };
    mockFetchOnce(questResponse);
    const input = { title: 'Enfrentar o dragão', description: 'Derrote a besta', difficulty };

    const result = await createQuest(input);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/quests$/),
      expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }),
    );
    expect(result).toEqual(questResponse);
  });

  it('POSTs the input as JSON and returns the parsed quest', async () => {
    mockFetchOnce(QUEST_RESPONSE);

    const result = await createQuest({ title: 'Enfrentar o dragão', description: 'Derrote a besta' });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/quests$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ title: 'Enfrentar o dragão', description: 'Derrote a besta' }),
      }),
    );
    expect(result).toEqual(QUEST_RESPONSE);
  });
});

describe('deleteQuest', () => {
  it('DELETEs the quest without a request body and returns the parsed JSON quest', async () => {
    mockFetchOnce(QUEST_RESPONSE);

    const result = await deleteQuest(QUEST_RESPONSE.id);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/quests\/q_1$/),
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.body).toBeUndefined();
    expect(result).toEqual(QUEST_RESPONSE);
  });

  it('throws when the deletion response does not match the Quest schema', async () => {
    mockFetchOnce({ ...QUEST_RESPONSE, status: 'not-a-real-status' });

    await expect(deleteQuest(QUEST_RESPONSE.id)).rejects.toThrow();
  });

  it('propagates a 404 API error instead of returning a deleted quest', async () => {
    const response = {
      ok: false,
      status: 404,
      json: async () => ({ errors: [{ code: 'QST_01', message: 'Missão não encontrada.' }] }),
    } as Response;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

    await expect(deleteQuest(QUEST_RESPONSE.id)).rejects.toEqual(
      expect.objectContaining({ code: 'QST_01', message: 'Missão não encontrada.' }),
    );
  });
});

describe('updateQuest', () => {
  it.each(['in_progress', 'resolved'] as const)(
    'PATCHes status %s as JSON and returns the parsed quest',
    async status => {
      const questResponse = { ...QUEST_RESPONSE, status };
      mockFetchOnce(questResponse);

      const result = await updateQuest(QUEST_RESPONSE.id, { status });

      expect(fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/v1\/quests\/q_1$/),
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status }) }),
      );
      expect(result).toEqual(questResponse);
    },
  );

  it('sends only the supplied editable fields without adding a status or defaults', async () => {
    const input = { title: 'Novo desafio', difficulty: 'high' as const };
    const questResponse = { ...QUEST_RESPONSE, ...input, xpReward: 50 };
    mockFetchOnce(questResponse);

    const result = await updateQuest(QUEST_RESPONSE.id, input);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/quests\/q_1$/),
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify(input) }),
    );
    expect(result).toEqual(questResponse);
  });

  it('throws when the response does not match the Quest schema', async () => {
    mockFetchOnce({ ...QUEST_RESPONSE, status: 'not-a-real-status' });

    await expect(updateQuest(QUEST_RESPONSE.id, { status: 'in_progress' })).rejects.toThrow();
  });

  it('propagates the API error instead of returning a quest', async () => {
    const response = {
      ok: false,
      status: 404,
      json: async () => ({ errors: [{ code: 'QST_01', message: 'Missão não encontrada' }] }),
    } as Response;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

    await expect(updateQuest(QUEST_RESPONSE.id, { status: 'in_progress' })).rejects.toThrow('Missão não encontrada');
  });
});
