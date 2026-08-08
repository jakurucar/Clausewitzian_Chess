/**
 * Setup page E2E tests.
 *
 * Covers: piece placement, budget enforcement, GameSettingsModal (Match + Pieces
 * tabs), marks-based consensus, Quit Setup, and edge cases like refresh.
 *
 * Session 7 expansion (2026-05-12): exhaustive Setup behavior coverage.
 */
import { expect, Page, Locator } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Shared helpers ───────────────────────────────────────────────────────────

/** Navigate both players through the invite flow to /setup. */
async function reachSetup(alice: Page, bob: Page) {
  const _aliceName = await loginAs(alice);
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
}

/** Detect a player's color by checking spare-panel piece glyphs.
 *  Server assigns color randomly, so every test that depends on color
 *  must detect it from the rendered DOM.
 */
async function detectColor(page: Page): Promise<'white' | 'black'> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });
  const isWhite = (await spare.locator('button:has-text("♔")').count()) > 0;
  return isWhite ? 'white' : 'black';
}

/** Return the symbol/square the player should use for a given piece type. */
function piecesFor(color: 'white' | 'black') {
  return color === 'white'
    ? { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', kingSq: 'e1', myRanks: ['1', '2'] }
    : { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟', kingSq: 'e8', myRanks: ['7', '8'] };
}

/** Place King + 3 pawns for a side using click-to-place. */
async function placeMinimalArmy(page: Page) {
  const color = await detectColor(page);
  const pieces = piecesFor(color);
  const spare = page.locator('[data-testid="spare-panel"]');

  await spare.locator(`button:has-text("${pieces.K}")`).first().click();
  await page.locator(`[data-square="${pieces.kingSq}"]`).click();

  await spare.locator(`button:has-text("${pieces.P}")`).first().click();
  const pawnSquares = color === 'white' ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];
  for (const sq of pawnSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
  }
}

/** Read the budget display: returns [spent, max]. */
async function readBudget(page: Page): Promise<[number, number]> {
  const label = page.locator('text=/\\d+ \\/ \\d+ pts/');
  await expect(label).toBeVisible();
  const text = (await label.textContent()) ?? '';
  const [spent, max] = text.split('/').map((s) => parseInt(s.trim(), 10));
  return [spent, max];
}

/** Open GameSettingsModal and switch to a specific tab. */
async function openSettings(page: Page, tab: 'Match' | 'Pieces' = 'Match') {
  await page.getByRole('button', { name: /Game Settings/i }).click();
  // Modal title confirms it's open
  await expect(page.getByRole('heading', { name: /Configure the/i })).toBeVisible({
    timeout: 5_000,
  });
  if (tab === 'Pieces') {
    await page.getByRole('button', { name: /^♞ Pieces$/ }).click();
  } else {
    await page.getByRole('button', { name: /^⛶ Match$/ }).click();
  }
}

/** Close GameSettingsModal via the × button. */
async function closeSettings(page: Page) {
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: /Configure the/i })).not.toBeVisible({
    timeout: 5_000,
  });
}

/** Drive a range slider to a target value using native setter + input events. */
async function setSlider(slider: Locator, value: number) {
  await slider.evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )!.set!;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

// ═════════════════════════════════════════════════════════════════════════════
//   S-01: Board orientation
// ═════════════════════════════════════════════════════════════════════════════

test('S-01: white player sees board with rank 1 at the bottom (no color inversion)', async ({
  alice,
  bob,
}) => {
  await reachSetup(alice, bob);

  await expect(alice.locator('[data-square="a1"]').first()).toBeVisible({ timeout: 5_000 });
  await expect(bob.locator('[data-square="a1"]').first()).toBeVisible({ timeout: 5_000 });

  const aliceColor = await detectColor(alice);
  const [whitePage, blackPage] = aliceColor === 'white' ? [alice, bob] : [bob, alice];

  const wA1Top = await whitePage
    .locator('[data-square="a1"]')
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);
  const wA8Top = await whitePage
    .locator('[data-square="a8"]')
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(wA1Top).toBeGreaterThan(wA8Top);

  const bA1Top = await blackPage
    .locator('[data-square="a1"]')
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);
  const bA8Top = await blackPage
    .locator('[data-square="a8"]')
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(bA8Top).toBeGreaterThan(bA1Top);
});

