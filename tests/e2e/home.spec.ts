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
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test.describe('移动端首页', () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark',
    viewport: { width: 414, height: 844 },
  });
  test('应用卡片左右留白一致，首页内容不超出视口', async ({ page }) => {
    await page.goto('/');
    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(3);
    for (const width of [320, 375, 430, 414]) {
      if (width === 414) await page.addStyleTag({ content: 'body { min-width: 440px; }' });
      await page.setViewportSize({ width, height: 844 });
      if (width !== 414)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect(await page.getByRole('main').evaluate((element) => element.scrollWidth)).toBe(width);
      for (const card of await cards.all()) {
        const { left, right } = await card.evaluate((element) => {
          const { left, right } = element.getBoundingClientRect();
          return { left, right };
        });
        expect(left).toBeGreaterThanOrEqual(16);
        expect(Math.abs(left - (width - right))).toBeLessThan(1);
      }
    }
  });
});

test('手机端点击应用卡片进入对应页面并返回首页', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  for (const path of ['/deploy', '/survey', '/chat']) {
    const card = page.getByRole('article').filter({ has: page.locator(`a[href="${path}"]`) });
    const title = await card.getByRole('heading').innerText();
    await card.click({ position: { x: 24, y: 24 } });
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await page.getByRole('link').click();
    await expect(page).toHaveURL('/');
  }
});
