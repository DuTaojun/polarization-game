// 背景音乐：全部用 WebAudio 现场合成，一个音频文件都不加载。
//
// 为什么不用音乐平台的歌：QQ 音乐没有对外可用的播放接口，把歌曲音频打包进站点、
// 或者直接盗链它的音源，都是侵权，而且对方一改地址整站就哑。能合法用的只有两种——
// 自己写的（这个文件里的九首），和用户自己机器上的文件（面板里的「播放本机音乐」，
// 只在本机播、不上传）。所以这里走的是这两条。
//
// 九首按"能一直放着不烦"来写：四小节循环、音量压在音效下面、没有尖锐的高频。
// 每个房间挑一首，并给一个自己的速度（SCENES 里的 bpm），所以二十九个玩法听起来都不一样。

const KEY = 'playlab.music.v1';
const MAX_GAIN = 1;

// 破纪录时"升一档"：速度提 12%、鼓补一档反拍、主旋律叠八度、音量抬一点。
// 四样一起上才听得出来——只提音量像被人拧了旋钮，只提速度像卡带跑快了。
const BOOST_RATE = 1.12;
const BOOST_GAIN = 1.35;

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
  {
    // 实验区：稀疏、没有鼓，像仪器在空房间里轻轻响
    id: 'lab',
    name: '实验室',
    en: 'QUIET LAB',
    tag: '稀疏氛围 · 76 BPM',
    bpm: 76,
    lead: 'sine',
    soft: true,
    // 没有鼓撑着，峰值只有有鼓曲的五分之一，单首补一点（不影响音量滑块和升档）
    lift: 1.5,
    chords: [
      { n: [50, 53, 57, 60], b: 38 },
      { n: [46, 50, 53, 57], b: 34 },
      { n: [43, 46, 50, 53], b: 31 },
      { n: [45, 49, 52, 55], b: 33 },
    ],
    kick: [],
    snare: [],
    hat: [],
    bass: [0, 8],
    mel: [
      [[4, 74, 4], [12, 77, 3]],
      [[4, 72, 4], [12, 69, 3]],
      [[4, 70, 4], [12, 74, 3]],
      [[4, 69, 3], [10, 73, 4]],
    ],
  },
  {
    // 轻松区：明亮、跳动，三角波主旋律像八音盒
    id: 'candy',
    name: '糖果盒',
    en: 'CANDY BOX',
    tag: '明亮跳跃 · 118 BPM',
    bpm: 118,
    lead: 'triangle',
    chords: [
      { n: [48, 52, 55, 62], b: 36 },
      { n: [47, 50, 55, 59], b: 35 },
      { n: [45, 48, 52, 55], b: 33 },
      { n: [41, 45, 48, 53], b: 29 },
    ],
    kick: [0, 8],
    snare: [4, 12],
    hat: [2, 6, 10, 14],
    bass: [0, 6, 8, 14],
    mel: [
      [[0, 72, 2], [4, 76, 2], [8, 79, 4], [14, 76, 2]],
      [[0, 74, 2], [4, 79, 3], [8, 83, 4]],
      [[0, 76, 2], [4, 72, 2], [8, 76, 4], [12, 81, 2]],
      [[0, 77, 2], [4, 81, 3], [10, 79, 2], [13, 76, 2]],
    ],
  },
  {
    // 需要静下来的房间（拍手节奏、涂鸦、音阶琴）：没有鼓，免得跟节拍打架
    id: 'drift',
    name: '漂流',
    en: 'DRIFTING',
    tag: '无鼓氛围 · 66 BPM',
    bpm: 66,
    lead: 'sine',
    soft: true,
    // 同上：安静是设计，但小到听不清就白放了
    lift: 1.5,
    chords: [
      { n: [52, 55, 59, 62], b: 40 },
      { n: [48, 52, 55, 59], b: 36 },
      { n: [47, 50, 55], b: 35 },
      { n: [45, 48, 52, 55], b: 33 },
    ],
    kick: [],
    snare: [],
    hat: [],
    bass: [0],
    mel: [
      [[0, 76, 8], [10, 74, 5]],
      [[2, 72, 6], [10, 71, 4]],
      [[0, 74, 7], [9, 79, 5]],
      [[2, 76, 5], [9, 72, 6]],
    ],
  },
  {
    // 七和弦 + 摇摆：拼图、找不同、2048 这类慢思考的房间
    id: 'retro',
    name: '老电视',
    en: 'OLD TV',
    tag: '爵士摇摆 · 86 BPM',
    bpm: 86,
    lead: 'triangle',
    swing: true,
    chords: [
      { n: [41, 45, 48, 52], b: 29 },
      { n: [50, 53, 57, 60], b: 38 },
      { n: [43, 46, 50, 53], b: 31 },
      { n: [48, 52, 55, 58], b: 36 },
    ],
    kick: [0, 7, 10],
    snare: [4, 12],
    hat: [2, 6, 10, 14],
    bass: [0, 6, 10],
    mel: [
      [[2, 69, 3], [6, 72, 3], [10, 76, 4], [14, 72, 2]],
      [[2, 72, 3], [6, 69, 4], [12, 74, 3]],
      [[2, 74, 3], [6, 70, 3], [10, 74, 4]],
      [[2, 72, 3], [6, 67, 3], [10, 72, 4], [14, 74, 2]],
    ],
  },
];