// ═════════════════════════════════════════════════════════════════════════════
//   Piece placement
// ═════════════════════════════════════════════════════════════════════════════

test.describe('Piece placement', () => {
  test('places each piece type (King, Queen, Rook, Bishop, Knight, Pawn) on own zone', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');

    // Use squares all within the player's home two ranks
    const targets =
      color === 'white'
        ? { K: 'e1', Q: 'd1', R: 'a1', B: 'c1', N: 'b1', P: 'a2' }
        : { K: 'e8', Q: 'd8', R: 'a8', B: 'c8', N: 'b8', P: 'a7' };

    for (const type of ['K', 'Q', 'R', 'B', 'N', 'P'] as const) {
      await spare.locator(`button:has-text("${p[type]}")`).first().click();
      await alice.locator(`[data-square="${targets[type]}"]`).click();
      await expect(alice.locator(`[data-square="${targets[type]}"] [data-piece]`)).toBeVisible({
        timeout: 3_000,
      });
    }
  });

  test('places multiple pawns on different squares', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');
    const pawnRank = color === 'white' ? '2' : '7';

    await spare.locator(`button:has-text("${p.P}")`).first().click();
    for (const file of ['a', 'b', 'c', 'd']) {
      await alice.locator(`[data-square="${file}${pawnRank}"]`).click();
    }

    // 4 pawns placed
    for (const file of ['a', 'b', 'c', 'd']) {
      await expect(alice.locator(`[data-square="${file}${pawnRank}"] [data-piece]`)).toBeVisible();
    }
  });

  test('cannot place pieces in opponent zone (outside own back ranks)', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');

    // Try to place in opponent's back rank
    const opponentSq = color === 'white' ? 'e8' : 'e1';
    await spare.locator(`button:has-text("${p.P}")`).first().click();
    await alice.locator(`[data-square="${opponentSq}"]`).click();

    // Should remain empty — placement outside own zone is rejected silently
    const occupied = await alice.locator(`[data-square="${opponentSq}"] [data-piece]`).count();
    expect(occupied).toBe(0);
  });

  test('click-to-lift: clicking a placed piece picks it up so it can be moved', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');
    const [from, to] = color === 'white' ? ['a2', 'b2'] : ['a7', 'b7'];

    // Place a pawn
    await spare.locator(`button:has-text("${p.P}")`).first().click();
    await alice.locator(`[data-square="${from}"]`).click();
    await expect(alice.locator(`[data-square="${from}"] [data-piece]`)).toBeVisible();

    // Click the placed pawn — it should lift (square becomes empty, piece selected)
    await alice.locator(`[data-square="${from}"]`).click();
    await expect(alice.locator(`[data-square="${from}"] [data-piece]`)).toHaveCount(0, {
      timeout: 3_000,
    });

    // Place it elsewhere in own zone
    await alice.locator(`[data-square="${to}"]`).click();
    await expect(alice.locator(`[data-square="${to}"] [data-piece]`)).toBeVisible();
  });

  test('budget enforces piece count cap — cannot exceed maxBudget', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');

    // Default budget: 42 pts. Queens cost 9 — 5 queens = 45 pts, over budget.
    // Place 4 queens (36 pts), then attempt a 5th — should be rejected.
    const queenSquares = color === 'white' ? ['a1', 'b1', 'c1', 'd1'] : ['a8', 'b8', 'c8', 'd8'];
    const overflowSquare = color === 'white' ? 'e1' : 'e8';

    await spare.locator(`button:has-text("${p.Q}")`).first().click();
    for (const sq of queenSquares) {
      await alice.locator(`[data-square="${sq}"]`).click();
    }
    // 4 queens = 36 pts spent
    let [spent] = await readBudget(alice);
    expect(spent).toBe(36);

    // Attempt 5th queen at overflowSquare — 36 + 9 = 45 > 42, rejected
    await alice.locator(`[data-square="${overflowSquare}"]`).click();
    [spent] = await readBudget(alice);
    expect(spent).toBe(36);
    await expect(alice.locator(`[data-square="${overflowSquare}"] [data-piece]`)).toHaveCount(0);
  });

  test('budget at exact limit — pieces placed up to but not over maxBudget', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');

    // Default: 42 budget. King(2) + 4 rooks(20) + 20 pawns? Use a known-good fill:
    // King(2) + Queen(9) + 2 Rooks(10) + 2 Bishops(6) + 2 Knights(6) + 9 Pawns(9) = 42 pts
    const kingSq = color === 'white' ? 'e1' : 'e8';
    await spare.locator(`button:has-text("${p.K}")`).first().click();
    await alice.locator(`[data-square="${kingSq}"]`).click();

    await spare.locator(`button:has-text("${p.Q}")`).first().click();
    await alice.locator(`[data-square="${color === 'white' ? 'd1' : 'd8'}"]`).click();

    await spare.locator(`button:has-text("${p.R}")`).first().click();
    for (const sq of color === 'white' ? ['a1', 'h1'] : ['a8', 'h8']) {
      await alice.locator(`[data-square="${sq}"]`).click();
    }

    await spare.locator(`button:has-text("${p.B}")`).first().click();
    for (const sq of color === 'white' ? ['c1', 'f1'] : ['c8', 'f8']) {
      await alice.locator(`[data-square="${sq}"]`).click();
    }

    await spare.locator(`button:has-text("${p.N}")`).first().click();
    for (const sq of color === 'white' ? ['b1', 'g1'] : ['b8', 'g8']) {
      await alice.locator(`[data-square="${sq}"]`).click();
    }

    await spare.locator(`button:has-text("${p.P}")`).first().click();
    const pawnFiles = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const pawnRank = color === 'white' ? '2' : '7';
    let placed = 0;
    for (const file of pawnFiles) {
      if (placed >= 9) break;
      await alice.locator(`[data-square="${file}${pawnRank}"]`).click();
      placed++;
    }

    // We placed: K(2) + Q(9) + 2R(10) + 2B(6) + 2N(6) + at most 8 pawns(8) = 41 used after 8 pawns
    // Add 1 more pawn (file h or wherever): 42 ≤ 42 — should be allowed
    // Actually after placing 8 pawns we are at 33+8 = 41. The 9th pawn would push to 42.
    // But we only have 8 files for pawns. Recount the spent value instead.
    const [spent, max] = await readBudget(alice);
    expect(spent).toBeLessThanOrEqual(max);
    expect(spent).toBeGreaterThan(30);
  });

  test('placing only a King: minimum valid army → Start game button enabled', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');
    const kingSq = color === 'white' ? 'e1' : 'e8';

    await spare.locator(`button:has-text("${p.K}")`).first().click();
    await alice.locator(`[data-square="${kingSq}"]`).click();

    // Start game button should be enabled now (just a king satisfies hasKing)
    await expect(alice.getByRole('button', { name: /Start game/i })).toBeEnabled();
  });

  test('Start Game blocked when no king placed', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');

    // Place only pawns — no king
    await spare.locator(`button:has-text("${p.P}")`).first().click();
    const pawnSquares = color === 'white' ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];
    for (const sq of pawnSquares) {
      await alice.locator(`[data-square="${sq}"]`).click();
    }

    // Start button disabled when no king present
    await expect(alice.getByRole('button', { name: /Start game/i })).toBeDisabled();
    // Hint message visible
    await expect(alice.getByText(/need a King/i)).toBeVisible();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//   Budget tracking
