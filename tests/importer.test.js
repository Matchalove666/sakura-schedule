/* importer.test.js — 智能导入解析回归测试（Node 直跑：node tests/importer.test.js） */
const assert = require('node:assert/strict');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

require('../assets/js/domain.js');
const T = require('../assets/js/importer.js');

console.log('\n自描述文本解析');
t('单门课：课程名/教师/教室/节次/周次解析正确', () => {
  const out = T.parseTimetableText('12345678-高等数学[01] 张老师 1-16周,星期1,1-2节,教A101', 18);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, '高等数学');
  assert.equal(out[0].teacher, '张老师');
  assert.equal(out[0].location, '教A101');
  assert.equal(out[0].sessions[0].day, 1);
  assert.equal(out[0].sessions[0].start, 1);
  assert.equal(out[0].sessions[0].end, 2);
  assert.equal(out[0].sessions[0].weeks.length, 16);
});
t('多门课均被识别', () => {
  const out = T.parseTimetableText(
    '12345678-高等数学[01] 张老师 1-16周,星期1,1-2节,教A101 ' +
    '23456789-大学英语[02] 李老师 1-8周,星期3,3-4节,教B202',
    18
  );
  assert.equal(out.length, 2);
  assert.equal(out[1].name, '大学英语');
});

console.log('\n网格表解析');
t('行=节次、列=星期的网格表可解析', () => {
  const rows = [
    ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'],
    ['1-2节', '高等数学\n1-16周\n教A101', '', '大学英语\n1-8周\n教B202']
  ];
  const out = T.parseGrid(rows, 18);
  assert.equal(out.length, 2);
  const gs = out.find(c => c.name === '高等数学');
  assert.ok(gs);
  assert.equal(gs.sessions[0].day, 1);
  const eng = out.find(c => c.name === '大学英语');
  assert.equal(eng.sessions[0].day, 3);
});

console.log('\n节次时间识别');
t('从文本提取 13 节时间表', () => {
  const text = '第1节 08:00-08:45 第2节 08:55-09:40 第3节 10:00-10:45 第4节 10:55-11:40 ' +
    '第5节 14:00-14:45 第6节 14:55-15:40 第7节 15:55-16:40 第8节 16:50-17:35 ' +
    '第9节 17:45-18:30 第10节 19:00-19:45 第11节 19:55-20:40 第12节 20:50-21:35 第13节 21:45-22:20';
  const s = T.detectSectionTimes(text);
  assert.ok(s, '应识别出节次时间');
  assert.equal(s.length, 13);
  assert.equal(s[0].start, '08:00');
  assert.equal(s[12].end, '22:20');
});
t('时间不足 5 节时返回 null', () => {
  const s = T.detectSectionTimes('第1节 08:00-08:45 第2节 08:55-09:40');
  assert.equal(s, null);
});
t('去重并排序', () => {
  const s = T.detectSectionTimes('10:00-10:45 08:00-08:45 08:55-09:40 10:00-10:45 14:00-14:45 14:55-15:40');
  assert.equal(s.length, 5);
  assert.equal(s[0].start, '08:00');
});

console.log('\n图片识别（视觉模型 JSON）');
t('解析课程 / 节次 / 学期 / 警告', () => {
  const json = JSON.stringify({
    courses: [
      { name: '高等数学', teacher: '张明', location: '教A302', sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3] }] },
      { name: '大学英语', sessions: [{ day: 3, start: 3, end: 4, weeks: '1-16' }] }
    ],
    sections: [
      { start: '08:00', end: '08:45' }, { start: '08:55', end: '09:40' },
      { start: '10:00', end: '10:45' }, { start: '10:55', end: '11:40' }
    ],
    term: { startDate: '2026-09-07' },
    warnings: ['周三课程的教室没写']
  });
  const r = T.parseTimetableJson(json, 18);
  assert.equal(r.courses.length, 2);
  assert.equal(r.courses[0].teacher, '张明');
  assert.equal(r.courses[0].sessions[0].weeks.length, 3);
  assert.equal(r.courses[1].sessions[0].weeks.length, 16);
  assert.equal(r.sections.length, 4);
  assert.equal(r.sections[0].start, '08:00');
  assert.equal(r.term.start, '2026-09-07');
  assert.equal(r.warnings.length, 1);
});

t('容忍 markdown 包裹，越界节次与星期被钳制', () => {
  const text = '```json\n' + JSON.stringify({
    courses: [{ name: 'A', sessions: [{ day: 9, start: 0, end: 2 }] }],
    sections: [{ start: '8:00', end: '8:45' }, { start: '08:55', end: '09:40' }]
  }) + '\n```';
  const r = T.parseTimetableJson(text, 18);
  assert.equal(r.courses[0].sessions[0].day, 7);
  assert.equal(r.courses[0].sessions[0].start, 1);
  assert.equal(r.courses[0].sessions[0].end, 2);
  assert.equal(r.sections.length, 2);
  assert.equal(r.sections[0].start, '08:00');
});

t('作息表覆盖不足时弃用并给提示', () => {
  const r = T.parseTimetableJson(JSON.stringify({
    courses: [{ name: 'A', sessions: [{ day: 1, start: 1, end: 9 }] }],
    sections: [{ start: '08:00', end: '08:45' }, { start: '08:55', end: '09:40' }]
  }));
  assert.equal(r.sections, null);
  assert.ok(r.warnings.some(w => w.indexOf('作息时间只到第 2 节') >= 0));
});

t('没有作息表时按 20 节上限钳制', () => {
  const r = T.parseTimetableJson(JSON.stringify({
    courses: [{ name: 'A', sessions: [{ day: 1, start: 1, end: 99 }] }],
    sections: []
  }));
  assert.equal(r.sections, null);
  assert.equal(r.courses[0].sessions[0].end, 20);
});

t('节次时间不足 2 条时视为没给', () => {
  const r = T.parseTimetableJson(JSON.stringify({
    courses: [{ name: 'A', sessions: [{ day: 1, start: 1, end: 2 }] }],
    sections: [{ start: '25:00', end: 'abc' }]
  }));
  assert.equal(r.sections, null);
});

t('没有课程时抛错', () => {
  assert.throws(() => T.parseTimetableJson('{"courses":[]}'));
  assert.throws(() => T.parseTimetableJson('不是 JSON'));
});

