import { test, expect } from '@playwright/test';
import type { AppState } from '../src/lib/domain';
import seed from '../src/lib/seed.json' with { type: 'json' };

test('theme choice persists and reaches the login dialog', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /^문제집 / })).toBeVisible();
  await page.getByRole('button', { name: '화면 테마 전환' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'LOGIN', exact: true })).toBeVisible();
  await expect(dialog.locator('.login-illustration img')).toHaveCSS('width', '68px');
  const background = await dialog.evaluate((element) => getComputedStyle(element).backgroundColor);
  const channels = background.match(/\d+/g)?.slice(0, 3).map(Number) ?? [];
  expect(channels).toHaveLength(3);
  expect(channels.every((channel) => channel < 128)).toBe(true);
});

test('login failures show a compact error toast', async ({ page }) => {
  await page.goto('/?authError=account');
  const toast = page.getByRole('alert').filter({ hasText: '로그인을 완료하지 못했어요' });
  await expect(toast).toHaveAttribute('data-tone', 'error');
  expect(
    await toast.evaluate((element) => {
      const style = getComputedStyle(element);
      return parseFloat(style.paddingTop) < parseFloat(style.paddingLeft);
    }),
  ).toBe(true);
});

test('guest searches, completes a quiz and retains the result after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /^문제집 / })).toBeVisible();
  await page.getByRole('textbox', { name: '문제집 검색' }).fill('빅데이터');
  await page.getByRole('textbox', { name: '문제집 검색' }).press('Enter');
  await page.getByRole('heading', { name: '빅데이터분석, 기말고사 한 권으로 끝내기' }).click();
  await page.getByRole('button', { name: '문제풀기', exact: true }).click();
  await page.getByRole('checkbox', { name: '모든 문항' }).uncheck();
  await page.getByRole('spinbutton', { name: '출제 문항 수' }).fill('2');
  await page.getByRole('button', { name: '문제풀기 시작' }).click();
  await expect(page.locator('.question-card')).toBeVisible();
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByRole('button', { name: '제출', exact: true }).click();
  await expect(page.getByRole('heading', { name: '아직 2문항이 비어 있어요' })).toBeVisible();
  await page.getByRole('button', { name: '제출하고 채점하기' }).click();
  await expect(page.getByRole('img', { name: /^점수 \d+점, 100점 만점$/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: /^점수 \d+점, 100점 만점$/ })).toBeVisible();
  await expect(page.locator('.result-overview')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '풀이 요약' })).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 풀기', exact: true })).toBeEnabled();
  await expect(page.getByText('결과보다 중요한 건, 오늘 새롭게 이해한 것.')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('preview account creates a book, edits it, and rolls back without losing history', async ({
  page,
}) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: '로그인하고 시작하기' }).click();
  await page.getByRole('button', { name: '미리보기로 계속하기' }).click();
  await expect(page.getByRole('heading', { name: '김민서', exact: true })).toBeVisible();
  await page.goto('/new');
  await page.getByRole('textbox', { name: '문제집 제목' }).fill('테스트 수학 문제집');
  await page.getByRole('tab', { name: /문제 만들기/ }).click();
  await page.getByRole('textbox', { name: '문제 내용' }).fill('1+1은 2이다.');
  await page.getByRole('textbox', { name: '해설' }).fill('1을 두 번 더하면 2이다.');
  await page.getByRole('button', { name: '문제집 만들기', exact: true }).last().click();
  await expect(
    page.getByRole('heading', { name: '테스트 수학 문제집', exact: true }),
  ).toBeVisible();
  await page.getByLabel('문제집 메뉴').click();
  await page.getByRole('link', { name: '수정하기', exact: true }).click();
  await page.getByRole('textbox', { name: '문제집 제목' }).fill('수정된 수학 문제집');
  await page.getByRole('textbox', { name: '수정 요약' }).fill('제목 수정');
  await page.getByRole('button', { name: '수정 저장', exact: true }).last().click();
  await expect(
    page.getByRole('heading', { name: '수정된 수학 문제집', exact: true }),
  ).toBeVisible();
  await page.getByLabel('문제집 메뉴').click();
  await page.getByRole('link', { name: '역사', exact: true }).click();
  await page.getByRole('button', { name: '되돌리기' }).click();
  await page.getByRole('textbox', { name: '되돌리는 이유' }).fill('이전 제목 복구');
  await page.getByRole('button', { name: '새 버전으로 저장' }).click();
  await expect(page.getByText('이전 제목 복구', { exact: true })).toBeVisible();
  await expect(page.locator('.history-version').filter({ hasText: 'v3' })).toBeVisible();
});

