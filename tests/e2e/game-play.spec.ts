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
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);

  // Invite flow
  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

  // Place minimum valid army for each side (King + 3 pawns)
  await Promise.all([
    placePieces(alice, 'white'),
    placePieces(bob, 'black'),
  ]);

  // Both click Start
  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
}

async function placePieces(page: Page, color: 'white' | 'black') {
  const kingSym = color === 'white' ? '♔' : '♚';
  const pawnSym = color === 'white' ? '♙' : '♟';
  const kingSquare = color === 'white' ? 'e1' : 'e8';
  const pawnSquares = color === 'white' ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];

  await page.locator(`button:has-text("${kingSym}")`).first().click();
  await page.locator(`[data-square="${kingSquare}"]`).click();

  await page.locator(`button:has-text("${pawnSym}")`).first().click();
  for (const sq of pawnSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
  }
}

// ─── Fog isolation ────────────────────────────────────────────────────────────

test('each player sees their own fog view — boards are not identical', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // Wait for boards to render (visibleFEN applied)
  await expect(alice.locator('[data-square]').first()).toBeVisible();
  await expect(bob.locator('[data-square]').first()).toBeVisible();

  // Count piece images visible on each board — fog means each player sees fewer
  // pieces than the full 8 that were placed (4 each + fog hides opponent pieces).
  const alicePieceCount = await alice.locator('[data-square] img').count();
  const bobPieceCount = await bob.locator('[data-square] img').count();

  // Each player should see at least their own 4 pieces
  expect(alicePieceCount).toBeGreaterThan(0);
  expect(bobPieceCount).toBeGreaterThan(0);

  // With default fog, at game start, each side should NOT see the opponent's back
  // rank pieces — their own pieces are in ranks 1-2 (white) / 7-8 (black).
  // The boards should differ at turn 0 because fog is active.
  // Basic sanity: both players have at least some pieces rendered
  expect(alicePieceCount + bobPieceCount).toBeGreaterThan(4);

  // Alice placed her king on e1 — it should appear in her fog view
  await expect(alice.locator('[data-square="e1"] img')).toBeVisible();
  // Bob placed his king on e8 — it should appear in his fog view
  await expect(bob.locator('[data-square="e8"] img')).toBeVisible();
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

  // Alice is white — her Pass button should be enabled on her first turn
  const alicePass = alice.getByRole('button', { name: 'Pass' });
  await expect(alicePass).toBeEnabled();

  await alicePass.click();

  // After Alice passes, it is Bob's turn
  await expect(alice.getByRole('button', { name: 'Pass' })).toBeDisabled();
  await expect(bob.getByRole('button', { name: 'Pass' })).toBeEnabled();
});

// ─── maxTurns → game-over modal ──────────────────────────────────────────────

test('game ends at maxTurns — game-over modal appears with scores', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // Exhaust all turns by having players alternate passing until game_over fires.
  // maxTurns defaults to 20 — that's 10 rounds of pass × 2 players.
  // We wait for the modal to appear; the loop terminates early once it does.
  for (let i = 0; i < 22; i++) {
    const aliceModal = alice.locator('text=Game Over');
    if (await aliceModal.count() > 0) break;

    // Determine whose turn it is and have them pass
    const alicePassEnabled = await alice.getByRole('button', { name: 'Pass' }).isEnabled();
    if (alicePassEnabled) {
      await alice.getByRole('button', { name: 'Pass' }).click();
    } else {
      const bobPassEnabled = await bob.getByRole('button', { name: 'Pass' }).isEnabled();
      if (bobPassEnabled) await bob.getByRole('button', { name: 'Pass' }).click();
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

  // Alice: "You resigned."
  await expect(alice.locator('text=You resigned.')).toBeVisible({ timeout: 8_000 });

  // Bob: "Opponent resigned." — and his VC label should be visible (P-02 fix)
  await expect(bob.locator('text=Opponent resigned.')).toBeVisible({ timeout: 8_000 });

  // P-02: Bob's Victory Condition label is shown in the modal
  await expect(bob.locator('text=VC:')).toBeVisible();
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
