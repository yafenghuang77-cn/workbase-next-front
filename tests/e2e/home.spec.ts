import { expect, test } from '@playwright/test';

test('首页显示当前语言的标题', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const locale = process.env['APP_LOCALE'] ?? 'zh-CN';
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  await expect(
    page.getByRole('heading', { name: locale === 'en-US' ? 'Home' : '首页', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toHaveCSS('justify-content', 'center');
  expect(errors).toEqual([]);
});
