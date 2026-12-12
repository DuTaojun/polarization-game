// 演示录屏：在真实 Chrome 里把房间走一遍，录成一段无声的 webm。
// 后续用 ffmpeg 转 mp4 并烧上章节字幕（见 submit/_tour 的处理命令）。
// 用法：先 PORT=8123 node scripts/serve.mjs（要 Range，python -m http.server 不认，
//       整片抓取会慢十倍），再 GAME_URL=http://127.0.0.1:8123 node scripts/record-tour.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { solveAngle } from '../src/exam-core.js';
import { spawnSync } from 'node:child_process';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { CHROME } from './chrome.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BASE = process.env.GAME_URL || 'http://127.0.0.1:8010';
const OUT = process.env.TOUR_OUT || path.join(ROOT, '..', 'submit', '_tour');
const W = 1440;
const H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 第一次进轻松区会弹"挑个朋友"的浮层，它盖住整个舞台。
// 已经在 addInitScript 里预置了昵称，这里再兜一层：真弹出来就顺手关掉。
async function dismissProfile() {
  const save = page.locator('#kid-profile-save');
  if (!(await save.count())) return;
  await page.locator('#kid-name-input').fill('小满').catch(() => {});
  await save.click({ timeout: 4000 }).catch(() => {});
  await sleep(700);
}

