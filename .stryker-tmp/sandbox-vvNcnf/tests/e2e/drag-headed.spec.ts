// @ts-nocheck
// @headed
/**
 * Drag-gesture tests — HEADED browser (visible window).
 *
 * Why this file exists
 * --------------------
 * In headless Chromium, dnd-kit's pointer-collision pipeline mis-resolves the
 * drop target when the destination square already holds a piece — `event.over`
 * comes back null and `onPieceDrop` receives `targetSquare: null`, so capture
 * moves silently fail. CDP `Input.dispatchMouseEvent` succeeds on 6/7 moves in
 * the king-capture sequence but fails 100% on the e7→e8 capture step. See
 * king-capture.spec.ts for the full investigation notes.
 *
 * In *headed* Chromium the same gestures go through the real OS-level input
 * pipeline and dnd-kit resolves the drop target correctly. This file probes
 * that hypothesis: it exercises the actual drag UI (not the `__onPieceDrop`
 * window hook), which is what end users perform.
 *
 * Requirements
 * ------------
 *  - A display server. On Windows 11 (JK's machine) this Just Works.
 *  - In a headless CI environment with no DISPLAY, Playwright will fail to
 *    launch with "Missing X server or $DISPLAY" or similar; skip this project
 *    in CI by not invoking `npm run test:e2e:headed`.
 *  - Built client: `npm run build:e2e` (sets VITE_TEST_MODE) before running.
 *  - MongoDB running on default port (docker container `mongo7`).
 *
 * Conventions inherited from playwright.config.ts: workers: 1,
 * fullyParallel: false. These tests run slower than the headless suite — that
 * is expected.
 *
 * TEST_COLOR is pinned to 'inviter' → Alice is always white.
 * VITE_TEST_VC=0 → King Capture victory condition.
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Shared setup helpers (copied from king-capture.spec.ts) ─────────────────

async function loginAndSetup(alice: Page, bob: Page): Promise<void> {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible({ timeout: 5_000 });

  await alice.getByRole('listitem').filter({ hasText: 'Bob' })
    .getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

  await Promise.all([placePieces(alice), placePieces(bob)]);

  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
}

/**
 * Default setup piece layout — matches king-capture.spec.ts:
 *   White: King e1, Pawns a2 b2 c2
 *   Black: King e8, Pawns a7 b7 c7
 *
 * Color is detected from the spare panel (assignment is random; TEST_COLOR
 * only pins the *inviter*, which is Alice).
 */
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
 * Variant placement for tests that need a custom layout (rook captures, etc).
 * `pieces` maps square → glyph; the same glyph can repeat. Color is detected
 * from the spare panel.
 */
async function placeCustomPieces(
  page: Page,
  layout: { white: Record<string, string>; black: Record<string, string> },
): Promise<void> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  const isWhite = await spare.locator('button:has-text("♔")').count() > 0;
  const myLayout = isWhite ? layout.white : layout.black;

  for (const [square, glyph] of Object.entries(myLayout)) {
    await spare.locator(`button:has-text("${glyph}")`).first().click();
    await page.locator(`[data-square="${square}"]`).click();
  }
}

// ─── Drag helpers ────────────────────────────────────────────────────────────

/**
 * Standard pointer-based drag using `page.mouse`. Expected to work in headed
 * mode because real OS pointer events go through dnd-kit's PointerSensor
 * normally.
 *
 * The `steps: 15` on the move call gives dnd-kit enough intermediate
 * pointermove events to track the drag — a single jump from origin to target
 * is sometimes treated as a click rather than a drag.
 */
async function dragPiece(page: Page, from: string, to: string): Promise<void> {
  const fromEl = page.locator(`[data-square="${from}"]`);
  const toEl   = page.locator(`[data-square="${to}"]`);

  const fromBox = await fromEl.boundingBox();
  const toBox   = await toEl.boundingBox();
  if (!fromBox || !toBox) {
    throw new Error(`dragPiece: no bounding box for "${from}" or "${to}"`);
  }
  const fromX = fromBox.x + fromBox.width  / 2;
  const fromY = fromBox.y + fromBox.height / 2;
  const toX   = toBox.x   + toBox.width    / 2;
  const toY   = toBox.y   + toBox.height   / 2;

  await page.mouse.move(fromX, fromY);
  await page.mouse.down();
  await page.waitForTimeout(50);
  await page.mouse.move(toX, toY, { steps: 15 });
  await page.waitForTimeout(50);
  await page.mouse.up();
  await page.waitForTimeout(600);
}

