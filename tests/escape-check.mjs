// 昵称来自别人：班级榜那一行是云端的，任何能填口令的人都能写进来。
// 这个测试把一条带标签的昵称喂给榜单，确认它只是文字，不会变成真的标签。
//
// 榜单用本地拦截伪造，不依赖网络：这里要验的是渲染，不是数据库。
import { chromium } from 'playwright-core';
// 默认打本地；BASE 指向线上时，同一份断言也能验线上
const BASE = process.env.BASE || 'http://127.0.0.1:8000/index.html';
const EVIL = '<img src=x onerror="window.__xss=1">';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.split('\n')[0].slice(0, 100)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });
let pass = 0;
let fail = 0;
const check = (name, cond, note = '') => { if (cond) pass += 1; else fail += 1; console.log(`${cond ? '通过' : '失败'} | ${name}${note ? ' · ' + note : ''}`); };
const sleep = (ms) => page.waitForTimeout(ms);

const rows = [
  { player: EVIL, game: 'stack', score: 9, created_at: new Date().toISOString() },
  { player: '<svg onload=window.__xss=2>', game: 'rain', score: 3, created_at: new Date().toISOString() },
];
await page.route('**/class_scores**', async (route) => {
  const req = route.request();
  if (req.method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST' } });
    return;
  }
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
});

await page.addInitScript(() => {
  localStorage.setItem('playlab.board.profile.v1', JSON.stringify({ classCode: 'x-test', player: '<b>我</b>', auto: false }));
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '<i>小</i>', avatar: 'fox' }));
  localStorage.setItem('playlab.duo.names.v1', JSON.stringify({ a: '<u>A</u>', b: '<s>B</s>' }));
});

await page.goto(`${BASE}#board`, { waitUntil: 'networkidle' });
await sleep(1800);
const board = await page.evaluate(() => ({
  names: [...document.querySelectorAll('.board-name')].map((n) => n.textContent.trim()),
  injected: document.querySelectorAll('.board-list img, .board-list svg, .board-list b').length,
  xss: window.__xss,
  meChip: document.querySelector('.board-me-copy b')?.innerHTML || '',
}));
check('恶意昵称原样当文字显示', board.names.some((n) => n.includes('<img')), board.names.slice(0, 2).join(' / '));
check('榜单里没有生成图片/图形标签', board.injected === 0, `img/svg/b ${board.injected}`);
check('没有执行注入的脚本', board.xss === undefined, String(board.xss));
check('自己的昵称也被转义', board.meChip.includes('&lt;b&gt;'), board.meChip.slice(0, 24));

await page.goto(`${BASE}#kids`, { waitUntil: 'networkidle' });
await sleep(1200);
const kid = await page.evaluate(() => ({
  who: document.querySelector('.kid-me-copy b')?.textContent || '',
  tags: document.querySelectorAll('.kid-me-copy b i').length,
}));
check('轻松区身份只显示文字', kid.tags === 0 && kid.who.includes('<i>'), kid.who);

await page.goto(`${BASE}#duel-pong`, { waitUntil: 'networkidle' });
await sleep(1500);
const duel = await page.evaluate(() => ({
  spans: [...document.querySelectorAll('.duo-player span')].map((s) => s.textContent.trim()),
  tags: document.querySelectorAll('.duo-player span u, .duo-player span s').length,
}));
check('双人页头名字只显示文字', duel.tags === 0 && duel.spans.some((s) => s.includes('<u>')), duel.spans.join(' / '));

await page.goto(`${BASE}#duo`, { waitUntil: 'networkidle' });
await sleep(1000);
const inputs = await page.evaluate(() => [...document.querySelectorAll('.duo-name-field input')].map((i) => i.value));
check('双人输入框里名字没提前解析', inputs.some((v) => v.includes('<u>')), inputs.join(' / '));

check('全程无脚本报错', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\n${fail === 0 ? '全部通过' : '有失败'}：${pass} 通过 / ${fail} 失败`);
await browser.close();
process.exit(fail ? 1 : 0);
