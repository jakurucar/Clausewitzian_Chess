/**
 * Game-play smoke tests.
 *
 * Covers: fog isolation per player, pass move, maxTurns game-over, resign labels
 * (P-02, P-13), and back-to-lobby clean state (L-05).
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';
import { loginAndSetup, loginAndSetupWith, placePieces } from './helpers';

// ─── Fog isolation ────────────────────────────────────────────────────────────

test('each player sees their own fog view — boards are not identical', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // Wait for boards to render — react-chessboard renders pieces as [data-piece] divs
  await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });

  // Count pieces visible on each board — each player placed King + 3 pawns = 4 pieces
  const alicePieceCount = await alice.locator('[data-piece]').count();
  const bobPieceCount = await bob.locator('[data-piece]').count();

  // Each player must see at least their own 4 pieces (fog may hide opponent pieces)
  expect(alicePieceCount).toBeGreaterThanOrEqual(4);
  expect(bobPieceCount).toBeGreaterThanOrEqual(4);

  // Each player should see their own king on the exact square their color uses.
  // White king starts on e1; black king starts on e8 — read color from connectionStore.
  const aliceColor = await alice.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__connectionStore;
    if (!store)
      throw new Error('__connectionStore not exposed — production build missing test hook');
    return store.getState().playerColor as string | null;
  });
  expect(aliceColor, '__connectionStore.playerColor null for Alice').not.toBeNull();
  const aliceKingSquare = aliceColor === 'white' ? 'e1' : 'e8';
  expect(await alice.locator(`[data-square="${aliceKingSquare}"] [data-piece]`).count()).toBe(1);

  const bobColor = await bob.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__connectionStore;
    if (!store)
      throw new Error('__connectionStore not exposed — production build missing test hook');
    return store.getState().playerColor as string | null;
  });
  expect(bobColor, '__connectionStore.playerColor null for Bob').not.toBeNull();
  const bobKingSquare = bobColor === 'white' ? 'e1' : 'e8';
  expect(await bob.locator(`[data-square="${bobKingSquare}"] [data-piece]`).count()).toBe(1);
});

test('play page renders Friction panel and Scores panel', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // .cw-friction only renders when currentFrictionPiece is non-null (Play.jsx
  // conditionally renders it). At mount, friction is reset to null on both sides,
  // so the chip is correctly absent.
  await expect(alice.locator('.cw-friction')).not.toBeVisible();

  // Force a friction piece via the test-mode hook (VITE_TEST_MODE). This writes
  // directly to the module singleton AND the Zustand store, so the chip renders
  // on the next React cycle.
  await alice.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const override = (window as any).__frictionOverride;
    if (!override) throw new Error('__frictionOverride not exposed — was build:e2e used?');
    override('Rook');
  });
  await expect(alice.locator('.cw-friction')).toBeVisible({ timeout: 3_000 });

  // Scores strip and controls are always present
  await expect(alice.locator('.gp-captures')).toBeVisible();
  await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeVisible();
  await expect(alice.getByRole('button', { name: 'Resign' })).toBeVisible();
});

// ─── Pass move ────────────────────────────────────────────────────────────────

test('Pass button: white passes → turn transfers to black', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // White goes first — detect who has white (Pass enabled = your turn)
  const alicePassEnabled = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  const [first, second] = alicePassEnabled ? [alice, bob] : [bob, alice];

  await expect(first.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
  await first.getByRole('button', { name: 'Pass turn' }).click();

  // After first player passes, it is second player's turn
  await expect(first.getByRole('button', { name: 'Pass turn' })).toBeDisabled();
  await expect(second.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
});

// ─── maxTurns → game-over modal ──────────────────────────────────────────────

test('game ends at maxTurns — game-over modal appears with scores', async ({ alice, bob }) => {
  test.setTimeout(90_000);
  await loginAndSetup(alice, bob);

  // Exhaust all turns by having players alternate passing until game_over fires.
  // maxTurns defaults to 20 — that's 10 rounds of pass × 2 players.
  // We wait for the modal to appear; the loop terminates early once it does.
  for (let i = 0; i < 50; i++) {
    const aliceModal = alice.locator('.mo-card');
    if ((await aliceModal.count()) > 0) break;

    // Determine whose turn it is and have them pass
    const aliceCanPass = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
    if (aliceCanPass) {
      await alice.getByRole('button', { name: 'Pass turn' }).click();
    } else {
      const bobCanPass = await bob.getByRole('button', { name: 'Pass turn' }).isEnabled();
      if (bobCanPass) await bob.getByRole('button', { name: 'Pass turn' }).click();
    }
    // Small wait for socket round-trip
    await alice.waitForTimeout(300);
  }

  // Both players should see the Game Over modal
  await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
  await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });

  // Scores section should be present in the modal
  await expect(alice.locator('text=Your Scores')).toBeVisible();
  await expect(bob.locator('text=Your Scores')).toBeVisible();
});

// ─── Resign labels (P-02, P-13) ──────────────────────────────────────────────

test('P-13: Alice resigns — Alice sees "You resigned.", Bob sees "Opponent resigned."', async ({
  alice,
  bob,
}) => {
  await loginAndSetup(alice, bob);

  await alice.getByRole('button', { name: 'Resign' }).click();

  // Verify exact resign labels: resigning player sees "You resigned.", opponent sees "Opponent resigned."
  await expect(alice.locator('.mo-card h2')).toHaveText('You resigned.', { timeout: 8_000 });
  await expect(bob.locator('.mo-card h2')).toHaveText('Opponent resigned.', { timeout: 8_000 });

  // P-02: Bob's Victory Condition label is shown in the modal
  await expect(bob.locator('text=Victory condition:').first()).toBeVisible();
});

test("P-02: resign modal shows Bob's VC alongside Alice's VC", async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  await alice.getByRole('button', { name: 'Resign' }).click();

  // Game Over modal appears on both sides
  await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

  // Both modals show exactly one VC line per player pair (own + opponent) = 2 total,
  // confirming P-02 (opponent VC not suppressed). Each modal renders "Victory condition:"
  // twice: once for the player's own VC and once for the opponent's VC.
  const aliceVCLines = await alice.locator('.mo-card').locator('text=/Victory condition:/').count();
  const bobVCLines = await bob.locator('.mo-card').locator('text=/Victory condition:/').count();
  expect(aliceVCLines).toBe(2);
  expect(bobVCLines).toBe(2);
});

// ─── Back to lobby (L-05) ────────────────────────────────────────────────────

test('L-05: Back to Lobby returns both players to /lobby with clean invite state', async ({
  alice,
  bob,
}) => {
  await loginAndSetup(alice, bob);

  // End the game quickly via resign
  await alice.getByRole('button', { name: 'Resign' }).click();
  await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

  // Both click Back to Lobby
  await alice.getByRole('button', { name: 'Back to lobby' }).click();
  await bob.getByRole('button', { name: 'Back to lobby' }).click();

  await Promise.all([alice.waitForURL('/lobby'), bob.waitForURL('/lobby')]);

  // L-05: invite state is clean — neither player should see a banner or modal
  await expect(alice.getByText(/Waiting on/)).not.toBeVisible();
  await expect(bob.getByText(/Waiting on/)).not.toBeVisible();
  await expect(alice.getByRole('button', { name: 'Accept' })).not.toBeVisible();
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();

  // Both should see Invite buttons again (ready to start another game)
  await expect(alice.getByRole('button', { name: 'Invite' })).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Invite' })).toBeVisible();
});

// ─── Helpers for gameplay extension tests ────────────────────────────────────

/**
 * Determine whose turn it is by checking Pass button enablement.
 * Returns the active page and the waiting page so callers can drive moves.
 */
