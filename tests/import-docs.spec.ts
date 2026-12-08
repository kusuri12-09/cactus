import { expect, test } from '@playwright/test';
import { workbookExample } from '../src/lib/workbook-import';

test('JSON imports only after validation and explicit review, then publishes', async ({ page }) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: '로그인하고 시작하기' }).click();
  await page.getByRole('button', { name: '미리보기로 계속하기' }).click();
  await page.goto('/new');
  await page.getByRole('textbox', { name: '문제집 제목' }).fill('유지할 초안');
  await page.getByRole('button', { name: 'JSON 가져오기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const help = dialog.getByRole('link', { name: 'JSON 형식 안내 ↗' });
  await expect(help.locator('..')).toHaveClass('json-import-description');
  expect(
    await help.evaluate(
      (link) =>
        getComputedStyle(link).fontSize === getComputedStyle(link.previousElementSibling!).fontSize,
    ),
  ).toBe(true);
  await dialog.getByRole('button', { name: '예제 입력' }).click();
  await expect(dialog.locator('.cm-lineNumbers')).toBeVisible();
  const property = dialog
    .locator('.cm-content span')
    .filter({ hasText: /^"title"$/ })
    .first();
  const text = dialog
    .locator('.cm-content span')
    .filter({ hasText: /^"빅데이터 분석 기말 대비"$/ })
    .first();
  await expect(property).toBeVisible();
  expect(await property.evaluate((element) => getComputedStyle(element).color)).not.toBe(
    await text.evaluate((element) => getComputedStyle(element).color),
  );
  const editor = dialog.getByRole('textbox', { name: 'JSON 내용' });
  await editor.fill('{}');
  await editor.press('ArrowLeft');
  await editor.press('Enter');
  await editor.press('Tab');
  expect(await editor.textContent()).toContain('    ');
  const tabModeShortcut = await page.evaluate(() =>
    /Mac/.test(navigator.platform) ? 'Alt+Shift+m' : 'Control+m',
  );
  await editor.press(tabModeShortcut);
  await editor.press('Tab');
  await expect(editor).not.toBeFocused();
  await dialog.getByRole('textbox', { name: 'JSON 내용' }).fill('{');
  await dialog.getByRole('button', { name: '검증하기' }).click();
  await expect(dialog.getByRole('alert')).toContainText('올바른 JSON');
  await expect(dialog.getByRole('button', { name: '제작 화면에 반영' })).toHaveCount(0);
  await dialog.getByRole('button', { name: '닫기' }).click();
  await expect(page.getByRole('textbox', { name: '문제집 제목' })).toHaveValue('유지할 초안');
  await page.getByRole('button', { name: 'JSON 가져오기', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'JSON 내용' }).fill(JSON.stringify(workbookExample));
  await dialog.getByRole('button', { name: '검증하기' }).click();
  await expect(dialog.getByRole('status')).toContainText('현재 작성 내용');
  await dialog.getByRole('button', { name: '제작 화면에 반영' }).click();
  await expect(page.getByRole('textbox', { name: '문제집 제목' })).toHaveValue(
    workbookExample.title,
  );
  await page.getByRole('button', { name: '문제집 만들기', exact: true }).last().click();
  await expect(
    page.getByRole('heading', { name: workbookExample.title, exact: true }),
  ).toBeVisible();
  const bookUrl = page.url();
  await page.goto('/profile');
  await page.getByRole('button', { name: '닉네임 수정' }).click();
  await page.getByRole('textbox', { name: '닉네임', exact: true }).fill('바뀐 작성자');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.goto(bookUrl);
  await expect(page.locator('.author-line')).toContainText('바뀐 작성자');
  await page.reload();
  await expect(page.locator('.author-line')).toContainText('바뀐 작성자');
  await expect(
    page.getByRole('heading', { name: workbookExample.title, exact: true }),
  ).toBeVisible();
  await page.goto('/profile');
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '로그아웃', exact: true }).click();
  await page.goto(bookUrl);
  await expect(page.locator('.author-line')).toContainText('바뀐 작성자');
});

test('public docs and machine schema are accessible without signing in', async ({
  page,
  request,
}) => {
  await page.goto('/docs');
  await page.getByRole('link', { name: 'JSON으로 문제집 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '네 가지 유형 예제' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const response = await request.get('/api/workbook-schema');
  expect(response.ok()).toBe(true);
  expect((await response.json()).example).not.toHaveProperty('schemaVersion');
  const mcp = await request.post('/api/mcp', { data: {} });
  expect(mcp.ok()).toBe(false);
});
