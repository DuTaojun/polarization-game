// 找到本机的 Chrome。
//
// 原来每个测试和录屏脚本都把 'C:/Program Files/Google/Chrome/Application/chrome.exe'
// 写死在文件里，一共二十几处。在自己电脑上没事，换台 macOS / Linux、或者 Chrome
// 装在用户目录（公司机器常见），整套浏览器测试和 `npm run tour` 一个都跑不动，
// 而报错只是"找不到文件"——评审 clone 下来等于没有这些证据。
//
// 找的顺序：环境变量 CHROME（手工指定，最优先）→ 各系统常见路径 →
// playwright 自带的 chromium（`npx playwright-core install chromium` 装的那份）。
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const CANDIDATES = [
  // Windows
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && `${process.env.LOCALAPPDATA.replace(/\\/g, '/')}/Google/Chrome/Application/chrome.exe`,
  // macOS
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  // Linux
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
].filter(Boolean);

function findChrome() {
  const fromEnv = process.env.CHROME;
  if (fromEnv) {
    if (fs.existsSync(fromEnv)) return fromEnv;
    throw new Error(`CHROME 指向的路径不存在：${fromEnv}`);
  }
  for (const candidate of CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  try {
    const bundled = chromium.executablePath();
    if (bundled && fs.existsSync(bundled)) return bundled;
  } catch {
    // playwright 没装浏览器时会抛，落到下面的报错
  }
  throw new Error(
    '没找到 Chrome。装一个 Chrome，或者用 CHROME=/path/to/chrome 指定路径；'
    + '也可以 npx playwright-core install chromium 让 playwright 自己下一份。',
  );
}

export const CHROME = findChrome();
