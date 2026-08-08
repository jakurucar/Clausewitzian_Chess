import { test, expect } from './fixtures';
import { loginAndSetup } from './helpers';

test.describe('Clock forfeit (flag)', () => {
  test('white clock expires → both players see game-over modal with "Time expired."', async ({
    alice,
    bob,
  }) => {
    await loginAndSetup(alice, bob);

    // Retrieve gameId from alice's connection store (she is always the inviter,
    // pinned as white by TEST_COLOR=inviter in global-setup).
    const gameId = await alice.evaluate(() => {
      const store = (
        window as unknown as {
          __connectionStore?: { getState: () => { gameId?: string } };
        }
      ).__connectionStore;
      if (!store) throw new Error('__connectionStore not exposed — test build required');
      return store.getState().gameId ?? null;
    });
    expect(gameId, 'gameId must be set on alice after navigating to /play').toBeTruthy();

    // Activate the countdown interval on both clients. The interval guard
    // short-circuits when clockPreset is 'untimed' (the default), so we
    // inject 'bullet' before expiring the clock.
    await Promise.all([
      alice.evaluate(() => {
        const store = (
          window as unknown as {
            __gameStore?: { getState: () => { setClockPreset: (p: string) => void } };
          }
        ).__gameStore;
        if (!store) throw new Error('__gameStore not exposed — test build required');
        store.getState().setClockPreset('bullet');
      }),
      bob.evaluate(() => {
        const store = (
          window as unknown as {
            __gameStore?: { getState: () => { setClockPreset: (p: string) => void } };
          }
        ).__gameStore;
        if (!store) throw new Error('__gameStore not exposed — test build required');
        store.getState().setClockPreset('bullet');
      }),
    ]);

    // Expire white's clock on the server. This sets game.clock.white = 0 and
    // emits clockSync so both clients' displayClock.white drops to 0.
    // The server flag handler then accepts alice's flag claim (remaining ≤ 1000ms).
    const resp = await alice.request.post('/__test/clockExpire', {
      data: { gameId, color: 'white' },
    });
    expect((await resp.json()).ok, '/__test/clockExpire must succeed').toBe(true);

    // Alice's countdown interval detects displayClock.white === 0 and emits
    // socket.emit('flag', ...). The server validates and broadcasts gameover
    // with reason: 'flag'. makeOnGameOver sets gameEndReason = 'flag' and
    // gameOver = true on both clients.
    await expect(alice.locator('.mo-card')).toBeVisible({ timeout: 8_000 });
    await expect(bob.locator('.mo-card')).toBeVisible({ timeout: 8_000 });

    await expect(alice.locator('.mo-card').getByText('Time expired.')).toBeVisible();
    await expect(bob.locator('.mo-card').getByText('Time expired.')).toBeVisible();
  });
});
