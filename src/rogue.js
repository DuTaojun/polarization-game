// 「期末周」界面：菜单 → 八波读数题 → 三选一构筑 → 结算。
// 玩法内核全在 rogue-core.js，这里只负责画、响应输入、把状态映射到 DOM。
import {
  createRun, tick, setAngle, takeEvent, currentWave, readingNow, solutionAngles,
  chooseCard, skipDraft, summary, shareText, cardById, todayKey, dailySeed,
  gradeOf, RARITY_LABEL, isDrifting,
} from './rogue-core.js';
import { readState, recordRogueRun } from './progress.js';
import { sfx } from './audio.js';
import { esc } from './esc.js';
import {
  CW, CH, BEAM_Y, clear, drawBeam, drawElement, drawDetector, drawSource, drawHandle,
  drawTargetLine, drawHoldRing, tintBeam,
} from './render.js';
import { spawnBurst, stepBurst, drawBurst, clearBurst } from './particles.js';

const CONFIG_URL = './data/rogue.json';
const SOURCE_X = 70;
const FIRST_X = 260;
const SECOND_X = 560;
const DETECTOR_X = 820;
const DET_H = 84;
const HANDLE_R = 66;

export async function mountRogue(root) {
  root.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">期末周 · Roguelike 构筑</div>
      <h1>期末周</h1>
      <p>
        八道读数题，一条命。每过一题，从三张「续命卡」里挑一张叠进这一局：
        加时间、放宽绿框、让漂移慢下来，或者赌一把高分。精力掉到 0，假期提前开始。
      </p>
    </div>

    <div class="stage rogue-stage">
      <section class="rogue-menu" id="r-menu">
        <div class="rogue-hero">
          <div class="rogue-hero-copy">
            <span class="rogue-kicker">RUN · 8 WAVES · 12 CARDS</span>
            <h2>一局八题，<br>用八张卡撑到放假。</h2>
            <p>
              题目由种子生成，每个人的第一片方向都不一样。
              你只需要看读数、转手柄；卡牌会把这一局改造成你自己的手感。
            </p>
            <div class="rogue-actions">
              <button type="button" class="primary" id="r-start">开始一局</button>
              <button type="button" id="r-daily">今日挑战</button>
            </div>
            <div class="seed-row">
              <input type="text" id="r-seed-input" maxlength="24" placeholder="输入好友的种子，复现他那局" aria-label="挑战种子">
              <button type="button" id="r-seed-go">挑战</button>
            </div>
            <p class="rogue-seed" id="r-seedline"></p>
          </div>
          <div class="rogue-deck" aria-hidden="true">
            <span class="deck-card c1"><b>☕</b><i>冰美式</i></span>
            <span class="deck-card c2"><b>🎧</b><i>降噪耳机</i></span>
            <span class="deck-card c3"><b>📄</b><i>缓考申请</i></span>
            <span class="deck-glow"></span>
          </div>
        </div>

        <div class="rogue-rules">
          <div><b>01</b><span>转手柄</span><p>把读数推向目标，不用算角度。</p></div>
          <div><b>02</b><span>停住</span><p>读数进绿框后保持一下，进度环走满即通过。</p></div>
          <div><b>03</b><span>叠卡</span><p>每过一题三选一，构筑决定后半场好不好过。</p></div>
        </div>

        <div class="rogue-records" id="r-records"></div>
      </section>

      <section class="rogue-run" id="r-run" hidden>
        <div class="rogue-hud">
          <div class="hud-cell">
            <span class="hud-label">波次</span>
            <strong><span id="r-no">1</span><small> / <span id="r-total">8</span></small></strong>
          </div>
          <div class="rogue-hp">
            <div class="rogue-hp-top">
              <span class="hud-label">精力</span>
              <strong id="r-hpnum">100</strong>
            </div>
            <div class="rogue-hp-bar"><i id="r-hpfill"></i></div>
          </div>
          <div class="hud-cell">
            <span class="hud-label">得分</span>
            <strong id="r-score">0</strong>
          </div>
          <div class="hud-cell">
            <span class="hud-label">连击</span>
            <strong id="r-combo" class="combo-value">×1</strong>
          </div>
          <div class="hud-timer" title="本题剩余时间">
            <div class="hud-timer-fill" id="r-timer"></div>
          </div>
        </div>

        <div class="rogue-build" id="r-build" aria-label="本局构筑"></div>

        <div class="puzzle">
          <div class="puzzle-top">
            <h3 id="r-name">第 1 题</h3>
            <span class="rogue-tier" id="r-tier"></span>
          </div>
          <p id="r-line"></p>
          <div class="goal" id="r-goal"></div>
          <div class="drift-slot"><span class="drift-chip" id="r-drift" hidden></span></div>
        </div>

        <div class="exam-board">
          <div class="canvas-scroll"><canvas id="r-canvas" width="${CW}" height="${CH}" aria-label="期末周光路"></canvas></div>
          <div class="exam-flash" id="r-flash" aria-hidden="true"></div>
          <div class="exam-toast" id="r-toast" aria-hidden="true"></div>
        </div>

        <div class="readout">
          <span class="label">当前亮度</span>
          <strong id="r-value">—</strong>
          <span class="angle" id="r-angle">90.0°</span>
          <span class="target" id="r-target"></span>
        </div>
        <div class="bar" aria-hidden="true">
          <div class="bar-fill" id="r-fill"></div>
          <div class="bar-target" id="r-band"></div>
        </div>
        <label class="angle-slider">
          <span class="slider-label">检偏角</span>
          <input type="range" id="r-slider" min="0" max="180" step="0.1" value="90" aria-label="检偏器角度">
          <output id="r-slider-out" for="r-slider">90.0°</output>
        </label>
        <p class="status" id="r-status" role="status"></p>

        <div class="controls">
          <button type="button" id="r-quit">放弃本局（R）</button>
          <span class="progress" id="r-best">历史最佳 0</span>
          <span class="pill">拖动旋转</span>
          <span class="pill">← → 微调 1°</span>
          <span class="pill">Shift 微调 0.2°</span>
          <span class="pill" id="r-seedcode"></span>
        </div>
      </section>
    </div>

    <div class="draft-overlay" id="r-draft" hidden>
      <div class="draft-panel">
        <div class="draft-head">
          <span class="eyebrow">第 <b id="d-wave">1</b> 题通过 · 精力 <b id="d-hp">100</b></span>
          <h2>选一张，撑过下一题</h2>
          <p>卡牌只影响之后的题目。拿不准就跳过，换 60 分。</p>
          <div class="draft-dots" id="d-dots" aria-hidden="true"></div>
        </div>
        <div class="draft-cards" id="d-cards"></div>
        <button type="button" class="draft-skip" id="d-skip">跳过，+60 分</button>
      </div>
    </div>

    <div class="exam-result" id="r-result" hidden>
      <div class="result-card rogue-result">
        <div class="grade-key" id="rr-key">A</div>
        <h2 id="rr-title">稳稳落地</h2>
        <p id="rr-text"></p>
        <div class="result-stats">
          <div><b id="rr-score">0</b><span>得分</span></div>
          <div><b id="rr-hits">0/8</b><span>通过</span></div>
          <div><b id="rr-hp">0</b><span>剩余精力</span></div>
          <div><b id="rr-combo">×1</b><span>最高连击</span></div>
        </div>
        <div class="rogue-build-list" id="rr-build"></div>
        <div class="rogue-result-actions">
          <button type="button" class="primary" id="rr-again">再来一局</button>
          <button type="button" id="rr-share">复制战绩</button>
          <button type="button" id="rr-menu">回到菜单</button>
        </div>
      </div>
    </div>
  `;

  const $ = (selector) => root.querySelector(selector);
  const canvas = $('#r-canvas');
  const ctx = canvas.getContext('2d');
  const flashEl = $('#r-flash');
  const toastEl = $('#r-toast');
  const draftEl = $('#r-draft');
  const resultEl = $('#r-result');
  const slider = $('#r-slider');

  let config = null;
  try {
    const response = await fetch(CONFIG_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    config = await response.json();
  } catch (error) {
    $('#r-line').textContent = `数据没读到：${error.message}。请用本地服务器打开。`;
    return;
  }

  // 等数据期间用户可能已经切走：画布已经被换下去了，
  // 这时再往上写会写到别的页面上（或者在 null 上抛错），直接放手。
  if (!canvas.isConnected) return;

  const totalWaves = Number(config.maxWaves) || 8;
  $('#r-total').textContent = String(totalWaves);
  $('#r-seedline').textContent = `今日种子 ${dailySeed(todayKey()).replace('daily-', '')} · 同一个种子，同样的八道题`;

  let session = null;
  let raf = 0;
  let last = performance.now();
  let dragging = false;
  let lastTick = 0;
  let flashTimer = 0;
  let toastTimer = 0;
  let lastIndex = -1;
  let buildKey = '';
  let finished = false;
  let shake = 0;
  const particles = [];

  function refreshRecords() {
    const state = readState();
    const best = state.rogue?.best || 0;
    const grade = state.rogue?.grade || '';
    $('#r-best').textContent = `历史最佳 ${best}`;
    const dailyBest = state.rogue?.daily?.[todayKey()] || 0;
    const runs = state.rogue?.runs || 0;
    $('#r-records').innerHTML = `
      <div class="record"><b>${best || '—'}</b><span>历史最高分</span></div>
      <div class="record"><b>${grade ? esc(grade) : '—'}</b><span>最好评级</span></div>
      <div class="record"><b>${dailyBest || '—'}</b><span>今日挑战</span></div>
      <div class="record"><b>${runs}</b><span>总局数</span></div>
    `;
  }
  refreshRecords();

  // ---------- 画布坐标 ----------

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CW,
      y: ((event.clientY - rect.top) / rect.height) * CH,
    };
  }

  function pointerAngle(event) {
    const { x, y } = toCanvas(event);
    return (Math.atan2(-(y - BEAM_Y), x - SECOND_X) * 180) / Math.PI;
  }

  function onDown(event) {
    if (!session || session.status !== 'playing') return;
    const { x, y } = toCanvas(event);
    if (Math.hypot(x - SECOND_X, y - BEAM_Y) > 92) return;
    dragging = true;
    canvas.classList.add('grabbing');
    canvas.setPointerCapture(event.pointerId);
    setAngle(session, pointerAngle(event));
    sfx.tick(1 + session.angle / 360);
  }

  function onMove(event) {
    if (!dragging || !session) return;
    setAngle(session, pointerAngle(event));
    const now = performance.now();
    if (now - lastTick > 55) {
      lastTick = now;
      sfx.tick(1 + session.angle / 360);
    }
  }

  function onUp() {
    dragging = false;
    canvas.classList.remove('grabbing');
  }

  // ---------- 开局与退出 ----------

  function startRun({ daily = false, seed = null } = {}) {
    // 从结算面板点「再来一局」时，上一轮循环还在跑，先停掉再开新的
    if (raf) cancelAnimationFrame(raf);
    session = createRun(config, { daily, seed: seed || undefined });
    finished = false;
    shake = 0;
    clearBurst(particles);
    lastIndex = -1;
    buildKey = '';
    resultEl.hidden = true;
    draftEl.hidden = true;
    $('#r-menu').hidden = true;
    $('#r-run').hidden = false;
    $('#r-best').textContent = `历史最佳 ${readState().rogue?.best || 0}`;
    $('#r-seedcode').textContent = session.daily ? `每日 ${session.dateKey}` : `种子 ${session.seed}`;
    last = performance.now();
    renderWave();
    sfx.clear();
    raf = requestAnimationFrame(frame);
  }

  function quitRun() {
    cancelAnimationFrame(raf);
    raf = 0;
    session = null;
    draftEl.hidden = true;
    resultEl.hidden = true;
    $('#r-run').hidden = true;
    $('#r-menu').hidden = false;
    refreshRecords();
  }

  // ---------- 题面与 HUD ----------

  function renderWave() {
    if (!session) return;
    const wave = currentWave(session);
    if (!wave) return;
    lastIndex = session.waveIndex;
    canvas.dataset.firstAngle = String(wave.firstAngle);
    canvas.dataset.waveIndex = String(session.waveIndex);

    $('#r-no').textContent = String(session.waveIndex + 1);
    $('#r-name').textContent = `第 ${session.waveIndex + 1} 题 · ${wave.name}`;
    $('#r-tier').textContent = wave.boss ? '答辩 · BOSS' : wave.tier;
    $('#r-tier').classList.toggle('boss', wave.boss);
    $('#r-line').textContent = wave.line
      || '把读数停进绿框，保持一下。';

    const bits = [
      `目标 ${wave.target.toFixed(3)} ± ${wave.tolerance.toFixed(3)}`,
      `保持 ${(wave.holdMs / 1000).toFixed(2)} 秒`,
    ];
    if (session.mods.showFirst) bits.push(`第一片 ${wave.firstAngle.toFixed(1)}°`);
    $('#r-goal').textContent = bits.join(' · ');

    const chip = $('#r-drift');
    if (isDrifting(wave)) {
      chip.hidden = false;
      chip.textContent = `第一片在转 ${wave.drift > 0 ? '↻' : '↺'} ${Math.abs(wave.drift).toFixed(1)}°/s`;
      chip.classList.toggle('reverse', wave.drift < 0);
      $('#r-line').textContent = `${wave.line} 它开始转了，跟着追。`;
    } else {
      chip.hidden = true;
    }

    renderBuild();
  }

  function renderBuild() {
    if (!session) return;
    const counts = new Map();
    for (const id of session.cards) counts.set(id, (counts.get(id) || 0) + 1);
    const key = JSON.stringify([...counts.entries()]);
    if (key === buildKey) return;
    buildKey = key;

    const el = $('#r-build');
    if (!counts.size) {
      el.innerHTML = '<span class="build-empty">本局还没有构筑。过一题就能拿第一张。</span>';
      return;
    }
    el.innerHTML = [...counts.entries()].map(([id, n]) => {
      const card = cardById(config, id);
      if (!card) return '';
      return `<span class="build-chip rarity-${card.rarity}" title="${card.text}">
        <b>${card.icon}</b>${card.name}${n > 1 ? `<i>×${n}</i>` : ''}
      </span>`;
    }).join('') + (session.mods.shield
      ? `<span class="build-shield">🛡 免死 ×${session.mods.shield}</span>`
      : '');
  }

  function flash(kind) {
    flashEl.className = `exam-flash on ${kind}`;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => { flashEl.className = 'exam-flash'; }, 520);
  }

  function toast(text, kind = 'hit') {
    toastEl.textContent = text;
    toastEl.className = `exam-toast on ${kind}`;
    void toastEl.offsetWidth;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.className = 'exam-toast'; }, 760);
  }

  // ---------- 抽卡 ----------

  function showDraft() {
    if (!session || session.status !== 'draft') return;
    $('#d-wave').textContent = String(session.waveIndex + 1);
    $('#d-hp').textContent = String(session.hp);
    $('#d-dots').innerHTML = session.waves.map((_, i) => {
      const state = i < session.waveIndex ? 'done' : (i === session.waveIndex ? 'now' : '');
      return `<i class="${state}"></i>`;
    }).join('');
    const wrap = $('#d-cards');
    wrap.innerHTML = session.options.map((card, i) => `
      <button type="button" class="draft-card rarity-${card.rarity}" data-card="${card.id}" style="animation-delay:${i * 70}ms">
        <span class="draft-top">
          <span class="draft-icon">${card.icon}</span>
          <span class="draft-rarity">${RARITY_LABEL[card.rarity] || '卡牌'}</span>
        </span>
        <strong>${card.name}</strong>
        <p>${card.text}</p>
        <span class="draft-pick">选这张 <small>${i + 1}</small></span>
      </button>
    `).join('');
    wrap.querySelectorAll('.draft-card').forEach((button) => {
      button.addEventListener('click', () => pickCard(button.dataset.card));
    });
    draftEl.hidden = false;
    sfx.click();
  }

  function pickCard(id) {
    if (!session || session.status !== 'draft') return;
    if (!chooseCard(session, id, config)) return;
    draftEl.hidden = true;
    sfx.clear();
    const card = cardById(config, id);
    toast(`${card.icon} ${card.name}`, 'card');
    renderWave();
    last = performance.now();
  }

  function skip() {
    if (!session || session.status !== 'draft') return;
    skipDraft(session);
    draftEl.hidden = true;
    renderWave();
    last = performance.now();
  }

  // ---------- 结算 ----------

  function finish() {
    if (!session || finished) return;
    finished = true;
    const data = summary(session, config);
    const saved = recordRogueRun(data.score, data.grade.key, {
      daily: session.daily,
      dateKey: session.dateKey,
      hits: data.hits,
      total: data.total,
    });

    $('#rr-key').textContent = data.grade.key;
    $('#rr-key').dataset.grade = data.grade.key;
    $('#rr-title').textContent = data.status === 'won' ? data.grade.title : '提前放假';
    $('#rr-text').textContent = data.status === 'won'
      ? data.grade.text
      : `精力在「${session.waves[data.reached - 1]?.name || '某一题'}」耗尽了。你撑到了第 ${data.reached} 题。`;
    $('#rr-score').textContent = String(data.score);
    $('#rr-hits').textContent = `${data.hits}/${data.total}`;
    $('#rr-hp').textContent = String(data.hp);
    $('#rr-combo').textContent = String(data.maxCombo);

    $('#rr-build').innerHTML = data.cards.length
      ? `<div class="build-list-title">本局构筑</div><div class="build-list">${data.cards.map((c) => `<span class="build-chip rarity-${c.rarity}"><b>${c.icon}</b>${c.name}</span>`).join('')}</div>`
      : '<div class="build-list-title">本局一张卡都没拿，纯手感。</div>';

    resultEl.hidden = false;
    $('#r-best').textContent = `历史最佳 ${saved.best}`;
    sfx.grade(data.grade.key);
    root.querySelector('#rr-share').textContent = '复制战绩';
  }

  async function copyShare() {
    if (!session) return;
    const text = shareText(session, config);
    const button = $('#rr-share');
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = '已复制，去群里发';
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        button.textContent = '已复制，去群里发';
      } catch {
        button.textContent = '复制失败，手动截图吧';
      }
      area.remove();
    }
  }

  // ---------- 绘制 ----------

  function draw() {
    if (!session) return;
    const wave = currentWave(session);
    if (!wave) return;
    const elapsed = session.questionMs;
    const value = readingNow(session);
    const progress = Math.min(1, session.hold / wave.holdMs);
    const band = session.moved && Math.abs(value - wave.target) <= wave.tolerance;

    clear(ctx, performance.now() / 1000);
    ctx.save();
    if (shake > 0.4) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    drawBeam(ctx, SOURCE_X + 26, FIRST_X, 1);
    drawBeam(ctx, FIRST_X, SECOND_X, 0.5);
    drawBeam(ctx, SECOND_X, DETECTOR_X, value);

    drawSource(ctx, SOURCE_X, BEAM_Y);
    // 漂移题：第一片每帧都在转，玩家看得见「题在动」
    drawElement(ctx, FIRST_X, BEAM_Y, 'polarizer', wave.firstAngle + (wave.drift * elapsed) / 1000, {
      locked: true,
      showAngle: true,
    });
    drawElement(ctx, SECOND_X, BEAM_Y, 'polarizer', session.angle, {
      showAngle: true,
      active: dragging,
      handle: true,
    });
    drawHandle(ctx, SECOND_X, BEAM_Y, session.angle, HANDLE_R);
    drawTargetLine(ctx, DETECTOR_X, wave.target, DET_H);
    drawDetector(ctx, DETECTOR_X, BEAM_Y, value, { showValue: true, height: DET_H });

    if (session.status === 'playing' && band) {
      tintBeam(ctx, SECOND_X, DETECTOR_X, '46, 230, 168', 0.3);
      drawHoldRing(ctx, SECOND_X, BEAM_Y, progress, 52, session.paused ? '#5ce1ff' : '#2ee6a8');
    }

    drawBurst(ctx, particles);
    ctx.restore();
  }

  // ---------- 每帧 ----------

  function updateHud() {
    if (!session) return;
    const wave = currentWave(session);
    const hpRatio = Math.max(0, Math.min(1, session.hp / session.maxHp));
    $('#r-hpnum').textContent = String(Math.max(0, session.hp));
    $('#r-hpfill').style.width = `${hpRatio * 100}%`;
    $('#r-hpfill').classList.toggle('low', hpRatio <= 0.3);
    $('#r-score').textContent = String(session.score);
    const mult = Math.min(config.maxMultiplier || 5, 1 + Math.floor(session.combo / 2));
    $('#r-combo').textContent = `×${mult}`;
    $('#r-combo').classList.toggle('hot', session.combo >= 4);

    const status = $('#r-status');
    status.classList.remove('pass', 'done', 'warn');
    if (!wave) return;

    const value = readingNow(session);
    const ratio = wave.limitMs > 0 ? Math.max(0, Math.min(1, session.timeLeftMs / wave.limitMs)) : 0;
    const timer = $('#r-timer');
    timer.style.width = `${ratio * 100}%`;
    timer.classList.toggle('danger', ratio < 0.28);

    $('#r-value').textContent = value.toFixed(3);
    $('#r-angle').textContent = `${session.angle.toFixed(1)}°`;
    $('#r-target').textContent = `目标 ${wave.target.toFixed(3)} ± ${wave.tolerance.toFixed(3)}`;
    // 滑块和画布是同一个角度，手机上没有精细拖拽也能调
    slider.value = session.angle.toFixed(1);
    $('#r-slider-out').textContent = `${session.angle.toFixed(1)}°`;

    const bandLo = Math.max(0, Math.min(100, (wave.target - wave.tolerance) * 100));
    const bandHi = Math.max(0, Math.min(100, (wave.target + wave.tolerance) * 100));
    $('#r-fill').style.width = `${Math.max(0, Math.min(100, value * 100))}%`;
    $('#r-band').style.left = `${bandLo}%`;
    $('#r-band').style.width = `${bandHi - bandLo}%`;

    const inNow = session.moved && Math.abs(value - wave.target) <= wave.tolerance;
    const hintOn = session.mods.hintMs > 0 && session.questionMs < session.mods.hintMs;

    if (inNow) {
      status.classList.add('pass');
      status.textContent = session.paused
        ? `时间暂停中… 还差 ${Math.max(0, (wave.holdMs - session.hold) / 1000).toFixed(1)} 秒`
        : `保持住… 还差 ${Math.max(0, (wave.holdMs - session.hold) / 1000).toFixed(1)} 秒`;
    } else if (hintOn) {
      status.textContent = value < wave.target ? '↑ 押题卷：往亮的方向转' : '↓ 押题卷：往暗的方向转';
    } else if (value < wave.target) {
      status.textContent = isDrifting(wave) ? '读数偏低，而且还在漂——往上追。' : '读数偏低，再转一点让它更亮。';
    } else {
      status.textContent = isDrifting(wave) ? '读数偏高，反向追回去。' : '读数偏高，往回转让它更暗。';
    }
  }

  function onEvent() {
    const event = takeEvent(session);
    if (event === 'clear') {
      flash('hit');
      toast(`+${session.lastGain}`);
      sfx.hit(session.combo);
      spawnBurst(particles, DETECTOR_X, BEAM_Y, { count: 26, color: '46, 230, 168', speed: 220 });
      const comboEl = $('#r-combo');
      comboEl.classList.remove('bump');
      void comboEl.offsetWidth;
      comboEl.classList.add('bump');
    } else if (event === 'miss') {
      flash('miss');
      toast(`−${session.lastDamage} 精力`, 'miss');
      sfx.miss();
      shake = 12;
      spawnBurst(particles, SECOND_X, BEAM_Y, { count: 16, color: '255, 70, 100', speed: 130 });
    } else if (event === 'shield') {
      toast('🛡 免死生效', 'shield');
      sfx.clear();
      spawnBurst(particles, SECOND_X, BEAM_Y, { count: 20, color: '92, 225, 255', speed: 160 });
      session.shieldFlash = false;
      renderBuild();
    } else if (event === 'dead') {
      flash('miss');
      shake = 20;
      toast('精力耗尽', 'miss');
      sfx.miss();
    }
  }

  function frame(now) {
    if (!session) return;
    const dt = Math.min(now - last, 90);
    last = now;

    if (session.status === 'playing') {
      tick(session, dt, config);
      onEvent();
    }

    // 进入下一题（或抽完卡）时刷新题面
    if (session.waveIndex !== lastIndex && session.status !== 'draft') renderWave();
    if (session.status === 'draft' && draftEl.hidden) showDraft();
    if ((session.status === 'won' || session.status === 'lost') && !finished) finish();

    stepBurst(particles, dt);
    shake *= Math.pow(0.86, dt / 16.67);
    draw();
    updateHud();

    raf = requestAnimationFrame(frame);
  }

  // ---------- 输入 ----------

  const onKey = (event) => {
    const key = event.key;
    if (!session) return;
    if (key === 'r' || key === 'R') {
      quitRun();
      return;
    }
    if (session.status === 'draft' && ['1', '2', '3'].includes(key)) {
      const card = session.options[Number(key) - 1];
      if (card) pickCard(card.id);
      return;
    }
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    if (session.status !== 'playing') return;
    event.preventDefault();
    const step = event.shiftKey ? 0.2 : 1;
    setAngle(session, session.angle + (key === 'ArrowRight' ? step : -step));
    sfx.tick(1 + session.angle / 360);
  };

  slider.addEventListener('input', () => {
    if (!session || session.status !== 'playing') return;
    setAngle(session, Number(slider.value));
    const now = performance.now();
    if (now - lastTick > 55) {
      lastTick = now;
      sfx.tick(1 + session.angle / 360);
    }
  });

  $('#r-start').addEventListener('click', () => startRun());
  $('#r-daily').addEventListener('click', () => startRun({ daily: true }));
  $('#r-seed-go').addEventListener('click', () => {
    const value = $('#r-seed-input').value.trim();
    if (!value) {
      $('#r-seed-input').focus();
      return;
    }
    startRun({ seed: value });
  });
  $('#r-seed-input').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    $('#r-seed-go').click();
  });
  $('#r-quit').addEventListener('click', quitRun);
  $('#d-skip').addEventListener('click', skip);
  $('#rr-again').addEventListener('click', () => {
    resultEl.hidden = true;
    startRun();
  });
  $('#rr-share').addEventListener('click', copyShare);
  $('#rr-menu').addEventListener('click', quitRun);

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey);

  // 分享链接 #rogue?seed=xxx 直接开进那一局
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const urlSeed = params.get('seed');
  if (urlSeed) {
    $('#r-seed-input').value = urlSeed;
    startRun({ seed: urlSeed });
  }

  // 给自动化测试留一个只读入口：当前题的两个解析解
  window.__rogue = {
    peek: () => {
      if (!session) return null;
      const wave = currentWave(session);
      if (!wave) return null;
      return {
        status: session.status,
        waveIndex: session.waveIndex,
        solutions: solutionAngles(wave),
        target: wave.target,
        tolerance: wave.tolerance,
        scale: gradeOf(session.hits, session.waves.length, session.hp),
      };
    },
  };

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    clearTimeout(flashTimer);
    clearTimeout(toastTimer);
    delete window.__rogue;
  };
}
