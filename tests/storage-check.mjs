import { chromium } from 'playwright-core';
const BASE = 'http://127.0.0.1:8000/index.html';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });

const cases = [
  { name: '坏 JSON + 类型错乱', setup: () => {
    const junk = {
      'playlab.stack.v1': '{bad json',
      'playlab.mole.v1': '"字符串"',
      'playlab.kid.profile.v1': 'null',
      'playlab.account.v1': '[]',
      'playlab.account.synced.v1': '3',
      'playlab.board.profile.v1': '{"class_code":123,"name":null}',
      'playlab.music.v1': '999',
      'playlab.duo.names.v1': '{}',
      'playlab.progress.v1': '[1,2,3]',
      'playlab.kid.time.v1': '"x"',
      'playlab.kid.daily.v1': '{"date":{},"done":"yes"}',
    };
    for (const [k, v] of Object.entries(junk)) localStorage.setItem(k, v);
  } },
  { name: '写入被拒（配额/隐私模式）', setup: () => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { throw new DOMException('QuotaExceededError'); };
    window.__restore = () => { Storage.prototype.setItem = orig; };
  } },
];

const routes = ['home', 'arcade', 'kids', 'board', 'account', 'duo', 'stack', 'mole', 'duel-snake', 'daily', 'report'];
for (const c of cases) {
  console.log('\n##', c.name);
  for (const r of routes) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message.split('\n')[0].slice(0, 90)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 90)); });
    await page.addInitScript(c.setup);
    await page.goto(`${BASE}#${r}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const filled = await page.evaluate(() => (document.querySelector('#view')?.innerText || '').trim().length);
    if (errs.length || filled < 60) console.log(`  ${r.padEnd(11)} 字数 ${filled}  ${errs.length ? '错误: ' + [...new Set(errs)].slice(0, 2).join(' | ') : ''}`);
    await page.close();
  }
  console.log('  完成');
}
await browser.close();
