/**
 * Score accumulation after a capture — E2E regression test.
 *
 * Verifies that `vcMaterial` and `vcPieces` in the Zustand game store increase
 * correctly when White captures a Black pawn.
 *
 * Strategy:
 *   - Standard setup: White King e1 + Pawns a2 b2 c2, Black King e8 + Pawns a7 b7 c7.
 *   - White's a-pawn walks a2 → a4 (two-square opening) → a5 → a6 → b7×pawn.
 *     Bob passes each turn so the black b7 pawn stays put.
 *   - Capture on a6→a7 is a pawn-takes-pawn. No fog interference: White's pawn
 *     at a6 is adjacent to Black's pawn at a7, so it appears in White's visible
 *     grid. Friction may block the pawn on any given turn — we retry via pass
 *     (same pattern as king-capture.spec.ts).
 *   - After the capture, assert via `window.__gameStore.getState().scores`:
 *       vcPieces === 1  (one piece captured)
 *       vcMaterial === 1  (pawn value = 1 per pieceCapabilitiesDefault)
 *   - Also assert the Material score strip in the Play UI shows "1".
 *
 * Build requirement: `npm run build:e2e` — sets VITE_TEST_MODE=true, which
 * exposes `window.__gameStore` and `window.__onPieceDrop`.
 *
 * Constraints (pinned by global-setup.ts):
 *   TEST_COLOR=inviter → Alice = white (moves first)
 *   VITE_TEST_VC=0     → King Capture VC (does not affect material scoring)
 */
import { expect, Page } from '@playwright/test';
import { test } from './fixtures';
import { loginAndSetup } from './helpers';

/**
 * Invoke Play.jsx's `__onPieceDrop` window hook. Returns the boolean result
 * of `handleDrop`: true = move accepted, false = blocked (friction or illegal).
 *
 * This bypasses the dnd-kit gesture layer and calls the same `handleDrop` that
 * real drags do, so the full post-drop pipeline (rules engine → socket emit →
 * score update) runs normally.
 */
async function dropPiece(page: Page, from: string, to: string): Promise<boolean> {
  return page.evaluate(
    ([f, t]) => {
      const fn = (
        window as unknown as {
          __onPieceDrop?: (f: string, t: string) => boolean;
        }
      ).__onPieceDrop;
      if (!fn) throw new Error('__onPieceDrop not found — was VITE_TEST_MODE set at build time?');
      return fn(f, t);
    },
    [from, to] as const
  );
}

/**
 * Read both score fields from the Zustand store on the given page.
 */
async function readScores(page: Page): Promise<{ vcMaterial: number; vcPieces: number }> {
  return page.evaluate(() => {
    const store = (
      window as unknown as {
        __gameStore?: { getState: () => { scores: { vcMaterial: number; vcPieces: number } } };
      }
    ).__gameStore;
    if (!store) throw new Error('__gameStore not exposed — was VITE_TEST_MODE set at build time?');
    const { vcMaterial, vcPieces } = store.getState().scores;
    return { vcMaterial, vcPieces };
  });
}

// ─── Test ────────────────────────────────────────────────────────────────────

