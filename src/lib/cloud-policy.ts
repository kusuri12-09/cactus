import { isDeepStrictEqual } from 'node:util';
import {
  getScore,
  latest,
  validateRevision,
  type Attempt,
  type Profile,
  type Workbook,
} from './domain';

export function prepareBook(
  previous: Workbook | null,
  incoming: Workbook,
  expected: string | null,
  user: Profile,
  now = new Date().toISOString(),
): Workbook {
  if (!previous) {
    if (expected || incoming.revisions.length !== 1 || incoming.certified || incoming.deleted)
      throw new Error('새 문제집 정보를 확인해주세요.');
    const revision = { ...latest(incoming), number: 1, editor: user.nickname, createdAt: now };
    const error = validateRevision(revision);
    if (error) throw new Error(error);
    return {
      ...incoming,
      authorId: user.id,
      author: user.nickname,
      certified: false,
      deleted: false,
      revisions: [revision],
    };
  }
  if (
    latest(incoming).id === latest(previous).id &&
    incoming.revisions.length === previous.revisions.length &&
    incoming.certified === previous.certified &&
    incoming.deleted === previous.deleted
  )
    return previous;
  if (previous.deleted) throw new Error('삭제된 문제집은 변경할 수 없어요.');
  if (expected !== latest(previous).id)
    throw new Error('다른 수정이 먼저 저장됐어요. 입력 내용을 보존한 뒤 최신 버전과 비교해주세요.');
  if (incoming.deleted) {
    if (previous.authorId !== user.id) throw new Error('작성자만 삭제할 수 있어요.');
    return { ...previous, deleted: true };
  }
  if (incoming.certified !== previous.certified) {
    if (!user.isAdmin || previous.certified)
      throw new Error('관리자만 인증 마크를 부여할 수 있어요.');
    return { ...previous, certified: true };
  }
  if (latest(incoming).id === latest(previous).id) return previous;
  if (incoming.revisions.length !== previous.revisions.length + 1)
    throw new Error('버전 정보를 확인해주세요.');
  let revision = {
    ...latest(incoming),
    number: latest(previous).number + 1,
    editor: user.nickname,
    createdAt: now,
  };
  if (!revision.summary.trim()) throw new Error('수정 이유를 입력해주세요.');
  if (revision.rollbackFrom) {
    const selected = previous.revisions.find((item) => item.number === revision.rollbackFrom);
    if (!selected) throw new Error('되돌릴 버전이 없어요.');
    revision = {
      ...selected,
      id: revision.id,
      number: revision.number,
      editor: user.nickname,
      createdAt: now,
      summary: revision.summary,
      rollbackFrom: selected.number,
      references: [
        ...selected.references.filter((ref) => ref.kind === 'link'),
        ...latest(previous).references.filter((ref) => ref.kind === 'file'),
      ],
    };
  }
  const error = validateRevision(revision);
  if (error) throw new Error(error);
  return { ...previous, revisions: [...previous.revisions, revision] };
}

export function prepareAttempt(
  previous: Attempt | null,
  incoming: Attempt,
  book: Workbook,
  user: Profile,
): Attempt {
  if (previous && previous.ownerId !== user.id)
    throw new Error('다른 사용자의 기록을 변경할 수 없어요.');
  if (
    previous &&
    previous.revision.id === incoming.revision.id &&
    isDeepStrictEqual(
      { ...previous, revision: incoming.revision, score: undefined },
      { ...incoming, ownerId: user.id, score: undefined },
    )
  )
    return previous;
  if (book.deleted) throw new Error('삭제된 문제집은 이어풀 수 없어요.');
  const revision = book.revisions.find((item) => item.id === incoming.revision.id);
  if (!revision) throw new Error('문제집 버전을 찾을 수 없어요.');
  if (
    new Set(incoming.questionIds).size !== incoming.questionIds.length ||
    incoming.questionIds.some((id) => !revision.questions.some((question) => question.id === id)) ||
    incoming.current >= incoming.questionIds.length
  )
    throw new Error('출제 문항 정보를 확인해주세요.');
  if (
    new Set(incoming.checked).size !== incoming.checked.length ||
    incoming.checked.some((id) => !incoming.questionIds.includes(id))
  )
    throw new Error('채점 정보를 확인해주세요.');
  if (previous) {
    if (previous.completed) throw new Error('완료된 풀이는 변경할 수 없어요.');
    if (
      previous.workbookId !== incoming.workbookId ||
      previous.revision.id !== incoming.revision.id ||
      previous.mode !== incoming.mode ||
      JSON.stringify(previous.questionIds) !== JSON.stringify(incoming.questionIds) ||
      previous.startedAt !== incoming.startedAt
    )
      throw new Error('풀이의 출제 설정은 바꿀 수 없어요.');
    if (
      previous.mode === 'instant' &&
      previous.checked.some(
        (id) =>
          !incoming.checked.includes(id) ||
          !isDeepStrictEqual(previous.answers[id], incoming.answers[id]),
      )
    )
      throw new Error('이미 확인한 답안은 바꿀 수 없어요.');
  }
  if (incoming.completed && incoming.checked.length !== incoming.questionIds.length)
    throw new Error('모든 문항을 채점해주세요.');
  for (const [id, answer] of Object.entries(incoming.answers)) {
    const question = revision.questions.find((item) => item.id === id);
    if (!question || !incoming.questionIds.includes(id)) throw new Error('잘못된 답안이에요.');
    if (question.type === 'ox' || question.type === 'choice') {
      const allowed =
        question.type === 'ox' ? ['O', 'X'] : question.options.map((option) => option.id);
      if (
        Object.keys(answer).some((key) => key !== 'selection') ||
        (answer.selection ?? []).some((value) => !allowed.includes(value))
      )
        throw new Error('선택한 답안을 확인해주세요.');
    } else if (
      Object.entries(answer).some(
        ([key, values]) =>
          !question.fields.some((field) => field.id === key) || values.length !== 1,
      )
    )
      throw new Error('입력한 답안을 확인해주세요.');
  }
  return {
    ...incoming,
    ownerId: user.id,
    revision,
    ...(incoming.completed ? { score: getScore({ ...incoming, revision, summary: false }) } : {}),
  };
}