// 每个房间一首，速度可以单独改——所以二十九个玩法听起来都不一样，
// 但同一区块（实验 / 街机 / 轻松 / 双人）还是同一个"世界"。
const SCENES = {
  home: { track: 'neon' },
  lab: { track: 'lab' },
  orbit: { track: 'lab', bpm: 72 },
  echo: { track: 'drift' },
  physics: { track: 'lab', bpm: 70 },
  training: { track: 'lab', bpm: 82 },
  paradox: { track: 'lab', bpm: 76 },
  detective: { track: 'retro', bpm: 80 },
  maze: { track: 'drift', bpm: 72 },
  exam: { track: 'lab', bpm: 66 },
  rogue: { track: 'arcade', bpm: 126 },
  camera: { track: 'drift', bpm: 68 },

  arcade: { track: 'arcade' },
  stack: { track: 'arcade', bpm: 116 },
  rain: { track: 'pixel', bpm: 132 },
  pulse: { track: 'arcade', bpm: 128 },
  snap: { track: 'pixel', bpm: 146 },
  snake: { track: 'pixel', bpm: 138 },
  merge: { track: 'tram', bpm: 96 },

  kids: { track: 'candy' },
  mole: { track: 'candy', bpm: 132 },
  catch: { track: 'candy', bpm: 120 },
  hop: { track: 'candy', bpm: 126 },
  match3: { track: 'candy', bpm: 110 },
  memory: { track: 'tram', bpm: 88 },
  slide: { track: 'study', bpm: 78 },
  piano: { track: 'drift', bpm: 60 },
  doodle: { track: 'study', bpm: 70 },
  spot: { track: 'retro', bpm: 84 },
  clap: { track: 'drift', bpm: 64 },
  daily: { track: 'study' },
  report: { track: 'study', bpm: 66 },

  duo: { track: 'neon', bpm: 112 },
  'duel-snake': { track: 'arcade', bpm: 132 },
  'duel-pong': { track: 'pixel', bpm: 136 },
  'duel-snap': { track: 'candy', bpm: 140 },
  'duel-2048': { track: 'retro', bpm: 90 },

  board: { track: 'tram', bpm: 86 },
};

// ---------------------------------------------------------------- 状态

function read() {
  const fallback = { on: true, track: 'neon', vol: 0.5, auto: true };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return fallback;
    return {
      on: raw.on !== false,
      track: typeof raw.track === 'string' ? raw.track : 'neon',
      vol: Math.min(1, Math.max(0, Number(raw.vol ?? 0.5) || 0)),
      auto: raw.auto !== false,
    };
  } catch {
    return fallback;
  }
}

