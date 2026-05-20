/**
 * Login & Lobby smoke tests.
 *
 * Covers: login flow, player list visibility, invite send/accept/deny/rescind,
 * and disconnect-clears-invite state (L-11 fix verification).
 */
// @ts-nocheck

import { expect } from '@playwright/test';
import { test, loginAs } from './fixtures';

/**
 * Helper: attempts a login but does not wait for navigation.
 * Use when the login is expected to fail (so /lobby never loads).
 */
async function attemptLogin(page: import('@playwright/test').Page, name: string): Promise<void> {
  await page.goto('/login');
  await page.waitForSelector('input[placeholder="what do we call you?"]', { timeout: 8_000 });
  await page.fill('input[placeholder="what do we call you?"]', name);
  await page.click('button[type="submit"]');
}

// ─── Single-player ───────────────────────────────────────────────────────────

test('single user can log in and land on lobby', async ({ alice }) => {
  await loginAs(alice, 'AliceSolo');

  await expect(alice).toHaveURL('/lobby');
  // Lobby header shows the signed-in callsign
  await expect(alice.getByText('AliceSolo')).toBeVisible();
});

// ─── Two-player ──────────────────────────────────────────────────────────────

test('two users log in and each appears in the other\'s player list', async ({ alice, bob }) => {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  // Alice should see Bob in her Players section
  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible();
  // Bob should see Alice in his Players section
  await expect(bob.getByRole('listitem').filter({ hasText: 'Alice' })).toBeVisible();
});

test('Alice can send an invite to Bob — Bob sees InviteModal', async ({ alice, bob }) => {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  // Alice clicks Invite next to Bob's name
  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();

  // Alice's lobby shows "awaiting response" banner
  await expect(alice.getByText(/Waiting on/)).toBeVisible();

  // Bob sees the InviteModal with Alice's name and Accept/Decline buttons
  await expect(bob.getByText(/has invited you to play/)).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Decline' })).toBeVisible();
});

test('Bob accepts invite — both navigate to /setup', async ({ alice, bob }) => {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();

  await Promise.all([
    alice.waitForURL('/setup'),
    bob.waitForURL('/setup'),
  ]);
});

test('Bob declines invite — Alice sees denial, invite state clears', async ({ alice, bob }) => {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Decline' }).click();

  // Alice's "awaiting" banner should disappear
  await expect(alice.getByText(/Waiting on/)).not.toBeVisible();
  // Alice's Invite button for Bob should be re-enabled (invite state back to 'none')
  await expect(
    alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }),
  ).toBeEnabled();
  // Bob's modal closes
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();
});

test('Alice rescinds invite — Bob\'s modal closes and Alice\'s state clears', async ({ alice, bob }) => {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  // Verify modal is open before rescinding
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();

  await alice.locator('.lb-quick').getByRole('button', { name: 'Cancel invite' }).click();

  // Alice's banner gone
  await expect(alice.getByText(/Waiting on/)).not.toBeVisible();
  // Bob's modal gone
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();
});

test('L-11: if Alice disconnects mid-invite, Bob\'s invite state clears', async ({ alice, bob }) => {
  await loginAs(alice, 'Alice');
  await loginAs(bob, 'Bob');

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();

  // Close Alice's page — triggers a real socket disconnect server-side
  await alice.close();

  // Bob's InviteModal should close — no orphaned invite state
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible({ timeout: 10_000 });
});

// ─── Login validation ────────────────────────────────────────────────────────

test.describe('Login validation', () => {
  test('submit button disabled when username is empty', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('input[placeholder="what do we call you?"]');
    const submit = alice.locator('button[type="submit"]');
    await expect(submit).toBeDisabled();
  });

  test('submit button disabled when username is whitespace-only', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('input[placeholder="what do we call you?"]');
    await alice.fill('input[placeholder="what do we call you?"]', '   ');
    // Login.jsx disables submit on !username.trim()
    await expect(alice.locator('button[type="submit"]')).toBeDisabled();
  });

  test('username is trimmed when login succeeds (leading/trailing whitespace)', async ({ alice }) => {
    await loginAs(alice, '  Spaced  ');
    // doLogin trims server-side; lobby header should show the trimmed name
    await expect(alice).toHaveURL('/lobby');
    await expect(alice.getByText('Spaced', { exact: false })).toBeVisible();
    // Whitespace-prefixed name should NOT show literal leading spaces in greeting
    const greeting = await alice.locator('.lb-user strong').first().textContent();
    expect(greeting?.trim()).toBe('Spaced');
  });

  test('username input enforces maxLength=30 (long names truncated by browser)', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('input[placeholder="what do we call you?"]');
    const longName = 'A'.repeat(100);
    await alice.fill('input[placeholder="what do we call you?"]', longName);
    const value = await alice.inputValue('input[placeholder="what do we call you?"]');
    // The input has maxLength={30}, so the rendered value tops out at 30 chars
    expect(value.length).toBe(30);
    // And login should still succeed with the truncated name
    await alice.click('button[type="submit"]');
    await alice.waitForURL('**/lobby', { timeout: 8_000 });
  });

  test('special characters in username are accepted', async ({ alice }) => {
    const tricky = "Alice-O'Brien_42";
    await loginAs(alice, tricky);
    await expect(alice).toHaveURL('/lobby');
    await expect(alice.getByText(tricky)).toBeVisible();
  });

  test('duplicate username is rejected with error message', async ({ alice, bob }) => {
    await loginAs(alice, 'DupName');
    // Bob attempts the same callsign — server emits 'loginfailure'
    await attemptLogin(bob, 'DupName');
    // The page never navigates away from /login; an error banner appears
    await expect(bob).toHaveURL(/\/login$/);
    await expect(bob.getByText(/already taken/i)).toBeVisible();
    // Submit becomes enabled again so the user can pick a different name
    // (joining flag clears on loginfailure via setPlayerName(null))
  });

  test('trimmed-collision: "Name" then "  Name  " is treated as duplicate', async ({ alice, bob }) => {
    // Server trims before checking users[trimmedUserId] — so the second login collides.
    await loginAs(alice, 'TrimMe');
    await attemptLogin(bob, '  TrimMe  ');
    await expect(bob).toHaveURL(/\/login$/);
    await expect(bob.getByText(/already taken/i)).toBeVisible();
  });
});

