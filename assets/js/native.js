/* ============================================================================
 * native.js — 与 Android 壳通信（只在 APK 里生效）
 * 职责：把未来 30 天的「课程发生」交给原生闹钟；把 8 周的课表写进系统日历
 * ==========================================================================*/
(function (global) {
  'use strict';

  const D = global.TideDomain;
  const S = global.TideStore;
  const bridge = global.AndroidTide || null;
  const available = !!bridge;
  let pendingCalendar = false;

  function parse(text, fallback) {
    try { return JSON.parse(text); } catch (e) { return fallback; }
  }

  function status() {
    if (!bridge) return { native: false, notifications: false, exact: false, calendar: false };
    return parse(bridge.status(), { native: true, notifications: false, exact: false, calendar: false });
  }

  function dayStart(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function currentContext() {
    const sem = S.activeSchedule();
    return {
      sem,
      courses: S.coursesOf(sem.id),
      overrides: S.overridesOf(sem.id)
    };
  }

  /** 未来 60 天，按分钟拉起闹钟。最多 200 条，避免系统限制 */
  function alarmList() {
    if (!S.settings.reminder) return [];
    const ctx = currentContext();
    const from = dayStart(new Date());
    const to = D.addDays(from, 60);
    const lead = Math.max(0, Number(S.settings.leadMinutes) || 0);
    const endOn = !!S.settings.endReminder;
    const endLead = Math.max(0, Number(S.settings.endLeadMinutes) || 0);
    const tr = s => (global.TideI18n ? global.TideI18n.translate(s) : s);
    const vibrate = !!S.settings.notifyVibrate;
    const persistent = !!S.settings.notifyPersistent;
    const list = [];
    D.occurrencesBetween(ctx.sem, ctx.courses, from, to, ctx.overrides)
      .filter(o => o.start && o.end && new Date(o.dateStr + 'T' + o.start).getTime() > Date.now())
      .forEach(o => {
        list.push({
          id: o.session.id + '|' + o.dateStr,
          at: new Date(o.dateStr + 'T' + o.start).getTime(),
          head: tr(lead > 0 ? '还有 ' + lead + ' 分钟上课' : '上课了'),
          title: o.course.name,
          body: o.start + ' · ' + tr(o.location || '地点未填') + (o.moved ? ' · ' + tr('临时调整') : ''),
          location: o.location || '',
          lead,
          vibrate,
          persistent
        });
        if (endOn) {
          list.push({
            id: o.session.id + '|' + o.dateStr + '|end',
            at: new Date(o.dateStr + 'T' + o.end).getTime() + endLead * 60000,
            head: tr('下课了'),
            title: o.course.name + ' · ' + tr('下课'),
            body: o.end + ' ' + tr('下课') + (o.location ? ' · ' + tr(o.location) : ''),
            location: o.location || '',
            lead: 0,
            vibrate,
            persistent
          });
        }
      });
    return list.sort((a, b) => a.at - b.at).slice(0, 200);
  }

  function syncAlarms() {
    if (!bridge) return;
    try { bridge.syncAlarms(JSON.stringify(alarmList())); } catch (e) { console.warn('[tide] 闹钟同步失败', e); }
  }

  /** 未来 8 周，写进系统日历 */
  function calendarList() {
    const ctx = currentContext();
    const from = dayStart(new Date());
    const to = D.addDays(from, 56);
    const tr = s => (global.TideI18n ? global.TideI18n.translate(s) : s);
    return D.occurrencesBetween(ctx.sem, ctx.courses, from, to, ctx.overrides)
      .filter(o => o.start && o.end && new Date(o.dateStr + 'T' + o.start).getTime() > Date.now())
      .slice(0, 260)
      .map(o => ({
        start: new Date(o.dateStr + 'T' + o.start).getTime(),
        end: new Date(o.dateStr + 'T' + o.end).getTime(),
        title: o.course.name,
        location: o.location || '',
        description: ['[tide]', o.teacher, o.moved ? tr('临时调整') : '', o.override && o.override.note ? o.override.note : '']
          .filter(Boolean).join(' · ')
      }));
  }

  function syncCalendar() {
    if (!bridge) return { ok: false, message: '不在手机 App 里' };
    const st = status();
    if (!st.calendar) {
      pendingCalendar = true;
      bridge.requestCalendar();
      return { ok: true, message: '正在申请日历权限…' };
    }
    bridge.syncCalendar(JSON.stringify(calendarList()));
    return { ok: true, message: '正在写入系统日历…' };
  }

  const api = {
    available,
    status,
    syncAlarms,
    syncCalendar,
    requestNotifications() { if (bridge) bridge.requestNotifications(); },
    requestCalendar() { if (bridge) bridge.requestCalendar(); },
    openExactAlarmSettings() { if (bridge) bridge.openExactAlarmSettings(); },
    openNotificationSettings() { if (bridge) bridge.openNotificationSettings(); },
    openCalendarApp() { if (bridge) bridge.openCalendarApp(); },
    saveFile(filename, mime, text) {
      if (bridge) bridge.saveFile(filename, String(mime || 'text/plain').split(';')[0], text);
    },
    toast(msg) { if (bridge) bridge.toast(String(msg || '')); }
  };

  global.TideNative = api;

  /** 由 Android 壳调用 */
  global.tideNative = {
    onResume() {
      syncAlarms();
      global.dispatchEvent(new Event('tide:resume'));
    },
    onPermission(name, granted) {
      if (name === 'calendar' && granted && pendingCalendar) {
        pendingCalendar = false;
        syncCalendar();
      }
      global.dispatchEvent(new CustomEvent('tide:permission', { detail: { name, granted } }));
    },
    onCalendarResult(payload) {
      const data = typeof payload === 'string' ? parse(payload, { ok: false, message: '返回内容看不懂' }) : payload;
      global.dispatchEvent(new CustomEvent('tide:calendar', { detail: data }));
    }
  };
})(window);