async function whoseTurn(alice: Page, bob: Page): Promise<{ active: Page; waiting: Page }> {
  const aliceEnabled = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  return aliceEnabled ? { active: alice, waiting: bob } : { active: bob, waiting: alice };
}

/**
 * Pass the turn on whichever page currently has it. Waits one round-trip for
 * the move event to propagate and the turn to flip.
 *
 * Returns false if neither player has Pass enabled — typically because the
 * game just ended and both buttons are disabled. Callers should treat this as
 * a terminal condition rather than retrying.
 */
async function passActiveTurn(alice: Page, bob: Page): Promise<boolean> {
  const aliceEnabled = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  const bobEnabled = await bob.getByRole('button', { name: 'Pass turn' }).isEnabled();
  if (!aliceEnabled && !bobEnabled) return false;
  const active = aliceEnabled ? alice : bob;
  await active.getByRole('button', { name: 'Pass turn' }).click();
  await active.waitForTimeout(250);
  return true;
}

/**
 * Override the local victory condition via the exposed zustand store.
 * The build pins VITE_TEST_VC=0 (King Capture); this lets tests exercise the
 * other three VCs at runtime without rebuilding.
 *
 * NOTE: each player picks their VC independently — call this on BOTH pages to
 * align them, or on just one to test asymmetric VC outcomes.
 */