/**
 * CDP fallback. Uses `Input.dispatchMouseEvent` through a raw CDP session,
 * which historically succeeded on 6/7 moves in king-capture (failed only on
 * the occupied-square drop). Wired up here in case standard mouse events
 * still misbehave even in headed mode.
 */
async function dragPieceCDP(page: Page, from: string, to: string): Promise<void> {
  const fromEl = page.locator(`[data-square="${from}"]`);
  const toEl   = page.locator(`[data-square="${to}"]`);

  const fromBox = await fromEl.boundingBox();
  const toBox   = await toEl.boundingBox();
  if (!fromBox || !toBox) {
    throw new Error(`dragPieceCDP: no bounding box for "${from}" or "${to}"`);
  }
  const fromX = fromBox.x + fromBox.width  / 2;
  const fromY = fromBox.y + fromBox.height / 2;
  const toX   = toBox.x   + toBox.width    / 2;
  const toY   = toBox.y   + toBox.height   / 2;

  const client = await page.context().newCDPSession(page);
  try {
    await client.send('Input.dispatchMouseEvent', {
      type: 'mousePressed', x: fromX, y: fromY, button: 'left', clickCount: 1,
    });
    // Walk the cursor in steps so dnd-kit sees a real drag, not a click.
    const STEPS = 15;
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS;
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: fromX + (toX - fromX) * t,
        y: fromY + (toY - fromY) * t,
        button: 'left',
      });
    }
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', x: toX, y: toY, button: 'left', clickCount: 1,
    });
    await page.waitForTimeout(600);
  } finally {
    await client.detach().catch(() => { /* best-effort cleanup */ });
  }
}

/**
 * True when the named page belongs to the player whose turn it currently is.
 * Pass turn is enabled exactly when it's your turn (see Play.jsx control bar).
 */
async function isMyTurn(page: Page): Promise<boolean> {
  return await page.getByRole('button', { name: 'Pass turn' }).isEnabled();
}

/**
 * True if the given square renders a piece sprite for the given page (i.e. the
 * square has a child `[data-piece]` element). NOTE: under fog-of-war the
 * piece may be invisible to one side — these tests run on the *moving* player
 * so the just-moved piece is always within their visibility cone.
 *
 * Caveat — react-chessboard temporarily detaches the dragging piece from its
 * source square during the gesture; on snap-back the piece does not always
 * remount on the original square within the next paint. Callers that need a
 * stable read after a drag should use `waitForPieceAt` instead.
 */
async function hasPieceAt(page: Page, square: string): Promise<boolean> {
  return await page.locator(`[data-square="${square}"] [data-piece]`).count() > 0;
}

/**
 * Poll until `[data-square="<sq>"] [data-piece]` matches `expect` (present or
 * absent). Used after drag gestures because react-chessboard's snap-back can
 * leave the source square briefly empty as the piece animates back. Returns
 * true if the condition was met within the timeout, false otherwise.
 */