const state = read();
if (state.track === 'custom') state.track = 'neon';

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      on: state.on, track: state.track, vol: state.vol, auto: state.auto,
    }));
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
let swapTimer = 0;
let step = 0;
let nextTime = 0;
let playing = false;
let active = null; // { def, bpm }
let sceneKey = 'home';
let audioEl = null;
let audioUrl = null;
let localName = '';
let boostUntil = 0;
let boostTimer = 0;

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const byId = (id) => TRACKS.find((t) => t.id === id) || TRACKS[0];

// 用 performance.now() 而不是 audio 时钟：这个标记要在没有音频上下文时也能读
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// 只在"真的在出声的合成曲"上才算升档；本机文件不归这里管
function boosting() {
  return boostUntil > clock() && playing && !audioEl;
}

// 每一步多长：升档期间整首会稍微跑快一点
function stepDurOf() {
  const bpm = active.bpm * (boosting() ? BOOST_RATE : 1);
  return 60 / bpm / 4;
}

function sceneFor(key) {
  return SCENES[key] || SCENES.home;
}

// 现在应该放哪首、什么速度：自动模式看房间，手动模式看用户选的那首
function want() {
  if (state.auto) {
    const s = sceneFor(sceneKey);
    const def = byId(s.track);
    return { def, bpm: s.bpm || def.bpm };
  }
  const def = byId(state.track);
  return { def, bpm: def.bpm };
}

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

function ramp(value, seconds) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const g = master.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(Math.max(0.0001, g.value), t);
  g.linearRampToValueAtTime(Math.max(0.0001, value), t + seconds);
}

function gainTarget() {
  if (audioEl && state.on) return 0;
  if (!state.on || !playing) return 0;
  // lift 只抬指定的那几首（无鼓氛围曲），其它曲目、音量滑块、破纪录升档都照旧
  const lift = (active && active.def.lift) || 1;
  return state.vol * MAX_GAIN * lift * (boosting() ? BOOST_GAIN : 1);
}