// 补考现场画布的内部坐标（与 tests/exam-check.mjs 保持一致）
const CW = 900;
const CH = 340;
const SECOND_X = 560;
const BEAM_Y = 170;
const HANDLE_R = 66;

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/exam.json'), 'utf8'));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let t0 = Date.now();
const marks = [];const mark = (label) => {
  const at = (Date.now() - t0) / 1000;
  marks.push({ label, at: Number(at.toFixed(2)) });
  console.log(`${at.toFixed(1)}s  ${label}`);
};
const beat = async (name, fn) => {
  try {
    await fn();
  } catch (error) {
    console.log(`跳过「${name}」：${String(error.message).split('\n')[0]}`);
  }
};

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-proxy-server'],
});
const context = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
  recordVideo: { dir: OUT, size: { width: W, height: H } },
});
const page = await context.newPage();
// 视频从上下文创建那一刻开始录，标记时间必须对齐这条时间轴，否则字幕会整体偏前
t0 = Date.now();
// 关掉开机动画：它要吃掉 3.7 秒的所有点击，录屏里也用不上
await page.addInitScript(() => {
  sessionStorage.setItem('pl.boot.played.v1', '1');
  // 录屏用空存档的话，进轻松区会弹"先给自己挑个朋友"的浮层，把涂鸦板挡住——
  // 而且它什么时候弹取决于上一拍等了多久，同一份脚本两次录出来不一样。
  // 预先写一个昵称，浮层就不出来，画面也稳定。
  localStorage.setItem('pl.kid.profile.v1', JSON.stringify({ name: '小满', avatar: 'fox' }));
  localStorage.setItem('playlab.kid.profile.v1', JSON.stringify({ name: '小满', avatar: 'fox' }));
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const go = (hash) => page.goto(`${BASE}/index.html${hash}`, { waitUntil: 'domcontentloaded' });

try {
  // ---- 1. 首页 ----
  await beat('首页', async () => {
    await go('#home');
    await page.waitForSelector('.zone-card, .film-entry', { timeout: 8000 });
    await sleep(1400);
    mark('首页');
    for (let i = 0; i < 3; i += 1) {
      await page.mouse.wheel(0, 220);
      await sleep(420);
    }
    await page.mouse.move(420, 520);
    await sleep(700);
    await page.mouse.move(780, 560);
    await sleep(900);
  });

  // ---- 2. 补考现场：把读数拖进绿框 ----
  await beat('补考现场', async () => {
    await go('#exam');
    await page.waitForSelector('#e-canvas', { timeout: 8000 });
    await sleep(900);
    mark('补考现场');
    await page.mouse.wheel(0, 130); // 让画布整块进画面，读数条不被切掉
    await sleep(700);
    const canvas = page.locator('#e-canvas');
    const box = await canvas.boundingBox();
    const px = (x) => box.x + (x / CW) * box.width;
    const py = (y) => box.y + (y / CH) * box.height;
    const firstAngle = Number(await canvas.getAttribute('data-first-angle'));
    const question = config.questions[0];
    const best = solveAngle({ ...question, firstAngle, target: question.target, tolerance: question.tolerance }, 720);
    const at = (deg) => {
      const rad = (deg * Math.PI) / 180;
      return { x: px(SECOND_X + Math.cos(rad) * HANDLE_R), y: py(BEAM_Y - Math.sin(rad) * HANDLE_R) };
    };
    const from = at(firstAngle);
    const to = at(best.angle);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 28 });
    await sleep(1500);
    await page.mouse.up();
    await sleep(1100);
  });

  // ---- 3. 引力场：拖拽弹射 ----
  await beat('引力场', async () => {
    await go('#orbit');
    await page.waitForSelector('#orbit-canvas', { timeout: 8000 });
    await sleep(900);
    mark('引力场');
    const orbit = await page.locator('#orbit-canvas').boundingBox();
    const ox = orbit.x + orbit.width * 0.22;
    const oy = orbit.y + orbit.height * 0.62;
    await page.mouse.move(ox, oy);
    await page.mouse.down();
    await page.mouse.move(ox + orbit.width * 0.3, oy - orbit.height * 0.34, { steps: 26 });
    // 按住不放，画面上挂着那条预测虚线——这一关最好看的就是它
    await sleep(2600);
    await page.mouse.up();
    await sleep(300);
  });

  // ---- 4. 取景器：转偏振镜压掉反光 ----
  await beat('取景器', async () => {
    await go('#camera');
    await page.waitForSelector('#cam-canvas', { timeout: 8000 });
    await sleep(900);
    mark('取景器');
    const cam = await page.locator('#cam-canvas').boundingBox();
    const cx = cam.x + cam.width * 0.5;
    const cy = cam.y + cam.height * 0.5;
    const residual = async () => Number((await page.locator('#cam-res-txt').textContent()).replace(/\D/g, '')) || 100;
    const drag = async (dx) => {
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + dx, cy, { steps: 8 });
      await page.mouse.up();
      await sleep(280);
    };
    // 读数还高就小步走（能看清镜片在转），快见底时一步大一点，
    // 一旦转过头就退回半步再收手——来回摆动的画面没法看
    let prev = await residual();
    for (let i = 0; i < 14 && prev > 10; i += 1) {
      const step = prev > 60 ? 45 : prev > 30 ? 70 : 95;
      await drag(step);
      const after = await residual();
      if (after > prev + 4) {
        // 转过了：退半程，量一次，别再摆
        await drag(-step / 2);
        break;
      }
      prev = after;
    }
    // 收尾时把读数停在画面里两秒，让人看清"反光压下去了"
    await sleep(1500);
  });

  // ---- 5. 轻松区：十款小游戏，随手画两笔 ----
  await beat('轻松区', async () => {
    await go('#kids');
    await page.waitForSelector('.kid-card', { timeout: 8000 });
    await dismissProfile();
    await sleep(1100);
    mark('轻松区');
    await page.mouse.wheel(0, 280);
    await sleep(1200);
    // 卡片本身可能被顶部导航挡住，直接进涂鸦——画笔跟着手走，一看就懂
    await go('#doodle');
    await page.waitForSelector('#doodle-canvas', { timeout: 8000 });
    await sleep(1400);
    const save = page.locator('#kid-profile-save');
    if (await save.count()) {
      await save.click({ timeout: 4000 }).catch(() => {});
      await sleep(900);
    }
    // 涂鸦板有一层"点击开始"的遮罩，不点掉它，画笔根本落不到纸上
    const pad = await page.locator('#doodle-canvas').boundingBox();
    const splash = page.locator('.ss');
    if (await splash.count()) {
      await page.mouse.click(pad.x + pad.width / 2, pad.y + pad.height / 2);
      await sleep(900);
      await page.waitForSelector('.ss', { state: 'detached', timeout: 4000 }).catch(() => {});
    }
    const px = (u) => pad.x + pad.width * u;
    const py = (v) => pad.y + pad.height * v;
    // 先画一条中线（I = 0.5 那条），再在上面画一道余弦平方：
    // 这页所有玩法背后都是这条曲线，画一遍比写字快
    await page.mouse.move(px(0.14), py(0.5));
    await page.mouse.down();
    for (let i = 0; i <= 28; i += 1) {
      await page.mouse.move(px(0.14 + (0.52 * i) / 28), py(0.5));
      await sleep(14);
    }
    await page.mouse.up();
    await sleep(260);
    await page.mouse.move(px(0.18), py(0.34));
    await page.mouse.down();
    for (let i = 0; i <= 44; i += 1) {
      const u = 0.18 + (0.44 * i) / 44;
      const phase = (i / 44) * Math.PI * 2;
      await page.mouse.move(px(u), py(0.5 - 0.16 * Math.sin(phase)));
      await sleep(16);
    }
    await page.mouse.up();
    await sleep(1200);
  });

  // ---- 6. 幕后影片 ----
  await beat('幕后影片', async () => {
    await go('#film');
    await page.waitForSelector('#film-video', { timeout: 8000 });
    // 整段落本机之前进度条是假的：这时候赋 currentTime 会被弹回开头，
    // 所以要等 .can-seek 出现再动，宁可在标题卡上多停两秒
    await page.waitForSelector('.film-stage.can-seek', { timeout: 16000 }).catch(() => {});
    mark('幕后影片');
    // 第三幕 0:50「转不掉的圆」——波片把线偏振拧成圆偏振，画面最像一场实验
    await page.locator('.film-act[data-t="50"]').click().catch(() => {});
    await sleep(900);
    const big = page.locator('#film-bigplay');
    if (await big.isVisible()) await big.click();
    await sleep(7200);
  });

  // ---- 7. 物理原理页 ----
  await beat('物理原理页', async () => {
    await go('#physics');
    await sleep(1600);
    mark('物理原理页');
    await page.mouse.wheel(0, 420);
    await sleep(1000);
    await page.mouse.wheel(0, 380);
    await sleep(1800);
  });

  // ---- 8. 收尾：回首页 ----
  await beat('收尾', async () => {
    await go('#home');
    await sleep(1400);
    mark('收尾');
    await page.mouse.wheel(0, -2400);
    await sleep(1600);
  });
} finally {
  await context.close(); // 关上下文才会落盘视频
  await browser.close();
}

