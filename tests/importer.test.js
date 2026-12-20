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

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
