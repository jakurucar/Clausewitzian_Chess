/**
 * Setup page smoke tests.
 *
 * Covers: board orientation (S-01), budget decrement, king uniqueness (S-04),
 * budget using pieceCapabilities values (S-05), and both-ready → /play navigation.
 */
import { expect } from '@playwright/test';
import { test, loginAs } from './fixtures';

/** Navigate both players through the invite flow to /setup. */
async function reachSetup(alice: import('@playwright/test').Page, bob: import('@playwright/test').Page) {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');
  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible({ timeout: 5_000 });
  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);
}

/** Place pieces for one side.
 *  color: 'white' | 'black'
 *  Places King + 3 pawns in the conventional home-rank squares.
 */
async function placePieces(page: import('@playwright/test').Page) {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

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

// ─── S-01: board orientation ──────────────────────────────────────────────────

test('S-01: white player sees board with rank 1 at the bottom (no color inversion)', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  // Wait for board squares to render before doing geometric checks
  await expect(alice.locator('[data-square="a1"]').first()).toBeVisible({ timeout: 5_000 });
  await expect(bob.locator('[data-square="a1"]').first()).toBeVisible({ timeout: 5_000 });

  // Detect which player is white (white = inviter, but server assigns randomly)
  const spareA = alice.locator('[data-testid="spare-panel"]');
  await expect(spareA).toBeVisible({ timeout: 5_000 });
  const aliceIsWhite = await spareA.locator('button:has-text("♔")').count() > 0;
  const [whitePage, blackPage] = aliceIsWhite ? [alice, bob] : [bob, alice];

  // White's board: rank 1 at the bottom (a1 has higher offsetTop than a8)
  const wA1Top = await whitePage.locator('[data-square="a1"]').first().evaluate((el) => el.getBoundingClientRect().top);
  const wA8Top = await whitePage.locator('[data-square="a8"]').first().evaluate((el) => el.getBoundingClientRect().top);
  expect(wA1Top).toBeGreaterThan(wA8Top);

  // Black's board: rank 8 at the bottom (a8 has higher offsetTop than a1)
  const bA1Top = await blackPage.locator('[data-square="a1"]').first().evaluate((el) => el.getBoundingClientRect().top);
  const bA8Top = await blackPage.locator('[data-square="a8"]').first().evaluate((el) => el.getBoundingClientRect().top);
  expect(bA8Top).toBeGreaterThan(bA1Top);
});

// ─── Budget counter ───────────────────────────────────────────────────────────

test('placing a piece decrements the budget counter correctly', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  // Read initial budget display — "0 / 42 pts"
  const budgetLabel = alice.locator('text=/\\d+ \\/ \\d+ pts/');
  await expect(budgetLabel).toBeVisible();

  const initialText = await budgetLabel.textContent();
  const initialSpent = parseInt(initialText!.split('/')[0].trim(), 10);

  // Detect Alice's color then place a pawn to verify the counter moves
  const spare2 = alice.locator('[data-testid="spare-panel"]');
  const isWhite2 = await spare2.locator('button:has-text("♔")').count() > 0;
  const pawnSym2  = isWhite2 ? '♙' : '♟';
  const pawnSq2   = isWhite2 ? 'a2' : 'a7';
  await spare2.locator(`button:has-text("${pawnSym2}")`).first().click();
  await alice.locator(`[data-square="${pawnSq2}"]`).click();

  const afterText = await budgetLabel.textContent();
  const afterSpent = parseInt(afterText!.split('/')[0].trim(), 10);

  // Budget spent should have increased by the pawn's value (≥ 1)
  expect(afterSpent).toBeGreaterThan(initialSpent);
});

// ─── S-04: second king rejected ───────────────────────────────────────────────

test('S-04: placing a second king is rejected', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  const spare = alice.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  // Detect Alice's color — server assigns randomly
  const isWhite = await spare.locator('button:has-text("♔")').count() > 0;
  const kingSym   = isWhite ? '♔' : '♚';
  const kingSquare = isWhite ? 'e1' : 'e8';
  const otherSq   = isWhite ? 'd1' : 'd8';

  // Place first king
  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await alice.locator(`[data-square="${kingSquare}"]`).click();
  // react-chessboard renders pieces as [data-piece] divs, not <img>
  await expect(alice.locator(`[data-square="${kingSquare}"] [data-piece]`)).toBeVisible({ timeout: 5_000 });

  // Select king again and try to place on another square
  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await alice.locator(`[data-square="${otherSq}"]`).click();

  // otherSq should remain empty — second king placement rejected by S-04 fix
  const kingSquareOccupied = await alice.locator(`[data-square="${otherSq}"] [data-piece]`).count();
  expect(kingSquareOccupied).toBe(0);

  // kingSquare still has the king
  const kingE1 = await alice.locator(`[data-square="${kingSquare}"] [data-piece]`).count();
  expect(kingE1).toBeGreaterThan(0);
});

// ─── S-05: budget uses pieceCapabilities values ────────────────────────────────

test('S-05: budget enforces pieceCapabilities — custom pawn value reflected in budget', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  // Open Piece capabilities modal (button renamed from 'Piece Config' to 'Pieces' in Session 2)
  await alice.getByRole('button', { name: 'Pieces' }).click();
  await expect(alice.getByText("army's senses")).toBeVisible();

  // Select Pawn in the left rail
  await alice.getByText('Pawn').first().click();

  // Set Point cost (last range slider in the right panel) to 5.
  // Use the native value setter + input event to trigger React's onChange handler.
  const pointCostSlider = alice.locator('input[type="range"]').last();
  await pointCostSlider.evaluate((el: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(el, '5');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // Wait for the settingsUpdate → settingsState socket round-trip to update the store
  await alice.waitForTimeout(400);

  // Close the modal — use the footer cancel button, not the × icon (both match 'Close' by role)
  await alice.getByRole('button', { name: 'Close' }).last().click();
  await expect(alice.getByText("army's senses")).not.toBeVisible();

  // Place a pawn and verify budget increased by exactly 5
  const budgetLabel = alice.locator('text=/\\d+ \\/ \\d+ pts/');
  const beforeText = await budgetLabel.textContent();
  const beforeSpent = parseInt(beforeText!.split('/')[0].trim(), 10);

  const spare3 = alice.locator('[data-testid="spare-panel"]');
  const isWhite3 = await spare3.locator('button:has-text("♔")').count() > 0;
  const pawnSym3 = isWhite3 ? '♙' : '♟';
  const pawnSq3  = isWhite3 ? 'a2' : 'a7';
  await spare3.locator(`button:has-text("${pawnSym3}")`).first().click();
  await alice.locator(`[data-square="${pawnSq3}"]`).click();

  const afterText = await budgetLabel.textContent();
  const afterSpent = parseInt(afterText!.split('/')[0].trim(), 10);

  expect(afterSpent - beforeSpent).toBe(5);
});

// ─── Both ready → /play ───────────────────────────────────────────────────────

test('both players click Start Game — both navigate to /play', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  await placePieces(alice);
  await placePieces(bob);

  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();

  await Promise.all([
    alice.waitForURL('/play'),
    bob.waitForURL('/play'),
  ]);
});
