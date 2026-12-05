// 背景音乐：全部用 WebAudio 现场合成，一个音频文件都不加载。
//
// 为什么不用音乐平台的歌：QQ 音乐没有对外可用的播放接口，把歌曲音频打包进站点、
// 或者直接盗链它的音源，都是侵权，而且对方一改地址整站就哑。能合法用的只有两种——
// 自己写的（这个文件里的五首），和用户自己机器上的文件（面板里的「播放本机音乐」，
// 只在本机播、不上传）。所以这里走的是这两条。
//
// 五首都按"能一直放着不烦"来写：四小节循环、音量压在音效下面、没有尖锐的高频。

const KEY = 'playlab.music.v1';
const MAX_GAIN = 1;

const TRACKS = [
  {
    id: 'neon',
    name: '夜色霓虹',
    en: 'NEON DRIVE',
    tag: '合成器流行 · 104 BPM',
    bpm: 104,
    lead: 'sine',
    chords: [
      { n: [57, 60, 64, 67], b: 45 },
      { n: [53, 57, 60, 64], b: 41 },
      { n: [48, 52, 55, 59], b: 36 },
      { n: [55, 59, 62, 67], b: 43 },
    ],
    kick: [0, 6, 8, 14],
    snare: [4, 12],
    hat: [2, 6, 10, 14],
    bass: [0, 6, 8, 11],
    mel: [
      [[0, 76, 3], [4, 72, 3], [8, 74, 6], [14, 72, 2]],
      [[0, 72, 3], [4, 69, 3], [8, 67, 4], [13, 69, 3]],
      [[0, 67, 3], [4, 64, 3], [8, 67, 4], [13, 72, 3]],
      [[0, 74, 3], [4, 71, 3], [8, 74, 4], [12, 76, 4]],
    ],
  },
  {
    id: 'tram',
    name: '午后电车',
    en: 'TRAM No.7',
    tag: '城市流行 · 92 BPM',
    bpm: 92,
    lead: 'triangle',
    chords: [
      { n: [48, 52, 55, 59], b: 36 },
      { n: [45, 48, 52, 55], b: 33 },
      { n: [50, 53, 57, 60], b: 38 },
      { n: [43, 47, 50, 53], b: 31 },
    ],
    kick: [0, 8, 11],
    snare: [4, 12],
    hat: [2, 6, 10, 14],
    bass: [0, 7, 10, 14],
    mel: [
      [[2, 67, 3], [6, 72, 3], [10, 76, 3], [13, 74, 3]],
      [[2, 72, 3], [6, 69, 4], [11, 72, 4]],
      [[2, 69, 3], [6, 65, 5], [12, 69, 3]],
      [[2, 65, 3], [6, 62, 3], [10, 65, 4], [14, 67, 2]],
    ],
  },
  {
    id: 'pixel',
    name: '像素街',
    en: 'PIXEL STREET',
    tag: '芯片音乐 · 138 BPM',
    bpm: 138,
    lead: 'square',
    chords: [
      { n: [48, 52, 55], b: 36 },
      { n: [43, 47, 50], b: 31 },
      { n: [45, 48, 52], b: 33 },
      { n: [41, 45, 48], b: 29 },
    ],
    kick: [0, 4, 8, 12],
    snare: [4, 12],
    hat: [1, 3, 5, 7, 9, 11, 13, 15],
    bass: [0, 3, 6, 8, 11, 14],
    mel: [
      [[0, 72, 1], [2, 76, 1], [4, 79, 3], [8, 76, 1], [10, 72, 3]],
      [[0, 74, 1], [2, 79, 1], [4, 83, 3], [8, 79, 1], [10, 74, 3]],
      [[0, 72, 1], [2, 76, 1], [4, 81, 3], [8, 76, 1], [10, 72, 3]],
      [[0, 77, 1], [2, 81, 1], [4, 84, 3], [8, 79, 3], [12, 81, 3]],
    ],
  },
  {
    id: 'study',
    name: '自习室',
    en: 'LATE STUDY',
    tag: '慢拍低保真 · 74 BPM',
    bpm: 74,
    lead: 'sine',
    chords: [
      { n: [50, 53, 57, 60], b: 38 },
      { n: [43, 46, 50, 53], b: 31 },
      { n: [46, 50, 53, 57], b: 34 },
      { n: [45, 49, 52, 55], b: 33 },
    ],
    kick: [0, 10],
    snare: [8],
    hat: [4, 12],
    bass: [0, 8, 12],
    mel: [
      [[2, 74, 5], [10, 72, 4]],
      [[2, 70, 5], [10, 67, 4]],
      [[2, 69, 5], [10, 72, 4]],
      [[2, 65, 4], [8, 69, 5]],
    ],
  },
  {
    id: 'arcade',
    name: '街机夜',
    en: 'ARCADE NIGHT',
    tag: '驱动电子 · 120 BPM',
    bpm: 120,
    lead: 'square',
    chords: [
      { n: [52, 55, 59], b: 40 },
      { n: [48, 52, 55], b: 36 },
      { n: [43, 47, 50], b: 31 },
      { n: [50, 54, 57], b: 38 },
    ],
    kick: [0, 4, 8, 12],
    snare: [4, 12],
    hat: [2, 6, 10, 14],
    bass: [0, 2, 6, 8, 10, 14],
    mel: [
      [[0, 76, 1], [2, 79, 1], [4, 83, 1], [6, 79, 1], [8, 76, 3], [12, 74, 3]],
      [[0, 72, 1], [2, 76, 1], [4, 79, 1], [6, 76, 1], [8, 72, 3], [12, 71, 3]],
      [[0, 74, 1], [2, 79, 1], [4, 83, 1], [6, 86, 1], [8, 83, 3], [12, 79, 3]],
      [[0, 78, 3], [4, 81, 3], [8, 78, 3], [12, 74, 3]],
    ],
  },
];

