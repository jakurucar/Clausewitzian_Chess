/**
 * Error state tests (C31).
 * Verifies 404 page rendering for unknown routes, and that the escape hatch
 * (back-to-lobby / back-to-login button) navigates correctly.
 */
import { expect } from '@playwright/test';
import { test, loginAs } from './fixtures';

// ─── 404 — unauthenticated ────────────────────────────────────────────────────

test('C31-01: unauthenticated user hitting unknown route sees 404 page', async ({ alice }) => {
  await alice.goto('/nonexistent-route-xyz');
  await expect(alice.locator('text=404')).toBeVisible({ timeout: 5_000 });
  await expect(alice.locator('text=Page not found')).toBeVisible({ timeout: 3_000 });
});

test('C31-02: unauthenticated 404 page has back-to-login button', async ({ alice }) => {
  await alice.goto('/nonexistent-route-xyz');
  const btn = alice.getByRole('button', { name: /back to login/i });
  await expect(btn).toBeVisible({ timeout: 5_000 });
});

test('C31-03: unauthenticated 404 back-to-login button navigates to /login', async ({ alice }) => {
  await alice.goto('/nonexistent-route-xyz');
  await alice.getByRole('button', { name: /back to login/i }).click();
  await expect(alice).toHaveURL('/login', { timeout: 5_000 });
});

// ─── 404 — authenticated ──────────────────────────────────────────────────────

test('C31-04: authenticated user hitting unknown route sees 404 page', async ({ alice }) => {
  await loginAs(alice);
  await alice.goto('/nonexistent-route-xyz');
  await expect(alice.locator('text=404')).toBeVisible({ timeout: 5_000 });
  await expect(alice.locator('text=Page not found')).toBeVisible({ timeout: 3_000 });
});

test('C31-05: authenticated 404 page has back-to-lobby button', async ({ alice }) => {
  await loginAs(alice);
  await alice.goto('/nonexistent-route-xyz');
  const btn = alice.getByRole('button', { name: /back to lobby/i });
  await expect(btn).toBeVisible({ timeout: 5_000 });
});

test('C31-06: authenticated 404 back-to-lobby button navigates to /lobby', async ({ alice }) => {
  await loginAs(alice);
  await alice.goto('/nonexistent-route-xyz');
  await alice.getByRole('button', { name: /back to lobby/i }).click();
  await expect(alice).toHaveURL('/lobby', { timeout: 5_000 });
});

// ─── Deep unknown paths ───────────────────────────────────────────────────────

test('C31-07: deeply nested unknown route also shows 404', async ({ alice }) => {
  await alice.goto('/game/abc123/spectate/extra/path');
  await expect(alice.locator('text=404')).toBeVisible({ timeout: 5_000 });
});
