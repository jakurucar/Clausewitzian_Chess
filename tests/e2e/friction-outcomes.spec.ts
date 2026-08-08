/**
 * Friction three-state outcomes E2E suite.
 *
 * Tests the full client-side friction resolution pipeline:
 *   __frictionOverride + __setFrictionRandom → resolveFriction →
 *   handleDrop → move submitted / blocked / deviated → board + toast state.
 *
 * Layout: King + 3 pawns per side (placePieces from helpers).
 *   White: King e1, Pawns a2 b2 c2   (Alice = white, guaranteed by TEST_COLOR=inviter)
 *   Black: King e8, Pawns a7 b7 c7
 *
 * RNG conventions (both calls use the same __setFrictionRandom fn):
 *   0.0 → normal (< 1/3)
 *   0.5 → deviated (1/3 ≤ x < 2/3); second call picks candidate index 0
 *   0.9 → blocked (≥ 2/3)
 *
 * Deviation analysis for a2→a4 with friction piece = Pawn:
 *   Legal moves from a2: a3, a4.  intendedTo = a4.
 *   Candidates after filter: [a3].  Index 0 → a3.
 *   So a2→a4 deviated = pawn lands on a3.
 */

import { expect } from '@playwright/test';
import { test } from './fixtures';
import { loginAndSetup } from './helpers';

// ─── helpers ─────────────────────────────────────────────────────────────────

async function readActualFEN(
  page: Parameters<typeof expect>[0] extends never ? never : import('@playwright/test').Page
): Promise<string | null> {
  return (page as import('@playwright/test').Page).evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? store.getState().actualFEN : null;
  });
}

async function readMoveNumber(page: import('@playwright/test').Page): Promise<number | null> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? store.getState().moveNumber : null;
  });
}

async function setFrictionRngSequence(
  page: import('@playwright/test').Page,
  firstCall: number,
  secondCall: number
): Promise<void> {
  await page.evaluate(
    ({ first, second }) => {
      let count = 0;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__setFrictionRandom(() => (count++ === 0 ? first : second));
    },
    { first: firstCall, second: secondCall }
  );
}

async function setFrictionRng(page: import('@playwright/test').Page, value: number): Promise<void> {
  await page.evaluate((v) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__setFrictionRandom(() => v);
  }, value);
}

async function resetFrictionRng(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__resetFrictionRandom?.();
  });
}

async function attemptDrop(
  page: import('@playwright/test').Page,
  from: string,
  to: string
): Promise<boolean> {
  return page.evaluate(
    ({ f, t }) => {
      const fn = (window as unknown as { __onPieceDrop?: (a: string, b: string) => boolean })
        .__onPieceDrop;
      if (!fn) throw new Error('__onPieceDrop not found — VITE_TEST_MODE required');
      return fn(f, t);
    },
    { f: from, t: to }
  );
}

// ─── Tests ───────────────────────────────────────────────────────────────────

test.describe('friction: blocked outcome', () => {
  test('blocked roll: pawn does not move, toast appears, move number unchanged', async ({
    alice,
    bob,
  }) => {
    test.setTimeout(60_000);
    await loginAndSetup(alice, bob);

    // Alice is white — she goes first
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });

    const moveNumBefore = await readMoveNumber(alice);
    const fenBefore = await readActualFEN(alice);

    // Force friction piece = Pawn, roll = 0.9 (blocked)
    await alice.evaluate(() => {
      (window as any).__frictionOverride('Pawn');
    });
    await setFrictionRng(alice, 0.9);

    const moved = await attemptDrop(alice, 'a2', 'a4');
    expect(moved, 'blocked move should return false').toBe(false);

    // Move number must not have changed
    const moveNumAfter = await readMoveNumber(alice);
    expect(moveNumAfter).toBe(moveNumBefore);

    // FEN must be identical
    const fenAfter = await readActualFEN(alice);
    expect(fenAfter).toBe(fenBefore);

    // Toast must be visible with "blocked" message
    await expect(alice.locator('.cw-toast')).toBeVisible({ timeout: 2_000 });
    await expect(alice.locator('.cw-toast')).toContainText('blocked by friction');

    // Pawn still on a2
    await expect(alice.locator('[data-square="a2"] [data-piece]')).toBeVisible();

    // Alice's turn was NOT consumed — Pass button still enabled
    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled();

    await resetFrictionRng(alice);
  });
});

test.describe('friction: normal outcome (friction applies but roll is normal)', () => {
  test('normal roll on friction piece: pawn moves to intended square', async ({ alice, bob }) => {
    test.setTimeout(60_000);
    await loginAndSetup(alice, bob);

    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });

    // Force friction piece = Pawn, roll = 0.0 (normal — < 1/3)
    await alice.evaluate(() => {
      (window as any).__frictionOverride('Pawn');
    });
    await setFrictionRng(alice, 0.0);

    const moved = await attemptDrop(alice, 'a2', 'a4');
    expect(moved, 'normal friction move should succeed').toBe(true);

    // Pawn must be on a4
    await expect(alice.locator('[data-square="a4"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="a2"] [data-piece]')).toHaveCount(0);

    // No deviation toast — either absent or doesn't say "deviated"
    const toastEl = alice.locator('.cw-toast');
    if (await toastEl.isVisible({ timeout: 500 }).catch(() => false)) {
      await expect(toastEl).not.toContainText('deviated');
    }

    // Turn flipped to Bob
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });

    await resetFrictionRng(alice);
  });
});

test.describe('friction: deviated outcome', () => {
  test('deviated roll: pawn lands on a3 (not intended a4), toast visible', async ({
    alice,
    bob,
  }) => {
    test.setTimeout(60_000);
    await loginAndSetup(alice, bob);

    await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });

    // Force: first RNG call = 0.5 (deviated branch), second = 0.0 (pick candidate index 0)
    // Pawn a2 legal moves: [a3, a4]; intendedTo=a4 filtered; candidates=[a3]; index 0 → a3
    await alice.evaluate(() => {
      (window as any).__frictionOverride('Pawn');
    });
    await setFrictionRngSequence(alice, 0.5, 0.0);

    const moved = await attemptDrop(alice, 'a2', 'a4');
    expect(moved, 'deviated move should return true (move was submitted)').toBe(true);

    // Pawn must be on a3, not a4
    await expect(alice.locator('[data-square="a3"] [data-piece]')).toBeVisible({ timeout: 3_000 });
    await expect(alice.locator('[data-square="a4"] [data-piece]')).toHaveCount(0);
    await expect(alice.locator('[data-square="a2"] [data-piece]')).toHaveCount(0);

    // Toast must show deviation message
    await expect(alice.locator('.cw-toast')).toBeVisible({ timeout: 2_000 });
    await expect(alice.locator('.cw-toast')).toContainText('deviated to a3');

    // Turn flipped to Bob
    await expect(bob.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 5_000 });

    await resetFrictionRng(alice);
  });
});
