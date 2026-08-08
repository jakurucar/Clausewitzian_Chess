/**
 * Login & Lobby smoke tests.
 */
import { expect } from '@playwright/test';
import { test, loginAs } from './fixtures';
import { loginAndSetup } from './helpers';

/**
 * Attempts login with a SPECIFIC name (for failure-path tests only).
 * Uses __setTestUsername hook; does NOT wait for /lobby.
 */
async function attemptLogin(page: import('@playwright/test').Page, name: string): Promise<void> {
  await page.goto('/login');
  await page.waitForFunction(
    () => typeof (window as Record<string, unknown>).__setTestUsername === 'function',
    { timeout: 8_000 }
  );
  await page.evaluate(
    (n: string) => (window as Record<string, unknown>).__setTestUsername(n),
    name
  );
  await page.waitForFunction(
    (n: string) => document.querySelector('.lg-username-option--selected')?.textContent === n,
    name,
    { timeout: 4_000 }
  );
  await page.click('button:has-text("Connect")');
}

// ─── Single-player ───────────────────────────────────────────────────────────

test('single user can log in and land on lobby', async ({ alice }) => {
  const aliceName = await loginAs(alice);
  await expect(alice).toHaveURL('/lobby');
  await expect(alice.getByText(aliceName)).toBeVisible();
});

// ─── Two-player ──────────────────────────────────────────────────────────────

test("two users log in and each appears in the other's player list", async ({ alice, bob }) => {
  const aliceName = await loginAs(alice);
  const bobName = await loginAs(bob);
  await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible();
  await expect(bob.getByRole('listitem').filter({ hasText: aliceName })).toBeVisible();
});

test('Alice can send an invite to Bob — Bob sees challenge banner', async ({ alice, bob }) => {
  const aliceName = await loginAs(alice);
  const bobName = await loginAs(bob);

  await alice
    .getByRole('listitem')
    .filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' })
    .click();
  await expect(alice.getByText(/Waiting on/)).toBeVisible();
  await expect(bob.getByText(new RegExp(aliceName + '.*challenged'))).toBeVisible({
    timeout: 5_000,
  });
  await bob.locator('button.lb-hub-btn').click();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Decline' })).toBeVisible();
});

test('Bob accepts invite — both navigate to /setup', async ({ alice, bob }) => {
  const _aliceName = await loginAs(alice);
  const bobName = await loginAs(bob);

  await alice
    .getByRole('listitem')
    .filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' })
    .click();
  await bob.locator('button.lb-hub-btn').click();
  await bob.getByRole('button', { name: 'Accept' }).click();
  await Promise.all([alice.waitForURL('/setup'), bob.waitForURL('/setup')]);
});

test('Bob declines invite — Alice sees denial, invite state clears', async ({ alice, bob }) => {
  const _aliceName = await loginAs(alice);
  const bobName = await loginAs(bob);

  await alice
    .getByRole('listitem')
    .filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' })
    .click();
  await bob.locator('button.lb-hub-btn').click();
  await bob.getByRole('button', { name: 'Decline' }).click();

  await expect(alice.getByText(/Waiting on/)).not.toBeVisible();
  await expect(
    alice.getByRole('listitem').filter({ hasText: bobName }).getByRole('button', { name: 'Invite' })
  ).toBeEnabled();
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible();
});

test("Alice rescinds invite — Bob's hub clears and Alice's state clears", async ({
  alice,
  bob,
}) => {
  const _aliceName = await loginAs(alice);
  const bobName = await loginAs(bob);

  await alice
    .getByRole('listitem')
    .filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' })
    .click();
  await bob.locator('button.lb-hub-btn').click();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();
  await alice.locator('.lb-quick').getByRole('button', { name: 'Cancel invite' }).click();

  await expect(alice.getByText(/Waiting on/)).not.toBeVisible();
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible({ timeout: 5_000 });
});

test("L-11: if Alice disconnects mid-invite, Bob's invite state clears", async ({ alice, bob }) => {
  const _aliceName = await loginAs(alice);
  const bobName = await loginAs(bob);

  await alice
    .getByRole('listitem')
    .filter({ hasText: bobName })
    .getByRole('button', { name: 'Invite' })
    .click();
  await bob.locator('button.lb-hub-btn').click();
  await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();
  await alice.close();
  await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible({ timeout: 10_000 });
});

// ─── Login validation ────────────────────────────────────────────────────────

