/**
 * Spectator page E2E tests.
 *
 * Covers: live game list, featured game selection, real-time board updates,
 * gameover handling, deep-linking, empty state, and stale-closure guard.
 *
 * Architecture notes:
 *   - Three browser contexts: alice + bob play, charlie spectates
 *   - Pass move is used to advance game state (simplest, no drag needed)
 *   - Spectator receives gameupdate / gameover via io.to('spectator:<id>')
 */
import * as path from 'path';
import { expect, Page, BrowserContext } from '@playwright/test';
import { test as base, loginAs } from './fixtures';
import { placePieces } from './helpers';
import { restartServer } from './server-manager';

const PROJECT_ROOT = path.resolve(__dirname, '../..');

// ─── Three-player fixture ─────────────────────────────────────────────────────

interface ThreePlayerFixtures {
  alice: Page;
  bob: Page;
  charlie: Page;
}

const test = base.extend<ThreePlayerFixtures>({
  charlie: async ({ browser }, use) => {
    const ctx: BrowserContext = await browser.newContext();
    const page: Page = await ctx.newPage();
    await use(page);
    await ctx.close();
  },
});

// Restart the server before the spectator suite. After 100+ tests the server
// accumulates in-memory state and socket handles that exhaust resources; a
// fresh process gives this suite a clean slate without affecting test logic.
base.beforeAll(async () => {
  await restartServer(PROJECT_ROOT);
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function startGame(alice: Page, bob: Page): Promise<{ aliceName: string; bobName: string }> {
  const aliceName = await loginAs(alice);
  const bobName = await loginAs(bob);
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({
    timeout: 5_000,
  });
  await alice
    .getByRole('listitem')
    .filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' })
    .click();
  await bob.locator('button.lb-hub-btn').click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);
  await Promise.all([placePieces(alice), placePieces(bob)]);
  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
  return { aliceName, bobName };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

test('/spectator route loads and shows empty state when no games running', async ({ charlie }) => {
  await charlie.goto('/spectator');
  await expect(charlie.getByText(/Select a match from the right rail/i)).toBeVisible({
    timeout: 5_000,
  });
});

test('no active games — spectator shows empty rail and empty state', async ({ charlie }) => {
  await charlie.request.get('http://localhost:3000/__test/reset');
  await charlie.goto('/spectator');
  await expect(charlie.getByText(/Select a match from the right rail/i)).toBeVisible({
    timeout: 5_000,
  });
  // No game cards in rail
  const gameCards = charlie.getByRole('button').filter({ hasText: /vs/ });
  expect(await gameCards.count()).toBe(0);
});

test('spectator sees game appear in rail after game starts', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  const { aliceName, bobName } = await startGame(alice, bob);
  const namePattern = new RegExp(`${aliceName}|${bobName}`);
  await expect(charlie.getByText(namePattern)).toBeVisible({ timeout: 8_000 });
});

test('clicking game card in rail makes it the featured game', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  const { aliceName, bobName } = await startGame(alice, bob);
  const namePattern = new RegExp(`${aliceName}|${bobName}`);
  const gameCard = charlie.getByRole('button').filter({ hasText: namePattern }).first();
  await expect(gameCard).toBeVisible({ timeout: 8_000 });
  await gameCard.click();
  await expect(charlie.getByText(namePattern).nth(1)).toBeVisible({ timeout: 5_000 });
  await expect(charlie.getByText(/Select a match from the right rail/i)).not.toBeVisible({
    timeout: 3_000,
  });
});

test('featured game board updates in real-time after a pass move', async ({
  alice,
  bob,
  charlie,
}) => {
  await charlie.goto('/spectator');
  const { aliceName, bobName } = await startGame(alice, bob);
  const namePattern = new RegExp(`${aliceName}|${bobName}`);
  const gameCard = charlie.getByRole('button').filter({ hasText: namePattern }).first();
  await expect(gameCard).toBeVisible({ timeout: 8_000 });
  await gameCard.click();
  // Wait for boards to appear
  // Wait for spectatorState to arrive (sent in response to spectatorJoin with gameId)
  await charlie.waitForFunction(
    () => typeof (window as Record<string, unknown>).__spectatorState !== 'undefined',
    { timeout: 5_000 }
  );
  // Read the truth FEN before the pass — exposed via __spectatorState in VITE_TEST_MODE
  type SpectatorStateHook = { truth?: string };
  const fenBefore = await charlie.evaluate(
    () =>
      ((window as Record<string, unknown>).__spectatorState as SpectatorStateHook)?.truth ?? null
  );
  // One player passes
  const aliceCanPass = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  await (aliceCanPass ? alice : bob).getByRole('button', { name: 'Pass turn' }).click();
  // Poll until __spectatorState.truth reflects the updated FEN (sendscores → spectatorState)
  await expect
    .poll(
      () =>
        charlie.evaluate(
          () =>
            ((window as Record<string, unknown>).__spectatorState as SpectatorStateHook)?.truth ??
            null
        ),
      { timeout: 8_000 }
    )
    .not.toBe(fenBefore);
  const fenAfter = await charlie.evaluate(
    () =>
      ((window as Record<string, unknown>).__spectatorState as SpectatorStateHook)?.truth ?? null
  );
  expect(
    fenBefore,
    '__spectatorState.truth was null before pass — hook missing or spectatorJoin not fired?'
  ).not.toBeNull();
  expect(
    fenAfter,
    '__spectatorState.truth was null after pass — spectatorState not received?'
  ).not.toBeNull();
  expect(fenAfter).not.toBe(fenBefore);
  // A pass move flips the active color in the FEN (field index 1 in the space-delimited string)
  expect(fenAfter!.split(' ')[1]).not.toBe(fenBefore!.split(' ')[1]);
});

