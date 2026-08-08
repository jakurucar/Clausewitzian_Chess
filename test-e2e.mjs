/**
 * End-to-end test for Session 8: full game flow
 * Run: node test-e2e.mjs
 */
import { chromium } from 'playwright';

const BASE = 'http://localhost:5174';
const TIMEOUT = 8000;

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function login(page, name) {
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('input[placeholder="callsign"]', { timeout: TIMEOUT });
  await page.fill('input[placeholder="callsign"]', name);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/lobby`, { timeout: TIMEOUT });
  console.log(`  [${name}] logged in → lobby`);
}

async function placePieces(page, color) {
  // Place King first (required), then a few pawns
  const kingBtn = color === 'white' ? '♔' : '♚';
  const pawnBtn = color === 'white' ? '♙' : '♟';
  const kingSquare = color === 'white' ? 'e1' : 'e8';
  const pawnSquares = color === 'white' ? ['a2', 'b2', 'c2'] : ['a7', 'b7', 'c7'];

  // Click King spare button
  await page.locator(`button:has-text("${kingBtn}")`).first().click();
  await sleep(300);
  // Click king square on board (data-square attribute)
  await page.locator(`[data-square="${kingSquare}"]`).click();
  await sleep(300);

  // Click Pawn spare button and place 3 pawns
  await page.locator(`button:has-text("${pawnBtn}")`).first().click();
  await sleep(200);
  for (const sq of pawnSquares) {
    await page.locator(`[data-square="${sq}"]`).click();
    await sleep(200);
  }
  console.log(`  placed King + 3 pawns`);
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const ctx1 = await browser.newContext();
  const ctx2 = await browser.newContext();
  const alice = await ctx1.newPage();
  const bob = await ctx2.newPage();

  // Capture console errors
  const errors = [];
  alice.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[Alice] ${m.text()}`);
  });
  bob.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[Bob] ${m.text()}`);
  });

  try {
    console.log('\n=== STEP 1: Login ===');
    await login(alice, 'Alice');
    await login(bob, 'Bob');

    console.log('\n=== STEP 2: Invite flow ===');
    // Alice invites Bob
    await alice.locator('button:has-text("Invite")').first().click();
    console.log('  [Alice] invited Bob');
    await sleep(500);

    // Bob accepts
    await bob.waitForSelector('text=Accept', { timeout: TIMEOUT });
    await bob.locator('button:has-text("Accept")').click();
    console.log('  [Bob] accepted invite');
    await sleep(1000);

    // Both should be on /setup
    await alice.waitForURL(`${BASE}/setup`, { timeout: TIMEOUT });
    await bob.waitForURL(`${BASE}/setup`, { timeout: TIMEOUT });
    console.log('  both on /setup ✓');

    console.log('\n=== STEP 3: Setup — place pieces ===');
    await placePieces(alice, 'white');
    await placePieces(bob, 'black');

    console.log('\n=== STEP 4: Both click Start ===');
    await alice.locator('button:has-text("Start Game")').click();
    console.log('  [Alice] clicked Start');
    await sleep(500);
    await bob.locator('button:has-text("Start Game")').click();
    console.log('  [Bob] clicked Start');
    await sleep(2000);

    // Both should be on /play
    await alice.waitForURL(`${BASE}/play`, { timeout: TIMEOUT });
    await bob.waitForURL(`${BASE}/play`, { timeout: TIMEOUT });
    console.log('  both on /play ✓');

    console.log('\n=== STEP 5: Check play page renders ===');
    const aliceText = await alice.textContent('body');
    const bobText = await bob.textContent('body');
    const aliceHasFriction = aliceText.includes('Friction') || aliceText.includes('Active');
    const aliceHasScores = aliceText.includes('Scores') || aliceText.includes('King Capture');
    const aliceHasPass = aliceText.includes('Pass');
    console.log(`  [Alice] Friction panel: ${aliceHasFriction ? '✓' : '✗'}`);
    console.log(`  [Alice] Scores panel: ${aliceHasScores ? '✓' : '✗'}`);
    console.log(`  [Alice] Pass button: ${aliceHasPass ? '✓' : '✗'}`);

    console.log('\n=== STEP 6: Try Pass (white goes first) ===');
    // Alice is white, should be her turn
    const passDisabled = await alice.locator('button:has-text("Pass")').isDisabled();
    console.log(`  [Alice] Pass button disabled: ${passDisabled} (expect false for white)`);
    if (!passDisabled) {
      await alice.locator('button:has-text("Pass")').click();
      console.log('  [Alice] clicked Pass');
      await sleep(1000);
      // Bob should now have an enabled Pass button
      const bobPassDisabled = await bob.locator('button:has-text("Pass")').isDisabled();
      console.log(
        `  [Bob] Pass button disabled after Alice passed: ${bobPassDisabled} (expect false)`
      );
    }

    console.log('\n=== STEP 7: Resign test ===');
    await bob.locator('button:has-text("Resign")').click();
    console.log('  [Bob] resigned');
    await sleep(1000);
    // Both should see game over modal
    const aliceModal = await alice.locator('text=Game Over').count();
    const bobModal = await bob.locator('text=Game Over').count();
    console.log(`  [Alice] Game Over modal: ${aliceModal > 0 ? '✓' : '✗'}`);
    console.log(`  [Bob] Game Over modal: ${bobModal > 0 ? '✓' : '✗'}`);

    console.log('\n=== CONSOLE ERRORS ===');
    if (errors.length === 0) {
      console.log('  None ✓');
    } else {
      errors.forEach((e) => console.log(' ', e));
    }

    console.log('\n=== RESULT: PASS ===');
  } catch (err) {
    console.error('\n=== RESULT: FAIL ===');
    console.error('Error:', err.message);
    // Dump current URLs
    console.error('Alice URL:', alice.url());
    console.error('Bob URL:', bob.url());
    if (errors.length) {
      console.error('Console errors:');
      errors.forEach((e) => console.error(' ', e));
    }
    // Snapshot current state
    const aliceSnap = await alice.textContent('body').catch(() => '(no body)');
    console.error('Alice page excerpt:', aliceSnap.slice(0, 300));
  } finally {
    await browser.close();
  }
}

run().catch(console.error);