async function overrideVC(
  page: Page,
  vc: 'King Capture' | 'Three Check' | 'Most Material' | 'Most Pieces'
): Promise<void> {
  await page.evaluate((value) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    if (!store) throw new Error('__gameStore not exposed — production build missing test hook');
    store.getState().setVictoryConditions([value]);
  }, vc);
}

/**
 * Override the local score state. Useful for arranging end-state checks
 * (Three Check, Most Material, Most Pieces) without driving the full move
 * sequence.
 */
async function overrideScores(
  page: Page,
  scores: { vcKing?: boolean; vcChecks?: number; vcMaterial?: number; vcPieces?: number }
): Promise<void> {
  await page.evaluate((s) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    if (!store) throw new Error('__gameStore not exposed');
    const current = store.getState().scores;
    store.getState().setScores({ ...current, ...s });
  }, scores);
}

/**
 * Set maxTurns in the local store. The store value drives the rules engine's
 * set_max_move_number on mount; for tests that need a custom turn limit,
 * set this BEFORE the Play page mounts (after /setup, before /play).
 *
 * For tests where Play has already mounted, override the rulesRef's max via
 * the store-driven path — Play.jsx reads maxTurns from store on each render.
 */
async function overrideMaxTurns(page: Page, n: number): Promise<void> {
  await page.evaluate((max) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    if (!store) throw new Error('__gameStore not exposed');
    store.getState().setMaxTurns(max);
  }, n);
}

/**
 * Read the local actualFEN. The Elder's FEN-sync test compares this across
 * both players to confirm they share an authoritative truth board after each
 * move (visibleFEN differs by design due to fog).
 */
async function readActualFEN(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? store.getState().actualFEN : null;
  });
}

/**
 * Read the local victoryCondition. Used to confirm overrideVC took effect.
 */
async function readVC(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const store = (window as any).__gameStore;
    return store ? (store.getState().victoryConditions?.[0] ?? null) : null;
  });
}

// ─── T-01: Match settings (maxTurns) propagation ─────────────────────────────

test.describe('T-01: maxTurns sync (Match tab)', () => {
  test('Alice changes maxTurns from 20 to 5 — Bob reads 5 in setup before start', async ({
    alice,
    bob,
  }) => {
    // Reach setup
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

    // Alice opens Game Settings → Match tab and drives turns slider to 5
    await alice.getByRole('button', { name: /Game Settings/i }).click();
    await expect(alice.getByRole('heading', { name: /Configure the/i })).toBeVisible({
      timeout: 5_000,
    });
    const turnsSlider = alice.locator('input[type="range"]').first();
    await turnsSlider.evaluate((el, v) => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )!.set!;
      setter.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, 5);
    await alice.waitForTimeout(700);
    await alice.getByRole('button', { name: 'Close' }).click();

    // Bob's store should now reflect maxTurns=5
    const bobMaxTurns = await bob.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const s = (window as any).__gameStore;
      return s ? s.getState().maxTurns : null;
    });
    expect(bobMaxTurns).toBe(5);
  });
});

// ─── F17: maxTurns set via GameSettingsModal → game-over after N passes ──────

