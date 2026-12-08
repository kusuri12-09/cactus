import { z } from 'zod';
import { BLANK_KEYS, newQuestion, validateRevision, type Revision } from './domain';
import { tableStyleSchema } from './table-style';

const text = z.string().trim().min(1).max(256);
const key = text.max(128).regex(/^[A-Za-z0-9ㄱ-ㅎ_-]+$/);
const field = z.strictObject({
  key,
  label: text.optional(),
  answers: z.array(text).min(1).max(100),
  caseSensitive: z.boolean().default(false),
});
const common = {
  number: z.number().int().min(1).max(100).optional(),
  title: text,
  passage: z
    .string()
    .max(1000)
    .default('')
    .describe(
      'Markdown 지문. 표의 시각·단계는 세로 행으로 배치하고 합계·긴 답은 표 밖에 작성하세요. 서로 다른 기준의 표는 나눠 작성하세요.',
    ),
  material: z.string().max(1000).default(''),
  explanation: z.string().trim().min(1).max(1000),
  tableStyle: tableStyleSchema.optional(),
};
export const WORKBOOK_IMPORT_VERSION = 1;
export const workbookImportSchema = z.strictObject({
  title: text.optional(),
  description: z.string().max(256).optional(),
  tags: z.array(text).max(100).optional(),
  references: z
    .array(z.strictObject({ title: text, url: z.url().max(2048) }))
    .max(100)
    .optional(),
  questions: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({ ...common, type: z.literal('ox'), answer: z.boolean() }),
        z.strictObject({
          ...common,
          type: z.literal('choice'),
          options: z.array(z.strictObject({ key, text })).min(2).max(100),
          answers: z.array(key).min(1).max(100),
        }),
        z.strictObject({
          ...common,
          type: z.literal('short'),
          fields: z.array(field).min(1).max(100),
        }),
        z.strictObject({
          ...common,
          type: z.literal('blank'),
          fields: z
            .array(field.extend({ key: z.enum(BLANK_KEYS) }))
            .min(1)
            .max(BLANK_KEYS.length),
        }),
      ]),
    )
    .min(1)
    .max(100),
});

export const workbookExample = {
  title: '빅데이터 분석 기말 대비',
  tags: ['빅데이터', '기말고사'],
  questions: [
    {
      type: 'ox',
      title: '평균은 이상치의 영향을 받는다.',
      answer: true,
      explanation: '극단적인 값이 포함되면 평균이 크게 달라질 수 있습니다.',
    },
  ],
};

export const workbookUpdateSchema = workbookImportSchema.extend({
  questions: workbookImportSchema.shape.questions.optional(),
});

export function importWorkbook(input: unknown, draft?: Revision): Revision {
  const parsed = (draft ? workbookUpdateSchema : workbookImportSchema).safeParse(input);
  if (!parsed.success)
    throw new Error(
      parsed.error.issues
        .map((issue) => `${issue.path.join('.') || '문제집'}: ${issue.message}`)
        .join('\n'),
    );
  const data = { ...parsed.data, questions: parsed.data.questions ?? [] };
  const numbers = data.questions.flatMap(({ number }) => (number === undefined ? [] : [number]));
  if (new Set(numbers).size !== numbers.length)
    throw new Error('같은 문제 번호를 두 번 지정할 수 없어요.');
  if (numbers.some((number) => number > (draft?.questions.length ?? 0)))
    throw new Error('수정 화면에 표시된 기존 문제 번호를 입력해주세요.');
  const questions = data.questions.map((item, index) => {
    if (
      item.type === 'choice' &&
      (new Set(item.options.map((option) => option.key)).size !== item.options.length ||
        new Set(item.answers).size !== item.answers.length ||
        item.answers.some((answer) => !item.options.some((option) => option.key === answer)))
    )
      throw new Error(
        `questions.${index}: 보기 식별자는 중복 없이, 정답은 보기 중에서 선택해주세요.`,
      );
    if (
      (item.type === 'short' || item.type === 'blank') &&
      new Set(item.fields.map((answer) => answer.key)).size !== item.fields.length
    )
      throw new Error(`questions.${index}.fields: 답안 식별자가 중복됩니다.`);
    return {
      ...newQuestion(item.type),
      ...commonValues(item),
      correct:
        item.type === 'ox' ? [item.answer ? 'O' : 'X'] : item.type === 'choice' ? item.answers : [],
      options:
        item.type === 'choice'
          ? item.options.map((option) => ({ id: option.key, text: option.text }))
          : [],
      fields:
        item.type === 'short' || item.type === 'blank'
          ? item.fields.map((answer) => ({
              id: answer.key,
              label: answer.label ?? answer.key,
              accepted: answer.answers,
              caseSensitive: answer.caseSensitive,
            }))
          : [],
    };
  });
  const revision: Revision = {
    id: crypto.randomUUID(),
    number: 1,
    title: data.title ?? (draft?.title || '제목 없는 문제집'),
    description: data.description ?? '',
    tags: data.tags ?? [],
    cover: '',
    subject: 'data',
    questions,
    references: (data.references ?? []).map((reference) => ({
      ...reference,
      id: crypto.randomUUID(),
      kind: 'link',
      size: 0,
      name: '',
    })),
    editor: '',
    createdAt: '',
    summary: 'JSON으로 문제집을 만들었어요.',
  };
  const error = validateRevision({
    ...revision,
    questions: questions.length ? questions : (draft?.questions ?? []),
  });
  if (error) throw new Error(error);
  if (!draft) return revision;
  const replacements = new Map(
    data.questions.flatMap(({ number }, index) =>
      number === undefined ? [] : [[number, questions[index]] as const],
    ),
  );
  const merged = [
    ...draft.questions.map((question, index) => {
      const replacement = replacements.get(index + 1);
      return replacement
        ? { ...replacement, id: question.id, image: question.image, imageAlt: question.imageAlt }
        : question;
    }),
    ...questions.filter((_, index) => data.questions[index].number === undefined),
  ];
  if (merged.length > 100)
    throw new Error('기존 문제와 새 문제를 합쳐 최대 100개까지 저장할 수 있어요.');
  return {
    ...draft,
    title: data.title ?? draft.title,
    description: data.description ?? draft.description,
    tags: data.tags ?? draft.tags,
    questions: merged,
    references:
      data.references === undefined
        ? draft.references
        : [
            ...draft.references.filter((reference) => reference.kind === 'file'),
            ...revision.references,
          ],
  };
}

function commonValues(item: z.infer<typeof workbookImportSchema>['questions'][number]) {
  return {
    title: item.title,
    passage: item.passage,
    material: item.material,
    explanation: item.explanation,
    tableStyle: item.tableStyle,
  };
}

export function parseWorkbookJson(value: string, draft?: Revision) {
  if (new TextEncoder().encode(value).byteLength > 1_000_000)
    throw new Error('JSON은 1MB 이하로 입력해주세요.');
  let input: unknown;
  try {
    input = JSON.parse(value);
  } catch {
    throw new Error('올바른 JSON을 입력해주세요. 따옴표와 쉼표를 확인해주세요.');
  }
  return importWorkbook(input, draft);
}