// ---------------------------------------------------------------- 状态

function read() {
  const fallback = { on: true, track: 'neon', vol: 0.5 };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return fallback;
    return {
      on: raw.on !== false,
      track: typeof raw.track === 'string' ? raw.track : 'neon',
      vol: Math.min(1, Math.max(0, Number(raw.vol ?? 0.5) || 0)),
    };
  } catch {
    return fallback;
  }
}

const state = read();
if (state.track === 'custom') state.track = 'neon';

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ on: state.on, track: state.track, vol: state.vol }));
  } catch {
    // 隐私模式下记不住，本局照样能听
  }
}

// ---------------------------------------------------------------- 音频引擎

let ctx = null;
let master = null;
let wetSend = null;
let noiseBuf = null;
let timer = 0;
let step = 0;
let nextTime = 0;
let playing = false;
let active = null;
let audioEl = null;
let audioUrl = null;

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function ensure() {
  if (typeof window === 'undefined') return null;
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }

  master = ctx.createGain();
  master.gain.value = 0;
  // 削掉一点高频：合成器方波直接出来会扎耳朵，压一压更适合当背景
  const shelf = ctx.createBiquadFilter();
  shelf.type = 'highshelf';
  shelf.frequency.value = 3200;
  shelf.gain.value = -9;
  master.connect(shelf);
  shelf.connect(ctx.destination);

  // 短延迟：给主旋律一点空间感，不用混响也能不干
  wetSend = ctx.createGain();
  wetSend.gain.value = 1;
  const dly = ctx.createDelay(2);
  dly.delayTime.value = 0.32;
  const fb = ctx.createGain();
  fb.gain.value = 0.3;
  const wet = ctx.createGain();
  wet.gain.value = 0.26;
  wetSend.connect(dly);
  dly.connect(fb);
  fb.connect(dly);
  dly.connect(wet);
  wet.connect(master);

  noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;

  return ctx;
}

function gainTarget() {
  if (audioEl && state.on) return 0;
  return state.on && playing ? state.vol * MAX_GAIN : 0;
}

function applyGain(seconds = 0.45) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const g = master.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(Math.max(0.0001, g.value), t);
  g.linearRampToValueAtTime(Math.max(0.0001, gainTarget()), t + seconds);
}

function tone({ t, freq, dur, type = 'triangle', gain = 0.1, attack = 0.012, cutoff = 0, send = 0 }) {
  try {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);

    let node = osc;
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      f.Q.value = 0.7;
      osc.connect(f);
      node = f;
    }

    const env = ctx.createGain();
    const peak = Math.max(0.0002, gain);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + Math.min(attack, dur / 2));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    node.connect(env);
    env.connect(master);
    if (send > 0) {
      const s = ctx.createGain();
      s.gain.value = send;
      env.connect(s);
      s.connect(wetSend);
    }
    osc.start(t);
    osc.stop(t + dur + 0.06);
  } catch {
    // 单个音符失败不影响整首
  }
}

function noiseHit({ t, dur, gain, type = 'highpass', freq = 6000 }) {
  try {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(env);
    env.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  } catch {
    // 同上
  }
}

function kick(t) {
  try {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.14);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.62, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(env);
    env.connect(master);
    osc.start(t);
    osc.stop(t + 0.24);
  } catch {
    // 同上
  }
}