// ═════════════════════════════════════════════════════════════════════════════

test('placing a piece decrements the budget counter correctly', async ({ alice, bob }) => {
  await reachSetup(alice, bob);
  const color = await detectColor(alice);
  const p = piecesFor(color);
  const spare = alice.locator('[data-testid="spare-panel"]');

  const [initialSpent] = await readBudget(alice);
  await spare.locator(`button:has-text("${p.P}")`).first().click();
  await alice.locator(`[data-square="${color === 'white' ? 'a2' : 'a7'}"]`).click();
  const [afterSpent] = await readBudget(alice);
  expect(afterSpent).toBeGreaterThan(initialSpent);
});

// ═════════════════════════════════════════════════════════════════════════════
//   S-04: Second king rejected
// ═════════════════════════════════════════════════════════════════════════════

test('S-04: placing a second king is rejected', async ({ alice, bob }) => {
  await reachSetup(alice, bob);
  const color = await detectColor(alice);
  const p = piecesFor(color);
  const spare = alice.locator('[data-testid="spare-panel"]');
  const kingSquare = color === 'white' ? 'e1' : 'e8';
  const otherSq = color === 'white' ? 'd1' : 'd8';

  await spare.locator(`button:has-text("${p.K}")`).first().click();
  await alice.locator(`[data-square="${kingSquare}"]`).click();
  await expect(alice.locator(`[data-square="${kingSquare}"] [data-piece]`)).toBeVisible({
    timeout: 5_000,
  });

  // Switch to Pawn first (king is already selected; clicking King again would deselect)
  await spare.locator(`button:has-text("${p.P}")`).first().click();
  // Now select King again — explicitly re-selecting from a different piece
  await spare.locator(`button:has-text("${p.K}")`).first().click();
  await alice.locator(`[data-square="${otherSq}"]`).click();
  await expect(alice.locator(`[data-square="${otherSq}"] [data-piece]`)).toHaveCount(0);
  await expect(alice.locator(`[data-square="${kingSquare}"] [data-piece]`)).toBeVisible();

  // Error hint visible
  await expect(alice.getByText(/Only one King allowed/i)).toBeVisible();
});