test.describe('Login validation', () => {
  test('login page always shows a valid vocabulary username', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('.cw-card', { timeout: 8_000 });
    const name = ((await alice.locator('.lg-username-option').first().textContent()) ?? '').trim();
    expect(name).toMatch(/^[A-Z][a-zA-Z]+$/);
    expect(name.length).toBeGreaterThan(4);
  });

  test('Re-roll button assigns a different valid vocabulary username', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('.cw-card', { timeout: 8_000 });
    const name1 = ((await alice.locator('.lg-username-option').first().textContent()) ?? '').trim();
    let name2 = name1;
    for (let i = 0; i < 5 && name2 === name1; i++) {
      await alice.click('button:has-text("Re-roll")');
      await alice.waitForTimeout(100);
      name2 = ((await alice.locator('.lg-username-option').first().textContent()) ?? '').trim();
    }
    expect(name2).not.toBe(name1);
    expect(name2).toMatch(/^[A-Z][a-zA-Z]+$/);
  });

  test('duplicate username is rejected with error message', async ({ alice, bob }) => {
    const aliceName = await loginAs(alice);
    await attemptLogin(bob, aliceName);
    await expect(bob.locator('.lg-error')).toBeVisible({ timeout: 5_000 });
    await expect(bob).toHaveURL(/\/login$/);
    await expect(bob.locator('.lg-error')).toContainText(/already taken/i);
  });

  test('trimmed-collision: whitespace-padded vocab name treated as duplicate', async ({
    alice,
    bob,
  }) => {
    const aliceName = await loginAs(alice);
    await attemptLogin(bob, `  ${aliceName}  `);
    await expect(bob.locator('.lg-error')).toBeVisible({ timeout: 5_000 });
    await expect(bob).toHaveURL(/\/login$/);
  });
});

// ─── Lobby player list ───────────────────────────────────────────────────────

test.describe('Lobby player list', () => {
  test('logged-in player sees "0 others online" when alone', async ({ alice }) => {
    await loginAs(alice);
    await expect(alice.getByText(/0 others online/)).toBeVisible();
    await expect(alice.getByText(/Nobody else is here yet/)).toBeVisible();
  });

  test('player count updates from 0 → 1 when second player logs in', async ({ alice, bob }) => {
    await loginAs(alice);
    await expect(alice.getByText(/0 others online/)).toBeVisible();
    await loginAs(bob);
    await expect(alice.getByText(/1 other online/)).toBeVisible();
  });

  test('player disappears from list after logout', async ({ alice, bob }) => {
    await loginAs(alice);
    const bobName = await loginAs(bob);
    await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible();
    await bob.getByRole('button', { name: 'Sign out' }).click();
    await expect(bob).toHaveURL(/\/login$/);
    await expect(alice.getByRole('listitem').filter({ hasText: bobName })).not.toBeVisible({
      timeout: 10_000,
    });
  });

  test('player disappears from list after disconnect (browser close)', async ({ alice, bob }) => {
    await loginAs(alice);
    const bobName = await loginAs(bob);
    await expect(alice.getByRole('listitem').filter({ hasText: bobName })).toBeVisible();
    await bob.close();
    await expect(alice.getByRole('listitem').filter({ hasText: bobName })).not.toBeVisible({
      timeout: 10_000,
    });
  });

  test('Games in progress section shows empty state when no games active', async ({ alice }) => {
    await loginAs(alice);
    await expect(alice.getByText(/No games in progress/)).toBeVisible();
  });
});

// ─── Invite flow edge cases ──────────────────────────────────────────────────

test.describe('Invite flow edge cases', () => {
  test('invite-while-pending: third player invites a busy invitee', async ({
    alice,
    bob,
    browser,
  }) => {
    const carolCtx = await browser.newContext();
    const carol = await carolCtx.newPage();

    try {
      const aliceName = await loginAs(alice);
      const bobName = await loginAs(bob);
      const carolName = await loginAs(carol);

      await alice
        .getByRole('listitem')
        .filter({ hasText: bobName })
        .getByRole('button', { name: 'Invite' })
        .click();
      await expect(bob.getByText(new RegExp(aliceName + '.*challenged'))).toBeVisible({
        timeout: 5_000,
      });
      await bob.locator('button.lb-hub-btn').click();
      await expect(bob.getByText(new RegExp(aliceName)).first()).toBeVisible();

      await carol
        .getByRole('listitem')
        .filter({ hasText: bobName })
        .getByRole('button', { name: 'Invite' })
        .click();
      await expect(bob.getByText(new RegExp(carolName)).first()).toBeVisible({ timeout: 5_000 });
      await expect(alice.getByText(/Waiting on/)).toBeVisible();
    } finally {
      await carolCtx.close();
    }
  });

  test('Bob can re-invite Alice after Alice rescinds', async ({ alice, bob }) => {
    const aliceName = await loginAs(alice);
    const bobName = await loginAs(bob);

    await alice
      .getByRole('listitem')
      .filter({ hasText: bobName })
      .getByRole('button', { name: 'Invite' })
      .click();
    await bob.locator('button.lb-hub-btn').click();
    await expect(bob.getByRole('button', { name: 'Accept' })).toBeVisible();
    await alice.locator('.lb-quick').getByRole('button', { name: 'Cancel invite' }).click();
    await expect(bob.getByRole('button', { name: 'Accept' })).not.toBeVisible({ timeout: 5_000 });

    // Close Bob's hub before interacting with the player list
    await bob.locator('.mo-hub').getByRole('button', { name: 'Close' }).click();
    const bobInviteAlice = bob
      .getByRole('listitem')
      .filter({ hasText: aliceName })
      .getByRole('button', { name: 'Invite' });
    await expect(bobInviteAlice).toBeEnabled();
    await bobInviteAlice.click();
    await alice.locator('button.lb-hub-btn').click();
    await expect(alice.getByRole('button', { name: 'Accept' })).toBeVisible();
  });
});