console.log('\nPDF 坐标网格重建');
t('pdfToGrid 按 y 分行、x 排序列', () => {
  // 模拟 PDF 文本项（y 向上：越靠上越大）；左侧节次、顶部星期、中间课程
  const items = [
    { str: '星期一', x: 60, y: 500 }, { str: '星期二', x: 160, y: 500 }, { str: '星期三', x: 260, y: 500 },
    { str: '1', x: 20, y: 460 }, { str: '08:00', x: 20, y: 440 },
    { str: '高等数学', x: 60, y: 460 }, { str: '大学英语', x: 160, y: 460 },
    { str: '2', x: 20, y: 400 }, { str: '08:55', x: 20, y: 380 },
    { str: '线性代数', x: 60, y: 400 }, { str: '物理', x: 260, y: 400 }
  ];
  const rows = T.pdfToGrid(items);
  assert.ok(rows && rows.length, '应重建出网格行');
  // 表头行 + 至少两节
  assert.ok(rows.some(r => r.join('').indexOf('星期一') >= 0), '含星期表头');
});
t('单节次网格可解析出正确节次', () => {
  const rows = [
    ['', '星期一', '星期二', '星期三'],
    ['1', '高等数学\n1-16周\n教A101', '', '大学英语\n1-8周\n教B202'],
    ['2', '线性代数\n1-16周\n教A102', '物理\n1-16周\n教C303', '']
  ];
  const out = T.parseGrid(rows, 18);
  assert.ok(out.length >= 2, '至少两门课');
  const gs = out.find(c => c.name === '高等数学');
  assert.ok(gs, '识别高等数学');
  assert.equal(gs.sessions[0].start, 1);
  assert.equal(gs.sessions[0].end, 1);
  const xx = out.find(c => c.name === '线性代数');
  assert.equal(xx.sessions[0].start, 2);
});
t('第N节 与 N-M节 混合网格', () => {
  const rows = [
    ['', '星期一', '星期二', '星期三', '星期四', '星期五'],
    ['第1节', '数学\n1-16周', '英语\n1-16周', '', '', ''],
    ['2-3节', '物理\n1-16周', '化学\n1-16周', '生物\n1-16周', '', '']
  ];
  const out = T.parseGrid(rows, 18);
  const wl = out.find(c => c.name === '物理');
  assert.ok(wl, '识别物理');
  assert.equal(wl.sessions[0].start, 2);
  assert.equal(wl.sessions[0].end, 3);
});

console.log('\nPDF 按列重建文本');
t('pdfToColumnText 按星期列重建线性文本并正确解析', () => {
  // 模拟真实网格 PDF：表头「星期X」在最上、左侧「节次标签」、课程卡片分行（课程号/教师/周次星期节次/教室）
  const items = [
    { str: '2026-2027学年第1学期课表', x: 300, y: 557, page: 1 },
    { str: '星期一', x: 182, y: 516, page: 1 }, { str: '星期二', x: 273, y: 516, page: 1 },
    { str: '星期三', x: 363, y: 516, page: 1 }, { str: '星期四', x: 454, y: 516, page: 1 },
    { str: '节次', x: 91, y: 514, page: 1 },
    { str: '1-2节', x: 91, y: 495, page: 1 },
    { str: '12345678-高等数学[01]', x: 153, y: 495, page: 1 },
    { str: '张老师', x: 153, y: 484, page: 1 },
    { str: '1-16周,星期1,1-2节,', x: 153, y: 440, page: 1 },
    { str: '教A101', x: 153, y: 428, page: 1 },
    { str: '23456789-大学英语[02]', x: 334, y: 495, page: 1 },
    { str: '李老师', x: 334, y: 484, page: 1 },
    { str: '1-8周,星期3,1-2节,', x: 334, y: 440, page: 1 },
    { str: '教B202', x: 334, y: 428, page: 1 }
  ];
  const colText = T.pdfToColumnText(items);
  assert.ok(colText, '应重建出列文本');
  assert.ok(colText.indexOf('12345678-高等数学') >= 0, '含高等数学课程号');
  assert.ok(colText.indexOf('23456789-大学英语') >= 0, '含大学英语课程号');
  const out = T.parseTimetableText(colText, 18);
  assert.equal(out.length, 2, '解析出 2 门课');
  const gs = out.find(c => c.name === '高等数学');
  assert.ok(gs, '识别高等数学');
  assert.equal(gs.sessions[0].day, 1);
  assert.equal(gs.sessions[0].start, 1);
  assert.equal(gs.sessions[0].end, 2);
  assert.equal(gs.location, '教A101');
  assert.equal(gs.sessions[0].weeks.length, 16);
  const eng = out.find(c => c.name === '大学英语');
  assert.ok(eng, '识别大学英语');
  assert.equal(eng.sessions[0].day, 3);
  assert.equal(eng.location, '教B202');
});

