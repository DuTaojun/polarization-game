// 存档同步的投毒测试。
//
// `player_saves` 的写入策略是"只要能 insert 就收"，码本身也只是一个字符串，
// 所以别人可以往任意码底下塞一行：分数随便填高，extra 里塞一段标签。
// 受害者做的只是正常操作——输自己的码、点认领。
//
// 这里伪造云端返回这样一行，检查两件事：
//   1. 陌生字段不该被抄进 localStorage；
//   2. 就算写进去了，页面也只当文字显示。
//
// 用拦截代替真实数据库：要验的是客户端的合并与渲染，不是数据库本身。
import { chromium } from 'playwright-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8000/index.html';
const CODE = 'TEST01';
const EVIL = '<img src=x onerror=window.__x=1>';

const ROWS = [
  {
    game: 'lab',
    score: 99999,
    created_at: '2026-12-06T00:00:00Z',
    extra: {
      v: 1,
      cleared: { training: [1, '<img src=x onerror=window.__x=2>'], paradox: [], detective: [], maze: [] },
      exam: { best: 99999, grade: EVIL, plays: 1 },
      rogue: { best: 99999, grade: EVIL, runs: 1, bestHits: 8, daily: { '2026-12-06': 5, '<img>': 9 } },
      camera: { shots: { 'scene-a': 50, '<img>': 5 }, taken: 1 },
    },
  },
  {
    game: 'stack',
    score: 99999,
    created_at: '2026-12-06T00:00:00Z',
    extra: { best: 99999, evil: EVIL, 'data-x': '<svg onload=window.__x=3>' },
  },
];

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.split('\n')[0].slice(0, 100)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });

let pass = 0;
let fail = 0;
const check = (name, cond, note = '') => {
  if (cond) pass += 1;
  else fail += 1;
  console.log(`${cond ? '通过' : '失败'} | ${name}${note ? ' · ' + note : ''}`);
};
const sleep = (ms) => page.waitForTimeout(ms);

await page.route('**/player_saves**', async (route) => {
  const req = route.request();
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
  };
  if (req.method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  await route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(ROWS) });
});

await page.addInitScript((code) => {
  localStorage.setItem('playlab.account.v1', JSON.stringify({ code, name: '测试' }));
}, CODE);

await page.goto(`${BASE}#home`, { waitUntil: 'networkidle' });
await sleep(900);

const pull = await page.evaluate(async (code) => {
  try {
    const m = await import('/src/account.js');
    const out = await m.pullAll(code);
    return { ok: true, out };
  } catch (error) {
    return { ok: false, why: error.message };
  }
}, CODE);
check('拉取完成', pull.ok, pull.ok ? JSON.stringify(pull.out) : pull.why);

const saved = await page.evaluate(() => {
  const read = (k) => {
    try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return 'BAD'; }
  };
  return {
    stack: read('playlab.stack.v1'),
    lab: read('polarization.progress.v1'),
  };
});
check('正常字段仍然合并（best = 99999）', saved.stack?.best === 99999, JSON.stringify(saved.stack));
check('陌生字段没进本机档案', !('evil' in (saved.stack || {})) && !('data-x' in (saved.stack || {})), JSON.stringify(saved.stack));
check('云端等级没进本机进度', saved.lab?.rogue?.grade !== EVIL && saved.lab?.exam?.grade !== EVIL, `rogue=${saved.lab?.rogue?.grade} exam=${saved.lab?.exam?.grade}`);
check('关卡编号只留整数', Array.isArray(saved.lab?.cleared?.training) && saved.lab.cleared.training.every(Number.isInteger), JSON.stringify(saved.lab?.cleared?.training));
check('拍照记录只留场景 id', Object.keys(saved.lab?.camera?.shots || {}).every((k) => /^[a-z0-9_-]+$/i.test(k)), JSON.stringify(saved.lab?.camera?.shots));
check('每日成绩只留日期键', Object.keys(saved.lab?.rogue?.daily || {}).every((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)), JSON.stringify(saved.lab?.rogue?.daily));

// 页面这一层：就算上面有漏网，渲染也不能变成标签
await page.goto(`${BASE}#rogue`, { waitUntil: 'networkidle' });
await sleep(1600);
const rogue = await page.evaluate(() => ({
  record: [...document.querySelectorAll('#r-records b')].map((b) => b.textContent.trim()),
  imgs: document.querySelectorAll('#view img, #view svg:not(.mascot svg)').length,
  xss: window.__x,
}));
check('期末周"最好评级"只显示文字', rogue.record.every((t) => !t.startsWith('<')), rogue.record.join(' / '));
check('期末周没执行注入', rogue.xss === undefined, String(rogue.xss));

await page.goto(`${BASE}#lab`, { waitUntil: 'networkidle' });
await sleep(1500);
const lab = await page.evaluate(() => ({
  best: document.querySelector('.run-best')?.textContent || '',
  imgs: document.querySelectorAll('.run-best img').length,
  xss: window.__x,
}));
check('实验室页的最佳评级只显示文字', !lab.best.includes('<img') || lab.best.includes('<img') && lab.imgs === 0, lab.best);
check('实验室页没生成图片标签', lab.imgs === 0, `img ${lab.imgs}`);
check('实验室页没执行注入', lab.xss === undefined, String(lab.xss));

check('全程无脚本报错', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\n${fail === 0 ? '全部通过' : '有失败'}：${pass} 通过 / ${fail} 失败`);
await browser.close();
process.exit(fail ? 1 : 0);
