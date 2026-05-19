/**
 * Game-mechanics E2E suite.
 *
 * Tests the full move pipeline: drag → server validates → FEN updates →
 * fog recalculates → both players' boards update → VC accumulates.
 *
 * Drag approaches (verified via tests/e2e/drag-approaches.spec.ts diagnostics):
 *   - CDP `Input.dispatchMouseEvent` ✓ proven by king-capture.spec.ts
 *   - MouseSensor `dispatchEvent` ✓ diagnostic passed
 *   - KeyboardSensor ✗ diagnostic failed (Space + arrows do not register)
 *
 * Both working approaches get coverage. CDP is the primary path because it
 * dispatches at the browser input layer (closest to a real user); the
 * MouseSensor approach gives overlapping coverage at the JS event layer.
 *
 * Constraints (pinned by global-setup.ts):
 *  - TEST_COLOR=inviter → Alice = white
 *  - VITE_TEST_VC=0     → King Capture VC
 *  - Test build serves dist/ with `__gameStore` exposed on window
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Login + setup helpers ───────────────────────────────────────────────────

// Per-test unique username suffix — prevents collisions with leftover server
// state when a previous test's disconnect hasn't fully cleared `users[name]`.
// Each call to loginAndSetupWith generates a fresh pair of usernames.
let _userCounter = 0;
function nextUsernames(): { alice: string; bob: string } {
  _userCounter++;
  return { alice: `Alice${_userCounter}`, bob: `Bob${_userCounter}` };
}

/**
 * Login both players, run the invite flow, place pieces using the given
 * layout function, and reach /play.
 *
 * Usernames are unique per test to avoid `users[name]` collisions when
 * Playwright's context close races with the server's disconnect cleanup
 * (a class of flake seen when 12+ tests in a suite all reuse "Alice"/"Bob").
 */
async function loginAndSetupWith(
  alice: Page,
  bob: Page,
  layout: (page: Page) => Promise<void>,
): Promise<{ aliceName: string; bobName: string }> {
  const { alice: aliceName, bob: bobName } = nextUsernames();

  await loginAs(alice, aliceName);
  await loginAs(bob, bobName);

  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({ timeout: 5_000 });

  await alice.getByRole('listitem').filter({ hasText: bobName }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

  await Promise.all([layout(alice), layout(bob)]);

  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);

  return { aliceName, bobName };
}

/**
 * Login both players, run the invite flow, place a full standard-chess board
 * layout (King + all pieces for each side), reach /play, and set maxTurns=200
 * via the store so a PGN replay (68 moves = 135 half-moves) won't hit the
 * server's default cap of 20.
 *
 * WHY store injection and not the GameSettingsModal slider: the Turn limit
 * slider has `min={4} max={60}` — it cannot reach 200. Injecting via
 * `__gameStore.setMaxTurns` after /play mounts is the correct approach. Both
 * players must receive the injection independently because the store is
 * client-local; it does NOT propagate via socket (the socket path only carries
 * the slider-ranged value set during setup). Setting it on both ensures the
 * rules engine on each client uses the same cap.
 */
async function loginAndSetupFullBoard(
  alice: Page,
  bob: Page,
): Promise<{ aliceName: string; bobName: string }> {
  const { alice: aliceName, bob: bobName } = nextUsernames();

  await loginAs(alice, aliceName);
  await loginAs(bob, bobName);

  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({ timeout: 5_000 });

  await alice.getByRole('listitem').filter({ hasText: bobName }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

  await Promise.all([placeFullBoard(alice), placeFullBoard(bob)]);

  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);

  // Set maxTurns=200 on both clients after Play mounts. The default is 20 which
  // is far too low for a 68-move (135 half-move) PGN replay. The slider only
  // goes to 60 so we inject directly into the store on each client.
  await Promise.all([
    alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const store = (window as any).__gameStore;
      if (!store) throw new Error('__gameStore not exposed — was VITE_TEST_MODE set at build time?');
      store.getState().setMaxTurns(200);
    }),
    bob.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const store = (window as any).__gameStore;
      if (!store) throw new Error('__gameStore not exposed — was VITE_TEST_MODE set at build time?');
      store.getState().setMaxTurns(200);
    }),
  ]);

  return { aliceName, bobName };
}

/**
 * Full standard-chess layout: all 16 pieces per side.
 *
 * White: Ra1 Nb1 Bc1 Qd1 Ke1 Bf1 Ng1 Rh1 + pawns a2–h2
 * Black: Ra8 Nb8 Bc8 Qd8 Ke8 Bf8 Ng8 Rh8 + pawns a7–h7
 *
 * Used by loginAndSetupFullBoard for PGN replay tests where a rich starting
 * position is needed.
 */
async function placeFullBoard(page: Page): Promise<void> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  const isWhite = (await spare.locator('button:has-text("♔")').count()) > 0;
  const sym = isWhite
    ? { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' }
    : { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  const rank1 = isWhite ? '1' : '8';
  const rank2 = isWhite ? '2' : '7';

  // Back rank: R, N, B, Q, K, B, N, R
  const backRank: Array<[keyof typeof sym, string]> = [
    ['R', `a${rank1}`],
    ['N', `b${rank1}`],
    ['B', `c${rank1}`],
    ['Q', `d${rank1}`],
    ['K', `e${rank1}`],
    ['B', `f${rank1}`],
    ['N', `g${rank1}`],
    ['R', `h${rank1}`],
  ];
  for (const [piece, sq] of backRank) {
    await spare.locator(`button:has-text("${sym[piece]}")`).first().click();
    await page.locator(`[data-square="${sq}"]`).click();
  }

  // Pawn rank
  await spare.locator(`button:has-text("${sym.P}")`).first().click();
  for (const file of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
    await page.locator(`[data-square="${file}${rank2}"]`).click();
  }
}

/**
 * Default layout: King + 3 pawns (matches game-play.spec.ts / king-capture).
 */
async function placePiecesKingPawns(page: Page): Promise<void> {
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
 * Layout with two rooks per side — simpler to script moves for captures and
 * material tests.
 *
 * White: King e1, Rooks a1 + h1
 * Black: King e8, Rooks a8 + h8
 */
async function placeKingAndRooks(page: Page): Promise<void> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  const isWhite = await spare.locator('button:has-text("♔")').count() > 0;
  const kingSym = isWhite ? '♔' : '♚';
  const rookSym = isWhite ? '♖' : '♜';
  const kingSquare = isWhite ? 'e1' : 'e8';
  const rookSquares = isWhite ? ['a1', 'h1'] : ['a8', 'h8'];

  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await page.locator(`[data-square="${kingSquare}"]`).click();

  await spare.locator(`button:has-text("${rookSym}")`).first().click();
  for (const sq of rookSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
  }
}

// ─── Drag helpers ───────────────────────────────────────────────────────────

/**
 * Drag via CDP `Input.dispatchMouseEvent` — the proven reliable path for
 * react-chessboard v5 + @dnd-kit in headless Chromium. Mirrors the helper in
 * king-capture.spec.ts (settle frame + 20-step interpolation).
 */
async function dragPieceCDP(page: Page, from: string, to: string): Promise<void> {
  const fromEl = page.locator(`[data-square="${from}"] [data-piece]`).first();
  const toEl   = page.locator(`[data-square="${to}"]`).first();

  await fromEl.waitFor({ state: 'visible', timeout: 5_000 });

  const fromBox = await fromEl.boundingBox();
  const toBox   = await toEl.boundingBox();
  if (!fromBox || !toBox) {
    throw new Error(`dragPieceCDP: missing bounding box for "${from}" or "${to}"`);
  }
  const fromX = fromBox.x + fromBox.width  / 2;
  const fromY = fromBox.y + fromBox.height / 2;
  const toX   = toBox.x   + toBox.width    / 2;
  const toY   = toBox.y   + toBox.height   / 2;

  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed', x: fromX, y: fromY,
      button: 'left', clickCount: 1, buttons: 1,
    });

    const steps = 20;
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: fromX + (toX - fromX) * i / steps,
        y: fromY + (toY - fromY) * i / steps,
        button: 'left', buttons: 1,
      });
      await page.waitForTimeout(10);
    }

    await page.waitForTimeout(50);
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved', x: toX, y: toY,
      button: 'left', buttons: 1,
    });
    await page.waitForTimeout(50);

    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', x: toX, y: toY,
      button: 'left', clickCount: 1, buttons: 0,
    });
  } finally {
    await cdp.detach();
  }

  // 500ms: enough for the server to receive → process → broadcast → client to
  // receive → React to re-render → Pass button to reflect new turn state.
  // 300ms was too tight for the full async round-trip in CI-like conditions.
  await page.waitForTimeout(500);
}

