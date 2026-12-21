/* i18n.test.js — 中英切换缺词条检测回归测试（Node 直跑：node tests/i18n.test.js） */
const assert = require('node:assert/strict');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

const I18n = require('../assets/js/i18n.js');

console.log('\n翻译');
t('已知词条可翻译', () => {
  assert.equal(I18n.translate('周一'), 'Mon');
  assert.equal(I18n.translate('樱花课程表'), 'Sakura Schedule');
});
t('未收录词条保持原文并进入缺失集合', () => {
  I18n.beginCollect();
  const raw = '这是一条尚未收录的界面文案';
  assert.equal(I18n.translate(raw), raw);
  assert.ok(I18n.missingKeys().includes(raw));
});
t('纯英文/空白不计入缺失', () => {
  I18n.beginCollect();
  I18n.translate('Hello');
  I18n.translate('');
  assert.equal(I18n.missingKeys().length, 0);
});

console.log('\n繁体转换');
t('简繁单字转换', () => {
  assert.equal(I18n.toTraditional('课程表'), '課程表');
  assert.equal(I18n.toTraditional('数据与备份'), '數據與備份');
  assert.equal(I18n.toTraditional('本周节奏'), '本週節奏');
});
t('多字短语优先处理歧义', () => {
  assert.equal(I18n.toTraditional('这里'), '這裡');
  assert.equal(I18n.toTraditional('以后'), '以後');
  assert.equal(I18n.toTraditional('本周'), '本週');
});
t('英文与数字原样保留', () => {
  assert.equal(I18n.toTraditional('Week 1 / 18'), 'Week 1 / 18');
  assert.equal(I18n.toTraditional(''), '');
});

console.log('\n系统语言检测');
t('简中/繁中/英文判定', () => {
  const setNav = lang => Object.defineProperty(globalThis, 'navigator', {
    value: { language: lang, languages: [lang] }, configurable: true, writable: true
  });
  setNav('zh-CN'); assert.equal(I18n.detectSystemLang(), 'zh');
  setNav('zh-TW'); assert.equal(I18n.detectSystemLang(), 'zh-TW');
  setNav('zh-Hant-HK'); assert.equal(I18n.detectSystemLang(), 'zh-TW');
  setNav('en-US'); assert.equal(I18n.detectSystemLang(), 'en');
});