test('gameover event → featured panel shows match-ended state', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  const { aliceName, bobName } = await startGame(alice, bob);
  const namePattern = new RegExp(`${aliceName}|${bobName}`);
  const gameCard = charlie.getByRole('button').filter({ hasText: namePattern }).first();
  await expect(gameCard).toBeVisible({ timeout: 8_000 });
  await gameCard.click();
  // Get alice's gameId so we can verify charlie has featured the right game
  const aliceGameId = await alice.evaluate(
    () =>
      (
        (window as Record<string, unknown>).__connectionStore as
          | { getState: () => { gameId?: string } }
          | undefined
      )?.getState().gameId ?? null
  );
  // Wait for charlie's featuredGameId to match alice's game (ref + spectatorState both set)
  await charlie.waitForFunction(
    (gid: string) =>
      (window as Record<string, unknown>).__featuredGameId === gid &&
      typeof (window as Record<string, unknown>).__spectatorState !== 'undefined',
    aliceGameId,
    { timeout: 8_000 }
  );
  await alice.getByRole('button', { name: 'Resign' }).click();
  await expect(charlie.getByText('This match has ended.')).toBeVisible({ timeout: 8_000 });
  await expect(charlie.getByRole('button').filter({ hasText: namePattern })).not.toBeVisible({
    timeout: 3_000,
  });
  await expect(charlie.getByText('Live spectator')).toBeVisible({ timeout: 2_000 });
});

test('spectator deep-linked to game sees "This match has ended." when a player resigns', async ({
  alice,
  bob,
  charlie,
}) => {
  const { aliceName, bobName } = await startGame(alice, bob);
  const namePattern = new RegExp(`${aliceName}|${bobName}`);

  const gameId = await alice.evaluate(
    () =>
      (
        window as unknown as { __connectionStore?: { getState: () => { gameId?: string } } }
      ).__connectionStore?.getState().gameId ?? null
  );
  if (!gameId) throw new Error("Could not read gameId from Alice's __connectionStore");

  await charlie.goto(`/spectator?gameId=${gameId}`);

  await expect(charlie.getByText(namePattern).first()).toBeVisible({ timeout: 8_000 });
  // Wait for charlie's featuredGameId to match the deep-linked gameId AND spectatorState to arrive
  await charlie.waitForFunction(
    (gid: string) =>
      (window as Record<string, unknown>).__featuredGameId === gid &&
      typeof (window as Record<string, unknown>).__spectatorState !== 'undefined',
    gameId,
    { timeout: 8_000 }
  );

  await alice.getByRole('button', { name: 'Resign' }).click();

  // Spectator.jsx FeaturedCard renders this exact string when gameEnded=true.
  await expect(charlie.getByText('This match has ended.')).toBeVisible({ timeout: 8_000 });
});

test('spectator reaction appears in feed', async ({ alice, bob, charlie }) => {
  const { aliceName, bobName } = await startGame(alice, bob);
  await loginAs(charlie);
  const namePattern = new RegExp(`${aliceName}|${bobName}`);
  await expect(charlie.locator('.lb-game').filter({ hasText: namePattern })).toBeVisible({
    timeout: 5_000,
  });
  await charlie.locator('.lb-game').filter({ hasText: namePattern }).click();
  await expect(charlie.locator('.sp-featured')).toBeVisible({ timeout: 8_000 });
  await charlie.waitForFunction(
    () => typeof (window as Record<string, unknown>).__spectatorState !== 'undefined',
    { timeout: 8_000 }
  );
  await charlie.locator('.sp-react-btn').filter({ hasText: '🔥' }).click();
  await expect(charlie.locator('.sp-react-feed')).toContainText('🔥', { timeout: 3_000 });
});

test('navigate away and back — no crash (featuredGameIdRef stale-closure guard)', async ({
  alice,
  bob,
  charlie,
}) => {
  await charlie.goto('/spectator');
  const { aliceName, bobName } = await startGame(alice, bob);
  const namePattern = new RegExp(`${aliceName}|${bobName}`);
  await expect(charlie.getByRole('button').filter({ hasText: namePattern }).first()).toBeVisible({
    timeout: 8_000,
  });
  await charlie.goto('/login');
  await charlie.goto('/spectator');
  await expect(charlie.getByText('Live spectator')).toBeVisible({ timeout: 5_000 });
  const emptyStateText = 'Select a match from the right rail to spectate.';
  const emptyStateVisible = await charlie.getByText(emptyStateText, { exact: true }).isVisible();
  const gameCardVisible = await charlie
    .getByRole('button')
    .filter({ hasText: namePattern })
    .first()
    .isVisible();
  expect(
    emptyStateVisible || gameCardVisible,
    `After navigate-back, expected either empty-state ("${emptyStateText}") or a game card button — page may be blank or showing an error boundary`
  ).toBe(true);
});