test('all main screens fit the viewport and do not throw browser errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const route of [
    '/',
    '/books/bigdata',
    '/books/bigdata/history',
    '/books/bigdata/compare',
    '/progress',
    '/profile',
    '/new',
  ]) {
    await page.goto(route);
    await expect(page.locator('main h1')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      route,
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('instant mode locks checked answers and imports the guest record after preview login', async ({
  page,
}) => {
  await page.goto('/books/bigdata');
  await page.getByRole('button', { name: '문제풀기', exact: true }).click();
  await page.getByRole('radio', { name: /정답 즉시 공개/ }).check();
  for (const type of ['선택형', '단답형', '빈칸형']) {
    await page.getByRole('checkbox', { name: new RegExp(type) }).uncheck();
  }
  await page.getByRole('checkbox', { name: '모든 문항' }).uncheck();
  await page.getByRole('spinbutton', { name: '출제 문항 수' }).fill('1');
  await page.getByRole('button', { name: '문제풀기 시작' }).click();
  const ox = page.getByRole('button', { name: 'O', exact: true });
  await ox.click();
  await expect(ox).toHaveAttribute('aria-pressed', 'true');
  await ox.click();
  await expect(ox).toHaveAttribute('aria-pressed', 'false');
  await ox.click();
  const centered = await ox.evaluate((element) => {
    const card = element.getBoundingClientRect();
    const glyph = element.querySelector('.ox-circle')!.getBoundingClientRect();
    return Math.abs(card.x + card.width / 2 - glyph.x - glyph.width / 2) < 1;
  });
  expect(centered).toBe(true);
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page.getByRole('button', { name: 'O', exact: true })).toBeDisabled();
  await expect(page.locator('.explanation')).toBeVisible();
  await page.waitForURL('**/practice/*');
  const practiceUrl = page.url();
  await page.goto('/books/bigdata');
  await page.getByRole('link', { name: '이어하기', exact: true }).click();
  await expect(page).toHaveURL(practiceUrl);
  await expect(page.locator('.explanation')).toBeVisible();
  await page.getByRole('button', { name: '결과 보기', exact: true }).click();
  await expect(page.getByRole('img', { name: /^점수 \d+점, 100점 만점$/ })).toBeVisible();
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByRole('button', { name: '미리보기로 계속하기' }).click();
  await expect(
    page.getByRole('heading', { name: '이 계정으로 풀던 기록을 이관할까요?' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '여기로 기록 이관' }).click();
  await page.goto('/progress');
  await page.getByRole('tab', { name: /완료/ }).click();
  await expect(page.getByRole('link', { name: '결과 보기', exact: true })).toBeVisible();
});

test('reference files download without a preview and are removed from old versions', async ({
  page,
}) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: '로그인하고 시작하기' }).click();
  await page.getByRole('button', { name: '미리보기로 계속하기' }).click();
  await page.goto('/new');
  await page.getByRole('textbox', { name: '문제집 제목' }).fill('참고자료 있는 문제집');
  await page.getByRole('tab', { name: /문제 만들기/ }).click();
  await page.getByRole('textbox', { name: '문제 내용' }).fill('자료를 확인했나요?');
  await page.getByRole('textbox', { name: '해설' }).fill('첨부된 노트를 읽어보세요.');
  await page.getByRole('tab', { name: /참고자료/ }).click();
  await page.locator('input[type=file][multiple]').setInputFiles({
    name: 'study-notes.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# 참고 노트\n학습 자료입니다.'),
  });
  await expect(page.getByRole('button', { name: 'study-notes.md 파일 제거' })).toBeVisible();
  await page.getByRole('button', { name: '문제집 만들기', exact: true }).last().click();
  await expect(
    page.getByRole('heading', { name: '참고자료 있는 문제집', exact: true }),
  ).toBeVisible();
  await page.getByRole('tab', { name: /참고자료/ }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /study-notes.md/ }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('study-notes.md');
  await page.getByLabel('문제집 메뉴').click();
  await page.getByRole('link', { name: '수정하기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '문제집 수정하기', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: /참고자료/ }).click();
  await page.getByRole('button', { name: 'study-notes.md 파일 제거' }).click();
  await page.getByRole('textbox', { name: '수정 요약' }).fill('참고파일 제거');
  await page.getByRole('button', { name: '수정 저장', exact: true }).last().click();
  await expect(
    page.getByRole('heading', { name: '참고자료 있는 문제집', exact: true }),
  ).toBeVisible();
  await page.getByLabel('문제집 메뉴').click();
  await page.getByRole('link', { name: '역사', exact: true }).click();
  await page.getByRole('link', { name: '버전 비교', exact: true }).click();
  await expect(page.getByText(/study-notes.md · 제공 종료/)).toBeVisible();
});