/**
 * Drag via JS-layer mousedown/mousemove/mouseup dispatched directly on the
 * DOM. Goes through React's synthetic event system, which dnd-kit's
 * MouseSensor listens for. Faster than CDP — no separate session — but only
 * runs through the JS event layer.
 */
async function dragPieceMouse(page: Page, from: string, to: string): Promise<void> {
  const fromEl = page.locator(`[data-square="${from}"] [data-piece]`).first();
  const toEl   = page.locator(`[data-square="${to}"]`).first();

  await fromEl.waitFor({ state: 'visible', timeout: 5_000 });

  const fromBox = await fromEl.boundingBox();
  const toBox   = await toEl.boundingBox();
  if (!fromBox || !toBox) {
    throw new Error(`dragPieceMouse: missing bounding box for "${from}" or "${to}"`);
  }
  const fromX = fromBox.x + fromBox.width  / 2;
  const fromY = fromBox.y + fromBox.height / 2;
  const toX   = toBox.x   + toBox.width    / 2;
  const toY   = toBox.y   + toBox.height   / 2;

  await fromEl.dispatchEvent('mousedown', { bubbles: true, buttons: 1, clientX: fromX, clientY: fromY });
  await page.waitForTimeout(50);

  const steps = 15;
  for (let i = 1; i <= steps; i++) {
    const x = fromX + (toX - fromX) * i / steps;
    const y = fromY + (toY - fromY) * i / steps;
    await page.evaluate(({ x, y }) => {
      document.dispatchEvent(new MouseEvent('mousemove', {
        bubbles: true, buttons: 1, clientX: x, clientY: y,
      }));
    }, { x, y });
    await page.waitForTimeout(20);
  }

  await page.waitForTimeout(50);
  await page.evaluate(({ x, y }) => {
    document.dispatchEvent(new MouseEvent('mousemove', {
      bubbles: true, buttons: 1, clientX: x, clientY: y,
    }));
  }, { x: toX, y: toY });
  await page.waitForTimeout(50);

  await toEl.dispatchEvent('mouseup', { bubbles: true, clientX: toX, clientY: toY });
  await page.waitForTimeout(300);
}

// ─── Turn / state helpers ────────────────────────────────────────────────────

async function whoseTurn(alice: Page, bob: Page): Promise<{ active: Page; waiting: Page }> {
  const aliceEnabled = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  return aliceEnabled
    ? { active: alice, waiting: bob }
    : { active: bob,   waiting: alice };
}

async function readActualFEN(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? store.getState().actualFEN : null;
  });
}

async function readMoveNumber(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? store.getState().moveNumber : null;
  });
}

async function readScores(page: Page): Promise<{ vcKing: boolean; vcChecks: number; vcMaterial: number; vcPieces: number } | null> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? store.getState().scores : null;
  });
}

async function readCurrentFrictionPiece(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? store.getState().currentFrictionPiece : null;
  });
}

/**
 * Drive a drag from `from` → `to` on the active player's board, with retries
 * to handle friction-on-piece blocking. When friction blocks the piece, the
 * drag is silently rejected — pass the turn and wait for it to be the active
 * player's turn again, then retry.
 *
 * Returns true if the move eventually succeeded; false if the cap was hit
 * or the game ended (Pass disabled on both sides).
 *
 * `opp` is the other player's page (used to advance turn via opp.pass).
 *
 * NOTE: assumes a 2-rook layout — the opponent's pass click is the only way
 * to give Alice another turn without moving anything else.
 */
async function dragWithFrictionRetries(
  page: Page,
  opp: Page,
  from: string,
  to: string,
  maxAttempts = 4,
  dragFn: (page: Page, from: string, to: string) => Promise<void> = dragPieceCDP,
): Promise<boolean> {
  const pagePass = page.getByRole('button', { name: 'Pass turn' });
  const oppPass  = opp.getByRole('button', { name: 'Pass turn' });

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // If Pass isn't enabled in 3s, game has likely ended — bail out fast.
    try {
      await expect(pagePass).toBeEnabled({ timeout: 3_000 });
    } catch {
      return false;
    }

    await dragFn(page, from, to);

    let moved = false;
    try {
      await expect(pagePass).toBeDisabled({ timeout: 1_500 });
      moved = true;
    } catch {
      // Drag rejected (friction-blocked) — fall through to pass-retry
    }
    if (moved) return true;

    // Pass-cycle to advance friction. If passing fails (game over), bail.
    if (!(await pagePass.isEnabled())) return false;
    await pagePass.click();
    try {
      await expect(oppPass).toBeEnabled({ timeout: 3_000 });
    } catch {
      return false;
    }
    await oppPass.click();
    await page.waitForTimeout(200);
  }
  return false;
}

async function setVCBoth(alice: Page, bob: Page, vc: 'King Capture' | 'Three Check' | 'Most Material' | 'Most Pieces'): Promise<void> {
  for (const p of [alice, bob]) {
    await p.evaluate((value) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const store = (window as any).__gameStore;
      if (!store) throw new Error('__gameStore not exposed');
      store.getState().setVictoryCondition(value);
    }, vc);
  }
}

