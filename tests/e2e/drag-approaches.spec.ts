/**
 * Drag approach experiments — alternatives to CDP Input.dispatchMouseEvent.
 *
 * react-chessboard v5 bundles @dnd-kit internally and registers all four
 * sensors (PointerSensor, MouseSensor, TouchSensor, KeyboardSensor). The
 * current king-capture flow uses CDP; this file probes two alternatives so we
 * can compare reliability and pick the simplest path forward:
 *
 *   A. MouseSensor via element-level dispatchEvent (JS event system, no CDP)
 *   B. KeyboardSensor via Space + arrow-key navigation
 *
 * Each approach has a DIAGNOSTIC single-move test followed by a full
 * king-march king-capture test. Tests are independent — helpers are copied,
 * not imported, so this file can be removed without affecting king-capture.
 *
 * TEST_COLOR is pinned to 'inviter' by global-setup.ts → Alice = white.
 * VITE_TEST_VC=0 → King Capture victory condition.
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Shared setup helpers (copied from king-capture.spec.ts) ─────────────────

async function loginAndSetup(alice: Page, bob: Page): Promise<void> {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible({ timeout: 5_000 });

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);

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

// ─── Approach A: MouseSensor via dispatchEvent ──────────────────────────────
//
// @dnd-kit's MouseSensor subscribes to mousedown / mousemove / mouseup. Unlike
// page.mouse.* (which goes through the browser input layer), dispatchEvent
// fires events directly on the DOM element through the JS event system. That
// path is what React's synthetic event system listens for, so dnd-kit picks
// it up reliably — without needing a CDP session.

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

  // Document-level mousemove sequence — dnd-kit's MouseSensor listens at the
  // document/window level after activation so movements arrive even if the
  // pointer leaves the original element.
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

  // Settle frame at exact target, then release on the destination square.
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

// ─── Approach B: KeyboardSensor ─────────────────────────────────────────────
// Not tested — see docs/gotchas.md. Helper kept for reference only.
//
// @dnd-kit's KeyboardSensor is on by default. Draggable pieces have tabIndex=0
// so they are focusable. The default coordinate getter moves 25px per arrow
// press (`defaultKeyboardCoordinateGetter`). Sequence: focus → Space (start) →
// arrows (move) → Space (drop).

async function dragPieceKeyboard(page: Page, from: string, to: string): Promise<void> {
  const fromEl     = page.locator(`[data-square="${from}"] [data-piece]`).first();
  const fromSquare = page.locator(`[data-square="${from}"]`);
  const toSquare   = page.locator(`[data-square="${to}"]`);

  await fromEl.waitFor({ state: 'visible', timeout: 5_000 });

  const fromBox = await fromSquare.boundingBox();
  const toBox   = await toSquare.boundingBox();
  if (!fromBox || !toBox) {
    throw new Error(`dragPieceKeyboard: missing bounding box for "${from}" or "${to}"`);
  }
  const fromCenterX = fromBox.x + fromBox.width  / 2;
  const fromCenterY = fromBox.y + fromBox.height / 2;
  const toCenterX   = toBox.x   + toBox.width    / 2;
  const toCenterY   = toBox.y   + toBox.height   / 2;

  const PX_PER_PRESS = 25; // dnd-kit defaultKeyboardCoordinateGetter
  const dx = toCenterX - fromCenterX;
  const dy = toCenterY - fromCenterY;
  const hPresses = Math.round(Math.abs(dx) / PX_PER_PRESS);
  const vPresses = Math.round(Math.abs(dy) / PX_PER_PRESS);
  const hKey: 'ArrowRight' | 'ArrowLeft' = dx > 0 ? 'ArrowRight' : 'ArrowLeft';
  const vKey: 'ArrowDown' | 'ArrowUp'    = dy > 0 ? 'ArrowDown'  : 'ArrowUp';

  await fromEl.focus();
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);

  for (let i = 0; i < hPresses; i++) {
    await page.keyboard.press(hKey);
    await page.waitForTimeout(30);
  }
  for (let i = 0; i < vPresses; i++) {
    await page.keyboard.press(vKey);
    await page.waitForTimeout(30);
  }

  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
}

// ─── Shared assertion helper ─────────────────────────────────────────────────

async function whoseTurn(alice: Page, bob: Page): Promise<{ active: Page; waiting: Page }> {
  const aliceEnabled = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  return aliceEnabled
    ? { active: alice, waiting: bob }
    : { active: bob,   waiting: alice };
}
// eslint silencer: keep helper available even when not referenced.
void whoseTurn;

// ─── March driver ───────────────────────────────────────────────────────────

/**
 * Walks the white king along `whiteKingPath`, with Bob passing every turn.
 * Identical control flow to king-capture.spec.ts, parameterized on the drag
 * function so each approach uses the same orchestration.
 */
