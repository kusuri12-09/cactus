import type { Attempt, Question, Revision, Workbook } from './domain';

export function publicQuestion(question: Question) {
  return {
    id: question.id,
    type: question.type,
    title: question.title,
    passage: question.passage,
    material: question.material,
    image: question.image,
    imageAlt: question.imageAlt,
    options: question.options,
    tableStyle: question.tableStyle,
    multiple: question.multiple ?? (question.type === 'choice' && question.correct.length > 1),
    fields: question.fields.map((field) => ({
      id: field.id,
      label: field.label,
      caseSensitive: field.caseSensitive,
    })),
  };
}
export function revisionMetadata(revision: Revision) {
  const { questions, ...metadata } = revision;
  return {
    ...metadata,
    questionCount: revision.questionCount ?? questions.length,
    questionTypes:
      revision.questionTypes ??
      Object.fromEntries(
        ['ox', 'choice', 'short', 'blank'].map((type) => [
          type,
          questions.filter((question) => question.type === type).length,
        ]),
      ),
  };
}
export function bookMetadata(book: Workbook) {
  return {
    ...book,
    content: 'metadata' as const,
    revisions: [revisionMetadata(book.revisions.at(-1)!)],
  };
}
export function publicAttempt(attempt: Attempt) {
  return {
    ...attempt,
    summary: false,
    revision: {
      ...attempt.revision,
      questions: attempt.revision.questions
        .filter((q) => attempt.questionIds.includes(q.id))
        .map((q) => (attempt.checked.includes(q.id) ? q : publicQuestion(q))),
    },
  };
}
type QuestionData = ReturnType<typeof publicQuestion> | Question;
type RevisionData = Omit<Revision, 'questions'> & { questions?: QuestionData[] };
export function hydrateRevision(revision: RevisionData): Revision {
  return {
    ...revision,
    questions: (revision.questions ?? []).map((q) => ({
      ...q,
      correct: 'correct' in q ? q.correct : [],
      explanation: 'explanation' in q ? q.explanation : '',
      fields: q.fields.map((f) => ({ ...f, accepted: 'accepted' in f ? f.accepted : [] })),
    })),
  };
}
export function hydrateBook(
  book: Omit<Workbook, 'revisions'> & { revisions: RevisionData[] },
): Workbook {
  return { ...book, revisions: book.revisions.map(hydrateRevision) };
}
export function hydrateAttempt(
  attempt: Omit<Attempt, 'revision'> & { revision: RevisionData },
): Attempt {
  return {
    ...attempt,
    answers: attempt.answers ?? {},
    revision: hydrateRevision(attempt.revision),
  };
}
