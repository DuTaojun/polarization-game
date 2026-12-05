// 背景音乐实测：用一台"会数振荡器"的假 AudioContext 证明声音真的在响，
// 不是只看按钮颜色。顺带验证暂停、切曲、音量、面板互斥、以及不影响音效。
import { chromium } from 'playwright-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8000/index.html';
const SHOTS = new URL('../screenshots/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, ok, info = '') {
  if (ok) {
    pass += 1;
    console.log(`  ok   ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}${info ? `  (${info})` : ''}`);
  }
}

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });

const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// 计数所有 start() 过的振荡器与音频元素播放
await page.addInitScript(() => {
  window.__osc = 0;
  const Orig = window.AudioContext;
  window.AudioContext = class extends Orig {
    createOscillator() {
      const osc = super.createOscillator();
      const start = osc.start.bind(osc);
      osc.start = (...args) => { window.__osc += 1; return start(...args); };
      return osc;
    }
  };
  if (!sessionStorage.getItem('__musicCleared')) {
    sessionStorage.setItem('__musicCleared', '1');
    localStorage.removeItem('playlab.music.v1');
  }
  localStorage.setItem('polarization.audio.muted', '0');

  // 在"连到扬声器"这件事上插一个分析器，用来量真实的输出电平
  // （光看按钮颜色证明不了有声音）
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = origConnect.call(this, dest, ...rest);
    try {
      if (dest === this.context.destination && !this.__tapped) {
        const an = this.context.createAnalyser();
        an.fftSize = 2048;
        origConnect.call(this, an);
        // 分析器必须继续往扬声器走才会被"拉动"；用一个 0 增益把它接过去，听得见但不出声
        const mute = this.context.createGain();
        mute.gain.value = 0;
        origConnect.call(an, mute);
        origConnect.call(mute, this.context.destination);
        this.__tapped = true;
        window.__taps = window.__taps || [];
        window.__taps.push(an);
      }
    } catch {
      // 量不了就算了，不影响播放
    }
    return r;
  };
  // 童趣区首次会弹起名弹层，测试里先填好，免得挡住顶栏按钮
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', animal: 'fox' }));
});

await page.goto(BASE, { waitUntil: 'networkidle' });
await sleep(4200);

check('顶栏出现了音乐控件', (await page.locator('#music-box').count()) === 1);
check('初始未播放（等手势解锁）', !(await page.locator('#music-box.is-playing').count()));
check('按钮上写着当前曲名', (await page.locator('#music-name').textContent()) === '夜色霓虹');

// 第一次点页面任意处 → 应自动开始
await page.click('.brand');
await sleep(1200);
const osc1 = await page.evaluate(() => window.__osc);
check('首次点击后开始出声', osc1 > 12, `振荡器 ${osc1} 个`);
check('控件切到播放态', (await page.locator('#music-box.is-playing').count()) === 1);
await sleep(1000);
const osc2 = await page.evaluate(() => window.__osc);
check('声音是持续的（还在新增音符）', osc2 > osc1, `${osc1} → ${osc2}`);

// 量电平：要真有声、又不能削顶
const level = await page.evaluate(async () => {
  // 站里有两条音频链（音效一条、音乐一条），两条都要量，取最大的那条
  const taps = window.__taps || [];
  if (!taps.length) return null;
  const buf = new Float32Array(2048);
  let sum = 0;
  let peak = 0;
  let n = 0;
  for (let i = 0; i < 40; i += 1) {
    for (const an of taps) {
      an.getFloatTimeDomainData(buf);
      for (let k = 0; k < buf.length; k += 1) {
        sum += buf[k] * buf[k];
        peak = Math.max(peak, Math.abs(buf[k]));
        n += 1;
      }
    }
    await new Promise((r) => setTimeout(r, 45));
  }
  return { rms: Math.sqrt(sum / Math.max(1, n)), peak, taps: taps.length };
});
check('输出电平正常（不静音）', level && level.rms > 0.004, level ? `rms ${level.rms.toFixed(4)} · ${level.taps} 条链` : '没有分析器');
check('没有削顶失真', level && level.peak < 0.97, level ? `peak ${level.peak.toFixed(3)}` : '—');
check('峰值不至于太小', level && level.peak > 0.02, level ? `peak ${level.peak.toFixed(3)}` : '—');

// 暂停
await page.click('#music-toggle');
await sleep(700);
const oscPaused = await page.evaluate(() => window.__osc);
await sleep(900);
const oscPaused2 = await page.evaluate(() => window.__osc);
check('暂停后不再产生新音符', oscPaused2 === oscPaused, `${oscPaused} → ${oscPaused2}`);
check('控件回到未播放态', !(await page.locator('#music-box.is-playing').count()));

// 恢复 + 面板
await page.click('#music-toggle');
await sleep(900);
check('再点一次能接着响', (await page.evaluate(() => window.__osc)) > oscPaused2);

await page.click('#music-open');
await sleep(320);
check('选曲面板打开', await page.locator('#music-panel').isVisible());
check('面板里九首曲子都在', (await page.locator('.music-row').count()) === 9);
await page.screenshot({ path: `${SHOTS}v9-music-panel.png`, clip: { x: 780, y: 0, width: 500, height: 560 } });

