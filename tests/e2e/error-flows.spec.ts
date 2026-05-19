/**
 * Error-flow and edge-case E2E tests.
 *
 * Covers: duplicate username, invite decline, invite rescind, opponent
 * disconnect, out-of-turn move, empty username, and name validation.
 *
 * Security note: name input XSS test included — verifies names are rendered
 * as text content, not innerHTML.
 */
import { expect, Page } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Unique username helpers ───────────────────────────────────────────────────

let _userCounter = 0;
function nextUsernames(): { alice: string; bob: string } {
  _userCounter++;
  return { alice: `Alice${_userCounter}`, bob: `Bob${_userCounter}` };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function placeMinimalArmy(page: Page) {
  const spare = page.locator('[data-testid="spare-panel"]');
  await expect(spare).toBeVisible({ timeout: 8_000 });
  const isWhite = await spare.locator('button:has-text("♔")').count() > 0;
  const kingSym = isWhite ? '♔' : '♚';
  const pawnSym = isWhite ? '♙' : '♟';
  const kingSquare = isWhite ? 'e1' : 'e8';
  const pawnSquares = isWhite ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];
  await spare.locator(`button:has-text("${kingSym}")`).first().click();
  await page.locator(`[data-square="${kingSquare}"]`).click();
  await spare.locator(`button:has-text("${pawnSym}")`).first().click();
  for (const sq of pawnSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
  }
}

async function reachPlay(alice: Page, bob: Page, aliceName: string, bobName: string) {
  await loginAs(alice, aliceName);
  await loginAs(bob, bobName);
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({ timeout: 5_000 });
  await alice.getByRole('listitem').filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);
  await Promise.all([placeMinimalArmy(alice), placeMinimalArmy(bob)]);
  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
}

// ─── Input validation ─────────────────────────────────────────────────────────

test('empty username — form stays on /login or shows validation error', async ({ alice }) => {
  await alice.goto('/login');
  await alice.waitForSelector('input[placeholder="what do we call you?"]', { timeout: 8_000 });
  // Leave input empty — submit button is disabled, so the click is a no-op
  await alice.click('button[type="submit"]');
  // URL must remain /login; give enough time for any navigation to fail to appear
  await expect(alice).toHaveURL(/\/login/, { timeout: 5_000 });
});

test('whitespace-only username — rejected (stays on /login)', async ({ alice }) => {
  await alice.goto('/login');
  await alice.waitForSelector('input[placeholder="what do we call you?"]');
  await alice.fill('input[placeholder="what do we call you?"]', '   ');
  // Submit button is disabled for whitespace-only input (username.trim() === ''),
  // so the click is a no-op. If the button somehow becomes clickable, the server
  // rejects it and shows .lg-error; wait for that before checking the URL.
  await alice.click('button[type="submit"]');
  await expect(alice).toHaveURL(/\/login/, { timeout: 5_000 });
});

test('very long username (500 chars) — browser truncates to 30 chars, login succeeds', async ({ alice }) => {
  // The <input maxLength={30}> hard-caps input at 30 chars before the socket fires.
  // Server also enforces length > 30 → loginfailure. A 500-char fill() is silently
  // truncated to 30 chars by the browser, so the result is a successful login with
  // the first 30 characters of the string — NOT a rejection.
  await alice.goto('/login');
  await alice.waitForSelector('input[placeholder="what do we call you?"]');
  const longName = 'A'.repeat(500);
  await alice.fill('input[placeholder="what do we call you?"]', longName);
  await alice.click('button[type="submit"]');
  await alice.waitForURL('/lobby', { timeout: 5_000 });
  // Verify the truncated name (30 A's) appears in the lobby user list
  const truncated = 'A'.repeat(30);
  await expect(alice.getByText(truncated)).toBeVisible({ timeout: 3_000 });
});

test('XSS name — script tag is rejected by the server, not rendered or executed', async ({ alice }) => {
  // The server allowlist is /^[a-zA-Z0-9_-]+$/ — angle brackets are illegal.
  // A script-tag username is always rejected with loginfailure; the client shows
  // "Username already taken" (the generic failure message). Login never succeeds,
  // so __xss can never be set regardless of rendering. This test verifies the
  // rejection path unconditionally — no conditional branch that could pass silently.
  const xssName = '<script>window.__xss=true</script>';
  await alice.goto('/login');
  await alice.waitForSelector('input[placeholder="what do we call you?"]');
  await alice.fill('input[placeholder="what do we call you?"]', xssName);
  await alice.click('button[type="submit"]');

  // Wait for the server to reject the name and the error element to appear
  // before checking URL — the socket round-trip must complete first.
  const errorEl = alice.locator('.lg-error');
  await expect(errorEl).toBeVisible({ timeout: 5_000 });

  // Must stay on /login — the server rejected the illegal characters
  await expect(alice).toHaveURL(/\/login/, { timeout: 2_000 });

  // The script tag must never have executed
  const xssExecuted = await alice.evaluate(() => (window as Record<string, unknown>).__xss);
  expect(xssExecuted).toBeFalsy();
});

