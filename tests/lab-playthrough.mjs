// 游戏集通关实测：在每个模式里真的完成关卡，验证判定与切关。
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'screenshots');
const URL = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const W = 900, H = 340;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1080, height: 1000 }, deviceScaleFactor: 2 });
// 跳过整站开机动画：这一轮测的是关卡判定，不是开场
await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

// 拖动画布上某点对应的元件手柄到目标角度
async function dragHandle(canvasId, cx, cy, targetDeg) {
  const box = await page.locator(canvasId).boundingBox();
  const toPage = (ix, iy) => ({ x: box.x + (ix / W) * box.width, y: box.y + (iy / H) * box.height });
  const rad = (targetDeg * Math.PI) / 180;
  const R = 54;
  const center = toPage(cx, cy);
  const handle = toPage(cx + Math.cos(rad) * R, cy - Math.sin(rad) * R);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(handle.x, handle.y, { steps: 10 });
  await page.mouse.up();
  await sleep(250);
}

async function go(hash) {
  await page.goto(`${URL}#${hash}`, { waitUntil: 'networkidle' });
  await sleep(400);
}

const txt = async (sel) => (await page.locator(sel).textContent()).trim();

try {
  // ---- 基础训练：拖到 45° 过关 ----
  await go('training');
  await dragHandle('#t-canvas', 560, 170, 45);
  check('基础训练第一关拖到45°后读数0.25', (await txt('#t-value')) === '0.250', `读数=${await txt('#t-value')}`);
  await page.waitForSelector('#t-value');
  await sleep(1400);
  check('基础训练保持1秒后过关', (await txt('#t-status')).includes('过关') || (await txt('#t-progress')) === '2 / 3',
    `状态=${await txt('#t-status')} 进度=${await txt('#t-progress')}`);

  // ---- 解谜：选偏振片，点中间空槽，拖到45°，验证 ----
  await go('paradox');
  await page.locator('#p-palette button[data-type="polarizer"]').click();
  // 空槽在 slot1（画布 x=400, y=170），放下后拖手柄到 45°
  await dragHandle('#p-canvas', 400, 170, 45);
  await sleep(300);
  check('解谜插入元件并转到45°后有光（0.125）', parseFloat(await txt('#p-value')) >= 0.10, `读数=${await txt('#p-value')}`);
  await page.locator('#p-check').click();
  await sleep(200);
  check('解谜第一关验证成功', (await txt('#p-status')).includes('破解成功'), `状态=${await txt('#p-status')}`);
  await page.screenshot({ path: path.join(SHOTS, 'lab-paradox-solved.png') });

  // ---- 侦探：选正确答案 ----
  await go('detective');
  await page.locator('#d-choices button[data-type="quarter"]').click();
  await sleep(200);
  check('侦探第一关判断正确', (await txt('#d-hint')).includes('判断正确'), `提示=${(await txt('#d-hint')).slice(0, 20)}`);
  await page.locator('#d-next').click();
  await sleep(200);
  check('侦探切到第二案', (await txt('#d-name')).includes('第 2 案'), `标题=${await txt('#d-name')}`);

  // ---- 迷宫：第一关空手过关，再进第二关加半波片转22.5° ----
  await go('maze');
  await page.locator('#m-check').click();
  await sleep(200);
  check('迷宫第一关空手过关（两路各0.25）', (await txt('#m-status')).includes('破解成功'), `状态=${await txt('#m-status')}`);
  await page.locator('#m-next').click();
  await sleep(300);
  check('迷宫切到第二关', (await txt('#m-name')).includes('第 2 关'), `标题=${await txt('#m-name')}`);
  await page.locator('#m-palette button[data-type="half"]').click();
  await dragHandle('#m-canvas', 205, 210, 22.5);
  const up = parseFloat(await txt('#m-upper'));
  const lo = parseFloat(await txt('#m-lower'));
  check('迷宫第二关半波片22.5°后两路均衡', up >= 0.20 && lo >= 0.20, `上=${up} 下=${lo}`);
  await page.locator('#m-check').click();
  await sleep(200);
  check('迷宫第二关验证成功', (await txt('#m-status')).includes('破解成功'), `状态=${await txt('#m-status')}`);
  await page.screenshot({ path: path.join(SHOTS, 'lab-maze-solved.png') });

  check('全程无页面错误', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (error) {
  console.error('通关实测出错：', error.message);
  failed += 1;
} finally {
  await browser.close();
}

console.log('');
console.log(failed === 0 ? '游戏集通关实测全部通过。' : `有 ${failed} 项没过。`);
process.exitCode = failed === 0 ? 0 : 1;
