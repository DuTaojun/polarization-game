// 轻松区的身份：一只动物头像 + 一个名字。
// 只存在这台机器上，不上传、不联网。没有名字时，第一次进轻松区问一次，
// 之后所有纪录都挂在这个名字下面——"我的纪录"比"这台机器的纪录"更能让人回来。
import { kidToast } from './kid-toast.js';
import { esc } from './esc.js';

const KEY = 'playlab.kid.profile.v1';

export const AVATARS = [
  { id: 'cat', emoji: '🐱', name: '小猫' },
  { id: 'rabbit', emoji: '🐰', name: '兔子' },
  { id: 'fox', emoji: '🦊', name: '狐狸' },
  { id: 'panda', emoji: '🐼', name: '熊猫' },
  { id: 'turtle', emoji: '🐢', name: '乌龟' },
  { id: 'owl', emoji: '🦉', name: '猫头鹰' },
];

const DEFAULT = { name: '', avatar: 'cat' };

export function readProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return { ...DEFAULT };
    const avatar = AVATARS.some((a) => a.id === raw.avatar) ? raw.avatar : 'cat';
    const name = typeof raw.name === 'string' ? raw.name.slice(0, 8) : '';
    return { name, avatar };
  } catch {
    return { ...DEFAULT };
  }
}

export function saveProfile(profile) {
  const next = {
    name: String(profile.name || '').trim().slice(0, 8),
    avatar: AVATARS.some((a) => a.id === profile.avatar) ? profile.avatar : 'cat',
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 隐私模式下写不进去，本次会话内还能用
  }
  return next;
}

export function avatarOf(id) {
  return AVATARS.find((a) => a.id === id) || AVATARS[0];
}

export function profileBadge() {
  const p = readProfile();
  const a = avatarOf(p.avatar);
  return `<span class="kid-avatar" aria-hidden="true">${a.emoji}</span>
    <span class="kid-who">${esc(p.name) || '小玩家'}</span>`;
}

// 第一次来（或主动改名）时弹一次。返回 Promise，保存后 resolve 出档案。
export function openProfileEditor({ force = false } = {}) {
  const current = readProfile();
  if (!force && current.name) return Promise.resolve(current);

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'kid-profile-overlay';
    overlay.innerHTML = `
      <div class="kid-profile-card" role="dialog" aria-modal="true" aria-label="给自己起个名字">
        <div class="kid-profile-head">
          <span class="eyebrow">WELCOME</span>
          <h2>先给自己挑个朋友</h2>
          <p>选一只动物，再起个名字。纪录会记在你名下，换一台设备就重新开始。</p>
        </div>
        <div class="kid-avatars" role="group" aria-label="选头像">
          ${AVATARS.map((a) => `
            <button type="button" class="kid-avatar-pick${a.id === current.avatar ? ' on' : ''}" data-avatar="${a.id}" aria-label="${a.name}">
              <span aria-hidden="true">${a.emoji}</span>
            </button>`).join('')}
        </div>
        <label class="kid-name-field">
          <span>叫什么</span>
          <input id="kid-name-input" maxlength="8" placeholder="小满" value="${esc(current.name)}" autocomplete="off">
        </label>
        <div class="kid-profile-actions">
          ${force ? '<button type="button" class="ghost" id="kid-profile-cancel">算了</button>' : ''}
          <button type="button" id="kid-profile-save">就这样，开始玩</button>
        </div>
        <p class="kid-profile-note">名字和纪录都只存在这台设备上。</p>
      </div>`;
    document.body.appendChild(overlay);

    let avatar = current.avatar;
    const input = overlay.querySelector('#kid-name-input');

    overlay.querySelectorAll('.kid-avatar-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        avatar = btn.dataset.avatar;
        overlay.querySelectorAll('.kid-avatar-pick').forEach((b) => b.classList.toggle('on', b === btn));
      });
    });

    const close = (profile) => {
      overlay.classList.add('out');
      setTimeout(() => overlay.remove(), 260);
      resolve(profile);
    };

    overlay.querySelector('#kid-profile-save').addEventListener('click', () => {
      const name = input.value.trim() || avatarOf(avatar).name;
      const saved = saveProfile({ name, avatar });
      close(saved);
      kidToast({ icon: avatarOf(avatar).emoji, title: `你好，${saved.name}`, text: '纪录从现在开始算', tone: 'pink' });
    });

    overlay.querySelector('#kid-profile-cancel')?.addEventListener('click', () => close(readProfile()));

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') overlay.querySelector('#kid-profile-save').click();
    });

    setTimeout(() => input.focus(), 240);
  });
}