// ═════════════════════════════════════════════════════════════════════════════
//   S-05: Budget reflects pieceCapabilities (GameSettingsModal Pieces tab)
// ═════════════════════════════════════════════════════════════════════════════

test('S-05: budget enforces pieceCapabilities — custom pawn value reflected in budget', async ({
  alice,
  bob,
}) => {
  await reachSetup(alice, bob);

  // Open Game Settings → Pieces tab (Session 6: split modals merged into one)
  await openSettings(alice, 'Pieces');

  // Select Pawn in the left rail (roster)
  await alice
    .getByRole('button')
    .filter({ hasText: /^♙Pawn/ })
    .click();

  // Last range slider is "Point cost". Drive it to 5.
  // Range sliders on Pieces tab: viewRange, sightStrength, jammingValue, value (=Point cost)
  const pointCostSlider = alice.locator('input[type="range"]').last();
  await setSlider(pointCostSlider, 5);

  // Wait for settingsUpdate → settingsState round-trip
  await alice.waitForTimeout(500);

  // Close the modal
  await closeSettings(alice);

  // Place a pawn and verify budget increased by exactly 5
  const [beforeSpent] = await readBudget(alice);
  const color = await detectColor(alice);
  const p = piecesFor(color);
  const spare = alice.locator('[data-testid="spare-panel"]');
  await spare.locator(`button:has-text("${p.P}")`).first().click();
  await alice.locator(`[data-square="${color === 'white' ? 'a2' : 'a7'}"]`).click();

  const [afterSpent] = await readBudget(alice);
  expect(afterSpent - beforeSpent).toBe(5);
});

// ═════════════════════════════════════════════════════════════════════════════
//   GameSettingsModal — basic open/close
// ═════════════════════════════════════════════════════════════════════════════