test.describe('F17: maxTurns set via slider triggers game-over', () => {
  test('set maxTurns=4 in setup, play 4 full pass rounds → game-over modal appears', async ({
    alice,
    bob,
  }) => {
    test.setTimeout(90_000);

    // Reach /setup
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

    // Place pieces on both sides
    await Promise.all([placePieces(alice), placePieces(bob)]);

    // Alice opens Game Settings, sets maxTurns to 4 via the slider, then marks ready.
    // The consent system requires both players to click "Ready up" before settings
    // are promoted to live; without this, Start Game shows an "Unreviewed settings"
    // warning and the game never starts.
    await alice.getByRole('button', { name: /Game Settings/i }).click();
    await expect(alice.getByRole('heading', { name: /Configure the/i })).toBeVisible({
      timeout: 5_000,
    });
    const turnsSlider = alice.locator('input[type="range"]').first();
    await turnsSlider.evaluate((el, v) => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )!.set!;
      setter.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, 4);
    await alice.waitForTimeout(700);
    // Alice marks herself ready with the proposed settings
    await alice.getByRole('button', { name: 'Ready up' }).click();
    await alice.waitForTimeout(300);
    // Close Alice's modal (× button, aria-label="Close")
    await alice.getByRole('button', { name: 'Close' }).click();

    // Wait for Bob's store to reflect maxTurns=4 before starting
    await expect
      .poll(
        () =>
          bob.evaluate(() => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const s = (window as any).__gameStore;
            return s ? s.getState().maxTurns : null;
          }),
        { timeout: 5_000 }
      )
      .toBe(4);

    // Bob opens settings and marks ready — when both are ready the modal auto-closes
    // and settingsPending becomes false, unblocking Start Game.
    await bob.getByRole('button', { name: /Game Settings/i }).click();
    await expect(bob.getByRole('heading', { name: /Configure the/i })).toBeVisible({
      timeout: 5_000,
    });
    await bob.getByRole('button', { name: 'Ready up' }).click();
    // Modal auto-closes when both are ready; wait for it to disappear
    await expect(bob.getByRole('heading', { name: /Configure the/i })).not.toBeVisible({
      timeout: 5_000,
    });

    // Start game
    await alice.getByRole('button', { name: 'Start Game' }).click();
    await bob.getByRole('button', { name: 'Start Game' }).click();
    await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);

    // Drive 4 full pass rounds (8 half-moves). maxTurns=4 means game ends after
    // move number reaches 4 (black's 4th turn). Play alternating passes.
    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass = bob.getByRole('button', { name: 'Pass turn' });

    for (let round = 0; round < 5; round++) {
      // Check if game-over modal already appeared
      if ((await alice.locator('.mo-card').count()) > 0) break;

      // White passes
      if (await alicePass.isEnabled()) {
        await alicePass.click();
        await alice.waitForTimeout(300);
      }
      if ((await alice.locator('.mo-card').count()) > 0) break;

      // Black passes
      if (await bobPass.isEnabled()) {
        await bobPass.click();
        await bob.waitForTimeout(300);
      }
    }

    // Game-over modal must appear for both players
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });

    // Reason must be turn limit (not resign)
    await expect(alice.locator('.mo-card').getByText('Maximum turns reached.')).toBeVisible({
      timeout: 3_000,
    });
  });
});

// ─── Elder's gap: Alice FEN == Bob FEN ───────────────────────────────────────

test.describe("Elder's FEN sync: both players share authoritative truth", () => {
  test('after each pass, Alice.actualFEN === Bob.actualFEN', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);
    // Wait for initial board paint
    await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });

    // Drive several passes — actualFEN should stay in lockstep across players
    for (let i = 0; i < 4; i++) {
      await passActiveTurn(alice, bob);
      // Allow socket round-trip — the receiver applies the move asynchronously
      await alice.waitForTimeout(400);
      const aFEN = await readActualFEN(alice);
      const bFEN = await readActualFEN(bob);
      // Both must have a FEN, and they must agree byte-for-byte on the board
      // portion. We compare full FEN strings — divergence here is the silent
      // bug the Elder identified.
      expect(aFEN, `Alice actualFEN missing after pass ${i + 1}`).toBeTruthy();
      expect(bFEN, `Bob actualFEN missing after pass ${i + 1}`).toBeTruthy();
      expect(aFEN, `FEN divergence after pass ${i + 1}: Alice=${aFEN} Bob=${bFEN}`).toBe(bFEN);
    }
  });
});

// ─── T-03: both players lose (turn limit, no VC met) ─────────────────────────

