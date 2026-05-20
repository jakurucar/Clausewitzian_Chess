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
// @ts-nocheck

import { expect, Page, BrowserContext } from '@playwright/test';
import { test as base, loginAs } from './fixtures';

// ─── Unique username helpers ───────────────────────────────────────────────────

let _userCounter = 0;
function nextUsernames(): { alice: string; bob: string } {
  _userCounter++;
  return { alice: `Alice${_userCounter}`, bob: `Bob${_userCounter}` };
}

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

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function placeMinimalArmy(page: Page) {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });
  const isWhite = await spare.locator('button:has-text("♔")').count() > 0;
  const kingSym = isWhite ? '♔' : '♚';
  const pawnSym = isWhite ? '♙' : '♟';
  const kingSquare = isWhite ? 'e1' : 'e8';
  const pawnSquares = isWhite ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];
  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await page.locator(`[data-square="${kingSquare}"]`).click();
  await spare.locator(`button:has-text("${pawnSym}")`).first().click();
  for (const sq of pawnSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
  }
}

async function startGame(alice: Page, bob: Page) {
  const { alice: aliceName, bob: bobName } = nextUsernames();
  await loginAs(alice, aliceName);
  await loginAs(bob, bobName);
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({ timeout: 5_000 });
  await alice.getByRole('listitem').filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);
  await Promise.all([placeMinimalArmy(alice), placeMinimalArmy(bob)]);
  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
}

// ─── Tests ───────────────────────────────────────────────────────────────────

test('/spectator route loads and shows empty state when no games running', async ({ charlie }) => {
  await charlie.goto('/spectator');
  await expect(charlie.getByText(/Select a match from the right rail/i)).toBeVisible({ timeout: 5_000 });
});

test('spectator sees game appear in rail after game starts', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  await startGame(alice, bob);
  // Game should appear in the spectator rail
  await expect(charlie.getByText(/Alice|Bob/i)).toBeVisible({ timeout: 8_000 });
});

test('clicking game card in rail makes it the featured game', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  await startGame(alice, bob);
  // Click first game card
  const gameCard = charlie.getByRole('button').filter({ hasText: /Alice|Bob/ }).first();
  await expect(gameCard).toBeVisible({ timeout: 8_000 });
  await gameCard.click();
  // Featured panel should show boards or player names
  await expect(charlie.getByText(/Alice|Bob/i).nth(1)).toBeVisible({ timeout: 5_000 });
  // Empty state message should be gone
  await expect(charlie.getByText(/Select a match from the right rail/i))
    .not.toBeVisible({ timeout: 3_000 });
});

test('featured game board updates in real-time after a pass move', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  await startGame(alice, bob);
  const gameCard = charlie.getByRole('button').filter({ hasText: /Alice|Bob/ }).first();
  await expect(gameCard).toBeVisible({ timeout: 8_000 });
  await gameCard.click();
  // Wait for boards to appear
  await charlie.waitForTimeout(1_000);
  // Read the featured game's actualFEN from Charlie's store before the pass
  const fenBefore = await charlie.evaluate(
    () => (window as unknown as { __gameStore?: { getState: () => { actualFEN?: string } } })
      .__gameStore?.getState().actualFEN ?? null
  );
  // One player passes
  const aliceCanPass = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  await (aliceCanPass ? alice : bob).getByRole('button', { name: 'Pass turn' }).click();
  // Spectator receives gameupdate — poll until the store reflects the updated FEN
  await expect.poll(
    () => charlie.evaluate(
      () => (window as unknown as { __gameStore?: { getState: () => { actualFEN?: string } } })
        .__gameStore?.getState().actualFEN ?? null
    ),
    { timeout: 5_000 }
  ).not.toBe(fenBefore);
  const fenAfter = await charlie.evaluate(
    () => (window as unknown as { __gameStore?: { getState: () => { actualFEN?: string } } })
      .__gameStore?.getState().actualFEN ?? null
  );
  // After a pass move the FEN's active color flips — fenAfter must differ from fenBefore,
  // proving the spectator received and applied the gameupdate event.
  // __gameStore is always present in build:e2e builds. A null value here means the
  // test hook is broken — that IS a bug worth catching, so we fail explicitly.
  expect(fenBefore, '__gameStore.actualFEN was null before pass — test hook missing?').not.toBeNull();
  expect(fenAfter, '__gameStore.actualFEN was null after pass — gameupdate not applied?').not.toBeNull();
  expect(fenAfter).not.toBe(fenBefore);
  // A pass move flips the active color in the FEN (field index 1 in the space-delimited string)
  expect(fenAfter!.split(' ')[1]).not.toBe(fenBefore!.split(' ')[1]);
});