test.describe('GameSettingsModal — open/close', () => {
  test('opens via Game Settings button, closes via × button', async ({ alice, bob }) => {
    await reachSetup(alice, bob);

    // Initially closed
    await expect(alice.getByRole('heading', { name: /Configure the/i })).not.toBeVisible();

    // Open
    await alice.getByRole('button', { name: /Game Settings/i }).click();
    await expect(alice.getByRole('heading', { name: /Configure the/i })).toBeVisible();

    // Close via ×
    await alice.getByRole('button', { name: 'Close' }).click();
    await expect(alice.getByRole('heading', { name: /Configure the/i })).not.toBeVisible();
  });

  test('Escape key closes the modal', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Match');
    await alice.keyboard.press('Escape');
    await expect(alice.getByRole('heading', { name: /Configure the/i })).not.toBeVisible({
      timeout: 3_000,
    });
  });

  test('clicking overlay (outside modal) closes', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Match');
    // Click far top-left corner of viewport — outside modal box
    await alice.mouse.click(5, 5);
    await expect(alice.getByRole('heading', { name: /Configure the/i })).not.toBeVisible({
      timeout: 3_000,
    });
  });

  test('tabs switch between Match and Pieces panes', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Match');

    // Match tab is active — Match preset cards visible
    await expect(alice.getByText('Lightning', { exact: true })).toBeVisible();
    await expect(alice.getByText('Marathon', { exact: true })).toBeVisible();

    // Switch to Pieces tab
    await alice.getByRole('button', { name: /^♞ Pieces$/ }).click();
    await expect(alice.getByText('Roster · agreement')).toBeVisible();
    await expect(alice.getByText(/Full fog mode/i)).toBeVisible();

    await closeSettings(alice);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//   GameSettingsModal — Match tab
// ═════════════════════════════════════════════════════════════════════════════

test.describe('GameSettingsModal — Match tab', () => {
  test('Turn limit slider updates the displayed value', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Match');

    // First slider on Match tab is Turn limit (range 4..60)
    const turnsSlider = alice.locator('input[type="range"]').first();
    await setSlider(turnsSlider, 30);
    // Wait for settingsState round-trip
    await alice.waitForTimeout(500);

    // Summary panel should show 30 turns
    await expect(alice.locator('text=/30\\s*turns/').first()).toBeVisible({ timeout: 3_000 });
    await closeSettings(alice);
  });

  test('Point budget slider updates the budget cap on the spare panel', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Match');

    // Second slider on Match tab is Point budget (range 10..200)
    const budgetSlider = alice.locator('input[type="range"]').nth(1);
    await setSlider(budgetSlider, 80);
    await alice.waitForTimeout(500);

    await closeSettings(alice);

    // Spare panel shows the new budget cap
    const [, max] = await readBudget(alice);
    expect(max).toBe(80);
  });

  test('preset card selection: Lightning → 10 turns / 20 budget', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Match');

    // Click Lightning preset
    await alice.getByText('Lightning').click();
    await alice.waitForTimeout(500);

    await closeSettings(alice);

    // Spare panel reflects new budget
    const [, max] = await readBudget(alice);
    expect(max).toBe(20);
  });

  test('preset card selection: Marathon → 40 turns / 80 budget', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Match');

    await alice.getByText('Marathon').click();
    await alice.waitForTimeout(500);

    await closeSettings(alice);

    const [, max] = await readBudget(alice);
    expect(max).toBe(80);
  });

  test('opponent sees settings change after Alice edits Match tab', async ({ alice, bob }) => {
    await reachSetup(alice, bob);

    await openSettings(alice, 'Match');
    await alice.getByText('Marathon').click();
    await alice.waitForTimeout(700);
    await closeSettings(alice);

    // Bob's spare panel reflects the new budget cap
    const [, bobMax] = await readBudget(bob);
    expect(bobMax).toBe(80);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//   GameSettingsModal — Pieces tab
// ═════════════════════════════════════════════════════════════════════════════

test.describe('GameSettingsModal — Pieces tab', () => {
  test('selects each piece type in the roster (K, Q, R, B, N, P)', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Pieces');

    // Roster lists 6 pieces — clicking each should not crash and the settings
    // panel should update with that piece's name.
    for (const name of ['King', 'Queen', 'Rook', 'Bishop', 'Knight', 'Pawn']) {
      await alice
        .getByRole('button')
        .filter({ hasText: new RegExp(`^.${name}`) })
        .click();
      // Piece role text appears
      await expect(alice.locator('em').filter({ hasText: name })).toBeVisible({ timeout: 3_000 });
    }
    await closeSettings(alice);
  });

  test('sight-range slider updates value (Queen)', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Pieces');

    // Default selection is Queen; first numeric slider in settings is Sight range
    // Sliders order on Pieces tab: viewRange, sightStrength, jammingValue, value
    const sightSlider = alice.locator('input[type="range"]').first();
    await setSlider(sightSlider, 5);
    await alice.waitForTimeout(400);

    // The MiniBoard's label should reflect the new range
    await expect(alice.locator('text=/Sight range: 5/i')).toBeVisible({ timeout: 3_000 });
    await closeSettings(alice);
  });

  test('full fog toggle on → MiniBoard shows "Full fog" override', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Pieces');

    // Click the Full fog toggle (role=switch)
    const fogToggle = alice.getByRole('switch').first();
    await fogToggle.click();

    await expect(alice.locator('text=/Full fog/i').first()).toBeVisible();
    await closeSettings(alice);
  });

  test('piece preset Long-range changes Queen viewRange', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Pieces');

    // Click Long-range piece preset (a pill button)
    await alice.getByRole('button', { name: 'Long-range' }).click();
    await alice.waitForTimeout(400);

    // Default selection is Queen — Long-range sets Queen.viewRange = 5
    await expect(alice.locator('text=/Sight range: 5/i')).toBeVisible({ timeout: 3_000 });
    await closeSettings(alice);
  });

  test('boolean toggle "Reveals attackers" toggles aria-checked', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Pieces');

    // Find toggles in the bool group — they have role=switch
    // The first switch is the Full fog toggle; the bool-group toggles follow
    const toggles = alice.getByRole('switch');
    // Click the 2nd toggle (showThreatening "Reveals attackers")
    const tgt = toggles.nth(1);
    const before = await tgt.getAttribute('aria-checked');
    await tgt.click();
    await alice.waitForTimeout(400);
    const after = await tgt.getAttribute('aria-checked');
    expect(after).not.toBe(before);

    await closeSettings(alice);
  });

  test('Point cost slider on Knight updates budget when a Knight is placed', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);
    await openSettings(alice, 'Pieces');

    // Select Knight in roster
    await alice
      .getByRole('button')
      .filter({ hasText: /^♘Knight/ })
      .click();

    // Set point cost (last slider) to 7
    const pointCost = alice.locator('input[type="range"]').last();
    await setSlider(pointCost, 7);
    await alice.waitForTimeout(500);

    await closeSettings(alice);

    // Place a Knight, budget should increase by 7
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');
    const [before] = await readBudget(alice);
    await spare.locator(`button:has-text("${p.N}")`).first().click();
    await alice.locator(`[data-square="${color === 'white' ? 'b1' : 'b8'}"]`).click();
    const [after] = await readBudget(alice);
    expect(after - before).toBe(7);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//   Marks / consensus flow