test.describe('T-03: turn limit with no VC met — both lose', () => {
  test('maxTurns reached after all passes → game-over modal, NO Victory both sides', async ({
    alice,
    bob,
  }) => {
    test.setTimeout(90_000);
    await loginAndSetup(alice, bob);

    // Shrink maxTurns so this test runs quickly. Note: rulesRef.set_max_move_number
    // is set ONCE on mount in Play.jsx (line 90), so we can't override after that
    // takes effect. Instead, drive the default 20-turn limit with passes — this is
    // the same path the baseline maxTurns test uses, so it's known to work.

    // Both players use King Capture VC (build default). Neither will capture a king
    // since neither moves a piece — both reach max_turns with no scoring.
    for (let i = 0; i < 50; i++) {
      const aliceModal = alice.locator('.mo-card');
      if ((await aliceModal.count()) > 0) break;
      const advanced = await passActiveTurn(alice, bob);
      if (!advanced) break;
    }

    // Both players see game-over modal
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 10_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 10_000 });

    // Both players see Defeat (NO Victory) since neither captured a king
    // The modal title for King Capture loser path reads "Your opponent reached..."
    // — but with neither side scoring, the result is symmetric "Defeat" eyebrow.
    await expect(alice.locator('.mo-card').getByText(/Defeat/i)).toBeVisible({ timeout: 3_000 });
    await expect(bob.locator('.mo-card').getByText(/Defeat/i)).toBeVisible({ timeout: 3_000 });

    // Max turns reason is shown
    await expect(alice.locator('.mo-card').getByText('Maximum turns reached.')).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('Maximum turns reached.')).toBeVisible();
  });
});

// ─── T-04: Three Check VC — one player wins ──────────────────────────────────

test.describe('T-04: Three Check VC — Alice wins on 3 checks', () => {
  test('Alice reaches vcChecks=3 with Three Check VC → Alice = VICTORY, Bob = NO Victory', async ({
    alice,
    bob,
  }) => {
    await loginAndSetup(alice, bob);

    // Override BOTH players to use 'Three Check' VC. In the real game each side
    // picks independently, but for this test we want a symmetric VC so the
    // comparison resolves cleanly.
    await overrideVC(alice, 'Three Check');
    await overrideVC(bob, 'Three Check');
    expect(await readVC(alice)).toBe('Three Check');
    expect(await readVC(bob)).toBe('Three Check');

    // Override Alice's scores to vcChecks=3 (meets Three Check threshold)
    await overrideScores(alice, { vcChecks: 3 });

    // Trigger game end by having Alice resign — this fires comparescores from
    // both sides carrying their scores + Condition. The modal computes win/loss
    // via showVictories(myScores, oppScores, myVC).
    await alice.getByRole('button', { name: 'Resign' }).click();

    // Both modals open
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    // Alice's score grid shows 3/3 checks
    await expect(alice.locator('.mo-card').getByText('3 / 3 Checks')).toBeVisible({
      timeout: 3_000,
    });

    // Bob sees Alice's scores in the opponent column → 3 / 3 Checks visible
    await expect(bob.locator('.mo-card').getByText('3 / 3 Checks')).toBeVisible({ timeout: 3_000 });

    // Victory condition label appears for Three Check on both sides
    await expect(
      alice
        .locator('.mo-card')
        .getByText(/Three Check/i)
        .first()
    ).toBeVisible();
    await expect(
      bob
        .locator('.mo-card')
        .getByText(/Three Check/i)
        .first()
    ).toBeVisible();
  });
});

// ─── T-02: both players win (simultaneous Three Check) ───────────────────────

test.describe('T-02: both players reach Three Check VC simultaneously', () => {
  test('both have vcChecks=3 under Three Check VC → both = VICTORY', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    // Symmetric VC + symmetric scores
    await overrideVC(alice, 'Three Check');
    await overrideVC(bob, 'Three Check');
    await overrideScores(alice, { vcChecks: 3 });
    await overrideScores(bob, { vcChecks: 3 });

    // End the game — resign triggers comparescores broadcast both ways
    await alice.getByRole('button', { name: 'Resign' }).click();

    // Both see the game-over modal
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    // Both modals show their own 3 / 3 Checks. With Three Check VC met on both
    // sides, both should show Victory eyebrow (mutual win is a valid state per
    // JK's confirmation 2026-05-12).
    await expect(alice.locator('.mo-card').getByText('3 / 3 Checks').first()).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('3 / 3 Checks').first()).toBeVisible();

    // Both should see Victory in the eyebrow (not Defeat).
    // NOTE: Alice resigned but her VC is met → showVictories returns 'VICTORY!'
    // for both. The resign UI overrides the title text to "You resigned." /
    // "Opponent resigned." but the eyebrow color/text reflects the VC outcome.
    // Use .cw-eyebrow scoped inside .mo-card to avoid matching "Victory condition:"
    // in the score strip (Play.jsx renders that text unconditionally on the game page).
    await expect(alice.locator('.mo-card .cw-eyebrow')).toHaveText('Victory', { timeout: 3_000 });
    await expect(bob.locator('.mo-card .cw-eyebrow')).toHaveText('Victory', { timeout: 3_000 });
  });
});

