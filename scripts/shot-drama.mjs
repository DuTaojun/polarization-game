import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve('drama');
const OUT = path.join(ROOT, 'stills');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(OUT, { recursive: true });

const marks = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

for (const t of marks) {
  const url = pathToFileURL(path.join(ROOT, 'player.html')).href + `?record=1&at=${t}`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(OUT, `at-${t}.png`) });
  console.log('· 截取', t + 's');
}
console.log('errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