/**
 * Wait until Alice or Bob's actualFEN reflects a piece on `square` (or absence).
 * Used to confirm server propagation after a drag.
 */
async function waitForPieceOnSquare(page: Page, square: string, present: boolean, timeoutMs = 3_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const count = await page.locator(`[data-square="${square}"] [data-piece]`).count();
    if (present ? count > 0 : count === 0) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

// ────────────────────────────────────────────────────────────────────────────
// 1. Move execution and board sync
// ────────────────────────────────────────────────────────────────────────────

test.describe('Move execution and board sync (CDP drag)', () => {
  test('White moves rook a1→a4 — both players see rook on a4', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    // Confirm Alice starts (white)
    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });

    // Friction (random per turn) may block Rook; retry through it.
    const moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a4');
    expect(moved, 'a1→a4 should eventually succeed after friction retries').toBe(true);

    // Alice sees rook on a4
    await expect(alice.locator('[data-square="a4"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="a1"] [data-piece]')).toHaveCount(0);

    // Server propagates to Bob — his actualFEN matches Alice's
    await bob.waitForTimeout(500);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBeTruthy();
    expect(bobFEN).toBe(aliceFEN);

    // Turn flipped to Bob
    await expect(alicePass).toBeDisabled({ timeout: 2_000 });
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 3_000 });
  });

  test('Black moves rook a8→a5 after white passes — both players see rook on a5', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    // White passes, transferring turn to black
    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });
    await alicePass.click();
    await expect(bobPass).toBeEnabled({ timeout: 5_000 });

    // Use friction-retrying drag (bob's friction is independent of alice's)
    const moved = await dragWithFrictionRetries(bob, alice, 'a8', 'a5');
    expect(moved).toBe(true);

    // Bob sees rook on a5
    await expect(bob.locator('[data-square="a5"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(bob.locator('[data-square="a8"] [data-piece]')).toHaveCount(0);

    // FENs sync across players
    await alice.waitForTimeout(500);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBe(bobFEN);
  });

  test('Consecutive moves alternate correctly (white→black→white)', async ({ alice, bob }) => {
    test.setTimeout(120_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    // Move 1: White a1→a4 (with friction retries)
    let moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a4');
    expect(moved).toBe(true);
    await expect(alice.locator('[data-square="a4"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    // Move 2: Black a8→a5
    moved = await dragWithFrictionRetries(bob, alice, 'a8', 'a5');
    expect(moved).toBe(true);
    await expect(bob.locator('[data-square="a5"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    // Move 3: White h1→h4
    moved = await dragWithFrictionRetries(alice, bob, 'h1', 'h4');
    expect(moved).toBe(true);
    await expect(alice.locator('[data-square="h4"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    // Verify shared truth FENs (rook positions in FEN must match)
    await bob.waitForTimeout(400);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBe(bobFEN);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 2. Captures and material tracking
// ────────────────────────────────────────────────────────────────────────────

test.describe('Captures and material tracking', () => {
  test('White rook captures black rook — captured piece disappears for both players', async ({ alice, bob }) => {
    test.setTimeout(120_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const scoresBefore = await readScores(alice);
    expect(scoresBefore).not.toBeNull();
    const materialBefore = scoresBefore!.vcMaterial;

    // White: a1→a8 captures black rook (with friction retries through black)
    const moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a8');
    expect(moved, 'a1→a8 capture should succeed eventually').toBe(true);

    // White's rook now on a8; black's rook gone
    await expect(alice.locator('[data-square="a8"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="a1"] [data-piece]')).toHaveCount(0);

    // Material score increased on capture (rook = 5)
    const scoresAfter = await readScores(alice);
    expect(scoresAfter).not.toBeNull();
    expect(scoresAfter!.vcMaterial).toBeGreaterThan(materialBefore);

    // Server propagates state to Bob
    await bob.waitForTimeout(500);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBe(bobFEN);
  });

  test('Multiple captures accumulate material score', async ({ alice, bob }) => {
    test.setTimeout(150_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const initialMaterial = (await readScores(alice))!.vcMaterial;

    // Capture #1: a1→a8
    let moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a8');
    expect(moved).toBe(true);
    await expect(alice.locator('[data-square="a8"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    const materialAfterFirst = (await readScores(alice))!.vcMaterial;
    // First capture: rook value = 5
    expect(materialAfterFirst).toBe(initialMaterial + 5);

    // Bob passes back to Alice
    const bobPass = bob.getByRole('button', { name: 'Pass turn' });
    await expect(bobPass).toBeEnabled({ timeout: 8_000 });
    await bobPass.click();

    // Capture #2: h1→h8
    moved = await dragWithFrictionRetries(alice, bob, 'h1', 'h8');
    expect(moved).toBe(true);
    await expect(alice.locator('[data-square="h8"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    const materialAfterSecond = (await readScores(alice))!.vcMaterial;
    // Second capture: another rook = 5, cumulative total = 10
    expect(materialAfterSecond).toBe(initialMaterial + 10);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 3. Fog updates after moves
// ────────────────────────────────────────────────────────────────────────────

test.describe('Fog updates after moves', () => {
  test('Alice and Bob have independent fog views — moving a piece does not reveal squares to opponent', async ({ alice, bob }) => {
    test.setTimeout(120_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    // Wait for the board to render and the store to be populated before reading
    // visibleFEN/actualFEN. The Pass button becoming enabled is the reliable signal
    // that the socket event delivered the initial FEN and the store is hydrated.
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 8_000 });
    await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
    await alice.waitForTimeout(300);
    await bob.waitForTimeout(300);

    // Sanity: each player sees pieces (their own at minimum)
    expect(await alice.locator('[data-piece]').count()).toBeGreaterThan(0);
    expect(await bob.locator('[data-piece]').count()).toBeGreaterThan(0);

    // Alice moves a1→a4 with friction-retry
    const moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a4');
    expect(moved).toBe(true);

    // Wait for socket propagation
    await alice.waitForTimeout(500);

    // Bob's visibleFEN is fog-filtered: it shouldn't equal his actualFEN
    // (fog hides squares Bob can't see).
    const bobVisibleFEN = await bob.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().visibleFEN : null;
    });
    const bobActualFEN = await readActualFEN(bob);
    expect(bobVisibleFEN).toBeTruthy();
    expect(bobActualFEN).toBeTruthy();
    expect(bobVisibleFEN).not.toBe(bobActualFEN);
  });

  test('Alice\'s visible FEN reflects her piece move (own-piece view updates)', async ({ alice, bob }) => {
    test.setTimeout(120_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    // Wait for the store to be hydrated before reading visibleFEN.
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 8_000 });
    await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
    await alice.waitForTimeout(300);

    const aliceVisibleBefore = await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().visibleFEN : null;
    });

    const moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a4');
    expect(moved).toBe(true);
    await expect(alice.locator('[data-square="a4"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    const aliceVisibleAfter = await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().visibleFEN : null;
    });

    // Alice's visibleFEN changed — her rook moved
    expect(aliceVisibleAfter).toBeTruthy();
    expect(aliceVisibleAfter).not.toBe(aliceVisibleBefore);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 4. Friction blocking → rectify / snap-back
// ────────────────────────────────────────────────────────────────────────────

test.describe('Friction and move rejection', () => {
  test('Friction-blocked piece snap-back: piece stays on origin, turn does not advance', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });

    // Wait for Alice's turn (she goes first after setup).
    await expect(alicePass).toBeEnabled({ timeout: 8_000 });

    // Force Rook friction on Alice's board directly via the test hook so the
    // assertion always runs — no RNG dependency. The hook sets both the module
    // singleton (read by handleDrop → isFrictionBlocked) and the Zustand store
    // (drives the UI chip), keeping them in sync.
    await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__frictionOverride('Rook');
    });

    // Confirm the store reflects the injected value before proceeding.
    const fp = await readCurrentFrictionPiece(alice);
    expect(fp).toBe('Rook');

    // a1 is always occupied by Alice's rook after placeKingAndRooks (no moves taken yet).
    const a1HasRook = await alice.locator('[data-square="a1"] [data-piece]').count() > 0;
    expect(a1HasRook).toBe(true);

    // Try to drag a1→a4. Friction-on-Rook should block it inside handleDrop
    // (isFrictionBlocked returns true → handleDrop returns false → no move).
    await dragPieceCDP(alice, 'a1', 'a4');
    // Wait for any async state settle
    await alice.waitForTimeout(400);

    // Rook still on a1 (snap-back)
    expect(await alice.locator('[data-square="a1"] [data-piece]').count()).toBeGreaterThan(0);
    // Empty target a4
    expect(await alice.locator('[data-square="a4"] [data-piece]').count()).toBe(0);
    // Turn still belongs to Alice — friction blocking does not consume the turn
    await expect(alicePass).toBeEnabled({ timeout: 1_500 });
  });

  test('Rectify: rook tries to move horizontally past king — lands on d1 (only correct outcome)', async ({ alice, bob }) => {
    test.setTimeout(150_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    // Setup: white rooks on a1 + h1, white king on e1.
    // Try to move a1 rook to h1 — chess.js rejects (path blocked by king on
    // e1 + h1 already occupied by white's own rook). rectifyIllegalMoves
    // walks b1, c1, d1, finds e1 occupied, retreats to d1, and re-attempts
    // a1→d1, which succeeds.
    //
    // The outcome is DETERMINISTIC given this board position:
    //   - b1, c1, d1 are all empty → rectify can land there
    //   - e1 has the king → blocks traversal
    //   - h1 has a rook → original destination blocked
    //   Rectify always retreats to d1 (last empty square before the blocker).
    //   d1 is the ONLY correct rectify outcome; snap-back is not acceptable here
    //   because rectify (not friction) is what fires when the move is illegal
    //   but the piece is not friction-blocked. We force a non-Rook friction piece
    //   so isFrictionBlocked returns false, ensuring rectify runs rather than
    //   snapping back due to friction.

    // Force a non-Rook friction piece so the rook move is not friction-blocked.
    // This makes the outcome deterministic: the move attempt always reaches
    // rectify, which MUST place the rook on d1.
    await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__frictionOverride('Pawn');
    });
    expect(await readCurrentFrictionPiece(alice)).toBe('Pawn');

    // Wait for Alice's turn (she goes first).
    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    await expect(alicePass).toBeEnabled({ timeout: 8_000 });

    // Drive a1→h1 via __onPieceDrop so we bypass the drag layer entirely.
    // With friction forced to Pawn, isFrictionBlocked returns false for a Rook,
    // so the move attempt reaches chess.js, which rejects it (path blocked),
    // and rectify fires → lands on d1.
    const moved = await alice.evaluate(() => {
      const fn = (window as unknown as {
        __onPieceDrop?: (f: string, t: string) => boolean;
      }).__onPieceDrop;
      if (!fn) throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set?');
      return fn('a1', 'h1');
    });
    expect(moved, 'rectify should execute a1→d1 (returns true when rectify succeeds)').toBe(true);

    await alice.waitForTimeout(500);

    // Rook must be on d1 — the ONLY correct rectify landing square.
    expect(
      await alice.locator('[data-square="d1"] [data-piece]').count(),
      'rectify must land rook on d1 (last empty square before the king on e1)',
    ).toBeGreaterThan(0);

    // a1 is now empty — rook moved
    expect(await alice.locator('[data-square="a1"] [data-piece]').count()).toBe(0);

    // Negative assertions: partial rectify (b1, c1) and over-king (f1, g1)
    // are all bugs.
    expect(
      await alice.locator('[data-square="b1"] [data-piece]').count(),
      'rook must NOT partially rectify to b1',
    ).toBe(0);
    expect(
      await alice.locator('[data-square="c1"] [data-piece]').count(),
      'rook must NOT partially rectify to c1',
    ).toBe(0);
    expect(
      await alice.locator('[data-square="f1"] [data-piece]').count(),
      'rook must NOT appear on f1 (past the king)',
    ).toBe(0);
    expect(
      await alice.locator('[data-square="g1"] [data-piece]').count(),
      'rook must NOT appear on g1 (past the king)',
    ).toBe(0);

    // King on e1 must still be there (never captured/displaced)
    await expect(alice.locator('[data-square="e1"] [data-piece]')).toBeVisible({ timeout: 2_000 });

    // h1 rook (Alice's other rook) must still be there — rectify never touches it
    await expect(alice.locator('[data-square="h1"] [data-piece]')).toBeVisible({ timeout: 2_000 });

    // Server-side propagation: Bob sees the same FEN as Alice.
    await bob.waitForTimeout(400);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBe(bobFEN);
  });

  test('Out-of-turn move rejected: Bob tries to move on Alice\'s turn — piece does not move', async ({ alice, bob }) => {
    test.setTimeout(60_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    // Alice's turn first — Bob's Pass is disabled
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });
    await expect(bobPass).toBeDisabled();

    // Bob's pieces are also not draggable (allowDragging = isMyTurn && !gameOver
    // in Play.jsx). Attempting a drag should be a no-op — piece stays put.
    const bobBeforeA8 = await bob.locator('[data-square="a8"] [data-piece]').count();
    expect(bobBeforeA8).toBeGreaterThan(0);

    await dragPieceCDP(bob, 'a8', 'a5');
    await bob.waitForTimeout(500);

    // Rook is still on a8
    expect(await bob.locator('[data-square="a8"] [data-piece]').count()).toBeGreaterThan(0);
    // a5 is still empty
    expect(await bob.locator('[data-square="a5"] [data-piece]').count()).toBe(0);

    // Turn unchanged
    await expect(alicePass).toBeEnabled();
    await expect(bobPass).toBeDisabled();
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 5. King capture VC — full sequence through actual moves (light variant)
// ────────────────────────────────────────────────────────────────────────────

test.describe('King capture VC: move-driven game end', () => {
  /**
   * The full king-march is covered exhaustively in king-capture.spec.ts.
   * This test exercises a partial sequence: capture confirms FEN evolves
   * through multiple consecutive moves and ends with a king capture on the
   * final step.
   *
   * Uses King + 3 pawns layout (white King e1 vs black King e8) so the
   * king walk is unobstructed.
   */
  test('Three consecutive white-king pushes (e1→e4) — FEN evolves, turn flips, no game-over yet', async ({ alice, bob }) => {
    test.setTimeout(180_000);
    await loginAndSetupWith(alice, bob, placePiecesKingPawns);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    const steps: Array<[string, string]> = [
      ['e1', 'e2'],
      ['e2', 'e3'],
      ['e3', 'e4'],
    ];

    let completed = 0;
    const MAX_ITERS = 15;

    for (let iter = 0; iter < MAX_ITERS && completed < steps.length; iter++) {
      await expect(alicePass).toBeEnabled({ timeout: 8_000 });

      const [from, to] = steps[completed];
      await dragPieceCDP(alice, from, to);

      let moved = false;
      try {
        await expect(alicePass).toBeDisabled({ timeout: 2_000 });
        moved = true;
      } catch { /* friction blocked */ }

      if (moved) {
        // King moved — confirm on board
        await expect(alice.locator(`[data-square="${to}"] [data-piece]`)).toBeVisible({ timeout: 2_000 });
        completed++;
      } else {
        // Pass instead (friction-on-King)
        await alicePass.click();
        await expect(alicePass).toBeDisabled({ timeout: 3_000 });
      }

      await expect(bobPass).toBeEnabled({ timeout: 8_000 });
      await bobPass.click();
      await alice.waitForTimeout(250);
    }

    expect(completed).toBe(steps.length);

    // No game-over modal yet (king still on e4, not e8)
    await expect(alice.locator('.mo-card')).toHaveCount(0);
    await expect(bob.locator('.mo-card')).toHaveCount(0);

    // FENs in sync between players
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBe(bobFEN);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 5b. Game-over modal: Back to lobby navigation
// ────────────────────────────────────────────────────────────────────────────

test.describe('Game-over modal: Back to lobby', () => {
  /**
   * Verifies the "Back to lobby" button in the game-over modal navigates both
   * players back to /lobby after a king-capture ends the game.
   *
   * Reaches game-over via the `__onPieceDrop` window hook (same approach as
   * king-capture.spec.ts) — drives white king e1→e8 capturing the black king.
   * Black passes between each white move to keep turns alternating.
   */
  test('game-over modal: Back to lobby navigates to /lobby', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placePiecesKingPawns);

    const whiteKingPath: Array<[string, string]> = [
      ['e1', 'e2'],
      ['e2', 'e3'],
      ['e3', 'e4'],
      ['e4', 'e5'],
      ['e5', 'e6'],
      ['e6', 'e7'],
      ['e7', 'e8'], // captures black king
    ];

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    // Force a non-King friction piece so the king march is never friction-blocked.
    // 'Pawn' never matches the King type, so isFrictionBlocked always returns false
    // for the king. Re-applied after each advance because advanceFriction rotates
    // the module singleton.
    await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__frictionOverride('Pawn');
    });

    let pathIdx = 0;
    const MAX_ITERS = 25;

    for (let iter = 0; iter < MAX_ITERS && pathIdx < whiteKingPath.length; iter++) {
      await expect(alicePass).toBeEnabled({ timeout: 5_000 });

      const [from, to] = whiteKingPath[pathIdx];
      const moved = await alice.evaluate(
        ([f, t]) => {
          const fn = (window as unknown as {
            __onPieceDrop?: (f: string, t: string) => boolean;
          }).__onPieceDrop;
          if (!fn) throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set?');
          return fn(f, t);
        },
        [from, to] as const,
      );

      if (moved) {
        pathIdx++;
        if (pathIdx === whiteKingPath.length) break;
        // advanceFriction fired — re-apply the override so the next king move
        // is also not friction-blocked.
        await alice.evaluate(() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).__frictionOverride('Pawn');
        });
      } else {
        // Only pass Alice's turn if it's actually her turn (guard against
        // double-pass racing with Bob's turn state).
        if (await alicePass.isEnabled()) {
          await alicePass.click();
          await expect(alicePass).toBeDisabled({ timeout: 3_000 });
        }
      }

      // Wait for Bob's turn, then pass.
      await expect(bobPass).toBeEnabled({ timeout: 8_000 });
      await bobPass.click();
      await expect(bobPass).toBeDisabled({ timeout: 3_000 });
      await alice.waitForTimeout(250);
    }

    if (pathIdx < whiteKingPath.length) {
      throw new Error(`King-capture did not complete within ${MAX_ITERS} iters (stuck at ${pathIdx})`);
    }

    // Both players see the game-over modal
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });

    // Click Back to lobby on both — verify navigation to /lobby
    await alice.locator('.mo-card').getByRole('button', { name: /back to lobby/i }).click();
    await bob.locator('.mo-card').getByRole('button', { name: /back to lobby/i }).click();

    await Promise.all([
      alice.waitForURL('/lobby'),
      bob.waitForURL('/lobby'),
    ]);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 6. Pass vs move: turn counter behavior
// ────────────────────────────────────────────────────────────────────────────

test.describe('Pass vs move: move number progression', () => {
  /**
   * In Clausewitzian Chess, `moveNumber` tracks FULL moves: it increments
   * only after BLACK's turn (matches chess.js semantics — a full move is
   * one white half-move + one black half-move). Both passes and real moves
   * by black contribute equally to the increment.
   */
  test('moveNumber increments by 1 each full round (white + black)', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    // Initial move number on Alice's side
    const moveStart = await readMoveNumber(alice);
    expect(moveStart).not.toBeNull();
    expect(moveStart!).toBeGreaterThanOrEqual(1);

    // Round 1: white passes, black passes → moveNumber +1
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });
    await alicePass.click();
    await expect(bobPass).toBeEnabled({ timeout: 5_000 });
    await bobPass.click();
    await alice.waitForTimeout(400);
    const afterRound1 = await readMoveNumber(alice);
    expect(afterRound1).toBe(moveStart! + 1);

    // Round 2: white passes, black passes → moveNumber +1 again
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });
    await alicePass.click();
    await expect(bobPass).toBeEnabled({ timeout: 5_000 });
    await bobPass.click();
    await alice.waitForTimeout(400);
    const afterRound2 = await readMoveNumber(alice);
    expect(afterRound2).toBe(moveStart! + 2);
  });

  test('move number stays in sync between players across passes', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const moveStart = await readMoveNumber(alice);
    expect(moveStart).not.toBeNull();

    // Drive 5 passes alternating between active players. After each pass,
    // both clients' moveNumber must agree.
    for (let i = 1; i <= 5; i++) {
      const { active } = await whoseTurn(alice, bob);
      await active.getByRole('button', { name: 'Pass turn' }).click();
      await active.waitForTimeout(400);

      const aliceMove = await alice.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s = (window as any).__gameStore;
        return s ? s.getState().moveNumber : null;
      });
      const bobMove = await bob.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s = (window as any).__gameStore;
        return s ? s.getState().moveNumber : null;
      });
      expect(aliceMove, `moveNumber missing after pass ${i}`).not.toBeNull();
      expect(bobMove, `moveNumber missing after pass ${i}`).not.toBeNull();
      expect(aliceMove, `Alice/Bob moveNumber drift after pass ${i}`).toBe(bobMove);
    }
  });

  test('Real move by black bumps moveNumber the same as black pass', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });

    // White passes (no moveNumber change yet)
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });
    await alicePass.click();

    // Black makes a real move (with friction retry — but on black's first
    // turn, friction also could block; allow retries)
    const beforeBlack = await readMoveNumber(bob);
    const moved = await dragWithFrictionRetries(bob, alice, 'h8', 'h5');
    expect(moved).toBe(true);
    await expect(bob.locator('[data-square="h5"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    await bob.waitForTimeout(400);
    const afterBlack = await readMoveNumber(bob);
    // Black's move bumps moveNumber by at least 1 (more if friction retries
    // forced extra pass-rounds, which would push counter forward too)
    expect(afterBlack!).toBeGreaterThan(beforeBlack!);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 7. Overlapping coverage: MouseSensor (dispatchEvent) drag
// ────────────────────────────────────────────────────────────────────────────
// Same scenario covered via a different drag path, to flag regressions that
// affect one event layer but not the other.

test.describe('Move execution via MouseSensor (dispatchEvent) — overlapping coverage', () => {
  test('White rook a1→a4 via dispatchEvent — both players see the move', async ({ alice, bob }) => {
    test.setTimeout(120_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });

    // Use MouseSensor drag with friction retries
    const moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a4', 6, dragPieceMouse);
    expect(moved).toBe(true);

    await expect(alice.locator('[data-square="a4"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="a1"] [data-piece]')).toHaveCount(0);

    await bob.waitForTimeout(500);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBe(bobFEN);

    await expect(alicePass).toBeDisabled({ timeout: 2_000 });
  });

  test('White rook captures black rook via dispatchEvent — material increments', async ({ alice, bob }) => {
    test.setTimeout(150_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const before = (await readScores(alice))!.vcMaterial;

    const moved = await dragWithFrictionRetries(alice, bob, 'a1', 'a8', 6, dragPieceMouse);
    expect(moved).toBe(true);
    await expect(alice.locator('[data-square="a8"] [data-piece]')).toBeVisible({ timeout: 3_000 });

    const after = (await readScores(alice))!.vcMaterial;
    expect(after).toBeGreaterThan(before);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 8. Real pawn move — move-validation → FEN update → turn-flip pipeline
// ────────────────────────────────────────────────────────────────────────────
//
// The entire E2E suite (before this section) never moves an actual piece
// from its initial position via `__onPieceDrop` in a standalone move test.
// Drag tests use rooks; king-march tests use kings. This section covers the
// canonical pawn push e2→e4 — the simplest, most-standard chess move — end
// to end through the pipeline:
//
//   __onPieceDrop → handleDrop (Play.jsx) → isFrictionBlocked → chess move
//   → server 'move' socket → actualFEN update → fog recalc → both clients
//   updated → turn flips.
//
// Layout: King + 3 pawns per side (placePiecesKingPawns).
// White: King e1, Pawns a2 b2 c2.
// Black: King e8, Pawns a7 b7 c7.
// Alice = white (guaranteed by TEST_COLOR=inviter in global-setup).

test.describe('Real pawn move: e2→e4 via __onPieceDrop hook', () => {
  /**
   * Core pipeline test: White pushes e2→e4.
   *
   * Verifies:
   *   1. White's board: pawn leaves e2, appears on e4.
   *   2. Server propagates: both players share the same actualFEN.
   *   3. Turn flips: White's Pass button goes disabled; Black's goes enabled.
   *
   * Friction may block the pawn on any given turn. The test retries using
   * the same pass-cycle pattern used throughout this suite: if
   * __onPieceDrop returns false (friction-blocked), pass Alice's turn, let
   * Bob pass back, then retry. Cap at MAX_ITERS to avoid runaway loops.
   */
  test('e2→e4: pawn lands on e4, FEN syncs, turn flips to Black', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placePiecesKingPawns);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    // Alice must start (white) per SEED.color = 'inviter'
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });

    // Force a non-Pawn friction piece so the pawn move is never friction-blocked.
    // 'Rook' is the safest choice: pawns are never rooks, so isFrictionBlocked
    // always returns false for the pawn on e2.
    await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__frictionOverride('Rook');
    });
    expect(await readCurrentFrictionPiece(alice)).toBe('Rook');

    // Drive e2→e4. With Rook friction forced, the pawn move is never blocked —
    // the loop should succeed on the first iteration. Retries kept for safety.
    let moved = false;
    const MAX_ITERS = 10;

    for (let iter = 0; iter < MAX_ITERS; iter++) {
      await expect(alicePass).toBeEnabled({ timeout: 5_000 });

      moved = await alice.evaluate(() => {
        const fn = (window as unknown as {
          __onPieceDrop?: (f: string, t: string) => boolean;
        }).__onPieceDrop;
        if (!fn) throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set at build time?');
        return fn('e2', 'e4');
      });

      if (moved) break;

      // Friction blocked — burn the turn pair and retry (re-apply override each
      // iteration because advanceFriction in executeMove rotates the singleton).
      await alicePass.click();
      await expect(alicePass).toBeDisabled({ timeout: 3_000 });
      await expect(bobPass).toBeEnabled({ timeout: 5_000 });
      await bobPass.click();
      await alice.waitForTimeout(250);
      await alice.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).__frictionOverride('Rook');
      });
    }

    expect(moved, 'e2→e4 should succeed within friction-retry cap').toBe(true);

    // ── Assert 1: White's board reflects the pawn move ─────────────────────
    // Pawn is on e4; e2 is now empty.
    await expect(alice.locator('[data-square="e4"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="e2"] [data-piece]')).toHaveCount(0);

    // ── Assert 2: Server propagated — both FENs match ──────────────────────
    // Wait briefly for the socket round-trip to reach Bob's client.
    await bob.waitForTimeout(500);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBeTruthy();
    expect(bobFEN).toBeTruthy();
    expect(bobFEN).toBe(aliceFEN);

    // ── Assert 3: Turn flipped ─────────────────────────────────────────────
    // After White's move the server flips the active color. White's Pass
    // button should now be disabled; Black's should be enabled.
    await expect(alicePass).toBeDisabled({ timeout: 2_000 });
    await expect(bobPass).toBeEnabled({ timeout: 3_000 });
  });

  /**
   * Fog propagation: Bob's visible board updates after White's pawn move.
   *
   * White plays e2→e4. Because fog is computed per player, Bob's visibleFEN
   * should change after the move — the fog recalculation runs on the server
   * and both clients receive the updated view.
   *
   * This test does NOT assert that e4 is visible on Bob's board (that depends
   * on piece capability config and is better covered in unit fog tests).
   * Instead it confirms Bob's visibleFEN changed, proving the fog pipeline
   * fired end-to-end.
   */
  test('e2→e4: Bob\'s visibleFEN changes after White\'s pawn move', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placePiecesKingPawns);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    await expect(alicePass).toBeEnabled({ timeout: 5_000 });

    // Force a non-Pawn friction piece so the pawn move is never friction-blocked.
    await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__frictionOverride('Rook');
    });
    expect(await readCurrentFrictionPiece(alice)).toBe('Rook');

    // Capture Bob's visibleFEN before the move
    const bobVisibleBefore = await bob.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().visibleFEN : null;
    });
    expect(bobVisibleBefore).toBeTruthy();

    // Drive e2→e4 with friction retries. With Rook friction forced the pawn
    // should succeed on the first iteration; retries kept for robustness.
    let moved = false;
    const MAX_ITERS = 10;

    for (let iter = 0; iter < MAX_ITERS; iter++) {
      await expect(alicePass).toBeEnabled({ timeout: 5_000 });

      moved = await alice.evaluate(() => {
        const fn = (window as unknown as {
          __onPieceDrop?: (f: string, t: string) => boolean;
        }).__onPieceDrop;
        if (!fn) throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set at build time?');
        return fn('e2', 'e4');
      });

      if (moved) break;

      // advanceFriction rotates the singleton — re-apply override each retry.
      await alicePass.click();
      await expect(alicePass).toBeDisabled({ timeout: 3_000 });
      await expect(bobPass).toBeEnabled({ timeout: 5_000 });
      await bobPass.click();
      await alice.waitForTimeout(250);
      await alice.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).__frictionOverride('Rook');
      });
    }

    expect(moved, 'e2→e4 must succeed before fog assertion').toBe(true);

    // Wait for server propagation + client state update
    await bob.waitForTimeout(500);

    const bobVisibleAfter = await bob.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().visibleFEN : null;
    });

    expect(bobVisibleAfter).toBeTruthy();
    // visibleFEN changed — fog pipeline fired and produced a new board view
    expect(bobVisibleAfter).not.toBe(bobVisibleBefore);
    // Fog is actually masking something: visibleFEN must differ from actualFEN
    const bobActualAfter = await readActualFEN(bob);
    expect(bobVisibleAfter).not.toBe(bobActualAfter);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 9. Fog visibility: piece enters view range after a move
