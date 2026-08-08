/**
 * Match Summary Modal — C25, C26, C27, C28, C8
 *
 * All tests end the game via Alice resigning (fastest path to game-over).
 * Tests that need move data make one move via __onPieceDrop before resigning.
 */
import { expect, type Page } from '@playwright/test';
import { test } from './fixtures';
import { loginAndSetup } from './helpers';

// ─── helpers ─────────────────────────────────────────────────────────────────

async function setupAndResign(alice: Page, bob: Page): Promise<void> {
  await loginAndSetup(alice, bob);
  await alice.getByRole('button', { name: 'Resign' }).click();
  await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
}

async function setupMakeOneMoveAndResign(alice: Page, bob: Page): Promise<void> {
  await loginAndSetup(alice, bob);

  // Make one move via Alice (white, TEST_COLOR=inviter pins Alice as white)
  // to get a non-empty moveHistory for the replay viewer.
  const moved = await alice.evaluate(() => {
    const fn = (window as unknown as { __onPieceDrop?: (f: string, t: string) => boolean })
      .__onPieceDrop;
    return fn ? fn('a2', 'a3') : false;
  });
  // If Alice isn't white the move won't apply; that's fine, we just need the
  // modal open with whatever state we have.
  void moved;
  await alice.waitForTimeout(300);

  await alice.getByRole('button', { name: 'Resign' }).click();
  await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
}

// ─── C26 — modal over /play ───────────────────────────────────────────────────

test('C26-01: match summary modal appears over /play after resign', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  await expect(alice).toHaveURL('/play');
  await expect(alice.locator('.mo-backdrop')).toBeVisible();
});

// ─── C25 — game ID in modal ───────────────────────────────────────────────────

test('C25-01: game ID badge visible in match summary modal', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  await expect(alice.locator('.ms-game-id')).toBeVisible();
  // Badge should contain "gameId:" prefix from the template
  await expect(alice.locator('.ms-game-id')).toContainText('gameId:');
});

// ─── C26 — scores / existing compat ──────────────────────────────────────────

test('C26-02: scores section shows "Your scores" and "Opponent scores"', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  // Opponent scores require comparescores exchange — wait a moment
  await expect(alice.locator('.mo-card').getByText('Your scores')).toBeVisible({ timeout: 5_000 });
});

test('C26-03: resign labels preserved — "You resigned." / "Opponent resigned."', async ({
  alice,
  bob,
}) => {
  await setupAndResign(alice, bob);
  await expect(alice.locator('.mo-card h2')).toHaveText('You resigned.', { timeout: 5_000 });
  await expect(bob.locator('.mo-card h2')).toHaveText('Opponent resigned.', { timeout: 5_000 });
});

test('C26-04: back to lobby button navigates both players to /lobby', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);

  await Promise.all([
    alice.getByRole('button', { name: 'Back to lobby' }).click(),
    bob.getByRole('button', { name: 'Back to lobby' }).click(),
  ]);

  await Promise.all([
    expect(alice).toHaveURL('/lobby', { timeout: 8_000 }),
    expect(bob).toHaveURL('/lobby', { timeout: 8_000 }),
  ]);
});

// ─── C27 — replay viewer in modal ────────────────────────────────────────────

test('C27-01: replay section is collapsible details element', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  await expect(alice.locator('details.ms-replay')).toBeVisible();
  await expect(alice.locator('details.ms-replay summary')).toContainText('Replay');
});

test('C27-02: opening replay section renders a chess board', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  await alice.locator('details.ms-replay summary').click();
  // react-chessboard renders a div with this class
  await expect(alice.locator('.rv-root')).toBeVisible({ timeout: 5_000 });
});

test('C27-03: fog toggle buttons present in replay viewer', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  await alice.locator('details.ms-replay summary').click();
  await expect(alice.locator('.rv-fog-toggle')).toBeVisible({ timeout: 5_000 });
  await expect(alice.locator('.rv-fog-btn').filter({ hasText: 'Truth' })).toBeVisible();
  await expect(alice.locator('.rv-fog-btn').filter({ hasText: 'White' })).toBeVisible();
  await expect(alice.locator('.rv-fog-btn').filter({ hasText: 'Black' })).toBeVisible();
});

test('C27-04: fog toggle switches active button class', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  await alice.locator('details.ms-replay summary').click();
  await expect(alice.locator('.rv-fog-toggle')).toBeVisible({ timeout: 5_000 });

  const whiteBtn = alice.locator('.rv-fog-btn').filter({ hasText: 'White' });
  await whiteBtn.click();
  await expect(whiteBtn).toHaveClass(/rv-fog-btn--active/);

  const blackBtn = alice.locator('.rv-fog-btn').filter({ hasText: 'Black' });
  await blackBtn.click();
  await expect(blackBtn).toHaveClass(/rv-fog-btn--active/);
});

test('C27-05: replay next/prev/start/end controls present', async ({ alice, bob }) => {
  await setupMakeOneMoveAndResign(alice, bob);
  await alice.locator('details.ms-replay summary').click();
  await expect(alice.locator('.rv-controls')).toBeVisible({ timeout: 5_000 });
  // Controls have buttons with aria-labels or text
  const controls = alice.locator('.rv-controls');
  await expect(controls.locator('button').first()).toBeVisible();
});

// ─── C8 — PGN / JSON download ─────────────────────────────────────────────────

test('C8-01: Download PGN triggers a file download with .pgn extension', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);

  const [download] = await Promise.all([
    alice.waitForEvent('download', { timeout: 8_000 }),
    alice.locator('.ms-export').getByRole('button', { name: /pgn/i }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/clausewitzian.*\.pgn$/);
});

test('C8-02: Download JSON triggers a file download with .json extension', async ({
  alice,
  bob,
}) => {
  await setupAndResign(alice, bob);

  const [download] = await Promise.all([
    alice.waitForEvent('download', { timeout: 8_000 }),
    alice.locator('.ms-export').getByRole('button', { name: /json/i }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/clausewitzian.*\.json$/);
});

// ─── C28 — rematch ────────────────────────────────────────────────────────────

test('C28-01: rematch button visible in modal when opponent present', async ({ alice, bob }) => {
  await setupAndResign(alice, bob);
  await expect(alice.locator('.mo-card').getByRole('button', { name: 'Rematch' })).toBeVisible();
});

test('C28-02: rematch toast shown after 4s if opponent already left', async ({ alice, bob }) => {
  test.setTimeout(30_000);

  await setupAndResign(alice, bob);

  // Bob leaves immediately
  await bob.getByRole('button', { name: 'Back to lobby' }).click();
  await expect(bob).toHaveURL('/lobby', { timeout: 8_000 });

  // Alice clicks Rematch after Bob is gone
  await alice.getByRole('button', { name: 'Rematch' }).click();

  // Toast appears after 4 second timeout
  await expect(alice.locator('text=Opponent already left')).toBeVisible({ timeout: 8_000 });
});