console.log('\n动态提示与弹窗文案');
t('操作提示 / 确认弹窗 / 新建课表 / AI 助手 等常用文案有英文', () => {
  const keys = ['新建课表', '建立课表', '发送', '用备份覆盖本地数据？', '删除课表', '正在同步…', '今天收工',
    '回看', '未来', '聊天改课表 · 改动需确认', '版本检测不可用', '反馈问题',
    '修好更新弹窗「更新内容」一条更新被拆成多条的问题。'];
  for (const k of keys) assert.notEqual(I18n.translate(k), k, k);
});
t('带变量的句式按模式翻译', () => {
  assert.equal(I18n.translate('明天 2 节 · 第一节 19:00'), 'Tomorrow: 2 periods · first 19:00');
  assert.equal(I18n.translate('发现新版本 v1.24.2'), 'New version v1.24.2');
  assert.equal(I18n.translate('删除「数据结构」？'), 'Delete "数据结构"?');
  assert.equal(I18n.translate('已写入 3 门课，去周视图看看。'), 'Wrote 3 courses — check the week view.');
});
t('周次总结 / 时间段 / 数据大小 / 主色等动态文案有英文', () => {
  assert.equal(I18n.translate('1、2 周'), 'Weeks 1, 2');
  assert.equal(I18n.translate('1–3、7 周'), 'Weeks 1–3, 7');
  assert.equal(I18n.translate('1–16 周 · 单周'), 'Weeks 1–16 · odd weeks');
  assert.equal(I18n.translate('1–16 周 · 双周'), 'Weeks 1–16 · even weeks');
  assert.equal(I18n.translate('1 周'), '1 wk');
  assert.equal(I18n.translate('18 周'), '18 wks');
  assert.equal(I18n.translate('未设置周次'), 'No weeks set');
  assert.equal(I18n.translate('1 个时间段 · 1、2 周'), '1 slot · Weeks 1, 2');
  assert.equal(I18n.translate('2 个时间段 · 全学期'), '2 slots · all weeks');
  assert.equal(I18n.translate('约 3 KB'), 'About 3 KB');
  assert.equal(I18n.translate('主色 H 120°'), 'Primary color H 120°');
  assert.equal(I18n.translate('课程表'), 'Timetable');
  assert.equal(I18n.translate('测试中…'), 'Testing…');
  assert.equal(I18n.translate('连接成功'), 'Connected');
});
t('教务系统导入文案有英文', () => {
  assert.notEqual(I18n.translate('从教务系统导入'), '从教务系统导入');
  assert.notEqual(I18n.translate('打开教务系统登录'), '打开教务系统登录');
  assert.notEqual(I18n.translate('已识别为'), '已识别为');
  assert.equal(I18n.translate('教务系统读取到 2 门课、3 个时间段。'), 'Read 2 courses and 3 slots from the school system.');
  assert.equal(I18n.translate('按教务系统作息（3 节 · 08:00–10:45）'), 'School timetable periods (3 periods · 08:00–10:45)');
  assert.equal(I18n.translate('读取到 1 门课'), 'Read 1 course');
  assert.equal(I18n.translate('读取到 2 门课和逐节作息'), 'Read 2 courses and period times');
});
t('导出格式文案有英文', () => {
  assert.notEqual(I18n.translate('导出 XLS'), '导出 XLS');
  assert.notEqual(I18n.translate('XLS 导出了，Excel / WPS 直接打开'), 'XLS 导出了，Excel / WPS 直接打开');
  assert.notEqual(I18n.translate('CSV / XLS 给 Excel，ICS 给系统日历，JSON 用来完整备份。'),
    'CSV / XLS 给 Excel，ICS 给系统日历，JSON 用来完整备份。');
});

t('英文单复数与新增词条', () => {
  assert.equal(I18n.translate('1 节课'), '1 period');
  assert.equal(I18n.translate('13 节课'), '13 periods');
  assert.equal(I18n.translate('1 节'), '1 period');
  assert.equal(I18n.translate('1 节临时取消'), '1 class cancelled');
  assert.equal(I18n.translate('2 节临时取消'), '2 classes cancelled');
  assert.equal(I18n.translate('1 门'), '1 course');
  assert.equal(I18n.translate('1 周'), '1 wk');
  assert.equal(I18n.translate('1 处临时调整'), '1 change');
  assert.equal(I18n.translate('系统密钥库加密保存，不进备份'), 'Stored in the system keystore; not included in backups');
});