// ─── Lobby player list ───────────────────────────────────────────────────────

test.describe('Lobby player list', () => {
  test('logged-in player sees "0 others online" when alone', async ({ alice }) => {
    await loginAs(alice, 'AliceAlone');
    await expect(alice.getByText(/0 others online/)).toBeVisible();
    // Empty state copy is visible
    await expect(alice.getByText(/Nobody else is here yet/)).toBeVisible();
  });

  test('player count updates from 0 → 1 when second player logs in', async ({ alice, bob }) => {
    await loginAs(alice, 'AliceCount');
    await expect(alice.getByText(/0 others online/)).toBeVisible();
    await loginAs(bob, 'BobCount');
    // "1 other online" — singular form
    await expect(alice.getByText(/1 other online/)).toBeVisible();
  });

  test('player disappears from list after logout', async ({ alice, bob }) => {
    await loginAs(alice, 'AliceLog');
    await loginAs(bob, 'BobLog');
    await expect(alice.getByRole('listitem').filter({ hasText: 'BobLog' })).toBeVisible();
    // Bob clicks Sign out — disconnects socket, server emits 'logout'
    await bob.getByRole('button', { name: 'Sign out' }).click();
    await expect(bob).toHaveURL(/\/login$/);
    await expect(alice.getByRole('listitem').filter({ hasText: 'BobLog' })).not.toBeVisible({ timeout: 10_000 });
  });

  test('player disappears from list after disconnect (browser close)', async ({ alice, bob }) => {
    await loginAs(alice, 'AliceDisc');
    await loginAs(bob, 'BobDisc');
    await expect(alice.getByRole('listitem').filter({ hasText: 'BobDisc' })).toBeVisible();
    await bob.close();
    await expect(alice.getByRole('listitem').filter({ hasText: 'BobDisc' })).not.toBeVisible({ timeout: 10_000 });
  });

  test('Games in progress section shows empty state when no games active', async ({ alice }) => {
    await loginAs(alice, 'AliceEmpty');
    await expect(alice.getByText(/No games in progress/)).toBeVisible();
  });
});

// ─── Invite flow edge cases ──────────────────────────────────────────────────

test.describe('Invite flow edge cases', () => {
  test('invite-while-pending: third player invites a busy invitee', async ({ alice, bob, browser }) => {
    // Alice and Bob have an outstanding invite; Carol joins and tries to invite Bob too.
    const carolCtx = await browser.newContext();
    const carol = await carolCtx.newPage();

    try {
      await loginAs(alice, 'AliceX');
      await loginAs(bob, 'BobX');
      await loginAs(carol, 'CarolX');

      // Alice invites Bob — Bob sees the modal
      await alice.getByRole('listitem').filter({ hasText: 'BobX' }).getByRole('button', { name: 'Invite' }).click();
      await expect(bob.getByText(/AliceX/).first()).toBeVisible();
      await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();

      // Carol invites Bob — server overwrites pendingInvites[Bob] from Alice to Carol
      // and emits invitereceived(Carol) to Bob. Bob's modal updates to show Carol's name.
      await carol.getByRole('listitem').filter({ hasText: 'BobX' }).getByRole('button', { name: 'Invite' }).click();

      // Bob's modal text shows Carol now (the inviter shown is whichever invitereceived arrived last)
      await expect(bob.getByText(/CarolX/).first()).toBeVisible({ timeout: 5_000 });

      // Document: Alice is NOT notified that her invite was displaced (known gap ADV-A5).
      // Alice's "Waiting on" banner still shows — the test asserts current observed behavior.
      await expect(alice.getByText(/Waiting on/)).toBeVisible();
    } finally {
      await carolCtx.close();
    }
  });

  test('Bob can re-invite Alice after Alice rescinds', async ({ alice, bob }) => {
    await loginAs(alice, 'AliceReinv');
    await loginAs(bob, 'BobReinv');

    // Alice invites Bob, then rescinds
    await alice.getByRole('listitem').filter({ hasText: 'BobReinv' }).getByRole('button', { name: 'Invite' }).click();
    await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();
    await alice.locator('.lb-quick').getByRole('button', { name: 'Cancel invite' }).click();
    await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();

    // Bob's invite button for Alice should be re-enabled
    const bobInviteAlice = bob.getByRole('listitem').filter({ hasText: 'AliceReinv' }).getByRole('button', { name: 'Invite' });
    await expect(bobInviteAlice).toBeEnabled();
    await bobInviteAlice.click();
    await expect(alice.getByRole('button', { name: 'Accept' })).toBeVisible();
  });
});

