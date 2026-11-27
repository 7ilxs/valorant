import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const OUT_RAW = '.qa_tmp/app_raw';
const OUT_SHEETS = '.qa_tmp/app_sheets';
fs.mkdirSync(OUT_RAW, { recursive: true });
fs.mkdirSync(OUT_SHEETS, { recursive: true });

const SCREENS_1080 = [
  'home',
  'lobby',
  'custom_lobby',
  'agent_select',
  'map_loading',
  'match_intro_vs',
  'hud_combat',
  'hud_buy_menu',
  'hud_scoreboard',
  'hud_combat_report',
  'hud_tactical_map',
  'hud_scope',
  'hud_ace_banner',
  'hud_round_won',
  'practice_drawer',
  'spectator_replay',
  'result_curtain',
  'result_mvp',
  'result_summary',
  'result_scoreboard',
  'result_timeline',
  'result_performance',
  'result_progression',
  'career',
  'agents',
  'collection',
  'store',
  'battlepass',
  'settings',
  'social',
  'sound_manager',
  'dev_preview_drawer',
];

const SCREENS_720 = [
  'lobby',
  'agent_select',
  'hud_buy_menu',
  'hud_scoreboard',
  'result_summary',
  'result_progression',
  'collection',
  'settings',
];

async function run() {
  const browser = await chromium.launch({
    executablePath: '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const layoutFindings = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('ERR_NAME_NOT_RESOLVED') && !text.includes('Failed to load resource')) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    await page.goto('http://127.0.0.1:3000/?devPreview=home&devClean=1', {
      waitUntil: 'commit',
      timeout: 60000,
    });
    await page.waitForFunction(() => typeof window.__rpSetPreviewScreen === 'function', {
      timeout: 60000,
    });
    await page.waitForTimeout(800);

    const captured1080 = [];
    for (const id of SCREENS_1080) {
      const showDrawer = id === 'dev_preview_drawer';
      const targetScreen = showDrawer ? 'home' : id;
      await page.evaluate(
        ({ s, d }) => {
          window.__rpSetPreviewScreen(s, d);
        },
        { s: targetScreen, d: showDrawer }
      );
      await page.waitForTimeout(id === 'agent_select' || id === 'collection' || id === 'store' || id === 'result_mvp' ? 950 : 420);

      // Check DOM layout health: horizontal overflow, clipped fixed overlays, zero-height visible containers
      const diag = await page.evaluate(() => {
        const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 2;
        const bodyTextLen = (document.body.innerText || '').trim().length;
        // Find visible interactive buttons/headers overlapping or clipped outside viewport
        const clipped = [];
        for (const el of document.querySelectorAll('button, h1, h2, h3')) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > window.innerWidth + 4 || r.bottom > window.innerHeight + 4 || r.left < -4 || r.top < -4) {
            // Check if inside scrollable container
            let p = el.parentElement;
            let inScroll = false;
            while (p) {
              const st = getComputedStyle(p);
              if (st.overflowY === 'auto' || st.overflowY === 'scroll' || st.overflowX === 'auto' || st.overflowX === 'scroll') {
                inScroll = true;
                break;
              }
              p = p.parentElement;
            }
            if (!inScroll) {
              clipped.push({
                tag: el.tagName,
                text: (el.textContent || '').trim().slice(0, 32),
                rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) },
              });
            }
          }
        }
        const backdropCount = Array.from(document.querySelectorAll('*')).filter((el) => {
          const st = getComputedStyle(el);
          return (st.backdropFilter && st.backdropFilter !== 'none') || (st.webkitBackdropFilter && st.webkitBackdropFilter !== 'none');
        }).length;
        return { docOverflow, bodyTextLen, clipped: clipped.slice(0, 6), backdropCount };
      });
      layoutFindings.push({ viewport: '1920x1080', screen: id, ...diag });

      const shotPath = path.join(OUT_RAW, `1080_${String(captured1080.length + 1).padStart(2, '0')}_${id}.png`);
      await page.screenshot({ path: shotPath });
      captured1080.push(shotPath);
    }

    // 1280x720 responsiveness check
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(300);
    const captured720 = [];
    for (const id of SCREENS_720) {
      await page.evaluate((s) => window.__rpSetPreviewScreen(s, false), id);
      await page.waitForTimeout(id === 'agent_select' || id === 'collection' ? 850 : 400);
      const diag = await page.evaluate(() => {
        const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 2;
        const clipped = [];
        for (const el of document.querySelectorAll('button, h1, h2, h3')) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > window.innerWidth + 4 || r.bottom > window.innerHeight + 4 || r.left < -4 || r.top < -4) {
            let p = el.parentElement;
            let inScroll = false;
            while (p) {
              const st = getComputedStyle(p);
              if (st.overflowY === 'auto' || st.overflowY === 'scroll' || st.overflowX === 'auto' || st.overflowX === 'scroll') {
                inScroll = true;
                break;
              }
              p = p.parentElement;
            }
            if (!inScroll) {
              clipped.push({
                tag: el.tagName,
                text: (el.textContent || '').trim().slice(0, 32),
                rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) },
              });
            }
          }
        }
        return { docOverflow, clipped: clipped.slice(0, 6) };
      });
      layoutFindings.push({ viewport: '1280x720', screen: id, ...diag });
      const shotPath = path.join(OUT_RAW, `720_${String(captured720.length + 1).padStart(2, '0')}_${id}.png`);
      await page.screenshot({ path: shotPath });
      captured720.push(shotPath);
    }

    // Build 2x2 montage sheets via ffmpeg
    const allShots = [...captured1080, ...captured720];
    const sheets = [];
    for (let i = 0; i < allShots.length; i += 4) {
      const group = allShots.slice(i, i + 4);
      const sheetIdx = Math.floor(i / 4) + 1;
      const outSheet = path.join(OUT_SHEETS, `sheet_${String(sheetIdx).padStart(2, '0')}.png`);
      const args = [];
      for (const p of group) args.push('-i', p);
      while (args.length < 8) args.push('-f', 'lavfi', '-i', 'color=c=black:s=960x540');
      args.push(
        '-filter_complex',
        '[0:v]scale=960:540[a];[1:v]scale=960:540[b];[2:v]scale=960:540[c];[3:v]scale=960:540[d];[a][b]hstack=inputs=2[top];[c][d]hstack=inputs=2[bot];[top][bot]vstack=inputs=2',
        '-frames:v',
        '1',
        '-y',
        outSheet
      );
      execFileSync('ffmpeg', args, { stdio: 'ignore' });
      sheets.push({ sheet: outSheet, screens: group.map((g) => path.basename(g)) });
    }

    console.log(
      JSON.stringify(
        {
          total1080: captured1080.length,
          total720: captured720.length,
          sheets,
          consoleErrorCount: consoleErrors.length,
          consoleErrors: consoleErrors.slice(0, 10),
          pageErrorCount: pageErrors.length,
          pageErrors: pageErrors.slice(0, 10),
          issues: layoutFindings.filter((f) => f.docOverflow || (f.clipped && f.clipped.length > 0) || f.backdropCount > 0),
        },
        null,
        2
      )
    );
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