test.describe('Score accumulation after pawn capture', () => {
  test('vcMaterial and vcPieces increase after White captures a Black pawn', async ({
    alice,
    bob,
  }) => {
    // Friction can block pieces on any given turn; the full sequence may take
    // more retries than nominal (4 white moves). Cap at 20 iterations.
    test.setTimeout(60_000);

    await loginAndSetup(alice, bob);

    // Wait for the store to be hydrated before reading or writing state.
    // Pass button enabled = it's Alice's turn and the store is live.
    // Piece visible = the board has rendered. 300 ms settles any async React flush.
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 8_000 });
    await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
    await alice.waitForTimeout(300);
    await bob.waitForTimeout(300);

    // Disable friction on both boards so pawn moves are never blocked.
    // null is sticky — advanceFriction no-ops when currentPiece is null,
    // so no re-application is needed after each move.
    await alice.evaluate(() => {
      (window as any).__frictionOverride(null);
    }); // eslint-disable-line @typescript-eslint/no-explicit-any
    await bob.evaluate(() => {
      (window as any).__frictionOverride(null);
    }); // eslint-disable-line @typescript-eslint/no-explicit-any

    // Confirm scores are at baseline before any captures.
    const before = await readScores(alice);
    expect(before.vcMaterial, 'vcMaterial should start at 0').toBe(0);
    expect(before.vcPieces, 'vcPieces should start at 0').toBe(0);

    // White's a-pawn walks to a6 and captures the Black b7 pawn diagonally.
    // Move path: a2 → a4 (two-square opening) → a5 → a6 → b7 (diagonal capture).
    // Bob passes between each of Alice's moves to keep the Black b7 pawn in place.
    //
    // Note: a6→a7 would be a straight advance to an occupied square (illegal for
    // pawns). The diagonal capture a6→b7 is the correct pawn capture move.
    //
    // Friction awareness: `__onPieceDrop` returns false when friction blocks the
    // pawn. On a false return we pass Alice's turn (advancing friction) and retry
    // the same square on the next iteration without advancing the path index.
    const alicePath: Array<[string, string]> = [
      ['a2', 'a4'], // two-square pawn advance (always legal from starting square)
      ['a4', 'a5'],
      ['a5', 'a6'],
      ['a6', 'b7'], // pawn captures Black's b7 pawn (diagonal)
    ];

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass = bob.getByRole('button', { name: 'Pass turn' });

    let pathIdx = 0;
    const MAX_ITERS = 20;

    for (let iter = 0; iter < MAX_ITERS && pathIdx < alicePath.length; iter++) {
      // Wait for Alice's turn (her Pass button becomes enabled).
      await expect(alicePass).toBeEnabled({ timeout: 5_000 });

      const [from, to] = alicePath[pathIdx];
      const accepted = await dropPiece(alice, from, to);

      if (accepted) {
        pathIdx++;
        if (pathIdx === alicePath.length) {
          // Capture move was the last step — don't wait for Bob's turn.
          break;
        }
      } else {
        // Friction blocked the pawn. Pass Alice's turn to advance friction state.
        // No re-application needed — __frictionOverride(null) is sticky.
        await alicePass.click();
        await expect(alicePass).toBeDisabled({ timeout: 3_000 });
      }

      // Bob passes unconditionally (keeps Black's a7 pawn stationary).
      await expect(bobPass).toBeEnabled({ timeout: 8_000 });
      await bobPass.click();

      // Small delay for socket round-trip to settle before the next iteration.
      await alice.waitForTimeout(250);
    }

    if (pathIdx < alicePath.length) {
      throw new Error(
        `Pawn capture sequence did not complete within ${MAX_ITERS} iterations ` +
          `(stuck at step ${pathIdx}: ${alicePath[pathIdx]?.join('→') ?? 'unknown'})`
      );
    }

    // Allow the score update to propagate through executeMove → setScores.
    // executeMove is synchronous inside the evaluate call, so one tick is enough,
    // but a brief wait guards against any async React state flush.
    await alice.waitForTimeout(150);

    // ── Core assertions ───────────────────────────────────────────────────────

    const after = await readScores(alice);

    // One pawn captured → vcPieces incremented by 1.
    expect(after.vcPieces, 'vcPieces should be 1 after capturing one pawn').toBe(1);

    // Pawn material value = 1 (pieceCapabilitiesDefault.p.value = 1).
    // White captured a black pawn (lowercase 'p' in chess.js move.captured),
    // key lookup: move.color === 'w' → cPiece = 'p' → value = 1.
    expect(after.vcMaterial, 'vcMaterial should be 1 after capturing a pawn').toBe(1);

    // ── UI assertion: Material score strip ────────────────────────────────────

    // The .gp-captures strip in Play.jsx renders `{scores.vcMaterial}` inside
    // the Material column. After the capture it should read "1".
    const materialStrip = alice.locator('.gp-captures');
    await expect(materialStrip).toBeVisible();
    // The Material label and value live inside .gp-cap:last-child. Match the
    // numeric "1" specifically inside the Material cap block to avoid false
    // positives from the Checks counter "0 / 3" on the other side.
    await expect(materialStrip.locator('.gp-cap').last().locator('.gp-cap__list')).toHaveText('1');
  });
});
