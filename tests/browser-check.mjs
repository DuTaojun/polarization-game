// 用真实浏览器操作游戏并截图，验证三关是否真的能玩。
// 复用系统 Chrome，不下载浏览器：node tests/browser-check.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'screenshots');
const URL = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// Canvas 内部坐标，和 src/training.js / render.js 保持一致
const W = 900, H = 340;
const FIRST_X = 260, SECOND_X = 560, BEAM_Y = 170, HANDLE_R = 66;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function dragToAngle(page, cx, targetDeg) {
  const box = await page.locator('#t-canvas').boundingBox();
  const toPage = (ix, iy) => ({
    x: box.x + (ix / W) * box.width,
    y: box.y + (iy / H) * box.height,
  });
  const rad = (targetDeg * Math.PI) / 180;
  const center = toPage(cx, BEAM_Y);
  const handle = toPage(cx + Math.cos(rad) * HANDLE_R, BEAM_Y - Math.sin(rad) * HANDLE_R);

  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(handle.x, handle.y, { steps: 12 });
  await page.mouse.up();
}

async function readout(page) {
  return page.evaluate(() => ({
    intensity: document.querySelector('#t-value').textContent,
    target: document.querySelector('#t-target').textContent,
    status: document.querySelector('#t-status').textContent,
    progress: document.querySelector('#t-progress').textContent,
  }));
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 950 }, deviceScaleFactor: 2 });
await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));

let failed = 0;
try {
  // 站点现在默认落在大厅，这个脚本测的是基础训练三关
  await page.goto(`${URL}#training`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#t-value');
  await sleep(300);

  const initial = await readout(page);
  console.log('初始画面：', JSON.stringify(initial));

  // 三关：目标亮度对应的第二片角度（第一关/二关第一片固定 0°，三关第一片 30°）
  const levels = [
    { name: 'level1', second: 45, want: '0.250' },
    { name: 'level2', second: 60, want: '0.125' },
    { name: 'level3', second: 101.565, want: '0.050' },
  ];

  for (const [i, lv] of levels.entries()) {
    // 第三关第一片可转，但保持初始 30° 即可，只转第二片
    await dragToAngle(page, SECOND_X, lv.second);
    await sleep(250);

    const playing = await readout(page);
    console.log(`${lv.name} 拖动后：`, JSON.stringify(playing));
    await page.screenshot({ path: path.join(SHOTS, `game-${lv.name}.png`) });

    const hit = Math.abs(parseFloat(playing.intensity) - parseFloat(lv.want)) < 0.02;
    if (!hit) {
      console.log(`失败 | ${lv.name} 亮度 ${playing.intensity}，期望 ${lv.want}`);
      failed += 1;
    }

    // 保持 1 秒过关，再等自动切关
    await sleep(1200);
    const after = await readout(page);
    console.log(`${lv.name} 保持后：`, JSON.stringify(after));

    if (i < levels.length - 1) {
      await sleep(1500); // 等待切到下一关
      const next = await readout(page);
      console.log(`切关后：`, JSON.stringify(next));
      if (next.progress !== `${i + 2} / 3`) {
        console.log(`失败 | 没有切到第 ${i + 2} 关，实际 ${next.progress}`);
        failed += 1;
      }
    }
  }

  await sleep(2800); // 第三关过关后还有 1.3 秒的切换时间，留够再接结算
  const final = await readout(page);
  console.log('最终：', JSON.stringify(final));
  await page.screenshot({ path: path.join(SHOTS, 'game-all-done.png') });

  if (final.status !== '全部通关。') {
    console.log(`失败 | 最终状态是「${final.status}」，期望「全部通关。」`);
    failed += 1;
  }
} catch (error) {
  console.error('浏览器验证出错：', error.message);
  failed += 1;
} finally {
  await browser.close();
}

console.log('');
console.log(failed === 0 ? '浏览器实测全部通过，截图已存入 screenshots/。' : `有 ${failed} 项没过。`);
process.exitCode = failed === 0 ? 0 : 1;
