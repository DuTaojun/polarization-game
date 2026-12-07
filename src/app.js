// 游戏集入口：按 hash 切换模式，每个模式模块导出 mount(root)，可能返回清理函数。
import { renderHome } from './home.js';
import { renderLab } from './lab.js';
import { renderArcade } from './arcade.js';
import { renderKids } from './kids.js';
import { renderDuo } from './duo.js';
import { renderBoard } from './board.js';
import { renderAccount, tick as accountTick } from './account.js';
import { renderFilm } from './film.js';
import { mountOrbit } from './orbit.js';
import { mountEcho } from './echo.js';
import { mountStack } from './stack.js';
import { mountRain } from './rain.js';
import { mountPulse } from './pulse.js';
import { mountSnap } from './snap.js';
import { mountSnake } from './snake.js';
import { mountMerge } from './merge.js';
import { mountMole } from './mole.js';
import { mountCatch } from './catch.js';
import { mountHop } from './hop.js';
import { mountMatch3 } from './match3.js';
import { mountMemory } from './memory.js';
import { mountSlide } from './slide.js';
import { mountPiano } from './piano.js';
import { mountDoodle } from './doodle.js';
import { mountSpot } from './spot.js';
import { mountClap } from './clap.js';
import { mountDuelSnake } from './duel-snake.js';
import { mountDuelPong } from './duel-pong.js';
import { mountDuelSnap } from './duel-snap.js';
import { mountDuel2048 } from './duel-2048.js';
import { renderDaily } from './daily.js';
import { renderReport } from './report.js';
import { mountTraining } from './training.js';
import { mountParadox } from './paradox.js';
import { mountDetective } from './detective.js';
import { mountMaze } from './maze.js';
import { mountExam } from './exam.js';
import { mountRogue } from './rogue.js';
import { mountCamera } from './camera.js';
import { mountPhysicsNotes } from './physics-page.js';
import { installFx } from './fx.js';
import { installAudio } from './audio.js';
import { installMusic, applyScene, holdMusic, releaseMusic } from './music.js';
import { playBoot } from './boot.js';
import { installExitKey, roomExitHTML } from './room-exit.js';
import { startKidClock } from './kid-time.js';
import { installSugar } from './kid-sugar.js';

const ROUTES = {
  home: renderHome,
  lab: renderLab,
  arcade: renderArcade,
  kids: renderKids,
  duo: renderDuo,
  board: renderBoard,
  account: renderAccount,
  orbit: mountOrbit,
  echo: mountEcho,
  stack: mountStack,
  rain: mountRain,
  pulse: mountPulse,
  snap: mountSnap,
  snake: mountSnake,
  merge: mountMerge,
  mole: mountMole,
  catch: mountCatch,
  hop: mountHop,
  match3: mountMatch3,
  memory: mountMemory,
  slide: mountSlide,
  piano: mountPiano,
  doodle: mountDoodle,
  spot: mountSpot,
  clap: mountClap,
  'duel-snake': mountDuelSnake,
  'duel-pong': mountDuelPong,
  'duel-snap': mountDuelSnap,
  'duel-2048': mountDuel2048,
  daily: renderDaily,
  report: renderReport,
  training: mountTraining,
  paradox: mountParadox,
  detective: mountDetective,
  maze: mountMaze,
  exam: mountExam,
  rogue: mountRogue,
  camera: mountCamera,
  physics: mountPhysicsNotes,
  film: renderFilm,
};

const view = document.querySelector('#view');
let dispose = null;
let token = 0;
let activeKey = 'home';

// 实验室里的七个模式共用顶级导航里的「偏振实验室」入口，进到里面时高亮它
const LAB_KEYS = new Set(['training', 'paradox', 'detective', 'maze', 'exam', 'rogue', 'camera']);
// 街机厅同理：六款游戏的页面高亮「街机厅」
const ARCADE_KEYS = new Set(['stack', 'rain', 'pulse', 'snap', 'snake', 'merge']);
// 轻松区：十款小游戏的页面高亮「轻松区」
const KID_KEYS = new Set(['mole', 'catch', 'hop', 'match3', 'memory', 'slide', 'piano', 'doodle', 'spot', 'clap', 'daily', 'report']);
// 只有这十款是"在玩"，每日一局和成绩单不计入玩的时长
const KID_GAME_KEYS = new Set(['mole', 'catch', 'hop', 'match3', 'memory', 'slide', 'piano', 'doodle', 'spot', 'clap']);
// 双人区：四款对战页高亮「双人区」
const DUO_KEYS = new Set(['duel-snake', 'duel-pong', 'duel-snap', 'duel-2048']);

async function route() {
  const current = ++token;
  const name = (location.hash || '#home').slice(1).split('?')[0];
  const key = ROUTES[name] ? name : 'home';
  activeKey = key;
  // 每个房间有自己的曲风：进哪一间就换哪一间的（用户固定成某一首时不换）
  // 影片页例外：片子自己有声音，先把背景乐让开，离开再接回
  if (key === 'film') holdMusic();
  else { applyScene(key); releaseMusic(); }
  const navKey = LAB_KEYS.has(key) ? 'lab'
    : ARCADE_KEYS.has(key) ? 'arcade'
      : KID_KEYS.has(key) ? 'kids'
        : DUO_KEYS.has(key) ? 'duo'
          : key;

  if (typeof dispose === 'function') dispose();
  dispose = null;
  // 切走时收起还开着的起名弹层（它是挂在 body 上的，不会随 view 一起被换掉）
  document.querySelector('.kid-profile-overlay')?.remove();

  document.querySelectorAll('.nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === navKey);
  });
  // 窄屏导航是横向滑动的，直接深链到靠后的版块时把当前项滚进视野
  const nav = document.querySelector('.nav');
  const activeNav = nav?.querySelector('a.active');
  if (nav && activeNav && nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft = activeNav.offsetLeft - (nav.clientWidth - activeNav.offsetWidth) / 2;
  }
  // 让个别模式（比如取景器）可以有自己的版心宽度
  document.body.dataset.route = key;

  const result = await ROUTES[key](view);
  // 如果等待期间用户又切了模式，放弃这次的结果，避免旧循环操作已删除的 DOM
  if (current !== token) {
    if (typeof result === 'function') result();
    return;
  }
  // 轻松区的十款才计"玩了多久"；门厅、每日一局、成绩单不计
  const stopClock = KID_GAME_KEYS.has(key) ? startKidClock(key) : null;
  // 指头糖霜：一层透明画布，哪款游戏都自动有
  const stopSugar = KID_GAME_KEYS.has(key) ? installSugar(view.querySelector('.play-stage')) : null;
  if (typeof result === 'function' || stopClock || stopSugar) {
    dispose = () => {
      if (typeof result === 'function') result();
      if (stopClock) stopClock();
      if (stopSugar) stopSugar();
    };
  }

  // 游戏页统一补一个退出口。放在挂载之后，因为模块会整体替换 view 的内容。
  view.insertAdjacentHTML('afterbegin', roomExitHTML(key));

  // 入场动画：重放一次，让切模式有"换场景"的手感
  view.classList.remove('enter');
  void view.offsetWidth;
  view.classList.add('enter');

  window.scrollTo({ top: 0 });

  // 已登录存档码的话，切页面时顺手把新纪录传上去（限流 25 秒，失败静默）
  accountTick();
}

// 先挂开机遮罩，再渲染首屏；菜单在背后准备好之后才允许淡出
const boot = playBoot();

window.addEventListener('hashchange', route);
installFx();
installAudio();
installMusic();
installExitKey(() => activeKey);
route().then(() => boot.ready());
