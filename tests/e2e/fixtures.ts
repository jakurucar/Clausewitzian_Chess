import { test as base, Page, BrowserContext } from '@playwright/test';

/**
 * Non-determinism seed values injected via env at server startup (global-setup.ts).
 * Exposed on the fixture so tests can assert against them without hardcoding.
 */
export const SEED = {
  /** Which player gets white: 'inviter' is always white in E2E runs. */
  color: (process.env.TEST_COLOR ?? 'inviter') as 'inviter' | 'invitee',
  /** Friction variant index (0-3). */
  frictionVariant: parseInt(process.env.VITE_TEST_VC ?? '0', 10),
} as const;

// ---------------------------------------------------------------------------
// Login helper
// ---------------------------------------------------------------------------

/**
 * Navigate to /login, click Connect with whatever vocabulary username the page
 * is currently showing, and wait for /lobby. Re-rolls and retries if the name
 * happens to be "already taken" on the server (handles stale state between runs).
 *
 * Returns the actual username that was accepted by the server.
 */
export async function loginAs(page: Page): Promise<string> {
  await page.goto('/login');
  // Wait for the picker buttons specifically — they render after .cw-card.
  await page.waitForSelector('.lg-username-option', { timeout: 8_000 });

  for (let attempt = 0; attempt < 15; attempt++) {
    const closeBtn = page.locator('.lg-error button');
    if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click();

    const firstOption = page.locator('.lg-username-option').first();
    await firstOption.click();
    const name = ((await firstOption.textContent()) ?? '').trim();
    await page.click('button:has-text("Connect")');

    try {
      await page.waitForURL('**/lobby', { timeout: 5_000 });
      return name;
    } catch {
      // Re-roll and wait for DOM to reflect new names before next attempt.
      const prevName = name;
      await page.click('button:has-text("Re-roll")').catch(() => {});
      await page
        .waitForFunction(
          (prev: string) => {
            const el = document.querySelector('.lg-username-option');
            return el ? (el.textContent?.trim() ?? '') !== prev : false;
          },
          prevName,
          { timeout: 3_000 }
        )
        .catch(() => {});
    }
  }
  throw new Error('loginAs: could not log in after 15 re-rolls');
}

// ---------------------------------------------------------------------------
// Fixture types
// ---------------------------------------------------------------------------

interface TwoPlayerFixtures {
  /** Alice's page — first context, fresh per test. */
  alice: Page;
  /** Bob's page — second context, isolated from Alice. */
  bob: Page;
  /** Seed values for the current test run. */
  seed: typeof SEED;
}

// ---------------------------------------------------------------------------
// Extended test object
// ---------------------------------------------------------------------------

export const test = base.extend<TwoPlayerFixtures>({
  alice: async ({ browser }, use) => {
    const ctx: BrowserContext = await browser.newContext();
    const page: Page = await ctx.newPage();
    await use(page);
    await ctx.close();
  },

  bob: async ({ browser }, use) => {
    const ctx: BrowserContext = await browser.newContext();
    const page: Page = await ctx.newPage();
    await use(page);
    await ctx.close();
  },

  seed: async ({}, use) => {
    // eslint-disable-line @typescript-eslint/no-unused-vars
    await use(SEED);
  },
});

export { expect } from '@playwright/test';
