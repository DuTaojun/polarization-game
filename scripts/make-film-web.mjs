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
  // 中间产物只当混音的垫乐底子，音轨原样搬过去，别再压一遍
  '-c:a', 'copy',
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
  const base = [
    '[0:a]volume=2.4[bg]',
    '[1:a]volume=1.3,alimiter=limit=0.94:attack=5:release=60[voc]',
    '[voc]asplit=2[v1][sc]',
    '[bg][sc]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=320[duck]',
    // 这版 ffmpeg 的 amix 没有 normalize 参数，默认按 1/n 缩放，故乘回来。
    // duration 必须取 longest：垫乐轨比配音轨短 1.5s，取 first 会把片尾截掉。
    '[duck][v1]amix=inputs=2:duration=longest,volume=2.0,alimiter=limit=0.97[a]',
  ].join(';');

  // 两句法响度归整：先量，再按量到目标。
  // 目标取 -17 LUFS / -1.5 dBTP：手机外放够响，又给 AAC 留出解码过冲的余量
  // （之前 -0.3 dBTP 贴顶，部分机型会削）。动态模式会自动压峰。
  const TARGET = 'I=-17:TP=-1.5:LRA=9';
  const measure = spawnSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'info',
    '-i', SILENT, '-i', VOICE,
    '-filter_complex', `${base};[a]loudnorm=${TARGET}:print_format=json[out]`,
    '-map', '[out]', '-f', 'null', '-',
  ], { encoding: 'utf8' });

  let norm = `loudnorm=${TARGET}`;
  const tail = (measure.stderr || '').trim();
  const i = tail.lastIndexOf('{');
  const j = tail.lastIndexOf('}');
  if (i >= 0 && j > i) {
    try {
      const m = JSON.parse(tail.slice(i, j + 1));
      norm = `loudnorm=${TARGET}`
        + `:measured_I=${m.input_i}:measured_TP=${m.input_tp}`
        + `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}`
        + `:offset=${m.target_offset}:linear=false`;
      console.log(`  响度实测 ${m.input_i} LUFS / ${m.input_tp} dBTP`);
    } catch { /* 量不出来就退回单遍动态模式 */ }
  }

  const mix = spawnSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'error',
    '-i', SILENT, '-i', VOICE,
    '-filter_complex', `${base};[a]${norm}[out]`,
    '-map', '0:v', '-map', '[out]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k',
    // loudnorm 会把采样率抬到 192k，这里压回 22050，单声道就够（全片是人声+轻垫乐）
    '-ar', '22050', '-ac', '1',
    // 不加 -shortest：它配合 -c:v copy 会把音频多切掉几秒（实测少了 3s），
    // 而两条流本就只差 0.02s，留着不碍事。
    '-movflags', '+faststart',
    '-y', OUT,
  ], { stdio: 'inherit' });

  if (mix.status !== 0) {
    console.error('混音失败，保留无配音版');
    fs.copyFileSync(SILENT, OUT);
  }
  if (!process.env.KEEP_SILENT) fs.rmSync(SILENT, { force: true });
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