console.log('\n横向周课表解析');
t('教务导出 xls 横向周课表可解析', () => {
  const rows = [
    ['欧思宇课表', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['周次\n日期', '第1周', '', '', '', '', '', '', '第2周', '', '', '', '', '', ''],
    ['', '09-07', '09-08', '09-09', '09-10', '09-11', '09-12', '09-06', '09-14', '09-15', '09-16', '09-17', '09-18', '09-19', '09-13'],
    ['星期', '一', '二', '三', '四', '五', '六', '日', '一', '二', '三', '四', '五', '六', '日'],
    ['第一大节', '病理学[理论教学]\n金贺\n1-0102\n教学楼A503\n绪论', '', '', '', '', '', '', '病理学[理论教学]\n金贺\n2-0102\n教学楼A503\n炎症', '', '', '', '', '', ''],
    ['第二大节', '大学英语(3)[理论教学]\n龚隆勤\n1-0304\n教学楼A215\n词汇', '', '', '', '', '', '', '大学英语(3)[理论教学]\n龚隆勤\n2-0304\n教学楼A215\n词汇', '', '', '', '', '', ''],
    ['第四大节', '有机化学[理论教学]\n李熙灿\n1-060708\n教学楼B204\n饱和烃', '', '', '', '', '', '', '', '', '', '', '', '', '']
  ];
  const out = T.parseWeekGrid(rows);
  assert.ok(out.length >= 3, '解析出至少 3 门课');
  const bingli = out.find(c => c.name === '病理学');
  assert.ok(bingli, '识别病理学');
  assert.equal(bingli.teacher, '金贺');
  assert.equal(bingli.location, '教学楼A503');
  assert.equal(bingli.sessions[0].day, 1);
  assert.equal(bingli.sessions[0].start, 1);
  assert.equal(bingli.sessions[0].end, 2);
  assert.deepEqual(bingli.sessions[0].weeks, [1, 2], '第1、2周合并');
  const eng = out.find(c => c.name === '大学英语(3)');
  assert.equal(eng.sessions[0].day, 1);
  assert.equal(eng.sessions[0].start, 3);
  assert.equal(eng.sessions[0].end, 4);
  assert.deepEqual(eng.sessions[0].weeks, [1, 2]);
  const yjhx = out.find(c => c.name === '有机化学');
  assert.equal(yjhx.sessions[0].day, 1);
  assert.equal(yjhx.sessions[0].start, 6);
  assert.equal(yjhx.sessions[0].end, 8, '060708 解析为第6-8节');
});
t('非横向网格返回空数组（回退）', () => {
  assert.deepEqual(T.parseWeekGrid([['无', '星期', '一'], ['无', 'x']]), []);
});

console.log('\n教务 PDF 网格（按星期列，含跨页与一格多课）');
t('按星期列解析：多门课、一格多课、节次时间与打印日期', () => {
  const H = (str, x, y, page) => ({ str, x, y, page: page || 1 });
  const items = [
    H('2026-2027学年第2学期', 21, 560), H('某同学课表', 361, 560), H('学号：00000000000', 699, 560),
    H('星期日', 133, 521), H('星期一', 236.8, 521), H('星期二', 340.7, 521), H('星期三', 444.5, 521),
    H('星期四', 548.4, 521), H('星期五', 652.2, 521), H('星期六', 756.1, 521),
    /* 左侧节次 + 时间（第 5 节的时间被拆到第 2 页顶部） */
    H('1', 78, 506), H('08:30', 68, 494), H('09:15', 68, 482),
    H('2', 78, 402), H('09:20', 68, 390), H('10:05', 68, 378),
    H('3', 78, 298), H('10:25', 68, 286), H('11:10', 68, 274),
    H('4', 78, 194), H('11:15', 68, 182), H('12:00', 68, 170),
    H('5', 78, 90),
    /* 星期日：两门课，其中一门单节 */
    H('财政学*', 104, 500), H('(1-2节)1-6周/校区:大学城', 104, 488), H('/场地:智慧树/教师:伍文中/教学班:(2026-2027-2)-186420003-01', 104, 476), H('/学分:3.0', 104, 464),
    H('货币金融学*', 104, 452), H('(3-3节)2-13周/校区:大学城', 104, 440), H('/场地:智慧树/教师:邹文理', 104, 428), H('/学分:3.0', 104, 416),
    /* 星期一：同一格两门课（含 & 实验标记） */
    H('马克思主义基本原理*', 208, 500), H('(1-2节)1-16周/校区:大学城', 208, 488), H('/场地:文清107（阶）/教师:孙熙雯/学分:3.0', 208, 476),
    H('机器学习&', 208, 464), H('(1-2节)6-16周/校区:大学城', 208, 452), H('/场地:文俊东601/教师:何佳佳/学分:2', 208, 440),
    /* 星期三：课程名在第 1 页底部，详情续到第 2 页顶部（跨页拆分） */
    H('国际贸易理论*', 400, 90),
    H('13:50', 68, 540, 2), H('14:35', 68, 528, 2), H('6', 78, 480, 2), H('14:40', 68, 468, 2), H('15:25', 68, 456, 2),
    H('(5-6节)2-10周/校区:大学城', 400, 540, 2), H('/场地:文新401/教师:傅元海/学分:3.0', 400, 528, 2),
    H('国际贸易理论&', 400, 516, 2), H('(5-6节)11-13周/校区:大学城', 400, 504, 2), H('/场地:文俊西603A/教师:傅元海/学分:3.0', 400, 492, 2),
    H('货币金融学*', 400, 480, 2), H('(5-6节)14-16周/校区:大学城', 400, 468, 2), H('/场地:文新624/教师:邹文理/学分:3.0', 400, 456, 2)
  ];
  const out = T.parsePdfCourseColumns(items, 18);
  assert.equal(out.length, 5, '应解析出 5 门课，实际 ' + out.map(c => c.name).join('/'));
  const cz = out.find(c => c.name === '财政学');
  assert.ok(cz, '识别财政学（去掉 * 标记）');
  assert.equal(cz.teacher, '伍文中');
  assert.equal(cz.location, '智慧树');
  assert.equal(cz.sessions[0].day, 7, '星期日 = day 7');
  assert.equal(cz.sessions[0].start, 1);
  assert.equal(cz.sessions[0].end, 2);
  assert.deepEqual(cz.sessions[0].weeks, [1, 2, 3, 4, 5, 6]);
  const mks = out.find(c => c.name === '马克思主义基本原理');
  assert.ok(mks, '识别同一格里的第一门课');
  const ml = out.find(c => c.name === '机器学习');
  assert.ok(ml, '识别同一格里的第二门课（去掉 & 标记）');
  assert.equal(ml.sessions[0].weeks.length, 11);
  const gj = out.find(c => c.name === '国际贸易理论');
  assert.ok(gj, '识别跨页拆分的国际贸易理论');
  assert.equal(gj.sessions.length, 2, '2-10 周与 11-13 周合并为一门课的两个时段');
  assert.equal(gj.sessions[0].location, '文新401');
  assert.equal(gj.sessions[1].location, '文俊西603A', '不同地点的时段各自保留地点');
  const hb = out.find(c => c.name === '货币金融学');
  assert.equal(hb.sessions.length, 2, '星期日与星期三的货币金融学合并');
  assert.equal(hb.sessions[0].day, 3);
  assert.equal(hb.sessions[0].start, 5);
  assert.equal(hb.sessions[0].end, 6);
  assert.equal(hb.sessions[1].day, 7);
  assert.equal(hb.sessions[1].start, 3);
  assert.equal(hb.sessions[1].end, 3);

  const secs = T.detectPdfSectionTimes(items);
  assert.ok(secs && secs.length === 6, '应识别出 6 节时间');
  assert.deepEqual(secs[0], { no: 1, start: '08:30', end: '09:15' });
  assert.deepEqual(secs[4], { no: 5, start: '13:50', end: '14:35' }, '第 5 节时间在第 2 页也能接上');
  assert.deepEqual(secs[5], { no: 6, start: '14:40', end: '15:25' });
});

t('打印时间不会被当成开学日期', () => {
  const term = T.detectTermDates('某课表\n打印时间:2026-12-21');
  assert.equal(term.start, null);
  assert.equal(term.end, null);
  const term2 = T.detectTermDates('开学日期 2026-09-07，结束日期 2027-01-18');
  assert.equal(term2.start, '2026-09-07');
  assert.equal(term2.end, '2027-01-18');
});

console.log('\n文件类型识别');
t('常见扩展名映射到对应解析类型', () => {
  assert.equal(T.detectType({ name: '课表.pdf' }), 'pdf');
  assert.equal(T.detectType({ name: '课表.PDF' }), 'pdf');
  assert.equal(T.detectType({ name: '课表.docx' }), 'docx');
  assert.equal(T.detectType({ name: '课表.doc' }), 'doc');
  assert.equal(T.detectType({ name: '课表.xlsx' }), 'xlsx');
  assert.equal(T.detectType({ name: '课表.xls' }), 'xlsx');
  assert.equal(T.detectType({ name: '课表.txt' }), 'text');
  assert.equal(T.detectType({ name: '课表.csv' }), 'text');
  assert.equal(T.detectType({ name: '课表.md' }), 'text');
  assert.equal(T.detectType({ name: '课表.unknown' }), '');
});

console.log('\n节次以文字为准');
t('detectPeriodFromCell：05-06(07)节 → 5~7 节（3 节课，不是排版上的 4 节）', () => {
  assert.deepEqual(T.detectPeriodFromCell('宏观经济学\n05-06(07)节'), { start: 5, end: 7 });
});
t('detectPeriodFromCell：N-M节 / 第N-M节 / 单节', () => {
  assert.deepEqual(T.detectPeriodFromCell('高数 1-16周 星期1 5-7节 教A101'), { start: 5, end: 7 });
  assert.deepEqual(T.detectPeriodFromCell('英语 第3-4节'), { start: 3, end: 4 });
  assert.deepEqual(T.detectPeriodFromCell('体育 第8节'), { start: 8, end: 8 });
  assert.equal(T.detectPeriodFromCell('高数 1-16周 教A101'), null);
});

console.log('\n安卓离线 OCR（ML Kit 文字行 + 坐标）');

/* 构造 ML Kit 返回的文字行：t 文字，x/y/w/h 像素坐标 */
const ocrLine = (t, x, y, w, h) => ({ t, x, y, w: w || 50, h: h || 16 });
const ocrOf = (lines, width, height) => ({ width: width || 700, height: height || 500, lines });
const ocrHeader = () => [
  ocrLine('星期一', 170, 80, 50, 18),
  ocrLine('星期二', 300, 80, 50, 18),
  ocrLine('星期三', 430, 80, 50, 18),
  ocrLine('星期四', 560, 80, 50, 18)
];

t('完整网格：星期列 / 节次列 / 课名·教师·周次·教室都归到正确格子', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ...ocrHeader(),
    ocrLine('节次', 45, 80, 36, 18),
    ocrLine('第1-2节', 40, 140, 60, 18),
    ocrLine('第3-4节', 40, 280, 60, 18),
    ocrLine('高等数学A', 140, 140, 80, 18),
    ocrLine('张伟', 140, 166, 30, 16),
    ocrLine('1-16周', 140, 190, 50, 16),
    ocrLine('教A-101', 140, 214, 60, 16),
    ocrLine('大学英语', 400, 280, 70, 18),
    ocrLine('李娜', 400, 306, 30, 16),
    ocrLine('1-8周(单)', 400, 330, 70, 16),
    ocrLine('外语楼B203', 400, 354, 80, 16)
  ]), 18);
  assert.equal(out.courses.length, 2);
  assert.deepEqual(out.warnings, []);
  const m = out.courses.find(c => c.name === '高等数学A');
  assert.ok(m, '应识别出高等数学A');
  assert.equal(m.teacher, '张伟');
  assert.equal(m.location, '教A-101');
  assert.equal(m.sessions[0].day, 1);
  assert.equal(m.sessions[0].start, 1);
  assert.equal(m.sessions[0].end, 2);
  assert.equal(m.sessions[0].weeks.length, 16);
  const e = out.courses.find(c => c.name === '大学英语');
  assert.ok(e, '应识别出大学英语');
  assert.equal(e.teacher, '李娜');
  assert.equal(e.location, '外语楼B203');
  assert.equal(e.sessions[0].day, 3);
  assert.equal(e.sessions[0].start, 3);
  assert.equal(e.sessions[0].end, 4);
  assert.deepEqual(e.sessions[0].weeks, [1, 3, 5, 7]);
  assert.equal(out.term, null);
});

