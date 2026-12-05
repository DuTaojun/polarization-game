// 童趣区八款游戏的缩略图。客厅（home）和童趣区门厅（kids）共用，
// 尺寸沿用房间卡的 160×100，保证两种卡片排在一起时视觉一致。

export const KID_ART = {
  mole: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <ellipse cx="46" cy="82" rx="26" ry="8" fill="rgba(255,122,162,.12)"/>
      <ellipse cx="80" cy="78" rx="27" ry="9" fill="#1a1220" stroke="rgba(255,122,162,.35)"/>
      <g>
        <ellipse cx="80" cy="60" rx="19" ry="21" fill="#c98d68"/>
        <ellipse cx="80" cy="66" rx="13" ry="13" fill="#e8b491"/>
        <circle cx="73" cy="55" r="2.6" fill="#2a1a14"/>
        <circle cx="87" cy="55" r="2.6" fill="#2a1a14"/>
        <ellipse cx="80" cy="64" rx="3.6" ry="2.8" fill="#ff7aa2"/>
        <circle cx="64" cy="52" r="5" fill="#b87a58"/>
        <circle cx="96" cy="52" r="5" fill="#b87a58"/>
      </g>
      <g transform="rotate(-28 122 42)">
        <rect x="118" y="30" width="7" height="30" rx="3" fill="#ffd166"/>
        <rect x="108" y="22" width="27" height="13" rx="4" fill="#ff9d6b"/>
      </g>
      <circle cx="122" cy="28" r="3" fill="#fff3c4" opacity=".9"/>
      <path d="M28 66l4 7 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1z" fill="rgba(255,209,102,.5)"/>
    </svg>`,
  catch: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g>
        <circle cx="52" cy="26" r="9" fill="#ff5c7a"/>
        <path d="M52 18c3-6 10-6 12-2" fill="none" stroke="#4ee0b0" stroke-width="2" stroke-linecap="round"/>
        <circle cx="86" cy="14" r="7" fill="#ffb340"/>
        <path d="M86 7c2-4 8-4 9-1" fill="none" stroke="#4ee0b0" stroke-width="2" stroke-linecap="round"/>
        <circle cx="112" cy="34" r="8" fill="#b98cff"/>
        <circle cx="126" cy="14" r="6" fill="#4ee0b0"/>
      </g>
      <path d="M44 62h72l-9 24H53z" fill="rgba(255,179,64,.22)" stroke="rgba(255,179,64,.75)" stroke-width="2"/>
      <path d="M52 70h56M57 78h46" stroke="rgba(255,209,102,.45)" stroke-width="1.6"/>
      <path d="M44 62c8 6 64 6 72 0" fill="none" stroke="rgba(255,209,102,.6)" stroke-width="2"/>
      <path d="M30 90h100" stroke="rgba(255,179,64,.2)" stroke-width="1"/>
      <circle cx="70" cy="48" r="5" fill="#ff5c7a" opacity=".8"/>
      <circle cx="100" cy="44" r="4" fill="#ffb340" opacity=".7"/>
    </svg>`,
  hop: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <path d="M0 78h160" stroke="rgba(92,225,255,.28)" stroke-width="2"/>
      <g fill="rgba(92,225,255,.06)">
        <path d="M8 78V52l16-12v38zM42 78V40l12-10v48z"/>
      </g>
      <g>
        <rect x="52" y="46" width="18" height="26" rx="7" fill="#4ee0b0"/>
        <circle cx="57" cy="54" r="2.2" fill="#06221a"/>
        <circle cx="66" cy="54" r="2.2" fill="#06221a"/>
        <path d="M56 62c4 3 8 3 11 0" fill="none" stroke="#06221a" stroke-width="1.6" stroke-linecap="round"/>
      </g>
      <g stroke="#ff7aa2" stroke-width="3" stroke-linecap="round">
        <path d="M92 78l7-22 8 22z" fill="rgba(255,122,162,.28)"/>
        <path d="M116 78l5-15 6 15z" fill="rgba(255,122,162,.2)"/>
      </g>
      <g stroke="rgba(92,225,255,.35)" stroke-width="1.6" stroke-linecap="round">
        <path d="M40 62h-8M44 52h-6M40 72h-9"/>
      </g>
      <circle cx="70" cy="30" r="2" fill="rgba(255,209,102,.8)"/>
      <circle cx="128" cy="24" r="1.6" fill="rgba(255,209,102,.55)"/>
    </svg>`,
  match3: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <rect x="26" y="8" width="108" height="84" rx="8" fill="rgba(92,225,255,.05)" stroke="rgba(92,225,255,.16)"/>
      <g>
        <circle cx="49" cy="27" r="9" fill="#ff7aa2"/>
        <rect x="66" y="18" width="18" height="18" rx="5" fill="#ffb340"/>
        <path d="M104 18l10 18H94z" fill="#4ee0b0"/>
        <path d="M126 18l7 9-7 9-7-9z" fill="#5cc8ff"/>
        <circle cx="49" cy="50" r="9" fill="#ffb340"/>
        <circle cx="75" cy="50" r="9" fill="#ff7aa2"/>
        <circle cx="101" cy="50" r="9" fill="#ff7aa2"/>
        <path d="M121 41l7 9-7 9-7-9z" fill="#b98cff"/>
        <rect x="40" y="66" width="18" height="18" rx="5" fill="#b98cff"/>
        <path d="M75 66l10 18H65z" fill="#5cc8ff"/>
        <rect x="94" y="66" width="18" height="18" rx="5" fill="#4ee0b0"/>
      </g>
      <rect x="62" y="38" width="52" height="24" rx="8" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4" stroke-dasharray="4 4"/>
      <circle cx="75" cy="50" r="13" fill="none" stroke="rgba(255,122,162,.5)" stroke-width="1.4"/>
      <circle cx="101" cy="50" r="13" fill="none" stroke="rgba(255,122,162,.5)" stroke-width="1.4"/>
      <path d="M40 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffd166"/>
    </svg>`,
  memory: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g>
        <rect x="20" y="20" width="30" height="42" rx="5" fill="rgba(185,140,255,.16)" stroke="rgba(185,140,255,.4)"/>
        <rect x="56" y="20" width="30" height="42" rx="5" fill="rgba(92,225,255,.12)" stroke="rgba(92,225,255,.35)"/>
        <rect x="92" y="20" width="30" height="42" rx="5" fill="rgba(78,224,176,.18)" stroke="rgba(78,224,176,.45)"/>
        <path d="M107 34l4 7 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1z" fill="#4ee0b0"/>
        <g stroke="rgba(200,220,255,.3)" stroke-width="1.4">
          <path d="M26 46l18-18M26 54l18-18M62 46l18-18M62 54l18-18"/>
        </g>
        <rect x="126" y="30" width="30" height="42" rx="5" fill="rgba(255,179,64,.12)" stroke="rgba(255,179,64,.35)"/>
        <path d="M141 40c7 0 9 5 9 7 0 6-9 12-9 12s-9-6-9-12c0-2 2-7 9-7z" fill="#ffb340"/>
      </g>
      <path d="M20 76h98" stroke="rgba(185,140,255,.25)" stroke-width="1"/>
      <circle cx="136" cy="82" r="2" fill="rgba(255,209,102,.7)"/>
    </svg>`,
  slide: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <defs>
        <linearGradient id="kid-slide-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3a2a6b"/><stop offset="1" stop-color="#1a2444"/>
        </linearGradient>
      </defs>
      <rect x="26" y="8" width="108" height="84" rx="6" fill="url(#kid-slide-sky)"/>
      <g>
        <circle cx="108" cy="30" r="11" fill="#ffd166"/>
        <path d="M26 62h108v30H26z" fill="#2b6a7a"/>
        <path d="M26 62l24-18 20 18 22-24 20 24 22-14v14z" fill="#4ee0b0" opacity=".55"/>
        <path d="M26 70h108v22H26z" fill="#1d4f5c"/>
      </g>
      <g stroke="rgba(6,10,20,.55)" stroke-width="1.6">
        <path d="M62 8v84M98 8v84M26 36h108M26 62h108"/>
      </g>
      <g stroke="rgba(255,255,255,.18)" stroke-width="1">
        <path d="M26 22h108M26 50h108M26 76h108"/>
      </g>
      <rect x="62" y="62" width="36" height="26" fill="rgba(4,8,16,.5)" stroke="rgba(92,225,255,.35)" stroke-dasharray="3 3"/>
      <path d="M80 68v14M73 75h14" stroke="rgba(92,225,255,.6)" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`,
  piano: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g>
        <rect x="18" y="26" width="28" height="30" rx="6" fill="rgba(255,122,162,.35)" stroke="rgba(255,122,162,.8)"/>
        <rect x="50" y="26" width="28" height="30" rx="6" fill="rgba(255,179,64,.32)" stroke="rgba(255,179,64,.8)"/>
        <rect x="82" y="26" width="28" height="30" rx="6" fill="rgba(78,224,176,.32)" stroke="rgba(78,224,176,.8)"/>
        <rect x="114" y="26" width="28" height="30" rx="6" fill="rgba(92,200,255,.34)" stroke="rgba(92,200,255,.8)"/>
        <rect x="18" y="60" width="28" height="30" rx="6" fill="rgba(185,140,255,.24)" stroke="rgba(185,140,255,.65)"/>
        <rect x="50" y="60" width="28" height="30" rx="6" fill="rgba(255,209,102,.22)" stroke="rgba(255,209,102,.6)"/>
        <rect x="82" y="60" width="28" height="30" rx="6" fill="rgba(255,122,162,.18)" stroke="rgba(255,122,162,.5)"/>
        <rect x="114" y="60" width="28" height="30" rx="6" fill="rgba(92,225,255,.16)" stroke="rgba(92,225,255,.45)"/>
      </g>
      <g fill="#0a1020" opacity=".55">
        <ellipse cx="32" cy="41" rx="4" ry="3"/><ellipse cx="64" cy="41" rx="4" ry="3"/>
        <ellipse cx="96" cy="41" rx="4" ry="3"/><ellipse cx="128" cy="41" rx="4" ry="3"/>
      </g>
      <g fill="none" stroke="rgba(210,240,255,.55)" stroke-width="1.6" stroke-linecap="round">
        <path d="M128 14l-6 0 6-10 6 0z" fill="rgba(210,240,255,.5)" stroke="none"/>
        <path d="M30 14c8-6 16 6 24 0" opacity=".4"/>
      </g>
    </svg>`,
  doodle: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <rect x="18" y="14" width="124" height="72" rx="8" fill="rgba(255,255,255,.04)" stroke="rgba(124,168,255,.22)"/>
      <g stroke="rgba(124,168,255,.1)" stroke-width="1">
        <path d="M18 30h124M18 46h124M18 62h124M18 78h124"/>
        <path d="M42 14v72M66 14v72M90 14v72M114 14v72"/>
      </g>
      <path d="M32 70c10-26 18 8 28-14s14 10 24-6 16 12 26 2" fill="none" stroke="#ff7aa2" stroke-width="3" stroke-linecap="round"/>
      <path d="M34 36c8 6 14-4 22 2s12-6 20 0" fill="none" stroke="#5cc8ff" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="112" cy="62" r="9" fill="none" stroke="#ffd166" stroke-width="2.6"/>
      <g transform="rotate(38 132 52)">
        <rect x="127" y="88" width="9" height="26" rx="3" fill="#4ee0b0"/>
        <rect x="127" y="76" width="9" height="12" rx="2" fill="#ffd166"/>
        <path d="M127 76h9l-4.5-9z" fill="#ff7aa2"/>
      </g>
    </svg>`,
  spot: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <g>
        <rect x="10" y="16" width="66" height="70" rx="6" fill="rgba(238,244,255,.06)" stroke="rgba(124,168,255,.3)"/>
        <rect x="84" y="16" width="66" height="70" rx="6" fill="rgba(238,244,255,.06)" stroke="rgba(124,168,255,.3)"/>
      </g>
      <g fill="#ff7aa2">
        <circle cx="28" cy="34" r="7"/><circle cx="46" cy="34" r="7"/>
        <circle cx="28" cy="58" r="7"/><circle cx="46" cy="58" r="7"/>
      </g>
      <path d="M64 30l6 10 11 1-8 8 2 11-11-6-11 6 2-11-8-8 11-1z" fill="#ffd166"/>
      <g fill="#ff7aa2">
        <circle cx="102" cy="34" r="7"/><circle cx="120" cy="34" r="7"/>
        <circle cx="102" cy="58" r="7"/>
      </g>
      <circle cx="120" cy="58" r="7" fill="#4ee0b0"/>
      <path d="M138 30l6 10 11 1-8 8 2 11-11-6-11 6 2-11-8-8 11-1z" fill="#ffd166"/>
      <circle cx="120" cy="58" r="11" fill="none" stroke="#4ee0b0" stroke-width="2"/>
    </svg>`,
  clap: `
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="80" cy="56" r="30" fill="rgba(92,225,255,.06)" stroke="rgba(92,225,255,.45)" stroke-width="2"/>
      <circle cx="80" cy="56" r="44" fill="none" stroke="rgba(78,224,176,.35)" stroke-width="1.6"/>
      <circle cx="80" cy="56" r="54" fill="none" stroke="rgba(78,224,176,.16)" stroke-width="1.4"/>
      <g fill="#e9fbff">
        <path d="M74 44c0-4 4-5 5-2l2 8 2-3c1-2 4-1 4 1 0 5-3 10-6 12-5 3-10 0-11-5-1-3 0-7 2-9 1-1 2 0 2 2z"/>
        <path d="M88 44c0-4 4-5 5-2l2 8 2-3c1-2 4-1 4 1 0 5-3 10-6 12-5 3-10 0-11-5-1-3 0-7 2-9 1-1 2 0 2 2z" opacity=".55"/>
      </g>
      <g fill="#ffd166">
        <circle cx="24" cy="30" r="3"/><circle cx="136" cy="26" r="2.4"/>
        <circle cx="30" cy="78" r="2.6"/><circle cx="130" cy="80" r="3"/>
      </g>
      <path d="M18 56h12M130 56h12" stroke="rgba(92,225,255,.3)" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
};
