/**
 * Shared E2E test helpers — canonical versions extracted from per-spec duplicates.
 *
 * All helpers here are the source of truth. Specs should import from this
 * module rather than defining their own copies.
 *
 * Source files: game-mechanics.spec.ts, game-play.spec.ts, setup.spec.ts
 */
import { expect, type Page, type Locator } from '@playwright/test';
import { loginAs } from './fixtures';

// ─── Username generation ──────────────────────────────────────────────────────

// Module-level counter — increments across all tests in a run, preventing
// username collisions when a previous test's socket disconnect hasn't fully
// cleared `users[name]` from server state.
let _userCounter = 0;

/**
 * Return a fresh unique username pair for a test run.
 *
 * Each call produces a new pair. The counter is module-level so it increments
 * across all tests that import this module in a single runner process.
 */
export function nextUsernames(): { alice: string; bob: string } {
  _userCounter++;
  return { alice: `Alice${_userCounter}`, bob: `Bob${_userCounter}` };
}

// ─── Login + invite flow ──────────────────────────────────────────────────────

/**
 * Log in both players, run the invite flow, place pieces using the given
 * layout function, and navigate to /play.
 *
 * Returns the generated usernames so callers that need them for assertions
 * can use them.
 *
 * Usernames are unique per call to avoid `users[name]` collisions when
 * Playwright's context close races with the server's disconnect cleanup
 * (a class of flake seen when many tests in a suite reuse "Alice"/"Bob").
 */
export async function loginAndSetupWith(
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
 * Default game setup: King + 3 pawns each, then navigate to /play.
 *
 * Wraps `loginAndSetupWith` with the `placePieces` layout. This is the
 * canonical "minimal army" path used by most game-play and game-mechanics
 * tests.
 */
export async function loginAndSetup(alice: Page, bob: Page): Promise<void> {
  await loginAndSetupWith(alice, bob, placePieces);
}

/**
 * Full 16-piece board setup used by PGN replay tests.
 *
 * Logs in both players, runs the invite flow, places a full standard-chess
 * army (16 pieces per side) via `placeFullBoard`, starts the game, and
 * injects `maxTurns=200` into both clients' Zustand stores after /play mounts.
 *
 * WHY store injection and not the GameSettingsModal slider: the Turn limit
 * slider has `min={4} max={60}` — it cannot reach 200. Injecting via
 * `__gameStore.setMaxTurns` after /play mounts is the correct approach. Both
 * players must receive the injection independently because the store is
 * client-local; it does NOT propagate via socket (the socket path only carries
 * the slider-ranged value set during setup). Setting it on both ensures the
 * rules engine on each client uses the same cap.
 */
export async function loginAndSetupFullBoard(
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

// ─── Piece placement ──────────────────────────────────────────────────────────

/**
 * Place King + 3 pawns (the default minimal army).
 *
 * White: King e1, Pawns a2 b2 c2
 * Black: King e8, Pawns a7 b7 c7
 *
 * Color is detected from the spare panel — server assigns randomly.
 * TEST_COLOR=inviter pins Alice as white but the helper is symmetric.
 */
export async function placePieces(page: Page): Promise<void> {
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
 * Place a full 16-piece standard-chess army.
 *
 * White: Ra1 Nb1 Bc1 Qd1 Ke1 Bf1 Ng1 Rh1 + pawns a2–h2
 * Black: Ra8 Nb8 Bc8 Qd8 Ke8 Bf8 Ng8 Rh8 + pawns a7–h7
 *
 * Uses the layout arrays from pgn-helpers.ts for consistency. Color is
 * detected from the spare panel.
 *
 * Standard-position budget = 41/42 — fits the default Setup budget exactly.
 */
export async function placeFullBoard(page: Page): Promise<void> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  const isWhite = (await spare.locator('button:has-text("♔")').count()) > 0;
  const layout = isWhite ? WHITE_LAYOUT : BLACK_LAYOUT;

  for (const { glyph, squares } of layout) {
    // Re-select the piece from the spare panel for every glyph. Setup.jsx
    // keeps the piece selected after a placement, so a single click per
    // glyph + N square clicks places N pieces of that type.
    await spare.locator(`button:has-text("${glyph}")`).first().click();
    for (const sq of squares) {
      await page.locator(`[data-square="${sq}"]`).click();
    }
  }
}

// ─── Color detection ──────────────────────────────────────────────────────────

/**
 * Detect the player's color by checking spare-panel piece glyphs.
 *
 * Server assigns color randomly, so every test that depends on color must
 * detect it from the rendered DOM — never hard-code 'white' or 'black'.
 *
 * ♔ = white king glyph present → white; otherwise → black.
 */
export async function detectColor(page: Page): Promise<'white' | 'black'> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });
  const isWhite = (await spare.locator('button:has-text("♔")').count()) > 0;
  return isWhite ? 'white' : 'black';
}

// ─── Piece symbol map ─────────────────────────────────────────────────────────

/**
 * Return the Unicode glyph set and canonical squares for a given color.
 *
 * Used by placement helpers and tests that need piece symbols without
 * re-detecting color from the DOM.
 */
export function piecesFor(color: 'white' | 'black'): {
  K: string; Q: string; R: string; B: string; N: string; P: string;
  kingSq: string; myRanks: string[];
} {
  return color === 'white'
    ? { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', kingSq: 'e1', myRanks: ['1', '2'] }
    : { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟', kingSq: 'e8', myRanks: ['7', '8'] };
}

// ─── Slider helper ────────────────────────────────────────────────────────────

/**
 * Drive an HTML range slider to a target value using the native value setter
 * and synthetic input/change events.
 *
 * React's synthetic event system does not pick up direct `.value =` assignments;
 * the native setter bypass triggers React's onChange handler correctly.
 */
export async function setSlider(slider: Locator, value: number): Promise<void> {
  await slider.evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

// ─── Full-board layout arrays ─────────────────────────────────────────────────
//
// Defined here (not in pgn-helpers.ts) because placeFullBoard above needs
// them at module evaluation time, and pgn-helpers.ts imports helpers.ts.
// Keeping layout data co-located with the placement function avoids a
// circular dependency. pgn-helpers.ts re-exports these for consumers that
// only need the layout arrays.

/**
 * Standard-position white army: back-rank pieces then pawn rank.
 * Each entry selects the glyph once from the spare panel, then clicks every
 * listed square — matching Setup.jsx's "keep selected" behavior.
 */
export const WHITE_LAYOUT: Array<{ glyph: string; squares: string[] }> = [
  { glyph: '♔', squares: ['e1'] },
  { glyph: '♕', squares: ['d1'] },
  { glyph: '♖', squares: ['a1', 'h1'] },
  { glyph: '♗', squares: ['c1', 'f1'] },
  { glyph: '♘', squares: ['b1', 'g1'] },
  { glyph: '♙', squares: ['a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2'] },
];

/**
 * Standard-position black army: back-rank pieces then pawn rank.
 */
export const BLACK_LAYOUT: Array<{ glyph: string; squares: string[] }> = [
  { glyph: '♚', squares: ['e8'] },
  { glyph: '♛', squares: ['d8'] },
  { glyph: '♜', squares: ['a8', 'h8'] },
  { glyph: '♝', squares: ['c8', 'f8'] },
  { glyph: '♞', squares: ['b8', 'g8'] },
  { glyph: '♟', squares: ['a7', 'b7', 'c7', 'd7', 'e7', 'f7', 'g7', 'h7'] },
];
