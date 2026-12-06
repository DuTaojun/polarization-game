// 破纪录「升一档」的实测：不看按钮颜色，量音符密度和真实输出电平。
//
// 三件事必须成立：
//   1. 破纪录那一刻整首真的变密、变亮（振荡器数量上升）；
//   2. 变响但不削顶（峰值 < 0.97），几秒后自己落回来；
//   3. 没破纪录、关着音乐、放本机文件这三种情况都不该升档。
//
// 为什么不用 rms 去证"更响"：这里最短的一首循环也要 7 秒，而升档只持续 6 秒，
// 任何短窗口都会落在循环的不同位置，测出来忽高忽低（实测 ±20%），
// 结论靠运气。响度由代码里的 BOOST_GAIN 乘进 master 保证，测试只守上限（不削顶）
// 和可量化的密度变化。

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

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });

await page.addInitScript(() => {
  // 数音源事件：每敲一个音就会新建一个振荡器或一段噪声缓冲。
  // 只数振荡器不够稳：升档带来的"反拍踏片"是 bufferSource，主旋律高八度才多一个振荡器，
  // 两者合起来数才是真正被听见的密度（实测 1.35~1.5×，只数振荡器常卡在 1.1× 上下抖）。
  window.__osc = 0;
  window.__src = 0;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    const orig = AC.prototype.createOscillator;
    AC.prototype.createOscillator = function (...a) {
      window.__osc += 1;
      window.__src += 1;
      return orig.apply(this, a);
    };
    const origBuf = AC.prototype.createBufferSource;
    if (origBuf) {
      AC.prototype.createBufferSource = function (...a) {
        window.__src += 1;
        return origBuf.apply(this, a);
      };
    }
  }
  // 两条音频链都插分析器，量真实输出
  const oc = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = oc.call(this, dest, ...rest);
    try {
      if (dest === this.context.destination && !this.__t) {
        const an = this.context.createAnalyser();
        an.fftSize = 2048;
        oc.call(this, an);
        const mute = this.context.createGain();
        mute.gain.value = 0;
        oc.call(an, mute);
        oc.call(mute, this.context.destination);
        this.__t = true;
        (window.__taps = window.__taps || []).push(an);
      }
    } catch {
      // 量不了不影响播放
    }
    return r;
  };
  // 轻松区起名弹层会挡住顶栏，先填好
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', animal: 'fox' }));
  localStorage.setItem('polarization.audio.muted', '0');
  if (!sessionStorage.getItem('__cleared')) {
    sessionStorage.setItem('__cleared', '1');
    localStorage.removeItem('playlab.music.v1');
  }
});

const measure = async (ms) => page.evaluate(async (span) => {
  const taps = window.__taps || [];
  window.__osc = 0;
  window.__src = 0;
  const buf = new Float32Array(2048);
  let sum = 0;
  let peak = 0;
  let n = 0;
  const samples = [];
  const t0 = performance.now();
  while (performance.now() - t0 < span) {
    let s2 = 0;
    let c = 0;
    for (const an of taps) {
      an.getFloatTimeDomainData(buf);
      for (let k = 0; k < buf.length; k += 1) {
        sum += buf[k] * buf[k];
        s2 += buf[k] * buf[k];
        peak = Math.max(peak, Math.abs(buf[k]));
        n += 1;
        c += 1;
      }
    }
    samples.push(Math.sqrt(s2 / Math.max(1, c)));
    await new Promise((r) => setTimeout(r, 100));
  }
  // 响度用每 100ms 采样的中位数：比平均稳，不会被某一个小节的强拍带跑
  const sorted = samples.slice().sort((a, b) => a - b);
  const med = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  return {
    osc: window.__osc,
    src: window.__src,
    rms: Math.sqrt(sum / Math.max(1, n)),
    rmsMed: med,
    peak,
    taps: taps.length,
  };
}, ms);

const boostState = async () => page.evaluate(() => {
  const box = document.getElementById('music-box');
  return {
    cls: box.classList.contains('is-boost'),
    data: box.dataset.boost,
    track: box.dataset.track,
    bpm: box.dataset.bpm,
  };
});

