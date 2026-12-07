// 把成片转成网页版：540×960、CRF 28、faststart（moov 在前，元数据秒到）。
// 线上出口实测只有 ~180KB/s，12MB 要下一分多钟，6MB 差不多半分钟；
// 540 宽在手机上仍然清晰（字幕、数字都锐），再大就只是等得更久。
// 源文件是 drama/video/光只记得最后一次.mp4（1080×1920，不入库），
// 产物 media/film.mp4 入库，因为线上就是靠它播。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;

const SRC = 'drama/video/光只记得最后一次.mp4';
const OUT = 'media/film.mp4';

if (!fs.existsSync(SRC)) {
  console.error(`找不到源片：${SRC}\n先跑 npm run drama:render 生成。`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });

const args = [
  '-hide_banner', '-loglevel', 'error',
  '-i', SRC,
  '-vf', 'scale=540:960:flags=lanczos',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '28',
  '-profile:v', 'high', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '64k',
  '-movflags', '+faststart',
  '-y', OUT,
];

const r = spawnSync(ffmpeg, args, { stdio: 'inherit' });
if (r.status !== 0) {
  console.error('转码失败');
  process.exit(r.status || 1);
}

// 顺手抽一张海报：第 18 秒，两个主角加实验台，正好当封面
const poster = 'media/film-poster.jpg';
spawnSync(ffmpeg, [
  '-hide_banner', '-loglevel', 'error',
  '-ss', '18', '-i', OUT, '-frames:v', '1', '-q:v', '4', '-y', poster,
], { stdio: 'inherit' });

const mb = (fs.statSync(OUT).size / 1048576).toFixed(1);
console.log(`写出 ${OUT}（${mb}MB，540×960，faststart）`);
if (fs.existsSync(poster)) console.log(`海报 ${poster}`);
