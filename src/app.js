// 游戏集入口：按 hash 切换模式，每个模式模块导出 mount(root)，可能返回清理函数。
import { renderHome } from './home.js';
import { renderLab } from './lab.js';
import { mountOrbit } from './orbit.js';
import { mountEcho } from './echo.js';
import { mountStack } from './stack.js';
import { mountRain } from './rain.js';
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
import { playBoot } from './boot.js';

const ROUTES = {
  home: renderHome,
  lab: renderLab,
  orbit: mountOrbit,
  echo: mountEcho,
  stack: mountStack,
  rain: mountRain,
  training: mountTraining,
  paradox: mountParadox,
  detective: mountDetective,
  maze: mountMaze,
  exam: mountExam,
  rogue: mountRogue,
  camera: mountCamera,
  physics: mountPhysicsNotes,
};

const view = document.querySelector('#view');
let dispose = null;
let token = 0;

// 实验室里的七个模式共用顶级导航里的「偏振实验室」入口，进到里面时高亮它
const LAB_KEYS = new Set(['training', 'paradox', 'detective', 'maze', 'exam', 'rogue', 'camera']);

async function route() {
  const current = ++token;
  const name = (location.hash || '#home').slice(1).split('?')[0];
  const key = ROUTES[name] ? name : 'home';
  const navKey = LAB_KEYS.has(key) ? 'lab' : key;

  if (typeof dispose === 'function') dispose();
  dispose = null;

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
  if (typeof result === 'function') dispose = result;

  // 入场动画：重放一次，让切模式有"换场景"的手感
  view.classList.remove('enter');
  void view.offsetWidth;
  view.classList.add('enter');

  window.scrollTo({ top: 0 });
}

// 先挂开机遮罩，再渲染首屏；菜单在背后准备好之后才允许淡出
const boot = playBoot();

window.addEventListener('hashchange', route);
installFx();
installAudio();
route().then(() => boot.ready());
