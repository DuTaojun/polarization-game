// 开机标志：Mark 05 的可动画版本。
// 与 logo/v5.html 同源，但去掉 HUD 小字（开机画面里会糊成噪点），
// 并且把每一层都拆成可 stroke-dash 描出的路径，供 boot.js 编排时序。

const SK = [
  'M318 260q-25 0-10-17l14-10',
  'M308 260h115q70 0 102 30 32 29 8 67-18 28-51 54L250 528',
  'M365 321v73m0 55v73',
  'M470 427q25 17 25 46v112q0 27-28 27h-91q-42 0-62-22',
];

const C = {
  glow: '#2ff0bd',
  ring: '#2ee6b5',
  accent: '#7dffe0',
  edge: '#04100d',
  spark: '#eafff8',
};

const pol = (r, deg) => {
  const t = ((deg - 90) * Math.PI) / 180;
  return [(400 + Math.cos(t) * r).toFixed(1), (400 + Math.sin(t) * r).toFixed(1)];
};

function tickPaths() {
  let minor = '';
  let mid = '';
  let major = '';
  for (let d = 0; d < 360; d += 6) {
    const big = d % 45 === 0;
    const md = !big && d % 15 === 0;
    const len = big ? 20 : md ? 11 : 5;
    const [x1, y1] = pol(334, d);
    const [x2, y2] = pol(334 + len, d);
    const seg = `M${x1} ${y1}L${x2} ${y2}`;
    if (big) major += seg;
    else if (md) mid += seg;
    else minor += seg;
  }
  return { minor, mid, major };
}

function corona() {
  let short = '';
  let long = '';
  for (let d = 0; d < 360; d += 9) {
    const isLong = d % 45 === 0;
    const [x1, y1] = pol(206, d);
    const [x2, y2] = pol(isLong ? 268 : 236, d);
    const seg = `M${x1} ${y1}L${x2} ${y2}`;
    if (isLong) long += seg;
    else short += seg;
  }
  return { short, long };
}

function grid() {
  let rings = '';
  for (let r = 150; r <= 240; r += 45) rings += `<circle cx="400" cy="400" r="${r}"/>`;
  let rays = '';
  for (let d = 0; d < 360; d += 15) {
    const [x1, y1] = pol(112, d);
    const [x2, y2] = pol(330, d);
    rays += `M${x1} ${y1}L${x2} ${y2}`;
  }
  return `<g fill="none" stroke="${C.ring}" stroke-width="1" stroke-opacity=".06">${rings}<path d="${rays}"/></g>`;
}

// 每条笔画的出场顺序：起笔 → 长横 → 竖 → 碗
const STROKE_DELAY = [620, 780, 1260, 1460];
const STROKE_DUR = [260, 640, 320, 640];

function strokes() {
  const layers = [
    { w: 46, o: 0.2, c: C.glow, f: 'bm-b46' },
    { w: 30, o: 0.26, c: C.glow, f: 'bm-b14' },
    { w: 20.6, o: 0.5, c: C.accent, f: 'bm-b3' },
    { w: 21.6, o: 0.55, c: C.edge },
    { w: 18, o: 1, c: 'url(#bm-grad)' },
    { w: 8.5, o: 0.11, c: '#ffffff', f: 'bm-b3' },
    { w: 4.4, o: 0.34, c: '#ffffff', f: 'bm-b3', dx: -1.9, dy: -1.9 },
  ];

  return layers.map((L) => {
    const inner = SK.map((d, i) => {
      const attrs = [
        `d="${d}"`,
        `data-draw="${STROKE_DELAY[i]},${STROKE_DUR[i]}"`,
        `data-order="${i}"`,
      ].join(' ');
      return `<path ${attrs}/>`;
    }).join('');

    const style = [
      `stroke="${L.c}"`,
      `stroke-width="${L.w}"`,
      `stroke-opacity="${L.o}"`,
      L.f ? `filter="url(#${L.f})"` : '',
      L.dx ? `transform="translate(${L.dx} ${L.dy})"` : '',
    ].filter(Boolean).join(' ');

    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round" ${style}>${inner}</g>`;
  }).join('');
}