t('OCR 噪声：竖线、尾斜杠、把「节」认成 5 的节次、丢了「周」的周次都能还原', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ...ocrHeader(),
    ocrLine('第1-2节', 40, 140, 60, 18),
    ocrLine('$7-85', 40, 420, 60, 18),
    ocrLine('国近现代史', 140, 420, 110, 18),
    ocrLine('纲要', 140, 446, 35, 18),
    ocrLine('孙丽', 140, 472, 30, 16),
    ocrLine('1-16', 140, 496, 45, 16),
    ocrLine('教C-201', 140, 520, 60, 16),
    ocrLine('大学物理', 270, 140, 75, 18),
    ocrLine('|刘洋', 270, 166, 40, 16),
    ocrLine('1-12/', 270, 190, 45, 16),
    ocrLine('|理科楼C105', 270, 214, 90, 16)
  ]), 18);
  assert.equal(out.courses.length, 2);
  const g = out.courses.find(c => c.name === '国近现代史纲要');
  assert.ok(g, '多行课名应拼回一门课：' + out.courses.map(c => c.name).join('/'));
  assert.equal(g.teacher, '孙丽');
  assert.equal(g.location, '教C-201');
  assert.equal(g.sessions[0].day, 1);
  assert.equal(g.sessions[0].start, 7);
  assert.equal(g.sessions[0].end, 8);
  assert.equal(g.sessions[0].weeks.length, 16);
  const p = out.courses.find(c => c.name === '大学物理');
  assert.ok(p, '应识别出大学物理');
  assert.equal(p.teacher, '刘洋');
  assert.equal(p.location, '理科楼C105');
  assert.equal(p.sessions[0].day, 2);
  assert.equal(p.sessions[0].start, 1);
  assert.equal(p.sessions[0].end, 2);
  assert.deepEqual(p.sessions[0].weeks, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(out.warnings, []);
});

t('没有左侧节次列：按行顺序推断节次并提示核对', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ocrLine('星期一', 170, 80, 50, 18),
    ocrLine('星期二', 300, 80, 50, 18),
    ocrLine('星期三', 430, 80, 50, 18),
    ocrLine('高等数学A', 140, 140, 80, 18),
    ocrLine('张伟', 140, 166, 30, 16),
    ocrLine('1-16周', 140, 190, 50, 16),
    ocrLine('教A-101', 140, 214, 60, 16),
    ocrLine('大学物理', 270, 300, 75, 18),
    ocrLine('刘洋', 270, 326, 30, 16),
    ocrLine('1-16周', 270, 350, 50, 16),
    ocrLine('教B-101', 270, 374, 60, 16)
  ]), 18);
  assert.equal(out.courses.length, 2);
  assert.ok(out.warnings.some(w => w.indexOf('节次列') >= 0), '应提示按行顺序推断节次：' + out.warnings.join('|'));
  const m = out.courses.find(c => c.name === '高等数学A');
  const p = out.courses.find(c => c.name === '大学物理');
  assert.deepEqual([m.sessions[0].day, m.sessions[0].start, m.sessions[0].end], [1, 1, 2]);
  assert.deepEqual([p.sessions[0].day, p.sessions[0].start, p.sessions[0].end], [2, 3, 4]);
});

t('没写周次：默认全学期并给出核对提示', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ocrLine('星期一', 170, 80, 50, 18),
    ocrLine('星期二', 300, 80, 50, 18),
    ocrLine('星期三', 430, 80, 50, 18),
    ocrLine('第1-2节', 40, 140, 60, 18),
    ocrLine('体育(篮球)', 140, 140, 80, 18),
    ocrLine('赵磊', 140, 166, 30, 16),
    ocrLine('篮球场', 140, 190, 50, 16)
  ]), 18);
  assert.equal(out.courses.length, 1);
  const c = out.courses[0];
  assert.equal(c.name, '体育(篮球)');
  assert.equal(c.teacher, '赵磊');
  assert.equal(c.location, '篮球场');
  assert.equal(c.sessions[0].weeks.length, 18);
  assert.ok(out.warnings.some(w => w.indexOf('默认全学期') >= 0));
});

t('只写「单周」：按单周取全学期', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ocrLine('星期一', 170, 80, 50, 18),
    ocrLine('星期二', 300, 80, 50, 18),
    ocrLine('星期三', 430, 80, 50, 18),
    ocrLine('第1-2节', 40, 140, 60, 18),
    ocrLine('体育', 140, 140, 40, 18),
    ocrLine('赵磊', 140, 166, 30, 16),
    ocrLine('单周', 140, 190, 30, 16),
    ocrLine('篮球场', 140, 214, 50, 16)
  ]), 18);
  assert.equal(out.courses.length, 1);
  assert.deepEqual(out.courses[0].sessions[0].weeks, [1, 3, 5, 7, 9, 11, 13, 15, 17]);
  assert.ok(!out.warnings.some(w => w.indexOf('默认全学期') >= 0), '单周是明确周次，不应提示补全学期');
});

