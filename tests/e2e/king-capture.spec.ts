/**
 * King-capture → game-over flow (B-11 regression).
 *
 * Guards the fix that ensures both players reach the game-over modal when a
 * king is captured under the "King Capture" victory condition. Before B-11 was
 * fixed, the capturing player's client crashed instead of showing the modal.
 *
 * Test structure mirrors game-play.spec.ts: shared loginAndSetup helper,
 * workers: 1 / fullyParallel: false (playwright.config.ts).
 *
 * NOTE — Move sequence not yet implemented (see TODO below).
 * The setup, login, invite, and ready-up flow is fully wired; the assertions
 * are written and ready. What's missing is a helper that drives piece drags on
 * the play board to reach a king-capturable position.
 *
 * TEST_COLOR is pinned to 'inviter' by global-setup.ts, so Alice is always white.
 * VITE_TEST_VC is pinned to '0' → 'King Capture' victory condition.
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Shared setup helper ──────────────────────────────────────────────────────

/**
 * Log in both players, run the invite flow, place pieces, and start the game.
 * Both pages land on /play before this resolves.
 *
 * Piece layout (mirrors game-play.spec.ts placePieces):
 *   White: King e1, Pawns a2 b2 c2
 *   Black: King e8, Pawns a7 b7 c7
 */
async function loginAndSetup(alice: Page, bob: Page): Promise<void> {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  // Wait for Alice to see Bob before sending invite (joinlobby event is async)
  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible({ timeout: 5_000 });

  // Invite flow
  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

  // Place pieces for both sides, then start
  await Promise.all([placePieces(alice), placePieces(bob)]);

  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
}

async function placePieces(page: Page): Promise<void> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  const isWhite = await spare.locator('button:has-text("♔")').count() > 0;
  const kingSym    = isWhite ? '♔' : '♚';
  const pawnSym    = isWhite ? '♙' : '♟';
  const kingSquare = isWhite ? 'e1' : 'e8';
  const pawnSquares = isWhite ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];

  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await page.locator(`[data-square="${kingSquare}"]`).click();

  await spare.locator(`button:has-text("${pawnSym}")`).first().click();
  for (const sq of pawnSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
  }
}

/**
 * Drag a piece from one square to another using Playwright's mouse API.
 *
 * react-chessboard v5 renders board squares as [data-square] divs and pieces
 * as [data-piece] children. A drag requires: mousedown on the source square's
 * piece child → mousemove to the target square → mouseup on the target.
 *
 * The board must be visible and it must be the dragging player's turn.
 */
async function dragPiece(page: Page, from: string, to: string): Promise<void> {
  const fromLocator = page.locator(`[data-square="${from}"]`);
  const toLocator   = page.locator(`[data-square="${to}"]`);

  const fromBox = await fromLocator.boundingBox();
  const toBox   = await toLocator.boundingBox();

  if (!fromBox || !toBox) {
    throw new Error(`dragPiece: could not get bounding box for "${from}" or "${to}"`);
  }

  const fromX = fromBox.x + fromBox.width  / 2;
  const fromY = fromBox.y + fromBox.height / 2;
  const toX   = toBox.x   + toBox.width    / 2;
  const toY   = toBox.y   + toBox.height   / 2;

  await page.mouse.move(fromX, fromY);
  await page.mouse.down();
  // Playwright recommends intermediate steps for reliable drag-and-drop
  await page.mouse.move(toX, toY, { steps: 10 });
  await page.mouse.up();

  // Allow one socket round-trip (move → opponent receives) to settle
  await page.waitForTimeout(300);
}

/**
 * Wait for the active player's Pass button to be enabled, then determine
 * which page currently holds the turn.
 */
async function whoseTurn(alice: Page, bob: Page): Promise<{ active: Page; waiting: Page }> {
  const aliceEnabled = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  return aliceEnabled
    ? { active: alice, waiting: bob }
    : { active: bob,   waiting: alice };
}

// ─── King capture → game-over (B-11 regression) ──────────────────────────────

