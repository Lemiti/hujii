// Builds the Hujii brand kit: logo SVGs, PNG exports and the guidelines PDF.
// Run: node Design/brand/source/build.js   (needs Google Chrome; fonts load from Google Fonts)
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');

const OUT = path.resolve(__dirname, '..');
const LOGO = path.join(OUT, 'logo');
const PNG = path.join(LOGO, 'png');
fs.mkdirSync(PNG, { recursive: true });
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const C = {
  petrol: '#0E6070', deep: '#08323B', tide: '#2FA3B5', marigold: '#F2B441',
  ink: '#13201F', slate: '#4E605D', mist: '#F6F8F7', fog: '#EBF0EF', line: '#D7DFDD', white: '#FFFFFF',
  success: '#2A7338', warning: '#8A5700', danger: '#B3261E',
};

/* ── Logo geometry ─────────────────────────────────────────────────────────── */
// Mark: 96 x 96 field. Uprights are 22 wide capsules, offset by 16. The crossbar sits behind them.
const mark = (up, bar) =>
  `<rect x="25" y="37" width="46" height="22" fill="${bar}"/>` +
  `<rect x="14" y="20" width="22" height="72" rx="11" fill="${up}"/>` +
  `<rect x="60" y="4" width="22" height="72" rx="11" fill="${up}"/>`;

const outlineMark = (s) =>
  `<g fill="none" stroke="${s}" stroke-width=".8"><rect x="25" y="37" width="46" height="22"/>` +
  `<rect x="14" y="20" width="22" height="72" rx="11"/><rect x="60" y="4" width="22" height="72" rx="11"/></g>`;

// Wordmark: drawn letters with the same capsule ends as the mark. No font needed.
const word = (ink, dot) =>
  `<g fill="none" stroke="${ink}" stroke-width="14" stroke-linecap="round">` +
  `<path d="M7 17V73M47 17V73M7 45H47"/><path d="M75 41V57A16 16 0 0 0 107 57M107 41V73"/>` +
  `<path d="M132 41V84A14 14 0 0 1 118 98"/><path d="M156 41V73M180 41V73"/></g>` +
  `<circle cx="132" cy="17" r="8.5" fill="${ink}"/><circle cx="156" cy="17" r="8.5" fill="${ink}"/>` +
  `<circle cx="180" cy="17" r="8.5" fill="${dot}"/>`;

const svg = (vb, body, attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${attrs}>${body}</svg>`;
const S = 70 / 88; // mark height matches the capital H
const lockupBody = (up, bar, ink, dot) =>
  `<g transform="translate(${-14 * S} ${10 - 4 * S}) scale(${S})">${mark(up, bar)}</g><g transform="translate(76 0)">${word(ink, dot)}</g>`;
const LOCK_VB = '0 0 265 106';

let iconCount = 0;
const L = {
  markColour: (a) => svg('0 0 96 96', mark(C.petrol, C.marigold), a),
  markDarkBg: (a) => svg('0 0 96 96', mark(C.white, C.marigold), a),
  markInk: (a) => svg('0 0 96 96', mark(C.ink, C.ink), a),
  markWhite: (a) => svg('0 0 96 96', mark(C.white, C.white), a),
  markOutline: (a, s = C.slate) => svg('0 0 96 96', outlineMark(s), a),
  lockColour: (a) => svg(LOCK_VB, lockupBody(C.petrol, C.marigold, C.ink, C.marigold), a),
  lockDarkBg: (a) => svg(LOCK_VB, lockupBody(C.white, C.marigold, C.white, C.marigold), a),
  lockInk: (a) => svg(LOCK_VB, lockupBody(C.ink, C.ink, C.ink, C.ink), a),
  lockWhite: (a) => svg(LOCK_VB, lockupBody(C.white, C.white, C.white, C.white), a),
  word: (a) => svg('0 0 189 106', word(C.ink, C.marigold), a),
  appIcon: (a, id = 'ai' + (iconCount++)) => svg('0 0 120 120',
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.petrol}"/><stop offset="1" stop-color="${C.deep}"/></linearGradient></defs>` +
    `<rect width="120" height="120" rx="27" fill="url(#${id})"/><g transform="translate(18 18) scale(.875)">${mark(C.white, C.marigold)}</g>`, a),
};

const FILES = {
  'hujii-mark': 'markColour', 'hujii-mark-on-dark': 'markDarkBg', 'hujii-mark-mono-ink': 'markInk',
  'hujii-mark-mono-white': 'markWhite', 'hujii-mark-outline': 'markOutline', 'hujii-logo': 'lockColour',
  'hujii-logo-on-dark': 'lockDarkBg', 'hujii-logo-mono-ink': 'lockInk', 'hujii-logo-mono-white': 'lockWhite',
  'hujii-wordmark': 'word', 'hujii-app-icon': 'appIcon',
};
for (const [file, key] of Object.entries(FILES)) fs.writeFileSync(path.join(LOGO, file + '.svg'), L[key]() + '\n');

