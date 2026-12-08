import { expect, test } from '@playwright/test';
import { importWorkbook } from '../src/lib/workbook-import';
import { bookMetadata, publicQuestion } from '../src/lib/public-data';
import type { Workbook } from '../src/lib/domain';

test('cloud catalog searches and paginates metadata on the server', async ({ page }) => {
  const revision = importWorkbook({
    title: '목록',
    questions: [{ type: 'ox', title: '숨긴 문제', answer: true, explanation: '숨긴 해설' }],
  });
  revision.createdAt = '2026-12-08T00:00:00.000Z';
  const books = Array.from({ length: 13 }, (_, index) =>
    bookMetadata({
      id: `book-${index}`,
      authorId: 'author',
      author: '작성자',
      deleted: false,
      certified: false,
      revisions: [{ ...revision, title: `목록 문제집 ${index + 1}` }],
    }),
  );
  const pages: number[] = [];
  await page.route('**/api/state', (route) =>
    route.fulfill({
      json: {
        mode: 'cloud',
        state: { books: [], attempts: [], votes: {}, user: null, profile: null },
      },
    }),
  );
  await page.route('**/api/attempts', (route) => route.fulfill({ json: { attempts: [] } }));
  await page.route('**/api/books*', (route) => {
    const url = new URL(route.request().url());
    const page = Number(url.searchParams.get('page') ?? 1);
    pages.push(page);
    const filtered = books.filter((b) =>
      b.revisions[0].title.includes(url.searchParams.get('query') ?? ''),
    );
    return route.fulfill({
      json: {
        books: filtered.slice((page - 1) * 12, page * 12),
        total: filtered.length,
        authorNames: {},
      },
    });
  });
  await page.goto('/');
  await expect(page.locator('.book-card')).toHaveCount(12);
  await page.getByRole('button', { name: '2페이지', exact: true }).click();
  await expect(page.locator('.book-card')).toHaveCount(1);
  expect(pages).toContain(2);
  const search = page.getByRole('textbox', { name: '문제집 검색' });
  await search.fill('문제집 13');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: '목록 문제집 13', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '목록 문제집 12', exact: true })).toHaveCount(0);
  expect(pages.at(-1)).toBe(1);
});

test('cloud browsing fetches metadata, practice fetches questions, and grading reveals only the submitted question', async ({
  page,
}) => {
  const revision = importWorkbook({
    title: '지연 조회 문제집',
    questions: [
      {
        type: 'blank',
        title: '첫 문제',
        passage: '값은 (ㄱ)이다.',
        fields: [{ key: 'ㄱ', answers: ['7'] }],
        explanation: '첫 문제 채점 해설',
      },
      {
        type: 'short',
        title: '둘째 문제',
        fields: [{ key: 'a', answers: ['미공개정답2468'] }],
        explanation: '미공개해설2468',
      },
    ],
  });
  const book: Workbook = {
    id: 'lazy-book',
    authorId: 'author',
    author: '작성자',
    certified: false,
    deleted: false,
    revisions: [revision],
  };
  revision.createdAt = '2026-12-08T00:00:00.000Z';
  const metadata = bookMetadata(book);
  let questionReads = 0;
  let gradeRequests = 0;
  await page.route('**/api/state', (route) =>
    route.fulfill({
      json: {
        mode: 'cloud',
        state: { books: [], attempts: [], user: null, profile: null, votes: {} },
      },
    }),
  );
  await page.route('**/api/attempts', (route) => route.fulfill({ json: { attempts: [] } }));
  await page.route('**/api/books**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/books')
      return route.fulfill({ json: { books: [metadata], total: 1, authorNames: {} } });
    if (url.searchParams.get('view') === 'questions') {
      questionReads++;
      return route.fulfill({
        json: {
          book: {
            ...book,
            content: 'questions',
            revisions: [{ ...revision, questions: revision.questions.map(publicQuestion) }],
          },
        },
      });
    }
    return route.fulfill({ json: { book: metadata, authorNames: {} } });
  });
  await page.route('**/api/grade', (route) => {
    gradeRequests++;
    expect(route.request().postDataJSON().questionIds).toEqual([revision.questions[0].id]);
    return route.fulfill({
      json: { results: [{ question: revision.questions[0], correct: true }] },
    });
  });
  await page.goto('/');
  await page.getByRole('heading', { name: '지연 조회 문제집', exact: true }).click();
  await expect(page.getByText('2문항', { exact: true }).first()).toBeVisible();
  expect(questionReads).toBe(0);
  await page.getByRole('button', { name: '문제풀기', exact: true }).click();
  await page.getByRole('radio', { name: '정답 즉시 공개 정답을 바로 보여줘요' }).check();
  await page.getByRole('button', { name: '문제풀기 시작' }).click();
  await expect(page.getByRole('heading', { name: '첫 문제' })).toBeVisible();
  expect(questionReads).toBe(1);
  expect(gradeRequests).toBe(0);
  await expect(page.getByText('첫 문제 채점 해설')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'ㄱ 빈칸 답안' }).fill('7');
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page.getByText('첫 문제 채점 해설')).toBeVisible();
  expect(gradeRequests).toBe(1);
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await expect(page.getByRole('heading', { name: '둘째 문제' })).toBeVisible();
  await expect(page.getByText('미공개정답2468')).toHaveCount(0);
  await expect(page.getByText('미공개해설2468')).toHaveCount(0);
});