console.log('\n— 引擎层：升档真的改变了声音 —');
await page.goto(`${BASE}#mole`, { waitUntil: 'networkidle' });
await sleep(4300);
await page.mouse.click(640, 700);          // 解锁音频
await sleep(1600);

const startState = await boostState();
check('开始时没有升档标记', startState.cls === false);
// 刚解锁音频的几秒里调度器在追赶，音符数偏高（实测能差 40%），先白跑一段再取样。
await sleep(2600);
const b1 = await measure(2000);
await sleep(400);
const b2 = await measure(2000);
const baseSrc = (b1.src + b2.src) / 2;
const base = b2;
check('基线有声音', b2.rms > 0.004, `rms ${b2.rms.toFixed(4)} · src ${b1.src}/${b2.src} · osc ${b2.osc} · peak ${b2.peak.toFixed(3)}`);

// 直接调用引擎的 celebrate（游戏结算时调的就是这个）
await page.evaluate(() => import('/src/music.js').then((m) => m.celebrate()));
await sleep(400);                        // 等新步长的音符把窗口占满
const hot = await boostState();
check('破纪录后顶栏挂上升档标记', hot.cls === true && hot.data === '1', JSON.stringify(hot));

const up = await measure(2000);
// 音源事件密度：步长 ×1.12、每奇步多一记反拍踏片、主旋律再叠高八度，实测 1.35~1.5×
check('升档后音符更密', up.src > baseSrc * 1.15, `src ${baseSrc.toFixed(0)} → ${up.src}（${(up.src / baseSrc).toFixed(2)}×）· osc ${base.osc} → ${up.osc}`);
// 峰值是瞬时量，换个采样窗口就会差一倍，所以只当上限用，不用来证"更响"
check('升档后没有削顶', up.peak < 0.97, `peak ${up.peak.toFixed(3)}`);
check('速度标签不变（升档是听感更快，不改房间设定）', hot.bpm === startState.bpm, `${startState.bpm} → ${hot.bpm}`);

// 连续调用不该叠加
await page.evaluate(() => import('/src/music.js').then((m) => { m.celebrate(); m.celebrate(); m.celebrate(); }));
await sleep(300);
const stack2 = await measure(700);
check('连续破纪录不会越叠越响', stack2.peak < 0.97, `peak ${stack2.peak.toFixed(3)}`);

await page.screenshot({ path: path.join(SHOTS, 'v11-boost-on.png'), clip: { x: 640, y: 0, width: 640, height: 64 } });

console.log('\n— 6 秒后自己落回来 —');
await sleep(4500);
const after = await boostState();
check('升档自动结束、标记撤掉', after.cls === false && after.data === '', JSON.stringify(after));
const down = await measure(2000);
check('落回来之后音符回到基线密度', down.src < up.src * 0.9 && down.src <= baseSrc * 1.15, `src base ${baseSrc.toFixed(0)} / up ${up.src} / down ${down.src}`);

console.log('\n— 触发条件：只有真破纪录才升 —');
// 轻松区：预置一个高纪录，再交一个低分，不该升
await page.evaluate(() => {
  localStorage.setItem('playlab.mole.v1', JSON.stringify({ best: 5000 }));
});
await page.evaluate(() => import('/src/kid-kit.js').then((m) => m.saveKidBest('mole', 12)));
await sleep(250);
check('没破纪录不升档', (await boostState()).cls === false);

// 同一个入口，交一个更高的分：该升
await page.evaluate(() => import('/src/kid-kit.js').then((m) => m.saveKidBest('mole', 6000)));
await sleep(250);
check('破纪录（更高分）就升档', (await boostState()).cls === true);
check('纪录确实被写进去', (await page.evaluate(() => JSON.parse(localStorage.getItem('playlab.mole.v1') || '{}').best)) === 6000);

// 等它落回来再测「关着音乐」
await sleep(6500);

// 音乐关掉时破纪录：不该有任何升档标记
await page.click('#music-toggle');
await sleep(600);
check('音乐已暂停', (await page.evaluate(() => document.getElementById('music-box').classList.contains('is-playing'))) === false);
await page.evaluate(() => import('/src/kid-kit.js').then((m) => m.saveKidBest('mole', 7000)));
await sleep(250);
check('关着音乐时不升档', (await boostState()).cls === false);

