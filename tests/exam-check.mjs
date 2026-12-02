// 补考现场浏览器实测：真实 Chrome 里开局、逐题拖动命中、走到结算。
// 目标角度由 src/jones.js 现算，不靠页面上的提示文字。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { solveAngle } from '../src/exam-core.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = path.join(ROOT, 'screenshots');
const BASE = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/exam.json'), 'utf8'));

const CW = 900;
const CH = 340;
const SECOND_X = 560;
const BEAM_Y = 170;
const HANDLE_R = 66;

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1080, height: 1100 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

try {
  // 首页：第五张卡片与导航入口
  await page.goto(`${BASE}#home`, { waitUntil: 'networkidle' });
  await sleep(300);
  check('首页有五张模式卡片', (await page.locator('.mode-card').count()) === 5);
  check('首页出现补考现场入口', (await page.locator('.mode-card[href="#exam"]').count()) === 1);
  check('导航有补考现场', (await page.locator('.nav a[data-route="exam"]').count()) === 1);

  // 进入模式
  await page.goto(`${BASE}#exam`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#e-canvas');
  await sleep(400);

  const canvas = page.locator('#e-canvas');
  check('HUD 题干、计时、得分、连击都在',
    (await page.locator('#e-no').count()) === 1 &&
    (await page.locator('#e-timer').count()) === 1 &&
    (await page.locator('#e-score').count()) === 1 &&
    (await page.locator('#e-combo').count()) === 1);

  const box = await canvas.boundingBox();
  const px = (x) => box.x + (x / CW) * box.width;
  const py = (y) => box.y + (y / CH) * box.height;

  async function dragTo(angleDeg) {
    const rad = (angleDeg * Math.PI) / 180;
    const hx = SECOND_X + Math.cos(rad) * HANDLE_R;
    const hy = BEAM_Y - Math.sin(rad) * HANDLE_R;
    await page.mouse.move(px(SECOND_X), py(BEAM_Y));
    await page.mouse.down();
    await page.mouse.move(px(hx), py(hy), { steps: 8 });
    await page.mouse.up();
  }

  let solved = 0;
  for (let i = 0; i < config.questions.length; i += 1) {
    const question = config.questions[i];
    const firstAngle = Number(await canvas.getAttribute('data-first-angle'));
    const target = { ...question, firstAngle, target: question.target, tolerance: question.tolerance };
    const best = solveAngle(target, 720);
    const ok = best.diff <= question.tolerance;
    if (ok) solved += 1;

    await dragTo(best.angle);
    await sleep(120);
    const reading = await page.locator('#e-value').textContent();
    if (i === 0) await page.screenshot({ path: path.join(SHOTS, 'exam-play.png') });

    await sleep(question.holdMs + 600);
    const shownNo = Number(await page.locator('#e-no').textContent());
    const expectNo = Math.min(i + 2, config.questions.length);
    check(`第 ${i + 1} 题：拖到 ${best.angle.toFixed(1)}° 后读数 ${reading}，进入第 ${expectNo} 题`,
      ok && (shownNo === expectNo || i === config.questions.length - 1),
      `页面显示第 ${shownNo} 题`);
  }

  check('十道题都在容差内', solved === config.questions.length, `${solved}/${config.questions.length}`);

  await sleep(800);
  check('结算面板出现', await page.locator('#e-result').isVisible());
  const gradeKey = await page.locator('#r-key').textContent();
  const correct = await page.locator('#r-correct').textContent();
  const score = await page.locator('#r-score').textContent();
  check('十题全对评级为 S', gradeKey.trim() === 'S' && correct.trim() === '10/10',
    `${gradeKey} ${correct} 得分 ${score}`);
  check('没有错题', (await page.locator('.wrong-line').count()) === 0);

  await page.screenshot({ path: path.join(SHOTS, 'exam-result.png') });

  // 重开一局：结算面板收起，题号回到 1
  await page.locator('#e-again').click();
  await sleep(400);
  check('再来一局可以重开', !(await page.locator('#e-result').isVisible()) &&
    (await page.locator('#e-no').textContent()) === '1');

  check('全程无控制台错误', errors.length === 0, errors.join(' ; '));
} finally {
  await browser.close();
}

console.log(failed === 0 ? '\n补考现场浏览器实测全部通过。' : `\n${failed} 项失败。`);
process.exit(failed ? 1 : 0);