t('同一格两门课（两个周次行）：拆成两门课并保持同一节次', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ...ocrHeader(),
    ocrLine('第1-2节', 40, 140, 60, 18),
    ocrLine('第3-4节', 40, 280, 60, 18),
    ocrLine('高等数学A', 140, 140, 80, 18),
    ocrLine('张伟', 140, 166, 30, 16),
    ocrLine('1-8周', 140, 190, 50, 16),
    ocrLine('教A-101', 140, 214, 60, 16),
    ocrLine('线性代数', 140, 240, 70, 18),
    ocrLine('王强', 140, 266, 30, 16),
    ocrLine('9-16周', 140, 290, 50, 16),
    ocrLine('教B-302', 140, 314, 60, 16)
  ]), 18);
  assert.equal(out.courses.length, 2);
  const a = out.courses.find(c => c.name === '高等数学A');
  const b = out.courses.find(c => c.name === '线性代数');
  assert.ok(a && b, '同一格里的两门课都要识别：' + out.courses.map(c => c.name).join('/'));
  assert.deepEqual(a.sessions[0].weeks, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(b.sessions[0].weeks, [9, 10, 11, 12, 13, 14, 15, 16]);
  assert.equal(a.sessions[0].day, 1);
  assert.equal(b.sessions[0].day, 1);
  assert.equal(a.sessions[0].start, 1);
  assert.equal(b.sessions[0].start, 1);
  assert.equal(b.sessions[0].end, 2);
  assert.equal(b.location, '教B-302');
});

t('表头写在同一行（星期一 星期二 星期三）：按字的位置定列', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ocrLine('星期一 星期二 星期三', 140, 80, 300, 18),
    ocrLine('第1-2节', 40, 140, 60, 18),
    ocrLine('语文', 160, 140, 40, 18),
    ocrLine('张三', 160, 166, 30, 16),
    ocrLine('1-16周', 160, 190, 50, 16),
    ocrLine('数学', 270, 140, 40, 18),
    ocrLine('李四', 270, 166, 30, 16),
    ocrLine('1-16周', 270, 190, 50, 16),
    ocrLine('英语', 380, 140, 40, 18),
    ocrLine('王五', 380, 166, 30, 16),
    ocrLine('1-16周', 380, 190, 50, 16)
  ]), 18);
  assert.equal(out.courses.length, 3);
  const days = out.courses.map(c => c.name + ':' + c.sessions[0].day).sort();
  assert.deepEqual(days, ['数学:2', '英语:3', '语文:1']);
});

t('「课程名@教室」写在同一行', () => {
  const out = T.parseOcrTimetable(ocrOf([
    ocrLine('星期一', 170, 80, 50, 18),
    ocrLine('星期二', 300, 80, 50, 18),
    ocrLine('星期三', 430, 80, 50, 18),
    ocrLine('第1-2节', 40, 140, 60, 18),
    ocrLine('高等数学A@教A-101', 140, 140, 120, 18),
    ocrLine('1-16周', 140, 166, 50, 16)
  ]), 18);
  assert.equal(out.courses.length, 1);
  assert.equal(out.courses[0].name, '高等数学A');
  assert.equal(out.courses[0].location, '教A-101');
});

t('文字太少或没有星期表头：给出明确提示而不是抛错', () => {
  const few = T.parseOcrTimetable({ width: 100, height: 100, lines: [{ t: '星期一', x: 0, y: 0, w: 10, h: 10 }] }, 18);
  assert.equal(few.courses.length, 0);
  assert.ok(few.warnings[0].indexOf('足够的文字') >= 0);
  const none = T.parseOcrTimetable({ width: 100, height: 100, lines: [
    { t: '高等数学', x: 10, y: 10, w: 50, h: 12 }, { t: '张伟', x: 10, y: 30, w: 30, h: 12 },
    { t: '1-16周', x: 10, y: 50, w: 40, h: 12 }, { t: '教A101', x: 10, y: 70, w: 40, h: 12 }
  ] }, 18);
  assert.equal(none.courses.length, 0);
  assert.ok(none.warnings.some(w => w.indexOf('星期表头') >= 0));
  assert.equal(none.term, null);
  assert.equal(T.parseOcrTimetable(null, 18).courses.length, 0);
});

t('单字表头（一…日）+ 细笔画缺列外推 + 左侧竖排作息时间', () => {
  /* 模拟「一 二 三」漏认、仅认出「四 五 日」，但周一周二有日期号与课程块，且左侧竖排写每节起止时间 */
  const out = T.parseOcrTimetable({
    width: 780, height: 620,
    lines: [
      ocrLine('四', 410, 70, 18, 18),
      ocrLine('五', 510, 70, 18, 18),
      ocrLine('日', 710, 70, 18, 18),
      ocrLine('25 26 27 28 29 30 31', 105, 96, 625, 14),
      ocrLine('1', 28, 140, 14, 16),
      ocrLine('08:00', 18, 160, 38, 13),
      ocrLine('08:45', 18, 176, 38, 13),
      ocrLine('2', 28, 230, 14, 16),
      ocrLine('08:55', 18, 250, 38, 13),
      ocrLine('09:40', 18, 266, 38, 13),
      ocrLine('数据结构', 92, 145, 72, 18),
      ocrLine('1-16周', 92, 170, 52, 15),
      ocrLine('教A-302 · 张明', 92, 192, 86, 15),
      ocrLine('编译原理', 592, 145, 72, 18),
      ocrLine('1-1O周', 592, 170, 52, 15)
    ]
  }, 18);
  assert.equal(out.courses.length, 2, '应外推恢复周一并插值恢复周六：' + JSON.stringify(out.courses));
  const ds = out.courses.find(c => c.name === '数据结构');
  const cp = out.courses.find(c => c.name === '编译原理');
  assert.ok(ds && cp);
  assert.equal(ds.sessions[0].day, 1);
  assert.equal(ds.location, '教A-302');
  assert.equal(ds.teacher, '张明');
  assert.equal(cp.sessions[0].day, 6);
  assert.deepEqual(cp.sessions[0].weeks, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(out.sections && out.sections.length === 2);
  assert.equal(out.sections[0].start, '08:00');
  assert.equal(out.sections[1].end, '09:40');
});

t('视觉彩色卡片检测 detectOcrCells + 无边框跨节顶底留白不腰斩', () => {
  const W = 420, H = 360;
  const rgba = new Uint8ClampedArray(W * H * 4);
  /* 铺浅樱花粉背景 #FDF6F9 */
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = 253; rgba[i * 4 + 1] = 246; rgba[i * 4 + 2] = 249; rgba[i * 4 + 3] = 255;
  }
  const paintRect = (x0, y0, rw, rh, r, g, b) => {
    for (let y = y0; y < y0 + rh && y < H; y++) {
      for (let x = x0; x < x0 + rw && x < W; x++) {
        const k = (y * W + x) * 4;
        rgba[k] = r; rgba[k + 1] = g; rgba[k + 2] = b;
      }
    }
  };
  /* 周一第 1-2 节跨两行的蓝色马卡龙卡片（y=110..260），周二第 1 节粉色单节卡片（y=110..180） */
  paintRect(85, 110, 95, 150, 212, 234, 255);
  paintRect(205, 110, 95, 70, 255, 218, 232);
  const cells = T.detectOcrCells(rgba, W, H);
  assert.equal(cells.length, 2, '应检出两张彩色课程卡片：' + JSON.stringify(cells));

  /* 蓝色跨节卡片内：课名在顶部 y=118，教室·老师在底部 y=236，中间留白 100px */
  const out = T.parseOcrTimetable({
    width: W, height: H, cells,
    lines: [
      ocrLine('Mon', 120, 60, 32, 16),
      ocrLine('Tue', 240, 60, 32, 16),
      ocrLine('Wed', 350, 60, 34, 16),
      ocrLine('1', 28, 138, 14, 16),
      ocrLine('2', 28, 218, 14, 16),
      ocrLine('操作系统', 96, 118, 68, 18),
      ocrLine('@理学楼204 · 陈静', 96, 236, 82, 15),
      ocrLine('大学英语', 214, 122, 68, 18)
    ]
  }, 16);
  assert.equal(out.courses.length, 2, '顶底留白卡片不得腰斩成两门：' + JSON.stringify(out.courses));
  const osCourse = out.courses.find(c => c.name === '操作系统');
  const enCourse = out.courses.find(c => c.name === '大学英语');
  assert.ok(osCourse && enCourse);
  assert.equal(osCourse.sessions[0].day, 1);
  assert.equal(osCourse.sessions[0].start, 1);
  assert.equal(osCourse.sessions[0].end, 2, '跨两行卡片应精准还原为 1-2 节');
  assert.equal(osCourse.location, '理学楼204');
  assert.equal(osCourse.teacher, '陈静');
  assert.equal(enCourse.sessions[0].start, 1);
  assert.equal(enCourse.sessions[0].end, 1);
});

