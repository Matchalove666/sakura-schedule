/* 模拟 Android 壳，在桌面浏览器里验证原生桥的 JS 侧 */
window.__nativeCalls = {
  alarms: null,
  calendar: null,
  notifications: 0,
  calendarReq: 0,
  exact: 0,
  files: [],
  toast: ''
};

window.AndroidSakura = {
  status() {
    return JSON.stringify({ native: true, notifications: true, exact: true, calendar: true });
  },
  syncAlarms(json) {
    window.__nativeCalls.alarms = JSON.parse(json || '[]');
  },
  syncCalendar(json) {
    window.__nativeCalls.calendar = JSON.parse(json || '[]');
    const count = window.__nativeCalls.calendar.length;
    setTimeout(() => {
      if (window.sakuraNative) {
        window.sakuraNative.onCalendarResult(JSON.stringify({
          ok: true,
          count,
          message: '已写入 ' + count + ' 个课表事件（模拟）'
        }));
      }
    }, 30);
  },
  requestNotifications() { window.__nativeCalls.notifications++; },
  requestCalendar() { window.__nativeCalls.calendarReq++; },
  openExactAlarmSettings() { window.__nativeCalls.exact++; },
  openCalendarApp() {},
  saveFile(filename, mime, text) {
    window.__nativeCalls.files.push({ filename, mime, size: String(text || '').length });
  },
  toast(msg) { window.__nativeCalls.toast = msg; }
};
