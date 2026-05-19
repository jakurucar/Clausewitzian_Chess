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
 * Move sequence drives moves via Play.jsx's `__onPieceDrop` window hook
 * (exposed under `VITE_TEST_MODE`) rather than driving the drag UI. See
 * `dragPiece` below for why; drag gesture testing is tracked separately
 * (T-09).
 *
 * TEST_COLOR is pinned to 'inviter' by global-setup.ts, so Alice is always white.
 * VITE_TEST_VC is pinned to '0' → 'King Capture' victory condition (build-time).
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Unique username helpers ───────────────────────────────────────────────────

let _userCounter = 0;
function nextUsernames(): { alice: string; bob: string } {
  _userCounter++;
  return { alice: `Alice${_userCounter}`, bob: `Bob${_userCounter}` };
}

// T-09: drag capture in headless mode is a known platform limitation.
// Covered by drag-headed.spec.ts in headed mode (npm run test:e2e:headed).
// __onPieceDrop hook is used as a substitute in this file.
test.skip('T-09: drag capture in headless mode — pointerWithin fails on occupied squares in headless Chromium', () => {
  // This is a known platform limitation documented in docs/gotchas.md.
  // Covered by drag-headed.spec.ts in headed mode (npm run test:e2e:headed).
  // __onPieceDrop hook is used as a substitute in king-capture.spec.ts.
});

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
  const { alice: aliceName, bob: bobName } = nextUsernames();
  await loginAs(alice, aliceName);
  await loginAs(bob, bobName);

  // Wait for Alice to see Bob before sending invite (joinlobby event is async)
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({ timeout: 5_000 });

  // Invite flow
  await alice.getByRole('listitem').filter({ hasText: bobName }).getByRole('button', { name: 'Invite' }).click();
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
 * Drop a piece from one square to another by invoking Play.jsx's
 * `__onPieceDrop` window hook (exposed under `VITE_TEST_MODE`).
 *
 * NOTE — This bypasses the drag UI. Drag-and-drop *gesture* testing is a
 * separate open item (T-09). Several pointer-based approaches were tried:
 *   - `page.mouse.{down,move,up}`: ~1-in-5 success against dnd-kit in
 *     headless Chromium; flaky.
 *   - `fromEl.dragTo(toEl)`: synthesizes HTML5 drag events, which dnd-kit
 *     ignores. Does not work.
 *   - `dispatchEvent('pointerdown'/'pointermove'/'pointerup')`: intermittent.
 *   - CDP `Input.dispatchMouseEvent`: reliable for empty destinations, but
 *     consistently fails when the destination square already holds a piece
 *     (e.g. king-captures-king). The black king sprite at e8 disrupts
 *     dnd-kit's `pointerWithin` collision detection so `event.over` is null
 *     at drop time — `onPieceDrop` receives `targetSquare: null` and the
 *     move is rejected. Confirmed: CDP succeeds on 6/7 moves (e1→e7) but
 *     fails 100% on the e7→e8 capture move.
 *
 * The `__onPieceDrop` hook calls the same `handleDrop` that real drags do,
 * so the entire post-drop flow (rules engine → socket emit → modal render)
 * is exercised — only the gesture itself is short-circuited. This is what
 * matters for the B-11 regression test (king-capture → both modals open).
 */
async function dragPiece(page: Page, from: string, to: string): Promise<boolean> {
  return await page.evaluate(
    ([f, t]) => {
      const fn = (window as unknown as {
        __onPieceDrop?: (f: string, t: string) => boolean;
      }).__onPieceDrop;
      if (!fn) throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set at build time?');
      return fn(f, t);
    },
    [from, to] as const,
  );
}

// ─── King capture → game-over (B-11 regression) ──────────────────────────────