function schedule(at, i) {
  const s = i % 16;
  const bar = Math.floor(i / 16) % 4;
  const chord = active.chords[bar];
  const stepDur = 60 / active.bpm / 4;

  if (active.kick.includes(s)) kick(at);
  if (active.snare.includes(s)) noiseHit({ t: at, dur: 0.13, gain: 0.2, type: 'bandpass', freq: 1900 });
  if (active.hat.includes(s)) noiseHit({ t: at, dur: 0.035, gain: 0.06, freq: 7600 });

  // 长音铺底：每小节一次，撑住和声
  if (s === 0) {
    chord.n.forEach((m, k) => {
      tone({
        t: at,
        freq: midi(m),
        dur: stepDur * 15.4,
        type: 'triangle',
        gain: 0.052 - k * 0.004,
        attack: 0.28,
        cutoff: 2200,
        send: 0.12,
      });
    });
  }

  // 低音
  if (active.bass.includes(s)) {
    tone({
      t: at,
      freq: midi(chord.b),
      dur: stepDur * 2.4,
      type: 'sawtooth',
      gain: 0.21,
      attack: 0.008,
      cutoff: 380,
    });
  }

  // 琶音：正拍重、反拍轻，听起来像有人在推
  const arpIndex = [0, 1, 2, 1, 2, 1, 0, 2][s % 8];
  tone({
    t: at,
    freq: midi(chord.n[arpIndex] + 12),
    dur: stepDur * 1.6,
    type: 'triangle',
    gain: s % 4 === 0 ? 0.052 : 0.03,
    attack: 0.006,
    send: 0.34,
  });

  // 主旋律
  const line = active.mel[bar];
  for (const [noteStep, noteMidi, noteLen] of line) {
    if (noteStep !== s) continue;
    tone({
      t: at,
      freq: midi(noteMidi),
      dur: stepDur * noteLen * 0.92,
      type: active.lead,
      gain: 0.088,
      attack: 0.02,
      cutoff: active.lead === 'square' ? 2600 : 0,
      send: 0.42,
    });
  }
}

function tick() {
  if (!playing || !ctx || !active) return;
  const stepDur = 60 / active.bpm / 4;
  const now = ctx.currentTime;
  // 后台标签页会把定时器压到一秒一次，回来时 nextTime 可能落后好几秒。
  // 直接补的话几十个音符会挤在同一刻炸响，所以先跳到当前时间。
  if (nextTime < now - 0.25) {
    step += Math.max(1, Math.round((now - nextTime) / stepDur));
    nextTime = now + 0.05;
  }
  const horizon = now + 0.22;
  while (nextTime < horizon) {
    schedule(nextTime, step);
    nextTime += stepDur;
    step += 1;
  }
}

// ---------------------------------------------------------------- 播放控制

function stopSynth(immediate = false) {
  playing = false;
  if (timer) {
    clearInterval(timer);
    timer = 0;
  }
  if (immediate && ctx) {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
    } catch {
      // 忽略
    }
  }
}

function playSynth() {
  const ac = ensure();
  if (!ac) return;
  const tr = TRACKS.find((t) => t.id === state.track) || TRACKS[0];
  if (active !== tr) {
    active = tr;
    step = 0;
  }
  playing = true;
  nextTime = ac.currentTime + 0.06;
  applyGain();
  if (!timer) timer = setInterval(tick, 25);
  disarm();
}

function play() {
  state.on = true;
  save();
  if (audioEl) {
    audioEl.play().catch(() => {});
  } else {
    playSynth();
  }
  paint();
}

function pause() {
  state.on = false;
  save();
  if (audioEl) audioEl.pause();
  stopSynth();
  applyGain(0.25);
  paint();
}

function toggle() {
  if (state.on) pause();
  else play();
}

function select(id) {
  if (id === 'custom') {
    panel?.querySelector('#music-file')?.click();
    return;
  }
  if (audioEl) {
    audioEl.pause();
    audioEl = null;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  }
  state.track = id;
  state.on = true;
  save();
  active = null;
  step = 0;
  stopSynth();
  playSynth();
  paint();
}

function nextTrack() {
  const ids = TRACKS.map((t) => t.id);
  const i = ids.indexOf(state.track);
  select(ids[(i + 1) % ids.length]);
}

function setVolume(v) {
  state.vol = clamp(v, 0, 1);
  save();
  if (audioEl) audioEl.volume = state.vol;
  applyGain(0.2);
  paint();
}

function playLocalFile(file) {
  if (!file) return;
  const ok = /^audio\//.test(file.type) || /\.(mp3|m4a|ogg|wav|flac|aac|opus)$/i.test(file.name);
  if (!ok) {
    setStatus('这个文件不是音频，换一个试试。');
    return;
  }
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = URL.createObjectURL(file);
  audioEl = new Audio(audioUrl);
  audioEl.loop = true;
  audioEl.volume = state.vol;
  audioEl.play().catch(() => setStatus('浏览器拦住了自动播放，再点一下曲名那枚按钮。'));
  stopSynth(true);
  state.track = 'custom';
  state.on = true;
  save();
  setStatus(`正在放《${file.name.replace(/\.[^.]+$/, '')}》，只在这台电脑上播。`);
  if (nameEl) nameEl.textContent = file.name.replace(/\.[^.]+$/, '');
  paint();
}