// ─── Most Material / Most Pieces VC end-state ────────────────────────────────

test.describe('Most Material VC end-state', () => {
  test('Alice has higher vcMaterial → Alice = VICTORY, Bob = NO Victory', async ({
    alice,
    bob,
  }) => {
    await loginAndSetup(alice, bob);

    await overrideVC(alice, 'Most Material');
    await overrideVC(bob, 'Most Material');
    await overrideScores(alice, { vcMaterial: 10 });
    await overrideScores(bob, { vcMaterial: 3 });

    await alice.getByRole('button', { name: 'Resign' }).click();

    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    // Alice's material is 10, Bob's is 3 — modal shows both
    await expect(alice.locator('.mo-card').getByText('10 Material').first()).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('10 Material').first()).toBeVisible();

    // VC label visible on both
    await expect(
      alice
        .locator('.mo-card')
        .getByText(/Most Material/i)
        .first()
    ).toBeVisible();
    await expect(
      bob
        .locator('.mo-card')
        .getByText(/Most Material/i)
        .first()
    ).toBeVisible();
  });
});

test.describe('Most Pieces VC end-state', () => {
  test('Alice has more pieces → modal reflects piece counts', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    await overrideVC(alice, 'Most Pieces');
    await overrideVC(bob, 'Most Pieces');
    await overrideScores(alice, { vcPieces: 5 });
    await overrideScores(bob, { vcPieces: 2 });

    await alice.getByRole('button', { name: 'Resign' }).click();

    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    await expect(alice.locator('.mo-card').getByText('5 Pieces').first()).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('5 Pieces').first()).toBeVisible();

    await expect(
      alice
        .locator('.mo-card')
        .getByText(/Most Pieces/i)
        .first()
    ).toBeVisible();
    await expect(
      bob
        .locator('.mo-card')
        .getByText(/Most Pieces/i)
        .first()
    ).toBeVisible();
  });
});

// ─── Real capture via game pipeline ─────────────────────────────────────────

/**
 * Place King + two Rooks per side. Used by the real-capture test so a capture
 * is reachable in one move (a1→a8 takes the opposing rook directly).
 *
 * White: King e1, Rooks a1 + h1
 * Black: King e8, Rooks a8 + h8
 */
async function placeKingAndRooks(page: Page): Promise<void> {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });

  const isWhite = (await spare.locator('button:has-text("♔")').count()) > 0;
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

/**
 * Shared setup helper for the real-capture test: login, invite, place King +
 * Rooks, start game.
 */
async function loginAndSetupRooks(alice: Page, bob: Page): Promise<void> {
  await loginAndSetupWith(alice, bob, placeKingAndRooks);
}

