// 每个游戏页左上角一个「退出去」的口子：一个链接 + Esc。
// 入口统一由 app.js 注入，二十几个游戏模块不用各自记得加返回键，
// 也就不会出现"某一款进去出不来"的情况。
//
// 三个房间的语气不同：实验室是青，街机厅是薄荷，童趣区是粉——
// 孩子认颜色比认字快，看到粉色就知道"这是回我自己的地方"。

export const BACK = {
  // 偏振实验室的七种玩法
  training: ['lab', '回偏振实验室', 'lab'],
  paradox: ['lab', '回偏振实验室', 'lab'],
  detective: ['lab', '回偏振实验室', 'lab'],
  maze: ['lab', '回偏振实验室', 'lab'],
  exam: ['lab', '回偏振实验室', 'lab'],
  rogue: ['lab', '回偏振实验室', 'lab'],
  camera: ['lab', '回偏振实验室', 'lab'],
  // 街机厅的六款
  stack: ['arcade', '回街机厅', 'arcade'],
  rain: ['arcade', '回街机厅', 'arcade'],
  pulse: ['arcade', '回街机厅', 'arcade'],
  snap: ['arcade', '回街机厅', 'arcade'],
  snake: ['arcade', '回街机厅', 'arcade'],
  merge: ['arcade', '回街机厅', 'arcade'],
  // 童趣区的八款
  mole: ['kids', '回童趣区', 'kids'],
  catch: ['kids', '回童趣区', 'kids'],
  hop: ['kids', '回童趣区', 'kids'],
  match3: ['kids', '回童趣区', 'kids'],
  memory: ['kids', '回童趣区', 'kids'],
  slide: ['kids', '回童趣区', 'kids'],
  piano: ['kids', '回童趣区', 'kids'],
  doodle: ['kids', '回童趣区', 'kids'],
  spot: ['kids', '回童趣区', 'kids'],
  clap: ['kids', '回童趣区', 'kids'],
  // 双人区四款
  'duel-snake': ['duo', '回双人区', 'duo'],
  'duel-pong': ['duo', '回双人区', 'duo'],
  'duel-snap': ['duo', '回双人区', 'duo'],
  'duel-2048': ['duo', '回双人区', 'duo'],
};

export function roomExitHTML(key) {
  // 每日一局是"从童趣区借来的拼图"，退出去应该回每日页，不是街机厅
  if (key === 'slide' && (location.hash.split('?')[1] || '').includes('daily=1')) {
    return `
      <div class="room-exit-wrap kids">
        <a class="room-exit" href="#daily" aria-label="回每日一局（按 Esc 也可以）">
          <span class="room-exit-arrow" aria-hidden="true">←</span>
          <span class="room-exit-label">回每日一局</span>
          <kbd>Esc</kbd>
        </a>
      </div>`;
  }
  const item = BACK[key];
  if (!item) return '';
  const [back, label, tone] = item;
  return `
    <div class="room-exit-wrap ${tone}">
      <a class="room-exit" href="#${back}" aria-label="${label}（按 Esc 也可以）">
        <span class="room-exit-arrow" aria-hidden="true">←</span>
        <span class="room-exit-label">${label}</span>
        <kbd>Esc</kbd>
      </a>
    </div>`;
}

// 挂在 window 上的 Esc：所有游戏共用一份，切页面时只换 activeKey。
export function installExitKey(getKey) {
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
    // 启动闪屏自己吃掉任意键（它是"点/按开始"），这一下不该把人踢出房间
    if (document.querySelector('.ss:not(.is-out)')) return;
    const key = getKey();
    if (key === 'slide' && (location.hash.split('?')[1] || '').includes('daily=1')) {
      event.preventDefault();
      location.hash = '#daily';
      return;
    }
    const item = BACK[key];
    if (!item) return;
    event.preventDefault();
    location.hash = `#${item[0]}`;
  });
}
