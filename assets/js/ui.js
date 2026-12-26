/* ============================================================================
 * ui.js — 渲染层 + 交互（视图、表单、弹层）
 * ==========================================================================*/
(function (global) {
  'use strict';

  const D = global.SakuraDomain;
  const S = global.SakuraStore;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const safeColor = c => (/^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? c : '#3F7DA3');
  const contrastInk = hex => {
    const h = String(hex || '').replace('#', '');
    if (h.length !== 6) return '#17272E';
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#17272E' : '#FFFFFF';
  };
  const pad2 = n => String(n).padStart(2, '0');

  /* ---- 颜色换算：供「主色色盘 + 饱和度」这类整体调色使用 ---- */
  function rgbOf(hex) {
    const h = String(hex || '').replace('#', '');
    return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
  }
  function toHsl(hex) {
    const [r0, g0, b0] = rgbOf(hex).map(v => v / 255);
    const max = Math.max(r0, g0, b0), min = Math.min(r0, g0, b0);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l * 100];
    const d = max - min;
    const sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r0) h = ((g0 - b0) / d + (g0 < b0 ? 6 : 0)) * 60;
    else if (max === g0) h = ((b0 - r0) / d + 2) * 60;
    else h = ((r0 - g0) / d + 4) * 60;
    return [h, sat * 100, l * 100];
  }
  function toHex(h, sat, l) {
    h = ((h % 360) + 360) % 360;
    sat = Math.max(0, Math.min(100, sat)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    const seg = Math.floor(h / 60) % 6;
    const r1 = [c, x, 0, 0, x, c][seg];
    const g1 = [x, c, c, x, 0, 0][seg];
    const b1 = [0, 0, x, c, c, x][seg];
    const to = v => pad2(Math.round((v + m) * 255).toString(16));
    return '#' + to(r1) + to(g1) + to(b1);
  }

  const SETTINGS_PAGES = {
    term: '学期与课表',
    timetable: '课程时间',
    look: '外观与显示',
    range: '外观与显示',
    remind: '提醒与权限',
    features: '触感与开关',
    lang: '语言与时间',
    backup: '备份与恢复',
    data: '存储与清空',
    phone: '提醒与权限',
    account: '账号与同步',
    ai: 'AI 助手'
  };

  const THEMES = [
    { id: 'dusk', name: '暮砂', note: '傍晚 · 琥珀' },
    { id: 'sakura', name: '樱花', note: '春日 · 樱粉' },
    { id: 'light', name: '素雅', note: '素净 · 米白' },
    { id: 'night', name: '深色', note: '夜幕 · 深蓝' }
  ];
  const PALETTE_PRESETS = [
    { id: 'morandi', name: '莫兰迪', colors: ['#8FA3AD', '#C9A89B', '#9FB09E', '#B7A2B8', '#C9B79C', '#93A8AC', '#C29A9A', '#A5B399'] },
    { id: 'candy', name: '糖果马卡龙', colors: ['#FF8FAB', '#72C8FF', '#8EE3B5', '#FFB870', '#B69CFF', '#FF9CEE', '#7DD9C8', '#FFD166'] },
    { id: 'retro', name: '复古胶片', colors: ['#C86D51', '#4F7768', '#C9963B', '#6B5B7B', '#3E6B89', '#A85858', '#7D8B52', '#B57B50'] },
    { id: 'pastel', name: '柔和粉彩', colors: ['#E8A0BF', '#9AC5F4', '#A7D7C5', '#F7C8A0', '#C3B1E1', '#F4B6C2', '#A8DADC', '#E9D8A6'] }
  ];
  const CUSTOM_FONT_KEY = 'sakura.custom.font.v1';
  const META_COLOR = { dusk: '#F7F0E6', sakura: '#FBE9F2', light: '#FFFFFF', night: '#0E1418' };

  /* 主题浓度调节：以各主题强调色/晕染为基准，整体缩放饱和度、明度与晕染透明度 */
  const THEME_BOOST = {
    dusk: { accent: '#A45E3F', accent2: '#C07B54', wash: [[226, 172, 122, .32], [196, 132, 122, .18], [255, 255, 255, .34]] },
    sakura: { accent: '#E15A95', accent2: '#F79AB8', wash: [[255, 178, 204, .58], [246, 140, 182, .38], [255, 240, 246, .48]] },
    light: { accent: '#6C7A8D', accent2: '#94A2B4', wash: [[232, 236, 241, .55], [224, 230, 238, .35], [255, 255, 255, .55]] },
    night: { accent: '#4FA8DC', accent2: '#82C4EA', wash: [[44, 74, 94, .45], [52, 84, 104, .32], [18, 26, 32, .5]] }
  };
  function applyThemeBoost(root, theme, boost) {
    const b = THEME_BOOST[theme] || THEME_BOOST.sakura;
    const v = Math.max(0, Math.min(100, Number(boost) || 0));
    const k = 0.7 + (v / 50) * 0.4;          /* 饱和度 0.7 → 1.5，50 为原色 */
    const lf = 1 + ((v - 50) / 50) * 0.09;    /* 明度 0.91 → 1.09，往上更亮 */
    const adj = hex => {
      const hsv = toHsl(hex);
      const s2 = Math.min(100, hsv[1] * k);
      const l2 = Math.min(94, Math.max(10, hsv[2] * lf));
      return 'hsl(' + hsv[0].toFixed(1) + ' ' + s2.toFixed(1) + '% ' + l2.toFixed(1) + '%)';
    };
    const wa = 1 + ((v - 50) / 50) * 0.6;     /* 晕染透明度 0.4 → 1.6 */
    root.style.setProperty('--accent', adj(b.accent));
    root.style.setProperty('--accent-2', adj(b.accent2));
    b.wash.forEach((w, i) => {
      root.style.setProperty('--wash-' + (i + 1),
        'rgba(' + w[0] + ',' + w[1] + ',' + w[2] + ',' + Math.min(1, w[3] * wa) + ')');
    });
  }

  const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const APP_VERSION = '1.63.2';

  /* 版本更新说明：新版本在此追加一条（version 与 APP_VERSION 对齐），首次进入会弹公告 */
  /* 版本更新公告：中英双语数据独立在 release-notes.js（global.SakuraReleaseNotes） */
  const RELEASE_NOTES = global.SakuraReleaseNotes || [];

  const ICON = {
    week: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><g class="tick-highlight"><rect x="5" y="12" width="14" height="5" rx="2.2" fill="currentColor" stroke="none" opacity="0"/></g></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    task: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.2 12l2.6 2.6 5-5.2"/></svg>',
    today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><g class="tick-rays"><path class="ray" d="M12 2.5v2"/><path class="ray" d="M12 19.5v2"/><path class="ray" d="M2.5 12h2"/><path class="ray" d="M19.5 12h2"/><path class="ray" d="M5.2 5.2l1.4 1.4"/><path class="ray" d="M17.4 17.4l1.4 1.4"/><path class="ray" d="M18.8 5.2l-1.4 1.4"/><path class="ray" d="M6.6 17.4l-1.4 1.4"/></g></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><g class="tick-hand"><path d="M12 7.5V12l3 2"/></g></svg>',
    transfer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g class="tick-arrow tick-arrow-a"><path d="M7 20V5M7 20l-3-3M7 20l3-3"/></g><g class="tick-arrow tick-arrow-b"><path d="M17 4v15M17 4l-3 3M17 4l3 3"/></g></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g class="tick-head"><circle cx="12" cy="8.2" r="3.2"/></g><path d="M5.6 19.2c.9-3.3 3.4-5.1 6.4-5.1s5.5 1.8 6.4 5.1"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 5.5L16 12l-6.5 6.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L20 8l-4-4L4 16v4z"/><path d="M14.5 5.5l4 4"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5H6a2 2 0 0 0-2 2v9"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M12 15l-4-4M12 15l4-4M5 19h14"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M12 5L8 9M12 5l4 4M5 19h14"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M12 4L8 8M12 4l4 4"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>',
    palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.7 1.8-1.6 0-1.3-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5h1.6c2 0 3.4-1.4 3.4-3.4A7.9 7.9 0 0 0 12 3.5z"/><circle cx="8" cy="9" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="9" r="1.1" fill="currentColor" stroke="none"/></svg>',
    ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.9L19 9.5l-5.2 1.6L12 16l-1.8-4.9L5 9.5l5.2-1.6L12 3z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"/><path d="M5.5 15l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5z"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2.6"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/><path d="M12 14.6v2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.8s6.2-5.2 6.2-10.3a6.2 6.2 0 1 0-12.4 0C5.8 15.6 12 20.8 12 20.8z"/><circle cx="12" cy="10.4" r="2.2"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 7h10M4 12h16M4 17h7"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.4"/><path d="M20 5v6h-6"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.5L12 16.4l-5 2.5.9-5.5-4-3.9 5.6-.8L12 3.6z"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3h-3zM20 14h.01M14 20h.01M17 17h3v3h-3z"/></svg>',
    github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.72-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .96-.31 3.15 1.18.91-.25 1.89-.38 2.87-.38.98 0 1.96.13 2.87.38 2.19-1.49 3.15-1.18 3.15-1.18.62 1.59.23 2.76.11 3.05.73.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.4-5.25 5.68.41.35.77 1.05.77 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.21.67.8.56C20.71 21.39 23.5 17.08 23.5 12 23.5 5.65 18.35.5 12 .5z"/></svg>',
    afdian: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 6.6c1.5-.8 3.4-.3 4.8.7 1.4 1 3 1.1 4.6 1.1 3.2 0 5.6 2.1 5.6 4.7 0 2.7-2.4 4.8-5.5 4.8-3 0-5.4-1.8-5.4-4.2 0-1.8 1.1-3.3 2.8-3.9"/><path d="M5.2 6.6c1.1 1.2 2.4 1.6 3.7 1.5"/><path d="M18.6 16.2l2.1-.6"/><circle cx="13.2" cy="13.8" r=".7" fill="currentColor" stroke="none"/><circle cx="16.4" cy="13.2" r=".7" fill="currentColor" stroke="none"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>',
    reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14L3.5 9l5-5"/><path d="M3.5 9h10.5a6 6 0 0 1 0 12H9"/></svg>',
    feedback: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16v11h-8.5L6 21v-4.5H4z"/><path d="M12 9.5v3.5"/><path d="M12 15.5v.01"/></svg>'
  };

  /* 樱花标志（五瓣），与 App / PWA / iOS 图标一致，替代旧的海浪 logo */
  function sakuraMark() {
    const petal = 'M-1.4 -3.7 Q-27.4 -64.4 -45.2 -117.6 Q-51.4 -149.4 -37.2 -167.9 Q-19.5 -158.8 0 -142 Q19.5 -158.8 37.2 -167.9 Q51.4 -149.4 45.2 -117.6 Q27.4 -64.4 1.4 -3.7 Z';
    const petals = [0, 72, 144, 216, 288].map(r => '<path d="' + petal + '" transform="rotate(' + r + ')"/>').join('');
    return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><g transform="translate(12 12.1) scale(0.053)">' + petals + '</g></svg>';
  }

  /* 天气图标（stroke 风格，与主题一致） */
  const WEATHER_ICONS = {
    clear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/></svg>',
    partly: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="8" r="3"/><path d="M5.3 6V5M7.5 3.2V2.6M9.8 5.2H8.8"/><path d="M9 16.5a4 4 0 1 1 .6-7.9A5 5 0 0 1 19 11.5a3.2 3.2 0 0 1-1 6H9z"/></svg>',
    cloudy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18.5a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 11a4 4 0 0 1-1 7.5H7z"/></svg>',
    fog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 15h16M6 18h12M8 12h8"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 7.5a4 4 0 0 1-1 7.5H7z"/><path d="M8.5 17.5v2.5M12.5 17.5v2.5M16.5 17.5v2.5"/></svg>',
    snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 7.5a4 4 0 0 1-1 7.5H7z"/><path d="M9 18l.01 0M12.5 18l.01 0M16 18l.01 0"/></svg>',
    thunder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 7.5a4 4 0 0 1-1 7.5H7z"/><path d="M12.5 15.5l-2.2 3h2.6l-1.7 3"/></svg>'
  };

  /* Open-Meteo WMO 天气代码 → 图标 + 中文名 */
  function weatherMeta(code) {
    const c = Number(code);
    if (c === 0 || c === 1) return { icon: WEATHER_ICONS.clear, name: '晴' };
    if (c === 2) return { icon: WEATHER_ICONS.partly, name: '多云' };
    if (c === 3) return { icon: WEATHER_ICONS.cloudy, name: '阴' };
    if (c === 45 || c === 48) return { icon: WEATHER_ICONS.fog, name: '雾' };
    if (c >= 51 && c <= 57) return { icon: WEATHER_ICONS.rain, name: '毛毛雨' };
    if (c >= 61 && c <= 67) return { icon: WEATHER_ICONS.rain, name: '雨' };
    if (c >= 71 && c <= 77) return { icon: WEATHER_ICONS.snow, name: '雪' };
    if (c >= 80 && c <= 82) return { icon: WEATHER_ICONS.rain, name: '阵雨' };
    if (c >= 85 && c <= 86) return { icon: WEATHER_ICONS.snow, name: '阵雪' };
    if (c >= 95) return { icon: WEATHER_ICONS.thunder, name: '雷暴' };
    return { icon: WEATHER_ICONS.cloudy, name: '多云' };
  }

  /* ------------------------------- 工具函数 ------------------------------- */

  function fmtSize(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return Math.round(b) + ' B';
  }

  function fmtGap(min) {
    min = Math.max(0, Math.round(min));
    if (min < 60) return min + ' 分钟';
    const h = Math.floor(min / 60), m = min % 60;
    return h + ' 小时' + (m ? ' ' + pad2(m) + ' 分' : '');
  }
  function fmtCountdown(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60), s = total % 60;
    return pad2(m) + ':' + pad2(s);
  }
  function fmtMMDD(d) { return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()); }
  function fmtTime(mins) { return pad2(Math.floor(mins / 60)) + ':' + pad2(mins % 60); }
  function cnWeekday(d) { return '星期' + '一二三四五六日'[D.weekdayOf(d) - 1]; }

  /* 手机竖屏：课表按屏幕宽度铺满，不再横向拖动 */
  function isPhone() {
    return global.matchMedia
      ? global.matchMedia('(max-width: 760px)').matches
      : (global.innerWidth <= 760);
  }

  function currentWeek(sem) {
    const manual = Number(sem.weekOverride) || 0;
    if (manual > 0) return Math.max(1, Math.min(Number(sem.totalWeeks) || 18, manual));
    const w = D.weekOf(sem, new Date());
    return Math.max(1, Math.min(Number(sem.totalWeeks) || 18, w));
  }

  function nowLineRatio(sem, now) {
    const mins = D.nowMinutes(now);
    const secs = sem.sections;
    if (!secs || !secs.length) return 0;
    const first = D.hmToMin(secs[0].start), last = D.hmToMin(secs[secs.length - 1].end);
    if (mins <= first) return 0;
    if (mins >= last) return 1;
    for (let i = 0; i < secs.length; i++) {
      const s = D.hmToMin(secs[i].start), e = D.hmToMin(secs[i].end);
      if (mins >= s && mins <= e) return (i + (mins - s) / Math.max(1, e - s)) / secs.length;
      const nextStart = secs[i + 1] ? D.hmToMin(secs[i + 1].start) : e;
      if (mins > e && mins < nextStart) return (i + 1) / secs.length;
    }
    return 0;
  }

  /* 按当前界面语言翻译一条文本：英文界面才查英文词表，繁体走简转繁，简体原样返回 */
  function i18nText(s) {
    const I = global.SakuraI18n;
    if (!I) return s;
    const lang = I.currentLang ? I.currentLang() : 'zh';
    if (lang === 'en') return I.translate(s);
    if (lang === 'zh-TW' && I.toTraditional) return I.toTraditional(s);
    return s;
  }

  function download(filename, text, type) {
    if (window.electronSave && window.electronSave.saveFile) {
      window.electronSave.saveFile(filename, text);
      return;
    }
    if (window.SakuraNative && window.SakuraNative.available) {
      window.SakuraNative.saveFile(filename, type || 'text/plain', text);
      return;
    }
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  /* 打开外部链接：用 <a target="_blank"> 模拟点击。Android WebView 里 window.open 被
     setJavaScriptCanOpenWindowsAutomatically(false) 禁用，只有 <a> 的导航才会走
     shouldOverrideUrlLoading 交给系统浏览器；网页 / 桌面壳则新标签打开。 */
  function openLink(url) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* 教务系统协议选项：id + 展示名（与 edu.js 的 PROTOCOLS 对齐），胶囊按钮与自动识别共用 */
  const EDU_PROTO_OPTIONS = [
    ['qz', '强智教务'], ['zf_new', '新正方教务'], ['servicehall', '服务大厅/CAS'],
    ['wisedu', '金智'], ['urp', 'URP'], ['kingo', '青果'], ['chaoxing', '超星']
  ];
  function eduProtoLabel(proto) {
    const hit = EDU_PROTO_OPTIONS.find(p => p[0] === proto);
    return hit ? hit[1] : (proto || '');
  }

  /* ------------------------------- 主对象 ------------------------------- */

  const UI = {
    /* 当前版本号（测试与调试用） */
    version: APP_VERSION,
    state: {
      view: 'week',
      week: 1,
      modal: null,
      draft: null,
      search: '',
      settingsTab: 'look',
      settingsPage: null,
      setQuery: '',
      remFilter: 'all',
      remQuery: '',
      flashId: null,
      todayHighlight: null,
      weather: null,
      update: null,
      transfer: { tab: 'import', csv: '', code: '', pending: null, message: null, warn: false, imagePending: null, edu: null, eduUrl: '', eduProtocol: 'qz' },
      secDraft: null,
      secCustom: null,
      importFlow: null,
      schools: { q: '', province: '' },
    },

    /* 生命周期 */
    boot() {
      window.addEventListener('sakura:corrupt', () => this.toast('检测到本地数据损坏，已保留原数据副本并重建。', true));
      window.addEventListener('sakura:save-error', () => this.toast('保存失败，可能是存储空间不足，请及时导出备份。', true));
      window.addEventListener('sakura:quota', ev => this.warnQuota(ev && ev.detail));
      S.init();
      if (S.hydrate) S.hydrate().then(restored => { if (restored) this.render(true); });
      if (global.SakuraSecret) {
        global.SakuraSecret.load().then(() => {
          /* 迁移旧版本的明文 Key（如果还留在 settings.ai 里）到安全存储，并清除明文 */
          const legacy = S.settings.ai && S.settings.ai.apiKey;
          if (legacy) {
            global.SakuraSecret.setKey(legacy).then(() => {
              const ai = Object.assign({}, S.settings.ai || {});
              delete ai.apiKey;
              S.updateSettings({ ai });
              this.render(true);
            });
          } else {
            this.render(true);
          }
        });
      }
      const sem = S.activeSchedule();
      this.state.week = currentWeek(sem);
      if (global.SakuraI18n) global.SakuraI18n.setLang();
      this.applyTheme(S.settings.theme);
      this.applyMotion();
      this.applyCustomFont();
      /* 跟随系统深色：系统切换深浅色时立刻换主题 */
      if (global.matchMedia && !this._themeMqBound) {
        this._themeMqBound = true;
        const mq = global.matchMedia('(prefers-color-scheme: dark)');
        const onScheme = () => {
          if (!(S.settings && S.settings.themeFollow)) return;
          this.applyTheme(S.settings.theme);
      this.applyMotion();
      this.applyCustomFont();
          this.render(true);
        };
        if (mq.addEventListener) mq.addEventListener('change', onScheme);
        else if (mq.addListener) mq.addListener(onScheme);
      }
      this.render();
      this.bind();
      /* 桌面端（Electron）异步探测本机离线 OCR 可用性，就绪后缓存状态 */
      if (global.electronOcr && typeof global.electronOcr.available === 'function') {
        Promise.resolve(global.electronOcr.available()).then(ok => {
          this.state.desktopOcr = !!ok;
          if (ok && this.state.view === 'transfer') this.render(true);
        }).catch(() => { this.state.desktopOcr = false; });
      }
      /* 点通知冷启动：取走原生留下的「打开今日页」请求（没有就返回 null） */
      if (global.SakuraNative && global.SakuraNative.available && global.SakuraNative.consumeOpenRequest) {
        try {
          const req = global.SakuraNative.consumeOpenRequest();
          if (req) this.openTodayFromNotification(req);
        } catch (e) { /* 取不到就按默认首页 */ }
      }
      /* 口令 / 链接导入：支持 #import=<code> 或 ?import=<code> */
      try {
        const hash = String(location.hash || '');
        const search = String(location.search || '');
        let importCode = '';
        const hm = hash.match(/[#&]import=([^&]+)/);
        const sm = search.match(/[?&]import=([^&]+)/);
        if (hm) importCode = decodeURIComponent(hm[1]);
        else if (sm) importCode = decodeURIComponent(sm[1]);
        if (importCode) {
          this.state.transfer.code = importCode;
          this.state.transfer.tab = 'share';
          this.state.view = 'transfer';
          this.render();
          this.toast('已填入分享码，点「导入这段码」即可添加');
        }
      } catch (e) { /* 忽略链接解析异常 */ }
      /* 注册桌面快捷方式回调 */
      window.sakuraShortcut = (act) => {
        if (act === 'today') {
          this.state.view = 'today';
          this.render();
        } else if (act === 'import') {
          this.state.view = 'transfer';
          this.state.transfer.tab = 'import';
          this.render();
        } else if (act === 'new_memo') {
          this.state.view = 'reminders';
          this.render();
          this.state.modal = { type: 'memo-edit', kind: 'memo', id: '', tid: '' };
          this.renderModal();
        }
      };
      /* 冷启动桌面快捷方式兜底：取走原生在 WebView 加载前缓存的快捷方式指令 */
      if (global.SakuraNative && global.SakuraNative.available && global.SakuraNative.consumeShortcut) {
        try {
          const scAct = global.SakuraNative.consumeShortcut();
          if (scAct) window.sakuraShortcut(scAct);
        } catch (e) { /* 忽略 */ }
      }
      /* 数据层任意变更时失效视图缓存，防止切页时命中脏 DOM */
      if (!this._storeCacheBound) {
        this._storeCacheBound = true;
        window.addEventListener('sakura:store', () => { this._viewCache = Object.create(null); });
      }
      this.tick();
      /* 冷启动零强制权限弹窗，直接继续启动流程（公告 → 更新检查） */
      this.continueStartupFlow();
      this.loadWeather();
      /* 启动时自动检测更新与异步热更新学校规则 */
      this.checkVersion(true);
      if (global.SakuraSchools && typeof global.SakuraSchools.syncRemoteRules === 'function') {
        global.SakuraSchools.syncRemoteRules().catch(() => {});
      }
    },

    /* 外观跟随系统：系统是深色时用「深色」主题（设置里选的主题当作浅色时的选择） */
    effectiveTheme(theme) {
      const t = THEMES.some(x => x.id === theme) ? theme : 'sakura';
      if (!(S.settings && S.settings.themeFollow)) return t;
      let dark = false;
      const nat = window.SakuraNative && window.SakuraNative.available;
      if (nat) {
        /* Android WebView 的 prefers-color-scheme 不一定会跟系统切，原生直接读 uiMode 最可靠 */
        try {
          const st = window.SakuraNative.status();
          if (st && typeof st.night === 'boolean') dark = st.night;
          else if (global.matchMedia) dark = global.matchMedia('(prefers-color-scheme: dark)').matches;
        } catch (e) {
          if (global.matchMedia) dark = global.matchMedia('(prefers-color-scheme: dark)').matches;
        }
      } else if (global.matchMedia) {
        dark = global.matchMedia('(prefers-color-scheme: dark)').matches;
      }
      return dark ? 'night' : t;
    },

    applyTheme(theme, skipBars) {
      const stored = THEMES.some(t => t.id === theme) ? theme : 'sakura';
      const eff = this.effectiveTheme(stored);
      document.documentElement.setAttribute('data-theme', eff);
      const meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', META_COLOR[eff] || META_COLOR.sakura);
      /* 手机状态栏 / 底部导航条跟着主题一起换；转场中可延后到结束后再改，避免 MIUI/HyperOS 改系统栏导致错位 */
      const bg = META_COLOR[eff] || META_COLOR.sakura;
      applyThemeBoost(document.documentElement, eff, Number((S.settings && S.settings.themeBoost) != null ? S.settings.themeBoost : 50));
      if (!skipBars && global.AndroidSakura && global.AndroidSakura.setBars) {
        try { global.AndroidSakura.setBars(bg, eff !== 'night'); } catch (e) { /* 网页版忽略 */ }
      }
    },

    /* 选图用的 input 挂在 body 上，不放在设置页里：从系统选图返回时 sakura:resume 会重绘 #app，
       若 input 在 #app 里会被替换成新元素，选图结果的 change 事件就落在已移除的旧元素上（选了图没反应）。 */
    ensureBgInput() {
      let f = document.getElementById('bg-file');
      if (!f) {
        f = document.createElement('input');
        f.type = 'file';
        f.id = 'bg-file';
        f.accept = 'image/*';
        f.hidden = true;
        f.setAttribute('aria-hidden', 'true');
        document.body.appendChild(f);
      }
      return f;
    },

    /* 课表背景图：选择 → canvas 压到 ≤1024px 的 JPEG → 存 settings.bgImage（只在本机） */
    compressBg(file) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onerror = () => reject(new Error('read'));
        fr.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('decode'));
          img.onload = () => {
            const MAX = 1024;
            const scale = Math.min(1, MAX / Math.max(img.width || 1, img.height || 1));
            const w = Math.max(1, Math.round((img.width || 1) * scale));
            const h = Math.max(1, Math.round((img.height || 1) * scale));
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = h;
            const ctx = cv.getContext('2d');
            if (!ctx) { reject(new Error('canvas')); return; }
            ctx.drawImage(img, 0, 0, w, h);
            let out = cv.toDataURL('image/jpeg', 0.72);
            if (out.length > 620000) out = cv.toDataURL('image/jpeg', 0.5);
            resolve(out);
          };
          img.src = String(fr.result || '');
        };
        fr.readAsDataURL(file);
      });
    },

    async setBgFromFile(file) {
      if (!file) return false;
      if (!/^image\//.test(file.type || '')) { this.toast('请选择图片文件（JPG / PNG）', true); return false; }
      if (file.size > 12 * 1024 * 1024) { this.toast('图片超过 12MB，换一张小一点的', true); return false; }
      let data = '';
      try { data = await this.compressBg(file); }
      catch (e) { this.toast('这张图片读不出来，换一张试试', true); return false; }
      if (!data || data.length > 700000) { this.toast('图片处理失败，换一张试试', true); return false; }
      S.updateSettings({ bgImage: data });
      this.render(true);
      this.toast('背景图设好了');
      return true;
    },

    /* 动态反馈总开关：控制按压回弹、极淡柔光涟漪与微动效 */
    motionOn() {
      if (S.settings && S.settings.motionEffects === false) return false;
      if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      return true;
    },

    applyMotion() {
      const on = !(S.settings && S.settings.motionEffects === false);
      document.documentElement.dataset.motion = on ? 'on' : 'off';
    },

    /* 极淡落指柔光涟漪（弱到刚好可感知落点，不抢视觉） */
    spawnRipple(el, ev) {
      if (!el || !this.motionOn()) return;
      if (el.disabled || el.classList.contains('is-dragging')) return;
      /* 防止涟漪逃逸到外层祖先（如弹窗/顶部菜单），非定位容器跳过 */
      if (getComputedStyle(el).position === 'static') return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const old = el.querySelector('.sakura-ripple');
      if (old) old.remove();
      const sp = document.createElement('span');
      sp.className = 'sakura-ripple';
      const size = Math.max(rect.width, rect.height) * 1.45;
      const x = (ev && typeof ev.clientX === 'number' ? ev.clientX - rect.left : rect.width / 2) - size / 2;
      const y = (ev && typeof ev.clientY === 'number' ? ev.clientY - rect.top : rect.height / 2) - size / 2;
      sp.style.width = size + 'px';
      sp.style.height = size + 'px';
      sp.style.left = x + 'px';
      sp.style.top = y + 'px';
      el.appendChild(sp);
      setTimeout(() => { if (sp.parentNode) sp.remove(); }, 340);
    },

    /* 输入框校验轻抖动提示 */
    shakeEl(el) {
      if (!el || !this.motionOn()) return;
      el.classList.remove('is-shake');
      void el.offsetWidth;
      el.classList.add('is-shake');
      setTimeout(() => el.classList.remove('is-shake'), 400);
    },

    /* 按键震动：原生线性马达分级波形优先，网页版退回 Vibration API */
    hapticsOn() {
      return !!(S.settings && S.settings.haptics === true);
    },

    tapFeedback(kind) {
      if (!this.hapticsOn()) return;
      const k = typeof kind === 'string'
        ? kind
        : (kind >= 3 ? 'heavy' : (kind <= 1 ? 'tick' : 'click'));
      const isSemantic = k === 'success' || k === 'error';
      const now = Date.now();
      if (!isSemantic && now - (this._lastTap || 0) < 42) return;
      this._lastTap = now;
      const strength = Number(S.settings.hapticsLevel) || 2;
      if (global.AndroidSakura && global.AndroidSakura.hapticKind) {
        try { global.AndroidSakura.hapticKind(k, strength); return; } catch (e) { /* 回退 */ }
      } else if (global.AndroidSakura && global.AndroidSakura.tapLevel) {
        try { global.AndroidSakura.tapLevel(strength); return; } catch (e) { /* 回退 */ }
      } else if (global.AndroidSakura && global.AndroidSakura.tap) {
        try { global.AndroidSakura.tap(); return; } catch (e) { /* 回退 */ }
      }
      if (navigator.vibrate) {
        const pat = k === 'success' ? [8, 38, 12]
          : k === 'error' ? [15, 36, 18]
          : k === 'heavy' ? (strength >= 3 ? 16 : 12)
          : k === 'tick' ? (strength <= 1 ? 4 : 6)
          : (strength >= 3 ? 13 : strength <= 1 ? 6 : 9);
        try { navigator.vibrate(pat); } catch (e) { /* 没有就算了 */ }
      }
    },

    /* 按当前课表的「主色 / 跟随 / 饱和度」重算一门课的颜色 */
    paintColor(raw, style) {
      const hex = safeColor(raw);
      const st = style || ((S.activeSchedule() || {}).style || {});
      const base = st.colorHue == null ? null : Number(st.colorHue);
      const follow = Math.max(0, Math.min(100, Number(st.colorFollow) || 0)) / 100;
      const sat = st.colorSat == null ? 100 : Number(st.colorSat);
      if (sat === 100 && (base == null || !follow)) return hex;
      let [h0, s0, l0] = toHsl(hex);
      let h = h0;
      if (base != null && follow > 0) {
        const diff = ((base - h0 + 540) % 360) - 180;
        h = (h0 + diff * follow + 360) % 360;
      }
      const k = sat / 100;
      const s2 = Math.max(6, Math.min(100, s0 * k));
      /* 色度到 100% 就封顶，越往后越用“提亮”表达更鲜明，而不是压暗 */
      let l2 = l0;
      if (k > 1) l2 = Math.min(88, l0 + (100 - l0) * Math.min(0.40, (k - 1) * 0.34));
      return toHex(h, s2, l2);
    },

    /* 拖动色盘时的即时重绘：只改每个课程块的 --c，不重建整页 */
    repaintBlocks(huePatch) {
      const sem = S.activeSchedule();
      if (!sem) return;
      const style = huePatch ? Object.assign({}, sem.style, huePatch) : sem.style;
      $$('.board .block').forEach(el => {
        const raw = el.getAttribute('data-c');
        if (raw) el.style.setProperty('--c', this.paintColor(raw, style));
      });
    },

    previewStyle(key, raw) {
      const board = $('.board');
      if (!board) return;
      const v = Number(raw);
      if (key === 'colorSat' || key === 'colorFollow') {
        this.repaintBlocks({ [key]: v });
        return;
      }
      const map = {
        itemHeight: [['--row-h', v + 'px']],
        radius: [['--block-radius', v + 'px']],
        itemAlpha: [['--block-alpha', v / 100]],
        itemTextSize: [['--block-text', v + 'px']],
        headerTextSize: [['--head-text', v + 'px']],
        otherWeekAlpha: [['--other-alpha', v / 100]],
        blockFill: [
          ['--fill', v + '%'],
          ['--fill-low', (v * 0.75).toFixed(1) + '%'],
          ['--fill-ring', (v * 0.76).toFixed(1) + '%'],
          ['--fill-ring2', (v * 1.05).toFixed(1) + '%'],
          ['--fill-hatch', (v * 0.29).toFixed(1) + '%']
        ]
      };
      if (map[key]) map[key].forEach(pair => board.style.setProperty(pair[0], pair[1]));
      if (key === 'blankArea') {
        const sc = board.closest('.board-scroll');
        if (sc) sc.style.paddingBottom = v + 'px';
      }
    },

    toast(msg, warn) {
      /* 仅保留警告/错误提示；普通成功提示静默，撤销类提示走 toastUndo */
      if (!warn) return;
      const root = $('#toast-root');
      const el = document.createElement('div');
      el.className = 'toast is-warn';
      el.textContent = i18nText(msg);
      root.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'opacity .3s, transform .3s';
        el.style.opacity = '0';
        el.style.transform = 'translateY(6px)';
        setTimeout(() => el.remove(), 320);
      }, 2600);
    },

    toastUndo(msg, onUndo) {
      const root = $('#toast-root');
      const el = document.createElement('div');
      el.className = 'toast has-action';
      const txt = document.createElement('span');
      txt.textContent = i18nText(msg);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = i18nText('撤销');
      let done = false;
      const close = () => {
        if (done) return;
        done = true;
        el.style.transition = 'opacity .25s, transform .25s';
        el.style.opacity = '0';
        el.style.transform = 'translateY(6px)';
        setTimeout(() => el.remove(), 260);
      };
      btn.addEventListener('click', () => {
        if (done) return;
        try { if (typeof onUndo === 'function') onUndo(); } catch (e) { /* 忽略 */ }
        close();
      });
      el.appendChild(txt);
      el.appendChild(btn);
      root.appendChild(el);
      setTimeout(close, 3600);
    },

    /* 存储接近上限时的分级提示：每个等级只弹一次，避免反复打扰 */
    warnQuota(d) {
      const level = (d && d.level) || 'warn';
      const kb = Math.round(((d && d.usageBytes) || 0) / 1024);
      const key = 'quota:' + level;
      this._quotaShown = this._quotaShown || {};
      if (this._quotaShown[key]) return;
      this._quotaShown[key] = true;
      if (level === 'critical') {
        this.toast('数据较大（约 ' + kb + ' KB），本地存储接近上限，请立即导出备份。', true);
      } else {
        this.toast('数据约 ' + kb + ' KB，建议导出备份以防存储写满。');
      }
    },

    /* ----------------------------- 渲染入口 ----------------------------- */

    feat(key) {
      const f = S.settings.features || {};
      return f[key] !== false;
    },

    topActions() {
      const v = this.state.view;
      if (v === 'week') {
        return '<button class="icon-btn" data-act="menu-export" aria-label="分享与导出">' + ICON.share + '</button>' +
          '<button class="icon-btn mobile-only" data-act="menu-schedules" aria-label="切换课表">' + ICON.list + '</button>' +
          (this.feat('themeToggle') ? '<button class="icon-btn" data-act="cycle-theme" aria-label="切换主题">' + ICON.palette + '</button>' : '') +
          (this.feat('addCourse') ? '<button class="icon-btn" data-act="menu-add" aria-label="添加课程">' + ICON.plus + '</button>' : '');
      }
      if (v === 'today') {
        return '<button class="icon-btn mobile-only" data-act="menu-schedules" aria-label="切换课表">' + ICON.list + '</button>';
      }
      if (v === 'reminders') {
        return '<button class="icon-btn" data-act="open-memo-import" aria-label="导入任务或日历" title="导入任务/日历">' + ICON.upload + '</button>' +
          '<button class="icon-btn" data-act="open-memo-edit" aria-label="新建任务" title="新建任务">' + ICON.plus + '</button>';
      }
      return '';
    },

    /* 收集当前课表全部待办（独立随手记 + 绑定课程备忘），严格按 scheduleId 隔离 */
    collectAllTodos(sem) {
      const sid = sem ? sem.id : '';
      const courses = sem ? S.coursesOf(sid) : [];
      const all = [];
      (Array.isArray(S.memos) ? S.memos : []).forEach(m => {
        if (!m) return;
        if (sid && m.scheduleId && m.scheduleId !== sid) return;
        all.push({ kind: 'memo', item: m, course: null });
      });
      courses.forEach(c => {
        (c.tasks || []).forEach(t => all.push({ kind: 'task', item: t, course: c }));
      });
      return all;
    },

    /* 待办角标数：仅统计已过期或今天到期的未完成事项 */
    pendingReminderCount(sem) {
      const todayKey = D.ymd(new Date());
      return this.collectAllTodos(sem || S.activeSchedule()).filter(x => !x.item.done && x.item.due && x.item.due <= todayKey).length;
    },

    syncTabBadge() {
      const tab = document.querySelector('.tabbar .tab[data-view="reminders"]');
      if (!tab) return;
      const badge = tab.querySelector('.tab-badge');
      const n = this.pendingReminderCount();
      if (n <= 0) { if (badge) badge.remove(); return; }
      const txt = n > 99 ? '99+' : String(n);
      if (badge) badge.textContent = txt;
      else {
        const el = document.createElement('i');
        el.className = 'tab-badge';
        el.textContent = txt;
        tab.appendChild(el);
      }
    },

    viewCacheKey(view, sem) {
      const st = S.settings || {};
      const tr = this.state.transfer || {};
      const f = st.features || {};
      return [
        view,
        S.rev || 0,
        D.ymd(new Date()),
        sem ? sem.id : '',
        view === 'week' ? this.state.week : '',
        view === 'settings' ? (this.state.settingsPage || '') : '',
        view === 'reminders' ? (this.state.remFilter || 'all') + ':' + (this.state.remQuery || '') : '',
        view === 'transfer' ? (tr.tab || 'import') + ':' + (this.state.eduManualOpen ? 1 : 0) : '',
        st.theme || '',
        st.lang || '',
        f.today !== false ? 1 : 0,
        f.clock !== false ? 1 : 0,
        f.transfer !== false ? 1 : 0,
        f.ai !== false ? 1 : 0,
        f.addCourse !== false ? 1 : 0,
        f.themeToggle !== false ? 1 : 0,
        st.lastBackupAt || 0
      ].join('|');
    },

    render(keepScroll, opts) {
      const useCache = !!(opts && opts.useCache);
      const y = window.scrollY;
      const sem = S.activeSchedule();
      if (['today', 'clock', 'transfer'].includes(this.state.view) && !this.feat(this.state.view)) {
        this.state.view = 'week';
      }
      document.documentElement.classList.toggle('no-anim', !this.feat('animations'));
      /* 手机课表页固定一屏，禁止整页滚动（空课表/其它页照常滚） */
      const weekLock = this.state.view === 'week' && isPhone() && S.coursesOf(sem.id).length > 0;
      document.documentElement.classList.toggle('week-lock', weekLock);
      const aiFab = (this.state.view === 'week' && this.feat('ai') && global.SakuraAI && global.SakuraAI.configured())
        ? '<button class="ai-fab" data-act="open-ai" aria-label="AI 助手">' + ICON.ai + '</button>'
        : '';
      const backtop = this.state.view === 'settings'
        ? ''
        : '<button class="backtop" data-act="backtop" aria-label="回到顶部">' + ICON.up + '</button>';
      /* 视图切换（课表/今日/提醒/个人等）按 Tab 顺序判断方向，左右轻量滑入 */
      const NAV_ORDER = ['week', 'today', 'reminders', 'clock', 'transfer', 'settings'];
      const prevView = this._lastView;
      const viewChanged = prevView !== undefined && prevView !== this.state.view;
      let dirCls = '';
      if (viewChanged) {
        const prevIdx = NAV_ORDER.indexOf(prevView);
        const nextIdx = NAV_ORDER.indexOf(this.state.view);
        if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) {
          dirCls = nextIdx > prevIdx ? ' is-dir-next' : ' is-dir-prev';
        }
      }
      this._lastView = this.state.view;
      if (!this._viewCache) this._viewCache = Object.create(null);
      const cacheKey = this.viewCacheKey(this.state.view, sem);
      const appEl = $('#app');
      /* 常驻视图缓存：仅在纯底部导航切页（useCache:true）且该视图缓存未失效时直接复用 DOM 节点（零 innerHTML 重建） */
      if (useCache && viewChanged && appEl && typeof appEl.querySelector === 'function') {
        const curApp = appEl.querySelector('.app');
        const curViewEl = appEl.querySelector('#view');
        const cached = this._viewCache[this.state.view];
        if (curApp && curViewEl && cached && cached.key === cacheKey && cached.node && curViewEl.parentNode && typeof curViewEl.parentNode.replaceChild === 'function') {
          /* 保存离开页的 DOM 节点 */
          const prevKey = this._lastViewKey;
          if (prevView && prevKey) {
            this._viewCache[prevView] = { key: prevKey, node: curViewEl };
          }
          /* 更新外层切换方向动画类 */
          curApp.className = 'app';
          void curApp.offsetWidth;
          curApp.className = 'app is-view-switch' + dirCls;
          /* 交换主视图节点 */
          curViewEl.parentNode.replaceChild(cached.node, curViewEl);
          this._lastViewKey = cacheKey;
          /* 局部同步顶栏、侧边栏、底栏高亮与浮钮 */
          const slot = appEl.querySelector('#topbar-slot');
          if (slot) slot.innerHTML = this.topbarLeft(sem);
          const acts = appEl.querySelector('.top-actions');
          if (acts) acts.innerHTML = this.topActions();
          appEl.querySelectorAll('.nav-item').forEach(el => {
            el.classList.toggle('is-active', el.dataset.view === this.state.view);
          });
          appEl.querySelectorAll('.tabbar .tab').forEach(el => {
            const active = el.dataset.view === this.state.view;
            el.classList.toggle('is-active', active);
            el.setAttribute('aria-current', active ? 'page' : 'false');
          });
          const oldBack = appEl.querySelector('.backtop');
          if (this.state.view === 'settings') {
            if (oldBack) oldBack.remove();
          } else if (!oldBack && backtop) {
            appEl.insertAdjacentHTML('beforeend', backtop);
          }
          const oldAi = appEl.querySelector('.ai-fab');
          if (oldAi) oldAi.remove();
          if (aiFab) appEl.insertAdjacentHTML('beforeend', aiFab);
          const oldDoneCard = appEl.querySelector('.import-done-card');
          if (oldDoneCard && this.state.view !== 'week') oldDoneCard.remove();
          if (keepScroll) window.scrollTo(0, y);
          if (global.SakuraI18n) global.SakuraI18n.apply(appEl);
          if (this.state.view === 'settings' && !this.state.settingsPage) this.checkVersion();
          return;
        }
        /* 若要离开的页面有有效 DOM，先缓存在表里供下次秒切 */
        if (prevView && this._lastViewKey && curViewEl) {
          this._viewCache[prevView] = { key: this._lastViewKey, node: curViewEl };
        }
      } else if (!useCache) {
        /* 数据/状态主动重绘：清空视图缓存，确保切到其他页时不会显示过期数据 */
        this._viewCache = Object.create(null);
      }
      const doneCard = (this.state.view === 'week' && this.state.importDoneCard)
        ? '<div class="import-done-card">' +
            '<div class="idc-copy"><b>' + i18nText('课表已就绪') + '</b><span>' + i18nText('共 ' + this.state.importDoneCard.count + ' 门课程，可以顺手开启提醒') + '</span></div>' +
            '<div class="idc-acts">' +
              '<button type="button" class="btn btn-sm btn-primary" data-act="import-done-remind">' + i18nText('开启提醒') + '</button>' +
              '<button type="button" class="btn btn-sm" data-act="import-done-widget">' + i18nText('小组件') + '</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="import-done-dismiss">' + i18nText('跳过') + '</button>' +
            '</div>' +
          '</div>'
        : '';
      appEl.innerHTML = '<div class="app' + (viewChanged ? ' is-view-switch' + dirCls : '') + '">' + this.sidebar(sem) + this.main(sem) + '</div>' + this.tabbar() + doneCard + aiFab + backtop;
      this._lastViewKey = cacheKey;
      const mountedView = appEl.querySelector ? appEl.querySelector('#view') : null;
      if (mountedView) this._viewCache[this.state.view] = { key: cacheKey, node: mountedView };
      if (keepScroll) window.scrollTo(0, y);
      if (this.state.flashId) {
        const el = $('.board-pane.is-current .block[data-id="' + this.state.flashId + '"]') || $('.block[data-id="' + this.state.flashId + '"]');
        if (el) {
          el.classList.add('is-flash');
          setTimeout(() => el.classList.remove('is-flash'), 1600);
        }
        this.state.flashId = null;
      }
      if (global.SakuraI18n) global.SakuraI18n.apply(appEl);
      if (this.state.view === 'transfer') this.pruneTransfer();
      if (this.state.view === 'settings' && !this.state.settingsPage) this.checkVersion();
    },

    pruneTransfer() {
      const grid = $('.tool-grid');
      if (!grid) return;
      ['share', 'backup'].forEach(key => {
        if (!this.feat(key)) {
          const el = grid.querySelector('[data-feature-card="' + key + '"]');
          if (el) el.remove();
        }
      });
      if (!this.feat('csv')) {
        grid.querySelectorAll('[data-feature-csv]').forEach(el => el.remove());
      }
      const exp = grid.querySelector('[data-feature-card="export"]');
      if (exp) {
        ['csv', 'ics', 'backup'].forEach(key => {
          if (!this.feat(key)) {
            const b = exp.querySelector('[data-feature-btn="' + key + '"]');
            if (b) b.remove();
          }
        });
        /* XLS 与 CSV 同为 Excel 导出，跟随 csv 功能开关 */
        if (!this.feat('csv')) {
          const xb = exp.querySelector('[data-feature-btn="xls"]');
          if (xb) xb.remove();
        }
        if (!exp.querySelector('[data-feature-btn]')) exp.remove();
      }
      if (!grid.children.length) {
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>导入导出都关掉了</b>' +
          '<span>去 个人 → 功能 里重新打开。</span></div>';
      }
      if (global.SakuraI18n) global.SakuraI18n.apply(grid);
    },

    renderView() {
      this.render(true);
    },

    /* 纯净柔光交叉淡入切肤（Cross-Fade）：无几何裁切、零边角撕裂、全机型满帧顺滑 */
    switchThemeSmooth(next) {
      const syncBars = () => {
        const eff = this.effectiveTheme(next);
        const bg = META_COLOR[eff] || META_COLOR.sakura;
        if (global.AndroidSakura && global.AndroidSakura.setBars) {
          try { global.AndroidSakura.setBars(bg, eff !== 'night'); } catch (e) { /* 网页版忽略 */ }
        }
      };
      const applyNow = (skipBars) => {
        S.updateSettings({ theme: next });
        this.applyTheme(next, skipBars);
        if (this.state.view === 'settings') this.render(true);
      };
      if (!this.motionOn() || typeof document.startViewTransition !== 'function') {
        applyNow(false);
        return;
      }
      if (this._themeVT && this._themeVT.skipTransition) {
        try { this._themeVT.skipTransition(); } catch (e) { /* ignore */ }
      }
      const root = document.documentElement;
      root.classList.add('is-theme-switching');
      let vt;
      try {
        vt = document.startViewTransition(() => applyNow(true));
        this._themeVT = vt;
      } catch (e) {
        root.classList.remove('is-theme-switching');
        applyNow(false);
        return;
      }
      vt.finished.finally(() => {
        root.classList.remove('is-theme-switching');
        if (this._themeVT === vt) this._themeVT = null;
        syncBars();
      }).catch(() => {});
    },

    /* 切周后无缝归位：只替换课表区，保留 sidebar/tabbar 与 transform 连续性，避免整页闪烁。
       board-track 的三个 pane 已经重算为 [新周-1, 新周, 新周+1] 并归位到 -100%，而 -100% 显示的
       内容与平移后视口里显示的内容一致，因此替换瞬间视觉无缝。 */
    settleWeekBoard() {
      const sem = S.activeSchedule();
      if (this.state.view !== 'week') { this.render(true); return; }
      const page = $('.week-page');
      const tmp = document.createElement('div');
      tmp.innerHTML = this.weekView(sem);
      const fresh = tmp.querySelector('.week-page');
      if (!page || !fresh) { this.render(true); return; }
      page.replaceWith(fresh);
      this._lastViewKey = this.viewCacheKey('week', sem);
      if (this._viewCache) {
        const curViewEl = $('#view');
        if (curViewEl) this._viewCache.week = { key: this._lastViewKey, node: curViewEl };
      }
      /* 同步顶部周导航（第几周 / 日期 / 箭头禁用态），否则切周后周数不会变化 */
      const slot = $('#topbar-slot');
      if (slot) slot.innerHTML = this.topbarLeft(sem);
      if (global.SakuraI18n) global.SakuraI18n.apply($('#app'));
    },

    /* ----------------------------- 侧边栏 ----------------------------- */

    sidebar(sem) {
      const settings = S.settings;
      const week = currentWeek(sem);
      const total = Number(sem.totalWeeks) || 18;
      const pct = Math.round(D.semesterProgress(sem, new Date()) * 100);
      const courses = S.coursesOf(sem.id);
      const leftWeeks = Math.max(0, total - week);
      const next = this.nextInfo(sem, courses);

      const navDefs = [
        ['week', '课表', ICON.week],
        ['today', '今日', ICON.today],
        ['reminders', '任务栏', ICON.task],
        ['clock', '时钟', ICON.clock],
        ['transfer', '导入导出', ICON.transfer],
        ['settings', '个人', ICON.user]
      ];
      const items = navDefs
        .filter(([id]) => id === 'week' || id === 'reminders' || id === 'settings' || this.feat(id))
        .map(([id, label, icon]) =>
          '<button class="nav-item' + (this.state.view === id ? ' is-active' : '') + '" data-act="nav" data-view="' + id + '">' +
          icon + '<span>' + label + '</span></button>'
        ).join('');

      const scheds = S.schedules.map(s => {
        const n = S.coursesOf(s.id).length;
        const firstCourse = S.coursesOf(s.id)[0];
        return '<button class="sched-item' + (s.id === sem.id ? ' is-active' : '') + '" data-act="switch-schedule" data-id="' + s.id + '">' +
          '<i class="dot" style="--c:' + (firstCourse ? this.paintColor(firstCourse.color) : 'var(--accent)') + '"></i>' +
          '<span data-no-i18n>' + esc(s.name) + '</span>' +
          '<em>' + n + '</em>' +
          '</button>';
      }).join('');

      const curWeek = currentWeek(sem);
      const wb = D.weekOccurrences(sem, courses, curWeek, S.overridesOf(sem.id), { includeAll: false }).list;
      const perDay = Array.from({ length: 7 }, (_, i) => wb.filter(b => b.day === i + 1));
      const maxDay = Math.max(1, ...perDay.map(d => d.length));
      const todayDow = D.weekdayOf(new Date());
      const weekCount = wb.reduce((n, b) => n + Math.max(1, b.session.end - b.session.start + 1), 0);
      const dayOrder = D.reorderDays(1, 7, Number((sem && sem.style && sem.style.weekStart) || 1));
      const glance = dayOrder.map(d => {
        const i = d - 1;
        return '<div class="gd' + (d === todayDow ? ' is-today' : '') + '" title="' + D.WEEKDAYS[i] + ' ' + perDay[i].length + ' 段课">' +
          '<b style="height:' + (4 + Math.round(perDay[i].length / maxDay * 36)) + 'px"></b>' +
          '<span>' + D.WEEKDAYS_SHORT[i] + '</span></div>';
      }).join('');

      return '<aside class="sidebar">' +
        '<div class="brand"><div class="brand-mark">' + sakuraMark() + '</div>' +
        '<div><div class="brand-name">樱花课程表</div><div class="brand-sub">SAKURA SCHEDULE</div></div></div>' +
        '<nav class="nav">' + items + '</nav>' +
        (this.feat('sidebarProgress') ? '<div class="sem-card">' +
          '<div class="sem-top"><span class="sem-name" data-no-i18n>' + esc(sem.name) + '</span><span class="sem-week">第 ' + week + ' 周</span></div>' +
          '<div class="sem-bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="sem-foot"><span>共 ' + total + ' 周</span><span>' + (leftWeeks > 0 ? '还剩 ' + leftWeeks + ' 周' : '学期已结束') + '</span></div>' +
        '</div>' : '') +
        '<div class="side-head">我的课表<button data-act="open-schedules" title="课表管理" aria-label="课表管理">+</button></div>' +
        '<div class="sched-list">' + scheds + '</div>' +
        (this.feat('sidebarGlance') ? '<div class="glance"><div class="glance-head"><span>本周节奏</span><span>' + weekCount + ' 节</span></div>' +
          '<div class="glance-days">' + glance + '</div></div>' : '') +
        (this.feat('sidebarNext') ? '<div class="next-card">' +
          '<div class="next-label"><i class="live-dot"></i>' + next.label + '</div>' +
          '<div class="next-time">' + next.time + '</div>' +
          '<div class="next-name" data-no-i18n>' + esc(next.name) + '</div>' +
          '<div class="next-meta">' + esc(next.meta) + '</div>' +
        '</div>' : '') +
        '<div class="side-foot">本地保存 · 无账号 · 无广告</div>' +
        '</aside>';
    },

    nextInfo(sem, courses) {
      const now = new Date();
      const overrides = S.overridesOf(sem.id);
      const today = D.dayOccurrences(sem, courses, now, overrides).list;
      const st = D.stateFromList(today, now, D.weekOf(sem, now), sem.totalWeeks);
      if (st.kind === 'class') {
        return {
          label: '正在上', time: st.current.end,
          name: st.current.course.name,
          meta: (st.current.location || '') + (st.current.location ? ' · ' : '') + '还有 ' + st.minutesLeft + ' 分钟'
        };
      }
      if (st.kind === 'before') {
        return {
          label: '接下来', time: st.next.start,
          name: st.next.course.name,
          meta: (st.next.location || '') + (st.next.location ? ' · ' : '') + fmtGap(st.minutesToNext) + '后'
        };
      }
      if (st.kind === 'done') {
        const nextDay = this.tomorrowInfo(sem, courses);
        return { label: '今天收工', time: st.list[st.list.length - 1].end, name: '今天的课上完了', meta: nextDay };
      }
      const nextDay = this.tomorrowInfo(sem, courses);
      return { label: '今天', time: '—', name: st.kind === 'weekend' ? '周末没有课' : '今天没有课', meta: nextDay };
    },

    tomorrowInfo(sem, courses) {
      const tomorrow = D.addDays(new Date(), 1);
      const list = D.dayOccurrences(sem, courses, tomorrow, S.overridesOf(sem.id)).list;
      if (!list.length) return '明天也没有课，好好休息';
      const sections = list.reduce((n, x) => n + Math.max(1, Math.round(x.posEnd - x.posStart)), 0);
      return '明天 ' + sections + ' 节 · 第一节 ' + list[0].start;
    },

    /* 把当前周视图画成一张 PNG（分享给同学用）；不依赖第三方库。
       配色与排版对齐 App 里的无边界课表：浅色卡片 + 柔和色块 + 墨色文字。 */
    renderWeekCanvas(semOrOpts) {
      const opts = (semOrOpts && !semOrOpts.sections && typeof semOrOpts === 'object') ? semOrOpts : {};
      const sem = (semOrOpts && semOrOpts.sections) ? semOrOpts : S.activeSchedule();
      const style = sem.style || {};
      const courses = S.coursesOf(sem.id);
      const totalWeeks = Math.max(1, Number(sem.totalWeeks) || 18);
      const week = Math.max(1, Math.min(totalWeeks, Number(this.state.week) || 1));
      const dates = D.weekDates(sem, week);
      const sections = (sem.sections && sem.sections.length) ? sem.sections : D.DEFAULT_SECTIONS;
      const secFrom = Math.max(1, Math.min(sections.length, Number(style.sectionFrom) || 1));
      const secTo = Math.max(secFrom, Math.min(sections.length, Number(style.sectionTo) || sections.length));
      const offset = secFrom - 1;
      const rows = secTo - offset;
      const dayFrom = Math.max(1, Math.min(7, Number(style.dayFrom) || 1));
      let dayTo = opts.showWeekend === true ? 7 : (opts.showWeekend === false ? 5 : Math.max(dayFrom, Math.min(7, Number(style.dayTo) || 7)));
      if (opts.showWeekend == null && !!style.autoHideWeekend && dayFrom === 1 && dayTo === 7 && courses.length > 0) {
        const hasWeekend = courses.some(c => (c.sessions || []).some(s => Number(s.day) >= 6));
        if (!hasWeekend) dayTo = 5;
      }
      const days = D.reorderDays(dayFrom, dayTo, Number(style.weekStart) || 1);
      const occ = D.weekOccurrences(sem, courses, week, S.overridesOf(sem.id), { includeAll: false });
      const tr = i18nText;

      const themeId = this.effectiveTheme(S.settings.theme);
      const night = themeId === 'night';
      /* 和界面同一套主题色（tokens.css）：底色 / 卡片 / 墨色 / 强调色 */
      const TONES = {
        dusk: { bg: '#F7F0E6', card: '#FDF9F2', ink: '#2B211A', accent: '#A45E3F' },
        sakura: { bg: '#FBE9F2', card: '#FFF4F9', ink: '#3A2530', accent: '#E15A95' },
        light: { bg: '#FFFFFF', card: '#FFFFFF', ink: '#1C1C1E', accent: '#6C7A8D' },
        night: { bg: '#0E1418', card: '#182228', ink: '#E4ECF1', accent: '#4FA8DC' }
      };
      const tone = TONES[themeId] || TONES.sakura;
      const mix = (a, b, t) => {
        const A = rgbOf(safeColor(a)), B = rgbOf(safeColor(b));
        const k = Math.max(0, Math.min(1, t));
        return '#' + A.map((v, i) => pad2(Math.round(v + (B[i] - v) * k).toString(16))).join('');
      };
      const inkA = a => {
        const c = rgbOf(tone.ink);
        return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
      };
      const ink = tone.ink;
      const sub = mix(tone.card, tone.ink, 0.55);
      const faint = mix(tone.card, tone.ink, 0.34);

      const isWall = opts.mode === 'wallpaper';
      const showRail = opts.showTimeRail !== false;
      const W = 1080, pad = 48, timeColW = showRail ? 86 : 0;
      const wallTopReserve = isWall ? 460 : 0;
      const cardX = 36, cardW = W - cardX * 2, innerPad = 24;
      const contentX = cardX + innerPad;
      const contentW = cardW - innerPad * 2;
      const dayW = Math.floor((contentW - timeColW) / Math.max(1, days.length));
      const cardTop = (isWall ? wallTopReserve + 96 : 156), headH = 86, gridTop = cardTop + headH;
      const gridX = contentX + timeColW;
      const gridRight = gridX + dayW * days.length;
      const targetWallH = 2340;
      const rowH = isWall ? Math.max(66, Math.min(110, Math.floor((targetWallH - gridTop - 120) / Math.max(1, rows)))) : 94;
      const cardBottom = gridTop + rows * rowH + 18;
      const H = isWall ? Math.max(targetWallH, cardBottom + 96) : (cardBottom + 64);
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      const FONT = '"SakuraCustomFont", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, "Segoe UI", sans-serif';
      const font = (px, w) => (w || 500) + ' ' + px + 'px ' + FONT;

      g.fillStyle = tone.bg; g.fillRect(0, 0, W, H);
      if (opts.bgImgEl) {
        const iw = opts.bgImgEl.naturalWidth || opts.bgImgEl.width || 1;
        const ih = opts.bgImgEl.naturalHeight || opts.bgImgEl.height || 1;
        const sc = Math.max(W / iw, H / ih);
        const dw = iw * sc, dh = ih * sc;
        g.save();
        g.drawImage(opts.bgImgEl, (W - dw) / 2, (H - dh) / 2, dw, dh);
        const dimPct = Math.max(0, Math.min(85, Number(S.settings.bgDim != null ? S.settings.bgDim : 62))) / 100;
        g.fillStyle = night ? ('rgba(14,20,24,' + dimPct + ')') : ('rgba(255,255,255,' + dimPct + ')');
        g.fillRect(0, 0, W, H);
        g.restore();
      }

      const roundRect = (x, y, w, h, r) => {
        const rr = Math.max(0, Math.min(r, w / 2, h / 2));
        g.beginPath();
        g.moveTo(x + rr, y);
        g.arcTo(x + w, y, x + w, y + h, rr);
        g.arcTo(x + w, y + h, x, y + h, rr);
        g.arcTo(x, y + h, x, y, rr);
        g.arcTo(x, y, x + w, y, rr);
        g.closePath();
      };
      const ellipsize = (text, maxW) => {
        const s = String(text || '');
        if (g.measureText(s).width <= maxW) return s;
        const chars = Array.from(s);
        while (chars.length && g.measureText(chars.join('') + '…').width > maxW) chars.pop();
        return chars.join('') + '…';
      };
      /* 按宽度折行：中文按字折，英文按单词折；超出 maxLines 的最后一行加省略号 */
      const wrapLines = (text, maxW, maxLines) => {
        const s = String(text || '').replace(/\s+/g, ' ').trim();
        if (!s || maxLines < 1) return [];
        const tokens = s.match(/[A-Za-z0-9_\-+.#@%]+|\s+|[^\sA-Za-z0-9_\-+.#@%]/g) || [];
        const lines = [];
        let line = '';
        let truncated = false;
        for (let i = 0; i < tokens.length; i++) {
          const tk = tokens[i];
          if (/^\s+$/.test(tk)) {
            if (!line) continue;
            if (g.measureText(line + ' ').width > maxW) {
              lines.push(line.replace(/\s+$/, '')); line = '';
              if (lines.length >= maxLines) {
                truncated = tokens.slice(i + 1).some(t => !/^\s+$/.test(t));
                break;
              }
            } else {
              line += ' ';
            }
            continue;
          }
          if (g.measureText(tk).width > maxW) {
            for (const ch of Array.from(tk)) {
              if (line && g.measureText(line + ch).width > maxW) {
                lines.push(line.replace(/\s+$/, '')); line = '';
                if (lines.length >= maxLines) { truncated = true; break; }
              }
              line += ch;
            }
            if (truncated) break;
            continue;
          }
          if (line && g.measureText(line + tk).width > maxW) {
            lines.push(line.replace(/\s+$/, '')); line = '';
            if (lines.length >= maxLines) { truncated = true; break; }
          }
          line += tk;
        }
        if (line.trim()) {
          if (lines.length < maxLines) lines.push(line.replace(/\s+$/, ''));
          else truncated = true;
        }
        if (!lines.length) return [];
        if (truncated) {
          let last = lines[lines.length - 1];
          while (last && g.measureText(last + '…').width > maxW) last = Array.from(last).slice(0, -1).join('');
          lines[lines.length - 1] = last + '…';
        }
        return lines;
      };
      /* 纯中文课名折行后如果最后一行只剩一个字，按行数均分（如 3/3/3 而不是 4/4/1） */
      const wrapName = (text, maxW, maxLines) => {
        const lines = wrapLines(text, maxW, maxLines);
        if (lines.length < 2) return lines;
        const s = String(text || '').trim();
        if (/\s/.test(s)) return lines;
        const chars = Array.from(s);
        if (chars.some(ch => ch.codePointAt(0) < 0x2E80)) return lines;
        if (lines.join('') !== s) return lines;   /* 已被截断，保留省略号结果 */
        const per = Math.ceil(chars.length / lines.length);
        const cand = [];
        for (let i = 0; i < chars.length; i += per) cand.push(chars.slice(i, i + per).join(''));
        if (cand.length > maxLines || cand.some(ln => g.measureText(ln).width > maxW)) return lines;
        return cand;
      };

      /* ---- 头部：课表名 / 周次日期 / 右上角品牌 ---- */
      const now = new Date();
      const headY = cardTop - 72;
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      let titlePx = 40;
      const titleText = String(sem.name || tr('课程表'));
      const titleMaxW = W - pad * 2 - 200;
      g.font = font(titlePx, 700);
      while (titlePx > 24 && g.measureText(titleText).width > titleMaxW) {
        titlePx -= 2; g.font = font(titlePx, 700);
      }
      g.fillStyle = ink;
      g.fillText(ellipsize(titleText, titleMaxW), pad, headY);
      g.fillStyle = sub; g.font = font(22, 500);
      g.fillText(tr('第 ' + week + ' 周') + ' · ' + D.fmtMD(dates[days[0] - 1]) + ' — ' + D.fmtMD(dates[days[days.length - 1] - 1]), pad, headY + 42);
      g.textAlign = 'right';
      g.font = font(20, 500);
      g.fillText(tr('樱花课程表'), W - pad, headY);
      g.textAlign = 'left';

      /* ---- 圆角卡片：和 App 里的课表底板一致 ---- */
      g.save();
      g.shadowColor = night ? 'rgba(0,0,0,.42)' : 'rgba(58,37,48,.10)';
      g.shadowBlur = 34; g.shadowOffsetY = 10;
      roundRect(cardX, cardTop, cardW, cardBottom - cardTop, 30);
      g.fillStyle = tone.card; g.fill();
      g.restore();

      /* ---- 星期与日期 ---- */
      const todayKey = D.ymd(now);
      days.forEach((d, i) => {
        const cx = gridX + i * dayW + dayW / 2;
        const dt = dates[d - 1];
        const isToday = !!dt && D.ymd(dt) === todayKey;
        g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.fillStyle = isToday ? tone.accent : ink; g.font = font(20, 600);
        g.fillText(tr(D.WEEKDAYS[d - 1] || ''), cx, cardTop + 40);
        g.fillStyle = isToday ? tone.accent : sub; g.font = font(15, 500);
        g.fillText(D.fmtMD(dt), cx, cardTop + 64);
      });
      g.textAlign = 'left';

      /* ---- 节次时间列（数字 + 起止时间，不依赖语言） ---- */
      if (showRail) {
        g.textAlign = 'right'; g.textBaseline = 'alphabetic';
        g.fillStyle = sub; g.font = font(13, 500);
        g.fillText(tr('节次'), contentX + timeColW - 14, cardTop + 40);
        g.textAlign = 'left';
        for (let i = 0; i < rows; i++) {
          const sec = sections[offset + i];
          const y = gridTop + i * rowH;
          const railX = contentX + timeColW - 14;
          g.textAlign = 'right'; g.textBaseline = 'alphabetic';
          g.fillStyle = ink; g.font = font(18, 700);
          g.fillText(String(offset + i + 1), railX, y + 34);
          g.fillStyle = sub; g.font = font(13, 500);
          g.fillText(sec.start || '', railX, y + 55);
          g.fillText(sec.end || '', railX, y + 74);
        }
        g.textAlign = 'left';
      }

      /* ---- 很淡的网格线：只用来对齐节次和星期，不抢课程块 ---- */
      g.strokeStyle = inkA(0.055); g.lineWidth = 1.5;
      for (let r = 0; r <= rows; r++) {
        const y = gridTop + r * rowH;
        g.beginPath(); g.moveTo(gridX, y); g.lineTo(gridRight, y); g.stroke();
      }
      g.strokeStyle = inkA(0.038);
      for (let c = 0; c <= days.length; c++) {
        const x = gridX + c * dayW;
        g.beginPath(); g.moveTo(x, gridTop); g.lineTo(x, gridTop + rows * rowH); g.stroke();
      }

      /* ---- 课程块：柔和浅色填充（与界面同一套浓度/不透明度设置）+ 墨色文字 ---- */
      const fill = Math.max(8, Math.min(92, style.blockFill == null ? 55 : Number(style.blockFill)));
      const alpha = Math.max(0, Math.min(100, style.itemAlpha == null ? 88 : Number(style.itemAlpha))) / 100;
      const kTop = (fill / 100) * alpha, kLow = (fill * 0.75 / 100) * alpha, kRing = (fill * 0.76 / 100) * alpha;
      const namePx = 20, nameLH = 27, metaPx = 14, metaLH = 20, bPadX = 11, bPadY = 11, bGap = 5;

      occ.list.forEach(b => {
        if (alpha <= 0) return;
        const col = days.indexOf(b.day);
        if (col < 0) return;
        const a = Math.max(b.posStart, offset), z = Math.min(b.posEnd, offset + rows);
        if (z <= a) return;
        const x = gridX + col * dayW + 5;
        const y = gridTop + (a - offset) * rowH + 4;
        const w = dayW - 10;
        const h = (z - a) * rowH - 8;
        const raw = /^#[0-9a-fA-F]{6}$/.test(b.course.color || '') ? b.course.color : '#7A8B99';
        const paint = this.paintColor(raw, style);
        const cf = night ? mix(paint, '#E2EDEF', 0.64) : paint;
        const bgTop = mix(tone.card, cf, kTop), bgLow = mix(tone.card, cf, kLow), ring = mix(tone.card, cf, kRing);
        const grad = g.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, bgTop); grad.addColorStop(1, bgLow);
        roundRect(x, y, w, h, 16); g.fillStyle = grad; g.fill();
        roundRect(x + 1, y + 1, w - 2, h - 2, 15); g.lineWidth = 1.5; g.strokeStyle = ring; g.stroke();

        const customInk = !night && /^#[0-9a-fA-F]{6}$/.test(style.courseTextColor || '')
          ? style.courseTextColor : (!night && style.courseTextCompose ? contrastInk(paint) : '');
        const nameInk = customInk || ink;
        const metaInk = mix(tone.card, nameInk, 0.68);

        /* 地点 / 老师：与界面一致，按开关取舍 */
        const loc = b.location || b.course.location || '';
        const teacher = b.teacher || b.course.teacher || '';
        const parts = [];
        if (style.showLocation !== false && loc) parts.push((style.showRoomPrefix ? '@' : '') + loc);
        if (style.showTeacher !== false && teacher) parts.push(teacher);
        const metaText = parts.join(' · ');

        const innerW = w - bPadX * 2;
        const innerH = h - bPadY * 2;

        g.save();
        roundRect(x, y, w, h, 16); g.clip();
        g.globalAlpha = alpha;
        g.textBaseline = 'top'; g.textAlign = 'left';

        /* 先把底部的地点/老师量出来，再决定课名能占几行，避免两行课名和地点叠字 */
        let metaLines = [];
        if (metaText) {
          g.font = font(metaPx, 500);
          const metaMax = Math.max(0, Math.min(2, Math.floor((innerH - nameLH - bGap) / metaLH)));
          if (metaMax > 0) metaLines = wrapLines(metaText, innerW, metaMax);
        }
        const nameReserve = metaLines.length ? metaLines.length * metaLH + bGap : 0;
        const nameMax = Math.max(1, Math.min(3, Math.floor((innerH - nameReserve) / nameLH)));
        g.font = font(namePx, 600);
        g.fillStyle = nameInk;
        const nameLines = wrapName(String(b.course.name || ''), innerW, nameMax);
        nameLines.forEach((ln, i) => g.fillText(ln, x + bPadX, y + bPadY + i * nameLH));

        if (metaLines.length) {
          g.font = font(metaPx, 500);
          g.fillStyle = metaInk;
          const metaTop = y + h - bPadY - metaLines.length * metaLH;
          metaLines.forEach((ln, i) => g.fillText(ln, x + bPadX, metaTop + i * metaLH));
        }
        g.restore();
      });

      /* ---- 页脚 ---- */
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      g.fillStyle = faint; g.font = font(16, 500);
      g.fillText(tr('樱花课程表') + ' · ' + now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()), pad, H - 26);
      return cv;
    },

    shareWeekImage() {
      const sem = S.activeSchedule();
      const hasWeekend = S.coursesOf(sem.id).some(c => (c.sessions || []).some(s => Number(s.day) >= 6));
      this.state.exportImg = {
        mode: 'wallpaper',
        showTimeRail: true,
        showWeekend: hasWeekend,
        useBg: !!S.settings.bgImage,
        dataUrl: ''
      };
      this.state.modal = { type: 'export-image' };
      this.refreshExportImagePreview();
    },

    refreshExportImagePreview() {
      const ex = this.state.exportImg;
      if (!ex) return;
      const draw = bgImgEl => {
        try {
          const cv = this.renderWeekCanvas({
            mode: ex.mode,
            showTimeRail: ex.showTimeRail,
            showWeekend: ex.showWeekend,
            bgImgEl: bgImgEl || null
          });
          ex.dataUrl = cv.toDataURL('image/png');
        } catch (e) { ex.dataUrl = ''; }
        if (this.state.modal && this.state.modal.type === 'export-image') this.renderModal();
      };
      if (ex.useBg && S.settings.bgImage) {
        const im = new Image();
        im.onload = () => draw(im);
        im.onerror = () => draw(null);
        im.src = S.settings.bgImage;
      } else {
        draw(null);
      }
    },

    exportImageModal() {
      const ex = this.state.exportImg || { mode: 'wallpaper', showTimeRail: true, showWeekend: false, useBg: false, dataUrl: '' };
      const tab = (m, label) => '<button type="button" class="' + (ex.mode === m ? 'is-active' : '') + '" data-act="exp-img-mode" data-mode="' + m + '">' + i18nText(label) + '</button>';
      return this.overlayWrap(
        '<div class="modal import-prev-modal">' +
          '<div class="modal-head"><div><h2>' + i18nText('导出课表图 / 锁屏壁纸') + '</h2><p>' + i18nText('锁屏壁纸自动留出顶部时钟区，直接设为手机锁屏也不挡字') + '</p></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body">' +
            '<div class="seg">' + tab('wallpaper', '锁屏壁纸 (9:19.5)') + tab('standard', '标准课表图') + '</div>' +
            '<div class="exp-img-opts">' +
              '<label><input type="checkbox" data-exp-opt="showTimeRail"' + (ex.showTimeRail ? ' checked' : '') + '> <span>' + i18nText('显示时间轴') + '</span></label>' +
              '<label><input type="checkbox" data-exp-opt="showWeekend"' + (ex.showWeekend ? ' checked' : '') + '> <span>' + i18nText('包含周末') + '</span></label>' +
              (S.settings.bgImage ? '<label><input type="checkbox" data-exp-opt="useBg"' + (ex.useBg ? ' checked' : '') + '> <span>' + i18nText('使用背景图') + '</span></label>' : '') +
            '</div>' +
            '<div class="exp-img-preview">' + (ex.dataUrl ? '<img src="' + ex.dataUrl + '" alt="preview">' : '<span>' + i18nText('正在生成预览…') + '</span>') + '</div>' +
          '</div>' +
          '<div class="modal-foot">' +
            '<button class="btn btn-ghost" data-act="close">' + i18nText('取消') + '</button>' +
            '<button class="btn btn-primary" data-act="export-image-save"' + (ex.dataUrl ? '' : ' disabled') + '>' + ICON.download + ' ' + i18nText('保存图片') + '</button>' +
          '</div>' +
        '</div>'
      );
    },

    saveExportImage() {
      const ex = this.state.exportImg;
      const dataUrl = ex && ex.dataUrl;
      if (!dataUrl) { this.toast('生成图片失败', true); return; }
      const filename = '樱花课程表-' + (ex.mode === 'wallpaper' ? '锁屏壁纸-' : '') + '第' + this.state.week + '周.png';
      const nat = window.SakuraNative;
      if (nat && nat.available && nat.saveImage) { nat.saveImage(filename, dataUrl); this.closeModal(); return; }
      try {
        const bin = atob(dataUrl.split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([arr], { type: 'image/png' }));
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        this.closeModal();
        this.toast('课表图片已保存');
      } catch (e) { this.toast('生成图片失败', true); }
    },

    /* 加载/应用本地自定义字体 (.ttf / .otf) */
    applyCustomFont() {
      try {
        const raw = localStorage.getItem(CUSTOM_FONT_KEY);
        if (!raw) { document.documentElement.style.removeProperty('--font-ui'); return; }
        if (typeof FontFace !== 'undefined' && document.fonts) {
          const ff = new FontFace('SakuraCustomFont', 'url(' + raw + ')');
          ff.load().then(loaded => {
            document.fonts.add(loaded);
            document.documentElement.style.setProperty('--font-ui', '"SakuraCustomFont", system-ui, -apple-system, sans-serif');
          }).catch(() => {});
        }
      } catch (e) { /* ignore */ }
    },

    setCustomFontFromFile(file) {
      if (!file) return;
      if (file.size > 6 * 1024 * 1024) { this.toast('字体文件过大（建议 6 MB 以内）', true); return; }
      const rd = new FileReader();
      rd.onload = () => {
        try {
          localStorage.setItem(CUSTOM_FONT_KEY, String(rd.result || ''));
          S.updateSettings({ customFontName: file.name });
          this.applyCustomFont();
          this.render(true);
          this.toast('已应用自定义字体：' + file.name);
        } catch (e) { this.toast('字体文件超出本地存储空间', true); }
      };
      rd.readAsDataURL(file);
    },

    /* 填网址时实时识别教务系统：局部更新协议胶囊高亮与提示，不整页重绘（避免输入框失焦） */
    applyEduDetect(rawUrl) {
      const Edu = global.SakuraEdu;
      if (!Edu) return;
      const proto = Edu.detectProtocol(String(rawUrl || '').trim());
      const btns = document.querySelectorAll('.edu-proto-btn');
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        const on = b.dataset.protocol === proto;
        b.classList.toggle('is-on', on);
        if (on) b.setAttribute('aria-pressed', 'true');
        else b.removeAttribute('aria-pressed');
      }
      const note = document.getElementById('edu-detect-note');
      if (note) {
        if (proto) {
          note.textContent = i18nText('已识别为') + '：' + i18nText(eduProtoLabel(proto));
          note.classList.add('is-ok');
          note.classList.remove('is-warn');
        } else {
          note.textContent = '';
          note.classList.remove('is-ok', 'is-warn');
        }
      }
      if (proto) this.state.transfer.eduProtocol = proto;
    },

    /* 教务系统导入：内嵌学校官方登录页 → 原生请求桥带 Cookie 读课表 → 预填到 imagePending 让用户确认 */
    async eduStartImport() {
      const t = this.state.transfer;
      const Edu = global.SakuraEdu;
      const nat = global.SakuraNative;
      const input = document.querySelector('[data-tr="eduUrl"]');
      const last = S.settings.eduLast || {};
      let rawUrl = String((input && input.value) || t.eduUrl || last.url || '').replace(/[\r\n\t\s\u3000]+/g, '').trim();
      if (!Edu || !nat || !nat.eduAvailable || !nat.eduAvailable()) {
        this.toast('教务系统导入目前只在安卓 App 里可用', true);
        return;
      }
      if (!rawUrl) { this.toast('先填教务系统地址', true); return; }
      if (!/^https?:\/\//i.test(rawUrl) && /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(rawUrl)) {
        rawUrl = 'https://' + rawUrl;
      }
      const picked = t.eduProtocol || last.protocol || 'qz';
      const protocol = Edu.detectProtocol(rawUrl) || picked;
      const norm = Edu.normalizeEduUrl(protocol, rawUrl);
      if (!norm) { this.toast('教务系统地址格式不对，检查一下', true); return; }
      t.eduUrl = rawUrl;
      t.eduProtocol = protocol;
      t.imagePending = null;
      t.edu = { protocol: protocol, step: 'login', message: '' };
      this.render(true);
      const isHall = protocol !== 'qz' && protocol !== 'zf_new';
      /* 按规则优先匹配开源社区专属脚本（云端按需拉取，拉不到或执行失败自动走内置通用引擎兜底） */
      let adapterPath = t.eduAdapter || '';
      if (!adapterPath && global.SakuraSchools) {
        try {
          const host = new URL(norm.loginUrl).hostname.toLowerCase();
          const hit = global.SakuraSchools.hot().find(s => {
            if (!s.edu || !s.edu.adapter || !s.edu.url) return false;
            try { return new URL(s.edu.url).hostname.toLowerCase() === host; } catch (e) { return false; }
          });
          if (hit) adapterPath = hit.edu.adapter;
        } catch (e) { /* 忽略 URL 解析异常 */ }
      }
      let adapterScript = '';
      if (adapterPath && Edu.fetchShiguangAdapterScript) {
        try { adapterScript = (await Edu.fetchShiguangAdapterScript(adapterPath)) || ''; } catch (e) { adapterScript = ''; }
      }
      let loginRes = null;
      /* 所有协议都开启页面与接口抓取：专属脚本失败或未命中时自动回退通用引擎解析 */
      try { loginRes = await nat.eduLogin(norm.loginUrl, { capture: true, adapterScript: adapterScript }); } catch (e) { loginRes = null; }
      if (!loginRes || !loginRes.ok) {
        t.edu = { protocol: protocol, step: 'error', message: '已取消教务登录' };
        this.render(true);
        return;
      }
      const captured = (loginRes && loginRes.captured) || [];
      const html = (loginRes && loginRes.html) || '';
      const visualGrid = (loginRes && loginRes.visualGrid) || [];
      const shiguangData = (loginRes && loginRes.shiguang) || null;
      t.edu = { protocol: protocol, step: 'fetching', message: '', captured: captured, html: html };
      this.render(true);
      try {
        let sgRes = null;
        if (shiguangData && Edu.parseShiguangResult) {
          try {
            const parsedSg = Edu.parseShiguangResult(shiguangData, S.activeSchedule().totalWeeks || 20);
            if (parsedSg && parsedSg.courses && parsedSg.courses.length) sgRes = parsedSg;
          } catch (e) { /* 专属脚本结果异常，静默回落通用引擎 */ }
        }
        let genRes = null;
        let primaryErr = null;
        if (isHall) {
          try {
            genRes = await Edu.fetchServiceHallTimetable({ captured: captured, html: html, visualGrid: visualGrid });
          } catch (e) {
            primaryErr = e;
          }
        } else {
          try {
            genRes = await Edu.fetchTimetable(protocol, norm.base, req => nat.eduRequest(req));
          } catch (e) {
            primaryErr = e;
          }
          if ((!genRes || !genRes.courses || !genRes.courses.length) && (captured.length || html.length > 50)) {
            let rescued = null;
            if (protocol === 'qz' && html.length > 50) {
              const qp = Edu.parseQiangzhiTimetable(html);
              if (qp && qp.courses && qp.courses.length) {
                qp.meta = Object.assign({ protocol: 'qz', source: 'html' }, qp.meta || {});
                rescued = qp;
              }
            }
            if (!rescued) {
              try {
                const hp = await Edu.fetchServiceHallTimetable({ captured: captured, html: html, visualGrid: visualGrid });
                if (hp && hp.courses && hp.courses.length) rescued = hp;
              } catch (e2) { /* 忽略兜底失败，保留主错误 */ }
            }
            if (rescued) genRes = rescued;
          }
        }
        /* 双引擎并行合并：专属脚本与内置通用引擎同时运行，以专属脚本为主、通用引擎自动补缺去重 */
        let result = null;
        if (sgRes && genRes && genRes.courses && genRes.courses.length && Edu.mergeServiceHallCourses) {
          const beforeCount = sgRes.courses.length;
          const beforeSessions = sgRes.courses.reduce((n, c) => n + (c.sessions ? c.sessions.length : 0), 0);
          Edu.mergeServiceHallCourses(sgRes.courses, genRes.courses);
          const addedCourses = sgRes.courses.length - beforeCount;
          const addedSessions = sgRes.courses.reduce((n, c) => n + (c.sessions ? c.sessions.length : 0), 0) - beforeSessions;
          result = sgRes;
          if (!result.sections && genRes.sections && genRes.sections.length) result.sections = genRes.sections;
          if (!result.term && genRes.term) {
            result.term = genRes.term;
          } else if (result.term && genRes.term) {
            result.term = {
              start: result.term.start || genRes.term.start || '',
              end: result.term.end || genRes.term.end || null,
              totalWeeks: result.term.totalWeeks || genRes.term.totalWeeks || result.term.weeks || genRes.term.weeks || 0
            };
          }
          result.warnings = (sgRes.warnings || []).concat(genRes.warnings || []).filter((w, idx, arr) => arr.indexOf(w) === idx);
          result.meta = Object.assign({}, genRes.meta || {}, sgRes.meta || {}, { dualMerged: true, addedCourses: addedCourses, addedSessions: addedSessions });
        } else if (sgRes) {
          result = sgRes;
        } else if (genRes && genRes.courses && genRes.courses.length) {
          result = genRes;
        } else if (primaryErr) {
          throw primaryErr;
        }
        if (!result || !result.courses || !result.courses.length) {
          const warn = (result && result.warnings && result.warnings[0]) || '没读到课程，可能这学期没有课或教务系统页面改版了';
          t.edu = { protocol: protocol, step: 'error', message: warn, captured: captured, html: html };
          this.render(true);
          this.openImportFeedback(warn, { title: '教务导入未读到课表' });
          return;
        }
        S.updateSettings({ eduLast: { protocol: protocol, url: rawUrl } });
        t.edu = { protocol: protocol, step: 'done', message: '', captured: captured, html: html };
        t.imagePending = {
          source: 'edu',
          protocol: protocol,
          courses: result.courses,
          sections: result.sections || null,
          term: result.term || null,
          warnings: result.warnings || [],
          sectionsChoice: result.sections && result.sections.length ? 'image' : 'current',
          meta: result.meta || {}
        };
        this.render(true);
        this.openImportPreview();
        const srcLabel = result.meta && result.meta.source === 'html'
          ? (result.meta.via === 'calendar' ? '课表页面' : '网页表格')
          : (result.meta && result.meta.sourceUrl ? '教务接口' : '');
        const srcNote = result.meta && result.meta.dualMerged && result.meta.addedCourses > 0
          ? '（双引擎补齐 ' + result.meta.addedCourses + ' 门）'
          : (srcLabel ? '（来源：' + srcLabel + '）' : '');
        this.toast((result.sections && result.sections.length
          ? '读取到 ' + result.courses.length + ' 门课和逐节作息'
          : '读取到 ' + result.courses.length + ' 门课') + srcNote);
      } catch (e) {
        const msg = (e && e.message) || '读取课表失败';
        t.edu = { protocol: protocol, step: 'error', message: msg, captured: (t.edu && t.edu.captured) || [], html: (t.edu && t.edu.html) || '' };
        this.render(true);
        this.openImportFeedback(msg, { title: '教务导入失败' });
      }
    },

    /* ----------------------------- 顶栏 ----------------------------- */

    main(sem) {
      return '<div class="main">' +
        '<header class="topbar"><div id="topbar-slot">' + this.topbarLeft(sem) + '</div>' +
        '<div class="topbar-spacer"></div>' +
        '<div class="top-actions">' + this.topActions() + '</div></header>' +
        '<main class="view" id="view">' + this.viewBody(sem) + '</main>' +
        '</div>';
    },

    topbarLeft(sem) {
      const week = this.state.week;
      if (this.state.view === 'week') {
        const style = sem.style || {};
        const wf = Math.max(1, Math.min(sem.totalWeeks, Number(style.weekFrom) || 1));
        const wt = Math.max(wf, Math.min(sem.totalWeeks, Number(style.weekTo) || sem.totalWeeks));
        const realCur = currentWeek(sem);
        const cur = Math.max(wf, Math.min(wt, realCur));
        const df = Math.max(1, Math.min(7, Number(style.dayFrom) || 1));
        const dt = Math.max(df, Math.min(7, Number(style.dayTo) || 7));
        const dates = D.weekDates(sem, week);
        const showToday = week !== cur && realCur >= wf && realCur <= wt;
        return '<div class="weeknav' + (showToday ? ' has-today' : '') + '">' +
          '<button class="arrow" data-act="week-prev" aria-label="上一周"' + (week <= wf ? ' disabled' : '') + '>' + ICON.left + '</button>' +
          '<button class="weeknav-center" data-act="week-pick" title="选择周次"><b>第 ' + week + ' 周</b><i>' + fmtMMDD(dates[df - 1]) + ' – ' + fmtMMDD(dates[dt - 1]) + '</i></button>' +
          '<button class="arrow" data-act="week-next" aria-label="下一周"' + (week >= wt ? ' disabled' : '') + '>' + ICON.right + '</button>' +
          '</div>' +
          (showToday ? '<button class="btn btn-sm btn-ghost week-today is-compact" data-act="week-today" aria-label="回到本周" title="回到本周">今</button>' : '');
      }
      if (this.state.view === 'settings' && SETTINGS_PAGES[this.state.settingsPage]) {
        return '<div class="page-title is-sub">' +
          '<button class="icon-btn" data-act="settings-back" aria-label="返回">' + ICON.left + '</button>' +
          '<h1>' + SETTINGS_PAGES[this.state.settingsPage] + '</h1>' +
          '</div>';
      }
      const meta = {
        today: '',
        transfer: '',
        settings: esc(sem.name)
      }[this.state.view] || '';
      const title = { today: '今日', reminders: '任务栏', transfer: '导入导出', settings: '个人' }[this.state.view] || '';
      if (this.state.view === 'transfer') {
        return '<div class="page-title is-sub">' +
          '<button class="icon-btn" data-act="nav" data-view="week" aria-label="返回课表">' + ICON.left + '</button>' +
          '<h1>导入导出</h1>' +
          '</div>';
      }
      return '<div class="page-title"><h1>' + title + '</h1>' + (meta ? '<span>' + meta + '</span>' : '') + '</div>';
    },

    tabbar() {
      const remBadgeCount = this.pendingReminderCount();
      const remBadge = remBadgeCount > 0 ? '<i class="tab-badge">' + (remBadgeCount > 99 ? '99+' : remBadgeCount) + '</i>' : '';
      const items = [
        ['week', '课表', ICON.week],
        ['today', '今日', ICON.today],
        ['reminders', '任务栏', ICON.task],
        ['settings', '个人', ICON.user]
      ]
        .filter(([id]) => id === 'week' || id === 'reminders' || id === 'settings' || this.feat(id))
        .map(([id, label, icon]) =>
          '<button class="tab' + (this.state.view === id ? ' is-active' : '') + '" data-act="nav" data-view="' + id + '">' +
          icon + '<span>' + label + '</span>' + (id === 'reminders' ? remBadge : '') + '</button>'
        ).join('');
      return '<nav class="tabbar">' + items + '</nav>';
    },

    /* ----------------------------- 视图分发 ----------------------------- */

    viewBody(sem) {
      switch (this.state.view) {
        case 'today': return this.todayView(sem);
        case 'reminders': return this.remindersView(sem);
        case 'transfer': return this.transferView(sem);
        case 'settings': return this.settingsView(sem);
        default: return this.weekView(sem);
      }
    },

    /* ----------------------------- 周视图 ----------------------------- */

    weekView(sem) {
      const settings = S.settings;
      const style = sem.style || {};
      const feat = key => (settings.features ? settings.features[key] !== false : true);
      const courses = S.coursesOf(sem.id);
      const totalWeeks = Math.max(1, Number(sem.totalWeeks) || 18);
      const weekFrom = Math.max(1, Math.min(totalWeeks, Number(style.weekFrom) || 1));
      const weekTo = Math.max(weekFrom, Math.min(totalWeeks, Number(style.weekTo) || totalWeeks));
      const realCur = currentWeek(sem);
      const curWeek = Math.max(weekFrom, Math.min(weekTo, realCur));
      if (this.state.week < weekFrom || this.state.week > weekTo) this.state.week = curWeek;
      const week = this.state.week;
      const dates = D.weekDates(sem, week);
      const today = new Date();
      const isCurrent = week === realCur;
      const overrides = S.overridesOf(sem.id);
      const dim = style.showOtherWeek !== false;
      const occ = D.weekOccurrences(sem, courses, week, overrides, { includeAll: dim });
      const sections = sem.sections;
      const secFrom = Math.max(1, Math.min(sections.length, Number(style.sectionFrom) || 1));
      const secTo = Math.max(secFrom, Math.min(sections.length, Number(style.sectionTo) || sections.length));
      const offset = secFrom - 1;
      const visibleSections = sections.slice(offset, secTo);
      const rows = visibleSections.length;
      const phone = isPhone();
      /* 手机竖屏：顶栏/底栏/表头之外的高度均分给每一节，尽量让一整天不滚动就看完 */
      let rowH = Number(style.itemHeight) || 92;
      if (phone) {
        const vh = Number(global.innerHeight) || 800;
        const chrome = 64 + 76 + 24 + 46 + 6; /* 顶栏 + 底栏(含手势区) + 视图留白 + 表头 + 余量 */
        rowH = Math.max(40, Math.min(rowH, Math.floor((vh - chrome) / Math.max(1, rows))));
      }
      const dayFrom = Math.max(1, Math.min(7, Number(style.dayFrom) || 1));
      let dayTo = Math.max(dayFrom, Math.min(7, Number(style.dayTo) || 7));
      if (style.autoHideWeekend && dayFrom === 1 && dayTo === 7 && courses.length > 0) {
        const hasWeekend = courses.some(c => (c.sessions || []).some(s => Number(s.day) >= 6));
        if (!hasWeekend) dayTo = 5;
      }
      const days = D.reorderDays(dayFrom, dayTo, Number(style.weekStart) || 1);
      const night = this.effectiveTheme(settings.theme) === 'night' && style.darkCover !== false;

      /* 收集当前课表中定有日期与时间的未完成备忘/任务，用于在课表对应位置显示星星标记 */
      const timedReminders = [];
      (Array.isArray(S.memos) ? S.memos : []).forEach(m => {
        if (!m || m.done || !m.due || !m.dueTime) return;
        if (m.scheduleId && m.scheduleId !== sem.id) return;
        timedReminders.push({ kind: 'memo', id: m.id, tid: '', text: m.text || '提醒', due: m.due, dueTime: m.dueTime });
      });
      courses.forEach(c => {
        (Array.isArray(c.tasks) ? c.tasks : []).forEach(t => {
          if (!t || t.done || !t.due || !t.dueTime) return;
          timedReminders.push({ kind: 'task', id: c.id, tid: t.id, text: t.text || '任务', due: t.due, dueTime: t.dueTime });
        });
      });
      const timeToPx = hm => {
        const mm = D.hmToMin(hm);
        if (mm == null || !visibleSections.length) return null;
        for (let i = 0; i < visibleSections.length; i++) {
          const s0 = D.hmToMin(visibleSections[i].start);
          const s1 = D.hmToMin(visibleSections[i].end);
          if (s0 != null && s1 != null && mm >= s0 && mm <= s1) {
            const frac = s1 > s0 ? (mm - s0) / (s1 - s0) : 0;
            return Math.max(2, Math.round((i + frac) * rowH - 11));
          }
          if (s0 != null && mm < s0) return Math.max(2, Math.round(i * rowH - 11));
        }
        return Math.max(2, Math.round(rows * rowH - 24));
      };

      const todayDow = D.weekdayOf(today);
      /* 渲染某一周的课程列 */
      const renderDayCols = (occW, conflictsW, isCurW, wNum) => {
        const bl = [];
        occW.list.forEach(b => {
          if (days.indexOf(b.day) < 0) return;
          const a = Math.max(b.posStart, offset);
          const z = Math.min(b.posEnd, offset + rows);
          if (z <= a) return;
          bl.push({ ...b, posStart: a, posEnd: z, viewTop: a - offset, viewSpan: z - a });
        });
        D.layoutOccurrences(bl);
        const cf = conflictsW || (feat('conflict') ? D.occurrenceConflicts(bl) : new Set());
        const datesW = (wNum && D.weekDates) ? D.weekDates(sem, wNum) : null;
        let cols = '';
        days.forEach(d => {
          const isTodayW = isCurW && d === todayDow;
          let slots = '';
          if (feat('addCourse') && feat('emptySlot')) {
            visibleSections.forEach((s, i) => {
              const no = offset + i + 1;
              slots += '<button class="slot" data-act="add-at" data-day="' + d + '" data-sec="' + no + '"' +
                ' title="' + D.WEEKDAYS[d - 1] + ' · ' + no + '" aria-label="add"><span>+</span></button>';
            });
          }
          const dayBlocks = bl.filter(b => b.day === d)
            .map(b => this.blockHTML(b, sem, cf, style, feat, night, phone, isTodayW, minsNow)).join('');
          cols += '<div class="day-col' + (d >= 6 ? ' is-weekend' : '') + (isTodayW ? ' is-today' : '') + '">' +
            slots + dayBlocks + '</div>';
        });
        return cols;
      };

      /* 当前周的数据（统计用） */
      const blocks = [];
      occ.list.forEach(b => {
        if (days.indexOf(b.day) < 0) return;
        const a = Math.max(b.posStart, offset);
        const z = Math.min(b.posEnd, offset + rows);
        if (z <= a) return;
        blocks.push({ ...b, posStart: a, posEnd: z, viewTop: a - offset, viewSpan: z - a });
      });
      D.layoutOccurrences(blocks);
      const inWeek = blocks.filter(b => !b.dim);
      const conflicts = feat('conflict') ? D.occurrenceConflicts(blocks) : new Set();
      const todayList = D.dayOccurrences(sem, courses, today, overrides).list;

      const dayEn = style.dayLabel === 'en';
      /* 表头：默认中文数字，外观里可切英文花体缩写；左侧时间栏保留；节日/调休加徽标；当天有未完成置顶任务时显示金星+右下角数量 */
      const pinnedByDate = new Map();
      this.collectAllTodos(sem).forEach(x => {
        const it = x.item;
        if (!it || it.done || !it.pinned || !it.due) return;
        pinnedByDate.set(it.due, (pinnedByDate.get(it.due) || 0) + 1);
      });
      const Hol = global.SakuraHolidays;
      let head = '<div class="head-gutter">节次</div>';
      days.forEach(d => {
        const isToday = isCurrent && d === todayDow;
        const hd = feat('holiday') && Hol ? Hol.holidayOf(dates[d - 1]) : null;
        const mk = feat('holiday') && Hol ? Hol.makeupOf(dates[d - 1]) : null;
        const tag = hd ? '<span class="hol-tag is-rest" title="' + hd + '放假">休</span>'
          : (mk ? '<span class="hol-tag is-work" title="' + mk + '">班</span>' : '');
        const pinCnt = pinnedByDate.get(D.ymd(dates[d - 1])) || 0;
        const starTag = pinCnt > 0
          ? '<button type="button" class="wh-star" data-act="nav" data-view="reminders" title="' + pinCnt + ' 条置顶任务" aria-label="' + pinCnt + ' 条置顶任务">★<em class="wh-star-cnt">' + pinCnt + '</em></button>'
          : '';
        head += '<div class="head-cell' + (isToday ? ' is-today' : '') + (d >= 6 ? ' is-weekend' : '') + (hd ? ' is-holiday' : '') + '">' +
          '<span class="wd' + (dayEn ? ' is-en' : '') + '">' + (dayEn ? DAY_SHORT[d - 1] : '一二三四五六日'[d - 1]) + '</span>' +
          '<span class="dd">' + dates[d - 1].getDate() + '</span>' + tag + starTag + '</div>';
      });

      let rail = '';
      const minsNow = D.nowMinutes(today);
      visibleSections.forEach((s, i) => {
        const no = offset + i + 1;
        const isNow = isCurrent && todayDow >= dayFrom && todayDow <= dayTo &&
          minsNow >= (D.hmToMin(s.start) || 0) && minsNow < (D.hmToMin(s.end) || 0);
        rail += '<div class="time-cell' + (isNow ? ' is-now' : '') + '">' +
          '<b>' + no + '</b><span>' + esc(s.start) + '</span><i>' + esc(s.end) + '</i></div>';
      });

      /* 三个周的面板：上一周 / 当前周 / 下一周（日期栏与节次栏固定，仅课程块横向滑动） */
      const paneFor = (w, cls) => {
        if (w < weekFrom || w > weekTo) return '';
        const occW = D.weekOccurrences(sem, courses, w, overrides, { includeAll: dim });
        return '<div class="board-pane ' + cls + '" data-week="' + w + '">' +
          '<div class="days-wrap" style="--rows:' + rows + ';grid-template-columns:repeat(' + days.length + ',minmax(0,1fr))">' +
            renderDayCols(occW, null, w === realCur, w) +
          '</div></div>';
      };

      const weekSections = inWeek.reduce((n, b) => n + Math.max(1, b.session.end - b.session.start + 1), 0);
      const todaySections = todayList.reduce((n, x) => n + Math.max(1, x.session.end - x.session.start + 1), 0);
      const statConflict = feat('conflict') && conflicts.size
        ? '<span class="stat is-warn"><b>' + conflicts.size + '</b> 门冲突</span>'
        : (feat('conflict') && inWeek.length ? '<span class="stat">无冲突</span>' : '');

      const changeItems = [];
      if (feat('weekChanges')) {
        occ.cancelled.forEach(c => {
          if (days.indexOf(c.day) < 0) return;
          changeItems.push({
            type: 'cancel', day: c.day, startMin: c.startMin, course: c.course,
            text: '本次取消' + (c.override && c.override.note ? ' · ' + c.override.note : '')
          });
        });
        blocks.filter(b => b.moved).forEach(b => {
          changeItems.push({
            type: 'move', day: b.day, startMin: b.startMin, course: b.course,
            text: '改到 ' + b.start + ' · ' + (b.location || '地点未填')
          });
        });
        changeItems.sort((a, b) => a.day - b.day || a.startMin - b.startMin);
      }
      const changeStrip = changeItems.length
        ? '<div class="week-changes"><span class="wc-label">临时变动</span>' +
          changeItems.map(c =>
            '<button class="wc-item' + (c.type === 'cancel' ? ' is-cancel' : '') + '" data-act="open-detail" data-id="' + c.course.id + '">' +
            '<b>' + D.WEEKDAYS[c.day - 1] + ' · ' + esc(c.course.name) + '</b>' +
            '<span>' + esc(c.text) + '</span></button>'
          ).join('') + '</div>'
        : '';

      const statsHTML = '';

      const emptyHint = !courses.length
        ? '<div class="empty">' +
            '<svg viewBox="0 0 120 60" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round">' +
            '<path d="M8 34c14 0 14-9 28-9s14 9 28 9 14-9 28-9 14 9 28 9"/><path d="M8 46c14 0 14-9 28-9s14 9 28 9 14-9 28-9 14 9 28 9" opacity=".5"/></svg>' +
            '<b>这一张还是空的</b><span>3 步就能用起来：导入课表 → 确认时间 → 开启提醒。</span>' +
            '<div class="empty-steps">' +
              '<div class="estep"><em>1</em><span>导入课表</span></div>' +
              '<i class="estep-line"></i>' +
              '<div class="estep"><em>2</em><span>确认时间</span></div>' +
              '<i class="estep-line"></i>' +
              '<div class="estep"><em>3</em><span>开启提醒</span></div>' +
            '</div>' +
            '<div class="empty-actions">' +
            (feat('transfer') ? '<button class="btn btn-primary btn-lg" data-act="nav" data-view="transfer">' + ICON.upload + ' 导入课表</button>' : '') +
            (feat('addCourse') ? '<button class="btn btn-ghost" data-act="open-add">' + ICON.plus + ' 手动创建课程</button>' : '') +
            '</div>' +
          '</div>'
        : '';

      const px = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d) + 'px';
      const blockText = Number(style.itemTextSize) || 12.5;
      const headText = Number(style.headerTextSize) || 11;
      const fill = Math.max(8, Math.min(92, style.blockFill == null ? 55 : Number(style.blockFill)));
      const vars = [
        '--row-h:' + rowH + 'px',
        '--fill:' + fill + '%',
        '--fill-low:' + (fill * 0.75).toFixed(1) + '%',
        '--fill-ring:' + (fill * 0.76).toFixed(1) + '%',
        '--fill-ring2:' + (fill * 1.05).toFixed(1) + '%',
        '--fill-hatch:' + (fill * 0.29).toFixed(1) + '%',
        '--block-radius:' + px(style.radius, 9),
        '--block-alpha:' + ((style.itemAlpha == null ? 88 : Number(style.itemAlpha)) / 100),
        '--block-text:' + (phone ? Math.min(blockText, 10.5) : blockText) + 'px',
        '--head-text:' + (phone ? Math.min(headText, 9) : headText) + 'px',
        '--other-alpha:' + ((style.otherWeekAlpha == null ? 42 : Number(style.otherWeekAlpha)) / 100),
        '--line-col:' + (!night && style.strokeColor ? style.strokeColor : 'var(--line-2)'),
        '--grid-ink:' + (!night && style.textColor ? style.textColor : 'var(--ink-3)'),
        '--board-bg:' + (!night && style.background ? style.background : 'var(--surface)')
      ];
      /* 周视图背景图：压缩后的 data URL 存本机设置，按遮罩浓度淡化保证文字可读 */
      const bgPhoto = String(S.settings.bgImage || '');
      if (bgPhoto) {
        vars.push("--board-photo:url('" + bgPhoto + "')");
        vars.push('--photo-dim:' + (Number(S.settings.bgDim) || 0) + '%');
      }
      const varsStyle = vars.join(';');
      const cols = 'var(--gutter-w) repeat(' + days.length + ', minmax(0,1fr))';
      const boardCls = 'board no-grid' + (phone ? ' is-compact' : '') + (bgPhoto ? ' has-bg' : '');

      let holidayBanner = '';
      if (feat('holiday') && global.SakuraHolidays) {
        const Hh = global.SakuraHolidays;
        const weekNames = Hh.holidaysInWeek(dates);
        const upcoming = Hh.nextHoliday(today);
        if (weekNames.length) {
          const h = Hh.HOLIDAYS.find(x => weekNames.indexOf(x.name) >= 0);
          const range = h ? (h.from.slice(5) + ' — ' + h.to.slice(5)) : '';
          holidayBanner = '<div class="holiday-banner"><b>' + weekNames.join('、') + '</b><span>' + (range ? range + ' 放假' : '法定节假日') + '</span></div>';
        } else if (upcoming) {
          const daysTo = Math.round((new Date(upcoming.from + 'T00:00:00') - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
          if (daysTo >= 0 && daysTo <= 14) {
            holidayBanner = '<div class="holiday-banner is-soon"><b>即将 · ' + upcoming.name + '</b><span>' + upcoming.from.slice(5) + ' — ' + upcoming.to.slice(5) + ' 放假</span></div>';
          }
        }
      }

      const minDay = Math.min(...days);
      const maxDay = Math.max(...days);
      return '<div class="week-page">' +
        '<div class="week-lead">' +
          '<div><p class="eyebrow">' + esc(sem.name) + ' · 第 ' + week + ' 周 / 共 ' + totalWeeks + ' 周</p>' +
          '<h1 class="page-h1">' + fmtMMDD(dates[minDay - 1]) + ' <span>—</span> ' + fmtMMDD(dates[maxDay - 1]) +
          '<em>' + (isCurrent ? '本周' : (week < realCur ? '回看' : '未来')) + '</em></h1></div>' +
          statsHTML +
        '</div>' +
        holidayBanner +
        changeStrip +
        emptyHint +
        '<div class="board-scroll" style="padding-bottom:' + (Number(style.blankArea) || 0) + 'px">' +
          '<div class="' + boardCls + '" style="' + varsStyle + '">' +
            '<div class="board-head" style="grid-template-columns:' + cols + '">' + head + '</div>' +
            '<div class="board-main">' +
              '<div class="time-rail">' + rail + '</div>' +
              '<div class="board-viewport">' +
                '<div class="board-track" style="transform:translateX(' + (week - 1 >= weekFrom ? '-100' : '0') + '%)">' + paneFor(week - 1, 'is-prev') + paneFor(week, 'is-current') + paneFor(week + 1, 'is-next') + '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        (isCurrent ? '' : '<p style="margin:16px 2px 0;font-size:11px;color:var(--ink-3)">' +
          (realCur >= weekFrom && realCur <= weekTo
            ? (week < realCur ? '这是已经过去的一周，可以翻回本周。' : '还没有到这一周，先看看也好。') +
              ' <button class="btn btn-sm btn-ghost" data-act="week-today">回到本周</button>'
            : '当前周不在你设置的显示范围内，去个人页把周次范围放宽。') +
          '</p>') +
        '</div>';
    },

    blockHTML(b, sem, conflicts, style, feat, night, phone, isTodayW, minsNow) {
      const span = Math.max(0.5, b.viewSpan || 0.5);
      const course = b.course;
      const color = safeColor(course.color);
      const paint = this.paintColor(color);
      const loc = b.location || course.location || '';
      const teacher = b.teacher || course.teacher || '';
      const parts = [];
      /* 手机窄列只放地点（没有地点时放老师），避免地点和老师挤成一行省略号 */
      if (phone) {
        if (style.showLocation !== false && loc) parts.push((style.showRoomPrefix ? '@' : '') + loc);
        else if (style.showTeacher !== false && teacher) parts.push(teacher);
      } else {
        if (style.showLocation !== false && loc) parts.push((style.showRoomPrefix ? '@' : '') + loc);
        if (style.showTeacher !== false && teacher) parts.push(teacher);
        if (style.showRemark !== false && course.note) parts.push(course.note);
      }
      const meta = parts.join(' · ');
      const timeText = style.showTime && b.start && b.end ? b.start + '–' + b.end : '';
      const isConflict = feat('conflict') && conflicts.has(course.id);
      const hasTodo = Array.isArray(course.tasks) && course.tasks.some(t => !t.done);
      const isNowBlock = !!(isTodayW && !b.dim && b.startMin != null && b.endMin != null && minsNow >= b.startMin && minsNow < b.endMin);
      const customInk = !night ? (style.courseTextCompose ? contrastInk(paint) : (style.courseTextColor || '')) : '';
      const stroke = !night ? (style.strokeCompose ? paint : (style.strokeColor || '')) : '';
      const cls = 'block' + (b.dim ? ' is-dim' : '') + (b.stopped ? ' is-stopped' : '') + (b.moved ? ' is-temp has-temp' : '') +
        (isNowBlock ? ' is-now' : '') +
        (style.centerH ? ' is-center-h' : '') + (style.centerV ? ' is-center-v' : '');
      const title = course.name + (loc ? ' · ' + loc : '') + (teacher ? ' · ' + teacher : '') +
        (b.moved ? '（临时调整 ' + b.start + '–' + b.end + '）' : '');
      return '<button class="' + cls + '" data-c="' + color + '" ' +
        'style="--c:' + paint + ';--lane:' + b.lane + ';--lanes:' + b.lanes + ';--top:' + b.viewTop + ';--span:' + span +
        (customInk ? ';--block-ink:' + customInk : '') + (stroke ? ';--stroke:' + stroke : '') + '" ' +
        'data-act="open-detail" data-id="' + esc(course.id) + '" data-session="' + esc(b.session.id) + '" ' +
        'title="' + esc(title) + '">' +
        (isConflict ? '<i class="warn-dot" title="冲突"></i>' : '') +
        (hasTodo ? '<i class="task-dot" title="有备忘与提醒"></i>' : '') +
        (b.moved ? '<i class="temp-tag">临时</i>' : '') +
        '<span class="block-name" data-no-i18n>' + esc(course.name) + '</span>' +
        (timeText ? '<span class="block-sub">' + esc(timeText) + '</span>' : '') +
        (meta ? '<span class="block-meta" data-no-i18n>' + esc(meta) + '</span>' : '') +
        '</button>';
    },

    /* ----------------------------- 任务栏（设计一：按日时间轴 + 内嵌已完成） ----------------------------- */

    remindersView(sem) {
      const now = new Date();
      const todayKey = D.ymd(now);
      const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekStart = new Date(todayMid);
      weekStart.setDate(weekStart.getDate() - ((todayMid.getDay() + 6) % 7));
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      const weekStartKey = D.ymd(weekStart);
      const weekEndKey = D.ymd(weekEnd);

      const filter = this.state.remFilter || 'all';
      const query = String(this.state.remQuery || '').trim().toLowerCase();
      const allTodo = this.collectAllTodos(sem);

      const fmtMD = ymd => {
        const dt = D.parseYMD(ymd);
        return dt ? ((dt.getMonth() + 1) + '月' + dt.getDate() + '日') : ymd;
      };
      const daysUntilDue = it => {
        if (!it.due) return null;
        const dt = D.parseYMD(it.due);
        return dt ? Math.round((dt - todayMid) / 86400000) : null;
      };
      /* 置顶永远排当日最上，其余按时间升序、重要程度降序 */
      const sortInDay = (a, b) => {
        const pa = a.item.pinned ? 0 : 1;
        const pb = b.item.pinned ? 0 : 1;
        if (pa !== pb) return pa - pb;
        const ta = a.item.dueTime || '99:99';
        const tb = b.item.dueTime || '99:99';
        if (ta !== tb) return ta.localeCompare(tb);
        return (Number(b.item.priority) || 0) - (Number(a.item.priority) || 0);
      };
      const priLabelOf = p => {
        const n = Number(p) || 0;
        if (n === 2) return '<em class="tt-pri-txt is-p2">' + i18nText('紧急') + '</em>';
        if (n === 1) return '<em class="tt-pri-txt is-p1">' + i18nText('重要') + '</em>';
        return '<em class="tt-pri-txt is-p0">' + i18nText('普通') + '</em>';
      };
      const dueTagOf = (it, isDone, idAttr, kind) => {
        if (isDone) return '';
        if (!it.due) return '<button type="button" class="tt-due-tag is-none" data-act="quick-due-pick" data-kind="' + kind + '" ' + idAttr + '>' + i18nText('设日期') + '</button>';
        const diff = daysUntilDue(it);
        if (diff == null) return '';
        let cls = 'is-future', txt = fmtMD(it.due);
        if (diff < 0) { cls = 'is-overdue'; txt = '已过期'; }
        else if (diff === 0) { cls = 'is-today'; txt = '今天'; }
        else if (diff === 1) { cls = 'is-soon'; txt = '明天'; }
        else if (diff === 2) { cls = 'is-soon'; txt = '后天'; }
        else if (diff === 3) { cls = 'is-soon'; txt = '大后天'; }
        return '<button type="button" class="tt-due-tag ' + cls + '" data-act="quick-due-pick" data-kind="' + kind + '" ' + idAttr + '>' + i18nText(txt) + '</button>';
      };

      const renderRow = (x, isDone) => {
        const it = x.item;
        const isMemo = x.kind === 'memo';
        const kind = isMemo ? 'memo' : 'task';
        const actToggle = isMemo ? 'toggle-memo' : 'toggle-task';
        const actPin = isMemo ? 'pin-memo' : 'toggle-task-pin';
        const idAttr = isMemo
          ? 'data-id="' + esc(it.id) + '"'
          : 'data-id="' + esc(x.course.id) + '" data-tid="' + esc(it.id) + '"';
        const dueTag = dueTagOf(it, isDone, idAttr, kind);
        const metaParts = [];
        if (x.course) metaParts.push('<i class="tt-dot" style="--c:' + this.paintColor(x.course.color) + '"></i><span data-no-i18n>' + esc(x.course.name) + '</span>');
        else metaParts.push('<span>' + i18nText('随手记') + '</span>');
        if (it.dueTime) metaParts.push(esc(it.dueTime));
        const swipeActs = isDone ? '' : (
          '<div class="tt-swipe-acts">' +
            '<button type="button" class="tt-sw-btn is-del" data-act="todo-swipe-del" data-kind="' + kind + '" ' + idAttr + '>' + i18nText('删除') + '</button>' +
          '</div>'
        );
        const rowInner =
          '<div class="tt-row' + (isDone ? ' is-done' : '') + (it.pinned || it.priority >= 1 ? ' is-key-task' : '') + '" data-todo-kind="' + kind + '" ' + idAttr + '>' +
            '<button type="button" class="tt-check' + (isDone ? ' is-done' : '') + '" data-act="' + actToggle + '" ' + idAttr + ' aria-label="' + esc(isDone ? '恢复待办' : '完成待办') + '"></button>' +
            '<button type="button" class="tt-body" data-act="open-memo-detail" data-kind="' + kind + '" ' + idAttr + '>' +
              '<b data-no-i18n>' + esc(it.text) + priLabelOf(it.priority) + '</b>' +
              '<span>' + metaParts.join(' · ') + '</span>' +
            '</button>' +
            '<div class="tt-side-btns">' +
              dueTag +
              '<button type="button" class="tt-mini-btn' + (it.pinned ? ' is-pin' : '') + '" data-act="' + actPin + '" ' + idAttr + ' aria-label="置顶" title="置顶">' + (it.pinned ? '★' : '☆') + '</button>' +
            '</div>' +
          '</div>';
        return isDone ? rowInner : ('<div class="tt-swipe-wrap">' + swipeActs + rowInner + '</div>');
      };

      const matchQuery = x => {
        if (!query) return true;
        const it = x.item;
        const hay = ((it.text || '') + ' ' + (it.note || '') + ' ' + (x.course ? x.course.name : '')).toLowerCase();
        return hay.indexOf(query) >= 0;
      };
      const matchFilter = x => {
        const it = x.item;
        if (filter === 'today') return it.due === todayKey;
        if (filter === 'week') return !!(it.due && it.due >= weekStartKey && it.due <= weekEndKey);
        if (filter === 'pinned') return !!it.pinned;
        return true;
      };
      const filtered = allTodo.filter(x => matchQuery(x) && matchFilter(x));

      /* 按日期桶归类：每一天的已完成收在该日期自己的小标题里 */
      const renderDayDone = list => {
        if (!list.length) return '';
        return '<details class="tt-day-done"><summary>' + i18nText('已完成（' + list.length + '）') + '</summary>' +
          '<div class="today-tasks">' + list.sort((a, b) => (b.item.doneAt || 0) - (a.item.doneAt || 0)).map(x => renderRow(x, true)).join('') + '</div>' +
        '</details>';
      };

      const dayBuckets = new Map();
      const overdueOpen = [], overdueDone = [], noDateOpen = [], noDateDone = [];
      filtered.forEach(x => {
        const it = x.item;
        if (!it.due) { (it.done ? noDateDone : noDateOpen).push(x); return; }
        const diff = daysUntilDue(it);
        if (diff != null && diff < 0) { (it.done ? overdueDone : overdueOpen).push(x); return; }
        if (!dayBuckets.has(it.due)) dayBuckets.set(it.due, { due: it.due, diff, open: [], done: [] });
        (it.done ? dayBuckets.get(it.due).done : dayBuckets.get(it.due).open).push(x);
      });

      /* 筛选器：全部 / 今天 / 本周 / ★ 置顶 */
      const filters = [
        ['all', '全部'],
        ['today', '今天'],
        ['week', '本周'],
        ['pinned', '★ 置顶']
      ];
      const fIdx = Math.max(0, filters.findIndex(f => f[0] === filter));
      const filterBar = '<div class="seg rem-filters" id="rem-filters">' +
        '<i class="rem-filter-pill" style="transform:translateX(' + (fIdx * 100) + '%)"></i>' +
        filters.map(([id, lbl]) =>
          '<button type="button" class="' + (filter === id ? 'is-active' : '') + '" data-act="rem-filter" data-filter="' + id + '">' + i18nText(lbl) + '</button>'
        ).join('') +
      '</div>';

      const newTaskBtn = '<button type="button" class="btn btn-primary rem-new-btn" data-act="open-memo-edit">' + ICON.plus + ' ' + i18nText('新建任务') + '</button>';

      /* 今日进度环 */
      const todayTotalDone = allTodo.filter(x => x.item.done && x.item.due === todayKey).length;
      const todayTotalOpen = allTodo.filter(x => !x.item.done && x.item.due === todayKey).length;
      const todayTotal = todayTotalDone + todayTotalOpen;
      const todayPct = todayTotal > 0 ? Math.min(1, todayTotalDone / todayTotal) : 0;
      const r = 9, circ = 2 * Math.PI * r;
      const dashOffset = (circ * (1 - todayPct)).toFixed(2);
      const ringSvg = '<svg class="rem-ring' + (todayTotal > 0 && todayTotalOpen === 0 ? ' is-full' : '') + '" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="2.6"/>' +
        '<circle cx="12" cy="12" r="' + r + '" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(2) + '" stroke-dashoffset="' + dashOffset + '" transform="rotate(-90 12 12)"/>' +
      '</svg>';

      const addDaysKey = n => { const d = new Date(todayMid); d.setDate(d.getDate() + n); return D.ymd(d); };
      const sections = [];

      /* 固定显示 今天 / 明天 / 后天 / 大后天 四个小标题（全部/本周筛选下） */
      const FIXED_DAYS = (filter === 'today')
        ? [{ offset: 0, label: '今天' }]
        : (filter === 'all' || filter === 'week')
          ? [
              { offset: 0, label: '今天' },
              { offset: 1, label: '明天' },
              { offset: 2, label: '后天' },
              { offset: 3, label: '大后天' }
            ]
          : [];
      const fixedKeys = new Set();
      FIXED_DAYS.forEach(fd => {
        const key = addDaysKey(fd.offset);
        if (filter === 'week' && (key < weekStartKey || key > weekEndKey)) return;
        fixedKeys.add(key);
        const bk = dayBuckets.get(key) || { due: key, diff: fd.offset, open: [], done: [] };
        bk.open.sort(sortInDay);
        const isToday = fd.offset === 0;
        const headRight = (isToday && todayTotal > 0)
          ? '<div class="rem-progress"><span>' + todayTotalDone + ' / ' + todayTotal + '</span>' + ringSvg + '</div>'
          : '';
        let body = '';
        if (bk.open.length) {
          body = '<div class="today-tasks">' + bk.open.map(x => renderRow(x, false)).join('') + '</div>';
        } else if (isToday && todayTotal > 0 && todayTotalOpen === 0) {
          const tmrCnt = allTodo.filter(x => !x.item.done && x.item.due === addDaysKey(1)).length;
          body = '<div class="rem-all-done"><b>' + i18nText('今日任务已全部完成，去休息一下吧') + '</b>' +
            (tmrCnt ? '<span>' + i18nText('明天有 ' + tmrCnt + ' 项任务') + '</span>' : '') + '</div>';
        } else {
          body = '<div class="memo-empty-hint is-compact">' + i18nText('暂无任务') + '</div>';
        }
        sections.push(
          '<section class="rem-group' + (isToday ? ' is-today' : '') + '">' +
            '<div class="rem-group-head"><b>' + i18nText(fd.label) + '<small class="rem-head-date">' + esc(fmtMD(key)) + '</small></b>' + headRight + '</div>' +
            body +
            renderDayDone(bk.done) +
          '</section>'
        );
      });

      /* 其余有日期的桶（大后天之后只写日期；置顶筛选下按日期依次列出） */
      const extraKeys = [...dayBuckets.keys()].filter(k => !fixedKeys.has(k)).sort();
      extraKeys.forEach(k => {
        const bk = dayBuckets.get(k);
        bk.open.sort(sortInDay);
        sections.push(
          '<section class="rem-group">' +
            '<div class="rem-group-head"><b>' + esc(fmtMD(k)) + '</b></div>' +
            (bk.open.length ? '<div class="today-tasks">' + bk.open.map(x => renderRow(x, false)).join('') + '</div>' : '') +
            renderDayDone(bk.done) +
          '</section>'
        );
      });

      if ((noDateOpen.length || noDateDone.length) && (filter === 'all' || filter === 'pinned')) {
        noDateOpen.sort(sortInDay);
        sections.push(
          '<section class="rem-group is-nodate">' +
            '<div class="rem-group-head"><b>' + i18nText('无日期') + ' · ' + noDateOpen.length + '</b></div>' +
            (noDateOpen.length ? '<div class="today-tasks">' + noDateOpen.map(x => renderRow(x, false)).join('') + '</div>' : '') +
            renderDayDone(noDateDone) +
          '</section>'
        );
      }

      /* 已过期分组不再置顶：统一放在列表最底部，按日期与时间排序 */
      if (overdueOpen.length || overdueDone.length) {
        overdueOpen.sort((a, b) => {
          const da = (a.item.due || '') + ' ' + (a.item.dueTime || '99:99');
          const db = (b.item.due || '') + ' ' + (b.item.dueTime || '99:99');
          return da.localeCompare(db) || ((Number(b.item.priority) || 0) - (Number(a.item.priority) || 0));
        });
        sections.push(
          '<section class="rem-group is-overdue">' +
            '<div class="rem-group-head"><b>' + i18nText('已过期') + ' · ' + overdueOpen.length + '</b></div>' +
            (overdueOpen.length ? '<div class="today-tasks">' + overdueOpen.map(x => renderRow(x, false)).join('') + '</div>' : '') +
            renderDayDone(overdueDone) +
          '</section>'
        );
      }

      if (!sections.length) {
        sections.push('<div class="memo-empty-hint">' + i18nText('这里还没有任务，点上方「新建任务」添加') + '</div>');
      }

      return '<div class="reminders-page">' + filterBar + newTaskBtn + sections.join('') + '</div>';
    },

    /* ----------------------------- 今日 ----------------------------- */

    todayView(sem) {
      const now = new Date();
      const week = D.weekOf(sem, now);
      const courses = S.coursesOf(sem.id);
      const overrides = S.overridesOf(sem.id);
      const occ = D.dayOccurrences(sem, courses, now, overrides);
      const list = occ.list;
      const cancelled = occ.cancelled;
      const st = D.stateFromList(list, now, week, sem.totalWeeks);
      const mins = D.nowMinutes(now);
      const tomorrow = D.addDays(now, 1);
      const tomorrowList = D.dayOccurrences(sem, courses, tomorrow, overrides).list;
      const todaySections = list.reduce((n, x) => n + Math.max(1, x.session.end - x.session.start + 1), 0);
      const hl = this.state.todayHighlight;
      const todayKey = D.ymd(now);
      const hlActive = !!hl && (!hl.date || hl.date === todayKey);

      let card = '';
      if (st.kind === 'class') {
        card = '<div class="status-card is-live">' +
          '<div class="k"><i class="live-dot"></i>正在上</div>' +
          '<div class="t">' + st.minutesLeft + '<small> 分钟后下课</small></div>' +
          '<div class="n">' + esc(st.current.course.name) + '</div>' +
          '<div class="m">' + esc([st.current.location, st.current.end + ' 下课'].filter(Boolean).join(' · ')) + '</div>' +
          '<div class="progress"><i style="width:' + Math.round(st.progress * 100) + '%"></i></div>' +
          '</div>';
      } else if (st.kind === 'before') {
        card = '<div class="status-card">' +
          '<div class="k">下一节 · ' + st.next.start + '</div>' +
          '<div class="t">' + fmtGap(st.minutesToNext) + '<small> 后</small></div>' +
          '<div class="n">' + esc(st.next.course.name) + '</div>' +
          '<div class="m">' + esc([st.next.location, st.next.start + '–' + st.next.end].filter(Boolean).join(' · ')) + '</div>' +
          '</div>';
      } else if (st.kind === 'done') {
        card = '<div class="status-card">' +
          '<div class="k">今天收工</div>' +
          '<div class="t">' + st.list[st.list.length - 1].end + '</div>' +
          '<div class="n">' + (tomorrowList.length ? '明天 ' + tomorrowList.length + ' 段课' : '明天没有课') + '</div>' +
          '<div class="m">' + (tomorrowList.length ? '第一节 ' + tomorrowList[0].start + ' · ' + esc(tomorrowList[0].course.name) : '去散个步吧') + '</div>' +
          '</div>';
      } else {
        card = '<div class="status-card">' +
          '<div class="k">今天</div>' +
          '<div class="t">—</div>' +
          '<div class="n">' + (st.kind === 'weekend' ? '周末，没有课' : '今天没有课') + '</div>' +
          '<div class="m">' + (tomorrowList.length ? '明天 ' + tomorrowList.length + ' 段课' : '明天也是空的') + '</div>' +
          '</div>';
      }

      /* 今日节日信息：只用内置官方节假日表查当天（放假 / 补班），不显示未来 */
      const Hol = global.SakuraHolidays;
      let holidayText = '';
      if (Hol) {
        const h = Hol.holidayOf(now);
        const m = Hol.makeupOf(now);
        if (h) holidayText = h + ' 放假';
        else if (m) holidayText = m + ' 补班';
      }

      const allRows = list.map(item => ({ item, cancelled: false }))
        .concat(cancelled.map(item => ({ item, cancelled: true })))
        .sort((a, b) => (a.item.startMin || 0) - (b.item.startMin || 0));

      const rows = allRows.map(({ item, cancelled: isCancelled }) => {
        const hasTime = item.startMin != null && item.endMin != null;
        const isLive = !isCancelled && hasTime && mins >= item.startMin && mins < item.endMin;
        const isPast = isCancelled || (hasTime && mins >= item.endMin);
        const nextIdx = list.findIndex(x => x.startMin != null && mins < x.startMin);
        const isNext = !isCancelled && !isLive && !isPast && list.indexOf(item) === nextIdx;
        const isFlash = hlActive && !isCancelled && ((hl.sessionId && item.session.id === hl.sessionId) ||
          (!hl.sessionId && hl.courseId && item.course.id === hl.courseId));
        const cls = (isCancelled ? ' is-cancelled' : '') + (isLive ? ' is-live' : (isPast ? ' is-done' : '')) +
          (isFlash ? ' is-flash' : '');
        const chip = isCancelled ? '<span class="chip is-cancel">已取消</span>'
          : isLive ? '<span class="chip is-live">进行中</span>'
          : isPast ? '<span class="chip is-done">已结束</span>'
          : isNext ? '<span class="chip is-next">下一节</span>'
          : '<span class="chip">待上课</span>';
        /* 这一行整段在 data-no-i18n 里（避免翻译课程/地点），所以节次与「原定」先单独翻译 */
        const periodText = isCancelled ? i18nText('原定 ' + item.start + '–' + item.end)
          : (item.moved
            ? i18nText('原定 ' + ((D.sectionTime(sem.sections, item.session.start) || {}).start || '') + '–' +
              ((D.sectionTime(sem.sections, item.session.end) || {}).end || ''))
            : i18nText('第 ' + item.session.start + '–' + item.session.end + ' 节'));
        const where = [item.location || item.course.location, item.teacher || item.course.teacher, periodText].filter(Boolean).join(' · ');
        return '<button class="day-row' + cls + '" style="--c:' + this.paintColor(item.course.color) + '" data-act="open-detail" data-id="' + item.course.id + '" data-sid="' + esc(item.session.id) + '">' +
          '<div class="when"><b>' + item.start + '</b><span>' + (isCancelled ? '已取消' : item.end + ' 下课') + '</span></div>' +
          '<i class="rail"></i>' +
          '<div class="what"><b><span data-no-i18n>' + esc(item.course.name) + '</span>' +
            (item.moved ? ' <span class="tag-temp">临时</span>' : '') + '</b><span data-no-i18n>' + esc(where) + '</span></div>' + chip + '</button>';
      }).join('');

      const mini = tomorrowList.map(item =>
        '<button type="button" class="mini-card" style="--c:' + this.paintColor(item.course.color) + '" data-act="open-detail" data-id="' + item.course.id + '" data-sid="' + esc(item.session.id) + '">' +
        '<i></i><div><b data-no-i18n>' + esc(item.course.name) + '</b><br><span>' + item.start + ' · <span data-no-i18n>' + esc(item.location || '') + '</span></span></div></button>'
      ).join('');

      /* 即将到来的考试倒计时 */
      const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const upcomingExams = courses
        .filter(c => c.exam && c.exam.date && c.exam.date >= todayKey)
        .map(c => {
          const dt = D.parseYMD(c.exam.date);
          const daysLeft = dt ? Math.round((dt - todayMid) / 86400000) : 0;
          return { course: c, exam: c.exam, daysLeft };
        })
        .sort((a, b) => a.daysLeft - b.daysLeft || (a.exam.start || '').localeCompare(b.exam.start || ''));
      const examHTML = upcomingExams.length
        ? '<div class="section-head"><h2>考试倒计时</h2><span>' + upcomingExams.length + ' 场</span></div>' +
          '<div class="exam-strip">' + upcomingExams.map(x => {
            const badge = x.daysLeft === 0 ? '今天' : ('还有 ' + x.daysLeft + ' 天');
            const detail = [x.exam.date.slice(5), x.exam.start ? x.exam.start + (x.exam.end ? '–' + x.exam.end : '') : '', x.exam.room, x.exam.seat ? '座 ' + x.exam.seat : ''].filter(Boolean).join(' · ');
            return '<button type="button" class="exam-card' + (x.daysLeft <= 3 ? ' is-soon' : '') + '" style="--c:' + this.paintColor(x.course.color) + '" data-act="open-detail" data-id="' + x.course.id + '">' +
              '<span class="exam-badge">' + esc(badge) + '</span>' +
              '<div class="exam-info"><b data-no-i18n>' + esc(x.course.name) + '</b><span data-no-i18n>' + esc(detail) + '</span></div>' +
            '</button>';
          }).join('') + '</div>'
        : '';

      /* 备忘与提醒任务栏：合并独立随手记 + 绑定课程备忘（置顶 > 优先级 > 截止时间） */
      const allTodo = [];
      (Array.isArray(S.memos) ? S.memos : []).forEach(m => {
        allTodo.push({ kind: 'memo', item: m, course: null });
      });
      courses.forEach(c => {
        (c.tasks || []).forEach(t => {
          allTodo.push({ kind: 'task', item: t, course: c });
        });
      });
      const sortKey = x => {
        const it = x.item;
        const dueKey = (it.due || '9999-99-99') + ' ' + (it.dueTime || '99:99');
        return (it.pinned ? '0' : '1') + '|' + (2 - (Number(it.priority) || 0)) + '|' + dueKey;
      };
      const openTasks = allTodo.filter(x => !x.item.done).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      const doneTasks = allTodo.filter(x => x.item.done).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      const draftPri = Number(this.state.memoPri) || 0;
      const dueTagOf = (it, isDone) => {
        if (isDone || !it.due) return '';
        const dt = D.parseYMD(it.due);
        if (!dt) return '';
        const diff = Math.round((dt - todayMid) / 86400000);
        if (diff < 0) return '<i class="tt-due-tag is-overdue">' + i18nText('已过期') + '</i>';
        if (diff === 0) return '<i class="tt-due-tag is-today">' + i18nText('今天') + '</i>';
        if (diff === 1) return '<i class="tt-due-tag is-soon">' + i18nText('明天') + '</i>';
        if (diff === 2) return '<i class="tt-due-tag is-soon">' + i18nText('后天') + '</i>';
        return '<i class="tt-due-tag is-future">' + i18nText(diff + ' 天后') + '</i>';
      };
      const daysUntilDue = it => {
        if (!it.due) return -1;
        const dt = D.parseYMD(it.due);
        return dt ? Math.round((dt - todayMid) / 86400000) : -1;
      };
      const openNear = openTasks.filter(x => daysUntilDue(x.item) <= 1);
      const openFuture = openTasks.filter(x => daysUntilDue(x.item) >= 2);
      const renderTodoRow = (x, isDone) => {
        const it = x.item;
        const isMemo = x.kind === 'memo';
        const actToggle = isMemo ? 'toggle-memo' : 'toggle-task';
        const actPin = isMemo ? 'pin-memo' : 'toggle-task-pin';
        const idAttr = isMemo
          ? 'data-id="' + esc(it.id) + '"'
          : 'data-id="' + esc(x.course.id) + '" data-tid="' + esc(it.id) + '"';
        const priDot = (!isDone && it.priority > 0) ? '<i class="tt-pri-dot is-p' + it.priority + '"></i>' : '';
        const dueTag = dueTagOf(it, isDone);
        const metaParts = [];
        if (x.course) metaParts.push('<i class="tt-dot" style="--c:' + this.paintColor(x.course.color) + '"></i><span data-no-i18n>' + esc(x.course.name) + '</span>');
        else metaParts.push('<span>' + i18nText('随手记') + '</span>');
        if (it.due) metaParts.push(esc(it.due.slice(5)));
        if (it.dueTime) metaParts.push(esc(it.dueTime));
        return '<div class="tt-row' + (isDone ? ' is-done' : '') + '" data-todo-kind="' + (isMemo ? 'memo' : 'task') + '" ' + idAttr + '>' +
          '<button type="button" class="tt-check' + (isDone ? ' is-done' : '') + '" data-act="' + actToggle + '" ' + idAttr + ' aria-label="' + esc(isDone ? '恢复待办' : '完成待办') + '"></button>' +
          '<button type="button" class="tt-body" data-act="open-memo-detail" data-kind="' + (isMemo ? 'memo' : 'task') + '" ' + idAttr + '>' +
            '<b data-no-i18n>' + priDot + esc(it.text) + dueTag + '</b>' +
            '<span>' + metaParts.join(' · ') + '</span>' +
          '</button>' +
          '<div class="tt-side-btns">' +
            '<button type="button" class="tt-mini-btn' + (it.pinned ? ' is-pin' : '') + '" data-act="' + actPin + '" ' + idAttr + ' aria-label="置顶" title="置顶">' + (it.pinned ? '★' : '☆') + '</button>' +
          '</div>' +
        '</div>';
      };
      /* 未来提醒分组（后天及更远）：默认展开，让过几天的提醒一眼可见 */
      const futureHtml = openFuture.length
        ? '<details class="tt-done-details tt-upcoming-details" open><summary>' + i18nText('接下来（' + openFuture.length + '）') + '</summary>' +
            '<div class="today-tasks">' + openFuture.slice(0, 30).map(x => renderTodoRow(x, false)).join('') + '</div>' +
          '</details>'
        : '';
      /* 「已完成」栏常驻显示（为空时显示 已完成（0）），避免完成首条或删空末条时生硬跳变 */
      const doneHtml =
        '<details class="tt-done-details"><summary>' + i18nText('已完成（' + doneTasks.length + '）') + '</summary>' +
          (doneTasks.length
            ? '<div class="today-tasks">' + doneTasks.slice(0, 30).map(x => renderTodoRow(x, true)).join('') + '</div>'
            : '<div class="memo-empty-hint">' + i18nText('还没有已完成的提醒') + '</div>') +
        '</details>';
      const tasksHTML =
        '<div class="section-head"><h2>备忘与提醒</h2>' +
          '<button type="button" class="btn btn-sm btn-ghost today-more-rem" data-act="nav" data-view="reminders">' + i18nText('查看全部') + ' ' + ICON.right + '</button>' +
        '</div>' +
        (openNear.length
          ? '<div class="today-tasks">' + openNear.slice(0, 3).map(x => renderTodoRow(x, false)).join('') + '</div>'
          : (openFuture.length
            ? '<div class="memo-empty-hint">' + i18nText('今日暂无待办 · 接下来还有 ' + openFuture.length + ' 项') + '</div>'
            : '<div class="memo-empty-hint">' + i18nText('暂无待办，去「提醒」页记一件事吧') + '</div>'));

      return '<div class="hero">' +
        '<div class="hero-left">' +
          '<div class="hero-top">' +
            '<div class="hero-date">' +
              '<span class="unit">' + cnWeekday(now) + ' · 第 ' + week + ' 周</span>' +
              '<span class="num">' + (now.getMonth() + 1) + '.' + now.getDate() + '</span>' +
            '</div>' +
            this.weatherHTML() +
          '</div>' +
          '<div class="hero-meta">' +
            '<span>' + (list.length ? '今天 ' + list.length + ' 门 · ' + todaySections + ' 节'
              : (cancelled.length ? '今天的课都取消了' : '今天没有课')) + '</span>' +
            (holidayText ? '<span class="sep">·</span><span class="hero-holiday">' + holidayText + '</span>' : '') +
            (cancelled.length ? '<span class="sep">·</span><span>' + cancelled.length + ' 节临时取消</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="hero-right">' +
          card +
        '</div>' +
      '</div>' +
      examHTML +
      '<div class="section-head"><h2>今日课表</h2><span>' + (list.length ? todaySections + ' 节' : (cancelled.length ? '已取消' : '空')) + '</span></div>' +
      (rows ? '<div class="day-list">' + rows + '</div>' :
        '<div class="empty"><b>今天没有课</b><span>空白也是课表的一部分。要不要提前看看这周？</span>' +
        '<button class="btn btn-sm" data-act="nav" data-view="week" style="margin-top:6px">去看周视图</button></div>') +
      tasksHTML +
      (this.feat('tomorrow') && tomorrowList.length ? '<div class="section-head"><h2>明日预告</h2><span>' + cnWeekday(tomorrow) + '</span></div><div class="mini-strip">' + mini + '</div>' : '');
    },

  };

  global.SakuraUI = UI;
  /* 供拆分后的 ui-*.js 模块共享的顶层辅助变量与工具函数 */
  global.SakuraUIKit = {
    D, S, $, $$, esc, safeColor, contrastInk, pad2, rgbOf, toHsl, toHex, copyText, SETTINGS_PAGES, THEMES, PALETTE_PRESETS, CUSTOM_FONT_KEY, META_COLOR, THEME_BOOST, applyThemeBoost, DAY_SHORT, APP_VERSION, RELEASE_NOTES, ICON, sakuraMark, WEATHER_ICONS, weatherMeta, fmtSize, fmtGap, fmtCountdown, fmtMMDD, fmtTime, cnWeekday, isPhone, currentWeek, nowLineRatio, i18nText, download, openLink, EDU_PROTO_OPTIONS, eduProtoLabel, UI
  };
})(window);
