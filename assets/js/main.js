/* ============================================================================
 * main.js — 启动、提醒排程、PWA
 * ==========================================================================*/
(function () {
  'use strict';

  const UI = window.SakuraUI;
  const S = window.SakuraStore;
  const D = window.SakuraDomain;

  const notified = new Set();

  function tr(s) {
    const I = window.SakuraI18n;
    if (!I) return s;
    const lang = I.currentLang ? I.currentLang() : 'zh';
    if (lang === 'en') return I.translate(s);
    if (lang === 'zh-TW' && I.toTraditional) return I.toTraditional(s);
    return s;
  }

  function sendNotification(title, body, tag) {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body: body, tag: tag, silent: false, requireInteraction: false });
        return;
      } catch (e) { /* 有些浏览器要求 SW 才能弹 */ }
    }
    UI.toast(title + ' · ' + body);
  }

  /* 设置页「测试上课提醒」：临时生成一门 5 秒后开始的「测试课程」，到点按真实上课提醒的格式弹通知，不写进课表 */
  function scheduleTestReminder(delayMs) {
    const ms = Math.max(1000, Math.min(60000, Number(delayMs) || 5000));
    const at = Date.now() + ms;
    const d = new Date(at);
    const pad = n => String(n).padStart(2, '0');
    const hhmm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    const I = window.SakuraI18n;
    const tr = s => {
      if (!I) return s;
      const lang = I.currentLang ? I.currentLang() : 'zh';
      if (lang === 'en') return I.translate(s);
      if (lang === 'zh-TW' && I.toTraditional) return I.toTraditional(s);
      return s;
    };
    setTimeout(() => {
      sendNotification(tr('上课了'), tr('测试课程') + ' · ' + hhmm + ' · ' + tr('测试提醒'), 'sakura-test-' + at);
    }, ms);
  }
  window.addEventListener('sakura:test-reminder', ev => scheduleTestReminder(ev.detail && ev.detail.delayMs));

  function checkReminder() {
    if (window.SakuraNative && window.SakuraNative.available) return;
    if (!S.settings.reminder) return;
    const sem = S.activeSchedule();
    const courses = S.coursesOf(sem.id);
    const now = new Date();
    /* 连堂课合并成一段：只提醒一次，避免同一门课连弹好几条；dayOccurrences 会套用单日调课/停课 */
    const occ = D.dayOccurrences(sem, courses, now, S.overridesOf(sem.id));
    const list = D.mergeAdjacentSessions(occ.list);
    const mins = D.nowMinutes(now);
    const lead = Math.max(0, Number(S.settings.leadMinutes) || 0);
    const endOn = !!S.settings.endReminder;
    const endLead = Math.max(0, Number(S.settings.endLeadMinutes) || 0);
    const today = D.ymd(now);

    list.forEach(item => {
      if (item.startMin == null || item.endMin == null) return;
      const key = today + '|' + item.course.id + '|' + item.session.id;
      const inWindow = mins >= item.startMin - lead && mins <= item.startMin;
      if (inWindow && !notified.has('s|' + key)) {
        notified.add('s|' + key);
        const left = Math.max(0, item.startMin - mins);
        sendNotification(tr(left > 0 ? '还有 ' + left + ' 分钟上课' : '上课了'),
          item.course.name + ' · ' + item.start + ' · ' + tr(item.location || '地点未填'), 'sakura-start-' + key);
      }
      const endKey = 'e|' + key;
      const endAt = item.endMin + endLead;
      if (endOn && mins >= endAt && mins <= endAt + 1 && !notified.has(endKey)) {
        notified.add(endKey);
        sendNotification(tr('下课了'), item.course.name + ' · ' + item.end, 'sakura-end-' + key);
      }
    });

    // 超过 400 条只清理非今日的旧记录，保留今天的，避免重复提醒
    if (notified.size > 400) {
      notified.forEach(k => { if (k.indexOf(today) < 0) notified.delete(k); });
    }
  }

  function registerSW() {
    if (window.SakuraNative && window.SakuraNative.available) return;
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register('sw.js').catch(() => { /* 离线缓存失败不影响使用 */ });
  }

  /* 开局阶段状态栏：进入加载页顶色（随主题）↔ 主题色（主界面）。on=true 置为加载页顶色，on=false 还原主题色 */
  function setSplashBars(on) {
    try {
      if (on) {
        const sp = window.__sakuraSplash || { theme: 'sakura', top: '#FFFFFF' };
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', sp.top);
        if (window.AndroidSakura && window.AndroidSakura.setBars) {
          window.AndroidSakura.setBars(sp.top, sp.theme !== 'night');
        }
      } else {
        UI.applyTheme(S.settings.theme);
      }
    } catch (e) { /* 状态栏调整失败不影响启动 */ }
  }

  function boot() {
    try {
      UI.boot();
    } catch (err) {
      console.error('[sakura] 启动失败', err);
      const app = document.getElementById('app');
      if (app) {
        const msg = String(err && err.message || err).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        app.innerHTML = '<div style="padding:60px 24px;text-align:center;font-family:system-ui">' +
          '<div style="font-size:15px;margin-bottom:8px">课表没排出来</div>' +
          '<div style="font-size:12px;color:#8B9BA3;line-height:1.7">' + msg + '</div>' +
          '<div style="font-size:12px;color:#8B9BA3;margin-top:12px">刷新一下试试；如果一直这样，把这段信息告诉开发者。</div></div>';
      }
      return;
    }

    setInterval(() => { if (!document.hidden) UI.tick(); }, 1000);
    setInterval(checkReminder, 20000);
    setTimeout(checkReminder, 1500);
    registerSW();

    /* 启动图：保持状态栏与主题色一致直接淡出，不再闪纯白状态栏 */
    const splash = document.getElementById('splash');
    if (splash) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        setTimeout(() => {
          splash.classList.add('is-hide');
          setTimeout(() => {
            if (splash.parentNode) splash.parentNode.removeChild(splash);
            setSplashBars(false);
          }, 560);
        }, 220);
      }));
    }

    if (window.SakuraNative && window.SakuraNative.available) {
      const native = window.SakuraNative;
      if (!S.settings.reminderInitialized) {
        S.updateSettings({ reminder: true, reminderInitialized: true });
      }
      /* 通知授权由 UI 的权限引导框统一触发（基于实时授权状态，避免双弹窗），这里只同步闹钟 */
      native.syncAlarms();
      let syncTimer = null;
      window.addEventListener('sakura:store', () => {
        if (window.SakuraI18n) window.SakuraI18n.setLang();
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => native.syncAlarms(), 500);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