// ─── Quick Match ─────────────────────────────────────────────────────────────

test.describe('Quick Match', () => {
  test('Quick Match button is visible in lobby', async ({ alice }) => {
    await loginAs(alice);
    await expect(alice.getByRole('button', { name: /Find a match/ })).toBeVisible();
  });

  test('two players in queue are paired and proceed to setup', async ({ alice, bob }) => {
    await loginAs(alice);
    await loginAs(bob);

    await alice.getByRole('button', { name: /Find a match/ }).click();
    await expect(alice.getByRole('button', { name: /Searching/ })).toBeVisible();
    await bob.getByRole('button', { name: /Find a match/ }).click();

    // Wait for match — hub may auto-open (quickmatch) or need manual open
    await expect(alice.locator('button.lb-hub-btn')).toBeVisible({ timeout: 5_000 });
    const hubAlreadyOpen = await alice.locator('.mo-backdrop').isVisible();
    if (!hubAlreadyOpen) await alice.locator('button.lb-hub-btn').click();
    await expect(alice.getByRole('button', { name: 'Accept' })).toBeVisible({ timeout: 5_000 });
    await alice.getByRole('button', { name: 'Accept' }).click();

    await Promise.all([
      alice.waitForURL('**/setup', { timeout: 10_000 }),
      bob.waitForURL('**/setup', { timeout: 10_000 }),
    ]);
  });

  test('player cancels quick match — Searching state clears (client-side)', async ({ alice }) => {
    await loginAs(alice);
    await alice.getByRole('button', { name: /Find a match/ }).click();
    await expect(alice.getByRole('button', { name: /Searching/ })).toBeVisible();
    await alice.locator('.lb-quick').getByRole('button', { name: 'Cancel' }).click();
    await expect(alice.getByRole('button', { name: /Find a match/ })).toBeVisible();
    await expect(alice.getByRole('button', { name: /Searching/ })).not.toBeVisible();
  });
});

// ─── C13: username picker ────────────────────────────────────────────────────

test.describe('C13: username picker', () => {
  test('both username options are visible on load', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('.cw-card', { timeout: 8_000 });
    await expect(alice.locator('.lg-username-option')).toHaveCount(2);
  });

  test('clicking option 2 selects it and Connect uses that name', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('.cw-card', { timeout: 8_000 });

    const option2 = alice.locator('.lg-username-option').nth(1);
    await option2.click();
    await expect(option2).toHaveClass(/lg-username-option--selected/);

    const name = ((await option2.textContent()) ?? '').trim();
    await alice.click('button:has-text("Connect")');
    await alice.waitForURL('**/lobby', { timeout: 8_000 });
    await expect(alice.getByText(name)).toBeVisible();
  });

  test('Re-roll replaces both names', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('.cw-card', { timeout: 8_000 });

    const options = alice.locator('.lg-username-option');
    const name1Before = ((await options.nth(0).textContent()) ?? '').trim();
    const name2Before = ((await options.nth(1).textContent()) ?? '').trim();

    let name1After = name1Before;
    let name2After = name2Before;
    for (let i = 0; i < 5 && name1After === name1Before && name2After === name2Before; i++) {
      await alice.click('button:has-text("Re-roll")');
      await alice.waitForTimeout(100);
      name1After = ((await options.nth(0).textContent()) ?? '').trim();
      name2After = ((await options.nth(1).textContent()) ?? '').trim();
    }
    expect([name1After, name2After]).not.toEqual([name1Before, name2Before]);
  });

  test('selected name is the one logged in as', async ({ alice }) => {
    await alice.goto('/login');
    await alice.waitForSelector('.cw-card', { timeout: 8_000 });

    // Select option 1 explicitly and verify it matches the logged-in name
    const option1 = alice.locator('.lg-username-option').nth(1);
    await option1.click();
    const expectedName = ((await option1.textContent()) ?? '').trim();

    await alice.click('button:has-text("Connect")');
    await alice.waitForURL('**/lobby', { timeout: 8_000 });
    await expect(alice.getByText(expectedName)).toBeVisible();
  });
});

