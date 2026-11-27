import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/share/bun-global/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:3000';
const CHROME = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

function launchBrowser() {
  return chromium.launch({
    executablePath: CHROME,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });
}

async function seedIdentity(page, name = 'QATester', tag = '1001') {
  await page.addInitScript(({ n, t }) => {
    try {
      localStorage.setItem('rp_social_user_id_v1', 'qa-local-user-' + t);
      localStorage.setItem('rp_social_player_name_v1', n);
      localStorage.setItem('rp_social_user_tag_v1', t);
      localStorage.setItem('rp_social_profile_setup_done_v1', '1');
      localStorage.setItem('rp_tutorial_seen', '1');
    } catch {}
  }, { n: name, t: tag });
}

async function dismissSplashIfPresent(page) {
  const skipBtn = page.locator('button:has-text("SKIP"), button:has-text("スキップ")').first();
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click().catch(() => {});
  }
}

async function testMatchFlows(browser) {
  console.log('\n=== MATCH START FLOWS END-TO-END ===');
  const flowReport = [];

  // Flow A: Custom Match -> LobbyOverlay -> スタート (START) -> AgentSelect -> ロックイン -> In-Match
  {
    const t0 = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await seedIdentity(page, 'CustomHost', '2001');
    await page.goto(BASE_URL, { waitUntil: 'commit', timeout: 60000 });
    await page.locator('button:has-text("PLAY"), button:has-text("プレイロビー")').first().waitFor({ state: 'visible', timeout: 45000 });
    await dismissSplashIfPresent(page);
    await page.waitForTimeout(400);

    const playNav = page.locator('button:has-text("PLAY")').first();
    if (await playNav.isVisible().catch(() => false)) await playNav.click();
    await page.locator('text=カスタムマッチ').first().click();
    await page.locator('button:has-text("新規カスタム作成")').click();

    await page.locator('text=/CUSTOM GAME ·/').waitFor({ state: 'visible', timeout: 20000 });
    const lobbyMs = Date.now() - t0;

    await page.locator('button:has-text("スタート (START)")').click();
    await page.locator('text=AGENT SELECT').waitFor({ state: 'visible', timeout: 20000 });
    const agentSelectMs = Date.now() - t0;

    await page.locator('button:has-text("ロックイン")').click();
    await page.waitForFunction(() => {
      const txt = document.body.innerText || '';
      return txt.includes('スキップして試合へ') || txt.includes('[Enter] チャット') || txt.includes('購入フェーズ') || txt.includes('MATCH INTRODUCTION');
    }, { timeout: 25000 });
    const skipIntro = page.locator('button:has-text("スキップして試合へ")');
    if (await skipIntro.isVisible().catch(() => false)) {
      await skipIntro.click().catch(() => {});
    }
    const canvasInfo = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return { canvasCount: document.querySelectorAll('canvas').length, w: c?.width, h: c?.height };
    });
    flowReport.push({
      flow: 'A_CustomCreate_Start_AgentLock_Match',
      ok: canvasInfo.canvasCount >= 1,
      lobbyMs,
      agentSelectMs,
      totalMs: Date.now() - t0,
      canvasInfo,
      errors,
    });
    await ctx.close();
  }

  // Flow B: Offline Solo (AI) -> AgentSelect -> Lock In -> Match
  {
    const t0 = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await seedIdentity(page, 'SoloPlayer', '2002');
    await page.goto(BASE_URL, { waitUntil: 'commit', timeout: 60000 });
    await page.locator('button:has-text("PLAY"), button:has-text("プレイロビー")').first().waitFor({ state: 'visible', timeout: 45000 });
    await dismissSplashIfPresent(page);
    await page.waitForTimeout(400);
    const playNav = page.locator('button:has-text("PLAY")').first();
    if (await playNav.isVisible().catch(() => false)) await playNav.click();
    await page.locator('button:has-text("オフライン即戦 (AI)")').click();
    await page.locator('text=AGENT SELECT').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('button:has-text("ロックイン")').click();
    await page.waitForFunction(() => {
      const txt = document.body.innerText || '';
      return txt.includes('スキップして試合へ') || txt.includes('[Enter] チャット');
    }, { timeout: 25000 });
    flowReport.push({
      flow: 'B_OfflineSolo_AgentLock_Match',
      ok: true,
      totalMs: Date.now() - t0,
      errors,
    });
    await ctx.close();
  }

  // Flow C: Invalid Room Code Join -> Clean error without hanging
  {
    const t0 = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await seedIdentity(page, 'JoinErrQA', '2003');
    await page.goto(BASE_URL, { waitUntil: 'commit', timeout: 60000 });
    await page.locator('button:has-text("PLAY"), button:has-text("プレイロビー")').first().waitFor({ state: 'visible', timeout: 45000 });
    await dismissSplashIfPresent(page);
    await page.waitForTimeout(400);
    const playNav = page.locator('button:has-text("PLAY")').first();
    if (await playNav.isVisible().catch(() => false)) await playNav.click();
    await page.locator('text=カスタムマッチ').first().click();
    const codeInput = page.locator('input[placeholder*="ルーム"], input[placeholder*="VAL"]').first();
    await codeInput.fill('INVALID999');
    await page.locator('button:has-text("コードで参加")').click();
    await page.waitForFunction(() => {
      const txt = document.body.innerText || '';
      return !txt.includes('に接続中...') && (txt.includes('見つかりません') || txt.includes('エラー') || txt.includes('接続できません') || txt.includes('コードで参加'));
    }, { timeout: 15000 });
    const settledText = await page.evaluate(() => {
      const hasConnecting = (document.body.innerText || '').includes('に接続中...');
      return { stuckConnecting: hasConnecting };
    });
    flowReport.push({
      flow: 'C_InvalidRoomJoin_CleanError',
      ok: !settledText.stuckConnecting,
      totalMs: Date.now() - t0,
      ...settledText,
    });
    await ctx.close();
  }

  // Flow D: START (自動マッチ) -> BOTで埋める -> MatchFound -> AgentSelect -> ロックイン
  {
    const t0 = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await seedIdentity(page, 'AutoMatchQA', '2004');
    await page.goto(BASE_URL, { waitUntil: 'commit', timeout: 60000 });
    await page.locator('button:has-text("PLAY"), button:has-text("プレイロビー")').first().waitFor({ state: 'visible', timeout: 45000 });
    await dismissSplashIfPresent(page);
    await page.waitForTimeout(400);
    const playNav = page.locator('button:has-text("PLAY")').first();
    if (await playNav.isVisible().catch(() => false)) await playNav.click();
    await page.locator('button:has-text("START (自動マッチ)")').click();
    await page.locator('button:has-text("BOTで埋める")').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('button:has-text("BOTで埋める")').click();
    await page.locator('text=AGENT SELECT').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('button:has-text("ロックイン")').click();
    await page.waitForFunction(() => {
      const txt = document.body.innerText || '';
      return txt.includes('スキップして試合へ') || txt.includes('[Enter] チャット');
    }, { timeout: 25000 });
    flowReport.push({
      flow: 'D_AutoMatch_BotFill_AgentLock_Match',
      ok: true,
      totalMs: Date.now() - t0,
      errors,
    });
    await ctx.close();
  }

  console.log('Match Flow Report:', JSON.stringify(flowReport, null, 2));
}

const browser = await launchBrowser();
try {
  await testMatchFlows(browser);
} finally {
  await browser.close();
}
