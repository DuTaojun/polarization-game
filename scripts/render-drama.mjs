// 把 drama/player.html 录成视频，并把离线渲染的氛围垫乐混进去。
// 产物：drama/video/光只记得最后一次.mp4（无 ffmpeg 依赖，ffmpeg-static 自带二进制）
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
// 优先用 @ffmpeg-installer（二进制在 npm 包里，国内装得动）；回退到 ffmpeg-static
const ffmpegPath = (() => {
  try { return require('@ffmpeg-installer/ffmpeg').path; } catch (e) { return require('ffmpeg-static'); }
})();

const ROOT = path.resolve('drama');
const OUT = path.join(ROOT, 'video');
const TOTAL = 152;               // 片子 150 秒，尾部多留 2 秒
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ENCODE_ONLY = process.argv.includes('--encode-only');
fs.mkdirSync(OUT, { recursive: true });

const webm = path.join(OUT, 'cut.webm');
const wav = path.join(OUT, 'pad.wav');

if (!ENCODE_ONLY) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1,
    recordVideo: { dir: OUT, size: { width: 1080, height: 1920 } },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const url = pathToFileURL(path.join(ROOT, 'player.html')).href + '?record=1';
  await page.goto(url, { waitUntil: 'load' });
  console.log('· 开始录制', TOTAL, '秒');
  await page.waitForTimeout(TOTAL * 1000);

  const b64 = await page.evaluate((s) => window.__renderPad(s), TOTAL);
  fs.writeFileSync(wav, Buffer.from(b64, 'base64'));
  console.log('· 垫乐写入', path.basename(wav), (fs.statSync(wav).size / 1024).toFixed(0) + 'KB');

  const video = page.video();
  await ctx.close();
  await browser.close();
  const raw = await video.path();
  fs.renameSync(raw, webm);
  console.log('· 录屏', path.basename(webm), (fs.statSync(webm).size / 1048576).toFixed(1) + 'MB');
  if (errors.length) console.log('页面报错：', errors.join(' | '));
}

const mp4 = path.join(OUT, '光只记得最后一次.mp4');
const args = [
  '-y', '-i', webm, '-i', wav,
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '128k', '-af', 'afade=t=in:st=0:d=2,afade=t=out:st=146:d=5',
  '-shortest', '-movflags', '+faststart', mp4,
];
const r = spawnSync(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
console.log('· 编码中…');
if (r.status !== 0) {
  console.log('转码失败：', String(r.error || (r.stderr || '').toString()).slice(-800));
  process.exit(1);
}
console.log('· 成片', mp4, (fs.statSync(mp4).size / 1048576).toFixed(1) + 'MB');