async function runKingMarch(
  alice: Page,
  bob: Page,
  dragFn: (page: Page, from: string, to: string) => Promise<void>,
  label: string,
): Promise<void> {
  const whiteKingPath: Array<[string, string]> = [
    ['e1', 'e2'],
    ['e2', 'e3'],
    ['e3', 'e4'],
    ['e4', 'e5'],
    ['e5', 'e6'],
    ['e6', 'e7'],
    ['e7', 'e8'],
  ];

  const alicePass = alice.getByRole('button', { name: 'Pass turn' });
  const bobPass   = bob.getByRole('button', { name: 'Pass turn' });

  let pathIdx = 0;
  const MAX_ITERS = 25;

  for (let iter = 0; iter < MAX_ITERS && pathIdx < whiteKingPath.length; iter++) {
    await expect(alicePass).toBeEnabled({ timeout: 5_000 });

    const [from, to] = whiteKingPath[pathIdx];
    console.log(`[${label}][iter=${iter}] pathIdx=${pathIdx} dragging ${from}→${to}`);
    await dragFn(alice, from, to);

    let moved = false;
    try {
      await expect(alicePass).toBeDisabled({ timeout: 2_000 });
      moved = true;
    } catch {
      // drag rejected — friction or sensor miss
    }

    if (moved) {
      console.log(`[${label}][iter=${iter}] drag SUCCESS, pathIdx→${pathIdx + 1}`);
      pathIdx++;
      if (pathIdx === whiteKingPath.length) break;
    } else {
      console.log(`[${label}][iter=${iter}] drag FAILED, passing`);
      await alicePass.click();
      await expect(alicePass).toBeDisabled({ timeout: 3_000 });
    }

    await expect(bobPass).toBeEnabled({ timeout: 8_000 });
    await bobPass.click();
    await alice.waitForTimeout(250);
  }

  if (pathIdx < whiteKingPath.length) {
    throw new Error(`[${label}] King-capture sequence did not complete within ${MAX_ITERS} iters (stuck at step ${pathIdx})`);
  }

  await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
  await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
  await expect(alice.locator('.mo-card').getByText('King captured.')).toBeVisible();
  await expect(bob.locator('.mo-card').getByText('King captured.')).toBeVisible();
}

// ─── Approach A: MouseSensor via dispatchEvent ──────────────────────────────
//
// FINDINGS (2026-05-12):
//   - DIAGNOSTIC (single e1→e2 onto empty square) PASSES reliably on a clean run.
//   - Full king march e1→e8 reaches e1→e7 successfully (6 of 7 moves), then
//     consistently FAILS on the final e7→e8 capture move. Same failure mode
//     observed across retries. The capture-onto-occupied-square case is where
//     non-CDP sensors miss — dnd-kit's collision detection does not register
//     `over.id` for the destination droppable when an opponent piece occupies
//     it, despite the settle frame at exact target. CDP `Input.dispatchMouseEvent`
//     remains the only mechanism that handles the capture case reliably; see
//     king-capture.spec.ts for that implementation.

test.describe('Drag approach: MouseSensor (dispatchEvent)', () => {
  test('DIAGNOSTIC: single e1→e2 drag via MouseSensor', async ({ alice, bob }) => {
    test.setTimeout(60_000);
    await loginAndSetup(alice, bob);

    // Sanity: piece is at e1 before drag
    await expect(alice.locator('[data-square="e1"] [data-piece]')).toBeVisible({ timeout: 5_000 });

    await dragPieceMouse(alice, 'e1', 'e2');

    // If MouseSensor accepted the gesture, the king moved to e2
    await expect(alice.locator('[data-square="e2"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="e1"] [data-piece]')).toHaveCount(0);
  });

  // Capture moves (piece onto occupied square) cannot be tested headless via
  // any pointer-event approach — dnd-kit's pointerWithin returns null when an
  // opponent piece occupies the destination. Capture gesture testing lives in
  // drag-headed.spec.ts (run with npm run test:e2e:headed). See docs/gotchas.md.
});

// KeyboardSensor drag: not tested.
// Investigated 2026-05-12 — keyboard drag does not work in react-chessboard v5.
// Space is accepted but arrow keys don't move the piece. See docs/gotchas.md.