function applyGain(seconds = 0.45) {
  ramp(gainTarget(), seconds);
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

function schedule(at0, i) {
  const s = i % 16;
  const bar = Math.floor(i / 16) % 4;
  const def = active.def;
  const chord = def.chords[bar];
  const stepDur = stepDurOf();
  const hot = boosting();
  // 摇摆：把反拍往后挪一点，听起来是"拖"而不是电子节拍器
  const at = def.swing && s % 2 === 1 ? at0 + stepDur * 0.3 : at0;

  if (!def.soft) {
    if (def.kick.includes(s)) kick(at);
    if (def.snare.includes(s)) noiseHit({ t: at, dur: 0.13, gain: 0.2, type: 'bandpass', freq: 1900 });
    if (def.hat.includes(s)) noiseHit({ t: at, dur: 0.035, gain: 0.06, freq: 7600 });
    // 升档时补一档反拍踏片：节奏密度翻倍，是最容易被"听出来"的那一层
    if (hot && s % 2 === 1) noiseHit({ t: at, dur: 0.028, gain: 0.04, type: 'highpass', freq: 8600 });
  }

  // 长音铺底：每小节一次，撑住和声；氛围曲让长音更靠前
  if (s === 0) {
    const padGain = def.soft ? 0.062 : 0.052;
    chord.n.forEach((m, k) => {
      tone({
        t: at,
        freq: midi(m),
        dur: stepDur * 15.4,
        type: 'triangle',
        gain: padGain - k * 0.004,
        attack: def.soft ? 0.6 : 0.28,
        cutoff: def.soft ? 1600 : 2200,
        send: 0.12,
      });
    });
  }

  // 低音
  if (def.bass.includes(s)) {
    tone({
      t: at,
      freq: midi(chord.b),
      dur: stepDur * (def.soft ? 5.5 : 2.4),
      type: 'sawtooth',
      gain: def.soft ? 0.1 : 0.21,
      attack: 0.008,
      cutoff: 380,
    });
  }

  // 琶音：正拍重、反拍轻，听起来像有人在推；氛围曲只留六成
  const arpIndex = [0, 1, 2, 1, 2, 1, 0, 2][s % 8];
  const arpBase = s % 4 === 0 ? 0.052 : 0.03;
  tone({
    t: at,
    freq: midi(chord.n[arpIndex] + 12),
    dur: stepDur * 1.6,
    type: 'triangle',
    gain: arpBase * (def.soft ? 0.6 : 1) * (hot ? 1.35 : 1),
    attack: 0.006,
    send: def.soft ? 0.5 : 0.34,
  });

  // 主旋律
  const line = def.mel[bar];
  for (const [noteStep, noteMidi, noteLen] of line) {
    if (noteStep !== s) continue;
    const dur = stepDur * noteLen * 0.92;
    tone({
      t: at,
      freq: midi(noteMidi),
      dur,
      type: def.lead,
      gain: (def.soft ? 0.07 : 0.088) * (hot ? 1.15 : 1),
      attack: 0.02,
      cutoff: def.lead === 'square' ? 2600 : 0,
      send: 0.42,
    });
    // 升档：同一句再叠一个高八度，音色一下变亮——这是"升一档"最直接的信号
    if (hot) {
      tone({
        t: at,
        freq: midi(noteMidi + 12),
        dur: dur * 0.94,
        type: def.lead,
        gain: (def.soft ? 0.07 : 0.088) * 0.46,
        attack: 0.018,
        cutoff: def.lead === 'square' ? 3200 : 0,
        send: 0.3,
      });
    }
  }
}

function tick() {
  if (!playing || !ctx || !active) return;
  const now = ctx.currentTime;
  const stepDur = stepDurOf();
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
  if (swapTimer) {
    clearTimeout(swapTimer);
    swapTimer = 0;
  }
  // 换曲/暂停时把"升档"也一起收掉，免得下一首一上来就是跑快的
  if (boostTimer) {
    clearTimeout(boostTimer);
    boostTimer = 0;
  }
  boostUntil = 0;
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
  const w = want();
  if (!active || active.def !== w.def || active.bpm !== w.bpm) {
    active = w;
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

// 换房间：淡出 0.16 秒 → 换曲 → 淡入，不做硬切
function fadeTo(w) {
  if (swapTimer) clearTimeout(swapTimer);
  stopSynth();
  ramp(0, 0.16);
  swapTimer = setTimeout(() => {
    swapTimer = 0;
    if (!state.on || audioEl) return;
    active = w;
    step = 0;
    playSynth();
    paint();
  }, 190);
}

// 破纪录时调一次：接下来几秒整首升一档，然后自然落回来。
// 已经在升档里就不重复叠——接水果、打拍子这种一局破几十次纪录的游戏，
// 否则会越玩越吵、整局都挂在上面，听起来就不像"升一档"了。
export function celebrate(seconds = 6) {
  if (typeof window === 'undefined') return;
  if (!state.on || audioEl || !playing) return;
  if (boosting()) return;
  const span = Math.max(1.5, Number(seconds) || 6) * 1000;
  boostUntil = clock() + span;
  if (boostTimer) clearTimeout(boostTimer);
  boostTimer = setTimeout(() => {
    boostTimer = 0;
    boostUntil = 0;
    applyGain(0.6);
    paint();
  }, span + 40);
  applyGain(0.3);
  paint();
}

// 由路由调用：进哪个房间，自动模式下就换成哪个房间的曲风
export function applyScene(key) {
  sceneKey = key || 'home';
  if (held) return;
  if (!state.auto || audioEl) {
    paint();
    return;
  }
  const w = want();
  if (!state.on) {
    active = w;
    step = 0;
    paint();
    return;
  }
  if (active && active.def === w.def && active.bpm === w.bpm) {
    paint();
    return;
  }
  if (!playing) {
    // 开关开着但还没解锁音频：先把曲目定下来，第一次点击直接从这首开始
    active = w;
    step = 0;
    paint();
    return;
  }
  fadeTo(w);
}

function select(id) {
  if (id === 'custom') {
    panel?.querySelector('#music-file')?.click();
    return;
  }
  if (audioEl) {
    audioEl.pause();
    audioEl = null;
    localName = '';
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  }
  // 手动选了，就不再跟房间换——否则用户的选择会被下一次翻页抢走
  state.auto = false;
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
  const cur = want().def.id;
  const ids = TRACKS.map((t) => t.id);
  select(ids[(ids.indexOf(cur) + 1) % ids.length]);
}

function setAuto(on) {
  const cur = want().def.id;
  state.auto = Boolean(on);
  if (!state.auto) state.track = cur;
  save();
  if (state.auto) {
    if (audioEl) setStatus('本机音乐还在放，停掉它之后才会跟房间换曲。');
    else applyScene(sceneKey);
  }
  paint();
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
  localName = file.name.replace(/\.[^.]+$/, '');
  state.track = 'custom';
  state.on = true;
  save();
  setStatus(`正在放《${localName}》，只在这台电脑上播。`);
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

function paint() {
  const box = document.getElementById('music-box');
  if (!box) return;
  // 按钮上的"在播"要跟真实出声一致：打开开关但还没解锁音频时，不该显示成正在放
  const live = state.on && (playing || Boolean(audioEl));
  box.classList.toggle('is-playing', live);

  const hot = boosting();
  box.classList.toggle('is-boost', hot);
  box.dataset.boost = hot ? '1' : '';

  const cur = active ? active.def : want().def;
  const curBpm = active ? active.bpm : want().bpm;
  box.dataset.track = audioEl ? 'custom' : cur.id;
  box.dataset.bpm = audioEl ? '' : String(curBpm);
  box.dataset.scene = sceneKey;
  box.dataset.auto = state.auto ? '1' : '0';

  const btn = document.getElementById('music-toggle');
  if (btn) {
    btn.setAttribute('aria-pressed', state.on ? 'true' : 'false');
    btn.title = state.on ? '背景音乐：开（点一下暂停）' : '背景音乐：关（点一下开始）';
  }
  if (nameEl) nameEl.textContent = audioEl ? (localName || '本机音乐') : cur.name;

  const vol = document.getElementById('music-vol');
  if (vol && Number(vol.value) !== Math.round(state.vol * 100)) vol.value = String(Math.round(state.vol * 100));

  const auto = document.getElementById('music-auto');
  if (auto) auto.checked = state.auto;

  const scene = document.getElementById('music-scene');
  if (scene) {
    if (audioEl) scene.textContent = '本机音乐优先，不再跟房间换';
    else if (state.auto) scene.textContent = `本房间：${want().def.name} · ${want().bpm} BPM`;
    else scene.textContent = '已固定成这一首，翻页不换';
  }

  panel?.querySelectorAll('.music-row').forEach((row) => {
    row.classList.toggle('on', !audioEl && row.dataset.track === cur.id);
  });
}

function buildPanel() {
  if (!panel) return;
  const list = panel.querySelector('#music-list');
  if (!list || list.childElementCount) return;
  list.innerHTML = TRACKS.map((t, i) => `
      <button type="button" class="music-row" data-track="${t.id}">
        <span class="music-row-index">${String(i + 1).padStart(2, '0')}</span>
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
    if (state.on && !held) play();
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
  panel.querySelector('#music-auto')?.addEventListener('change', (event) => {
    setAuto(event.target.checked);
  });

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

// 影片页要安静：进页时先把它收掉，但不动用户的开关状态。
// 离开影片页再把之前该放的曲接回去。
let held = false;

export function holdMusic() {
  if (held) return;
  held = true;
  disarm();
  if (audioEl) {
    audioEl.pause();
    paint();
    return;
  }
  if (playing) {
    stopSynth();
    ramp(0, 0.2);
  }
  paint();
}

export function releaseMusic() {
  if (!held) return;
  held = false;
  if (audioEl) {
    if (state.on) audioEl.play().catch(() => {});
    return;
  }
  if (state.on && !playing) {
    const w = want();
    active = w;
    step = 0;
    playSynth();
  }
}

// 给别处用：现在有没有在放
export function isMusicOn() {
  return state.on;
}
