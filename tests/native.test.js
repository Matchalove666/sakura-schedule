/* native.test.js — Android 桥 JS 侧：测试上课提醒（临时「测试课程」闹钟）回归测试
   Node 直跑：node tests/native.test.js */
const assert = require('node:assert/strict');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

/* 在 Node 里搭一个最小的 window + AndroidSakura 桥，让 native.js 以为自己在 WebView 里 */
global.window = global;
const D = require('../assets/js/domain.js');
global.SakuraI18n = null;

const store = {
  settings: {
    reminder: true, leadMinutes: 10, endReminder: false, endLeadMinutes: 0,
    notifyVibrate: true, notifyPersistent: false, dailyDigest: false
  },
  activeSchedule() {
    return { id: 'sch-test', name: '测试课表', startDate: D.ymd(new Date()), totalWeeks: 18, sections: D.DEFAULT_SECTIONS };
  },
  coursesOf() { return []; },
  overridesOf() { return []; }
};
global.SakuraStore = store;

let synced = null;
let exactOpened = 0;
let batteryAsked = 0;
let appSettingsOpened = 0;
let fullScreenOpened = 0;
let ocrCalls = [];
let ocrReply = null;
global.AndroidSakura = {
  status() { return JSON.stringify({ native: true, notifications: true, exact: false, calendar: true, alarms: 0, batteryFree: false, fullScreen: false }); },
  syncAlarms(json) { synced = JSON.parse(json || '[]'); },
  openExactAlarmSettings() { exactOpened++; },
  requestIgnoreBattery() { batteryAsked++; },
  openAppSettings() { appSettingsOpened++; },
  openFullScreenSettings() { fullScreenOpened++; },
  ocrImage(id, dataUrl) {
    ocrCalls.push({ id, dataUrl });
    if (ocrReply) { const fn = ocrReply; ocrReply = null; fn(id, dataUrl); }
  }
};

require('../assets/js/native.js');
const N = global.SakuraNative;

console.log('\n测试上课提醒（原生闹钟链路）');

t('testClassReminder 生成 5 秒后到点的「测试课程」上课闹钟', () => {
  synced = null;
  const t0 = Date.now();
  const ok = N.testClassReminder(5000);
  const t1 = Date.now();
  assert.equal(ok, true);
  assert.ok(Array.isArray(synced) && synced.length === 1, '应同步 1 条闹钟，实际 ' + (synced && synced.length));
  const a = synced[0];
  assert.equal(a.title, '测试课程');
  assert.equal(a.head, '上课了');
  assert.equal(a.lead, 0, 'lead 为 0：到点即响');
  assert.ok(a.at >= t0 + 5000 && a.at <= t1 + 5000, 'at 应在点击后 5 秒左右，实际 ' + (a.at - t0) + 'ms');
  assert.ok(/^\d{2}:\d{2} · 测试提醒$/.test(a.body), 'body 应含时间与「测试提醒」：' + a.body);
  assert.ok(String(a.id).indexOf('test|') === 0, 'id 应带 test| 前缀：' + a.id);
  assert.equal(a.date, D.ymd(new Date(a.at)));
  assert.equal(a.persistent, false);
  assert.equal(a.vibrate, true);
});

t('测试闹钟进入 alarmList，且不修改课表 / 设置数据', () => {
  const before = JSON.stringify(store.settings);
  const list = N.alarmList();
  assert.equal(list.length, 1);
  assert.ok(String(list[0].id).indexOf('test|') === 0);
  assert.equal(JSON.stringify(store.settings), before, '测试不应改动 settings');
  assert.equal(store.coursesOf().length, 0, '测试课程不进课表');
});

t('「开启提醒」关着时测试闹钟仍能排上', () => {
  store.settings.reminder = false;
  const list = N.alarmList();
  assert.equal(list.length, 1);
  assert.equal(list[0].title, '测试课程');
  store.settings.reminder = true;
});

t('过期后的测试闹钟不再进入 alarmList', () => {
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 10 * 60 * 1000;
    const list = N.alarmList();
    assert.equal(list.filter(a => String(a.id).indexOf('test|') === 0).length, 0);
  } finally {
    Date.now = realNow;
  }
});

console.log('\n精确闹钟（Android 12+「闹钟和提醒」）');

t('status 透传精确闹钟状态', () => {
  const st = N.status();
  assert.equal(st.exact, false);
});

t('openExactAlarmSettings 透传到原生设置页', () => {
  const before = exactOpened;
  N.openExactAlarmSettings();
  assert.equal(exactOpened, before + 1);
});

console.log('\n后台运行引导（自启动 / 电池优化）');

t('requestIgnoreBattery 透传到系统「忽略电池优化」确认框', () => {
  const before = batteryAsked;
  N.requestIgnoreBattery();
  assert.equal(batteryAsked, before + 1);
});

