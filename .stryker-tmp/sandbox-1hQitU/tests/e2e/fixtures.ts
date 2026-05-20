// @ts-nocheck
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
 * Fills the login form and waits until the browser has navigated to /lobby.
 *
 * Selector rationale (confirmed against Login.jsx):
 *   - input: `input[placeholder="what do we call you?"]`  — the only <input> on the page
 *   - button: `button[type="submit"]`          — the Join button
 */
export async function loginAs(page: Page, name: string): Promise<void> {
  await page.goto('/login');
  await page.waitForSelector('input[placeholder="what do we call you?"]', { timeout: 8_000 });
  await page.fill('input[placeholder="what do we call you?"]', name);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/lobby', { timeout: 8_000 });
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

  seed: async ({}, use) => {    // eslint-disable-line @typescript-eslint/no-unused-vars
    await use(SEED);
  },
});

export { expect } from '@playwright/test';
