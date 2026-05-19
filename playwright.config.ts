import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  globalTeardown: './tests/e2e/global-teardown.ts',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,   // two-player tests share a server — run serially
  workers: 1,             // single worker prevents cross-file username conflicts
  retries: 1,
  reporter: 'list',
  outputDir: 'test-results',

  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        screenshot: 'only-on-failure',
      },
      // Headed drag tests run only under the `headed-drag` project.
      testIgnore: ['**/drag-headed.spec.ts', '**/drag-approaches.spec.ts'],
    },
    {
      // Headed-browser project for drag-gesture testing. In headless Chromium,
      // dnd-kit's pointer events fail on capture moves (occupied-square
      // collision detection bug); in headed mode the real pointer pipeline
      // works as expected. Tests in `drag-headed.spec.ts` exercise the actual
      // drag UI rather than the `__onPieceDrop` window-hook bypass used by
      // king-capture.spec.ts.
      //
      // Requires a display server. Skipped in headless CI environments.
      //
      // Flakiness note: the app keeps `lobbyUsers` / `activeGames` in-memory
      // (see CLAUDE.md "Known Issues"); headed-mode browser context teardown
      // is slower than headless, so consecutive tests can race the previous
      // test's socket-disconnect cleanup. Bumping retries to 2 absorbs the
      // typical "lobby not ready" flake without affecting headless runs.
      name: 'headed-drag',
      retries: 2,
      use: {
        ...devices['Desktop Chrome'],
        headless: false,
        // Visible rendering is slightly slower than headless — give actions
        // a little extra headroom.
        actionTimeout: 10_000,
      },
      testMatch: ['**/drag-headed.spec.ts', '**/pgn-replay.spec.ts'],
    },
  ],
});