// ─── Spectator navigation ────────────────────────────────────────────────────

test.describe('Spectator navigation', () => {
  test('Spectatable filter button navigates to /spectator', async ({ alice }) => {
    await loginAs(alice);
    await alice.getByRole('button', { name: 'Spectatable' }).click();
    await expect(alice).toHaveURL(/\/spectator/);
  });

  test('clicking an active game card navigates to /spectator?gameId=...', async ({
    alice,
    bob,
    browser,
  }) => {
    const carolCtx = await browser.newContext();
    const carol = await carolCtx.newPage();

    try {
      const aliceName = await loginAs(alice);
      const bobName = await loginAs(bob);

      await alice
        .getByRole('listitem')
        .filter({ hasText: bobName })
        .getByRole('button', { name: 'Invite' })
        .click();
      await bob.locator('button.lb-hub-btn').click();
      await bob.getByRole('button', { name: 'Accept' }).click();
      await Promise.all([alice.waitForURL('**/setup'), bob.waitForURL('**/setup')]);

      await loginAs(carol);

      const gameCard = carol.locator('.lb-game').first();
      await expect(gameCard).toBeVisible({ timeout: 8_000 });
      await expect(carol.getByText(new RegExp(aliceName))).toBeVisible();
      await expect(carol.getByText(new RegExp(bobName))).toBeVisible();

      await gameCard.click();
      await expect(carol).toHaveURL(/\/spectator\?gameId=/);
    } finally {
      await carolCtx.close();
    }
  });
});

// ─── C11 — Last game panel ────────────────────────────────────────────────────

test.describe('C11: Last game panel in lobby', () => {
  test('C11-01: last game panel appears after returning from a completed game', async ({
    alice,
    bob,
  }) => {
    await loginAndSetup(alice, bob);
    await alice.getByRole('button', { name: 'Resign' }).click();
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    await alice.getByRole('button', { name: 'Back to lobby' }).click();
    await expect(alice).toHaveURL('/lobby', { timeout: 8_000 });

    await expect(alice.locator('.lb-last-game')).toBeVisible({ timeout: 5_000 });
    await expect(alice.locator('.lb-last-game').getByText('Last game')).toBeVisible();
  });

  test('C11-02: last game panel shows opponent name and summary', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);
    const bobName = await bob.evaluate(() => {
      return (
        (
          window as unknown as { __connectionStore?: { getState: () => { playerName: string } } }
        ).__connectionStore?.getState().playerName ?? ''
      );
    });

    await alice.getByRole('button', { name: 'Resign' }).click();
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await alice.getByRole('button', { name: 'Back to lobby' }).click();
    await expect(alice).toHaveURL('/lobby', { timeout: 8_000 });

    if (bobName) {
      await expect(alice.locator('.lb-last-game__summary')).toContainText(bobName);
    } else {
      // Fallback: just check summary text has "vs" pattern
      await expect(alice.locator('.lb-last-game__summary')).toContainText('vs');
    }
  });

  test('C11-03: "View replay" summary expands to show replay viewer', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);
    await alice.getByRole('button', { name: 'Resign' }).click();
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await alice.getByRole('button', { name: 'Back to lobby' }).click();
    await expect(alice).toHaveURL('/lobby', { timeout: 8_000 });

    await alice.locator('.lb-last-game__replay summary').click();
    await expect(alice.locator('.rv-root')).toBeVisible({ timeout: 5_000 });
  });

  test('C11-04: Clear button dismisses last game panel', async ({ alice, bob }) => {
    await loginAndSetup(alice, bob);
    await alice.getByRole('button', { name: 'Resign' }).click();
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await alice.getByRole('button', { name: 'Back to lobby' }).click();
    await expect(alice).toHaveURL('/lobby', { timeout: 8_000 });
    await expect(alice.locator('.lb-last-game')).toBeVisible({ timeout: 5_000 });

    await alice.locator('.lb-last-game').getByRole('button', { name: 'Clear' }).click();
    await expect(alice.locator('.lb-last-game')).not.toBeVisible({ timeout: 3_000 });
  });
});