test('gameover event → featured panel shows match-ended state', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  await startGame(alice, bob);
  const gameCard = charlie.getByRole('button').filter({ hasText: /Alice|Bob/ }).first();
  await expect(gameCard).toBeVisible({ timeout: 8_000 });
  await gameCard.click();
  await charlie.waitForTimeout(500);
  // Alice resigns — triggers gameover
  await alice.getByRole('button', { name: 'Resign' }).click();
  // Spectator.jsx FeaturedCard renders this exact string when gameEnded=true.
  await expect(charlie.getByText('This match has ended.')).toBeVisible({ timeout: 8_000 });
  // Game card must be removed from the rail (onGameOver filters it out of activeGames)
  await expect(charlie.getByRole('button').filter({ hasText: /Alice.*Bob|Bob.*Alice/ }))
    .not.toBeVisible({ timeout: 3_000 });
  // Spectator page must not have crashed — Live spectator header is still present
  await expect(charlie.getByText('Live spectator')).toBeVisible({ timeout: 2_000 });
});

test('no active games — spectator shows empty rail and empty state', async ({ charlie }) => {
  await charlie.goto('/spectator');
  await expect(charlie.getByText(/Select a match from the right rail/i)).toBeVisible({ timeout: 5_000 });
  // No game cards in rail
  const gameCards = charlie.getByRole('button').filter({ hasText: /vs/ });
  expect(await gameCards.count()).toBe(0);
});

test('spectator deep-linked to game sees "This match has ended." when a player resigns', async ({ alice, bob, charlie }) => {
  await startGame(alice, bob);

  // gameId lives in Zustand (not the URL). Read it from the test-mode hook
  // exposed on window.__connectionStore (available in build:e2e builds only).
  const gameId = await alice.evaluate(
    () => (window as unknown as { __connectionStore?: { getState: () => { gameId?: string } } })
      .__connectionStore?.getState().gameId ?? null
  );
  if (!gameId) throw new Error('Could not read gameId from Alice\'s __connectionStore');

  // Charlie deep-links directly into the spectator view for this specific game.
  await charlie.goto(`/spectator?gameId=${gameId}`);

  // Wait for the featured panel to show the game (player names visible).
  await expect(charlie.getByText(/Alice|Bob/i)).toBeVisible({ timeout: 8_000 });

  // Alice resigns — this is the fix being validated: the resign handler now
  // emits gameover to 'spectator:<gameId>' before deleting the active game.
  await alice.getByRole('button', { name: 'Resign' }).click();

  // Spectator.jsx FeaturedCard renders this exact string when gameEnded=true.
  await expect(charlie.getByText('This match has ended.')).toBeVisible({ timeout: 8_000 });
});

test('navigate away and back — no crash (featuredGameIdRef stale-closure guard)', async ({ alice, bob, charlie }) => {
  await charlie.goto('/spectator');
  await startGame(alice, bob);
  await expect(charlie.getByRole('button').filter({ hasText: /Alice|Bob/ }).first())
    .toBeVisible({ timeout: 8_000 });
  // Navigate away
  await charlie.goto('/login');
  // Navigate back
  await charlie.goto('/spectator');
  // Page should be functional — no crash. The "Live spectator" header is always rendered
  // regardless of game state; its presence confirms the page mounted without error.
  await expect(charlie.getByText('Live spectator')).toBeVisible({ timeout: 5_000 });
  // Featured panel shows either the empty-state prompt or a live game — both are valid
  // after navigating back while Alice and Bob are still playing. This assertion must fail
  // if the page is blank, shows a React error boundary, or renders neither known state.
  // Use exact strings: the empty-state sentinel from FeaturedCard (game=null branch),
  // OR a game card button labelled with Alice/Bob from the rail (game=running branch).
  // A React error boundary replaces both with an error UI — neither would be visible.
  const emptyStateText = 'Select a match from the right rail to spectate.';
  const emptyStateVisible = await charlie.getByText(emptyStateText, { exact: true }).isVisible();
  const aliceName = charlie.getByRole('button').filter({ hasText: /Alice\d+|Bob\d+/ }).first();
  const gameCardVisible = await aliceName.isVisible();
  expect(
    emptyStateVisible || gameCardVisible,
    `After navigate-back, expected either empty-state ("${emptyStateText}") or a game card button — page may be blank or showing an error boundary`,
  ).toBe(true);
});