test.describe('King capture → game-over modal (B-11)', () => {
  /**
   * Full king-capture flow.
   *
   * TODO: implement the move sequence.
   *
   * The test is wired end-to-end: both players are in /play, assertions are
   * ready. What's needed is a sequence of dragPiece() calls that result in one
   * player's king landing on the square occupied by the opponent's king.
   *
   * Constraints:
   *  - Alice = white (TEST_COLOR=inviter), Bob = black (both pinned by global-setup)
   *  - VC is always 'King Capture' (VITE_TEST_VC=0)
   *  - Starting position: King e1 + Pawns a2 b2 c2 vs King e8 + Pawns a7 b7 c7
   *  - Moves are pseudo-legal (no check/checkmate enforcement) — the king can
   *    walk directly into and through enemy territory
   *  - White moves first; turns must alternate (check whoseTurn() each step)
   *
   * Suggested route (un-optimised, needs verification against actual board):
   *   White: Ke1→e2, Ke2→e3, Ke3→e4, Ke4→e5, Ke5→e6, Ke6→e7, Ke7→e8 (captures king)
   *   Black must pass or move pawns between white's moves (7 black turns needed)
   *
   * Use `whoseTurn(alice, bob)` to detect whose turn it is before each drag,
   * then call `dragPiece(active, from, to)`.
   *
   * Once moves are implemented, remove the test.skip() call below and delete
   * this TODO block.
   */
  test.skip('king capture ends the game — both players see the game-over modal', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    // ── Move sequence goes here ──────────────────────────────────────────────
    // Example structure (replace with verified squares):
    //
    //   for (const [from, to] of whiteMoves) {
    //     const { active } = await whoseTurn(alice, bob);
    //     await dragPiece(active, from, to);
    //   }
    //
    // The loop must interleave white and black moves. Both players need to
    // move — not just the attacker — or the server will reject out-of-turn moves.
    //
    // Sequence sketch:
    //   White Ke1→e2 | Black pass (or Ka8→a7)
    //   White Ke2→e3 | Black pass
    //   White Ke3→e4 | Black pass
    //   White Ke4→e5 | Black pass
    //   White Ke5→e6 | Black pass
    //   White Ke6→e7 | Black pass
    //   White Ke7→e8 (king capture)
    //
    // Note: "Pass turn" button is a React button, not a drag. Use:
    //   await active.getByRole('button', { name: 'Pass turn' }).click();
    // ── ─────────────────────────────────────────────────────────────────────

    // ── Assertions ───────────────────────────────────────────────────────────

    // Both players must see the game-over modal.
    // Timeout is generous — kingcapture → comparescores socket round-trip can
    // take several hundred ms, especially under CI load.
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });

    // The modal must not be blank — "King Capture" reason string must appear.
    // REASON_LABELS['king_capture'] = 'King captured.' (GameOverModal.jsx)
    await expect(alice.locator('.mo-card').getByText('King captured.')).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('King captured.')).toBeVisible();

    // Score grid must be present (guards against the pre-B-11 crash that left
    // the modal in a broken/empty render state)
    await expect(alice.locator('.mo-card').getByText('Your scores')).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('Your scores')).toBeVisible();
  });

  /**
   * Smoke test: both players reach /play with King Capture VC active.
   *
   * This runs unconditionally (no skip). It confirms the game starts correctly
   * under the conditions needed for the king-capture flow, and acts as a
   * canary for any setup regressions that would make the full test invalid.
   */
  test('game starts under King Capture VC — both players reach /play', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    // Board is rendered — at least one piece visible on each side
    await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });

    // King Capture VC is active — Pass and Resign buttons confirm game running
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeVisible();
    await expect(alice.getByRole('button', { name: 'Resign' })).toBeVisible();
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeVisible();
    await expect(bob.getByRole('button', { name: 'Resign' })).toBeVisible();

    // White (Alice, pinned by TEST_COLOR=inviter) has first turn
    // Alice's Pass should be enabled; Bob's should be disabled
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeDisabled();
  });
});
