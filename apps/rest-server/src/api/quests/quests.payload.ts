import type { Paginated } from '@repo/core/pagination';
import { type ZodType, z } from 'zod';
import { PageRequest, PaginatedResponse } from '#api/common/common.payload.js';
import {
  QUEST_DIFFICULTIES,
  QUEST_STATUSES,
  type Quest,
  type QuestInput,
  type QuestUpdateInput,
} from '#domain/model/quests.model.js';
import type { ListQuestsInput } from '#domain/quests/list-quests.use-case.js';

export const QuestStatusEnum = z.enum(QUEST_STATUSES);
export const QuestDifficultyEnum = z.enum(QUEST_DIFFICULTIES);

const QuestText = z
  .string()
  .refine(value => value.isWellFormed(), 'O texto contém caracteres Unicode inválidos.')
  .refine(value => !/\p{Cc}/u.test(value.replace(/[\t\n\r]/g, '')), 'O texto contém caracteres de controle inválidos.')
  .trim()
  .min(1)
  .refine(
    value => /[^\s\p{Default_Ignorable_Code_Point}\p{Cf}]/u.test(value),
    'Informe um texto com conteúdo visível.',
  );

export const QuestTitle = QuestText.max(200);
export const QuestDescription = QuestText.max(5000);

const QuestSearch = z.preprocess(
  value => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  QuestTitle.optional(),
);

export const QuestResponse = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    status: QuestStatusEnum,
    difficulty: QuestDifficultyEnum,
    xpReward: z.number().int().nonnegative(),
    createdAt: z.date(),
  })
  .meta({ id: 'QuestResponse' }) satisfies ZodType<Quest>;

export const QuestRequest = z.object({
  title: QuestTitle,
  description: QuestDescription,
  difficulty: QuestDifficultyEnum.default('normal'),
}) satisfies ZodType<QuestInput>;

export const QuestUpdateRequest = z
  .object({
    title: QuestTitle.optional(),
    description: QuestDescription.optional(),
    difficulty: QuestDifficultyEnum.optional(),
    status: QuestStatusEnum.optional(),
  })
  .refine(
    input => Object.values(input).some(value => value !== undefined),
    'Informe ao menos um campo para atualizar a missão.',
  ) satisfies ZodType<QuestUpdateInput>;

export const QuestParams = z.object({
  id: z
    .string()
    .startsWith('q_')
    .refine(value => value.isWellFormed() && !value.includes('\u0000'), 'O identificador da missão é inválido.'),
});

export const QuestsQuery = PageRequest.safeExtend({
  status: QuestStatusEnum.optional(),
  search: QuestSearch,
}) satisfies ZodType<ListQuestsInput>;

export const QuestsResponse = PaginatedResponse(QuestResponse).meta({ id: 'QuestsResponse' }) satisfies ZodType<
  Paginated<Quest>
>;
