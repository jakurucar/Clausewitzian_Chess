/**
 * Route guard tests (B1).
 * Verifies that /lobby, /setup, and /play redirect unauthenticated users to /login,
 * and that authenticated users can access guarded routes without being redirected.
 */
import { expect } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── Unauthenticated redirect ─────────────────────────────────────────────────

test('B1-01: unauthenticated user navigating to /lobby is redirected to /login', async ({
  alice,
}) => {
  await alice.goto('/lobby');
  await expect(alice).toHaveURL('/login', { timeout: 5_000 });
});

test('B1-02: unauthenticated user navigating to /setup is redirected to /login', async ({
  alice,
}) => {
  await alice.goto('/setup');
  await expect(alice).toHaveURL('/login', { timeout: 5_000 });
});

test('B1-03: unauthenticated user navigating to /play is redirected to /login', async ({
  alice,
}) => {
  await alice.goto('/play');
  await expect(alice).toHaveURL('/login', { timeout: 5_000 });
});

// ─── Authenticated access ─────────────────────────────────────────────────────

test('B1-04: authenticated user navigating to /lobby stays on /lobby', async ({ alice }) => {
  await loginAs(alice);
  await expect(alice).toHaveURL('/lobby');

  // Navigate away and back — guard should not interfere with a logged-in user.
  await alice.goto('/lobby');
  await expect(alice).toHaveURL('/lobby', { timeout: 5_000 });
});

// ─── Spectator is public (no auth required) ───────────────────────────────────

test('B1-05: spectator route is accessible without login', async ({ alice }) => {
  await alice.goto('/spectator');
  // Should NOT be redirected to /login — spectator is public.
  await expect(alice).toHaveURL('/spectator', { timeout: 5_000 });
});