t('繁体表头、中文连续节次（第一二节/第九十节）与跨列同行粘连 els 切分', () => {
  assert.deepEqual(T.ocrPeriodOf('第一二节', true), { start: 1, end: 2 });
  assert.deepEqual(T.ocrPeriodOf('第九十节', true), { start: 9, end: 10 });
  assert.deepEqual(T.ocrPeriodOf('第十一十二節', true), { start: 11, end: 12 });

  const out = T.parseOcrTimetable({
    width: 520, height: 340,
    lines: [
      ocrLine('週一', 150, 60, 42, 18),
      ocrLine('週二', 280, 60, 42, 18),
      ocrLine('禮拜三', 410, 60, 52, 18),
      ocrLine('第一二節', 32, 140, 64, 18),
      /* 周一与周二同一高度的课名被 OCR 粘连成一行，带 els 词块坐标 */
      {
        t: '离散数学 概率统计', x: 135, y: 140, w: 210, h: 18,
        els: [
          { t: '离散', x: 135, y: 140, w: 34, h: 18 },
          { t: '数学', x: 171, y: 140, w: 34, h: 18 },
          { t: '概率', x: 268, y: 140, w: 34, h: 18 },
          { t: '统计', x: 304, y: 140, w: 34, h: 18 }
        ]
      },
      ocrLine('1-16同', 140, 168, 50, 16),
      ocrLine('[1-12]', 272, 168, 50, 16)
    ]
  }, 18);
  assert.equal(out.courses.length, 2);
  const a = out.courses.find(c => c.name === '离散数学');
  const b = out.courses.find(c => c.name === '概率统计');
  assert.ok(a && b);
  assert.equal(a.sessions[0].day, 1);
  assert.equal(a.sessions[0].start, 1);
  assert.equal(a.sessions[0].end, 2);
  assert.equal(a.sessions[0].weeks.length, 16);
  assert.equal(b.sessions[0].day, 2);
  assert.equal(b.sessions[0].weeks.length, 12);
});

console.log('\nWindows 离线 OCR（WinRT 连字符误识为「一」）');

t('WinRT 把连字符认成「一」时仍能解析节次、周次与教室', () => {
  /* 真实 Windows WinRT 中文 OCR 输出：第1一2节 / 1一15周 / 教A一101 / 5一12周 */
  const lines = [
    ocrLine("2026·2027学年第一学期个人课表", 25, 30, 406, 26),
    ocrLine("星期四", 568, 87, 53, 17),
    ocrLine("数据结构", 535, 283, 75, 19),
    ocrLine("1一12周", 536, 337, 50, 14),
    ocrLine("星期五", 700, 87, 53, 17),
    ocrLine("线性代数", 667, 148, 76, 19),
    ocrLine("1一8周", 668, 202, 40, 14),
    ocrLine("教B一302", 667, 225, 60, 15),
    ocrLine("星期六", 831, 87, 54, 17),
    ocrLine("星期日", 963, 87, 52, 17),
    ocrLine("第1一2节", 48, 147, 62, 17),
    ocrLine("第3一4节", 48, 282, 62, 17),
    ocrLine("第5一6节", 48, 417, 62, 17),
    ocrLine("第7一8节", 48, 563, 62, 17),
    ocrLine("第9一1 0节", 43, 698, 71, 17),
    ocrLine("第11一12节", 39, 833, 80, 17),
    ocrLine("星期一", 173, 87, 53, 17),
    ocrLine("高等数学A", 140, 148, 90, 19),
    ocrLine("张伟", 140, 177, 31, 15),
    ocrLine("1一15周", 142, 202, 48, 14),
    ocrLine("教A一101", 140, 225, 59, 15),
    ocrLine("体育（篮球）", 140, 418, 90, 19),
    ocrLine("1一16周（单）", 141, 471, 76, 16),
    ocrLine("大学物理", 272, 283, 76, 19),
    ocrLine("刘洋", 272, 312, 32, 15),
    ocrLine("1一16周", 273, 337, 49, 14),
    ocrLine("理科楼C105", 272, 360, 86, 15),
    ocrLine("形势与政策", 272, 699, 95, 19),
    ocrLine("吴敏", 272, 727, 32, 15),
    ocrLine("5一12周", 273, 753, 49, 14),
    ocrLine("教A一403", 272, 776, 61, 15),
    ocrLine("星期三", 436, 87, 54, 17),
    ocrLine("大学英语（三", 404, 148, 102, 19),
    ocrLine("1一16周", 405, 202, 49, 14),
    ocrLine("外语楼B203", 404, 224, 85, 16),
    ocrLine("程序设计基础", 404, 564, 113, 19),
    ocrLine("周涛", 404, 593, 31, 15),
    ocrLine("1一16周", 405, 618, 49, 14),
    ocrLine("信息楼机房205", 404, 641, 107, 15),
    ocrLine("信楼机房301", 535, 360, 105, 15),
    ocrLine("中国近现代史", 668, 418, 112, 19),
    ocrLine("纲要", 667, 447, 38, 19),
    ocrLine("孙丽", 667, 475, 32, 14),
    ocrLine("1一16周", 668, 500, 49, 14),
    ocrLine("教C一201", 667, 523, 59, 15),
  ];
  const out = T.parseOcrTimetable(ocrOf(lines, 1080, 880), 18);
  assert.equal(out.courses.length, 9, '应解析出 9 门课，实际 ' + out.courses.length);
  assert.deepEqual(out.warnings, []);
  const by = n => out.courses.find(c => c.name === n);
  const math = by('高等数学A');
  assert.ok(math && math.teacher === '张伟' && math.location === '教A-101');
  assert.equal(math.sessions[0].day, 1);
  assert.equal(math.sessions[0].start, 1);
  assert.equal(math.sessions[0].end, 2);
  assert.equal(math.sessions[0].weeks.length, 15);
  const pe = by('体育（篮球）');
  assert.ok(pe && pe.sessions[0].day === 1 && pe.sessions[0].start === 5 && pe.sessions[0].end === 6);
  assert.deepEqual(pe.sessions[0].weeks, [1, 3, 5, 7, 9, 11, 13, 15]);
  const policy = by('形势与政策');
  assert.ok(policy && policy.location === '教A-403' && policy.teacher === '吴敏');
  assert.deepEqual(policy.sessions[0].weeks, [5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(by('大学英语（三').location, '外语楼B203');
  assert.equal(by('数据结构').location, '信楼机房301');
  assert.equal(by('线性代数').location, '教B-302');
});

t('桌面离线 OCR 驱动词距拼接 joinOcrElements 与 dataUrl 解码', () => {
  const nodeOcr = require('../assets/js/node-ocr');
  const joined = nodeOcr.joinOcrElements([
    { t: '高', x: 100, y: 20, w: 16, h: 18 },
    { t: '等', x: 118, y: 20, w: 16, h: 18 },
    { t: '数', x: 136, y: 20, w: 16, h: 18 },
    { t: '学', x: 154, y: 20, w: 16, h: 18 },
    { t: '大', x: 260, y: 20, w: 16, h: 18 },
    { t: '学', x: 278, y: 20, w: 16, h: 18 }
  ]);
  assert.equal(joined, '高等数学 大学');
  const dec = nodeOcr.decodeDataUrl('data:image/png;base64,' + Buffer.alloc(32, 7).toString('base64'));
  assert.ok(dec && dec.ext === '.png' && dec.buf.length === 32);
});

t('PDF 教务列解析：支持全角括号与单双周标注', () => {
  const txt = '高等数学（1-2节）1-16周(单)/场地:一教101/教师:张明/学分:4物理实验(3-4节)2-16周(双)/场地:实验楼202/教师:李华/学分:2';
  const list = T.parseEduPdfColumn(txt, 1, 18);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0].weeks, [1, 3, 5, 7, 9, 11, 13, 15]);
  assert.deepEqual(list[1].weeks, [2, 4, 6, 8, 10, 12, 14, 16]);
});

