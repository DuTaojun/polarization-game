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
await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

try {
  // 实验室门厅：六张卡片与入口
  await page.goto(`${BASE}#lab`, { waitUntil: 'networkidle' });
  await sleep(300);
  check('实验室门厅有六张模式卡片（期末周走横幅）', (await page.locator('.mode-card').count()) === 6);
  check('门厅出现补考现场入口', (await page.locator('.mode-card[href="#exam"]').count()) === 1);
  check('导航里有偏振实验室入口', (await page.locator('.nav a[data-route="lab"]').count()) === 1);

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

  // 画布位置每帧都可能变（题面高度不同），每题重新取一次，避免用旧坐标拖到画布外
  let box = await canvas.boundingBox();
  const px = (x) => box.x + (x / CW) * box.width;
  const py = (y) => box.y + (y / CH) * box.height;

  // 从手柄位置按下，避免先点到圆心把角度瞬移到 0°；
  // 整题按住不放，保持计时才不会被一次次 pointerup 打断。
  function handlePos(angleDeg) {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: px(SECOND_X + Math.cos(rad) * HANDLE_R),
      y: py(BEAM_Y - Math.sin(rad) * HANDLE_R),
    };
  }

  async function dragBegin(angleDeg) {
    const p = handlePos(angleDeg);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
  }

  async function dragMove(angleDeg) {
    const p = handlePos(angleDeg);
    await page.mouse.move(p.x, p.y);
  }

  async function dragEnd() {
    await page.mouse.up();
  }

  check('静态题不显示漂移标记', await page.locator('#e-drift').isHidden());

  let solved = 0;
  for (let i = 0; i < config.questions.length; i += 1) {
    const question = config.questions[i];
    box = await canvas.boundingBox();
    const firstAngle = Number(await canvas.getAttribute('data-first-angle'));
    const target = { ...question, firstAngle, target: question.target, tolerance: question.tolerance };
    const best = solveAngle(target, 720);
    const ok = best.diff <= question.tolerance;
    if (ok) solved += 1;

    const drift = Number(question.drift) || 0;
    const delta = best.angle - firstAngle;
    const started = Date.now();

    await dragBegin(firstAngle + delta);

    let shownNo = i + 1;
    let reading = '';
    let guard = 0;
    // 漂移题不能一次拖到位就不管：每 70ms 按角速度修正一次，模拟"跟着转"的玩家
    while (guard < 400) {
      const elapsed = Date.now() - started;
      const want = firstAngle + delta + (drift * elapsed) / 1000;
      await dragMove(want);
      await sleep(70);
      // 先读读数再读题号：页面已经切题时，这一帧的读数属于下一题，不能记到本题头上
      const value = await page.locator('#e-value').textContent();
      const no = Number(await page.locator('#e-no').textContent());
      if (no === i + 1) reading = value;
      shownNo = no;
      if (process.env.DEBUG_EXAM && drift && guard % 12 === 0) {
        console.log(`  dbg q${i + 1} t=${elapsed} want=${want.toFixed(1)} ` +
          `shown=${await page.locator('#e-angle').textContent()} v=${value}`);
      }
      if (shownNo !== i + 1) break;
      guard += 1;
      if (elapsed > question.limitMs + 1200) break;
    }
    await dragEnd();
    await sleep(120);

    if (i === 0) await page.screenshot({ path: path.join(SHOTS, 'exam-play.png') });
    if (i === 5) {
      check('第六题出现漂移标记',
        (await page.locator('#e-drift').isVisible()) &&
        (await page.locator('#e-drift').textContent()).includes('°/s'));
      await page.screenshot({ path: path.join(SHOTS, 'exam-drift.png') });
    }

    const expectNo = Math.min(i + 2, config.questions.length);
    check(`第 ${i + 1} 题：跟到 ${best.angle.toFixed(1)}° 后读数 ${reading}，进入第 ${expectNo} 题`,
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

  if (failed) {
    // 失败时把错题明细打出来，方便定位是判定问题还是测试脚本的时序问题
    console.log('错题明细：\n' + (await page.locator('#r-wrong').textContent()).replace(/\s+/g, ' ').trim());
  }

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
