// 版块：幕后影片 —— 两分半的竖屏漫剧《光只记得最后一次》
// 讲两件事：偏振为什么反直觉（马吕斯定律、波片），以及这个游戏是怎么做出来的。
//
// 为什么先把整段视频抓成 Blob 再播：
// 线上静态服务对 Range 请求回 200 全量、不给 Accept-Ranges，浏览器于是把这段视频
// 判成"不可寻址"——拖进度条会静默失效（给 currentTime 赋值不报错，但停在原地）。
// 抓成 Blob 之后 src 是本地对象 URL，服务器支不支持断点都能随便拖。
// 13MB 抓一次，之后这一程或下一次都能直接用缓存里的副本。

const SRC = './media/film.mp4';
const POSTER = './media/film-poster.jpg';
const STORE_KEY = 'playlab.film.v1';
const CACHE_NAME = 'playlab-film-v1';

// 与 drama/script.md 的幕次一致
const ACTS = [
  { t: 0, label: '全黑', hint: '两片正交，屏上一片死黑' },
  { t: 20, label: '第三片', hint: '插进去，光反而回来了' },
  { t: 50, label: '转不掉的圆', hint: '波片把线偏振拧成圆偏振' },
  { t: 90, label: '写进代码', hint: 'Jones 向量与 2×2 复矩阵' },
  { t: 125, label: '六天', hint: '白板、便利贴、一百多次提交' },
];

const TOTAL = 153.5; // 片长；元数据到之前先用它画轴

// 这一次会话里缓存住的对象 URL：来回切版块不用重新抓
let blobUrl = null;

const fmt = (sec) => {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

function readPos() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    const t = Number(raw?.t);
    return Number.isFinite(t) && t > 8 ? t : 0;
  } catch {
    return 0;
  }
}

function savePos(t) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ t: Math.floor(t), at: Date.now() }));
  } catch { /* 隐私模式写不进去就算了 */ }
}

// 先翻缓存，没有再联网抓；抓的时候报进度
async function fetchFilm(signal, onProgress) {
  if ('caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(SRC);
      if (hit) {
        onProgress(1, 1, true);
        return hit.blob();
      }
    } catch { /* 无痕模式或配额不足，跳过缓存 */ }
  }

  const res = await fetch(SRC, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const chunks = [];
  let got = 0;

  if (res.body && res.body.getReader) {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      onProgress(got, total);
    }
  } else {
    const buf = await res.arrayBuffer();
    got = buf.byteLength;
    chunks.push(new Uint8Array(buf));
    onProgress(got, got);
  }

  const blob = new Blob(chunks, { type: 'video/mp4' });
  if ('caches' in window) {
    caches.open(CACHE_NAME)
      .then((cache) => cache.put(SRC, new Response(blob)))
      .catch(() => { /* 存不下就算了，下次再抓 */ });
  }
  return blob;
}