t('网格解析：一格多课、单双周、单教师与同节次不同周次不去重丢失', () => {
  const rows = [
    ['', '', '', '', '', '', '', ''],
    ['某大学课程表'],
    ['学号：2026001'],
    ['班级：计科1班'],
    ['学期：2026-2027-1'],
    ['说明：测试'],
    ['备注：表头在第8行'],
    ['时段', '节次', '星期一', '星期二', '星期三', '星期四', '星期五', '星期天'],
    ['上午', '第一二节', '高等数学\n张明\n1-8周(单)\n一教101\n线性代数\n李华\n2-8周(双)\n二教202', '', '', '', '', '体育\n王刚\n1-16周\n操场'],
    ['上午', '第三四节', '高等数学\n张明\n9-16周\n一教101', '', '', '', '', '']
  ];
  const out = T.parseGrid(rows, 18);
  assert.equal(out.length, 3);
  const math = out.find(c => c.name === '高等数学');
  const alg = out.find(c => c.name === '线性代数');
  const pe = out.find(c => c.name === '体育');
  assert.ok(math && alg && pe);
  assert.equal(math.teacher, '张明', '单教师无逗号也能提取');
  assert.equal(math.sessions.length, 2, '相邻节次不同周次不应错误合并');
  assert.deepEqual(math.sessions[0].weeks, [1, 3, 5, 7]);
  assert.deepEqual(alg.sessions[0].weeks, [2, 4, 6, 8]);
  assert.equal(pe.sessions[0].day, 7, '星期天应识别为周日');
});

t('Word(.docx) HTML 表格转二维网格（含 rowspan 展开）可被 parseGrid 识别', () => {
  const html = `
    <table>
      <tr><td>节次</td><td>周一</td><td>周二</td><td>周三</td><td>周四</td><td>周五</td></tr>
      <tr><td>1</td><td rowspan="2"><p>离散数学</p><p>刘洋</p><p>1-16周</p><p>教A102</p></td><td></td><td></td><td></td><td></td></tr>
      <tr><td>2</td><td></td><td></td><td></td><td></td></tr>
    </table>`;
  const tables = T.htmlTablesToRows(html);
  assert.equal(tables.length, 1);
  const out = T.parseGrid(tables[0], 18);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, '离散数学');
  assert.equal(out[0].teacher, '刘洋');
  assert.equal(out[0].sessions[0].start, 1);
  assert.equal(out[0].sessions[0].end, 2, 'rowspan=2 应自动合并成 1–2 节');
});

t('bufToText 自动识别 UTF-8 并对 GBK/GB18030 字节流回退解码', () => {
  const utf8 = Buffer.from('高等数学', 'utf8');
  assert.equal(T.bufToText(utf8), '高等数学');
  /* GBK 编码的 "课表" = 0xBF 0xCE 0xB1 0xED */
  const gbk = Uint8Array.from([0xBF, 0xCE, 0xB1, 0xED]);
  assert.equal(T.bufToText(gbk.buffer), '课表');
});

t('WakeUp 课程表（.wakeup_schedule）检测与 5 行 JSON 迁移解析（含单双周/作息/开学日）', () => {
  assert.equal(T.detectType({ name: '2026秋.wakeup_schedule' }), 'wakeup');
  const payload = [
    JSON.stringify({ id: 1, name: '默认作息' }),
    JSON.stringify([
      { node: 1, startTime: '08:00', endTime: '08:45' },
      { node: 2, startTime: '08:55', endTime: '09:40' },
      { node: 3, startTime: '10:00', endTime: '10:45' }
    ]),
    JSON.stringify({ maxWeek: 18, startDate: '2026-9-7', tableName: '大二上' }),
    JSON.stringify([
      { id: 101, courseName: '数据结构', color: '#3F7DA3', note: '带笔记本' },
      { id: 102, courseName: '物理实验', color: '#C86D51', note: '' }
    ]),
    JSON.stringify([
      { id: 101, day: 1, startNode: 1, step: 2, startWeek: 1, endWeek: 16, type: 0, room: '教A302', teacher: '张明' },
      { id: 102, day: 3, startNode: 3, step: 1, startWeek: 1, endWeek: 8, type: 1, room: '实验楼201', teacher: '李华' }
    ])
  ].join('\n');
  const res = T.parseWakeUpSchedule(payload, 18);
  assert.equal(res.courses.length, 2);
  assert.equal(res.term && res.term.start, '2026-09-07');
  assert.equal(res.sections && res.sections.length, 3);
  assert.equal(res.sections[0].start, '08:00');
  const ds = res.courses.find(c => c.name === '数据结构');
  const exp = res.courses.find(c => c.name === '物理实验');
  assert.equal(ds.sessions[0].start, 1);
  assert.equal(ds.sessions[0].end, 2);
  assert.equal(ds.sessions[0].weeks.length, 16);
  assert.deepEqual(exp.sessions[0].weeks, [1, 3, 5, 7], 'type=1 应仅保留单周');
});

t('ICS 日历文件（.ics）检测与解析（支持 RRULE COUNT / INTERVAL 单双周）', () => {
  assert.equal(T.detectType({ name: '课表.ics' }), 'ics');
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'SUMMARY:人工智能导论',
    'LOCATION:计科楼202',
    'DESCRIPTION:教师：刘明',
    'DTSTART:20260907T080000',
    'DTEND:20260907T094000',
    'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  const out = T.parseIcsSchedule(ics, 18);
  assert.equal(out.courses.length, 1);
  assert.equal(out.courses[0].name, '人工智能导论');
  assert.equal(out.courses[0].location, '计科楼202');
  assert.equal(out.courses[0].teacher, '刘明');
  assert.equal(out.courses[0].sessions[0].day, 1);
  assert.equal(out.courses[0].sessions[0].start, 1);
  assert.equal(out.courses[0].sessions[0].end, 2);
  assert.deepEqual(out.courses[0].sessions[0].weeks, [1, 3, 5, 7]);
  assert.equal(out.term && out.term.start, '2026-09-07');
});

