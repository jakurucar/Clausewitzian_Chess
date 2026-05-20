// @ts-nocheck
const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  
  // --- lobby.html ---
  await page.goto('file:///C:/Users/jkuru/projects/clausewitzian-chess/public/mockups/lobby.html');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'C:/Users/jkuru/projects/clausewitzian-chess/public/mockups/lobby-check.png' });
  console.log('lobby screenshot taken');

  // --- game.html setup phase ---
  await page.goto('file:///C:/Users/jkuru/projects/clausewitzian-chess/public/mockups/game.html');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'C:/Users/jkuru/projects/clausewitzian-chess/public/mockups/game-setup-check.png' });
  console.log('game setup screenshot taken');

  // --- game.html play phase ---
  // Find and click play phase tab
  const allText = await page.evaluate(() => {
    const els = document.querySelectorAll('button, a, [role="tab"], li');
    return Array.from(els).map(el => el.textContent.trim()).filter(t => t.length > 0);
  });
  console.log('Clickable elements:', allText.slice(0, 20));
  
  const playBtn = page.locator('button, [role="tab"]').filter({ hasText: /play phase/i });
  const count = await playBtn.count();
  console.log('Play Phase buttons found:', count);
  
  if (count > 0) {
    await playBtn.first().click();
    await page.waitForTimeout(500);
  }
  
  await page.screenshot({ path: 'C:/Users/jkuru/projects/clausewitzian-chess/public/mockups/game-play-check.png' });
  console.log('game play screenshot taken');

  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