t('导入配置流程与主题进入页文案有英文', () => {
  for (const k of ['新课表设置', '智能调整', '精细调整', '确认智能调整', '修改周数和起始开学日', '每节课时长',
    '课间时长', '全部准确', '确认准确', '已确认', '下一步', '上一步', '完成', '稍后设置', 'CSV 导入课表',
    '每节时长需在 1–180 分钟之间', '按当前设置排不出课节，请检查三个板块的起止时间和每节时长']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
  assert.equal(I18n.translate('共 12 节'), '12 periods');
  assert.equal(I18n.translate('已确认 3 / 12 节'), 'Confirmed 3 / 12 periods');
  assert.equal(I18n.translate('第 5 节'), 'P5');
  assert.equal(I18n.translate('导入课表一律新建课表并进入配置流程（命名、周数、智能调整或精细调整上课时间）；每个主题都有了配套的进入加载页。'),
    'Imports now always create a new timetable and open a setup flow (name, weeks, smart or fine class-time setup); every theme has its own launch screen.');
});

t('测试上课提醒文案有英文', () => {
  for (const k of ['测试上课提醒', '5 秒后提醒「测试课程」，不写进课表', '5 秒后提醒', '测试课程', '测试提醒',
    '5 秒后会提醒「测试课程」', '通知还没开启，先点「申请通知权限」', '测试提醒没排上，稍后再试',
    '精确闹钟', '已允许，到点即响', '可以精确响铃', '受系统限制', '已排上测试提醒；精确闹钟未开启，可能会延迟']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
  assert.notEqual(I18n.translate('Android 12 起需在系统设置允许「闹钟和提醒」，否则提醒可能晚几分钟'),
    'Android 12 起需在系统设置允许「闹钟和提醒」，否则提醒可能晚几分钟');
  assert.notEqual(I18n.translate('设置 → 提醒与通知新增「测试上课提醒」：点一下 5 秒后弹出「测试课程」的上课通知，不写进课表。'),
    '设置 → 提醒与通知新增「测试上课提醒」：点一下 5 秒后弹出「测试课程」的上课通知，不写进课表。');
  assert.notEqual(I18n.translate('修好 Android 14 及以上收不到上课提醒的问题（没有精确闹钟权限时自动改用可用的提醒方式），并在提醒设置里显示「精确闹钟」状态与开启入口。'),
    '修好 Android 14 及以上收不到上课提醒的问题（没有精确闹钟权限时自动改用可用的提醒方式），并在提醒设置里显示「精确闹钟」状态与开启入口。');
  for (const k of ['通知、精确闹钟和日历必须开启，否则无法正常提醒和同步课表',
    '到点准时弹出上课提醒；Android 12 起需在系统设置允许「闹钟和提醒」',
    '必须允许「闹钟和提醒」，否则无法准时提醒', '请在系统设置里打开「闹钟和提醒」',
    '先允许「闹钟和提醒」，才能准时提醒', '通知、精确闹钟和日历都已开启',
    '通知、精确闹钟、锁屏通知、日历、安装未知应用；缺哪个都会提示',
    '精确闹钟改为必须开启：启动和提醒设置里都会强制引导去系统里允许「闹钟和提醒」，开齐后才能继续。',
    '锁屏通知', '锁屏看不到提醒？到系统通知管理里勾选「锁屏通知」和「悬浮通知」；想熄屏自动亮屏再开「亮屏提醒」',
    '在系统通知管理里勾选「锁屏通知」和「悬浮通知」',
    '通知、精确闹钟、锁屏通知和日历必须开启，否则无法正常提醒和同步课表',
    '锁屏时也能看到上课提醒；到系统通知管理里勾选「锁屏通知」和「悬浮通知」',
    '已允许，锁屏也能看到提醒；没显示就到系统通知管理里检查「锁屏通知」和「悬浮通知」',
    '必须到系统通知管理里勾选「锁屏通知」和「悬浮通知」，否则锁屏看不到提醒；想熄屏自动亮屏再开「亮屏提醒」',
    '通知、精确闹钟、锁屏通知和日历都已开启',
    '锁屏通知也改为必须权限：启动强制引导里新增「锁屏通知」，按提示到系统通知管理勾选「锁屏通知」和「悬浮通知」后才能继续。',
    '点课程改为底部卡片弹层：内容贴合不占满全屏，周次 / 节次时间 / 地点 / 教师与全部操作按钮都保留。',
    '闹钟排程', '下一条：', '当前没有待提醒的课（检查「开启提醒」、开学日期与周数）', '重新同步',
    '当前没有待提醒的课程', '后台运行',
    '收不到提醒？在系统设置里允许本应用「自启动」和「后台高耗电」，并在最近任务里锁定它',
    '忽略电池优化', '应用设置',
    '设置 → 提醒与通知新增「锁屏通知」引导：一键跳到系统通知管理，按提示勾选「锁屏通知」和「悬浮通知」。',
    '修复上课提醒收不到：去掉未获 vivo 准入的原子通知字段，通知改走与「测试通知」一致的标准通道；提醒设置新增「闹钟排程」诊断与「后台运行」引导。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('闹钟排程诊断文案有英文', () => {
  assert.equal(I18n.translate('已排 1 条'), '1 alarm scheduled');
  assert.equal(I18n.translate('已排 3 条'), '3 alarms scheduled');
  assert.equal(I18n.translate('已重新同步 2 条闹钟'), 'Resynced 2 alarms');
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
