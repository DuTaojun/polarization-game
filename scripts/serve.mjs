// 本地预览用的静态服务：支持 Range 请求。
// python -m http.server 不认 Range，视频会被浏览器判成"不可寻址"，
// 拖动进度条就没反应——这个脚本补上这一段，行为跟正式托管更接近。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8123);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
  const file = path.join(ROOT, rel);

  // 目录边界要比字符串前缀严一格：`/a/b/game` 和 `/a/b/game-old` 共享前缀，
  // 只 startsWith 会放行后者。补上分隔符，或直接落在根目录本身，才算在范围内。
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403).end('forbidden');
    return;
  }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('not found');
      return;
    }

    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    const base = {
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    };

    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Number(m[2]) : stat.size - 1;
        if (start >= stat.size) {
          res.writeHead(416, { ...base, 'Content-Range': `bytes */${stat.size}` }).end();
          return;
        }
        const stop = Math.min(end, stat.size - 1);
        res.writeHead(206, {
          ...base,
          'Content-Range': `bytes ${start}-${stop}/${stat.size}`,
          'Content-Length': stop - start + 1,
        });
        fs.createReadStream(file, { start, end: stop }).pipe(res);
        return;
      }
    }

    res.writeHead(200, { ...base, 'Content-Length': stat.size });
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${PORT}/index.html  （Range 已开启）`);
});