console.log('\n— 换房间时把升档一起收掉 —');
await page.click('#music-toggle');            // 重新开
await sleep(1200);
await page.evaluate(() => import('/src/music.js').then((m) => m.celebrate()));
await sleep(200);
check('开回来之后可以再升', (await boostState()).cls === true);
await page.goto(`${BASE}#snap`, { waitUntil: 'networkidle' });
await sleep(1200);
const swapped = await boostState();
check('换房间不会把升档带过去', swapped.cls === false && swapped.track === 'pixel', JSON.stringify(swapped));

console.log('\n— 街机厅的接线 —');
for (const f of ['stack', 'rain', 'pulse', 'snap', 'snake', 'merge']) {
  const src = fs.readFileSync(path.resolve('src', `${f}.js`), 'utf8');
  check(`${f}.js 在破纪录处调了 celebrate`, /celebrate\(\);/.test(src) && /from '\.\/music\.js'/.test(src));
}
// 真实玩一局：叠塔里真破了纪录，音乐是不是真的升了（不只是代码里有个调用）
const solo = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await solo.addInitScript(() => {
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', animal: 'fox' }));
  localStorage.setItem('playlab.stack.v1', JSON.stringify({ best: 1 }));
});
await solo.goto(`${BASE}#stack`, { waitUntil: 'networkidle' });
await sleep(4300);
await solo.evaluate(() => {
  window.__boostSeen = false;
  const box = document.getElementById('music-box');
  new MutationObserver(() => {
    if (box.classList.contains('is-boost')) window.__boostSeen = true;
  }).observe(box, { attributes: true, attributeFilter: ['class'] });
});
const pad = await solo.locator('canvas').first().boundingBox();
await solo.mouse.click(pad.x + pad.width / 2, pad.y + pad.height * 0.6);  // 解锁音频
await sleep(1200);
check('开局还没破纪录', (await solo.evaluate(() => window.__boostSeen)) === false);
for (let i = 0; i < 9; i += 1) {
  await solo.mouse.click(pad.x + pad.width / 2, pad.y + pad.height * 0.55);
  await sleep(750);
}
const soloRes = await solo.evaluate(() => ({
  best: JSON.parse(localStorage.getItem('playlab.stack.v1') || '{}').best,
  boost: window.__boostSeen,
}));
check('叠塔真破纪录后音乐升了档', soloRes.boost === true && soloRes.best > 1, JSON.stringify(soloRes));
await solo.close();

const kidkit = fs.readFileSync(path.resolve('src', 'kid-kit.js'), 'utf8');
check('轻松区 saveKidBest 破纪录时调了 celebrate', /awardSticker\('刷新了自己的纪录'\)[\s\S]{0,220}celebrate\(\)/.test(kidkit));
check('轻松区 saveKidLeast 只有"比上次少"才升（第一次不算）', /if \(prev > 0\) celebrate\(\)/.test(kidkit));

console.log('\n— 手机端不挤 —');
const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await m.addInitScript(() => {
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', animal: 'fox' }));
});
await m.goto(`${BASE}#mole`, { waitUntil: 'networkidle' });
await sleep(4300);
await m.mouse.click(195, 700);
await sleep(1200);
await m.evaluate(() => import('/src/music.js').then((x) => x.celebrate()));
await sleep(300);
const mobile = await m.evaluate(() => {
  const box = document.getElementById('music-box');
  const btn = document.getElementById('music-toggle').getBoundingClientRect();
  const snd = document.getElementById('sound-toggle').getBoundingClientRect();
  return {
    boost: box.classList.contains('is-boost'),
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    overlap: btn.right > snd.left + 1,
  };
});
check('手机上升档标记生效', mobile.boost === true);
check('手机上加了 ↑ 也不溢出、不压住音效按钮', mobile.overflow === false && mobile.overlap === false, JSON.stringify(mobile));
await m.screenshot({ path: path.join(SHOTS, 'v11-boost-mobile.png'), clip: { x: 0, y: 0, width: 390, height: 120 } });
await m.close();

check('全程零脚本报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
console.log(`\n${fail === 0 ? '全部通过' : '有失败项'}：${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