await page.click('.music-row[data-track="pixel"]');
await sleep(500);
check('切到「像素街」后曲名更新', (await page.locator('#music-name').textContent()) === '像素街');
check('手动选曲会关掉「跟房间换曲」', (await page.locator('#music-auto').isChecked()) === false);
check('切曲后仍在出声', (await page.locator('#music-box.is-playing').count()) === 1);

// 音量
await page.locator('#music-vol').fill('20');
await sleep(220);
const vol = await page.evaluate(() => JSON.parse(localStorage.getItem('playlab.music.v1')).vol);
check('音量写进本地（0.2）', Math.abs(vol - 0.2) < 0.01, String(vol));

// 点面板外面自动收起
await page.mouse.click(640, 700);
await sleep(250);
check('点面板外会收起', !(await page.locator('#music-panel').isVisible()));

// 换页不掉音乐
await page.goto(`${BASE}#arcade`, { waitUntil: 'networkidle' });
await sleep(1200);
check('切到街机厅音乐继续', (await page.locator('#music-box.is-playing').count()) === 1);
const oscRoute = await page.evaluate(() => window.__osc);
await sleep(900);
check('切页后仍在产生音符', (await page.evaluate(() => window.__osc)) > oscRoute);

// 每个房间有自己的曲风（先把「跟房间换曲」打开——前面手动选曲把它关了）
if (!(await page.locator('#music-panel').isVisible())) await page.click('#music-open');
await sleep(220);
await page.check('#music-auto');
await sleep(700);
const sceneOf = async () => page.evaluate(() => {
  const box = document.getElementById('music-box');
  return { name: document.getElementById('music-name').textContent, track: box.dataset.track, bpm: box.dataset.bpm };
});

await page.goto(`${BASE}#mole`, { waitUntil: 'networkidle' });
await sleep(900);
const sMole = await sceneOf();
check('打地鼠换成糖果盒 132', sMole.name === '糖果盒' && sMole.track === 'candy' && sMole.bpm === '132', JSON.stringify(sMole));

await page.goto(`${BASE}#duel-2048`, { waitUntil: 'networkidle' });
await sleep(900);
const s2048 = await sceneOf();
check('对推 2048 换成老电视 90', s2048.name === '老电视' && s2048.track === 'retro' && s2048.bpm === '90', JSON.stringify(s2048));

// 换曲之后仍然真在响
const level2 = await page.evaluate(async () => {
  const taps = window.__taps || [];
  const an = taps[taps.length - 1];
  if (!an) return null;
  const buf = new Float32Array(2048);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < 24; i += 1) {
    an.getFloatTimeDomainData(buf);
    for (let k = 0; k < buf.length; k += 1) { sum += buf[k] * buf[k]; n += 1; }
    await new Promise((r) => setTimeout(r, 45));
  }
  return Math.sqrt(sum / n);
});
check('换房间后依然出声', level2 !== null && level2 > 0.004, level2 ? `rms ${level2.toFixed(4)}` : '—');

// 关掉自动就不再跟着换
if (!(await page.locator('#music-panel').isVisible())) await page.click('#music-open');
await sleep(220);
await page.uncheck('#music-auto');
await sleep(320);
await page.goto(`${BASE}#snap`, { waitUntil: 'networkidle' });
await sleep(800);
const sFixed = await sceneOf();
check('关掉自动后翻页不换曲', sFixed.name === '老电视', JSON.stringify(sFixed));

await page.check('#music-auto');
await sleep(900);
const sAuto = await sceneOf();
check('重新打开自动立刻切到本房间（猎光 146）', sAuto.name === '像素街' && sAuto.bpm === '146', JSON.stringify(sAuto));

// 音效与音乐互不影响
await page.click('#sound-toggle');
await sleep(300);
check('关音效后音乐不受影响', (await page.locator('#music-box.is-playing').count()) === 1);
await page.click('#sound-toggle');
await sleep(200);

// 刷新后记住选择
await page.reload({ waitUntil: 'networkidle' });
await sleep(4200);
check('刷新后记住上一首', (await page.locator('#music-name').textContent()) === '像素街');
check('刷新后记住音量', (await page.locator('#music-vol').inputValue()) === '20');

// 手机端
const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await m.addInitScript(() => {
  if (!sessionStorage.getItem('__musicCleared')) {
    sessionStorage.setItem('__musicCleared', '1');
    localStorage.removeItem('playlab.music.v1');
  }
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', animal: 'fox' }));
});
const mErrs = [];
m.on('pageerror', (e) => mErrs.push(e.message));
await m.goto(BASE, { waitUntil: 'networkidle' });
await sleep(4300);
const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check('手机端零横向溢出', over <= 0, `溢出 ${over}px`);
await m.click('.brand');
await sleep(600);
await m.screenshot({ path: `${SHOTS}v9-music-mobile.png`, clip: { x: 0, y: 0, width: 390, height: 300 } });
await m.click('#music-open');
await sleep(400);
check('手机端能打开面板', await m.locator('#music-panel').isVisible());
const pBox = await m.locator('#music-panel').boundingBox();
check('手机端面板不出屏', pBox && pBox.x >= 0 && pBox.x + pBox.width <= 390, JSON.stringify(pBox));
await m.screenshot({ path: `${SHOTS}v9-music-mobile-panel.png` });

check('全程无脚本报错', errors.length === 0, errors.slice(0, 3).join(' | '));
check('手机端无脚本报错', mErrs.length === 0, mErrs.slice(0, 3).join(' | '));

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
