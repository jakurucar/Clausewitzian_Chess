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
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);
  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);
}

/** Place pieces for one side.
 *  color: 'white' | 'black'
 *  Places King + 3 pawns in the conventional home-rank squares.
 */
async function placePieces(page: import('@playwright/test').Page, color: 'white' | 'black') {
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

// ─── S-01: board orientation ──────────────────────────────────────────────────

test('S-01: white player sees board with rank 1 at the bottom (no color inversion)', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  // White is typically Alice (server assigns white to the inviting player).
  // The data-boardorientation attribute on react-chessboard's wrapper reflects
  // the orientation prop passed to it.
  // We verify Alice's board is NOT flipped by checking that a1 is in the bottom-left,
  // meaning the board's [data-square="a1"] square is at a higher offsetTop than a8.
  const a1Top = await alice.locator('[data-square="a1"]').evaluate((el) => el.getBoundingClientRect().top);
  const a8Top = await alice.locator('[data-square="a8"]').evaluate((el) => el.getBoundingClientRect().top);
  expect(a1Top).toBeGreaterThan(a8Top);

  // Bob (black) should see rank 8 at the bottom (board flipped)
  const b1Top = await bob.locator('[data-square="a1"]').evaluate((el) => el.getBoundingClientRect().top);
  const b8Top = await bob.locator('[data-square="a8"]').evaluate((el) => el.getBoundingClientRect().top);
  expect(b8Top).toBeGreaterThan(b1Top);
});

// ─── Budget counter ───────────────────────────────────────────────────────────

test('placing a piece decrements the budget counter correctly', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  // Read initial budget display — "0 / 42 pts"
  const budgetLabel = alice.locator('text=/\\d+ \\/ \\d+ pts/');
  await expect(budgetLabel).toBeVisible();

  const initialText = await budgetLabel.textContent();
  const initialSpent = parseInt(initialText!.split('/')[0].trim(), 10);

  // Place king (value = 0 in PIECE_VALUES? No — King has no cost in default config.
  // A Pawn costs 1pt. Place a pawn to verify the counter moves.
  await alice.locator('button:has-text("♙")').first().click();
  await alice.locator('[data-square="a2"]').click();

  const afterText = await budgetLabel.textContent();
  const afterSpent = parseInt(afterText!.split('/')[0].trim(), 10);

  // Budget spent should have increased by the pawn's value (≥ 1)
  expect(afterSpent).toBeGreaterThan(initialSpent);
});

// ─── S-04: second king rejected ───────────────────────────────────────────────

test('S-04: placing a second king is rejected', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  // Place first king
  await alice.locator('button:has-text("♔")').first().click();
  await alice.locator('[data-square="e1"]').click();

  // Select king again and try to place on another square
  await alice.locator('button:has-text("♔")').first().click();
  await alice.locator('[data-square="d1"]').click();

  // d1 should remain empty — only one king placed
  // Count squares that have a piece image from react-chessboard in the home ranks
  const kingSquareOccupied = await alice.locator('[data-square="d1"] img').count();
  expect(kingSquareOccupied).toBe(0);

  // e1 still has the king
  const kingE1 = await alice.locator('[data-square="e1"] img').count();
  expect(kingE1).toBeGreaterThan(0);
});

// ─── S-05: budget uses pieceCapabilities values ────────────────────────────────

test('S-05: budget enforces pieceCapabilities — custom pawn value reflected in budget', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  // Open Piece Config modal
  await alice.getByRole('button', { name: 'Piece Config' }).click();
  // Modal title is an h2 with text "Piece Config"
  await expect(alice.locator('h2:has-text("Piece Config")')).toBeVisible();

  // PieceConfigModal renders a table: rows K Q R B N P.
  // Pawn is the last row (index 5). Each row has 8 inputs; Value is the last (index 7).
  // Locate the Pawn row by its label text, then get the last number input in that row.
  const pawnRow = alice.locator('tr').filter({ hasText: 'Pawn' });
  const valueInput = pawnRow.locator('input[type="number"]').last();
  await valueInput.fill('5');

  // Submit with Apply button
  await alice.getByRole('button', { name: 'Apply' }).click();
  // Modal should close
  await expect(alice.locator('h2:has-text("Piece Config")')).not.toBeVisible();

  // Now place a pawn and verify budget increased by exactly 5
  const budgetLabel = alice.locator('text=/\\d+ \\/ \\d+ pts/');
  const beforeText = await budgetLabel.textContent();
  const beforeSpent = parseInt(beforeText!.split('/')[0].trim(), 10);

  await alice.locator('button:has-text("♙")').first().click();
  await alice.locator('[data-square="a2"]').click();

  const afterText = await budgetLabel.textContent();
  const afterSpent = parseInt(afterText!.split('/')[0].trim(), 10);

  expect(afterSpent - beforeSpent).toBe(5);
});

// ─── Both ready → /play ───────────────────────────────────────────────────────

test('both players click Start Game — both navigate to /play', async ({ alice, bob }) => {
  await reachSetup(alice, bob);

  await placePieces(alice, 'white');
  await placePieces(bob, 'black');

  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();

  await Promise.all([
    alice.waitForURL('/play'),
    bob.waitForURL('/play'),
  ]);
});