export function bootMark() {
  const t = tickPaths();
  const co = corona();

  return `<svg class="bm" viewBox="0 0 800 800" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="bm-grad" gradientUnits="userSpaceOnUse" x1="250" y1="602" x2="548" y2="266">
      <stop offset="0" stop-color="#0b46c8"/>
      <stop offset=".22" stop-color="#0fa8dc"/>
      <stop offset=".52" stop-color="#25e8b4"/>
      <stop offset=".8" stop-color="#7bf3cb"/>
      <stop offset="1" stop-color="#d9fff3"/>
    </linearGradient>
    <radialGradient id="bm-core" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${C.spark}" stop-opacity=".95"/>
      <stop offset=".45" stop-color="#8affdc" stop-opacity=".4"/>
      <stop offset="1" stop-color="#25e8b4" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bm-scan" gradientUnits="userSpaceOnUse" x1="0" y1="170" x2="0" y2="260">
      <stop offset="0" stop-color="#eafff8" stop-opacity="0"/>
      <stop offset=".5" stop-color="#eafff8" stop-opacity=".5"/>
      <stop offset="1" stop-color="#eafff8" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="bm-fadeg" cx="400" cy="400" r="300" gradientUnits="userSpaceOnUse">
      <stop offset=".44" stop-color="#000"/>
      <stop offset=".63" stop-color="#fff"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <filter id="bm-b46" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="26"/></filter>
    <filter id="bm-b14" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="bm-b3" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <mask id="bm-cm" maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="800">
      <rect width="800" height="800" fill="url(#bm-fadeg)"/>
    </mask>
    <mask id="bm-sm" maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="800">
      <g fill="none" stroke="#fff" stroke-width="25" stroke-linecap="round" stroke-linejoin="round">
        ${SK.map((d) => `<path d="${d}"/>`).join('')}
      </g>
    </mask>
    <clipPath id="bm-clip"><rect width="800" height="800" rx="150"/></clipPath>
  </defs>

  <g clip-path="url(#bm-clip)">
    <g data-fade="80,900">${grid()}</g>

    <g data-fade="430,800">
      <circle cx="400" cy="400" r="292" fill="none" stroke="${C.accent}" stroke-width="2"
        stroke-opacity=".32" stroke-dasharray="2 19"/>
    </g>

    <g mask="url(#bm-cm)" data-fade="300,800">
      <path d="${co.short}" fill="none" stroke="${C.ring}" stroke-width="1" stroke-opacity=".1"/>
      <path d="${co.long}" fill="none" stroke="${C.accent}" stroke-width="1.4" stroke-opacity=".18"/>
    </g>

    <g fill="none">
      <path d="${t.minor}" stroke="${C.ring}" stroke-width="1.1" stroke-opacity=".42" data-draw="380,1500"/>
      <path d="${t.mid}" stroke="${C.ring}" stroke-width="1.5" stroke-opacity=".6" data-draw="440,1450"/>
      <path d="${t.major}" stroke="${C.accent}" stroke-width="2.5" stroke-opacity=".88" data-draw="500,1400"/>
    </g>

    <g fill="none" stroke="${C.ring}" stroke-opacity=".5" stroke-width="1.5">
      <line x1="150" y1="185" x2="650" y2="185" data-draw="290,400"/>
      <line x1="650" y1="185" x2="650" y2="615" data-draw="350,400"/>
      <line x1="650" y1="615" x2="150" y2="615" data-draw="420,400"/>
      <line x1="150" y1="615" x2="150" y2="185" data-draw="490,400"/>
    </g>

    <path d="M150 196V150H196M604 150H650V196M650 604V650H604M196 650H150V604"
      fill="none" stroke="${C.accent}" stroke-width="3" stroke-linecap="square"
      stroke-opacity=".85" data-fade="700,600"/>

    <path d="M394 150L400 138L406 150M394 650L400 662L406 650M150 394L138 400L150 406M650 394L662 400L650 406"
      fill="none" stroke="${C.accent}" stroke-width="1.6" stroke-opacity=".55" data-fade="860,600"/>

    <g data-fade="620,700">
      ${strokes()}
    </g>

    <g opacity=".85" data-fade="1900,700">
      <circle cx="318" cy="260" r="17" fill="url(#bm-core)"/>
      <circle cx="314" cy="590" r="19" fill="url(#bm-core)"/>
      <circle cx="365" cy="449" r="12" fill="url(#bm-core)" opacity=".7"/>
    </g>

    <g mask="url(#bm-sm)" opacity=".9">
      <rect class="bm-scanbar" x="180" y="170" width="460" height="260" fill="url(#bm-scan)"/>
    </g>
  </g>
</svg>`;
}
