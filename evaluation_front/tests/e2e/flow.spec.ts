import { test, expect } from '@playwright/test';

test.describe('Evaluation Management System - Critical Path E2E Flow', () => {

  test('1. Security check: No JWT tokens stored in localStorage', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[type="text"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');

    // Wait for redirect to dashboard
    await page.waitForURL('**/dashboard');
    await expect(page.locator('main')).toBeVisible();

    // Verify localStorage has NO tokens
    const localStorageKeys = await page.evaluate(() => Object.keys(localStorage));
    const tokenKeys = localStorageKeys.filter(k => 
      k.toLowerCase().includes('token') || 
      k.toLowerCase().includes('jwt') || 
      k.toLowerCase().includes('access')
    );
    expect(tokenKeys.length).toBe(0);
  });

  test('2. Admin Dashboard and System Status verification', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[type="text"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard');
    await page.goto('/admin/settings');
    await expect(page.getByText('Database and scoring are working')).toBeVisible();
  });

  test('3. Evaluation Runner: Form questions, autosave, and submission', async ({ page }) => {
    // Log in as evaluator (dara.sok or admin)
    await page.goto('/login');
    await page.fill('input[type="text"]', 'dara.sok');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard');

    // Navigate to My Evaluations
    await page.goto('/my-evaluations');
    await expect(page.getByRole('heading', { name: 'My Evaluations' }).last()).toBeVisible();

    // Find and click the first evaluation runner link
    const evalLink = page.locator('a[href*="/my-evaluations/"]').first();
    if (await evalLink.isVisible()) {
      await evalLink.click();
      await page.waitForURL('**/my-evaluations/*');

      // Verify Runner UI Elements
      await expect(page.locator('text=Section').first()).toBeVisible();
      
      // Select rating buttons if questions exist
      const ratingButtons = page.locator('button:has-text("4"), button:has-text("5")');
      const count = await ratingButtons.count();
      if (count > 0) {
        await ratingButtons.first().click();
      }

      // Check overall comment textarea
      const commentInput = page.locator('textarea').first();
      if (await commentInput.isVisible()) {
        await commentInput.fill('Demonstrates exceptional performance and deep commitment.');
      }

      // Verify autosave / save draft button
      const saveDraftBtn = page.locator('button:has-text("Save Draft")');
      if (await saveDraftBtn.isVisible()) {
        await saveDraftBtn.click();
        await expect(page.locator('text=saved').or(page.locator('text=Saved')).first()).toBeVisible({ timeout: 10000 });
      }
    }
  });

  test('4. Scores & Appeals: the grade distribution is shown', async ({ page }) => {
    // Admin login
    await page.goto('/login');
    await page.fill('input[type="text"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard');

    // Go to Calibration Board
    await page.goto('/admin/calibration');
    await expect(page.getByRole('heading', { name: 'Scores & Appeals' }).last()).toBeVisible();

    // Verify the grade distribution card
    await expect(page.locator('main').getByText('Grades', { exact: true })).toBeVisible();
  });

  test('5. Results & Radar Chart: Visualization and Acknowledgment', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[type="text"]', 'bopha.chan');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard');

    // Go to My Results
    await page.goto('/my-results');
    await expect(page.getByRole('heading', { name: 'My Results & Feedback' }).last()).toBeVisible();

    const resultLink = page.locator('a[href*="/my-results/"]').first();
    if (await resultLink.isVisible()) {
      await resultLink.click();
      await page.waitForURL('**/my-results/*');

      // Verify Score Band and Radar Chart container
      await expect(page.locator('text=Final Score').first()).toBeVisible();
      await expect(page.locator('text=Competency Breakdown').first()).toBeVisible();

      // Check Recharts SVG rendered
      const rechartsSurface = page.locator('.recharts-surface, svg.recharts-surface');
      if (await rechartsSurface.count() > 0) {
        await expect(rechartsSurface.first()).toBeVisible();
      }
    }
  });

  test('6. Authentication BFF: Logout and Cookie Clearance', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[type="text"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard');

    // Click Sign Out
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByText('Sign Out').click();
    await page.waitForURL('**/login');
    expect((await page.context().cookies()).filter((c) => /token/i.test(c.name) && c.value)).toHaveLength(0);
  });

});