// ---------------------------------------------------------------- 界面

let panel = null;
let nameEl = null;
let statusEl = null;
let armed = null;

function setStatus(text) {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.hidden = !text;
}

function currentLabel() {
  if (state.track === 'custom' && audioEl) return nameEl?.dataset.localName || '本机音乐';
  return (TRACKS.find((t) => t.id === state.track) || TRACKS[0]).name;
}

function paint() {
  const box = document.getElementById('music-box');
  if (!box) return;
  // 按钮上的"在播"要跟真实出声一致：打开开关但还没解锁音频时，不该显示成正在放
  const live = state.on && (playing || Boolean(audioEl));
  const on = state.on;
  box.classList.toggle('is-playing', live);
  const btn = document.getElementById('music-toggle');
  if (btn) {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? '背景音乐：开（点一下暂停）' : '背景音乐：关（点一下开始）';
  }
  if (nameEl && !(state.track === 'custom' && audioEl)) {
    nameEl.textContent = (TRACKS.find((t) => t.id === state.track) || TRACKS[0]).name;
  }
  const vol = document.getElementById('music-vol');
  if (vol && Number(vol.value) !== Math.round(state.vol * 100)) vol.value = String(Math.round(state.vol * 100));
  panel?.querySelectorAll('.music-row').forEach((row) => {
    row.classList.toggle('on', row.dataset.track === state.track);
  });
}

function buildPanel() {
  if (!panel) return;
  const list = panel.querySelector('#music-list');
  if (!list || list.childElementCount) return;
  list.innerHTML = TRACKS.map((t, i) => `
      <button type="button" class="music-row" data-track="${t.id}">
        <span class="music-row-index">0${i + 1}</span>
        <span class="music-row-copy">
          <b>${t.name}<em>${t.en}</em></b>
          <small>${t.tag}</small>
        </span>
        <span class="music-row-eq" aria-hidden="true"><i></i><i></i><i></i></span>
      </button>`).join('');
  list.addEventListener('click', (event) => {
    const row = event.target.closest('.music-row');
    if (row) select(row.dataset.track);
  });
}

function openPanel(open) {
  if (!panel) return;
  if (open && window.matchMedia('(max-width: 640px)').matches) {
    const bar = document.querySelector('.topbar');
    const bottom = bar ? bar.getBoundingClientRect().bottom : 58;
    panel.style.top = `${Math.round(bottom + 8)}px`;
  }
  panel.hidden = !open;
  document.getElementById('music-open')?.setAttribute('aria-expanded', open ? 'true' : 'false');
}

// 浏览器要求先有用户手势才能出声。第一次点/按键时开始，但跳过音乐控件上的点击本身。
function arm() {
  disarm();
  const fire = (event) => {
    const el = event.target;
    if (el instanceof Element && el.closest('.music-box')) return;
    disarm();
    if (state.on) play();
  };
  armed = fire;
  window.addEventListener('pointerdown', fire, true);
  window.addEventListener('keydown', fire, true);
}

function disarm() {
  if (!armed) return;
  window.removeEventListener('pointerdown', armed, true);
  window.removeEventListener('keydown', armed, true);
  armed = null;
}

export function installMusic() {
  const box = document.getElementById('music-box');
  panel = document.getElementById('music-panel');
  nameEl = document.getElementById('music-name');
  statusEl = document.getElementById('music-status');
  if (!box || !panel) return;

  buildPanel();
  paint();

  document.getElementById('music-toggle')?.addEventListener('click', toggle);
  document.getElementById('music-open')?.addEventListener('click', (event) => {
    event.stopPropagation();
    openPanel(panel.hidden);
  });
  panel.querySelector('#music-next-one')?.addEventListener('click', nextTrack);

  panel.querySelector('#music-vol')?.addEventListener('input', (event) => {
    setVolume(Number(event.target.value) / 100);
  });

  panel.querySelector('#music-file')?.addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    playLocalFile(file);
    event.target.value = '';
  });

  // 点面板外面就收起来；不用 Esc——Esc 在这个站里是「退出房间」
  document.addEventListener('pointerdown', (event) => {
    if (panel.hidden) return;
    const el = event.target;
    if (el instanceof Element && el.closest('.music-box')) return;
    openPanel(false);
  });

  // 切到别的标签页时把手势监听收起来，回来重新挂
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) disarm();
    else if (!playing && state.on && !audioEl) arm();
  });

  if (state.on) arm();
}

// 给别处用：现在有没有在放
export function isMusicOn() {
  return state.on;
}
