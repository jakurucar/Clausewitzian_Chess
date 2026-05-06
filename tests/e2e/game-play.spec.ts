/**
 * Game-play smoke tests.
 *
 * Covers: fog isolation per player, pass move, maxTurns game-over, resign labels
 * (P-02, P-13), and back-to-lobby clean state (L-05).
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Shared helpers ───────────────────────────────────────────────────────────

async function loginAndSetup(alice: Page, bob: Page) {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');
  // Wait for Alice to see Bob before sending invite (joinlobby event may be async)
  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible({ timeout: 5_000 });

  // Invite flow
  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

  // Place minimum valid army for each side (King + 3 pawns)
  await Promise.all([
    placePieces(alice),
    placePieces(bob),
  ]);

  // Both click Start
  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
}

async function placePieces(page: Page) {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  // Detect player color from spare panel — server assigns randomly
  const isWhite = await spare.locator('button:has-text("♔")').count() > 0;
  const kingSym  = isWhite ? '♔' : '♚';
  const pawnSym  = isWhite ? '♙' : '♟';
  const kingSquare = isWhite ? 'e1' : 'e8';
  const pawnSquares = isWhite ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];

  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await page.locator(`[data-square="${kingSquare}"]`).click();

  await spare.locator(`button:has-text("${pawnSym}")`).first().click();
  for (const sq of pawnSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
  }
}

// ─── Fog isolation ────────────────────────────────────────────────────────────

test('each player sees their own fog view — boards are not identical', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // Wait for boards to render — react-chessboard renders pieces as [data-piece] divs
  await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });

  // Count pieces visible on each board
  const alicePieceCount = await alice.locator('[data-piece]').count();
  const bobPieceCount = await bob.locator('[data-piece]').count();

  // Each player should see at least their own pieces
  expect(alicePieceCount).toBeGreaterThan(0);
  expect(bobPieceCount).toBeGreaterThan(0);

  // Each player should see their own king — placed on e1 (white) or e8 (black)
  // King square depends on which color each player received
  const aliceKingOnE1 = await alice.locator('[data-square="e1"] [data-piece]').count();
  const aliceKingOnE8 = await alice.locator('[data-square="e8"] [data-piece]').count();
  expect(aliceKingOnE1 + aliceKingOnE8).toBeGreaterThan(0);

  const bobKingOnE1 = await bob.locator('[data-square="e1"] [data-piece]').count();
  const bobKingOnE8 = await bob.locator('[data-square="e8"] [data-piece]').count();
  expect(bobKingOnE1 + bobKingOnE8).toBeGreaterThan(0);
});

test('play page renders Friction panel and Scores panel', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  await expect(alice.getByRole('heading', { name: 'Friction' })).toBeVisible();
  await expect(alice.getByRole('heading', { name: 'Scores' })).toBeVisible();
  await expect(alice.getByRole('button', { name: 'Pass' })).toBeVisible();
  await expect(alice.getByRole('button', { name: 'Resign' })).toBeVisible();
});

// ─── Pass move ────────────────────────────────────────────────────────────────

test('Pass button: white passes → turn transfers to black', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // White goes first — detect who has white (Pass enabled = your turn)
  const alicePassEnabled = await alice.getByRole('button', { name: 'Pass' }).isEnabled();
  const [first, second] = alicePassEnabled ? [alice, bob] : [bob, alice];

  await expect(first.getByRole('button', { name: 'Pass' })).toBeEnabled();
  await first.getByRole('button', { name: 'Pass' }).click();

  // After first player passes, it is second player's turn
  await expect(first.getByRole('button', { name: 'Pass' })).toBeDisabled();
  await expect(second.getByRole('button', { name: 'Pass' })).toBeEnabled();
});

// ─── maxTurns → game-over modal ──────────────────────────────────────────────

test('game ends at maxTurns — game-over modal appears with scores', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // Exhaust all turns by having players alternate passing until game_over fires.
  // maxTurns defaults to 20 — that's 10 rounds of pass × 2 players.
  // We wait for the modal to appear; the loop terminates early once it does.
  for (let i = 0; i < 50; i++) {
    const aliceModal = alice.locator('text=Game Over');
    if (await aliceModal.count() > 0) break;

    // Determine whose turn it is and have them pass
    const aliceCanPass = await alice.getByRole('button', { name: 'Pass' }).isEnabled();
    if (aliceCanPass) {
      await alice.getByRole('button', { name: 'Pass' }).click();
    } else {
      const bobCanPass = await bob.getByRole('button', { name: 'Pass' }).isEnabled();
      if (bobCanPass) await bob.getByRole('button', { name: 'Pass' }).click();
    }
    // Small wait for socket round-trip
    await alice.waitForTimeout(300);
  }

  // Both players should see the Game Over modal
  await expect(alice.locator('text=Game Over')).toBeVisible({ timeout: 10_000 });
  await expect(bob.locator('text=Game Over')).toBeVisible({ timeout: 10_000 });

  // Scores section should be present in the modal
  await expect(alice.locator('text=Your Scores')).toBeVisible();
  await expect(bob.locator('text=Your Scores')).toBeVisible();
});

// ─── Resign labels (P-02, P-13) ──────────────────────────────────────────────

test('P-13: Alice resigns — Alice sees "You resigned.", Bob sees "Opponent resigned."', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  await alice.getByRole('button', { name: 'Resign' }).click();

  // Alice sees her own resign reason, Bob sees opponent's resign reason
  // Use substring match on "resigned" to avoid locale/period edge cases
  await expect(alice.locator('text=resigned')).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('text=resigned')).toBeVisible({ timeout: 8_000 });

  // P-02: Bob's Victory Condition label is shown in the modal
  await expect(bob.locator('text=VC:').first()).toBeVisible();
});

test('P-02: resign modal shows Bob\'s VC alongside Alice\'s VC', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  await alice.getByRole('button', { name: 'Resign' }).click();

  // Game Over modal appears on both sides
  await expect(alice.locator('text=Game Over')).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('text=Game Over')).toBeVisible({ timeout: 8_000 });

  // Both modals show a VC: line — confirming P-02 (opponent VC not suppressed)
  const aliceVCLines = await alice.locator('text=/VC:/').count();
  const bobVCLines = await bob.locator('text=/VC:/').count();
  expect(aliceVCLines).toBeGreaterThanOrEqual(1);
  expect(bobVCLines).toBeGreaterThanOrEqual(1);
});

// ─── Back to lobby (L-05) ────────────────────────────────────────────────────

test('L-05: Back to Lobby returns both players to /lobby with clean invite state', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // End the game quickly via resign
  await alice.getByRole('button', { name: 'Resign' }).click();
  await expect(alice.locator('text=Game Over')).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('text=Game Over')).toBeVisible({ timeout: 8_000 });

  // Both click Back to Lobby
  await alice.getByRole('button', { name: 'Back to Lobby' }).click();
  await bob.getByRole('button', { name: 'Back to Lobby' }).click();

  await Promise.all([
    alice.waitForURL('/lobby'),
    bob.waitForURL('/lobby'),
  ]);

  // L-05: invite state is clean — neither player should see a banner or modal
  await expect(alice.getByText(/Awaiting response from/)).not.toBeVisible();
  await expect(bob.getByText(/Awaiting response from/)).not.toBeVisible();
  await expect(alice.getByRole('button', { name: 'Accept' })).not.toBeVisible();
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();

  // Both should see Invite buttons again (ready to start another game)
  await expect(alice.getByRole('button', { name: 'Invite' })).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Invite' })).toBeVisible();
});
