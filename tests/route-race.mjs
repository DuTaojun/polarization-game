// 切页竞态实测：数据还没回来就切走，旧页面不许把新页面顶掉。
//
// 这些页面的挂载都是 async 的：先铺骨架，再 await 一次关卡数据。等待期间
// 用户完全可能已经点到别处。评审在代码层点了这一处，实测能复现两种后果：
//   1. 取景器：数据回来得晚，它直接把 root.innerHTML 从"数据没读到"或整页
//      重建一遍——于是首页被换成了取景器（真的发生过）。
//   2. 补考/闯关：往已经被换下去的节点上写 textContent，抛 TypeError。
//
// 判据不看日志，看画面：切回来之后 #view 里必须还是首页，控制台必须干净。
import { chromium } from 'playwright-core';
import { CHROME } from '../scripts/chrome.mjs';

const BASE = process.env.GAME_URL || 'http://127.0.0.1:8000/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? '通过' : '失败'} | ${label}${detail ? ' | ' + detail : ''}`);
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
  await page.addInitScript(() => sessionStorage.setItem('pl.boot.played.v1', '1'));

  // 把关卡数据的返回压慢 350ms。不这么做，本机把这些 JSON 缓存下来之后
  // fetch 几毫秒就回来了，"切走"发生在挂载完成之后，什么都测不到——
  // 第一版就是这么假通过的。慢网才是真实现场（手机 4G、评审第一次打开）。
  await page.route('**/data/*.json', async (route) => {
    await sleep(350);
    await route.continue();
  });

  await page.goto(`${BASE}#home`, { waitUntil: 'networkidle' });
  await sleep(600);

  // 首页的招牌：英雄区标题 + 房间卡容器
  const homeOk = async () => page.evaluate(() => {
    const h1 = document.querySelector('#view h1');
    return Boolean(h1 && /算出来的三个/.test(h1.textContent));
  });
  check('起始在首页', await homeOk());

  // 每个异步页：进去 8 毫秒就走，等它把数据取回来再看结果
  for (const route of ['exam', 'rogue', 'maze', 'detective', 'paradox', 'camera']) {
    errors.length = 0;
    await page.evaluate((r) => { location.hash = `#${r}`; }, route);
    await sleep(60);
    await page.evaluate(() => { location.hash = '#home'; });
    await sleep(1500);
    const stillHome = await homeOk();
    const hash = await page.evaluate(() => location.hash);
    check(`${route} 等数据时切走，首页没有被顶掉`, stillHome, `hash=${hash}`);
    check(`${route} 切走不留页面错误`, errors.length === 0, errors.slice(0, 2).join(' ; '));
  }

  // 正常进出一次，确认修完没把正常路径弄坏
  errors.length = 0;
  await page.evaluate(() => { location.hash = '#camera'; });
  await page.waitForSelector('#cam-canvas', { timeout: 8000 });
  check('正常进取景器仍然能画出画布',
    (await page.locator('#cam-canvas').count()) === 1);
  await page.evaluate(() => { location.hash = '#home'; });
  await sleep(800);
  check('从取景器正常返回首页', await homeOk());
  check('正常往返无错误', errors.length === 0, errors.slice(0, 2).join(' ; '));
} finally {
  await browser.close();
}

console.log(failed === 0 ? '\n切页竞态实测全部通过。' : `\n${failed} 项失败。`);
process.exit(failed ? 1 : 0);