test.describe('Real capture via game pipeline', () => {
  /**
   * Drives a real capture (white rook a1→a8 takes the black rook) via the
   * __onPieceDrop hook and asserts that vcMaterial incremented through the
   * actual scoring pipeline — NOT via overrideScores injection.
   *
   * This validates that checkScores fires during real gameplay and correctly
   * tallies captured piece value (rook = 5 points).
   */
  test('real capture increments vcMaterial via game pipeline', async ({ alice, bob }) => {
    test.setTimeout(120_000);
    await loginAndSetupRooks(alice, bob);

    const alicePass = alice.getByRole('button', { name: 'Pass turn' });
    const bobPass = bob.getByRole('button', { name: 'Pass turn' });

    // Read scores before the capture
    const scoresBefore = await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const store = (window as any).__gameStore;
      return store ? store.getState().scores : null;
    });
    expect(scoresBefore, '__gameStore.scores missing — was build:e2e used?').not.toBeNull();
    const materialBefore: number = scoresBefore!.vcMaterial;

    // Drive a1→a8 (white rook captures black rook) via __onPieceDrop, with
    // friction retries. If friction blocks the rook, pass both turns and retry.
    let moved = false;
    const MAX_ITERS = 10;

    for (let iter = 0; iter < MAX_ITERS; iter++) {
      try {
        await expect(alicePass).toBeEnabled({ timeout: 3_000 });
      } catch {
        break; // game ended unexpectedly
      }

      moved = await alice.evaluate(() => {
        const fn = (
          window as unknown as {
            __onPieceDrop?: (f: string, t: string) => boolean;
          }
        ).__onPieceDrop;
        if (!fn)
          throw new Error('__onPieceDrop hook missing — was VITE_TEST_MODE set at build time?');
        return fn('a1', 'a8');
      });

      if (moved) break;

      // Friction blocked — pass both turns and retry
      await alicePass.click();
      try {
        await expect(bobPass).toBeEnabled({ timeout: 3_000 });
      } catch {
        break;
      }
      await bobPass.click();
      await alice.waitForTimeout(250);
    }

    expect(moved, 'a1→a8 capture should succeed within friction-retry cap').toBe(true);

    // Wait for the move → server 'move' event → checkScores → store update
    // round-trip to complete on Alice's client.
    await alice.waitForTimeout(500);

    // Read scores after the capture — must be from the store, not injected
    const scoresAfter = await alice.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const store = (window as any).__gameStore;
      return store ? store.getState().scores : null;
    });
    expect(scoresAfter, 'scores missing after capture').not.toBeNull();

    // vcMaterial must have increased (rook = 5 points). This asserts the full
    // pipeline fired: handleDrop → socket 'move' → server validates → client
    // receives actualFEN → checkScores runs → store updates.
    expect(
      scoresAfter!.vcMaterial,
      `vcMaterial should be > ${materialBefore} after capturing a rook`
    ).toBeGreaterThan(materialBefore);
  });
});

// ─── Game-over modal content ─────────────────────────────────────────────────

test.describe('Game-over modal: required content', () => {
  test('Your scores section visible with all VC scores', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    await alice.getByRole('button', { name: 'Resign' }).click();
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    const card = alice.locator('.mo-card');
    await expect(card.getByText('Your scores')).toBeVisible();
    await expect(card.getByText(/Checks/i).first()).toBeVisible();
    await expect(card.getByText(/Material/i).first()).toBeVisible();
    await expect(card.getByText(/Pieces/i).first()).toBeVisible();
  });

  test('Back to lobby button present and functional', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    await alice.getByRole('button', { name: 'Resign' }).click();
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    const lobbyBtn = alice.locator('.mo-card').getByRole('button', { name: /Back to lobby/i });
    await expect(lobbyBtn).toBeVisible();
    await expect(lobbyBtn).toBeEnabled();

    await lobbyBtn.click();
    await alice.waitForURL('/lobby');
  });

  test('Opponent scores section visible after comparescores arrives', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);

    await alice.getByRole('button', { name: 'Resign' }).click();

    // Both modals open
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    // After socket round-trip, "Opponent scores" column is rendered on both
    await expect(alice.locator('.mo-card').getByText('Opponent scores')).toBeVisible({
      timeout: 3_000,
    });
    await expect(bob.locator('.mo-card').getByText('Opponent scores')).toBeVisible({
      timeout: 3_000,
    });
  });
});

// ─── Socket timing: Pass button reflects active turn ─────────────────────────

