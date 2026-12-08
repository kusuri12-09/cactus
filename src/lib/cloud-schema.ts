import { z } from 'zod';
import { tableStyleSchema } from './table-style';

const id = z.string().min(1).max(128);
const text = z.string().max(256);
const image = z.string().max(2048);
export const referenceSchema = z.object({
  id,
  kind: z.enum(['link', 'file']),
  title: text,
  url: z.string().max(2048),
  size: z.number().int().nonnegative().max(20_000_000),
  name: text,
});
export const revisionSchema = z.object({
  id,
  number: z.number().int().positive(),
  title: text,
  description: text,
  tags: z.array(text).max(100),
  cover: image,
  subject: text,
  questions: z
    .array(
      z.object({
        id,
        type: z.enum(['ox', 'choice', 'short', 'blank']),
        title: text,
        passage: z.string().max(1000),
        material: z.string().max(1000),
        image,
        imageAlt: text,
        explanation: z.string().max(1000),
        tableStyle: tableStyleSchema.optional(),
        options: z.array(z.object({ id, text })).max(100),
        correct: z.array(id).max(100),
        fields: z
          .array(
            z.object({
              id,
              label: text,
              accepted: z.array(text).max(100),
              caseSensitive: z.boolean(),
            }),
          )
          .max(100),
      }),
    )
    .min(1)
    .max(100),
  references: z.array(referenceSchema).max(120),
  editor: text,
  createdAt: z.iso.datetime(),
  summary: text,
  rollbackFrom: z.number().int().positive().optional(),
});
export const bookSchema = z.object({
  id,
  authorId: id,
  author: text,
  certified: z.boolean(),
  deleted: z.boolean(),
  revisions: z.array(revisionSchema).min(1).max(10000),
});
export const attemptSchema = z.object({
  id: z.uuid(),
  ownerId: z.string().nullable(),
  workbookId: id,
  revision: revisionSchema,
  questionIds: z.array(id).min(1).max(100),
  answers: z.record(id, z.record(id, z.array(text).max(100))),
  checked: z.array(id).max(100),
  mode: z.enum(['instant', 'batch']),
  current: z.number().int().nonnegative(),
  completed: z.boolean(),
  startedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export const changeSchema = z.object({
  books: z.array(z.object({ book: bookSchema, expectedRevision: z.string().nullable() })).max(1),
  attempts: z
    .array(
      z.object({
        attempt: z.union([
          attemptSchema.omit({ revision: true }).extend({ revisionId: id }),
          attemptSchema,
        ]),
        expectedUpdatedAt: z.string().nullable(),
      }),
    )
    .max(100),
  votes: z
    .array(z.object({ bookId: id, value: z.union([z.literal(1), z.literal(-1), z.null()]) }))
    .max(1),
  profile: z.object({ nickname: text.trim().min(1), avatar: image }).optional(),
});
export type CloudChanges = z.infer<typeof changeSchema>;