async function waitForPieceAt(
  page: Page,
  square: string,
  expectPresent: boolean,
  timeoutMs = 3_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const present = (await page.locator(`[data-square="${square}"] [data-piece]`).count()) > 0;
    if (present === expectPresent) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

// ─── Tests ───────────────────────────────────────────────────────────────────

test.describe('Drag gesture — headed browser (real pointer events)', () => {
  // Headed-mode tests share a single in-memory server (lobbyUsers / users /
  // activeGames live in app.js process state; there is no per-test reset).
  // In headless Chromium the context-close path tears down sockets quickly
  // enough that the next test's loginAs() always sees a clean lobby. In
  // headed mode, context teardown is slower (real window destruction), so a
  // new test can race the previous test's socket-disconnect cleanup and
  // either (a) see a stale "Alice"/"Bob" in lobbyUsers — invite fails — or
  // (b) get stuck on /login because joinlobby never resolves. A short pause
  // between tests gives the server time to receive disconnect events and
  // prune state before the next loginAs.
  //
  // 1.5s is empirical: shorter values still flake on first invocation; longer
  // doesn't measurably improve.
  test.beforeEach(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
  });

  /**
   * 1. Single piece move — non-capture (white rook a1 → a4 on an empty square).
   *
   * Verifies the basic drag path works: piece appears on destination, leaves
   * origin, turn flips to black.
   */
  test('non-capture drag — white rook a1 → a4 to empty square', async ({ alice, bob }) => {
    await loginAs(alice, 'Alice');
    await loginAs(bob, 'Bob');

    await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible({ timeout: 5_000 });
    await alice.getByRole('listitem').filter({ hasText: 'Bob' })
      .getByRole('button', { name: 'Invite' }).click();
    await bob.getByRole('button', { name: 'Accept' }).click();
    await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

    // Custom layout: white rook a1, white king e1; black king e8 (all required
    // because chess.js 1.x throws on FENs missing kings).
    await Promise.all([
      placeCustomPieces(alice, {
        white: { a1: '♖', e1: '♔' },
        black: { e8: '♚' },
      }),
      placeCustomPieces(bob, {
        white: { a1: '♖', e1: '♔' },
        black: { e8: '♚' },
      }),
    ]);

    await alice.getByRole('button', { name: 'Start Game' }).click();
    await bob.getByRole('button', { name: 'Start Game' }).click();
    await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);

    // Sanity: alice has the move; rook starts on a1.
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });
    expect(await hasPieceAt(alice, 'a1')).toBe(true);

    await dragPiece(alice, 'a1', 'a4');

    // Rook moved: a4 occupied, a1 empty. Use the stabilizing wait — pieces
    // remount after react-chessboard finishes the drop animation.
    expect(await waitForPieceAt(alice, 'a4', true, 5_000)).toBe(true);
    expect(await waitForPieceAt(alice, 'a1', false, 3_000)).toBe(true);

    // Turn flipped — bob can now pass.
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });
  });

  /**
   * 2. Capture move — white rook captures black pawn on a5.
   *
   * This is the case that fails in headless: occupied destination square
   * disrupts dnd-kit's pointerWithin collision detection. In headed mode,
   * real OS pointer events should resolve correctly.
   */
  test('capture drag — white rook captures black pawn on a5', async ({ alice, bob }) => {
    await loginAs(alice, 'Alice');
    await loginAs(bob, 'Bob');

    await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible({ timeout: 5_000 });
    await alice.getByRole('listitem').filter({ hasText: 'Bob' })
      .getByRole('button', { name: 'Invite' }).click();
    await bob.getByRole('button', { name: 'Accept' }).click();
    await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

    await Promise.all([
      placeCustomPieces(alice, {
        white: { a1: '♖', e1: '♔' },
        black: { a5: '♟', e8: '♚' },
      }),
      placeCustomPieces(bob, {
        white: { a1: '♖', e1: '♔' },
        black: { a5: '♟', e8: '♚' },
      }),
    ]);

    await alice.getByRole('button', { name: 'Start Game' }).click();
    await bob.getByRole('button', { name: 'Start Game' }).click();
    await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);

    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });

    // Both pieces are within alice's fog cone (she owns the rook, and the
    // capture destination becomes hers post-move).
    expect(await hasPieceAt(alice, 'a1')).toBe(true);

    await dragPiece(alice, 'a1', 'a5');

    // Rook now on a5 — captured pawn was removed. Use the stabilizing wait
    // because react-chessboard remounts pieces after the capture animates.
    expect(await waitForPieceAt(alice, 'a5', true, 5_000)).toBe(true);
    expect(await waitForPieceAt(alice, 'a1', false, 3_000)).toBe(true);

    // Turn flipped.
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });
  });

  /**
   * 3. King capture — full march e1 → e8 via real drag gestures.
   *
   * This is the definitive end-to-end test for the drag pipeline. Mirrors the
   * sequence in king-capture.spec.ts, but uses the real drag UI instead of
   * the `__onPieceDrop` window hook. Friction on the king is handled by
   * passing on alice's turn when the drop is rejected.
   */
  test('king march — white king e1 → e8 via drag (captures black king)', async ({ alice, bob }) => {
    test.setTimeout(120_000); // headed runs are slower; allow for friction passes too

    await loginAndSetup(alice, bob);

    const whiteKingPath: Array<[string, string]> = [
      ['e1', 'e2'], ['e2', 'e3'], ['e3', 'e4'], ['e4', 'e5'],
      ['e5', 'e6'], ['e6', 'e7'], ['e7', 'e8'], // captures black king
    ];

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

    let pathIdx = 0;
    const MAX_ITERS = 40;

    for (let iter = 0; iter < MAX_ITERS && pathIdx < whiteKingPath.length; iter++) {
      await expect(alicePass).toBeEnabled({ timeout: 8_000 });

      const [from, to] = whiteKingPath[pathIdx];
      await dragPiece(alice, from, to);

      // Wait briefly for the server roundtrip to settle before reading state.
      // A successful drag flips the turn (alice's pass becomes disabled).
      // Friction-rejected drops leave it alice's turn. Polling here is more
      // reliable than instantaneous `isDisabled()` because the move emit →
      // server commit → broadcast roundtrip takes 100–300ms.
      let turnFlipped = false;
      const deadline = Date.now() + 2_000;
      while (Date.now() < deadline) {
        if (await alicePass.isDisabled().catch(() => false)) { turnFlipped = true; break; }
        await alice.waitForTimeout(100);
      }

      if (turnFlipped) {
        pathIdx++;
        if (pathIdx === whiteKingPath.length) break;
      } else {
        // Drop rejected (friction-on-king) or pointer missed. Pass.
        await alicePass.click();
        await expect(alicePass).toBeDisabled({ timeout: 3_000 });
      }

      // If the game ended on the capture, no further bob turn.
      if (pathIdx === whiteKingPath.length) break;

      await expect(bobPass).toBeEnabled({ timeout: 10_000 });
      await bobPass.click();

      await alice.waitForTimeout(300);
    }

    if (pathIdx < whiteKingPath.length) {
      throw new Error(`Drag king-march did not complete within ${MAX_ITERS} iters (stuck at step ${pathIdx})`);
    }

    // Both players see the game-over modal with king-capture reason.
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
    await expect(alice.locator('.mo-card').getByText('King captured.')).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('King captured.')).toBeVisible();
  });

  /**
   * 4. Invalid move — piece does not move, turn does not flip.
   *
   * Drags the white pawn a2 → a1 (backward, onto the empty back rank). Pawns
   * cannot move backward, so `rules.move({from:'a2',to:'a1'})` returns null
   * and `handleDrop` returns false — no socket emit, no turn flip.
   *
   * The load-bearing assertion is **turn state**, not piece position. dnd-kit
   * detaches the piece during the drag, and react-chessboard's snap-back
   * animation can leave the source square transiently empty for several
   * hundred ms — measuring `data-piece` presence on the source is racy.
   *
   * Why a2 → a1 and not, e.g., a2 → h5 or a2 → b3:
   *   - A long drag across the board sweeps dnd-kit's PointerSensor through
   *     intermediate squares including legal pawn destinations (a3, a4).
   *     When the cursor crosses a3 or a4 mid-flight, dnd-kit can register
   *     `event.over = a4` and drop the pawn there — the rules engine
   *     accepts the legal move and the turn flips. False negative.
   *   - Even short diagonals like a2 → b3 brush the corner of a3 (one-step
   *     advance), enough for dnd-kit's pointerWithin to register it as the
   *     drop target.
   *   - a2 → a1 travels along the a-file *downward*, away from any legal
   *     pawn destination. The intermediate path stays inside the a1/a2
   *     squares — neither of which is a legal pawn destination.
   */
  test('invalid drag — pawn a2 → a1 (backward), turn stays with white', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });
    expect(await hasPieceAt(alice, 'a2')).toBe(true);

    await dragPiece(alice, 'a2', 'a1');

    // a1 must be empty — the rules engine rejected the move.
    expect(await hasPieceAt(alice, 'a1')).toBe(false);

    // Turn did NOT flip — alice still has the move; bob still disabled. This
    // is the load-bearing assertion: `handleDrop` returned false.
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeDisabled();
  });

  /**
   * 5. Drag on opponent's turn — rejected.
   *
   * Alice passes first to give bob the turn, then tries to drag a white piece.
   * `handleDrop` short-circuits on `!isMyTurn`, so nothing moves and the turn
   * remains bob's.
   */
  test('out-of-turn drag — white tries to move while black has the turn', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    // Hand the turn to bob.
    await alice.getByRole('button', { name: 'Pass turn' }).click();
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeDisabled();

    expect(await hasPieceAt(alice, 'a2')).toBe(true);

    // Alice tries to drag — should be rejected by handleDrop's !isMyTurn guard.
    await dragPiece(alice, 'a2', 'a3');

    // Pawn unchanged; turn still bob's. `waitForPieceAt` accommodates the
    // brief detach-during-drag that react-chessboard does even on a no-op.
    expect(await waitForPieceAt(alice, 'a2', true, 3_000)).toBe(true);
    expect(await hasPieceAt(alice, 'a3')).toBe(false);
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeDisabled();
  });
});

// Export so the CDP fallback survives a possible no-mouse-events failure mode
// and can be swapped in by an editor pointing dragPiece → dragPieceCDP without
// disturbing the test bodies. Not used at runtime.
export { dragPieceCDP };