test('minimal library submits searches and paginates twelve whole-card links', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.book-card')).toHaveCount(seed.length);
  await expect(page).toHaveTitle('MOA');
  await expect(page.getByRole('link', { name: '문제집 만들기', exact: true })).toHaveCount(0);
  await expect(
    page.locator('.site-footer, .home-heading, .category-tabs, .card-question-preview'),
  ).toHaveCount(0);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('moa-study-preview', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction('state', 'readwrite');
    const store = transaction.objectStore('state');
    const request = store.get('current');
    request.onsuccess = () => {
      const state = request.result as AppState;
      state.books = Array.from({ length: 13 }, (_, index) => {
        const book = structuredClone(state.books[0]);
        book.id = `pagination-${index}`;
        book.revisions = book.revisions.map((revision) => ({
          ...revision,
          title: `페이지 문제집 ${index + 1}`,
        }));
        return book;
      });
      store.put(state, 'current');
    };
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator('.book-card')).toHaveCount(12);
  await page.getByRole('button', { name: '2페이지', exact: true }).click();
  await expect(page.locator('.book-card')).toHaveCount(1);
  const search = page.getByRole('textbox', { name: '문제집 검색' });
  await search.fill('없음');
  await expect(page.locator('.book-card')).toHaveCount(1);
  await search.press('Enter');
  await expect(page.locator('.book-card')).toHaveCount(0);
  await search.fill('');
  await search.press('Enter');
  await expect(page.locator('.book-card')).toHaveCount(12);
  await expect(page.getByRole('button', { name: '1페이지', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page
    .locator('.book-card')
    .first()
    .click({ position: { x: 8, y: 8 } });
  await expect(page.getByRole('button', { name: '문제풀기', exact: true })).toBeVisible();
});

test('choice answers toggle off and keep fixed circular indexes', async ({ page }) => {
  await page.goto('/books/bigdata');
  await page.getByRole('button', { name: '문제풀기', exact: true }).click();
  const modal = page.getByRole('dialog');
  expect(await modal.evaluate((element) => element.scrollHeight <= element.clientHeight + 1)).toBe(
    true,
  );
  for (const type of ['OX', '단답형', '빈칸형'])
    await modal.getByRole('checkbox', { name: new RegExp(type) }).uncheck();
  await page.getByRole('button', { name: '문제풀기 시작' }).click();
  const option = page.locator('.answer-option').first();
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  const bounds = await option.locator('.option-index').boundingBox();
  expect(bounds).not.toBeNull();
  expect(Math.abs(bounds!.width - bounds!.height)).toBeLessThan(1);
  await page.reload();
  await expect(page.locator('.answer-option').first()).toHaveAttribute('aria-pressed', 'false');
});

test('author formats blank questions and accepts comma-separated answers without spaces', async ({
  page,
}) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: '로그인하고 시작하기' }).click();
  await page.getByRole('button', { name: '미리보기로 계속하기' }).click();
  await page.goto('/new');
  await page.getByRole('textbox', { name: '문제집 제목' }).fill('서식과 빈칸');
  await page.getByRole('tab', { name: /문제 만들기/ }).click();
  await page.getByRole('combobox', { name: '문제 유형' }).selectOption('short');
  await page.getByRole('textbox', { name: '허용 정답' }).fill('임시 정답');
  await page.getByRole('combobox', { name: '문제 유형' }).selectOption('blank');
  await expect(page.getByRole('textbox', { name: '허용 정답' })).toHaveValue('');
  await page.getByRole('textbox', { name: '문제 내용' }).fill('**평균**을 구하는 `mean()`');
  await page
    .getByRole('textbox', { name: /^지문/ })
    .fill(
      '**함수** $x^2$\n\n```python\nanswer = mean(values)\n```\n\n| 시각 | 프레임0 |\n|---|---|\n| 1 | (ㄱ) |',
    );
  await page.getByText('표 표시 옵션', { exact: true }).click();
  await page.getByRole('checkbox', { name: '머리행 강조' }).uncheck();
  await page.getByRole('combobox', { name: '강조 색상' }).selectOption('green');
  await page.getByRole('textbox', { name: '허용 정답' }).fill('평균, 산술 평균');
  await page
    .getByRole('textbox', { name: '해설' })
    .fill('`mean()`은 **산술평균**을 구합니다. $x+1$');
  await page.getByRole('button', { name: '문제집 만들기', exact: true }).last().click();
  await page.getByRole('button', { name: '문제풀기', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('checkbox', { name: /^OX/ })).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('checkbox', { name: /^선택형/ })).toHaveCount(0);
  await page.getByRole('button', { name: '문제풀기 시작' }).click();
  await expect(page.locator('.question-title strong')).toHaveText('평균');
  await expect(page.locator('.question-passage .katex')).toBeVisible();
  await expect(page.locator('.question-passage pre code')).toBeVisible();
  await expect(page.locator('.question-passage .rich-text')).toHaveAttribute(
    'data-table-style',
    'green',
  );
  await expect(page.locator('.question-passage .rich-text')).toHaveAttribute(
    'data-table-header',
    'false',
  );
  await expect(page.locator('.question-passage .rich-text')).toHaveAttribute(
    'data-table-first-column',
    'true',
  );
  await page.reload();
  await expect(page.locator('.question-passage .rich-text')).toHaveAttribute(
    'data-table-style',
    'green',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const blankAnswers = page.getByRole('textbox', { name: 'ㄱ 빈칸 답안' });
  await expect(blankAnswers).toHaveCount(1);
  expect((await blankAnswers.boundingBox())!.width).toBeLessThan(90);
  for (const blankAnswer of await blankAnswers.all()) {
    await blankAnswer.fill('');
    await blankAnswer.pressSequentially('mean');
    await expect(blankAnswer).toHaveValue('mean');
    await expect(blankAnswer).toBeFocused();
  }
  await blankAnswers.first().fill(' 산술평 균 ');
  await page.getByRole('button', { name: '제출', exact: true }).click();
  await page.getByRole('button', { name: '제출하고 채점하기' }).click();
  await expect(page.locator('.score-circle')).toContainText('100');
  const summary = page.locator('.result-question summary').first();
  await expect(summary).toContainText('1. 평균을 구하는 mean()');
  await expect(summary.locator('.result-question-type')).toHaveText('빈칸형');
  await expect(summary.locator('.result-question-number')).toHaveText('1.');
  await expect(summary.locator('small')).toHaveCount(0);
  await expect(page.locator('.explanation-text code')).toHaveText('mean()');
});