// ────────────────────────────────────────────────────────────────────────────

test.describe('Fog visibility: piece enters view range', () => {
  /**
   * Layout: King e1 + Rooks a1/h1 for White; King e8 + Rooks a8/h8 for Black.
   *
   * Default Rook viewRange = 1 (Chebyshev distance). White's Rook on a1 is at
   * Chebyshev distance 7 from Black's Rook on a8 — outside every White piece's
   * view range — so Alice's board shows no [data-piece] at a8 initially.
   *
   * After White moves a1→a7 the Rook lands one square from a8 (distance = 1).
   * runRangeTest fires: inRange=true, sightStrength (1) >= maxJamming (0), so
   * the fog mask lifts and a8 becomes visible. The board re-renders with the
   * Black Rook appearing at a8.
   *
   * showThreatening and showThreatened are both false for Rooks, so the only
   * reveal path here is range-based — a clean isolation of the view-range logic.
   */
  test('White rook a1→a7 brings Black rook on a8 into view range — piece appears on Alice\'s board', async ({ alice, bob }) => {
    test.setTimeout(120_000);
    await loginAndSetupWith(alice, bob, placeKingAndRooks);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    // ── Pre-condition: a8 must NOT be visible to Alice before the move ────────
    // With Rook viewRange=1, a8 (Chebyshev distance 7 from a1) is outside all
    // White piece view ranges. Expect no [data-piece] at a8 on Alice's board.
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });
    const a8CountBefore = await alice.locator('[data-square="a8"] [data-piece]').count();
    expect(a8CountBefore, 'a8 should be hidden by fog before White moves into range').toBe(0);

    // Capture Alice's visibleFEN before the move to confirm it changes.
    const visibleFENBefore = await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().visibleFEN : null;
    });
    expect(visibleFENBefore, 'visibleFEN must be populated at game start').toBeTruthy();

    // ── Drive a1→a7 with friction retries via __onPieceDrop hook ─────────────
    // __onPieceDrop calls handleDrop directly, which includes the friction check.
    // If friction blocks the Rook, return false — pass both turns and retry.
    const MAX_ATTEMPTS = 8;
    let moveSucceeded = false;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      try {
        await expect(alicePass).toBeEnabled({ timeout: 3_000 });
      } catch {
        break; // game likely ended
      }

      const dropped = await alice.evaluate(
        ([f, t]) => {
          const fn = (window as unknown as {
            __onPieceDrop?: (f: string, t: string) => boolean;
          }).__onPieceDrop;
          if (!fn) throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set?');
          return fn(f, t);
        },
        ['a1', 'a7'] as const,
      );

      if (dropped) {
        moveSucceeded = true;
        break;
      }

      // Friction blocked — pass Alice's turn, then Bob's, then retry.
      await alicePass.click();
      try {
        await expect(bobPass).toBeEnabled({ timeout: 3_000 });
      } catch {
        break;
      }
      await bobPass.click();
      await alice.waitForTimeout(200);
    }

    expect(moveSucceeded, 'a1→a7 should succeed within the friction-retry budget').toBe(true);

    // ── Post-condition: a8 is now visible to Alice ────────────────────────────
    // Wait for the fog recalculation to propagate: move → actualFEN → getVisibleFEN
    // → visibleFEN → react-chessboard re-renders.
    await alice.waitForTimeout(500);

    // DOM: [data-piece] now rendered at a8 on Alice's board.
    await expect(
      alice.locator('[data-square="a8"] [data-piece]'),
      'Black rook at a8 must be visible on Alice\'s board after a1→a7 brings it into range',
    ).toBeVisible({ timeout: 3_000 });

    // Store: visibleFEN changed (fog mask lifted).
    const visibleFENAfter = await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().visibleFEN : null;
    });
    expect(visibleFENAfter, 'visibleFEN must be set after the move').toBeTruthy();
    expect(
      visibleFENAfter,
      'visibleFEN must change after White rook enters range of Black rook',
    ).not.toBe(visibleFENBefore);

    // Sanity: actualFEN in sync between Alice and Bob (server propagated).
    await bob.waitForTimeout(300);
    const aliceActual = await readActualFEN(alice);
    const bobActual   = await readActualFEN(bob);
    expect(aliceActual).toBeTruthy();
    expect(aliceActual).toBe(bobActual);

    // Fog is masking: Alice's visibleFEN must differ from the full actualFEN
    // (fog hides squares outside her view range — even after the rook moved to a7,
    // not all of Bob's pieces are revealed, so the FENs cannot be equal).
    expect(visibleFENAfter).not.toBe(aliceActual);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// 10. Pawn promotion — auto-promotes to queen via __onPieceDrop hook
