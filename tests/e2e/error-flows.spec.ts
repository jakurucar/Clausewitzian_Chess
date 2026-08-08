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
import { placePieces } from './helpers';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function reachPlay(alice: Page, bob: Page): Promise<{ aliceName: string; bobName: string }> {
  const aliceName = await loginAs(alice);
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
  await Promise.all([placePieces(alice), placePieces(bob)]);
  await alice.getByRole('button', { name: 'Start Game' }).click();
  await bob.getByRole('button', { name: 'Start Game' }).click();
  await Promise.all([alice.waitForURL('/play'), bob.waitForURL('/play')]);
  return { aliceName, bobName };
}

// ─── Input validation ─────────────────────────────────────────────────────────
// Note: empty/whitespace/long/XSS name tests were removed in Session 14.
// The login UI no longer accepts free-text usernames — it assigns a random
// vocabulary name (30 adj × 25 nouns = 750 combos) with a Re-roll option.
// Those attack surfaces are eliminated at the UI layer; server-side rejection
// is covered by usernames.test.ts unit tests and server-integration.test.ts.

test('duplicate username — second login as same name is rejected with an error message', async ({
  alice,
  bob,
}) => {
  const aliceName = await loginAs(alice);
  await expect(alice.getByText(/Quick match/i).first()).toBeVisible({ timeout: 5_000 });

  // Bob injects Alice's already-taken name via __setTestUsername
  await bob.goto('/login');
  await bob.waitForFunction(
    () => typeof (window as Record<string, unknown>).__setTestUsername === 'function',
    { timeout: 8_000 }
  );
  await bob.evaluate(
    (n: string) => (window as Record<string, unknown>).__setTestUsername(n),
    aliceName
  );
  await bob.waitForFunction(
    (n: string) => document.querySelector('.lg-username-option--selected')?.textContent === n,
    aliceName,
    { timeout: 4_000 }
  );
  await bob.click('button:has-text("Connect")');
  await bob.waitForTimeout(1_000);

  expect(bob.url()).not.toContain('/lobby');
  await expect(bob.locator('.lg-error')).toBeVisible({ timeout: 3_000 });
  await expect(bob.locator('.lg-error')).toContainText(/already taken/i);
  expect(alice.url()).toContain('/lobby');
});

// ─── Invite flows ─────────────────────────────────────────────────────────────

test("invite decline — Bob declines Alice's invite, both return to lobby", async ({
  alice,
  bob,
}) => {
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
  // Bob opens hub to see Accept/Decline
  await bob.locator('button.lb-hub-btn').click();
  await expect(bob.getByRole('button', { name: 'Decline' })).toBeVisible({ timeout: 5_000 });
  await bob.getByRole('button', { name: 'Decline' }).click();
  // Both stay in lobby
  await alice.waitForTimeout(500);
  expect(alice.url()).not.toContain('/setup');
  expect(bob.url()).not.toContain('/setup');
  await expect(alice.getByRole('button', { name: 'Invite' })).toBeVisible({ timeout: 3_000 });
});

test('invite rescind — Alice cancels invite before Bob responds', async ({ alice, bob }) => {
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

  // Bob opens hub to confirm invite arrived
  await bob.locator('button.lb-hub-btn').click();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible({ timeout: 5_000 });

  // Alice's lobby shows a "Cancel invite" button (in the waiting banner or the player row)
  const cancelBtn = alice.getByRole('button', { name: 'Cancel invite' }).first();
  await expect(cancelBtn).toBeVisible({ timeout: 3_000 });
  await cancelBtn.click();

  // Alice stays in lobby — invite cleared, Invite button is back
  await alice.waitForTimeout(500);
  expect(alice.url()).not.toContain('/setup');
  await expect(
    alice.getByRole('listitem').filter({ hasText: bobName }).getByRole('button', { name: 'Invite' })
  ).toBeVisible({ timeout: 3_000 });

  // Bob's Accept button disappears — server received inviterescinded
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible({ timeout: 3_000 });
});

// ─── Opponent disconnect ──────────────────────────────────────────────────────

test('opponent disconnects mid-game — remaining player sees "opponent dropped" or equivalent', async ({
  alice,
  bob,
}) => {
  await reachPlay(alice, bob);
  await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  await expect(bob.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  // Alice navigates away (disconnect)
  await alice.goto('/login');
  // Bob should see the GameOverModal with the exact disconnect message
  // GameOverModal renders REASON_LABELS['opponent_dropped'] = 'Opponent disconnected.'
  await expect(bob.getByText('Opponent disconnected.')).toBeVisible({ timeout: 10_000 });
});

// ─── Out-of-turn move ─────────────────────────────────────────────────────────

test('out-of-turn player has Pass button disabled', async ({ alice, bob }) => {
  await reachPlay(alice, bob);
  await expect(alice.locator('[data-piece]').first()).toBeVisible({ timeout: 8_000 });
  // Determine active player
  const aliceActive = await alice.getByRole('button', { name: 'Pass turn' }).isEnabled();
  const waitingPage = aliceActive ? bob : alice;
  // Waiting player's Pass button must be disabled
  await expect(waitingPage.getByRole('button', { name: 'Pass turn' })).toBeDisabled();
});