const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.webm'));
if (files.length !== 1) throw new Error(`本该恰好一个 webm，实际 ${files.length}`);
const src = path.join(OUT, files[0]);
const dst = path.join(OUT, 'tour.webm');
if (src !== dst) fs.renameSync(src, dst);

const duration = (Date.now() - t0) / 1000;
fs.writeFileSync(
  path.join(OUT, 'marks.json'),
  JSON.stringify({ duration, marks, errors }, null, 2),
);
console.log(`\n视频：${dst}`);
console.log(`时长约 ${duration.toFixed(1)} 秒；页面错误 ${errors.length} 处`);
if (errors.length) console.log(errors.slice(0, 5).join('\n'));

/* ------------------------- 转 mp4（并配上垫乐） ------------------------- */

// 这一段以前在命令行里手敲，所以 README 写着 `npm run tour` 会产出 media/tour.mp4，
// 实际只落了 webm —— 别人重跑一遍得不到仓库里那个文件。现在收进脚本里。
// webm 是 VP8/VP9，Safari 不解；mp4 才能直接进 GitHub 文件页、微信和 QuickTime。
const FF = ffmpeg.path;
const BED = path.join(ROOT, 'drama', 'video', '光只记得最后一次.mp4');
const MP4 = process.env.TOUR_MP4 || path.join(ROOT, 'media', 'tour.mp4');

function probeSeconds(file) {
  const r = spawnSync(FF, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const m = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(r.stderr || '');
  if (!m) throw new Error(`量不出时长：${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

if (process.env.TOUR_SKIP_MP4) {
  console.log('跳过转码（TOUR_SKIP_MP4=1）');
} else {
  const real = probeSeconds(dst);
  const fadeOut = Math.max(0.4, real - 2.2);
  const video = `[0:v]scale=${W}:${H},fps=25,format=yuv420p[v]`;
  const useBed = fs.existsSync(BED);
  const args = ['-hide_banner', '-loglevel', 'warning', '-y', '-i', dst, '-t', real.toFixed(2)];
  if (useBed) {
    args.push('-i', BED);
    args.push(
      '-filter_complex',
      `${video};[1:a]volume=13dB,alimiter=limit=0.9,`
      + `afade=t=in:st=0:d=1.4,afade=t=out:st=${fadeOut.toFixed(2)}:d=2.2[a]`,
      '-map', '[v]', '-map', '[a]',
      '-c:a', 'aac', '-b:a', '112k',
    );
  } else {
    args.push('-filter_complex', video, '-map', '[v]', '-an');
  }
  args.push('-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-movflags', '+faststart', MP4);

  const r = spawnSync(FF, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`转码失败：\n${(r.stderr || '').slice(-800)}`);
  const mb = (fs.statSync(MP4).size / 1048576).toFixed(1);
  console.log(`成片：${MP4}（${mb} MB，${useBed ? '配了母版垫乐' : '无音轨'}）`);
}
