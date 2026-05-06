/**
 * Login & Lobby smoke tests.
 *
 * Covers: login flow, player list visibility, invite send/accept/deny/rescind,
 * and disconnect-clears-invite state (L-11 fix verification).
 */
import { expect } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Single-player ───────────────────────────────────────────────────────────

test('single user can log in and land on lobby', async ({ alice }) => {
  await loginAs(alice, 'AliceSolo');

  await expect(alice).toHaveURL('/lobby');
  // Lobby header shows the signed-in callsign
  await expect(alice.getByText('AliceSolo')).toBeVisible();
});

// ─── Two-player ──────────────────────────────────────────────────────────────

test('two users log in and each appears in the other\'s player list', async ({ alice, bob }) => {
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);

  // Alice should see Bob in her Players section
  await expect(alice.getByRole('listitem').filter({ hasText: 'Bob' })).toBeVisible();
  // Bob should see Alice in his Players section
  await expect(bob.getByRole('listitem').filter({ hasText: 'Alice' })).toBeVisible();
});

test('Alice can send an invite to Bob — Bob sees InviteModal', async ({ alice, bob }) => {
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);

  // Alice clicks Invite next to Bob's name
  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();

  // Alice's lobby shows "awaiting response" banner
  await expect(alice.getByText(/Awaiting response from/)).toBeVisible();

  // Bob sees the InviteModal with Alice's name and Accept/Decline buttons
  await expect(bob.getByText(/Alice.*challenged you/)).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Decline' })).toBeVisible();
});

test('Bob accepts invite — both navigate to /setup', async ({ alice, bob }) => {
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Accept' }).click();

  await Promise.all([
    alice.waitForURL('/setup'),
    bob.waitForURL('/setup'),
  ]);
});

test('Bob declines invite — Alice sees denial, invite state clears', async ({ alice, bob }) => {
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await bob.getByRole('button', { name: 'Decline' }).click();

  // Alice's "awaiting" banner should disappear
  await expect(alice.getByText(/Awaiting response from/)).not.toBeVisible();
  // Alice's Invite button for Bob should be re-enabled (invite state back to 'none')
  await expect(
    alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }),
  ).toBeEnabled();
  // Bob's modal closes
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();
});

test('Alice rescinds invite — Bob\'s modal closes and Alice\'s state clears', async ({ alice, bob }) => {
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  // Verify modal is open before rescinding
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();

  await alice.getByRole('button', { name: 'Rescind' }).click();

  // Alice's banner gone
  await expect(alice.getByText(/Awaiting response from/)).not.toBeVisible();
  // Bob's modal gone
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();
});

test('L-11: if Alice disconnects mid-invite, Bob\'s invite state clears', async ({ alice, bob }) => {
  await Promise.all([loginAs(alice, 'Alice'), loginAs(bob, 'Bob')]);

  await alice.getByRole('listitem').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Invite' }).click();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();

  // Simulate Alice dropping — close her page's connection abruptly
  await alice.evaluate(() => {
    // Access socket singleton and disconnect forcefully
    window.__socket?.disconnect?.();
  });

  // Bob's InviteModal should close — no orphaned invite state
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible({ timeout: 10_000 });
});
