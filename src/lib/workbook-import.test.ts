import { describe, expect, it } from 'vitest';
import { importWorkbook, parseWorkbookJson, workbookExample } from './workbook-import';
import { gradeQuestion } from './domain';

describe('workbook JSON import', () => {
  it('preserves table options through import and server validation, and rejects unknown styles', async () => {
    const { revisionSchema } = await import('./cloud-schema');
    const tableStyle = { header: false, firstColumn: true, tone: 'green' };
    const revision = importWorkbook({
      questions: [{ ...workbookExample.questions[0], tableStyle }],
    });
    expect(revision.questions[0].tableStyle).toEqual(tableStyle);
    expect(
      revisionSchema.parse({ ...revision, createdAt: new Date().toISOString() }).questions[0]
        .tableStyle,
    ).toEqual(tableStyle);
    expect(() =>
      importWorkbook({
        questions: [
          { ...workbookExample.questions[0], tableStyle: { ...tableStyle, tone: 'invalid' } },
        ],
      }),
    ).toThrow();
  });
  it('accepts ㅎ and rejects compound or repeated consonant markers', () => {
    const question = {
      type: 'blank',
      title: '빈칸',
      passage: '(ㅎ)',
      explanation: '해설',
      fields: [{ key: 'ㅎ', answers: ['답'] }],
    };
    expect(importWorkbook({ questions: [question] }).questions[0].fields[0].id).toBe('ㅎ');
    for (const marker of ['(ㄲ)', '(ㅎㅎ)', '(ㅎ)']) {
      expect(() =>
        importWorkbook({ questions: [{ ...question, passage: '(ㅎ) ' + marker }] }),
      ).toThrow('빈칸');
    }
  });
  it('accepts omitted workbook metadata and rejects a supplied schema version', () => {
    const input = { questions: workbookExample.questions };
    expect(importWorkbook(input).title).toBe('제목 없는 문제집');
    expect(() => importWorkbook({ ...input, schemaVersion: 1 })).toThrow();
  });

  it('updates by current question number and appends unnumbered questions', () => {
    const question = workbookExample.questions[0];
    const draft = importWorkbook({ ...workbookExample, questions: [question, question] });
    const updated = { ...question, number: 2, title: '수정한 문제' };
    const input = { questions: [updated, question] };
    const result = importWorkbook(input, draft);
    expect(result.title).toBe(draft.title);
    expect(result.tags).toEqual(draft.tags);
    expect(result.questions).toHaveLength(3);
    expect(result.questions[0]).toEqual(draft.questions[0]);
    expect(result.questions[1]).toMatchObject({ id: draft.questions[1].id, title: updated.title });
    expect(result.questions[2].id).not.toBe(draft.questions[1].id);
    expect(() => importWorkbook(input)).toThrow('문제 번호');
    expect(() => importWorkbook({ questions: [updated, updated] }, draft)).toThrow('두 번');
    expect(() => importWorkbook({ questions: [{ ...updated, number: 3 }] }, draft)).toThrow(
      '문제 번호',
    );
  });
  it('generates independent IDs and preserves OX grading', () => {
    const first = importWorkbook(workbookExample);
    const second = importWorkbook(workbookExample);
    expect(first.questions[0].id).not.toBe(second.questions[0].id);
    expect(gradeQuestion(first.questions[0], { selection: ['O'] })).toBe(true);
  });
  it('supports multiple choice and per-field aliases and case sensitivity', () => {
    const revision = importWorkbook({
      ...workbookExample,
      questions: [
        {
          type: 'choice',
          title: '둘 다 고르세요',
          options: [
            { key: 'A', text: '하나' },
            { key: 'B', text: '둘' },
          ],
          answers: ['A', 'B'],
          explanation: '둘 다 정답',
        },
        {
          type: 'short',
          title: '입력',
          fields: [
            { key: 'ㄱ', answers: ['Python', 'py'], caseSensitive: true },
            { key: 'ㄴ', answers: ['list'] },
          ],
          explanation: '설명',
        },
        {
          type: 'blank',
          title: '빈칸',
          passage: '(ㄱ)은 언어이다.',
          fields: [{ key: 'ㄱ', answers: ['Python'] }],
          explanation: '설명',
        },
      ],
    });
    expect(gradeQuestion(revision.questions[0], { selection: ['A'] })).toBe(false);
    expect(gradeQuestion(revision.questions[0], { selection: ['A', 'B'] })).toBe(true);
    expect(gradeQuestion(revision.questions[1], { ㄱ: ['py'], ㄴ: ['LIST'] })).toBe(true);
    expect(gradeQuestion(revision.questions[1], { ㄱ: ['python'], ㄴ: ['list'] })).toBe(false);
    expect(gradeQuestion(revision.questions[2], { ㄱ: ['python'] })).toBe(true);
  });
  it('rejects elevated metadata, unsafe references and invalid JSON', () => {
    expect(() => importWorkbook({ ...workbookExample, certified: true })).toThrow();
    expect(() =>
      importWorkbook({
        ...workbookExample,
        references: [{ title: 'x', url: 'javascript:alert(1)' }],
      }),
    ).toThrow();
    expect(() => parseWorkbookJson('{')).toThrow('올바른 JSON');
    expect(() => parseWorkbookJson(' '.repeat(1_000_001))).toThrow('1MB');
  });
  it('rejects duplicate options, missing blank keys and 101 questions', () => {
    const choice = {
      type: 'choice',
      title: '제목',
      options: [
        { key: 'A', text: '1' },
        { key: 'A', text: '2' },
      ],
      answers: ['A'],
      explanation: '설명',
    };
    expect(() => importWorkbook({ ...workbookExample, questions: [choice] })).toThrow('식별자');
    expect(() =>
      importWorkbook({
        ...workbookExample,
        questions: [
          {
            type: 'blank',
            title: '제목',
            passage: '(ㄱ)',
            fields: [{ key: 'ㄴ', answers: ['답'] }],
            explanation: '설명',
          },
        ],
      }),
    ).toThrow('빈칸');
    expect(() =>
      importWorkbook({
        ...workbookExample,
        questions: Array.from({ length: 101 }, () => workbookExample.questions[0]),
      }),
    ).toThrow();
  });
});