test('short answers keep keyboard focus and persist after reload', async ({ page }) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: '로그인하고 시작하기' }).click();
  await page.getByRole('button', { name: '미리보기로 계속하기' }).click();
  await page.goto('/new');
  await page.getByRole('textbox', { name: '문제집 제목' }).fill('단답 입력 확인');
  await page.getByRole('tab', { name: /문제 만들기/ }).click();
  await page.getByRole('combobox', { name: '문제 유형' }).selectOption('short');
  await page.getByRole('textbox', { name: '문제 내용' }).fill('평균을 구하는 함수는?');
  await page.getByRole('textbox', { name: '허용 정답' }).fill('mean');
  await page.getByRole('textbox', { name: '해설' }).fill('평균 함수는 mean입니다.');
  await page.getByRole('button', { name: '문제집 만들기', exact: true }).last().click();
  await page.getByRole('button', { name: '문제풀기', exact: true }).click();
  await page.getByRole('button', { name: '문제풀기 시작' }).click();
  const answer = page.getByPlaceholder('답안을 입력해주세요');
  await answer.click();
  await answer.pressSequentially('mean');
  await expect(answer).toHaveValue('mean');
  await expect(answer).toBeFocused();
  const practiceUrl = page.url();
  await page.getByRole('link', { name: '저장하고 나가기' }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await page.goto(practiceUrl);
  await expect(answer).toHaveValue('mean');
});