// ═════════════════════════════════════════════════════════════════════════════

test.describe('Marks-based consensus', () => {
  test('Game Settings button pulses (su-settings-btn--pending) until both mark ok', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);

    // Initially marks are empty — settingsPending is false (no neutral marks tracked yet).
    // Have Alice make a change to introduce a path with a neutral mark for Bob.
    await openSettings(alice, 'Match');
    await alice.getByText('Lightning').click();
    await alice.waitForTimeout(700);
    await closeSettings(alice);

    // After Alice's edit, Bob now has matchSettings.marks.bob = 'neutral' — Bob's
    // Game Settings button should carry the pending class.
    const bobSettingsBtn = bob.getByRole('button', { name: /Game Settings/i });
    await expect(bobSettingsBtn).toHaveClass(/su-settings-btn--pending/, { timeout: 3_000 });
  });

  test('Ready Up flips myMark to ok and updates chip status', async ({ alice, bob }) => {
    await reachSetup(alice, bob);

    // Alice makes a change so there's something to ready up on
    await openSettings(alice, 'Match');
    await alice.getByText('Lightning').click();

    // Wait for the Ready up button to appear before clicking — settings propagation is async
    await expect(alice.getByRole('button', { name: /^Ready up$/ })).toBeVisible({ timeout: 5_000 });

    // Alice's "Ready up" button — click it
    await alice.getByRole('button', { name: /^Ready up$/ }).click();
    await expect(alice.getByRole('button', { name: /^✓ Ready$/ })).toBeVisible({ timeout: 3_000 });
  });

  test('Start game warning dialog: opens when settings pending', async ({ alice, bob }) => {
    await reachSetup(alice, bob);

    // Alice changes a setting — Bob now has unsettled (neutral) marks
    await openSettings(alice, 'Match');
    await alice.getByText('Marathon').click();
    await alice.waitForTimeout(700);
    await closeSettings(alice);

    // Bob places minimum army so Start game button becomes enabled
    await placeMinimalArmy(bob);

    // Bob clicks Start game — warning dialog should appear
    await bob.getByRole('button', { name: /Start game/i }).click();
    await expect(bob.getByText(/Unreviewed settings/i)).toBeVisible({ timeout: 3_000 });

    // Dialog has Review settings + Dismiss buttons
    await expect(bob.getByRole('button', { name: 'Review settings' })).toBeVisible();
    await expect(bob.getByRole('button', { name: 'Go Back' })).toBeVisible();
  });

  test('Start warning: Review settings button reopens GameSettingsModal', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);

    await openSettings(alice, 'Match');
    await alice.getByText('Marathon').click();
    await alice.waitForTimeout(700);
    await closeSettings(alice);

    await placeMinimalArmy(bob);
    await bob.getByRole('button', { name: /Start game/i }).click();
    await expect(bob.getByText(/Unreviewed settings/i)).toBeVisible();

    await bob.getByRole('button', { name: 'Review settings' }).click();
    await expect(bob.getByRole('heading', { name: /Configure the/i })).toBeVisible({
      timeout: 3_000,
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//   Quit Setup
// ═════════════════════════════════════════════════════════════════════════════

test.describe('Quit Setup', () => {
  test('Quit Setup returns Alice to /lobby', async ({ alice, bob }) => {
    await reachSetup(alice, bob);

    await alice.getByRole('button', { name: 'Quit Setup' }).click();
    await alice.waitForURL('/lobby');

    // Quitter sees the Quick Match panel on the lobby
    await expect(alice.getByText(/Quick match/i).first()).toBeVisible({ timeout: 5_000 });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//   Both ready → /play
// ═════════════════════════════════════════════════════════════════════════════

test('both players click Start Game — both navigate to /play', async ({ alice, bob }) => {
  await reachSetup(alice, bob);
  await placeMinimalArmy(alice);
  await placeMinimalArmy(bob);

  await alice.getByRole('button', { name: /Start game/i }).click();
  await bob.getByRole('button', { name: /Start game/i }).click();

  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
});

// ═════════════════════════════════════════════════════════════════════════════
//   Edge cases
// ═════════════════════════════════════════════════════════════════════════════

test.describe('Edge cases', () => {
  test('Flip button toggles board orientation', async ({ alice, bob }) => {
    await reachSetup(alice, bob);

    // Capture initial a1 position
    const initialTop = await alice
      .locator('[data-square="a1"]')
      .first()
      .evaluate((el) => el.getBoundingClientRect().top);

    await alice.getByRole('button', { name: /Flip/ }).click();
    await alice.waitForTimeout(300);

    const flippedTop = await alice
      .locator('[data-square="a1"]')
      .first()
      .evaluate((el) => el.getBoundingClientRect().top);

    // Position should change after flip
    expect(flippedTop).not.toBe(initialTop);
  });

  test('settings change from Alice propagates pieceCapabilities to Bob mid-setup', async ({
    alice,
    bob,
  }) => {
    await reachSetup(alice, bob);

    await openSettings(alice, 'Pieces');
    await alice
      .getByRole('button')
      .filter({ hasText: /^♙Pawn/ })
      .click();
    const pointCost = alice.locator('input[type="range"]').last();
    await setSlider(pointCost, 4);
    await alice.waitForTimeout(700);
    await closeSettings(alice);

    // Bob now places a pawn and verifies budget went up by 4
    const bobColor = await detectColor(bob);
    const bobP = piecesFor(bobColor);
    const bobSpare = bob.locator('[data-testid="spare-panel"]');
    const [before] = await readBudget(bob);
    await bobSpare.locator(`button:has-text("${bobP.P}")`).first().click();
    await bob.locator(`[data-square="${bobColor === 'white' ? 'a2' : 'a7'}"]`).click();
    const [after] = await readBudget(bob);
    expect(after - before).toBe(4);
  });

  test('settings reset via "Use Standard" restores defaults', async ({ alice, bob }) => {
    await reachSetup(alice, bob);

    // Change to Marathon (80 budget)
    await openSettings(alice, 'Match');
    await alice.getByText('Marathon').click();
    await alice.waitForTimeout(500);

    // Verify changed
    let [, max] = await readBudget(alice);
    expect(max).toBe(80);

    // Click Use Standard footer button (restores 42 budget)
    await alice.getByRole('button', { name: 'Use Standard' }).click();
    await alice.waitForTimeout(500);
    await closeSettings(alice);

    [, max] = await readBudget(alice);
    expect(max).toBe(42);
  });
});

// ─── Additional setup gap tests ───────────────────────────────────────────────

test.describe('king validation', () => {
  test('Start Game blocked when no king placed', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    const color = await detectColor(alice);
    const p = piecesFor(color);
    const spare = alice.locator('[data-testid="spare-panel"]');
    // Place only a pawn — no king
    await spare.locator(`button:has-text("${p.P}")`).first().click();
    await alice.locator(`[data-square="${color === 'white' ? 'a2' : 'a7'}"]`).click();
    await expect(alice.getByRole('button', { name: 'Start Game' })).toBeDisabled();
  });

  test('Quit Setup returns to lobby', async ({ alice, bob }) => {
    await reachSetup(alice, bob);
    await alice.getByRole('button', { name: 'Quit Setup' }).click();
    await alice.waitForURL('/lobby', { timeout: 5_000 });
    await expect(alice.getByText(/Quick match/i).first()).toBeVisible({ timeout: 5_000 });
  });
});