// ─── Quick Match ─────────────────────────────────────────────────────────────

test.describe('Quick Match', () => {
  test('Quick Match button is visible in lobby', async ({ alice }) => {
    await loginAs(alice, 'AliceQM');
    await expect(alice.getByRole('button', { name: /Find a match/ })).toBeVisible();
  });

  test('two players in queue are paired and proceed to setup', async ({ alice, bob }) => {
    await loginAs(alice, 'AliceQM2');
    await loginAs(bob, 'BobQM2');

    // Alice clicks Find a match — gets queued
    await alice.getByRole('button', { name: /Find a match/ }).click();
    await expect(alice.getByRole('button', { name: /Searching/ })).toBeVisible();

    // Bob clicks Find a match — server finds Alice in queue and emits 'invitereceived'
    // to the QUEUED player (Alice), naming the new arrival (Bob) as the inviter.
    // See app.js quickmatch handler: pendingInvites[matched]=userId; matchedSocket.emit('invitereceived', userId).
    await bob.getByRole('button', { name: /Find a match/ }).click();

    // Alice sees the invite modal naming BobQM2; she accepts.
    await expect(alice.getByRole('button', { name: 'Accept' })).toBeVisible({ timeout: 5_000 });
    await alice.getByRole('button', { name: 'Accept' }).click();

    // Both navigate to /setup
    await Promise.all([
      alice.waitForURL('**/setup', { timeout: 10_000 }),
      bob.waitForURL('**/setup', { timeout: 10_000 }),
    ]);
  });

  test('player cancels quick match — Searching state clears (client-side)', async ({ alice }) => {
    await loginAs(alice, 'AliceCancel');
    await alice.getByRole('button', { name: /Find a match/ }).click();
    await expect(alice.getByRole('button', { name: /Searching/ })).toBeVisible();

    // Cancel button is rendered next to "Searching…" — there are multiple ghost buttons
    // on the page (theme toggle, Sign out), so scope to the quick-match card.
    await alice.locator('.lb-quick').getByRole('button', { name: 'Cancel' }).click();
    await expect(alice.getByRole('button', { name: /Find a match/ })).toBeVisible();
    await expect(alice.getByRole('button', { name: /Searching/ })).not.toBeVisible();
    // Note: no server-side cancel handler — server only clears queue on disconnect/tolobby.
    // Test documents the client-side UX (see Lobby.jsx cancelQuickMatch comment).
  });
});

// ─── Spectator navigation ────────────────────────────────────────────────────

test.describe('Spectator navigation', () => {
  test('Spectatable filter button navigates to /spectator', async ({ alice }) => {
    await loginAs(alice, 'AliceSpec');
    await alice.getByRole('button', { name: 'Spectatable' }).click();
    await expect(alice).toHaveURL(/\/spectator/);
  });

  test('clicking an active game card navigates to /spectator?gameId=...', async ({ alice, bob, browser }) => {
    // Need a third user (Carol) to observe — Alice & Bob create the game
    const carolCtx = await browser.newContext();
    const carol = await carolCtx.newPage();

    try {
      await loginAs(alice, 'AliceGameC');
      await loginAs(bob, 'BobGameC');

      // Start a game so the Lobby sidebar populates for Carol
      await alice.getByRole('listitem').filter({ hasText: 'BobGameC' }).getByRole('button', { name: 'Invite' }).click();
      await bob.getByRole('button', { name: 'Accept' }).click();
      await Promise.all([
        alice.waitForURL('**/setup'),
        bob.waitForURL('**/setup'),
      ]);

      // Carol logs in AFTER the game starts — emitLoginAndJoinLobby pushes existing
      // activeGames via 'gameadd', so Carol's sidebar should show the in-progress game.
      await loginAs(carol, 'CarolGameC');

      const gameCard = carol.locator('.lb-game').first();
      await expect(gameCard).toBeVisible({ timeout: 8_000 });
      await expect(carol.getByText(/AliceGameC/)).toBeVisible();
      await expect(carol.getByText(/BobGameC/)).toBeVisible();

      // Click the card → spectator route with gameId query param
      await gameCard.click();
      await expect(carol).toHaveURL(/\/spectator\?gameId=/);
    } finally {
      await carolCtx.close();
    }
  });
});