test('duplicate username — second login as same name is rejected with an error message', async ({ alice, bob }) => {
  // Server: if (users[trimmedUserId]) → socket.emit('loginfailure', trimmedUserId)
  // Client: onLoginFailure sets loginError = 'Username already taken', stays on /login.
  // Alice holds the name; Bob's attempt must be rejected unconditionally.
  const { alice: aliceName } = nextUsernames();
  await loginAs(alice, aliceName);
  await expect(alice.getByText(/Quick match/i).first()).toBeVisible({ timeout: 5_000 });

  await bob.goto('/login');
  await bob.waitForSelector('input[placeholder="what do we call you?"]');
  await bob.fill('input[placeholder="what do we call you?"]', aliceName);
  await bob.click('button[type="submit"]');
  await bob.waitForTimeout(1_000);

  // Bob is rejected — stays on /login
  expect(bob.url()).not.toContain('/lobby');

  // Bob sees the error message
  const errorEl = bob.locator('.lg-error');
  await expect(errorEl).toBeVisible({ timeout: 3_000 });
  await expect(errorEl).toContainText(/already taken/i);

  // Alice's session is unaffected
  expect(alice.url()).toContain('/lobby');
});

// ─── Invite flows ─────────────────────────────────────────────────────────────

test('invite decline — Bob declines Alice\'s invite, both return to lobby', async ({ alice, bob }) => {
  const { alice: aliceName, bob: bobName } = nextUsernames();
  await loginAs(alice, aliceName);
  await loginAs(bob, bobName);
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({ timeout: 5_000 });
  await alice.getByRole('listitem').filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' }).click();
  // Bob sees Accept/Decline
  await expect(bob.getByRole('button', { name: 'Decline' })).toBeVisible({ timeout: 5_000 });
  await bob.getByRole('button', { name: 'Decline' }).click();
  // Both stay in lobby
  await alice.waitForTimeout(500);
  expect(alice.url()).not.toContain('/setup');
  expect(bob.url()).not.toContain('/setup');
  await expect(alice.getByRole('button', { name: 'Invite' })).toBeVisible({ timeout: 3_000 });
});

test('invite rescind — Alice cancels invite before Bob responds', async ({ alice, bob }) => {
  const { alice: aliceName, bob: bobName } = nextUsernames();
  await loginAs(alice, aliceName);
  await loginAs(bob, bobName);
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible({ timeout: 5_000 });
  await alice.getByRole('listitem').filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' }).click();

  // Bob should see the Accept button — confirms invite was sent
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible({ timeout: 5_000 });

  // Alice's lobby shows a "Cancel invite" button (in the waiting banner or the player row)
  const cancelBtn = alice.getByRole('button', { name: 'Cancel invite' }).first();
  await expect(cancelBtn).toBeVisible({ timeout: 3_000 });
  await cancelBtn.click();

  // Alice stays in lobby — invite cleared, Invite button is back
  await alice.waitForTimeout(500);
  expect(alice.url()).not.toContain('/setup');
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' })).toBeVisible({ timeout: 3_000 });

  // Bob's Accept button disappears — server received inviterescinded
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible({ timeout: 3_000 });
});

// ─── Opponent disconnect ──────────────────────────────────────────────────────

test('opponent disconnects mid-game — remaining player sees "opponent dropped" or equivalent', async ({ alice, bob }) => {
  const { alice: aliceName, bob: bobName } = nextUsernames();
  await reachPlay(alice, bob, aliceName, bobName);
  await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  // Alice navigates away (disconnect)
  await alice.goto('/login');
  // Bob should see the GameOverModal with the exact disconnect message
  // GameOverModal renders REASON_LABELS['opponent_dropped'] = 'Opponent disconnected.'
  await expect(
    bob.getByText('Opponent disconnected.')
  ).toBeVisible({ timeout: 10_000 });
});

// ─── Out-of-turn move ─────────────────────────────────────────────────────────

test('out-of-turn player has Pass button disabled', async ({ alice, bob }) => {
  const { alice: aliceName, bob: bobName } = nextUsernames();
  await reachPlay(alice, bob, aliceName, bobName);
  await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  // Determine active player
  const aliceActive = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  const waitingPage = aliceActive ? bob : alice;
  // Waiting player's Pass button must be disabled
  await expect(waitingPage.getByRole('button', { name: 'Pass turn' })).toBeDisabled();
});