/* ── Helpers for the guidelines ────────────────────────────────────────────── */
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const cmyk = (h) => {
  const [r, g, b] = rgb(h).map((v) => v / 255);
  const k = 1 - Math.max(r, g, b);
  return [...[r, g, b].map((v) => (k === 1 ? 0 : (1 - v - k) / (1 - k))), k].map((v) => Math.round(v * 100));
};
const lum = (h) => {
  const c = rgb(h).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const ICONS = {
  People: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5.5a3 3 0 0 1 0 6M18 14c2 .8 3 3 3 6"/>',
  Activity: '<path d="M3 12h4l2.5-7 5 14 2.5-7h4"/>',
  Capture: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  Block: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  Reports: '<path d="M4 20V11M10 20V4M16 20v-6M22 20H2"/>',
  Billing: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>',
  Device: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  Settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  Company: '<path d="M4 21V4h10v17M14 9h6v12M2 21h20M8 8h2M8 12h2M8 16h2"/>',
  Code: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h.01M11 12h.01M15 12h2"/>',
  Time: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  Privacy: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const icon = (n, c = C.petrol, s = 28) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;
const lock = (k, h) => L[k](`height="${h}"`);
const chip = (t, dark) => `<span class="chip${dark ? ' d' : ''}">${t}</span>`;

// Timeline pattern: the graphic language. Rows of capsule segments, like a working day.
const timeline = (w, h, cols, rows = 9, opacity = 1) => {
  let seed = 7, out = '';
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let x = -rnd() * 80; x < w;) {
      const len = 40 + rnd() * 220;
      const col = cols[Math.floor(rnd() * cols.length)];
      out += `<rect x="${x.toFixed(0)}" y="${(r * rh + rh * 0.22).toFixed(0)}" width="${len.toFixed(0)}" height="${(rh * 0.56).toFixed(0)}" rx="${(rh * 0.28).toFixed(0)}" fill="${col}"/>`;
      x += len + 14;
    }
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="opacity:${opacity};display:block">${out}</svg>`;
};

const pages = [];
let section = '';
const page = (body, { bg = 'light', label } = {}) => {
  const n = String(pages.length + 1).padStart(2, '0');
  pages.push(`<section class="p ${bg}">${label ? chip(label, ['deep', 'petrol', 'black'].includes(bg)) : ''}${body}<footer><span>Hujii</span><span>${section} ${n}</span></footer></section>`);
};
const abs = (x, y, body, style = '') => `<div style="position:absolute;left:${x}px;top:${y}px;${style}">${body}</div>`;

/* ── Cover and contents ────────────────────────────────────────────────────── */
section = 'Introduction';
page(
  abs(0, 0, timeline(1440, 810, ['#0F5A68', '#12687A', '#0B4752', '#0E6070'], 7)) +
  abs(0, 0, '', `width:1440px;height:810px;background:linear-gradient(110deg,${C.deep} 30%,rgba(8,50,59,.55))`) +
  abs(120, 300, lock('lockDarkBg', 150)) + abs(124, 490, '<div class="h3" style="color:#fff">Brand Guidelines</div>') +
  abs(120, 700, '<div class="small" style="color:#B9D3D7">Version 1.0</div>'), { bg: 'deep' });

const CONTENTS = [['Brand', 3], ['Logo', 11], ['Colour', 19], ['Typography', 23], ['Graphic language', 26], ['Voice', 29], ['Product', 30], ['Applications', 33]];
page(abs(680, 90, CONTENTS.map(([t, n]) => `<div class="row" style="width:640px;height:80px"><span class="h3">${t}</span><span class="muted">${String(n).padStart(2, '0')}</span></div>`).join('')) +
  abs(120, 660, lock('markColour', 60)), { label: 'Contents' });

/* ── Brand ─────────────────────────────────────────────────────────────────── */
section = 'Brand';
page(abs(420, 270, `<div class="h2">Every workday has a shape.<br><span class="muted">Hujii lets a company see it clearly, and<br>keep it on course.</span></div>`), { label: 'Foreword' });
page(abs(0, 210, `<div style="display:flex;justify-content:center">${L.word('height="300"')}</div>`, 'width:1440px') +
  abs(0, 580, '<div class="body muted" style="text-align:center">Five letters drawn with the same rounded segment as the mark.<br>One marigold dot: the thing that needs your attention.</div>', 'width:1440px'), { label: 'The name' });
page(abs(320, 170, '<div class="small muted">The problem</div>') + abs(450, 160, '<div class="h3">Owners cannot tell where the working day goes,<br><span class="muted">until a deadline has already been missed.</span></div>') +
  abs(320, 385, '', `width:900px;height:1px;background:#2A464C`) +
  abs(320, 450, '<div class="small muted">The solution</div>') + abs(450, 440, '<div class="h3">Hujii records what is in front on each company<br>computer <span class="muted">and closes what the company has blocked,</span><br>in one plain console.</div>'), { bg: 'deep', label: 'Why Hujii' });
page(abs(120, 440, '<div class="h1" style="color:#fff">Make the working day<br>clear enough to improve.</div>'), { bg: 'petrol', label: 'Mission' });
page(abs(120, 390, '<div class="h1">Workplaces that run on<br>facts, not guesswork.</div>') + abs(1140, 0, timeline(300, 810, [C.fog, C.line], 12)), { label: 'Vision' });
page(abs(120, 250, `<div class="display" style="color:#fff">The day,<br><span style="color:${C.marigold}">in focus.</span></div>`) + abs(126, 620, '<div class="small" style="color:#9FBBC0">The brand idea</div>'), { bg: 'deep' });
page(abs(0, 350, `<div style="display:flex;gap:18px;justify-content:center">${['Clear', 'Fair', 'Calm', 'Exact', 'Dependable'].map((t) => `<span class="pill">${t}</span>`).join('')}</div>`, 'width:1440px') +
  abs(0, 480, '<div class="body muted" style="text-align:center">Five traits. Fair comes with a duty: employers tell their people what is recorded.</div>', 'width:1440px'), { bg: 'deep', label: 'Character' });
const cards = (list, y = 290, h = 400) => abs(120, y, `<div style="display:grid;grid-template-columns:repeat(${list.length},1fr);gap:28px;width:1200px">` +
  list.map(([i, t, s]) => `<div class="card" style="height:${h}px">${icon(i, C.petrol, 40)}<div style="margin-top:auto"><div class="h3">${t}</div><div class="small muted" style="margin-top:8px">${s}</div></div></div>`).join('') + '</div>');
page(abs(420, 112, '<div class="h3">Three readers, one standard.</div>') +
  cards([['Company', 'Owners', 'Know how the day went.'], ['People', 'Managers', 'Facts to act on, not hunches.'], ['Privacy', 'Teams', 'Told plainly what is recorded.']]), { label: 'Audiences' });

/* ── Logo ──────────────────────────────────────────────────────────────────── */
section = 'Logo';
page(abs(0, 285, `<div style="display:flex;justify-content:center">${lock('lockColour', 240)}</div>`, 'width:1440px'), { label: 'Primary logo' });
const part = (inner, t) => `<div style="width:300px;text-align:center"><svg width="260" height="260" viewBox="0 0 96 96">${inner}</svg><div class="h4" style="margin-top:28px">${t}</div></div>`;
page(abs(100, 230, `<div style="display:flex;align-items:center;gap:30px;width:1240px;justify-content:center">
  ${part(`<rect x="14" y="20" width="22" height="72" rx="11" fill="#fff"/><rect x="60" y="4" width="22" height="72" rx="11" fill="#fff"/>`, 'Two sides of work')}
  <span class="h2 muted">+</span>${part(`<rect x="25" y="37" width="46" height="22" rx="11" fill="${C.marigold}"/>`, 'The moment in front')}
  <span class="h2 muted">=</span>${part(mark(C.white, C.marigold), 'The H')}</div>`), { bg: 'deep', label: 'The idea' });
const dotNum = (x, y, n) => `<g><circle cx="${x}" cy="${y}" r="3.6" fill="#fff"/><text x="${x}" y="${y + 1.4}" font-size="4" text-anchor="middle" fill="${C.deep}" font-family="Inter">${n}</text></g>`;
page(abs(110, 110, `<svg width="560" height="560" viewBox="0 0 96 96">${mark(C.tide, C.marigold)}${dotNum(25, 66, 1)}${dotNum(71, 26, 2)}${dotNum(48, 48, 3)}</svg>`) +
  abs(800, 170, [['1', 'The company', 'An upright segment: the business that sets the rules.'], ['2', 'The team', 'Its equal in size and shape, one step higher: the people doing the work.'], ['3', 'The focus', 'The marigold segment joins them: the work in front, right now.']]
    .map(([n, t, s]) => `<div style="display:flex;gap:24px;margin-bottom:60px"><span class="num">${n}</span><div><div class="h3" style="color:#fff">${t}</div><div class="small" style="color:#9FBBC0;width:420px;margin-top:6px">${s}</div></div></div>`).join('')), { bg: 'deep', label: 'Anatomy' });
const grid = (() => { let g = ''; for (let v = -7; v <= 103; v += 11) g += `<path d="M${v} -7V103M-7 ${v + 0}H103" stroke="#2A5A63" stroke-width=".25"/>`; return g; })();
page(abs(440, 90, `<svg width="620" height="620" viewBox="-7 -7 110 110">${grid}${outlineMark('#E8F2F3')}<circle cx="48" cy="48" r="44" fill="none" stroke="${C.marigold}" stroke-width=".3" stroke-dasharray="1.5 1.5"/></svg>`) +
  abs(1100, 300, '<div class="small" style="color:#9FBBC0;width:240px">One width, x, builds everything.<br><br>Upright: x wide, 3.3x tall.<br>Gap between uprights: 1.1x.<br>Step between uprights: 0.7x.<br>Crossbar: x tall, centred.</div>'), { bg: 'deep', label: 'Construction' });
page(abs(433, 250, `<div style="background:#E3F1F3;width:574px;height:254px;position:relative">
  <i class="xbox" style="left:0;top:0">x</i><i class="xbox" style="right:0;bottom:0">x</i><div style="position:absolute;left:34px;top:18px">${lock('lockColour', 204)}</div></div>`) +
  abs(0, 620, '<div class="body muted" style="text-align:center">Keep a clear margin of x on every side. x is the width of one upright in the mark.</div>', 'width:1440px'), { label: 'Clear space' });
const tile = (w, h, tag, body, bg = '#0B1E22') => `<div class="tile" style="width:${w}px;height:${h}px;background:${bg}"><span class="tag">${tag}</span>${body}</div>`;
page(abs(70, 70, `<div style="display:flex;gap:20px;flex-wrap:wrap;width:1300px">
  ${tile(420, 320, 'Outline', L.markOutline('height="170"', '#fff'))}${tile(860, 320, 'Mono white', lock('lockWhite', 130))}
  ${tile(860, 320, 'Colour on dark', lock('lockDarkBg', 130))}${tile(420, 320, 'App icon', L.appIcon('height="180"'))}</div>`), { bg: 'black' });
page(abs(120, 280, `<div style="display:flex;align-items:flex-end;gap:70px">${[120, 64, 32, 24, 16].map((s) => `<div style="text-align:center">${L.markColour(`width="${s}" height="${s}"`)}<div class="small muted" style="margin-top:20px">${s} px</div></div>`).join('')}</div>`) +
  abs(120, 560, '<div class="body muted">Smallest mark: 16 px on screen, 5 mm in print.<br>Smallest full logo: 72 px wide on screen, 20 mm in print.</div>') +
  abs(920, 220, L.appIcon('height="340"')), { label: 'Smallest sizes' });
const dont = (t, style, body) => `<div class="card" style="height:250px;align-items:center;justify-content:space-between"><div style="${style}">${body}</div><div class="small" style="color:${C.danger}">✕ ${t}</div></div>`;
page(abs(120, 210, `<div style="display:grid;grid-template-columns:repeat(3,384px);gap:24px">
  ${dont('Do not stretch', 'transform:scaleX(1.5);margin-top:30px', lock('lockColour', 80))}
  ${dont('Do not rotate', 'transform:rotate(-18deg);margin-top:20px', lock('markColour', 110))}
  ${dont('Do not recolour', 'margin-top:20px', svg('0 0 96 96', mark('#A8327C', '#4CC24C'), 'height="110"'))}
  ${dont('Do not add effects', 'filter:drop-shadow(10px 12px 6px rgba(0,0,0,.45));margin-top:20px', lock('markColour', 110))}
  ${dont('Do not outline in use', 'margin-top:20px', L.markOutline('height="110"'))}
  ${dont('Do not use on busy colour', 'background:linear-gradient(90deg,#f2b441,#0e6070,#b3261e);padding:20px 40px', lock('lockColour', 60))}</div>`), { label: 'Misuse' });

/* ── Colour ────────────────────────────────────────────────────────────────── */
section = 'Colour';
const sw = (name, hex, role, w) => {
  const fg = ratio(hex, C.white) > ratio(hex, C.ink) ? C.white : C.ink;
  return `<div style="width:${w}px;height:810px;background:${hex};color:${fg};position:relative">
  <div class="small" style="position:absolute;top:80px;left:22px">${role}</div><div style="position:absolute;bottom:80px;left:22px"><div class="h4">${name}</div>
  <div class="small" style="margin-top:12px;font-weight:600">${hex}</div><div class="tiny">RGB ${rgb(hex).join(' · ')}</div><div class="tiny">CMYK ${cmyk(hex).join(' · ')}</div></div></div>`;
};
page(abs(70, 150, `<div class="h2">Petrol<br>and Marigold.</div><div class="small muted" style="width:290px;margin-top:28px">Petrol does the work. Marigold marks the one thing to look at. Mist and Ink hold the page.</div>`) +
  abs(430, 0, `<div style="display:flex">${sw('Deep Petrol', C.deep, 'Depth', 170)}${sw('Petrol', C.petrol, 'Primary', 250)}${sw('Tide', C.tide, 'Light on dark', 170)}${sw('Marigold', C.marigold, 'Focus', 150)}${sw('Ink', C.ink, 'Text', 135)}${sw('Mist', C.mist, 'Page', 135)}</div>`));
page(abs(120, 160, '<div class="h2">One gradient,<br>used with restraint.</div>') +
  abs(120, 420, '', `width:1200px;height:90px;border-radius:45px;background:linear-gradient(90deg,${C.deep} 0%,${C.petrol} 55%,${C.tide} 100%)`) +
  abs(120, 540, `<div style="display:flex;width:1200px;justify-content:space-between">${[['Deep Petrol', C.deep, 0], ['Petrol', C.petrol, 55], ['Tide', C.tide, 100]].map(([n, h, s]) => `<div><div class="h4">${n}</div><div class="small muted">${h} · stop ${s}%</div></div>`).join('')}</div>`) +
  abs(120, 660, '<div class="small muted">For covers and campaigns. Product screens stay flat.</div>'), { label: 'Gradient' });
page(abs(120, 210, '<div class="h2">Readable<br>by design.</div><div class="small muted" style="width:300px;margin-top:40px">Every text pairing here meets WCAG AA (4.5:1). Ratios are calculated from the hex values.</div>') +
  abs(560, 90, [['Ink on Mist', C.ink, C.mist], ['White on Petrol', C.white, C.petrol], ['White on Deep Petrol', C.white, C.deep], ['Ink on Marigold', C.ink, C.marigold], ['Deep Petrol on Tide', C.deep, C.tide], ['Slate on Fog', C.slate, C.fog]]
    .map(([n, f, b]) => `<div class="row" style="width:760px;height:104px;border:0"><span style="display:flex;gap:28px;align-items:center"><span class="aa" style="color:${f};background:${b}">Aa</span><span class="h4">${n}</span></span><span class="h4">${ratio(f, b).toFixed(1)}:1</span></div>`).join('')), { label: 'Contrast' });
page(abs(120, 200, `<div style="display:grid;grid-template-columns:repeat(4,279px);gap:28px">${[['Success · Online', C.success, '#E6F2E8'], ['Warning · Idle', C.warning, '#FCF0D8'], ['Danger · Blocked', C.danger, '#FBEAE9'], ['Neutral · Offline', C.slate, C.fog]]
  .map(([n, f, b]) => `<div class="card" style="height:300px;background:${b};color:${f}"><div style="width:56px;height:56px;border-radius:28px;background:${f}"></div><div style="margin-top:auto"><div class="h4">${n}</div><div class="small">${f} on ${b}<br>${ratio(f, b).toFixed(1)}:1</div></div></div>`).join('')}</div>`) +
  abs(120, 560, '<div class="body muted">Status colours are never brand colours, and never appear without a word or an icon.</div>'), { label: 'Status colours' });

/* ── Typography ────────────────────────────────────────────────────────────── */
section = 'Typography';
const specimen = (family, role, line, dark) => abs(0, 0, `<div style="width:600px;height:810px;background:${dark ? C.deep : C.fog};color:${dark ? '#fff' : C.ink};display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:${family}"><div style="font-size:300px;font-weight:${dark ? 700 : 400}">Aa</div><div class="h3" style="font-family:${family}">${family.split(',')[0].replace(/'/g, '')}</div></div>`) +
  abs(690, 120, `<div class="small muted">${role}</div><div style="font-family:${family};font-size:38px;line-height:1.6;margin-top:30px">ABCDEFGHIJKLM<br>NOPQRSTUVWXYZ<br>abcdefghijklm<br>nopqrstuvwxyz<br>0123456789</div><div style="font-family:${family};font-size:30px;margin-top:60px">${line}</div>`);
page(specimen("'Manrope', sans-serif", 'Headlines · SemiBold and Bold', 'The day, in focus.', true));
page(specimen("'Inter', sans-serif", 'Text and interface · Regular, Medium, SemiBold', 'Twelve computers are online. Two have been idle since noon.', false));
page(abs(120, 150, [['Display', 'The day, in focus', 'h1', 'Manrope 700 · 96 / 100'], ['Headline', 'Know how the week went.', 'h2', 'Manrope 700 · 56 / 62'], ['Title', 'Activity today', 'h3', 'Manrope 600 · 34 / 42'], ['Body', 'Records appear about a minute after a computer connects.', 'body', 'Inter 400 · 20 / 30'], ['Caption', 'Last seen 2 minutes ago', 'small', 'Inter 500 · 15 / 22']]
  .map(([n, t, c, m]) => `<div class="row" style="width:1200px;min-height:104px;border:0"><span class="${c}">${t}</span><span class="small muted"><b>${n}</b> · ${m}</span></div>`).join('')) +
  abs(120, 690, '<div class="small muted">Device IDs, block patterns and enrolment codes use JetBrains Mono: <span class="mono">K7F2-9QXM</span></div>'), { label: 'Type scale' });

/* ── Graphic language ──────────────────────────────────────────────────────── */
section = 'Graphic language';
page(abs(0, 170, timeline(1440, 520, [C.petrol, C.petrol, C.tide, C.line, C.line, C.marigold], 8)) +
  abs(120, 720, '<div class="small muted">The timeline pattern: a working day as segments. Use it large, cropped at the edges, never behind body text.</div>'), { label: 'Pattern' });
page(abs(120, 220, `<div style="display:grid;grid-template-columns:repeat(6,180px);gap:24px">${Object.keys(ICONS).map((n) => `<div class="iconbox">${icon(n, C.tide, 56)}<div class="small" style="color:#9FBBC0">${n}</div></div>`).join('')}</div>`) +
  abs(120, 690, '<div class="small" style="color:#9FBBC0">24 px grid, 1.7 px line, round ends. No filled icons, no eyes, no spy imagery.</div>'), { bg: 'deep', label: 'Icons' });
const panel = (x, y, t, body) => abs(x, y, `<div class="card" style="width:588px;height:270px;background:${C.fog};border:0"><div class="small muted">${t}</div><div style="margin-top:auto;margin-bottom:auto">${body}</div></div>`);
page(panel(120, 180, 'Buttons', '<span class="btn">Add person</span> <span class="btn dk">Export CSV</span> <span class="btn ol">Refresh</span> <span class="btn dg">Block</span>') +
  panel(732, 180, 'Input', `<div class="input"><span class="muted">e.g. steam, discord</span><span class="btn">Add rule</span></div>`) +
  panel(120, 474, 'Status', `<span class="badge" style="color:${C.success};background:#E6F2E8">● Online</span> <span class="badge" style="color:${C.warning};background:#FCF0D8">● Idle</span> <span class="badge" style="color:${C.slate};background:#fff">● Offline</span> <span class="badge" style="color:${C.danger};background:#FBEAE9">⊘ Blocked</span>`) +
  panel(732, 474, 'Stat tile', `<div style="background:#fff;border-radius:10px;padding:18px 24px;width:260px"><div class="small muted">Online now</div><div class="h2">18 <span class="h4 muted">of 24</span></div></div>`) +
  abs(120, 764, ''), { label: 'Components' });

/* ── Voice ─────────────────────────────────────────────────────────────────── */
section = 'Voice';
page(abs(120, 210, '<div class="h1">How we<br>speak.</div>') + abs(120, 520, `<div class="h4" style="color:${C.petrol}">Plain, not clever.<br>Factual, not judging.<br>Open about what we record.</div>`) +
  abs(640, 150, [['Steam was closed. It is on the blocked list.', 'Violation detected! Unauthorised activity terminated.'], ['No activity since 12:40.', 'This employee is slacking off.'], ['Screenshots are taken at intervals.', 'Total visibility. Nothing escapes.'], ['Keystrokes are counted, never recorded.', 'We capture everything they do.']]
    .map(([a, b]) => `<div style="margin-bottom:52px"><div class="h4">${a}</div><div class="small muted" style="text-decoration:line-through;margin-top:8px">${b}</div></div>`).join('')), { label: 'Voice' });

/* ── Product ───────────────────────────────────────────────────────────────── */
section = 'Product';
page(abs(120, 150, '<div class="h2">Four steps<br>to a clear day.</div>') + cards([['Company', 'Sign up', 'Create the company account.'], ['Code', 'Enrol', 'One code connects a computer.'], ['Activity', 'See', 'Read the day as it happens.'], ['Block', 'Guard', 'Close what is off limits.']], 370, 300), { label: 'How it works' });
const shell = (active, title, inner) => `<div class="screen"><aside>${lock('lockDarkBg', 30)}${['Overview', 'People', 'Activity', 'Block rules', 'Reports', 'Settings'].map((n) => `<div class="nav${n === active ? ' on' : ''}">${n}</div>`).join('')}</aside><main><div class="row" style="border:0;height:40px"><span class="h4">${title}</span><span class="tiny" style="color:${C.success}">● Connected</span></div>${inner}</main></div>`;
const stat = (t, v) => `<div class="box"><div class="tiny muted">${t}</div><div class="h3">${v}</div></div>`;
const tbl = (rows) => `<div class="box" style="padding:6px 16px">${rows.map((r) => `<div class="tr">${r.map((c) => `<span>${c}</span>`).join('')}</div>`).join('')}</div>`;
const overview = shell('Overview', 'Overview', `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">${stat('Online now', '18 of 24')}${stat('Blocked today', '7')}${stat('Offline > 24h', '2')}${stat('Block rules', '12')}</div>
  <div class="box" style="margin-top:12px"><div class="tiny muted">Active computers by hour</div><div style="display:flex;align-items:flex-end;gap:14px;height:190px;margin-top:12px">${[35, 70, 88, 92, 80, 40, 75, 90, 84, 66, 30].map((h) => `<div style="flex:1;height:${h}%;background:${C.petrol};border-radius:6px 6px 0 0"></div>`).join('')}</div></div>
  <div style="margin-top:12px">${tbl([['Microsoft Word', '21h 10m'], ['Google Chrome', '18h 42m'], ['Microsoft Excel', '12h 05m']])}</div>`);
const rules = shell('Block rules', 'Block rules', `<div class="input" style="margin-bottom:12px"><span class="muted">e.g. steam, discord</span><span class="btn">Add rule</span></div>${tbl(['steam', 'discord', 'solitaire', 'netflix', 'tiktok', 'utorrent'].map((p) => [`<span class="mono">${p}</span>`, `<span style="color:${C.success}">● Active</span>`, `<span style="color:${C.danger}">Delete</span>`]))}`);
page(abs(120, 80, '<div class="h3">The console: the day at a glance.</div>') + abs(240, 170, overview));
page(abs(120, 80, '<div class="h3">Block rules: plain about what will happen.</div>') + abs(240, 170, rules));

/* ── Applications ──────────────────────────────────────────────────────────── */
section = 'Applications';
page(abs(150, 145, `<div style="width:1140px;background:#fff;border:12px solid #0B0F0F;border-radius:22px;height:600px;position:relative;overflow:hidden">
  <div style="display:flex;justify-content:space-between;align-items:center;padding:30px 50px">${lock('lockColour', 40)}<span class="small">Product &nbsp;&nbsp; Pricing &nbsp;&nbsp; Log in &nbsp;&nbsp; <span class="btn">Start free trial</span></span></div>
  <div style="position:absolute;left:50px;top:160px;width:520px"><div class="h2">See the<br>workday clearly.</div><div class="body muted" style="margin:22px 0">Activity, screenshots and app blocking for company computers. Employers tell their team what is recorded.</div><span class="btn">Start free trial</span> <span class="btn ol">See pricing</span></div>
  <div style="position:absolute;right:-60px;top:130px;background:${C.deep};border-radius:24px 0 0 0;padding:40px">${timeline(520, 420, ['#1C8395', '#12687A', '#2FA3B5', C.marigold, '#0E6070'], 8)}</div></div>`), { bg: 'grey', label: 'Website' });
const card = (bg, body) => `<div style="width:520px;height:297px;border-radius:14px;background:${bg};position:relative;box-shadow:0 24px 50px rgba(0,0,0,.22);overflow:hidden">${body}</div>`;
page(abs(150, 230, card(C.deep, `<div style="position:absolute;left:40px;top:38px">${lock('lockDarkBg', 50)}</div><div class="small" style="position:absolute;left:40px;bottom:38px;color:#fff">Name Surname<br><span style="color:#9FBBC0">Account manager</span></div>`)) +
  abs(780, 300, card(C.petrol, `${timeline(520, 297, ['#136C7D', '#0B5563'], 6)}<div style="position:absolute;left:195px;top:84px">${L.markDarkBg('height="130"')}</div>`)), { bg: 'grey', label: 'Business card' });
const post = (bg, body) => `<div style="width:380px;height:475px;border-radius:22px;background:${bg};position:relative;overflow:hidden">${body}</div>`;
page(abs(120, 170, `<div style="display:flex;gap:30px">
  ${post(C.petrol, `<div style="position:absolute;left:32px;top:32px">${lock('lockWhite', 30)}</div><div class="h2" style="position:absolute;left:32px;top:110px;color:#fff">See the<br>workday<br>clearly.</div><div style="position:absolute;bottom:-20px">${timeline(380, 150, ['#2FA3B5', C.marigold, '#08323B'], 4)}</div>`)}
  ${post(C.deep, `<div style="position:absolute;left:85px;top:100px">${L.markDarkBg('height="210"')}</div><div class="body" style="position:absolute;width:380px;text-align:center;bottom:50px;color:#fff">The day, in focus.</div>`)}
  ${post(C.fog, `<div style="position:absolute;left:32px;top:32px">${lock('lockColour', 30)}</div><div class="h3" style="position:absolute;left:32px;top:110px;width:320px">Tell your team what you record. Say it plainly.</div><div style="position:absolute;left:32px;bottom:36px"><span class="btn">Read the policy</span></div>`)}</div>`), { label: 'Social' });
page(abs(150, 260, `<div class="box" style="width:620px;padding:30px;border-radius:16px"><div style="display:flex;gap:14px;align-items:center">${L.appIcon('height="34"')}<span class="small">Hujii</span></div><div class="h3" style="color:${C.petrol};margin-top:18px">Hujii: see the workday clearly</div><div class="small muted" style="margin-top:8px">Activity records, screenshots and app blocking for company computers.</div></div>`) +
  abs(900, 220, L.appIcon('height="340"')), { label: 'Browser and search' });
page(abs(0, 0, timeline(1440, 810, ['#0F5A68', '#12687A', '#0B4752', '#0E6070'], 7)) + abs(0, 0, '', `width:1440px;height:810px;background:rgba(8,50,59,.72)`) +
  abs(0, 260, `<div style="display:flex;justify-content:center">${lock('lockDarkBg', 160)}</div><div class="h3" style="color:#fff;text-align:center;margin-top:50px">The day, in focus.</div>`, 'width:1440px'), { bg: 'deep' });

/* ── Document ──────────────────────────────────────────────────────────────── */
const css = `
@page{size:1440px 810px;margin:0}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Inter','Segoe UI',sans-serif;color:${C.ink}}
.p{width:1440px;height:810px;position:relative;overflow:hidden;break-after:page;background:#fff}
.p.deep{background:${C.deep};color:#fff}.p.petrol{background:${C.petrol};color:#fff}.p.black{background:#050E10;color:#fff}.p.grey{background:#E3E8E7}
.p.deep .muted,.p.petrol .muted{color:#9FBBC0}
footer{position:absolute;left:68px;right:60px;bottom:30px;display:flex;justify-content:space-between;font-size:12px;opacity:.55}
.chip{position:absolute;left:120px;top:84px;border:1px solid ${C.petrol};color:${C.petrol};border-radius:99px;padding:8px 22px;font-size:14px;font-weight:600;z-index:2}
.chip.d{border-color:${C.marigold};color:${C.marigold}}
.display,.h1,.h2,.h3,.h4{font-family:'Manrope','Segoe UI',sans-serif;letter-spacing:-.02em}
.display{font-size:150px;line-height:1.05;font-weight:700}.h1{font-size:88px;line-height:1.08;font-weight:700}.h2{font-size:54px;line-height:1.14;font-weight:700}
.h3{font-size:32px;line-height:1.32;font-weight:600}.h4{font-size:23px;line-height:1.35;font-weight:600}
.body{font-size:20px;line-height:1.5}.small{font-size:15px;line-height:1.5}.tiny{font-size:12px;line-height:1.7}.muted{color:${C.slate}}.mono{font-family:'JetBrains Mono',Consolas,monospace}
.row{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid ${C.line}}
.pill{border:1px solid #2A5A63;border-radius:99px;padding:18px 36px;font-size:22px;font-weight:600}
.card{display:flex;flex-direction:column;align-items:flex-start;padding:34px;border-radius:24px;background:${C.mist};border:1px solid ${C.line};color:${C.ink}}
.num{width:36px;height:36px;border:1px solid #4A7880;border-radius:18px;display:grid;place-items:center;flex:none;margin-top:4px}
.xbox{position:absolute;width:34px;height:34px;background:#BFE0E5;display:grid;place-items:center;font-style:normal;color:${C.petrol}}
.tile{border-radius:22px;position:relative;display:grid;place-items:center}.tag{position:absolute;left:18px;top:16px;font-size:12px;border:1px solid #24444B;border-radius:8px;padding:4px 12px;color:#fff}
.aa{width:76px;height:76px;border-radius:18px;display:grid;place-items:center;font-size:28px;font-weight:600;border:1px solid ${C.line}}
.iconbox{height:180px;border:1px solid #1F4A53;border-radius:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}
.btn{display:inline-block;background:${C.petrol};color:#fff;border:1px solid ${C.petrol};border-radius:8px;padding:11px 20px;font-size:15px;font-weight:600}
.btn.dk{background:${C.ink};border-color:${C.ink}}.btn.ol{background:#fff;color:${C.petrol}}.btn.dg{background:${C.danger};border-color:${C.danger}}
.input{display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid #768783;border-radius:10px;padding:8px 8px 8px 18px;font-size:15px}
.badge{display:inline-block;border-radius:99px;padding:8px 16px;font-size:15px;font-weight:600;margin-right:6px}
.screen{width:960px;height:570px;display:flex;border:1px solid ${C.line};border-radius:18px;overflow:hidden;background:${C.mist};box-shadow:0 24px 60px rgba(19,32,31,.14)}
.screen aside{width:200px;background:${C.deep};padding:22px 14px;color:#B9D3D7;font-size:14px}.screen aside svg{margin:0 8px 22px}
.nav{padding:9px 12px;border-radius:8px}.nav.on{background:${C.petrol};color:#fff}
.screen main{flex:1;padding:20px 24px}.box{background:#fff;border:1px solid ${C.line};border-radius:10px;padding:12px 16px}
.tr{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid ${C.fog};font-size:14px}.tr:last-child{border:0}.tr span{flex:1}.tr span:last-child{text-align:right}
`;
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Hujii Brand Guidelines</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Manrope:wght@600;700&family=JetBrains+Mono&display=block" rel="stylesheet">
<style>${css}</style></head><body>${pages.join('\n')}</body></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hujii-brand-'));
const htmlFile = path.join(tmp, 'guidelines.html');
fs.writeFileSync(htmlFile, html);
const chrome = (...args) => execFileSync(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${path.join(tmp, 'profile')}`, '--virtual-time-budget=15000', ...args], { stdio: 'ignore' });
chrome('--no-pdf-header-footer', `--print-to-pdf=${path.join(OUT, 'Hujii Brand Guidelines.pdf')}`, pathToFileURL(htmlFile).href);

// PNG exports with transparent backgrounds.
const png = (key, file, w, h) => {
  const f = path.join(tmp, file + '.html');
  fs.writeFileSync(f, `<style>html,body{margin:0;background:transparent}svg{display:block}</style>${L[key](`width="${w}" height="${h}"`)}`);
  chrome('--default-background-color=00000000', `--window-size=${Math.max(w, 600)},${Math.max(h, 600)}`, `--screenshot=${path.join(tmp, file + '.png')}`, pathToFileURL(f).href);
  fs.copyFileSync(path.join(tmp, file + '.png'), path.join(PNG, file + '.png'));
};
png('appIcon', 'hujii-app-icon-1024', 1024, 1024);
png('markColour', 'hujii-mark-512', 512, 512);
png('lockColour', 'hujii-logo-1052', 1052, 424);
png('lockDarkBg', 'hujii-logo-on-dark-1052', 1052, 424);
console.log(`${pages.length} pages`);
