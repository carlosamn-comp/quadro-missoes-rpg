import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { Paginated } from '@repo/core/pagination';
import { clearDatabase, QuestsSeed } from '@repo/db/test';
import { API_PREFIX } from '#api/rest.config.js';
import type { Quest } from '#domain/model/quests.model.js';
import { checkEmptyList, checkErrors, checkPage } from '#test/checkers/checker.test.js';
import { checkQuests } from '#test/checkers/quests.checker.test.js';
import { RequestMaker } from '#test/request-maker.test.js';

describe('GET /quests', () => {
  const endpoint = `${API_PREFIX}/quests`;

  let requestMaker: RequestMaker<Paginated<Quest>>;

  beforeEach(() => {
    requestMaker = new RequestMaker();
  });

  afterEach(async () => {
    await clearDatabase();
  });

  it('should return an empty list when there are no quests', async () => {
    const response = await requestMaker.get({ endpoint });

    checkEmptyList(response.data);
  });

  it('should list quests ordered by newest first', async () => {
    const older = await QuestsSeed.insert({ createdAt: new Date('2026-01-01T00:00:00Z') });
    const newer = await QuestsSeed.insert({ createdAt: new Date('2026-01-02T00:00:00Z') });

    const response = await requestMaker.get({ endpoint });

    expect(response.data.count).toBe(2);
    checkQuests(response.data.nodes, [newer, older]);
  });

  it('should filter quests by status', async () => {
    const openQuest = await QuestsSeed.insert({ status: 'open' });
    await QuestsSeed.insert({ status: 'resolved' });

    const response = await requestMaker.get({ endpoint, query: { status: 'open' } });

    checkQuests(response.data.nodes, [openQuest]);
  });

  it('should paginate results using limit', async () => {
    await QuestsSeed.insertMany([{}, {}, {}]);

    const response = await requestMaker.get({ endpoint, query: { limit: 2 } });

    expect(response.data.nodes).toHaveLength(2);
    expect(response.data.count).toBe(3);
    checkPage(response.data.pageInfo, { limit: 2, hasNextPage: true });
  });

  describe('title search', () => {
    it('should filter quests by part of the title without searching descriptions', async () => {
      const matchingQuest = await QuestsSeed.insert({ title: 'Patrol the northern forest' });
      await QuestsSeed.insertMany([
        { title: 'Defeat the dragon' },
        { title: 'Explore the cave', description: 'Find the forest entrance' },
      ]);

      const response = await requestMaker.get({ endpoint, query: { search: 'forest' } });

      checkQuests(response.data.nodes, [matchingQuest]);
      expect(response.data.count).toBe(1);
      checkPage(response.data.pageInfo);
    });

    it.each(['FOREST', 'forest', 'FoReSt'])('should filter titles case-insensitively for %s', async search => {
      const matchingQuest = await QuestsSeed.insert({ title: 'Patrol the Forest' });
      await QuestsSeed.insert({ title: 'Defeat the dragon' });

      const response = await requestMaker.get({ endpoint, query: { search } });

      checkQuests(response.data.nodes, [matchingQuest]);
      expect(response.data.count).toBe(1);
    });

    it.each([
      ['a percent sign', '%', 'Collect 100% of the relics', 'Collect 100 gold pieces'],
      ['an underscore', '_', 'Explore sector_A', 'Explore sectorXA'],
      ['a backslash', '\\', 'Find C:\\guild\\maps', 'Find C:guildmaps'],
      ['a trailing backslash', 'ending\\', 'Follow the path ending\\', 'Follow the path ending%'],
      ['a backslash before percent', '\\%', 'Recover the token \\%', 'Recover the token %'],
      ['a backslash before underscore', '\\_', 'Recover the token \\_', 'Recover the token _'],
      ['combined pattern characters', '\\%_', 'Find the seal \\%_', 'Find the seal \\xA'],
    ])('should treat %s as literal title text', async (_name, search, title, otherTitle) => {
      const matchingQuest = await QuestsSeed.insert({ title });
      await QuestsSeed.insert({ title: otherTitle });

      const response = await requestMaker.get({ endpoint, query: { search } });

      checkQuests(response.data.nodes, [matchingQuest]);
      expect(response.data.count).toBe(1);
    });

    it.each(['open', 'in_progress', 'resolved'] as const)(
      'should combine title search with %s status',
      async status => {
        const matchingQuest = await QuestsSeed.insert({ title: 'Patrol the forest', status });
        await QuestsSeed.insert({ title: 'Defeat the dragon', status });
        for (const otherStatus of ['open', 'in_progress', 'resolved'] as const) {
          if (otherStatus !== status) {
            await QuestsSeed.insert({ title: 'Explore the forest', status: otherStatus });
          }
        }

        const response = await requestMaker.get({ endpoint, query: { search: 'forest', status } });

        checkQuests(response.data.nodes, [matchingQuest]);
        expect(response.data.count).toBe(1);
      },
    );

    it('should trim the search term before matching titles', async () => {
      const matchingQuest = await QuestsSeed.insert({ title: 'Patrol the forest' });
      await QuestsSeed.insert({ title: 'Defeat the dragon' });

      const response = await requestMaker.get({ endpoint, query: { search: ' \tforest\r\n ' } });

      checkQuests(response.data.nodes, [matchingQuest]);
      expect(response.data.count).toBe(1);
    });

    it.each(['', '   ', '\t\r\n', ' \u00a0 '])(
      'should ignore a blank search term %j while preserving status and pagination',
      async search => {
        const older = await QuestsSeed.insert({ status: 'open', createdAt: new Date('2026-01-01T00:00:00Z') });
        await QuestsSeed.insertMany([
          { status: 'open', createdAt: new Date('2026-01-02T00:00:00Z') },
          { status: 'resolved', createdAt: new Date('2026-01-03T00:00:00Z') },
        ]);

        const response = await requestMaker.get({ endpoint, query: { search, status: 'open', limit: 1, offset: 1 } });

        checkQuests(response.data.nodes, [older]);
        expect(response.data.count).toBe(2);
        checkPage(response.data.pageInfo, { limit: 1, offset: 1, hasPreviousPage: true });
      },
    );

    it('should accept a 200-character search term after trimming', async () => {
      const search = 'a'.repeat(200);
      const matchingQuest = await QuestsSeed.insert({ title: search });
      await QuestsSeed.insert({ title: 'Defeat the dragon' });

      const response = await requestMaker.get({ endpoint, query: { search: `  ${search}  ` } });

      checkQuests(response.data.nodes, [matchingQuest]);
      expect(response.data.count).toBe(1);
    });

    it('should reject a search term longer than 200 characters after trimming', async () => {
      const response = await requestMaker.get({
        endpoint,
        query: { search: `  ${'a'.repeat(201)}  ` },
        expectedStatus: 422,
      });

      checkErrors(response, [
        { code: 'VAL_01', message: 'Os dados enviados são inválidos. Por favor, reveja as informações.' },
      ]);
    });

    it.each([
      ['NUL', 'before\u0000after'],
      ['a control character', 'before\u0007after'],
      ['a leading vertical tab', '\u000bforest'],
      ['a trailing form feed', 'forest\u000c'],
      ['only invisible characters', ' \u200b\u200c\u2060\ufe0f '],
    ])('should reject %s in the search term using the existing text validation', async (_name, search) => {
      const response = await requestMaker.get({ endpoint, query: { search }, expectedStatus: 422 });

      checkErrors(response, [
        { code: 'VAL_01', message: 'Os dados enviados são inválidos. Por favor, reveja as informações.' },
      ]);
    });

    it('should treat quotes and SQL-like text as a literal search term', async () => {
      const search = "' OR 1=1 --";
      const matchingQuest = await QuestsSeed.insert({ title: `Find the rune ${search}` });
      await QuestsSeed.insert({ title: 'Defeat the dragon' });

      const response = await requestMaker.get({ endpoint, query: { search } });

      checkQuests(response.data.nodes, [matchingQuest]);
      expect(response.data.count).toBe(1);
    });

    it('should return an empty list when no titles match', async () => {
      await QuestsSeed.insert({ title: 'Defeat the dragon' });

      const response = await requestMaker.get({ endpoint, query: { search: 'forest' } });

      checkEmptyList(response.data);
    });

    it('should exclude deleted quests from matching results and counts', async () => {
      const matchingQuest = await QuestsSeed.insert({ title: 'Patrol the forest', status: 'open' });
      await QuestsSeed.insertMany([
        { title: 'Explore the forest', status: 'open', deletedAt: new Date() },
        { title: 'Defeat the dragon', status: 'open' },
        { title: 'Map the forest', status: 'resolved' },
      ]);

      const response = await requestMaker.get({ endpoint, query: { search: 'forest', status: 'open', limit: 1 } });

      checkQuests(response.data.nodes, [matchingQuest]);
      expect(response.data.count).toBe(1);
      checkPage(response.data.pageInfo, { limit: 1 });
    });

    it.each([
      [1, 1, true],
      [2, 0, false],
      [3, -1, false],
    ] as const)(
      'should combine search, status and pagination at offset %d with filtered counts',
      async (offset, expectedIndex, hasNextPage) => {
        const matchingQuests = await QuestsSeed.insertMany([
          { title: 'Patrol the forest', status: 'open', createdAt: new Date('2026-01-01T00:00:00Z') },
          { title: 'Explore the forest', status: 'open', createdAt: new Date('2026-01-03T00:00:00Z') },
          { title: 'Map the forest', status: 'open', createdAt: new Date('2026-01-05T00:00:00Z') },
        ]);
        await QuestsSeed.insertMany([
          { title: 'Defeat the dragon', status: 'open', createdAt: new Date('2026-01-02T00:00:00Z') },
          { title: 'Leave the forest', status: 'resolved', createdAt: new Date('2026-01-04T00:00:00Z') },
          {
            title: 'Burn the forest',
            status: 'open',
            createdAt: new Date('2026-01-06T00:00:00Z'),
            deletedAt: new Date(),
          },
        ]);

        const response = await requestMaker.get({
          endpoint,
          query: { search: 'forest', status: 'open', limit: 1, offset },
        });

        checkQuests(response.data.nodes, expectedIndex < 0 ? [] : [matchingQuests[expectedIndex]!]);
        expect(response.data.count).toBe(3);
        checkPage(response.data.pageInfo, { limit: 1, offset, hasNextPage, hasPreviousPage: true });
      },
    );
  });
});