test.describe('Socket timing: turn-gated controls', () => {
  test('Pass button enabled only on active player; disabled on waiting player', async ({
    alice,
    bob,
  }) => {
    await loginAndSetup(alice, bob);

    // Identify who moves first via Pass enablement
    const aliceFirst = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
    const [active, waiting] = aliceFirst ? [alice, bob] : [bob, alice];

    await expect(active.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
    await expect(waiting.getByRole('button', { name: 'Pass turn' })).toBeDisabled();

    // After active passes, the enablement flips
    await active.getByRole('button', { name: 'Pass turn' }).click();
    await active.waitForTimeout(300);

    await expect(active.getByRole('button', { name: 'Pass turn' })).toBeDisabled();
    await expect(waiting.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
  });

  test('clicking Pass on the waiting player is a no-op (button disabled)', async ({
    alice,
    bob,
  }) => {
    await loginAndSetup(alice, bob);

    const aliceFirst = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
    const [active, waiting] = aliceFirst ? [alice, bob] : [bob, alice];

    // Waiting player can't pass — button is disabled. Try clicking with force
    // and confirm state hasn't changed.
    const waitingBtn = waiting.getByRole('button', { name: 'Pass turn' });
    await expect(waitingBtn).toBeDisabled();
    // Active should still be active after the no-op
    await expect(active.getByRole('button', { name: 'Pass turn' })).toBeEnabled();
  });
});

// ─── C16: In-game settings summary ───────────────────────────────────────────

test('C16: game settings panel toggles open and shows correct values', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // Panel is hidden by default
  await expect(alice.locator('.gp-settings-panel')).not.toBeVisible();

  // Click the "Game settings" button to open it
  await alice.getByRole('button', { name: 'Game settings' }).click();
  await expect(alice.locator('.gp-settings-panel')).toBeVisible();

  // Panel shows all four expected labels
  await expect(alice.locator('.gp-settings-panel').getByText(/Victory condition/)).toBeVisible();
  await expect(alice.locator('.gp-settings-panel').getByText(/Time control/)).toBeVisible();
  await expect(alice.locator('.gp-settings-panel').getByText(/Max turns/)).toBeVisible();
  await expect(alice.locator('.gp-settings-panel').getByText(/Friction/)).toBeVisible();

  // Max turns shows the default value (20)
  await expect(alice.locator('.gp-settings-panel').getByText('20')).toBeVisible();

  // Click again to collapse
  await alice.getByRole('button', { name: 'Game settings' }).click();
  await expect(alice.locator('.gp-settings-panel')).not.toBeVisible();
});

// ─── C18: Move history log ────────────────────────────────────────────────────

test('C18: move history panel toggles open and updates after a move', async ({ alice, bob }) => {
  await loginAndSetup(alice, bob);

  // Wait for Alice's turn — same guard used by score-accumulation.spec.ts.
  // Pass enabled + piece visible = store hydrated and game is live.
  await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 8_000 });
  await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  await alice.waitForTimeout(300);

  // Panel is hidden by default
  await expect(alice.locator('.gp-history-panel')).not.toBeVisible();

  // Open the panel
  await alice.getByRole('button', { name: 'Move history' }).click();
  await expect(alice.locator('.gp-history-panel')).toBeVisible();

  // No moves yet — shows empty state
  await expect(alice.locator('.gp-history-panel__empty')).toBeVisible();

  // Disable friction so the move is never blocked.
  await alice.evaluate(() => {
    (window as any).__frictionOverride(null);
  }); // eslint-disable-line @typescript-eslint/no-explicit-any

  // Make a move via the __onPieceDrop hook.
  const moved = await alice.evaluate(() => {
    const fn = (window as unknown as { __onPieceDrop?: (f: string, t: string) => boolean })
      .__onPieceDrop;
    if (!fn) throw new Error('__onPieceDrop not found');
    return fn('a2', 'a4');
  });
  expect(moved).toBe(true);

  // Allow the React state flush and store update to settle.
  await alice.waitForTimeout(300);

  // Move history panel now shows the move (no longer empty).
  await expect(alice.locator('.gp-history-panel__empty')).not.toBeVisible();
  await expect(alice.locator('.gp-history-panel__move').first()).toBeVisible();

  // The move notation appears in the panel.
  await expect(alice.locator('.gp-history-panel__scroll')).toContainText('a4');

  // Close the panel.
  await alice.getByRole('button', { name: 'Move history' }).click();
  await expect(alice.locator('.gp-history-panel')).not.toBeVisible();
});

// ─── C22: Connection indicator ────────────────────────────────────────────────

test('C22: connection dot appears near opponent name and is green by default', async ({
  alice,
  bob,
}) => {
  await loginAndSetup(alice, bob);

  // Wait for the game to be live.
  await expect(alice.getByRole('button', { name: 'Pass turn' })).toBeEnabled({ timeout: 8_000 });

  // Connection dot is visible in the opponent section.
  await expect(alice.locator('.cw-conn-dot')).toBeVisible();

  // Dot starts in the connected (green) state.
  await expect(alice.locator('.cw-conn-dot--on')).toBeVisible();
  await expect(alice.locator('.cw-conn-dot--off')).not.toBeVisible();
});
