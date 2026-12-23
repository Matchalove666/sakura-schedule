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

t('大课间、删除课表与开学日期提醒文案有英文', () => {
  for (const k of ['大课间', '自动识别大课间', '大课间时长', '上午每两节课视为一节大课，相邻两节大课之间自动插入大课间',
    '大课间时长需在 0–180 分钟之间', '删除课表？', '这张课表下的课程和临时调整会一起删除，无法恢复。',
    '开学日期 = 开始上课那天',
    '请填第 1 周正式上课的第一天（通常是周一），不是报到日或注册日；课表周次从这一天开始计算。',
    '结束日期不填也能正常使用。', '开学日期决定第几周，填开始上课那天（通常是第 1 周周一）。',
    '开始上课那天（第 1 周的周一，不是报到日）', '填开始上课那天（第 1 周周一），不是报到日',
    '开学日期填开始上课那天（第 1 周周一），不是报到日。周数可以直接在这里改；更多学期设置用右侧入口。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
  assert.equal(I18n.translate('已删除课表「测试学期」'), 'Deleted timetable “测试学期”');
  assert.equal(I18n.translate('第 2 节后 · 20 分钟'), 'after period 2 · 20 min');
});

t('全屏提醒文案有英文', () => {
  for (const k of ['全屏提醒', '锁屏或熄屏时点亮屏幕并弹出全屏提醒页，点「关闭提醒」结束',
    '全屏提醒测试', '5 秒后弹出全屏「测试课程」提醒，不写进课表', '5 秒后全屏提醒',
    '5 秒后会弹出全屏提醒「测试课程」', '全屏提醒没排上，稍后再试',
    '已排上；「全屏通知」未开启，到时可能只弹普通通知', '樱花课程表 · 全屏提醒',
    '关闭提醒', '打开课表', '打开樱花课程表',
    'PDF 里没有可提取的文字（可能是扫描图片，或字体缺少编码映射）',
    '全屏提醒上线：提醒与通知新增「全屏提醒测试」，5 秒后弹出全屏「测试课程」并可直接关闭；真实上课提醒到点也会拉起全屏提醒页。',
    '导入后的智能调整新增大课间开关：上午每两节课视为一节大课，相邻两节大课之间自动插入可配置的大课间。',
    '我的课表每行末尾新增删除按钮，确认后才会删除对应课表。',
    '修复部分教务 PDF 课表识别（缺少中文字体映射、横向旋转页面）；同类课表可正确导入并带出节次时间。',
    '「选择开学日期」处新增说明：开学日期填开始上课那天，不是报到日。',
    '教务系统登录加固：内嵌浏览器打不开学校网站时显示「重新加载 / 用浏览器打开」，证书异常可「继续访问」，新增「电脑版」切换与 window.open 新窗口支持，老教务系统不再一直白屏。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('首屏上手 / 分享码克隆 / 热门学校 / 图片识别引导 / 二维码文案有英文', () => {
  for (const k of [
    '3 步就能用起来：导入课表 → 确认时间 → 开启提醒。', '导入课表', '确认时间', '开启提醒', '手动创建课程',
    '二维码', '复制分享码', '把整张课表（含节次时间、开学日期、外观）压成一段文字或二维码，发给同学即可，不经过服务器。',
    '热门学校 · 可直接导入', '识别图片需要 AI 视觉模型',
    '图片识别要把图交给能「看」图的大模型，需要先配一个 API Key（只存这台设备，不经过服务器）。',
    '① 去配置 AI 助手', '在「个人 → AI 助手」填一个视觉模型的 Key（如 gpt-4o-mini / qwen-vl-plus / glm-4v），一次配置长期用。',
    '去配置', '② 改用文件导入（不需要 AI）', 'PDF / Word / Excel / 文本的「智能识别」无需配置，直接把课表文件拖进来就能导入。',
    '分享码二维码', '扫码复制分享码，对方粘贴导入即可，不用打字。',
    '这段分享码比较长，二维码放不下，请用下面的「复制」通过文字发送。',
    '让对方用手机相机 / 微信扫一扫，复制内容后到「分享码 → 导入这段码」粘贴即可。',
    '先点「生成我的」生成一段分享码，再来生成二维码。', '未配置 AI？点上面按钮，会带你一步步配置',
    '上手更快：空课表一键「导入课表」，新增 3 步上手引导；分享码升级为「完整克隆」，节次时间、开学日期、周数和外观一并带走，扫码或粘贴即可导入，不用再配置。',
    '导入更好用：选择学校新增「热门学校 · 可直接导入」快捷入口、搜索自动聚焦，教务登录默认电脑版；图片识别未配置 AI 时改为友好引导，不再硬拦。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('大课间自动推断与节次以文字为准文案有英文', () => {
  for (const k of [
    '智能调整不再需要手动开关大课间：根据你填的每个时段起止时间、每节课时长和课间时长，自动判断有没有大课间、该留多长时间。',
    '导入识别更准：课程格里的节次以课表里写的信息为准（如「05-06(07)节」按 5–7 节计），不再被排版占几行误导。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('课程块虚化策略文案有英文', () => {
  for (const k of [
    '淡化显示单双周课程',
    '只有明确单双周的课程会在非本周淡化显示，其余课程直接隐藏',
    '课程块虚化更清爽：只有明确单双周的课程会在非本周淡化显示（隔周的另一半），普通周次课程非本周直接隐藏。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('教务导入地点与节次文案有英文', () => {
  for (const k of [
    '教务导入不再丢地点：课程格里分开展示的课名/周次和老师/教室明细会合并解析，导入后课程块重新显示教室。',
    '课程格里的节次写法更全：像「[05-06-07]节」按 5–7 节计，「第十一十二节」按 11–12 节计。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('服务大厅课表页导入文案有英文', () => {
  for (const k of [
    '服务大厅教务导入支持「我的课表」周视图页面：课名、老师、教室、周次、节次都能识别，导入后课程块正常显示地点。',
    '服务大厅课表页会从课程时间反推出学校的逐节作息（如 08:30–21:20、14 节），导入后直接按学校作息排课。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('版本检测提示与公告文案有英文', () => {
  for (const k of [
    '网络不可用', '检测超时', '被限流',
    '版本检测更稳：GitHub 接口连不上时依次尝试 jsDelivr 的国内镜像（fastly / gcore / testingcf / cdn），每个源单独限时，不再干等半分钟。',
    '版本检测失败会说明原因：网络不可用、检测超时或被限流，不再只显示笼统的「版本检测不可用」。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('离线图片识别（安卓 OCR）提示与公告文案有英文', () => {
  for (const k of [
    '未配置 AI 也能用：安卓版会用本机离线识别（不联网）', '正在本机识别图片…', '没识别出课程，换一张更清晰的课表截图试试',
    '③ 离线图片识别（不用配置 AI）', '安卓版已支持本机离线识别，其他平台正在研发中，暂时先配置 AI 或用文件导入。',
    '图片里没识别到足够的文字，换一张更清晰的课表截图试试。', '没识别到星期表头，尽量用包含「星期一…星期日」的完整课表截图。',
    '没识别到左侧节次列，按行顺序推断节次，请导入后核对。', '没识别出课程：尽量用清晰、正对、包含完整星期与节次的课表截图。',
    '安卓版新增离线图片识别：没配置 AI 也能直接识别课表截图（本机 ML Kit 中文 OCR，不联网、不需要 Key）；已配置 AI 的仍优先用 AI。',
    '其他平台未配置 AI 时仍按原引导配置；离线图片识别正在研发中。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
  assert.ok(I18n.translate('有 2 个课程块没认出周次/课名，已跳过。').indexOf('2 course blocks') === 0, I18n.translate('有 2 个课程块没认出周次/课名，已跳过。'));
  assert.ok(I18n.translate('有 1 门课没写周次，已默认全学期，导入后请核对。').indexOf('1 course has no weeks') === 0, I18n.translate('有 1 门课没写周次，已默认全学期，导入后请核对。'));
});

t('版本检测缓存提示与 1.45.8 公告有英文', () => {
  for (const k of [
    '已是最新版本（刚刚检测）',
    '版本检测再提速：新增 npm 淘宝镜像（npmmirror）、jsDelivr 数据接口等国内源，所有源同时请求、谁先返回有效结果用谁，最坏 6 秒出结果。',
    '所有源都失败时显示上次成功检测的版本与时间（发现新版本仍可直接更新），不再只剩一句「网络不可用」。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
  const cases = [
    ['发现新版本 v9.9.9（刚刚检测）', 'New version v9.9.9 (checked just now)'],
    ['发现新版本 v9.9.9（2 小时前检测）', 'New version v9.9.9 (checked 2 h ago)'],
    ['已是最新版本（5 分钟前检测）', 'Up to date (checked 5 min ago)'],
    ['已是最新版本（1 天前检测）', 'Up to date (checked 1 day ago)']
  ];
  for (const [zh, en] of cases) assert.equal(I18n.translate(zh), en, zh);
});

t('1.46.0 公告文案有英文', () => {
  for (const k of [
    '桌面版新增本机离线图片识别：不用配置 AI 也能识别课表截图（Windows / macOS / Linux 调用系统自带 OCR，不联网、不需要 Key）。',
    '图片识别更准：支持单字/英文星期表头、彩色跨节卡片与竖排节次时间，识别后可先改课名教室再写入新课表。',
    '修复深色主题刷新后被重置回樱花、单日调课/停课在今日状态与日历导出中不生效、网页端下课提醒忽略开关等问题。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.46.1 更新下载与公告文案有英文', () => {
  for (const k of [
    '取消下载', '浏览器下载', '下载失败，可重试或改用浏览器下载', '正在连接下载源…',
    'GitCode 国内源', '加速镜像 1', '加速镜像 2', '加速镜像 3', 'GitHub 直连', '线路：',
    '应用内更新新增多源加速（GitCode 国内源 + 多条镜像 + GitHub 兜底）与断点续传，慢速或断连自动切换线路，下载更稳更快。',
    '更新弹窗支持查看下载速度与当前线路、随时取消下载，失败时可一键改用浏览器下载。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.46.2 教务与文件导入公告文案有英文', () => {
  for (const k of [
    '教务直连更稳：修复学校证书警告点「继续访问」无效、合并单元格导致星期错位、「实验」课程被误判成教室等问题，接口异常时自动回退解析页面。',
    '文件导入升级：支持 Word（.docx）表格课表、Excel 合并单元格与一格多课、单双周与单教师识别，以及 GBK 编码文本/CSV 自动解码。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.47.0 导入体验升级文案与公告有英文', () => {
  for (const k of [
    '时间冲突', '周次待核对', '缺教室', '覆盖当前课表', '撤销本次导入', '直接完成', '上周一', '本周一', '下周一', '对齐到该周周一',
    '导入体验全面升级：PDF / Word / Excel / CSV / 图片 / 教务统一可编辑预览，自动标黄置顶时间冲突与待核对课程，支持点开微调星期、节次和周次。',
    '配置更省步：导入向导支持直接改开学日期（含快捷周一与非周一提醒）和「直接完成」，预览支持「覆盖当前课表」与撤销本次导入。',
    '教务登录页检测到课表后自动高亮提示一键导入，协议选项收进高级折叠，文件选区支持自动分流图片与文档。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.47.1 通知优化与合并卡片公告有英文', () => {
  for (const k of [
    '智能识别课程表（文件 / 图片）', '选文件 / 截图', '未配置 AI？选图片会带你一步步配置',
    '上课通知更稳更准：有精确闹钟权限时优先走系统级闹钟通道（穿透深度休眠），权限恢复或校时/跨时区后自动重排。',
    '通知栏与全屏提醒新增「5 分钟后再提醒」，同节课通知自动合并防堆叠，全屏页 60 秒自动熄屏防耗电；修复提前 5 分钟连弹两条重复通知与早报连堂计数。',
    '导入页将文件识别与图片识别彻底合并为单张「智能识别课程表（文件 / 图片）」卡片。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.47.2 编辑课程与此后停课文案和公告有英文', () => {
  for (const k of [
    '同一门课可添加多个时间段', '提前一周', '此后停课', '恢复上课', '虚化保留', '直接删掉', '已恢复上课',
    '第 6 周起已停课（虚化保留）', '从第 6 周起停掉往后这节课',
    '编辑课程体验优化：打开时不再自动弹键盘遮挡内容，重新编排为顶部预览 + 教师/地点并排 + 时间段前置，编辑更顺手。',
    '课程详情新增「此后停课」：从当前周起停掉后续课程，支持「虚化保留」（可随时恢复）或「直接删掉」；底部快捷栏升级为整齐胶囊按钮。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.48.0 导入重构与 2 步向导文案和公告有英文', () => {
  for (const k of [
    '导入课表', '分享与导出', '备份与恢复', '核对识别结果', '核对 CSV 课表', '导入提示', '知道了',
    '手动粘贴 CSV 文本', '下 CSV 模板', '现在是第几周', '下一步：核对时间', '下一步：设置上课时间',
    '按时段快速生成时间表（支持大课间）', '同步顺延本时段后续节次', '确认并完成', '与上一节重叠',
    '导入导出全面重构：顶部三段标签清晰分类「导入课表 / 分享与导出 / 备份与恢复」，移除顶部冗余统计胶囊，CSV 合并进智能识别卡片。',
    '识别反馈与预览确认统一弹窗化，无论滚动到哪都不会漏看；导入后设置精简为 2 步，支持「现在是第几周」直接反算开学日、常见作息一键模板、大课间生成、逐节修改顺延后续节次与重叠红标校验。',
    '移除全屏提醒功能（保留高优先级横幅通知与 5 分钟稍后提醒），并修复「此后停课」在今日页、单双周预告和整体平移中的 4 处边界问题。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.49.0 UI 精修、设置瘦身、WakeUp 迁移与壁纸导出文案和公告有英文', () => {
  for (const k of [
    '外观与显示', '提醒与权限', '触感与开关', '存储与清空', '周末无课自动隐藏周六日',
    '导出课表图 / 锁屏壁纸', '锁屏壁纸 (9:19.5)', '标准课表图', '预设课程色盘', '莫兰迪', '自定义字体',
    '界面与原生手感全面精修：顶栏按页面做减法、周视图今日列头胶囊与正在上课柔和边框、周末无课自动 5 列铺满、底部导航轻毛玻璃与 4 图标弹性点击动画、课程详情抽屉支持跟手下拉关闭。',
    '设置页大幅瘦身：合并「外观与显示」「提醒与权限」，精简冗余功能开关与设置搜索框，移除周视图底部统计胶囊与残留时钟页，新增提醒权限状态徽标。',
    '支持从 WakeUp 课程表一键迁移（.wakeup_schedule），课表图升级为锁屏壁纸导出（自动避开顶部锁屏时间区），外观页新增莫兰迪等 4 套预设色盘与本地自定义字体（.ttf/.otf）。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.50.0 后台下载与教务强化文案和公告有英文', () => {
  for (const k of [
    '后台下载', '已转入后台下载，可在通知栏查看进度', 'Wi-Fi 下自动下载更新',
    '教务浏览器防卡死与手动辅助：新增顶部实时加载进度条、11 秒慢加载校园网/VPN 提示与 HTTP/HTTPS 一键切换、修复 window.open 新窗口白屏、放行微信/企微/钉钉认证跳转、同域 SSL 记忆、清缓存重登，并支持「手动点选」页面课表区。',
    '教务识别与生态全面强化：支持 URP / 树维 / 青果 / 金智协议字段、视觉坐标定位法（Vue/React 现代课表）、JSON+DOM 交叉补全、AISchedule 兼容层、.ics 日历导入、一键本地脱敏样本与学校规则云端热更新。',
    '应用内更新支持后台下载与自动预下载：下载中可点「后台下载」退回课表并在通知栏查看进度/下完一键安装；Wi-Fi 下可自动静默预下载并复用同版本缓存安装包（设置可开关）。']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.51.0 小组件、考试、作业、考勤、自动静音与双人空课文案和公告有英文', () => {
  for (const k of [
    '上课自动静音', '考试倒计时', '待办作业', '考试安排', '作业 / 实验备忘', '请假 / 考勤计数', '双人空课对比',
    '还有 3 天', '请假 1 · 缺勤 2/3',
    '桌面小组件：Android 4×2 桌面小组件重新启用，实时展示今日课程与下一节倒计时',
    '上课自动静音：在「提醒与权限」开启后，上课自动切勿扰静音、下课自动恢复原状（Android）',
    '考试安排与倒计时：课程详情可记录考试日期、时间、考场与座位号，今日页展示考试倒计时并提前 1 小时提醒',
    '作业 / 实验备忘：课程详情新增待办清单，有未完成任务时课表块右上角显示小圆点，今日页可直接勾选完成',
    '请假 / 考勤计数：课程详情记录请假与缺勤次数，接近红线自动高亮提醒',
    '双人空课对比：拥有两张及以上课表时，在「我的课表」可一键对比两人同周共同空课时间']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.52.0 触感、动态反馈与稳定性修复文案和公告有英文', () => {
  for (const k of [
    '触感与动态反馈', '动态反馈', '按压弹簧回弹、极淡柔光涟漪与流畅微动效',
    '线性马达分级触感：支持轻触 / 确认 / 重击 / 成功双震 / 警告震动 5 种波形，课程块点击、拖拽、开关与待办勾选都有细腻手感',
    '全局按压回弹与极淡柔光涟漪：按钮、卡片、课程块与开关新增弹簧按压回弹、果冻拉伸与极克制的落指柔光反馈，支持在「触感与开关」一键关闭',
    '修复稳定性问题：修复关闭自动静音或改课后旧静音闹钟未取消、复制课程共享考试/作业/考勤数据、未开弹窗提醒时自动静音不生效及考试时间解析边界']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

t('1.53.0 高校教务直连库扩充文案和公告有英文', () => {
  for (const k of [
    '已收录 428 所高校教务直连地址，选中自动填入；其余可查看官网。',
    '高校教务直连库扩充至 428 所，选校优先展示直连学校',
    '高校教务网址大幅扩充：整合开源社区高校适配库（shiguang_warehouse / WakeupSchedule），内置直连教务高校从 9 所暴增至 428 所（同步更新云端热更新规则 rules/schools.json）',
    '选校体验优化：「选择学校」弹窗按省份或搜索浏览时优先展示支持教务直连的高校，并显示当前已收录的直连学校数量']) {
    assert.notEqual(I18n.translate(k), k, k);
  }
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