t('主流课表软件格式统一导入（拾光 / 小爱 / 超级·纯纯课程表 JSON）', () => {
  assert.equal(T.detectType({ name: 'export.json' }), 'json');
  // 1. 拾光课程表 JSON
  const sg = T.parseThirdPartySchedule(JSON.stringify({
    courses: [{ name: '信号与系统', teacher: '吴迪', position: '东配楼301', day: 2, startSection: 1, endSection: 2, weeks: [1, 2, 3, 4] }],
    timeSlots: [{ number: 1, startTime: '08:00', endTime: '08:45' }, { number: 2, startTime: '08:55', endTime: '09:40' }],
    config: { semesterStartDate: '2026-09-07', semesterTotalWeeks: 18 }
  }), 18);
  assert.equal(sg.courses.length, 1);
  assert.equal(sg.courses[0].name, '信号与系统');
  assert.equal(sg.sections.length, 2);
  assert.equal(sg.term.start, '2026-09-07');

  // 2. 小爱课程表（AISchedule）JSON
  const ai = T.parseThirdPartySchedule(JSON.stringify([
    { name: '数据库原理', teacher: '王芳', position: '计科A102', day: 4, weeks: [1, 3, 5], sections: [{ section: 3 }, { section: 4 }] }
  ]), 18);
  assert.equal(ai.courses.length, 1);
  assert.equal(ai.courses[0].sessions[0].start, 3);
  assert.equal(ai.courses[0].sessions[0].end, 4);
  assert.deepEqual(ai.courses[0].sessions[0].weeks, [1, 3, 5]);

  // 3. 超级 / 纯纯课程表 JSON（courseList + startNode/step + startWeek/endWeek/weekType）
  const sup = T.parseThirdPartySchedule(JSON.stringify({
    courseList: [
      { courseName: '离散数学', teacher: '陈刚', classroom: '教C205', dayOfWeek: 5, startNode: 5, step: 2, startWeek: 2, endWeek: 8, weekType: 2 }
    ]
  }), 18);
  assert.equal(sup.courses.length, 1);
  assert.equal(sup.courses[0].location, '教C205');
  assert.equal(sup.courses[0].sessions[0].start, 5);
  assert.equal(sup.courses[0].sessions[0].end, 6);
  assert.deepEqual(sup.courses[0].sessions[0].weeks, [2, 4, 6, 8]);
});

t('第三方课表非连续节次拆成多个时段', () => {
  const t2 = T.parseThirdPartySchedule(JSON.stringify([
    { name: '高数', day: 1, weeks: [1, 2, 3, 4], sections: [{ section: 1 }, { section: 3 }, { section: 5 }] }
  ]), 18);
  assert.equal(t2.courses[0].sessions.length, 3, '第 1/3/5 节应拆成 3 个时段');
  assert.deepEqual(t2.courses[0].sessions.map(s => [s.start, s.end]), [[1, 1], [3, 3], [5, 5]]);
});

t('全量体检回归：WakeUp 过滤 00:00 占位与 8 位色、樱花备份 JSON 解包、备忘多格式导入修复', () => {
  const wkText = [
    JSON.stringify({ courseLen: 45 }),
    JSON.stringify([
      { node: 1, startTime: '08:00', endTime: '08:45' },
      { node: 2, startTime: '08:55', endTime: '09:40' },
      { node: 3, startTime: '00:00', endTime: '00:00' }
    ]),
    JSON.stringify({ startDate: '2026-09-07', maxWeek: 18 }),
    JSON.stringify([{ id: 1, courseName: '高数', color: '#ff3f7da3' }]),
    JSON.stringify([{ id: 1, day: 1, startNode: 1, step: 2, startWeek: 1, endWeek: 16, type: 0, room: '教101', teacher: '王' }])
  ].join('\n');
  const wk = T.parseWakeUpSchedule(wkText, 18);
  assert.equal(wk.sections.length, 2, '应剔除 00:00-00:00 占位节次');
  assert.equal(wk.courses[0].color, '#3f7da3', '应支持 #AARRGGBB 8 位色');

  const sakuraBackup = JSON.stringify({
    app: 'sakura-schedule',
    db: {
      activeScheduleId: 's1',
      schedules: [{ id: 's1', name: '备份表', startDate: '2026-09-07', totalWeeks: 18, sections: [{ no: 1, start: '08:00', end: '08:45' }] }],
      courses: [{ id: 'c1', scheduleId: 's1', name: '线代', sessions: [{ day: 2, start: 1, end: 2, weeks: [1, 2] }] }]
    }
  });
  const s3 = T.parseThirdPartySchedule(sakuraBackup, 18);
  assert.equal(s3.courses.length, 1);
  assert.equal(s3.courses[0].name, '线代');

  const MI = require('../assets/js/memo-importer.js');
  const mdRes = MI.parseText('- [ ] 📝 写作业');
  assert.equal(mdRes.items[0].text, '📝 写作业', '普通 emoji 不应被非 Unicode 字符类破坏');
  assert.equal(mdRes.items[0].priority, 0, '普通 emoji 不应误标为紧急');

  const tdJson = MI.parseJSON(JSON.stringify([{ content: '提交报告', priority: 4, due: { date: '2026-05-01', datetime: '2026-05-01T10:30:00' } }]));
  assert.equal(tdJson.items[0].due, '2026-05-01');
  assert.equal(tdJson.items[0].dueTime, '10:30');
  assert.equal(tdJson.items[0].priority, 2);

  const tdCsv = MI.parseCSV('TYPE,CONTENT,DESCRIPTION,PRIORITY,DATE\nsection,分组名,,,\ntask,写论文,第一章,4,2026-05-02');
  assert.equal(tdCsv.items.length, 1);
  assert.equal(tdCsv.items[0].text, '写论文');
  assert.equal(tdCsv.items[0].note, '第一章');
  assert.equal(tdCsv.items[0].priority, 0, 'Todoist p4 应映射为普通优先级');

  const icsRes = MI.parseICS('BEGIN:VCALENDAR\r\nBEGIN:VTODO\r\nSUMMARY:Test\\\\nPath\r\nDUE:20260501T163000Z\r\nBEGIN:VALARM\r\nDESCRIPTION:Alarm text\r\nEND:VALARM\r\nEND:VTODO\r\nEND:VCALENDAR');
  assert.equal(icsRes.items[0].text, 'Test\\nPath', 'RFC5545 双反斜杠 + n 应还原为字面 \\n');
  assert.equal(icsRes.items[0].note, '', 'VALARM 内 DESCRIPTION 不应泄漏到主任务备注');
  const expLocal = new Date('2026-05-01T16:30:00Z');
  const pad2 = n => String(n).padStart(2, '0');
  assert.equal(icsRes.items[0].due, expLocal.getFullYear() + '-' + pad2(expLocal.getMonth() + 1) + '-' + pad2(expLocal.getDate()));
  assert.equal(icsRes.items[0].dueTime, pad2(expLocal.getHours()) + ':' + pad2(expLocal.getMinutes()));
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