t('openAppSettings 透传到应用信息页', () => {
  const before = appSettingsOpened;
  N.openAppSettings();
  assert.equal(appSettingsOpened, before + 1);
});

t('status 透传原生已存闹钟条数与电池优化状态', () => {
  const st = N.status();
  assert.equal(st.alarms, 0);
  assert.equal(st.batteryFree, false);
});

async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

(async () => {
  console.log('\n离线 OCR（ML Kit 中文文字识别桥）');

  await ta('ocrAvailable 在桥提供 ocrImage 时返回 true', () => {
    assert.equal(N.ocrAvailable(), true);
  });

  await ta('ocrImage 把 dataUrl 交给桥，并解析 onOcrResult 回传的文字行与坐标', async () => {
    ocrCalls = [];
    ocrReply = id => {
      setTimeout(() => global.sakuraNative.onOcrResult(JSON.stringify({
        id, ok: true, width: 1080, height: 880,
        lines: [{ t: '星期一', x: 173, y: 87, w: 50, h: 17 }, { t: '高等数学A', x: 140, y: 148, w: 88, h: 18 }]
      })), 5);
    };
    const r = await N.ocrImage('data:image/jpeg;base64,AAAA');
    assert.equal(ocrCalls.length, 1);
    assert.equal(ocrCalls[0].dataUrl, 'data:image/jpeg;base64,AAAA');
    assert.ok(/^ocr\d+$/.test(ocrCalls[0].id), '请求 id 应为 ocrN：' + ocrCalls[0].id);
    assert.equal(r.width, 1080);
    assert.equal(r.height, 880);
    assert.equal(r.lines.length, 2);
    assert.equal(r.lines[1].t, '高等数学A');
    assert.equal(r.lines[1].x, 140);
  });

  await ta('onOcrResult 报错时 reject 桥返回的错误信息', async () => {
    ocrReply = id => setTimeout(() => global.sakuraNative.onOcrResult({ id, ok: false, error: '图片读不出来' }), 5);
    await assert.rejects(() => N.ocrImage('data:image/png;base64,BBBB'), /图片读不出来/);
  });

  await ta('onOcrResult 忽略未知 id 与坏 JSON，不会影响其他请求', async () => {
    ocrReply = id => setTimeout(() => {
      global.sakuraNative.onOcrResult('{bad json');
      global.sakuraNative.onOcrResult(JSON.stringify({ id: 'ocr-nope', ok: true, lines: [] }));
      global.sakuraNative.onOcrResult(JSON.stringify({ id, ok: true, width: 10, height: 10, lines: [] }));
    }, 5);
    const r = await N.ocrImage('data:image/png;base64,CCCC');
    assert.equal(r.width, 10);
    assert.equal(r.lines.length, 0);
  });

  await ta('没有原生 OCR 桥时 ocrImage 明确拒绝', async () => {
    const saved = global.AndroidSakura;
    const savedNative = global.SakuraNative;
    delete require.cache[require.resolve('../assets/js/native.js')];
    global.AndroidSakura = {};
    require('../assets/js/native.js');
    assert.equal(global.SakuraNative.ocrAvailable(), false);
    await assert.rejects(() => global.SakuraNative.ocrImage('data:image/png;base64,DDDD'), /不支持离线图片识别/);
    global.AndroidSakura = saved;
    global.SakuraNative = savedNative;
    delete require.cache[require.resolve('../assets/js/native.js')];
    require('../assets/js/native.js');
  });

  console.log('\n应用内更新多源下载桥');

  await ta('downloadUpdate 优先调用 downloadUpdateMulti 并传入 JSON 镜像列表', async () => {
    let multiCall = null, singleCall = null, cancelCount = 0;
    const saved = global.AndroidSakura;
    const savedNative = global.SakuraNative;
    delete require.cache[require.resolve('../assets/js/native.js')];
    global.AndroidSakura = {
      downloadUpdateMulti(json, name) { multiCall = { list: JSON.parse(json), name }; },
      downloadUpdate(url, name) { singleCall = { url, name }; },
      cancelUpdateDownload() { cancelCount++; }
    };
    require('../assets/js/native.js');
    const mirrors = [{ name: 'GitCode 国内源', url: 'https://gitcode.com/a.apk' }, { name: 'GitHub 直连', url: 'https://github.com/a.apk' }];
    global.SakuraNative.downloadUpdate('https://github.com/a.apk', 'app.apk', mirrors);
    assert.equal(singleCall, null);
    assert.deepEqual(multiCall, { list: mirrors, name: 'app.apk' });
    global.SakuraNative.cancelUpdateDownload();
    assert.equal(cancelCount, 1);
    global.AndroidSakura = saved;
    global.SakuraNative = savedNative;
    delete require.cache[require.resolve('../assets/js/native.js')];
    require('../assets/js/native.js');
  });

  await ta('旧原生桥缺少 downloadUpdateMulti 时回退调用单源 downloadUpdate', async () => {
    let singleCall = null;
    const saved = global.AndroidSakura;
    const savedNative = global.SakuraNative;
    delete require.cache[require.resolve('../assets/js/native.js')];
    global.AndroidSakura = {
      downloadUpdate(url, name) { singleCall = { url, name }; }
    };
    require('../assets/js/native.js');
    global.SakuraNative.downloadUpdate('https://github.com/a.apk', 'app.apk', [{ name: 'm', url: 'https://x/a.apk' }]);
    assert.deepEqual(singleCall, { url: 'https://github.com/a.apk', name: 'app.apk' });
    global.AndroidSakura = saved;
    global.SakuraNative = savedNative;
    delete require.cache[require.resolve('../assets/js/native.js')];
    require('../assets/js/native.js');
  });

  await ta('onUpdateProgress 透传 speed 与 source 并兼容旧双参数调用', async () => {
    const events = [];
    const savedDispatch = global.dispatchEvent;
    const savedCE = global.CustomEvent;
    global.CustomEvent = function (type, init) { this.type = type; this.detail = init && init.detail; };
    global.dispatchEvent = ev => events.push(ev);
    try {
      global.sakuraNative.onUpdateProgress(1024, 2048, 51200, 'GitCode 国内源');
      global.sakuraNative.onUpdateProgress(512, 1024);
    } finally {
      global.dispatchEvent = savedDispatch;
      global.CustomEvent = savedCE;
    }
    assert.deepEqual(events[0].detail, { downloaded: 1024, total: 2048, speed: 51200, source: 'GitCode 国内源' });
    assert.deepEqual(events[1].detail, { downloaded: 512, total: 1024, speed: 0, source: '' });
  });

  console.log('\n上课提醒防重复与早报连堂合并');

  await ta('lead=5 或未开常驻通知时不再重复排 |island 5 分钟提醒；早报合并连堂课', async () => {
    const origCourses = store.coursesOf;
    const origLead = store.settings.leadMinutes;
    const origPers = store.settings.notifyPersistent;
    const origDigest = store.settings.dailyDigest;
    const origDigestTime = store.settings.dailyDigestTime;
    const tomorrow = D.addDays(new Date(), 1);
    const wd = ((tomorrow.getDay() + 6) % 7) + 1;
    store.coursesOf = () => [{
      id: 'c-dup', name: '高等数学', teacher: '张明', location: '一教101',
      sessions: [
        { id: 's-1', day: wd, start: 1, end: 2, weeks: [1, 2, 3, 4], location: '一教101' },
        { id: 's-2', day: wd, start: 3, end: 4, weeks: [1, 2, 3, 4], location: '一教101' }
      ]
    }];
    try {
      store.settings.leadMinutes = 5;
      store.settings.notifyPersistent = true;
      store.settings.dailyDigest = true;
      store.settings.dailyDigestTime = '07:00';
      const list5 = global.SakuraNative.alarmList();
      assert.equal(list5.filter(a => String(a.id).endsWith('|island')).length, 0, 'lead=5 不应再额外排 |island');
      const dig = list5.find(a => String(a.id).indexOf('digest|') === 0);
      assert.ok(dig && dig.head === '今日 1 节课', '连堂课在早报里应合并成 1 节：' + (dig && dig.head));

      store.settings.leadMinutes = 10;
      store.settings.notifyPersistent = false;
      const list10NoPers = global.SakuraNative.alarmList();
      assert.equal(list10NoPers.filter(a => String(a.id).endsWith('|island')).length, 0, '未开常驻通知不排 |island');

      store.settings.notifyPersistent = true;
      const list10Pers = global.SakuraNative.alarmList();
      assert.ok(list10Pers.some(a => String(a.id).endsWith('|island')), '开启常驻通知且 lead!=5 时正常排 |island');
    } finally {
      store.coursesOf = origCourses;
      store.settings.leadMinutes = origLead;
      store.settings.notifyPersistent = origPers;
      store.settings.dailyDigest = origDigest;
      store.settings.dailyDigestTime = origDigestTime;
    }
  });

  await t('上课自动静音排 |mute_on 与 |mute_off，考试排提前 60 分钟闹钟', () => {
    const origCourses = store.coursesOf;
    const origMute = store.settings.autoMuteInClass;
    const tomorrow = D.addDays(new Date(), 1);
    const wd = ((tomorrow.getDay() + 6) % 7) + 1;
    const examDate = D.ymd(D.addDays(new Date(), 3));
    store.coursesOf = () => [{
      id: 'c-ex', name: '线性代数', teacher: '王老师', location: '一教202',
      exam: { date: examDate, start: '09:00', end: '11:00', room: '教A-101', seat: '12' },
      sessions: [{ id: 's-m', day: wd, start: 1, end: 2, weeks: [1, 2, 3, 4], location: '一教202' }]
    }];
    try {
      store.settings.autoMuteInClass = true;
      const list = global.SakuraNative.alarmList();
      assert.ok(list.some(a => String(a.id).endsWith('|mute_on')), '应排上课静音 |mute_on');
      assert.ok(list.some(a => String(a.id).endsWith('|mute_off')), '应排下课恢复 |mute_off');
      const exAlarm = list.find(a => String(a.id).indexOf('exam|c-ex|') === 0);
      assert.ok(exAlarm && exAlarm.lead === 60 && exAlarm.title.indexOf('考试') >= 0, '应排考试前 60 分钟提醒');
    } finally {
      store.coursesOf = origCourses;
      store.settings.autoMuteInClass = origMute;
    }
  });

  await t('关闭弹窗提醒时，单独开启上课自动静音仍能排 |mute_on 与 |mute_off', () => {
    const origCourses = store.coursesOf;
    const origRemind = store.settings.reminder;
    const origMute = store.settings.autoMuteInClass;
    const tomorrow = D.addDays(new Date(), 1);
    const wd = ((tomorrow.getDay() + 6) % 7) + 1;
    store.coursesOf = () => [{
      id: 'c-m-only', name: '大学英语', teacher: '李老师', location: '外语楼101',
      sessions: [{ id: 's-mo', day: wd, start: 1, end: 2, weeks: [1, 2, 3, 4], location: '外语楼101' }]
    }];
    try {
      store.settings.reminder = false;
      store.settings.autoMuteInClass = true;
      const list = global.SakuraNative.alarmList();
      assert.ok(list.some(a => String(a.id).endsWith('|mute_on')), '仅开自动静音也应排 |mute_on');
      assert.ok(list.some(a => String(a.id).endsWith('|mute_off')), '仅开自动静音也应排 |mute_off');
      assert.equal(list.filter(a => !String(a.id).endsWith('|mute_on') && !String(a.id).endsWith('|mute_off')).length, 0, '不应排普通提醒');
    } finally {
      store.coursesOf = origCourses;
      store.settings.reminder = origRemind;
      store.settings.autoMuteInClass = origMute;
    }
  });

  await t('上课进行中刷新闹钟仍保留 |mute_off 与非持久 |end，避免一直卡在勿扰模式', () => {
    const origCourses = store.coursesOf;
    const origActive = store.activeSchedule;
    const origRemind = store.settings.reminder;
    const origMute = store.settings.autoMuteInClass;
    const origEnd = store.settings.endReminder;
    const origPersist = store.settings.notifyPersistent;
    const now = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    const mins = now.getHours() * 60 + now.getMinutes();
    if (mins >= 20 && mins <= 23 * 60 + 20) {
      const sMin = mins - 15, eMin = mins + 25;
      const hm = m => pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
      const wd = ((now.getDay() + 6) % 7) + 1;
      const baseSem = origActive();
      const curW = D.weekOf(baseSem, now);
      store.activeSchedule = () => ({ ...baseSem, sections: [{ no: 1, start: hm(sMin), end: hm(eMin) }] });
      store.coursesOf = () => [{
        id: 'c-ongoing', name: '正在上的课', teacher: '', location: '教201',
        sessions: [{ id: 's-ongoing', day: wd, start: 1, end: 1, weeks: [curW], location: '教201' }]
      }];
      try {
        store.settings.reminder = true;
        store.settings.autoMuteInClass = true;
        store.settings.endReminder = true;
        store.settings.notifyPersistent = true;
        const list = global.SakuraNative.alarmList();
        const muteOff = list.find(a => a.id.endsWith('|mute_off') && a.course === 'c-ongoing');
        const endAl = list.find(a => a.id.endsWith('|end') && a.course === 'c-ongoing');
        assert.ok(muteOff, '正在进行的课必须保留 |mute_off 闹钟以恢复勿扰');
        assert.ok(endAl, '正在进行的课必须保留 |end 下课提醒');
        assert.equal(endAl.persistent, false, '下课通知不应为不可滑掉的常驻通知');
      } finally {
        store.coursesOf = origCourses;
        store.activeSchedule = origActive;
        store.settings.reminder = origRemind;
        store.settings.autoMuteInClass = origMute;
        store.settings.endReminder = origEnd;
        store.settings.notifyPersistent = origPersist;
      }
    }
  });

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败\n');
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('未捕获错误', e);
  process.exit(1);
});
