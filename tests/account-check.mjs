// 存档码的端到端实测：真的去云端建号、传分、换一台"干净设备"认领回来。
//
// 测的是"换设备能不能找回成绩"这件事本身，所以第二个浏览器上下文必须完全不共享
// localStorage —— 同一个 context 开新 page 是共享的，测不出问题。

import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8000/index.html';
const SHOTS = path.resolve('screenshots');
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0;
let fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass += 1; console.log(`  ok   ${name}${detail ? `  (${detail})` : ''}`); }
  else { fail += 1; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ''}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
};

// A：这台设备，有一条叠塔 7 层要存档
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const a = await ctxA.newPage();
watch(a);
await a.addInitScript(() => {
  localStorage.setItem('playlab.stack.v1', JSON.stringify({ best: 7 }));
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', animal: 'fox' }));
});
await a.goto(`${BASE}#account`, { waitUntil: 'networkidle' });
await sleep(600);

console.log('\n— 没有账号时的页面 —');
check('存档页打开是大标题', (await a.locator('.acct-hero h1').count()) === 1);
check('两张卡：领码 / 认领', (await a.locator('.acct-grid .acct-card').count()) === 2);
check('昵称预填了轻松区的名字', (await a.inputValue('#acct-name')) === '小满');

console.log('\n— 领一个码 —');
await a.click('#acct-claim');
await a.waitForSelector('#acct-code', { timeout: 15000 });
const codeText = (await a.textContent('#acct-code')).trim();
const code = codeText.replace(/[^A-Z0-9]/g, '');
check('领到了六位码', code.length === 6, codeText);
check('码只含去混淆字符（无 0O1I）', /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code));
check('页面变成已存档状态', (await a.locator('#acct-sync').count()) === 1);
check('本机 7 层写进了纪录清单', (await a.textContent('.acct-list li.has b')).includes('7'));

const cloudRow = await a.evaluate(async (c) => {
  const mod = await import('/src/cloud.js');
  const client = mod.cloud();
  const { data, error } = await client.database
    .from('player_saves').select('game, score, extra').eq('code', c).eq('game', 'stack');
  return { error: error ? error.message : null, rows: data };
}, code);
check('云端收下了这条成绩', !cloudRow.error && Array.isArray(cloudRow.rows) && cloudRow.rows.length > 0,
  cloudRow.error || `score ${cloudRow.rows?.[0]?.score}`);

// B：另一台设备，浏览器上下文全新，什么存档都没有
const ctxB = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const b = await ctxB.newPage();
watch(b);
await b.goto(`${BASE}#account`, { waitUntil: 'networkidle' });
await sleep(400);

console.log('\n— 换一台干净设备认领 —');
check('新设备上确实没有叠塔纪录', (await b.evaluate(() => localStorage.getItem('playlab.stack.v1'))) === null);
await b.fill('#acct-code-input', code);
await b.click('#acct-adopt');
await b.waitForSelector('#acct-code', { timeout: 15000 });
await sleep(600);
const restored = await b.evaluate(() => JSON.parse(localStorage.getItem('playlab.stack.v1') || 'null'));
check('叠塔纪录跟着码回来了', restored?.best === 7, JSON.stringify(restored));
check('认领后昵称也回来了', (await b.textContent('.acct-sub')).includes('小满'));

console.log('\n— 两边分数不一样时取更好的，不会覆盖 —');
await b.evaluate(() => localStorage.setItem('playlab.stack.v1', JSON.stringify({ best: 9 })));
await b.evaluate(() => import('/src/account.js').then((m) => m.claim ? null : null));
await b.click('#acct-sync');                       // 把 9 传上去
await sleep(1500);
const afterPush = await b.evaluate(async (c) => {
  const mod = await import('/src/cloud.js');
  const client = mod.cloud();
  const { data } = await client.database
    .from('player_saves').select('game, score').eq('code', c).eq('game', 'stack');
  return data.map((r) => r.score);
}, code);
check('更高的分单独追加了一行（旧行没被改）', afterPush.includes(9) && afterPush.includes(7), afterPush.join(' / '));

// 再回到 A 认一遍：A 本机是 7，云端最新是 9，应该升到 9
await a.click('#acct-signout');
await a.waitForSelector('#acct-adopt', { timeout: 8000 });
await a.fill('#acct-code-input', code);
await a.click('#acct-adopt');
await a.waitForSelector('#acct-code', { timeout: 15000 });
await sleep(600);
const raised = await a.evaluate(() => JSON.parse(localStorage.getItem('playlab.stack.v1') || 'null'));
check('本机低分被云端高分抬上去', raised?.best === 9, JSON.stringify(raised));

console.log('\n— 输错码不会乱写 —');
const ctxC = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const m = await ctxC.newPage();
watch(m);
await m.goto(`${BASE}#account`, { waitUntil: 'networkidle' });
await m.fill('#acct-code-input', 'ZZZZZZ');
await m.click('#acct-adopt');
await m.waitForFunction(() => {
  const el = document.getElementById('acct-status2');
  return el && !el.hidden && el.getAttribute('data-tone') === 'warn';
}, { timeout: 15000 });
check('提示没有这个码', (await m.textContent('#acct-status2')).includes('没有这个存档码'));
check('输错时没有写成账号', (await m.evaluate(() => localStorage.getItem('playlab.account.v1'))) === null);

console.log('\n— 手机端 —');
const mobile = await m.evaluate(() => ({
  overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
  input: document.getElementById('acct-code-input').getBoundingClientRect().width,
}));
check('手机上没有横向溢出', mobile.overflow === false, `输入框 ${Math.round(mobile.input)}px`);
await m.screenshot({ path: path.join(SHOTS, 'v12-account-mobile.png'), fullPage: false });
await a.screenshot({ path: path.join(SHOTS, 'v12-account.png'), fullPage: false });

check('全程零脚本报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
console.log(`\n${fail === 0 ? '全部通过' : '有失败项'}：${pass} 通过 / ${fail} 失败`);
console.log(`测试码 ${code}（清理用）`);
process.exit(fail === 0 ? 0 : 1);
