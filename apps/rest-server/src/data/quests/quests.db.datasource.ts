import type { PageInput, Paginated } from '@repo/core/pagination';
import { buildPageInfo } from '@repo/core/pagination';
import { DatabaseIdGenerator, dbClient, type QuestEntity, questTable } from '@repo/db';
import { and, count, eq, ilike, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  QUEST_DIFFICULTIES,
  QUEST_STATUSES,
  type QuestData,
  type QuestInput,
  type QuestStatus,
  type QuestUpdateInput,
} from '#domain/model/quests.model.js';

const EXTERNAL_ID_PREFIX = 'q_';

// The columns are plain varchar, so values are checked here instead of trusting a cast.
const StatusColumn = z.enum(QUEST_STATUSES);
const DifficultyColumn = z.enum(QUEST_DIFFICULTIES);

export const QuestsDbDatasource = {
  async create(input: QuestInput): Promise<QuestData> {
    const id = DatabaseIdGenerator.generate(EXTERNAL_ID_PREFIX);
    const createdAt = new Date();

    const [quest] = await dbClient
      .insert(questTable)
      .values({ ...input, id, createdAt })
      .returning();

    return toQuestData(quest!);
  },

  async findOneById(id: string): Promise<QuestData | null> {
    const quest = await dbClient.query.questTable.findFirst({ where: { id, deletedAt: { isNull: true } } });
    return quest ? toQuestData(quest) : null;
  },

  async updateById(id: string, input: QuestUpdateInput): Promise<QuestData | null> {
    const [quest] = await dbClient
      .update(questTable)
      .set({ title: input.title, description: input.description, difficulty: input.difficulty, status: input.status })
      .where(and(eq(questTable.id, id), isNull(questTable.deletedAt)))
      .returning();

    return quest ? toQuestData(quest) : null;
  },

  async softDeleteById(id: string): Promise<QuestData | null> {
    const [quest] = await dbClient
      .update(questTable)
      .set({ deletedAt: new Date() })
      .where(and(eq(questTable.id, id), isNull(questTable.deletedAt)))
      .returning();

    return quest ? toQuestData(quest) : null;
  },

  async findMany(
    status: QuestStatus | undefined,
    search: string | undefined,
    page: PageInput,
  ): Promise<Paginated<QuestData>> {
    const offset = page.offset ?? 0;
    // Escape LIKE metacharacters before adding the substring wildcards.
    const titlePattern = search ? `%${search.replace(/[\\%_]/g, character => `\\${character}`)}%` : undefined;

    const [nodes, totalItems] = await Promise.all([
      dbClient.query.questTable.findMany({
        where: {
          deletedAt: { isNull: true },
          ...(status ? { status } : {}),
          ...(titlePattern ? { title: { ilike: titlePattern } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        limit: page.limit,
        offset,
      }),
      countActiveQuests(status, titlePattern),
    ]);

    return { nodes: nodes.map(toQuestData), count: totalItems, pageInfo: buildPageInfo(page, totalItems) };
  },
};

function toQuestData(entity: QuestEntity): QuestData {
  return {
    id: entity.id,
    title: entity.title,
    description: entity.description,
    status: StatusColumn.parse(entity.status),
    difficulty: DifficultyColumn.parse(entity.difficulty),
    createdAt: entity.createdAt,
  };
}

async function countActiveQuests(status?: QuestStatus, titlePattern?: string): Promise<number> {
  const where = and(
    isNull(questTable.deletedAt),
    status ? eq(questTable.status, status) : undefined,
    titlePattern ? ilike(questTable.title, titlePattern) : undefined,
  );

  const [row] = await dbClient.select({ value: count() }).from(questTable).where(where);
  return row!.value;
}