test('profile photo and nickname edit inline without horizontal overflow', async ({ page }) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: '로그인하고 시작하기' }).click();
  await page.getByRole('button', { name: '미리보기로 계속하기' }).click();
  await page.getByRole('button', { name: '닉네임 수정' }).click();
  const nickname = '아주긴닉네임'.repeat(20);
  await page.getByRole('textbox', { name: '닉네임', exact: true }).fill(nickname);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.profile-name h1')).toHaveText(nickname);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel('프로필 사진 변경', { exact: true }).setInputFiles({
    name: 'avatar.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="green"/></svg>',
    ),
  });
  await expect(page.locator('.profile-avatar-edit img')).toHaveAttribute('src', /^data:image/);
  const avatarControl = page.locator('.profile-avatar-edit');
  const controlBounds = (await avatarControl.boundingBox())!;
  const imageBounds = (await avatarControl.locator('.avatar').boundingBox())!;
  const iconBounds = (await page.locator('.avatar-edit-icon').boundingBox())!;
  expect(controlBounds.width).toBe(imageBounds.width);
  expect(controlBounds.height).toBe(imageBounds.height);
  expect(iconBounds.width).toBe(iconBounds.height);
  await page.getByLabel('프로필 사진 변경', { exact: true }).press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(avatarControl).toHaveCSS('outline-style', 'solid');
  await page.reload();
  await expect(page.locator('.profile-name h1')).toHaveText(nickname);
  await expect(page.locator('.profile-avatar-edit img')).toHaveAttribute('src', /^data:image/);
});

test('certification hint supports hover, focus and tap without opening the card', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  const badge = page.getByRole('button', { name: '인증된 문제집입니다', exact: true }).first();
  const tooltip = page.getByRole('tooltip');
  await expect(badge).not.toHaveAttribute('title');
  if (testInfo.project.name === 'desktop') {
    await badge.hover();
    await expect(tooltip).toHaveText('인증된 문제집입니다');
    await page.mouse.move(0, 0);
    await expect(tooltip).toHaveCount(0);
  }
  await badge.focus();
  await expect(tooltip).toHaveText('인증된 문제집입니다');
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);
  if (testInfo.project.name === 'mobile') await badge.tap();
  else await badge.click();
  await expect(tooltip).toHaveText('인증된 문제집입니다');
  await expect(page).toHaveURL(/\/$/);
  if (testInfo.project.name === 'mobile') await badge.tap();
  else await badge.click();
  await expect(tooltip).toHaveCount(0);
  if (testInfo.project.name === 'mobile') await badge.tap();
  else await badge.click();
  await expect(tooltip).toBeVisible();
  await page.getByRole('textbox', { name: '문제집 검색' }).click();
  await expect(tooltip).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('heading', { name: '빅데이터분석, 기말고사 한 권으로 끝내기' }).click();
  const detailBadge = page.getByRole('button', { name: '인증된 문제집입니다', exact: true });
  await expect(page).toHaveURL(/\/books\/bigdata$/);
  await detailBadge.click();
  await expect(tooltip).toHaveText('인증된 문제집입니다');
  const color = await page
    .getByRole('button', { name: '문제풀기', exact: true })
    .evaluate((button) => getComputedStyle(button).backgroundColor);
  expect(color).toBe('rgb(54, 91, 41)');
});