// ────────────────────────────────────────────────────────────────────────────
//
// handleDrop in Play.jsx detects promotion (pawn reaches back rank) and sets
// promotion: 'q' automatically. __onPieceDrop calls handleDrop directly, so
// the promotion path runs end-to-end through the rules engine and server.
//
// Layout: white King e1 + Pawn a7; black King e8 + Pawn a2.
// Alice (white) pushes a7→a8. handleDrop detects playerColor='white' and
// to[1]==='8' → sets promotion:'q'. The resulting FEN must show a queen on a8
// and no pawn on a7. Both players' actualFEN must agree.

/**
 * Place white King e1 + Pawn a7 (or black King e8 + Pawn a2).
 * White pawn is one step from promotion; black pawn is one step from promotion
 * on their side so the position is legally symmetric.
 */
async function placeKingAndPromotionPawn(page: Page): Promise<void> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  const isWhite = (await spare.locator('button:has-text("♔")').count()) > 0;
  const kingSym = isWhite ? '♔' : '♚';
  const pawnSym = isWhite ? '♙' : '♟';
  const kingSquare = isWhite ? 'e1' : 'e8';
  // White pawn on a7 (one step from a8 promotion rank).
  // Black pawn on a2 (one step from a1 promotion rank).
  const pawnSquare = isWhite ? 'a7' : 'a2';

  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await page.locator(`[data-square="${kingSquare}"]`).click();

  await spare.locator(`button:has-text("${pawnSym}")`).first().click();
  await page.locator(`[data-square="${pawnSquare}"]`).click();
}

