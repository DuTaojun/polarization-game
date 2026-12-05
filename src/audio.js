// 音效：全部用 WebAudio 现场合成，不引入任何音频文件。
// 目标不是"配乐"，而是仪器的手感——转手柄的刻度声、命中的短促上扬、超时的闷掉。
// 任何异常都静默跳过：没有声音不影响玩法。

const KEY = 'polarization.audio.muted';

let ctx = null;
let master = null;
let muted = readMuted();
const listeners = new Set();

function readMuted() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, muted ? '1' : '0');
  } catch {
    // 隐私模式下写不进去，静音只在本局有效
  }
}

function context() {
  if (muted || typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;

  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.13;
    // 削一点高频，听感更接近仪器而不是蜂鸣器
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 4200;
    shelf.gain.value = -7;
    master.connect(shelf);
    shelf.connect(ctx.destination);
  }
  // 浏览器要求先有用户手势，resume 可能被拒绝，忽略即可
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// 一个带包络的短音。to 给了就做频率滑音。
function tone({ freq, to = null, dur = 0.09, type = 'sine', gain = 0.6, delay = 0 }) {
  const ac = context();
  if (!ac) return;
  try {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);

    const attack = Math.min(0.012, dur / 3);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(env).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  } catch {
    // 音频节点创建失败就算了
  }
}

export const sfx = {
  // 转手柄的刻度声。caller 负责限频，否则每秒几十次会糊成噪音。
  tick(pitch = 1) {
    tone({ freq: 1500 * pitch, to: 1100 * pitch, dur: 0.028, type: 'square', gain: 0.18 });
  },
  // 命中：连击越高，第二个音越高，形成"越打越顺"的听觉反馈
  hit(combo = 1) {
    const step = Math.min(combo, 8);
    tone({ freq: 620 + step * 26, to: 900 + step * 34, dur: 0.1, type: 'triangle', gain: 0.55 });
    tone({ freq: 1180 + step * 40, dur: 0.07, type: 'sine', gain: 0.22, delay: 0.055 });
  },
  // 超时：向下滑的低音，闷掉，不刺耳
  miss() {
    tone({ freq: 240, to: 92, dur: 0.22, type: 'sawtooth', gain: 0.3 });
  },
  // 过关：三连音上行
  clear() {
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      tone({ freq, dur: 0.14, type: 'triangle', gain: 0.42, delay: i * 0.085 });
    });
  },
  // 结算：按评级给不同长度的小旋律
  grade(key = 'B') {
    const lines = {
      S: [523.25, 659.25, 783.99, 1046.5],
      A: [523.25, 659.25, 783.99],
      B: [493.88, 587.33, 739.99],
      C: [440, 523.25],
      D: [349.23, 293.66],
    };
    (lines[key] || lines.B).forEach((freq, i) => {
      tone({ freq, dur: 0.2, type: 'sine', gain: 0.4, delay: i * 0.11 });
    });
  },
  // 界面点击：很轻，只在必要时用
  click() {
    tone({ freq: 880, to: 660, dur: 0.045, type: 'sine', gain: 0.22 });
  },
  // 节奏游戏的两件套：底鼓给拍点，擦片补八分音符
  kick() {
    tone({ freq: 148, to: 44, dur: 0.17, type: 'sine', gain: 0.42 });
  },
  hat() {
    tone({ freq: 5400, to: 3600, dur: 0.028, type: 'square', gain: 0.05 });
  },
  // 童趣区：任意音高的单音，音阶琴和翻牌配对用
  note(freq, { dur = 0.7, gain = 0.5, type = 'triangle', delay = 0 } = {}) {
    tone({ freq, dur, type, gain, delay });
  },
  // 很轻的「啵」：打地鼠、接住水果
  pop(pitch = 1) {
    tone({ freq: 520 * pitch, to: 900 * pitch, dur: 0.09, type: 'triangle', gain: 0.5 });
  },
  // 配对成功：两音上行
  pair() {
    tone({ freq: 659.25, dur: 0.12, type: 'triangle', gain: 0.4 });
    tone({ freq: 987.77, dur: 0.16, type: 'sine', gain: 0.3, delay: 0.085 });
  },
  // 连击音阶：第 1 下最低，往上一个一个爬，八下封顶。
  // 用五声音阶（宫商角徵羽）而不是半音，怎么连都不会难听；断了从最低重新爬。
  // 这是童趣区最划算的一处改动：孩子不需要看数字，就知道自己"连起来了"。
  ladder(step = 1) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const i = Math.max(0, Math.min(scale.length - 1, step - 1));
    tone({ freq: scale[i], dur: 0.1, type: 'triangle', gain: 0.44 });
    tone({ freq: scale[i] * 2, dur: 0.06, type: 'sine', gain: 0.14, delay: 0.03 });
  },
  // 点错了 / 掉了：一个短促下坠的"噗"，不刺耳，也不带惩罚感
  nope() {
    tone({ freq: 300, to: 190, dur: 0.13, type: 'sine', gain: 0.3 });
    tone({ freq: 150, to: 96, dur: 0.16, type: 'triangle', gain: 0.2, delay: 0.05 });
  },
  // 一局结束的小旋律：好就往上收，一般就平平地落回来
  finish(good = true) {
    const line = good ? [523.25, 659.25, 880, 1046.5] : [493.88, 440, 392];
    line.forEach((freq, i) => {
      tone({ freq, dur: 0.18, type: 'sine', gain: 0.38, delay: i * 0.1 });
    });
  },
  // 相机快门：反光板抬起 + 帘幕落下，两声很短，第二声更低
  shutter() {
    tone({ freq: 2100, to: 720, dur: 0.035, type: 'square', gain: 0.24 });
    tone({ freq: 1200, to: 380, dur: 0.05, type: 'square', gain: 0.18, delay: 0.048 });
  },
};

export function isMuted() {
  return muted;
}

function emit() {
  listeners.forEach((fn) => {
    try {
      fn(muted);
    } catch {
      // 订阅者自己的问题，不影响别人
    }
  });
}

export function setMuted(next) {
  muted = Boolean(next);
  persist();
  if (!muted) {
    context();
    sfx.click();
  }
  emit();
}

export function toggleMuted() {
  setMuted(!muted);
  return muted;
}

export function onMuteChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function paint(button) {
  if (!button) return;
  button.classList.toggle('is-muted', muted);
  button.setAttribute('aria-pressed', muted ? 'true' : 'false');
  button.title = muted ? '音效已关闭（M 打开）' : '音效已开启（M 关闭）';
  const text = button.querySelector('.sound-text');
  if (text) text.textContent = muted ? '静音' : '音效';
}

// 在 app 启动时调用一次：接上静音按钮、M 快捷键，以及"首次交互后解锁音频"。
export function installAudio() {
  const button = document.getElementById('sound-toggle');
  paint(button);
  onMuteChange(() => paint(button));

  button?.addEventListener('click', () => {
    toggleMuted();
  });

  // 浏览器策略：必须在用户手势里才能启动 AudioContext。
  // 用一次性监听解锁，之后所有音效随时可用。
  const unlock = () => {
    if (!muted) context();
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'm' && event.key !== 'M') return;
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    toggleMuted();
  });
}
