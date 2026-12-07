// 把成片转成网页版：540×960、CRF 28、faststart（moov 在前，元数据秒到）。
// 线上出口实测只有 ~180KB/s，12MB 要下一分多钟，6MB 差不多半分钟；
// 540 宽在手机上仍然清晰（字幕、数字都锐），再大就只是等得更久。
// 源文件是 drama/video/光只记得最后一次.mp4（1080×1920，不入库），
// 产物 media/film.mp4 入库，因为线上就是靠它播。
//
// 如果 drama/voice/voice.wav 在（python scripts/dub-film.py 生成的配音轨），
// 就在这一步混进去：人声压过垫乐，垫乐在人说话时自动让路。
// 混音永远从源片出发，所以重复跑不会把垫乐叠两遍。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;

const SRC = 'drama/video/光只记得最后一次.mp4';
const OUT = 'media/film.mp4';
const VOICE = 'drama/voice/voice.wav';

if (!fs.existsSync(SRC)) {
  console.error(`找不到源片：${SRC}\n先跑 npm run drama:render 生成。`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });

const SILENT = 'media/.film-silent.mp4'; // 只带垫乐的中间产物，混完就删

const args = [
  '-hide_banner', '-loglevel', 'error',
  '-i', SRC,
  '-vf', 'scale=540:960:flags=lanczos',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '28',
  '-profile:v', 'high', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '64k',
  '-movflags', '+faststart',
  '-y', fs.existsSync(VOICE) ? SILENT : OUT,
];

const r = spawnSync(ffmpeg, args, { stdio: 'inherit' });
if (r.status !== 0) {
  console.error('转码失败');
  process.exit(r.status || 1);
}

// 垫乐压到背景，人声顶上来；sidechaincompress 让垫乐在人说话时自己退
if (fs.existsSync(VOICE)) {
  const graph = [
    '[0:a]volume=2.4[bg]',
    '[1:a]volume=1.3,alimiter=limit=0.94:attack=5:release=60[voc]',
    '[voc]asplit=2[v1][sc]',
    '[bg][sc]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=320[duck]',
    // 这版 ffmpeg 的 amix 没有 normalize 参数，默认按 1/n 缩放，故乘回来
    '[duck][v1]amix=inputs=2:duration=first,volume=2.0,alimiter=limit=0.97[a]',
  ].join(';');

  const mix = spawnSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'error',
    '-i', SILENT, '-i', VOICE,
    '-filter_complex', graph,
    '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '64k',
    '-shortest', '-movflags', '+faststart',
    '-y', OUT,
  ], { stdio: 'inherit' });

  if (mix.status !== 0) {
    console.error('混音失败，保留无配音版');
    fs.copyFileSync(SILENT, OUT);
  }
  fs.rmSync(SILENT, { force: true });
  console.log('已混入配音 drama/voice/voice.wav');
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