export function renderFilm(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">Backstage · 两分半的幕后</div>
      <h1>光只记得最后一次</h1>
      <p>两片偏振片正交，屏上全黑；插进第三片，光反而回来了。这部竖屏漫剧用两个学生的一晚上，把这件事和它被写进代码的过程讲清楚。片子里出现的每个数字，都来自这台实验室正在用的那个内核（<code>src/jones.js</code>）——不是配出来的旁白。</p>
    </div>

    <div class="film-wrap">
      <div class="film-shell">
        <div class="film-stage" id="film-stage">
          <video id="film-video" poster="${POSTER}" preload="auto"
                 playsinline webkit-playsinline x5-playsinline
                 x5-video-player-type="h5" x5-video-player-fullscreen="false"
                 x5-video-orientation="portrait"
                 controlslist="nodownload" disablepictureinpicture></video>

          <div class="film-cache" id="film-cache" hidden>
            <span class="film-cache-dot" aria-hidden="true"></span>
            <span id="film-cache-text">缓存中…</span>
          </div>

          <button type="button" class="film-bigplay" id="film-bigplay" aria-label="播放" hidden>
            <span aria-hidden="true"></span>
          </button>
          <div class="film-spinner" id="film-spinner" hidden aria-hidden="true"></div>
        </div>

        <div class="film-controls">
          <button type="button" class="film-btn film-play" id="film-play" aria-label="播放">
            <svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2 19 12 8 18.8Z"/></svg>
            <svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1"/><rect x="13.4" y="5" width="3.6" height="14" rx="1"/></svg>
          </button>

          <span class="film-clock"><b id="film-now">0:00</b> / <span id="film-dur">2:33</span></span>

          <div class="film-bar" id="film-bar" role="slider" tabindex="0"
               aria-label="播放进度" aria-valuemin="0" aria-valuemax="153" aria-valuenow="0">
            <div class="film-bar-track">
              <div class="film-bar-buffer" id="film-buffer"></div>
              <div class="film-bar-fill" id="film-fill"></div>
              <div class="film-bar-marks" id="film-marks"></div>
            </div>
            <div class="film-bar-knob" id="film-knob"></div>
          </div>

          <button type="button" class="film-btn film-mute" id="film-mute" aria-pressed="false" aria-label="静音">
            <svg class="i-vol" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.4h3.4L12 5.6v12.8L7.4 14.6H4z"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            <svg class="i-muted" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.4h3.4L12 5.6v12.8L7.4 14.6H4z"/><path d="m15.6 9.8 4.4 4.4m0-4.4-4.4 4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </button>
          <button type="button" class="film-btn film-full" id="film-full" aria-label="全屏">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
          </button>
        </div>

        <button type="button" class="film-resume" id="film-resume" hidden></button>
      </div>

      <aside class="film-side">
        <div class="card film-acts-card">
          <p class="film-side-kicker">五幕 · 点一下跳过去</p>
          <ol class="film-acts" id="film-acts">
            ${ACTS.map((a, i) => `
              <li>
                <button type="button" class="film-act" data-t="${a.t}" data-i="${i}">
                  <span class="film-act-time">${fmt(a.t)}</span>
                  <span class="film-act-body">
                    <b>${a.label}</b>
                    <em>${a.hint}</em>
                  </span>
                </button>
              </li>`).join('')}
          </ol>
        </div>

        <div class="card film-note">
          <p class="film-side-kicker">片中的数字，都是跑出来的</p>
          <dl class="film-facts">
            <div><dt>自然光过单片</dt><dd>0.500</dd></div>
            <div><dt>两片正交</dt><dd>0.000</dd></div>
            <div><dt>插第三片 45°</dt><dd>0.125</dd></div>
            <div><dt>插 30° / 60°</dt><dd>0.094</dd></div>
            <div><dt>波片后转一整圈</dt><dd>恒 0.500</dd></div>
          </dl>
          <p class="film-fineprint">
            45° 是唯一最优：30° 与 60° 都只有 0.094，因为透过的强度按 cos²θ 衰减。
            画面由图像生成，声音是现场合成的氛围垫乐，没有取自任何音乐平台。
          </p>
        </div>
      </aside>
    </div>
  `;

  const video = root.querySelector('#film-video');
  const stage = root.querySelector('#film-stage');
  const bar = root.querySelector('#film-bar');
  const fill = root.querySelector('#film-fill');
  const buffer = root.querySelector('#film-buffer');
  const knob = root.querySelector('#film-knob');
  const marks = root.querySelector('#film-marks');
  const now = root.querySelector('#film-now');
  const dur = root.querySelector('#film-dur');
  const playBtn = root.querySelector('#film-play');
  const bigPlay = root.querySelector('#film-bigplay');
  const muteBtn = root.querySelector('#film-mute');
  const fullBtn = root.querySelector('#film-full');
  const resumeBtn = root.querySelector('#film-resume');
  const actBtns = [...root.querySelectorAll('.film-act')];
  const spinner = root.querySelector('#film-spinner');
  const cachePill = root.querySelector('#film-cache');
  const cacheText = root.querySelector('#film-cache-text');

  let ready = false;      // 元数据到了，能播放
  let seekReady = false;  // 整段已经落到本机，进度条才算数
  let dragging = false;
  let pendingSeek = 0;
  let rafId = 0;
  let saveTimer = 0;
  let swapQueued = false; // 整段抓好了，但正在播——等暂停再换源，别打断
  const abort = new AbortController();

  // 进度条上的幕次刻度
  marks.innerHTML = ACTS.slice(1).map((a) => `<i style="left:${(a.t / TOTAL) * 100}%"></i>`).join('');

  const clamp01 = (n) => Math.min(1, Math.max(0, n));
  const len = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : TOTAL);

  function paint() {
    const t = video.currentTime || 0;
    const r = clamp01(t / len());
    fill.style.width = `${r * 100}%`;
    knob.style.left = `${r * 100}%`;
    bar.setAttribute('aria-valuenow', String(Math.floor(t)));
    bar.setAttribute('aria-valuetext', `${fmt(t)} / ${fmt(len())}`);
    now.textContent = fmt(t);

    if (video.buffered.length) {
      const end = video.buffered.end(video.buffered.length - 1);
      buffer.style.width = `${clamp01(end / len()) * 100}%`;
    }

    let active = 0;
    ACTS.forEach((a, i) => { if (t >= a.t) active = i; });
    actBtns.forEach((b, i) => b.classList.toggle('on', i === active));
  }

  // 拖动时用 rAF 合帧：一次手势别塞进几十次 currentTime 赋值
  function seekTo(t) {
    // 还没缓存完时，服务器不认 Range，浏览器判这段视频"不可寻址"，
    // 给 currentTime 赋值会被静默忽略——所以先拦住，别让进度条撒谎。
    if (!seekReady) {
      // 片子其实已经在内存里，只是为了让正在播的那条别断，一直没换源。
      // 这会儿是用户自己要跳，换过去正好——他要的就是这个位置。
      if (blobUrl) { useBlob(t, !video.paused); return; }
      cachePill.hidden = false;
      return;
    }
    pendingSeek = Math.min(Math.max(0, t), Math.max(0, len() - 0.15));
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      try { video.currentTime = pendingSeek; } catch { /* 偶发非法状态，忽略 */ }
      paint();
    });
  }

  const timeFromPointer = (event) => {
    const r = bar.getBoundingClientRect();
    return clamp01((event.clientX - r.left) / r.width) * len();
  };

  function onBarDown(event) {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    dragging = true;
    stage.classList.add('scrubbing');
    bar.setPointerCapture?.(event.pointerId);
    bar.focus({ preventScroll: true });
    seekTo(timeFromPointer(event));
  }

  function onBarMove(event) {
    if (!dragging) return;
    event.preventDefault();
    seekTo(timeFromPointer(event));
  }

  function onBarUp(event) {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('scrubbing');
    bar.releasePointerCapture?.(event.pointerId);
    savePos(video.currentTime);
  }

  function onBarKey(event) {
    const step = event.shiftKey ? 15 : 5;
    if (event.key === 'ArrowLeft') { event.preventDefault(); seekTo(video.currentTime - step); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); seekTo(video.currentTime + step); }
    else if (event.key === 'Home') { event.preventDefault(); seekTo(0); }
    else if (event.key === 'End') { event.preventDefault(); seekTo(len() - 1); }
    else if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); toggle(); }
  }

  function toggle() {
    if (!ready) return;

    if (video.paused) video.play().catch(() => { /* 自动播放被拦，留给用户点 */ });
    else video.pause();
  }

  function syncPlayState() {
    const paused = video.paused;
    playBtn.classList.toggle('playing', !paused);
    playBtn.setAttribute('aria-label', paused ? '播放' : '暂停');
    bigPlay.hidden = !paused || !ready;
    stage.classList.toggle('is-paused', paused);
    if (!paused) resumeBtn.hidden = true;
  }

  function onTime() {
    if (!dragging) paint();
    const t = video.currentTime;
    if (Math.abs(t - saveTimer) >= 5) { saveTimer = t; savePos(t); }
  }

  function onMeta() {
    dur.textContent = fmt(video.duration);
    bar.setAttribute('aria-valuemax', String(Math.floor(video.duration || TOTAL)));
    paint();
  }

  function onWaiting() { if (ready) spinner.hidden = false; }
  function onPlayable() { spinner.hidden = true; }

  function onError() {
    // 换源时浏览器会掐掉上一个请求，报的错没意义
    if (!video.error) return;
    spinner.hidden = true;
    cachePill.hidden = true;
    if (root.querySelector('.film-missing')) return;
    stage.insertAdjacentHTML('beforeend',
      '<p class="film-missing">片子没能载入。先确认网络是通的，再刷新这一页。如果一直这样，说明这台设备拿不到 <code>media/film.mp4</code>。</p>');
  }

  video.addEventListener('loadedmetadata', onMeta);
  video.addEventListener('timeupdate', onTime);
  video.addEventListener('progress', paint);
  video.addEventListener('play', syncPlayState);
  video.addEventListener('pause', syncPlayState);
  video.addEventListener('ended', () => { syncPlayState(); savePos(0); });
  video.addEventListener('waiting', onWaiting);
  video.addEventListener('canplay', onPlayable);
  video.addEventListener('error', onError);

  playBtn.addEventListener('click', toggle);
  bigPlay.addEventListener('click', toggle);
  bar.addEventListener('pointerdown', onBarDown);
  bar.addEventListener('pointermove', onBarMove);
  bar.addEventListener('pointerup', onBarUp);
  bar.addEventListener('pointercancel', onBarUp);
  bar.addEventListener('keydown', onBarKey);

  muteBtn.addEventListener('click', () => {
    video.muted = !video.muted;
    muteBtn.setAttribute('aria-pressed', String(video.muted));
    muteBtn.classList.toggle('muted', video.muted);
  });

  fullBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else stage.requestFullscreen?.().catch(() => { /* 有的环境不给全屏 */ });
  });

  actBtns.forEach((btn) => btn.addEventListener('click', () => {
    seekTo(Number(btn.dataset.t));
    if (video.paused) video.play().catch(() => {});
  }));

  resumeBtn.addEventListener('click', () => {
    seekTo(Number(resumeBtn.dataset.t) || 0);
    resumeBtn.hidden = true;
    video.play().catch(() => {});
  });

  // 进度条从"整段在本机"这一刻起才算数
  function markSeekable() {
    if (seekReady) return;
    seekReady = true;
    stage.classList.add('can-seek');
    stage.classList.remove('no-seek');
    cachePill.hidden = true;
    const saved = readPos();
    if (saved > 10 && saved < TOTAL - 10) {
      resumeBtn.hidden = false;
      resumeBtn.textContent = `接着上次看 · ${fmt(saved)}`;
      resumeBtn.dataset.t = String(saved);
    }
  }

  // 换成内存里的 blob: 源。at 是要停的位置，resume 表示换完接着播。
  // 手机上的自动播放策略只认"用户手势当场发起"的 play()，这里被拒是常态；
  // 被拒就把播放键亮出来让人点，而不是静静停在上一帧装作没事。
  function useBlob(at, resume) {
    if (!blobUrl) return;
    swapQueued = false;
    const restore = () => {
      video.removeEventListener('loadedmetadata', restore);
      const limit = Math.max(0, (video.duration || TOTAL) - 0.2);
      try { video.currentTime = Math.min(Math.max(0, at), limit); } catch { /* ignore */ }
      paint();
      markSeekable();
      if (resume) video.play().catch(() => { if (video.paused) syncPlayState(); });
      else syncPlayState();
    };
    video.addEventListener('loadedmetadata', restore);
    video.src = blobUrl;
    video.load();
  }

  // 抓好了但当时正在播：等他暂停再换源，别把画面掐断
  video.addEventListener('pause', () => {
    if (swapQueued && !video.ended) useBlob(video.currentTime, false);
  });

  paint();

  // 先直连开播，别让人对着海报等十几兆；同时在后台把整段抓下来。
  // 服务端不认 Range，直连只能顺着看；整段落本机之后进度条才真的能拖。
  video.src = SRC;
  ready = true;
  video.load();
  syncPlayState();

  (async () => {
    try {
      if (blobUrl) {
        video.src = blobUrl;
        video.load();
        markSeekable();
        return;
      }

      cachePill.hidden = false;
      const blob = await fetchFilm(abort.signal, (got, total, cached) => {
        if (cached) {
          cacheText.textContent = '本机已有这一部';
          return;
        }
        const pct = total ? Math.round((got / total) * 100) : 0;
        cacheText.textContent = total
          ? `缓存 ${pct}% · ${(got / 1048576).toFixed(1)}/${(total / 1048576).toFixed(1)}MB`
          : `缓存 ${(got / 1048576).toFixed(1)}MB`;
      });
      if (abort.signal.aborted) return;

      blobUrl = URL.createObjectURL(blob);

      // 正在播就先不动它：换源会掐断画面，而手机上重新 play() 未必起得来。
      // 等他自己暂停，或者直接去拖进度条——那时候再换，正好是他要的。
      if (video.paused) {
        useBlob(video.currentTime, false);
      } else {
        swapQueued = true;
        cacheText.textContent = '已存到本机 · 暂停后可拖动';
        cachePill.hidden = false;
      }
    } catch (err) {
      if (abort.signal.aborted) return;
      // 抓不下来就一直直连播：能看，但这个服务器下进度条会失灵，如实说
      cachePill.hidden = false;
      cacheText.textContent = '网络慢，先顺着看';
      stage.classList.add('no-seek');
    }
  })();

  return () => {
    abort.abort();
    if (rafId) cancelAnimationFrame(rafId);
    try { savePos(video.currentTime); } catch { /* ignore */ }
    video.pause();
    video.removeAttribute('src');
    video.load();
  };
}