test.describe('King capture → game-over modal (B-11)', () => {
  /**
   * Full king-capture flow.
   *
   * Walks the white king from e1 → e8, capturing the black king on the final
   * move. Black passes between each white move to keep turns alternating.
   *
   * Constraints (pinned by global-setup.ts):
   *  - Alice = white, Bob = black
   *  - VC = King Capture
   *  - Starting position: King e1 + Pawns a2 b2 c2 vs King e8 + Pawns a7 b7 c7
   *  - Moves are pseudo-legal — king walks through check unhindered
   */
  // NOTE — This test exercises the king-capture → game-over modal flow
  // (the B-11 regression). It uses Play.jsx's `__onPieceDrop` window hook to
  // bypass the drag-and-drop UI; see `dragPiece` above for the rationale.
  // Drag gesture testing is tracked separately (T-09).
  test('king capture ends the game — both players see the game-over modal', async ({ alice, bob }) => {
    // Friction (random per turn) can block the white king — we pass and retry
    // when that happens, so the full sequence can take ~10-15 turns.
    test.setTimeout(60_000);

    await loginAndSetup(alice, bob);

    // ── Move sequence ────────────────────────────────────────────────────────
    // White marches the king up the e-file. Each turn:
    //   - if it's alice's turn and the king-move drop is accepted → advance
    //     to next square (friction-on-king returns false from handleDrop;
    //     pass instead to advance friction)
    //   - if it's bob's turn → pass.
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

    let pathIdx = 0;
    const MAX_ITERS = 25;

    for (let iter = 0; iter < MAX_ITERS && pathIdx < whiteKingPath.length; iter++) {
      // Wait for Alice's turn — Pass enabled on Alice = her turn.
      await expect(alicePass).toBeEnabled({ timeout: 5_000 });

      const [from, to] = whiteKingPath[pathIdx];
      const moved = await dragPiece(alice, from, to);

      if (moved) {
        pathIdx++;
        if (pathIdx === whiteKingPath.length) break; // king-capture: no more turns
      } else {
        // Drop rejected — friction on king this turn. Pass instead.
        await alicePass.click();
        await expect(alicePass).toBeDisabled({ timeout: 3_000 });
      }

      // Bob's turn — wait for his pass to enable, then pass.
      await expect(bobPass).toBeEnabled({ timeout: 8_000 });
      await bobPass.click();

      // Allow server / sockets to settle before the next iteration. Without
      // this the rapid-fire pace can desync alice/bob's turn state.
      await alice.waitForTimeout(250);
    }

    if (pathIdx < whiteKingPath.length) {
      throw new Error(`King-capture sequence did not complete within ${MAX_ITERS} iters (stuck at step ${pathIdx})`);
    }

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

    // Winner (Alice) must have a non-zero King Capture score — vcKing is true
    // after capturing the king, so the modal renders "✓ King Capture" (not "— King Capture").
    // A race condition that delivers scores too late would leave vcKing=false and render "—".
    await expect(alice.locator('.mo-card').getByText(/✓.*King Capture/)).toBeVisible();

    // Bob (the loser) did not capture a king, so his vcKing is false → "— King Capture".
    await expect(bob.locator('.mo-card').getByText(/—.*King Capture/)).toBeVisible();
  });

  /**
   * Reverse capture path: Bob (black) marches from e8 → e1, capturing Alice's
   * (white) king. Exercises the checkScores / handleResign code path where the
   * capturing player is black — the P13 gap in the original suite.
   *
   * Alice (white) passes every turn. Bob advances one rank at a time, retrying
   * on friction. The friction-retry pattern mirrors the white-captures test above.
   *
   * Constraints (pinned by global-setup.ts):
   *  - Alice = white (inviter), Bob = black
   *  - VC = King Capture
   *  - Starting position: King e1 + Pawns a2 b2 c2 vs King e8 + Pawns a7 b7 c7
   */
  test('black king captures white king — Bob wins, Alice loses (P13 reverse path)', async ({ alice, bob }) => {
    // Friction (random per turn) can block the black king — we override it to
    // eliminate blocking and make the sequence deterministic.
    test.setTimeout(60_000);

    await loginAndSetup(alice, bob);

    // Detect color assignment: white has the first turn, so their Pass is enabled.
    // When TEST_COLOR=inviter Alice is always white; without it the assignment is
    // random. We read the actual state rather than assuming, so the test is
    // resilient to either outcome.
    const alicePassBtn = alice.getByRole('button', { name: 'Pass turn' });
    const bobPassBtn   = bob.getByRole('button', { name: 'Pass turn' });

    // Wait for at least one player's Pass to be enabled (game is live).
    await Promise.race([
      expect(alicePassBtn).toBeEnabled({ timeout: 8_000 }),
      expect(bobPassBtn).toBeEnabled({ timeout: 8_000 }),
    ]).catch(() => { /* checked explicitly below */ });

    const aliceIsWhite = await alicePassBtn.isEnabled();

    // Assign roles based on actual color. The test exercises the "black king
    // captures white king" path regardless of which named player controls each side.
    const whitePage = aliceIsWhite ? alice : bob;
    const blackPage = aliceIsWhite ? bob   : alice;
    const whitePass = aliceIsWhite ? alicePassBtn : bobPassBtn;
    const blackPass = aliceIsWhite ? bobPassBtn   : alicePassBtn;

    // Black king marches down the e-file toward the white king on e1.
    const blackKingPath: Array<[string, string]> = [
      ['e8', 'e7'],
      ['e7', 'e6'],
      ['e6', 'e5'],
      ['e5', 'e4'],
      ['e4', 'e3'],
      ['e3', 'e2'],
      ['e2', 'e1'], // captures white king
    ];

    let pathIdx = 0;
    const MAX_ITERS = 25;

    for (let iter = 0; iter < MAX_ITERS && pathIdx < blackKingPath.length; iter++) {
      // White always passes — they go first each round.
      await expect(whitePass).toBeEnabled({ timeout: 5_000 });

      // Force a non-King friction piece on black's side on the first iteration
      // (Play.jsx effect is guaranteed registered once whitePass is enabled).
      // 'Pawn' never matches King type so isFrictionBlocked always returns false
      // for the king.
      if (iter === 0) {
        await blackPage.evaluate(() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).__frictionOverride('Pawn');
        });
      }

      await whitePass.click();
      await expect(whitePass).toBeDisabled({ timeout: 3_000 });

      // Now it's black's turn.
      await expect(blackPass).toBeEnabled({ timeout: 8_000 });

      const [from, to] = blackKingPath[pathIdx];
      const moved = await dragPiece(blackPage, from, to);

      if (moved) {
        pathIdx++;
        if (pathIdx === blackKingPath.length) break; // king-capture: no more turns
        // advanceFriction fired — re-apply override so the next king move is
        // also not friction-blocked.
        await blackPage.evaluate(() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).__frictionOverride('Pawn');
        });
      } else {
        // Drop rejected — friction on king this turn. Black passes instead.
        await blackPass.click();
        await expect(blackPass).toBeDisabled({ timeout: 3_000 });
      }

      await whitePage.waitForTimeout(250);
    }

    if (pathIdx < blackKingPath.length) {
      throw new Error(`Black king-capture sequence did not complete within ${MAX_ITERS} iters (stuck at step ${pathIdx})`);
    }

    // Both players must see the game-over modal.
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });

    // "King captured." reason string must appear on both modals.
    await expect(alice.locator('.mo-card').getByText('King captured.')).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('King captured.')).toBeVisible();

    // Score grid must be present.
    await expect(alice.locator('.mo-card').getByText('Your scores')).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('Your scores')).toBeVisible();

    // The black player (whoever captured) gets vcKing=true → "✓ King Capture".
    // The white player (whose king was captured) gets vcKing=false → "— King Capture".
    await expect(blackPage.locator('.mo-card').getByText(/✓.*King Capture/)).toBeVisible();
    await expect(whitePage.locator('.mo-card').getByText(/—.*King Capture/)).toBeVisible();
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

    // King Capture VC is active in the store — VITE_TEST_VC=0 maps to 'King Capture'
    const aliceVC = await alice.evaluate(() => {
      const store = (window as any).__gameStore;
      if (!store) throw new Error('__gameStore not exposed — was VITE_TEST_MODE set at build time?');
      return store.getState().victoryCondition;
    });
    expect(aliceVC, 'Alice victoryCondition should be King Capture').toBe('King Capture');

    const bobVC = await bob.evaluate(() => {
      const store = (window as any).__gameStore;
      if (!store) throw new Error('__gameStore not exposed — was VITE_TEST_MODE set at build time?');
      return store.getState().victoryCondition;
    });
    expect(bobVC, 'Bob victoryCondition should be King Capture').toBe('King Capture');
  });
});