test.describe('Pawn promotion via __onPieceDrop hook', () => {
  /**
   * White pawn on a7 pushes to a8 — auto-promotes to queen.
   *
   * Verifies:
   *   1. __onPieceDrop('a7', 'a8') returns true (promotion move accepted).
   *   2. White's board: a7 is empty, a8 has a piece (the promoted queen).
   *   3. Both players share the same actualFEN after propagation.
   *   4. The FEN contains 'Q' on a8 (confirming queen promotion, not pawn).
   */
  test('a7→a8: pawn auto-promotes to queen, FEN shows queen on a8, both boards agree', async ({ alice, bob }) => {
    test.setTimeout(90_000);
    await loginAndSetupWith(alice, bob, placeKingAndPromotionPawn);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    // Alice must start (white) per SEED.color = 'inviter'
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });

    // Force a non-Pawn friction piece so the pawn move is not friction-blocked.
    await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__frictionOverride('Rook');
    });
    expect(await readCurrentFrictionPiece(alice)).toBe('Rook');

    // Drive a7→a8 with friction retries. handleDrop detects promotion and sets
    // promotion:'q'. Rook friction means the Pawn is never blocked. Retries kept
    // for safety; override re-applied after each pass because advanceFriction
    // rotates the module singleton.
    let moved = false;
    const MAX_ITERS = 10;

    for (let iter = 0; iter < MAX_ITERS; iter++) {
      await expect(alicePass).toBeEnabled({ timeout: 5_000 });

      moved = await alice.evaluate(() => {
        const fn = (window as unknown as {
          __onPieceDrop?: (f: string, t: string) => boolean;
        }).__onPieceDrop;
        if (!fn) throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set at build time?');
        return fn('a7', 'a8');
      });

      if (moved) break;

      // Friction blocked (shouldn't happen with Rook override, but guard for it).
      // advanceFriction fires on pass — re-apply the override before retrying.
      await alicePass.click();
      await expect(alicePass).toBeDisabled({ timeout: 3_000 });
      await expect(bobPass).toBeEnabled({ timeout: 5_000 });
      await bobPass.click();
      await alice.waitForTimeout(250);
      await alice.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).__frictionOverride('Rook');
      });
    }

    expect(moved, 'a7→a8 promotion should succeed within friction-retry cap').toBe(true);

    // ── Assert 1: White's board reflects the promotion ─────────────────────
    // a7 is now empty; a8 has the promoted queen.
    await expect(alice.locator('[data-square="a8"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="a7"] [data-piece]')).toHaveCount(0);

    // ── Assert 2: FEN confirms queen (not pawn) on a8 ──────────────────────
    // Wait for socket round-trip before reading FEN.
    await bob.waitForTimeout(500);
    const aliceFEN = await readActualFEN(alice);
    const bobFEN   = await readActualFEN(bob);
    expect(aliceFEN).toBeTruthy();
    expect(bobFEN).toBeTruthy();

    // ── Assert 3: Both players share the same actualFEN ────────────────────
    expect(bobFEN, 'both players must share the same actualFEN after promotion').toBe(aliceFEN);

    // ── Assert 4: FEN board section contains uppercase Q (white queen) ─────
    // FEN format: "<board> <turn> <castling> <ep> <half> <full>"
    // The board section (before the first space) must contain 'Q', not 'P',
    // at the position corresponding to a8 — confirming the promotion resolved.
    const boardSection = aliceFEN!.split(' ')[0];
    // a8 is the first character of the first rank in FEN (rank 8, file a).
    // The FEN rank 8 is the first slash-delimited segment. Confirm Q appears.
    expect(boardSection, 'promoted queen must appear as Q in the FEN board section').toContain('Q');
    // No stray P should remain at the promotion rank position
    // (white pawn was on a7, so rank 7 in FEN is the second segment; after
    // promotion it should be empty on the a-file, represented by a digit ≥1).
    // We check the full board section doesn't have 'P' on rank 8 (first segment).
    const rank8 = boardSection.split('/')[0];
    expect(rank8, 'rank 8 FEN must not contain a white pawn (P) after promotion').not.toContain('P');

    // ── Assert 5: Turn flipped to black ────────────────────────────────────
    await expect(alicePass).toBeDisabled({ timeout: 2_000 });
    await expect(bobPass).toBeEnabled({ timeout: 3_000 });
  });
});

// suppress unused export warning for whoseTurn (kept available for ad-hoc use)
void whoseTurn;
void waitForPieceOnSquare;
