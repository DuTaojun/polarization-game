// 大厅与街机厅共用的房间卡。图、文案、进度都从这里出，
// 避免两个入口对同一个房间写出两种说法。

export const ZONE_ART = {
  lab: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="80" cy="50" r="33" fill="none" stroke="rgba(92,225,255,.34)" stroke-width="1"/>
      <circle cx="80" cy="50" r="22" fill="none" stroke="rgba(92,225,255,.18)" stroke-width="1" stroke-dasharray="2 6"/>
      <path d="M42 22L118 78" stroke="#2ee6a8" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M118 22L42 78" stroke="#b18cff" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>
      <circle cx="80" cy="50" r="3.4" fill="#eaf6ff"/>
    </svg>`,
  orbit: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="82" cy="50" r="8" fill="#ffc76b"/>
      <circle cx="82" cy="50" r="20" fill="rgba(255,179,64,.14)"/>
      <ellipse cx="82" cy="50" rx="54" ry="27" fill="none" stroke="rgba(255,179,64,.28)" stroke-width="1" stroke-dasharray="3 6"/>
      <path d="M22 84C46 66 40 26 82 21c30-4 44 14 48 30" fill="none" stroke="rgba(150,210,255,.75)" stroke-width="1.4" stroke-dasharray="2 4"/>
      <circle cx="130" cy="51" r="3" fill="#9ee6ff"/>
    </svg>`,
  echo: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="62" cy="52" r="4" fill="#f2fbff"/>
      <circle cx="62" cy="52" r="16" fill="none" stroke="rgba(46,230,168,.55)" stroke-width="1.2"/>
      <circle cx="62" cy="52" r="28" fill="none" stroke="rgba(46,230,168,.34)" stroke-width="1.2"/>
      <circle cx="62" cy="52" r="41" fill="none" stroke="rgba(46,230,168,.18)" stroke-width="1.2" stroke-dasharray="2 5"/>
      <rect x="112" y="24" width="9" height="52" fill="rgba(46,230,168,.22)" stroke="rgba(46,230,168,.6)" stroke-width="1"/>
      <rect x="126" y="38" width="9" height="38" fill="rgba(46,230,168,.12)" stroke="rgba(46,230,168,.3)" stroke-width="1"/>
    </svg>`,
  stack: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g stroke-linejoin="round">
        <path d="M46 82L80 65L114 82L80 99Z" fill="rgba(177,140,255,.30)"/>
        <path d="M46 82L80 99V85L46 68Z" fill="rgba(177,140,255,.12)"/>
        <path d="M49 70L80 54L111 70L80 86Z" fill="rgba(150,120,255,.44)"/>
        <path d="M49 70L80 86V73L49 57Z" fill="rgba(150,120,255,.17)"/>
        <path d="M55 58L82 43L109 58L82 73Z" fill="rgba(122,100,255,.56)"/>
        <path d="M55 58L82 73V61L55 46Z" fill="rgba(122,100,255,.22)"/>
      </g>
      <path d="M74 29L96 18L118 29L96 40Z" fill="rgba(196,168,255,.62)"/>
      <path d="M74 29L96 40V52L74 41Z" fill="rgba(140,112,255,.26)"/>
      <path d="M118 29L96 40V52L118 41Z" fill="rgba(140,112,255,.16)"/>
      <path d="M96 40V50" stroke="rgba(200,180,255,.5)" stroke-width="1" stroke-dasharray="2 4"/>
    </svg>`,
  rain: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g stroke-linecap="round">
        <path d="M38 8V34" stroke="rgba(92,225,255,.55)" stroke-width="5"/>
        <path d="M72 2V22" stroke="rgba(92,225,255,.32)" stroke-width="4"/>
        <path d="M104 14V44" stroke="rgba(255,107,138,.6)" stroke-width="6"/>
        <path d="M132 4V26" stroke="rgba(92,225,255,.4)" stroke-width="4"/>
        <path d="M56 44V62" stroke="rgba(255,107,138,.4)" stroke-width="4"/>
      </g>
      <path d="M0 82H160" stroke="rgba(92,225,255,.22)" stroke-width="1"/>
      <path d="M80 66L91 86H69Z" fill="#dff6ff"/>
      <circle cx="80" cy="82" r="17" fill="rgba(92,225,255,.16)"/>
      <circle cx="112" cy="60" r="3" fill="#ffd98a"/>
      <circle cx="112" cy="60" r="7" fill="rgba(255,179,64,.16)"/>
    </svg>`,
  pulse: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g stroke="rgba(92,225,255,.16)" stroke-width="1">
        <path d="M44 10V84M72 10V84M100 10V84M128 10V84"/>
      </g>
      <g stroke-linecap="round">
        <path d="M34 34H54" stroke="#5ce1ff" stroke-width="7"/>
        <path d="M62 16H82" stroke="#b18cff" stroke-width="7"/>
        <path d="M90 42H110" stroke="#ff5c7a" stroke-width="7"/>
        <path d="M118 24H138" stroke="#ffb340" stroke-width="7"/>
        <path d="M34 58H54" stroke="rgba(92,225,255,.4)" stroke-width="7"/>
        <path d="M118 62H138" stroke="rgba(255,179,64,.35)" stroke-width="7"/>
      </g>
      <path d="M26 74H144" stroke="rgba(210,245,255,.55)" stroke-width="2"/>
      <circle cx="44" cy="74" r="9" fill="rgba(92,225,255,.22)"/>
      <circle cx="100" cy="74" r="9" fill="rgba(255,92,122,.2)"/>
    </svg>`,
  snap: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="76" cy="50" r="30" fill="none" stroke="rgba(255,179,64,.2)" stroke-width="1"/>
      <circle cx="76" cy="50" r="19" fill="none" stroke="rgba(255,179,64,.4)" stroke-width="1.2"/>
      <circle cx="76" cy="50" r="8" fill="rgba(255,220,150,.9)"/>
      <circle cx="76" cy="50" r="14" fill="rgba(255,179,64,.18)"/>
      <g stroke="rgba(255,200,120,.6)" stroke-width="1.4" stroke-linecap="round">
        <path d="M76 6V16M76 84V94M32 50H42M110 50H120"/>
      </g>
      <circle cx="124" cy="30" r="3.4" fill="#b18cff"/>
      <circle cx="124" cy="30" r="8" fill="rgba(177,140,255,.2)"/>
      <circle cx="42" cy="76" r="2.4" fill="rgba(92,225,255,.8)"/>
    </svg>`,
  snake: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <path d="M22 76H58V38H96V66H126" fill="none" stroke="rgba(46,230,168,.28)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 76H58V38H96V66H122" stroke="#2ee6a8" stroke-width="7" opacity=".85"/>
      </g>
      <circle cx="126" cy="66" r="5.6" fill="#eafff8"/>
      <circle cx="126" cy="66" r="11" fill="rgba(46,230,168,.22)"/>
      <circle cx="142" cy="34" r="4" fill="#ffcf7a"/>
      <circle cx="142" cy="34" r="9" fill="rgba(255,179,64,.2)"/>
      <circle cx="38" cy="30" r="3" fill="rgba(177,140,255,.85)"/>
    </svg>`,
  merge: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g>
        <rect x="22" y="12" width="26" height="26" rx="5" fill="rgba(90,169,255,.16)" stroke="rgba(90,169,255,.3)"/>
        <rect x="52" y="12" width="26" height="26" rx="5" fill="rgba(90,169,255,.22)" stroke="rgba(90,169,255,.36)"/>
        <rect x="82" y="12" width="26" height="26" rx="5" fill="rgba(46,230,168,.26)" stroke="rgba(46,230,168,.44)"/>
        <rect x="112" y="12" width="26" height="26" rx="5" fill="rgba(177,140,255,.5)" stroke="rgba(210,185,255,.8)"/>
        <rect x="22" y="42" width="26" height="26" rx="5" fill="rgba(90,169,255,.1)" stroke="rgba(90,169,255,.2)"/>
        <rect x="52" y="42" width="26" height="26" rx="5" fill="rgba(46,230,168,.18)" stroke="rgba(46,230,168,.34)"/>
        <rect x="82" y="42" width="26" height="26" rx="5" fill="rgba(177,140,255,.24)" stroke="rgba(177,140,255,.4)"/>
        <rect x="112" y="42" width="26" height="26" rx="5" fill="rgba(255,179,64,.3)" stroke="rgba(255,179,64,.5)"/>
        <rect x="22" y="72" width="26" height="26" rx="5" fill="rgba(90,169,255,.14)" stroke="rgba(90,169,255,.26)"/>
        <rect x="52" y="72" width="26" height="26" rx="5" fill="rgba(255,92,122,.2)" stroke="rgba(255,92,122,.38)"/>
        <rect x="82" y="72" width="26" height="26" rx="5" fill="rgba(177,140,255,.14)" stroke="rgba(177,140,255,.28)"/>
        <rect x="112" y="72" width="26" height="26" rx="5" fill="rgba(46,230,168,.12)" stroke="rgba(46,230,168,.24)"/>
      </g>
      <text x="125" y="30" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="#f0e6ff" text-anchor="middle">2K</text>
    </svg>`,
};

export function zoneCard(z) {
  return `
      <a class="zone-card ${z.accent}" href="${z.href}">
        <div class="zone-top">
          <span class="zone-index">${z.index}</span>
          <span class="zone-en">${z.en}</span>
        </div>
        <div class="zone-art">${ZONE_ART[z.id] || ''}</div>
        <h2>${z.name}</h2>
        <p class="zone-line">${z.line}</p>
        <p class="zone-desc">${z.desc}</p>
        <div class="zone-tags">${z.tags.map((tag) => `<span>${tag}</span>`).join('')}</div>
        <div class="zone-go">进去 <b>→</b></div>
      </a>`;
}
