import { test, expect } from '@playwright/test';

import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('has title', async ({ page }) => {
  await page.goto('/bn');
  await expect(page).toHaveTitle(/আস্-সুন্নাহ ইভেন্ট/);
  await page.screenshot({
    path: path.join(__dirname, '../test-results/screenshots/00-homepage-smoke.png'),
    fullPage: true,
  });
});
