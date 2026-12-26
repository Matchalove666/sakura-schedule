/* ============================================================================
 * holidays.js — 法定节假日 / 调休数据与查询（纯数据层，不碰 DOM）
 * 数据来源：国务院办公厅《关于2026年部分节假日安排的通知》（2025-11-04 发布）。
 * 每年更新一次：把新一年的安排追加到 HOLIDAYS / MAKEUP 即可。
 * 暴露 global.SakuraHolidays
 * ==========================================================================*/
(function (global) {
  'use strict';

  /* 放假区间（含首尾），ISO 字符串可直接按字典序比较 */
  const HOLIDAYS = [
    { name: '元旦', from: '2026-01-01', to: '2026-01-03' },
    { name: '春节', from: '2026-02-15', to: '2026-02-23' },
    { name: '清明节', from: '2026-04-04', to: '2026-04-06' },
    { name: '劳动节', from: '2026-05-01', to: '2026-05-05' },
    { name: '端午节', from: '2026-06-19', to: '2026-06-21' },
    { name: '中秋节', from: '2026-09-25', to: '2026-09-27' },
    { name: '国庆节', from: '2026-10-01', to: '2026-10-07' }
  ];

  /* 调休上班日：周末补班 */
  const MAKEUP = {
    '2026-01-04': '元旦调休',
    '2026-02-14': '春节调休',
    '2026-02-28': '春节调休',
    '2026-05-09': '劳动节调休',
    '2026-09-20': '国庆调休',
    '2026-10-10': '国庆调休'
  };

  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /** 某天是否法定节假日；是则返回节日名，否则 null */
  function holidayOf(date) {
    const key = ymd(date);
    if (!key) return null;
    for (let i = 0; i < HOLIDAYS.length; i++) {
      const h = HOLIDAYS[i];
      if (key >= h.from && key <= h.to) return h.name;
    }
    return null;
  }

  /** 某天是否调休上班日；是则返回说明文案，否则 null */
  function makeupOf(date) {
    return MAKEUP[ymd(date)] || null;
  }

  /** 从某天起（含当天）最近的一个节假日，返回 { name, from, to } 或 null */
  function nextHoliday(date) {
    const key = ymd(date);
    for (let i = 0; i < HOLIDAYS.length; i++) {
      if (HOLIDAYS[i].to >= key) return HOLIDAYS[i];
    }
    return null;
  }

  /** 给定一周的 7 个 Date，返回其中出现的节日名列表（去重） */
  function holidaysInWeek(weekDates) {
    const names = [];
    (weekDates || []).forEach(d => {
      const n = holidayOf(d);
      if (n && names.indexOf(n) < 0) names.push(n);
    });
    return names;
  }

  const api = {
    HOLIDAYS, MAKEUP, ymd, holidayOf, makeupOf, nextHoliday, holidaysInWeek
  };
  global.SakuraHolidays = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
