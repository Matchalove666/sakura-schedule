/* domain.test.js — 用 node 直接跑：node tests/domain.test.js */
const D = require('../assets/js/domain.js');
const assert = require('node:assert/strict');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

console.log('\n周次表达式');
t('1-16 → 16 周', () => assert.deepEqual(D.parseWeeks('1-16', 18), Array.from({length:16},(_,i)=>i+1)));
t('单周 → 1,3,5', () => assert.deepEqual(D.parseWeeks('1-5 单周', 18), [1,3,5]));
t('双周中文括号', () => assert.deepEqual(D.parseWeeks('第2-8周（双）', 18), [2,4,6,8]));
t('离散 + 顿号', () => assert.deepEqual(D.parseWeeks('1、3, 5；12', 18), [1,3,5,12]));
t('超界裁剪', () => assert.deepEqual(D.parseWeeks('1-30', 18), Array.from({length:18},(_,i)=>i+1)));
t('全学期', () => assert.deepEqual(D.parseWeeks('全学期', 18).length, 18));
t('空值', () => assert.deepEqual(D.parseWeeks('', 18), []));
t('摘要单双', () => assert.equal(D.summarizeWeeks('1-15单', 18), '1–15 周 · 单周'));
t('摘要范围', () => assert.equal(D.summarizeWeeks('1-16', 18), '1–16 周'));
t('摘要离散', () => assert.equal(D.summarizeWeeks('1,2,4,7', 18), '1、2、4、7 周'));

console.log('\n学期与周');
const sem = { name: '测试', startDate: '2026-09-07', totalWeeks: 18 };
t('开学日 = 第1周', () => assert.equal(D.weekOf(sem, new Date(2026, 8, 7)), 1));
t('周二同周', () => assert.equal(D.weekOf(sem, new Date(2026, 10, 17)), 11));
t('周一/周日对齐', () => {
  const ds = D.weekDates(sem, 11);
  assert.equal(D.ymd(ds[0]), '2026-11-16');
  assert.equal(D.ymd(ds[6]), '2026-11-22');
});
t('开学日不在周一也能归一', () => {
  const s2 = { startDate: '2026-09-09', totalWeeks: 18 };
  assert.equal(D.weekOf(s2, new Date(2026, 8, 7)), 1);
});
t('进度 0~1', () => {
  const p = D.semesterProgress(sem, new Date(2026, 10, 17));
  assert.ok(p > 0.5 && p < 1);
});

console.log('\n冲突与布局');
const sections = D.DEFAULT_SECTIONS;
const courses = [
  { id: 'a', name: 'A', sessions: [{ id: 's1', weeks: [1,2,3], day: 1, start: 1, end: 2 }] },
  { id: 'b', name: 'B', sessions: [{ id: 's2', weeks: [2,4], day: 1, start: 2, end: 3 }] },
  { id: 'c', name: 'C', sessions: [{ id: 's3', weeks: [5], day: 1, start: 1, end: 4 }] }
];
t('重叠且同周 → 冲突', () => {
  const set = D.findConflicts(courses);
  assert.deepEqual([...set].sort(), ['a','b']);
});
t('相邻不冲突', () => {
  const set = D.findConflicts([
    { id: 'x', sessions: [{ weeks: [1], day: 2, start: 1, end: 2 }] },
    { id: 'y', sessions: [{ weeks: [1], day: 2, start: 3, end: 4 }] }
  ]);
  assert.equal(set.size, 0);
});
t('普通周次课程非本周不保留（不淡化）', () => {
  const blocks = D.weekBlocks(courses, 4, { includeAll: true });
  assert.equal(blocks.find(x => x.courseId === 'a'), undefined);
});
t('明确单双周课程非本周保留并淡化', () => {
  const odd = { id: 'odd', sessions: [{ weeks: [1, 3, 5, 7], day: 2, start: 1, end: 2 }] };
  const blocks = D.weekBlocks([odd], 4, { includeAll: true });
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].dim, true);
});
t('车道分配：三门叠在一起 → 3 道', () => {
  const blocks = D.weekBlocks([
    { id: 'p', sessions: [{ weeks: [1], day: 3, start: 1, end: 2 }] },
    { id: 'q', sessions: [{ weeks: [1], day: 3, start: 1, end: 3 }] },
    { id: 'r', sessions: [{ weeks: [1], day: 3, start: 2, end: 4 }] }
  ], 1, { includeAll: false });
  assert.equal(Math.max(...blocks.map(b => b.lanes)), 3);
});

console.log('\n今日状态');
const today = new Date(2026, 10, 17, 10, 20); // 周二 10:20
const sems = { startDate: '2026-09-07', totalWeeks: 18, sections };
const cs = [
  { id: 'm', name: '高数', sessions: [{ id: 's1', weeks: [11], day: 2, start: 1, end: 2 }] },
  { id: 'n', name: '英语', sessions: [{ id: 's2', weeks: [11], day: 2, start: 3, end: 4 }] }
];
t('课间识别下一节', () => {
  const st = D.nowState(cs, sections, sems, new Date(2026, 10, 17, 9, 50));
  assert.equal(st.kind, 'before');
  assert.equal(st.next.course.name, '英语');
});
t('上课中进度', () => {
  const st = D.nowState(cs, sections, sems, new Date(2026, 10, 17, 10, 20));
  assert.equal(st.kind, 'class');
  assert.equal(st.current.course.name, '英语');
  assert.ok(st.progress > 0 && st.progress < 1);
  assert.equal(st.next, null);
});
t('停课后 nowState 按发生计算（不再显示已取消的课）', () => {
  const ov = [{ sessionId: 's2', date: '2026-11-17', kind: 'cancel' }];
  const st = D.nowState(cs, sections, sems, new Date(2026, 10, 17, 10, 20), ov);
  assert.equal(st.kind, 'done');
  assert.equal(st.list.length, 1);
});
t('调课后 nowState 按调整后的时间计算', () => {
  const ov = [{ sessionId: 's2', date: '2026-11-17', kind: 'move', start: '19:00', end: '20:40', location: 'B-203' }];
  const st = D.nowState(cs, sections, sems, new Date(2026, 10, 17, 10, 20), ov);
  assert.equal(st.kind, 'before');
  assert.equal(st.next.course.name, '英语');
  assert.equal(st.next.start, '19:00');
  assert.equal(st.next.location, 'B-203');
});

console.log('\n临时单次调整');
const oSem = { startDate: '2026-09-07', totalWeeks: 18, sections };
const oCourse = {
  id: 'oc', name: '临时课',
  sessions: [{ id: 'os1', weeks: [11, 12], day: 4, start: 5, end: 6, location: 'B-201' }]
};
const oMove = [{ sessionId: 'os1', date: '2026-11-19', kind: 'move', start: '19:00', end: '20:40', location: 'B-203' }];
const oWeek = D.weekOccurrences(oSem, [oCourse], 11, oMove, { includeAll: false });
t('改时间：映射到 19:00 的节次坐标', () => {
  assert.equal(oWeek.list.length, 1);
  assert.equal(oWeek.list[0].posStart, 9);
  assert.equal(oWeek.list[0].posEnd, 11);
  assert.equal(oWeek.list[0].location, 'B-203');
  assert.equal(oWeek.list[0].moved, true);
});
t('取消：当天只进 cancelled', () => {
  const o = D.weekOccurrences(oSem, [oCourse], 11, [{ sessionId: 'os1', date: '2026-11-19', kind: 'cancel' }], { includeAll: false });
  assert.equal(o.list.length, 0);
  assert.equal(o.cancelled.length, 1);
});
t('别的周不受影响', () => {
  const o = D.weekOccurrences(oSem, [oCourse], 12, oMove, { includeAll: false });
  assert.equal(o.list.length, 1);
  assert.equal(o.list[0].moved, false);
  assert.equal(o.list[0].start, '13:30');
});
t('改时间后今日状态认新时间', () => {
  const st = D.stateFromList(oWeek.list, new Date(2026, 10, 19, 19, 10), 11, 18);
  assert.equal(st.kind, 'class');
  assert.equal(st.current.start, '19:00');
});
t('日期不同不会串', () => {
  const d = D.dayOccurrences(oSem, [oCourse], new Date(2026, 10, 20), oMove);
  assert.equal(d.list.length, 0);
});

console.log('\n节次调整');
t('增加节数：按上一节时长 + 10 分钟课间顺延', () => {
  const base = [
    { no: 1, start: '08:00', end: '08:45' },
    { no: 2, start: '08:55', end: '09:40' }
  ];
  const out = D.resizeSections(base, 4);
  assert.equal(out.length, 4);
  assert.equal(out[2].start, '09:50');
  assert.equal(out[2].end, '10:35');
  assert.equal(out[3].no, 4);
});
t('减少节数：截断并重排编号', () => {
  const out = D.resizeSections(D.DEFAULT_SECTIONS, 5);
  assert.equal(out.length, 5);
  assert.equal(out[4].no, 5);
  assert.equal(out[4].start, D.DEFAULT_SECTIONS[4].start);
});
t('数量不变时返回独立副本，不改原数组', () => {
  const out = D.resizeSections(D.DEFAULT_SECTIONS, D.DEFAULT_SECTIONS.length);
  assert.equal(out.length, D.DEFAULT_SECTIONS.length);
  assert.notEqual(out, D.DEFAULT_SECTIONS);
  assert.notEqual(out[0], D.DEFAULT_SECTIONS[0]);
});
t('空数组也能生成指定节数', () => {
  const out = D.resizeSections([], 3);
  assert.equal(out.length, 3);
  assert.equal(out[0].start, '08:00');
});
t('加到很多节时时间不重叠、不倒序（排不下则少几节）', () => {
  const out = D.resizeSections(D.DEFAULT_SECTIONS, 20);
  assert.ok(out.length >= D.DEFAULT_SECTIONS.length);
  assert.ok(out.length <= 20);
  for (let i = 1; i < out.length; i++) {
    assert.ok(
      D.hmToMin(out[i].start) >= D.hmToMin(out[i - 1].end),
      '第 ' + (i + 1) + ' 节开始早于上一节结束：' + out[i].start + ' < ' + out[i - 1].end
    );
    assert.ok(D.hmToMin(out[i].end) > D.hmToMin(out[i].start), '第 ' + (i + 1) + ' 节时长为 0');
  }
});

console.log('\nCSV');
const csv = [
  '课程,教师,教室,星期,开始节次,结束节次,周次,备注',
  '数据结构,张明,教A302,周一,1,2,1-16,',
  '数据结构,张明,教A302,周三,3,4,1-16,',
  '高等数学,李慧,教B101,周二,1,2,"1-16,单周",带教材'
].join('\n');
const parsed = D.csvToCourses(csv, 18);
t('按课程名合并多时段', () => {
  assert.equal(parsed.courses.length, 2);
  assert.equal(parsed.courses[0].sessions.length, 2);
  assert.equal(parsed.courses[0].sessions[0].day, 1);
});
t('带引号字段与单周', () => {
  const c = parsed.courses.find(x => x.name === '高等数学');
  assert.deepEqual(c.sessions[0].weeks, [1,3,5,7,9,11,13,15]);
  assert.equal(c.note, '带教材');
});
t('导出再导入一致', () => {
  const out = D.coursesToCSV(parsed.courses);
  const back = D.csvToCourses(out, 18);
  assert.equal(back.courses.length, 2);
  assert.equal(back.courses.reduce((n, c) => n + c.sessions.length, 0), 3);
});
t('缺表头报警', () => {
  const r = D.csvToCourses('a,b,c\n1,2,3', 18);
  assert.equal(r.courses.length, 0);
  assert.ok(r.warnings.length);
});

console.log('\n分享码 / ICS');
const schedule = { name: '2026 秋', startDate: '2026-09-07', totalWeeks: 18, courses: parsed.courses };
const code = D.encodeShare(schedule);
t('编码是可粘贴的短码', () => {
  assert.ok(code.startsWith('SAKURA1-'));
  assert.ok(code.length < 2000);
});
t('解码还原课程与周次', () => {
  const back = D.decodeShare(code, 18);
  assert.equal(back.courses.length, 2);
  const gaoshu = back.courses.find(c => c.name === '高等数学');
  assert.deepEqual(gaoshu.sessions[0].weeks, [1,3,5,7,9,11,13,15]);
});
t('分享码完整克隆：节次时间与外观随码往返', () => {
  const src = {
    name: '大二上学期', startDate: '2026-09-07', totalWeeks: 18,
    sections: [{ no: 1, start: '08:00', end: '08:45' }, { no: 2, start: '08:50', end: '09:35' }],
    style: { itemHeight: 100, showTeacher: true, colorHue: 320 },
    courses: [{ name: '高等数学', teacher: '李', color: '#3F7DA3', note: '', sessions: [{ day: 1, start: 1, end: 2, weeks: [1,2,3], location: '教A101', teacher: '' }] }]
  };
  const c = D.encodeShare(src);
  const back = D.decodeShare(c, 30);
  assert.equal(back.name, '大二上学期');
  assert.equal(back.startDate, '2026-09-07');
  assert.equal(back.totalWeeks, 18);
  assert.equal(back.sections.length, 2);
  assert.equal(back.sections[0].start, '08:00');
  assert.equal(back.sections[1].end, '09:35');
  assert.equal(back.style.itemHeight, 100);
  assert.equal(back.style.colorHue, 320);
});
t('无节次/外观的码也能解码（节次为空、外观为 null）', () => {
  const back = D.decodeShare(code, 18);
  assert.ok(!back.sections || back.sections.length === 0);
  assert.equal(back.style, null);
});
t('坏码给明确错误', () => {
  assert.throws(() => D.decodeShare('SAKURA1-@@@', 18));
});
t('坏码的报错是友好中文，不暴露浏览器异常', () => {
  assert.throws(() => D.decodeShare('SAKURA1-乱码乱码', 18), /分享码格式不对/);
  assert.throws(() => D.decodeShare('SAKURA1-xxx', 18), /分享码格式不对/);
});
t('ICS 含事件且转义', () => {
  const ics = D.toICS({ ...sems, name: '秋' }, [{ id:'z', name:'A, B; C', sessions:[{weeks:[1,2],day:1,start:1,end:2}] }]);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:A\\, B\\; C'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
});
t('ICS 导出应用单日调课与停课 overrides', () => {
  const sem2 = { ...sems, name: '秋' };
  const crs = [{ id: 'z', name: 'A', sessions: [{ id: 's', weeks: [1, 2], day: 1, start: 1, end: 2, location: 'A1' }] }];
  const ics = D.toICS(sem2, crs, null, [
    { sessionId: 's', date: '2026-09-07', kind: 'cancel' },
    { sessionId: 's', date: '2026-09-14', kind: 'move', start: '19:00', end: '20:40', location: 'B2' }
  ]);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.ok(ics.includes('DTSTART:20260914T190000'));
  assert.ok(ics.includes('DTEND:20260914T204000'));
  assert.ok(ics.includes('LOCATION:B2'));
});
t('XLS 是 Excel 表格并转义中文与特殊字符', () => {
  const xls = D.coursesToXLS([{ id:'z', name:'高数<1>&"', note:'带教材', sessions:[{ day:1, start:1, end:2, weeks:[1,2], location:'A<B', teacher:'王"老师' }] }]);
  assert.ok(xls.startsWith('<?xml version="1.0"'));
  assert.ok(xls.includes('ss:Name="课表"'));
  assert.ok(xls.includes('高数&lt;1&gt;&amp;&quot;'));
  assert.ok(xls.includes('A&lt;B'));
  assert.ok(xls.includes('王&quot;老师'));
  assert.equal((xls.match(/<Row>/g) || []).length, 2); // 表头 + 1 个时间段
});

console.log('\n节次越界钳制');
t('sessionSpan 越界节次夹到最后一节', () => {
  const sp = D.sessionSpan(D.DEFAULT_SECTIONS, { start: 11, end: 13 });
  assert.equal(sp.start, '19:55');
  assert.equal(sp.end, '22:20');
  assert.equal(sp.startMin, 1195);
  assert.equal(sp.endMin, 1340);
});
t('越界课程的 occurrence 仍有有效时间', () => {
  const c = { id: 'cx', scheduleId: 'sch', name: '晚间课', teacher: '', location: '', color: '#333333', note: '', sessions: [{ id: 'sx', day: 1, start: 11, end: 13, weeks: [1], location: '', teacher: '' }] };
  const w = D.weekOccurrences({ startDate: '2026-09-07', totalWeeks: 18, sections: D.DEFAULT_SECTIONS }, [c], 1, [], { includeAll: false });
  assert.equal(w.list.length, 1);
  assert.equal(w.list[0].startMin, 1195);
  assert.equal(w.list[0].endMin, 1340);
  assert.equal(w.list[0].start, '19:55');
  assert.equal(w.list[0].end, '22:20');
});

console.log('\n调课不淡化');
const mSem = { startDate: '2026-09-07', totalWeeks: 18, sections: D.DEFAULT_SECTIONS };
const mCourse = { id: 'mc', scheduleId: 'sch', name: '单周课', teacher: '', location: '', color: '#333333', note: '', sessions: [{ id: 'ms1', day: 1, start: 1, end: 2, weeks: [1, 3, 5, 7, 9, 11, 13, 15, 17], location: '', teacher: '' }] };
t('调课到偶数周：不淡化、时间正确', () => {
  const w = D.weekOccurrences(mSem, [mCourse], 12, [{ sessionId: 'ms1', date: '2026-11-23', kind: 'move', start: '19:00', end: '20:40' }], { includeAll: true });
  assert.equal(w.list.length, 1);
  assert.equal(w.list[0].moved, true);
  assert.equal(w.list[0].dim, false);
  assert.equal(w.list[0].start, '19:00');
  assert.equal(w.list[0].end, '20:40');
});
t('调课到偶数周：includeAll=false 也包含', () => {
  const w = D.weekOccurrences(mSem, [mCourse], 12, [{ sessionId: 'ms1', date: '2026-11-23', kind: 'move', start: '19:00', end: '20:40' }], { includeAll: false });
  assert.equal(w.list.length, 1);
  assert.equal(w.list[0].dim, false);
});
t('无调课时单周课在偶数周仍淡化', () => {
  const w = D.weekOccurrences(mSem, [mCourse], 12, [], { includeAll: true });
  assert.equal(w.list.length, 1);
  assert.equal(w.list[0].dim, true);
  assert.equal(w.list[0].moved, false);
  assert.equal(w.list[0].start, '08:00');
});

console.log('\n非本周淡化仅限明确单双周');
t('isOddEvenWeeks 识别单双周', () => {
  assert.equal(D.isOddEvenWeeks([1, 3, 5, 7]), true);
  assert.equal(D.isOddEvenWeeks([2, 4, 6, 8]), true);
  assert.equal(D.isOddEvenWeeks([1, 2, 3, 4]), false);
  assert.equal(D.isOddEvenWeeks([1, 4, 7, 10]), false);
  assert.equal(D.isOddEvenWeeks([5]), false);
});
t('普通周次课程紧邻下周会上也不淡化', () => {
  const c = { id: 'rg', scheduleId: 'sch', name: '后半学期', teacher: '', location: '', color: '#333333', note: '', sessions: [{ id: 'rg1', day: 1, start: 1, end: 2, weeks: [9, 10, 11, 12], location: '', teacher: '' }] };
  const w = D.weekOccurrences(mSem, [c], 8, [], { includeAll: true });
  assert.equal(w.list.length, 0);
  const w9 = D.weekOccurrences(mSem, [c], 9, [], { includeAll: true });
  assert.equal(w9.list.length, 1);
  assert.equal(w9.list[0].dim, false);
});
t('单周课程在双周淡化显示', () => {
  const w = D.weekOccurrences(mSem, [mCourse], 2, [], { includeAll: true });
  assert.equal(w.list.length, 1);
  assert.equal(w.list[0].dim, true);
});
t('双周课程在单周淡化显示', () => {
  const c = { id: 'ev', scheduleId: 'sch', name: '双周课', teacher: '', location: '', color: '#333333', note: '', sessions: [{ id: 'ev1', day: 2, start: 3, end: 4, weeks: [2, 4, 6, 8, 10, 12, 14, 16], location: '', teacher: '' }] };
  const w = D.weekOccurrences(mSem, [c], 3, [], { includeAll: true });
  assert.equal(w.list.length, 1);
  assert.equal(w.list[0].dim, true);
});
t('分散周次（非单双周）翻到非紧邻周：隐藏', () => {
  const c = { id: 'sc', scheduleId: 'sch', name: '分散课', teacher: '', location: '', color: '#333333', note: '', sessions: [{ id: 'ss1', day: 1, start: 1, end: 2, weeks: [1, 4, 7, 10], location: '', teacher: '' }] };
  const w = D.weekOccurrences(mSem, [c], 2, [], { includeAll: true });
  assert.equal(w.list.length, 0, '第2周：下周(3)不上，不应显示');
});
t('分散周次（非单双周）紧邻上一周也不再淡化', () => {
  const c = { id: 'sc2', scheduleId: 'sch', name: '分散课2', teacher: '', location: '', color: '#333333', note: '', sessions: [{ id: 'ss2', day: 1, start: 1, end: 2, weeks: [1, 4, 7, 10], location: '', teacher: '' }] };
  const w = D.weekOccurrences(mSem, [c], 3, [], { includeAll: true });
  assert.equal(w.list.length, 0);
});

t('起始日默认周一保持原顺序', () => {
  assert.deepEqual(D.reorderDays(1, 7, 1), [1, 2, 3, 4, 5, 6, 7]);
});
t('起始日周日循环重排', () => {
  assert.deepEqual(D.reorderDays(1, 7, 7), [7, 1, 2, 3, 4, 5, 6]);
});
t('起始日周三循环重排', () => {
  assert.deepEqual(D.reorderDays(1, 7, 3), [3, 4, 5, 6, 7, 1, 2]);
});
t('起始日超出裁剪范围时保持原顺序', () => {
  assert.deepEqual(D.reorderDays(1, 5, 7), [1, 2, 3, 4, 5]);
});
t('裁剪范围内起始日生效', () => {
  assert.deepEqual(D.reorderDays(2, 6, 4), [4, 5, 6, 2, 3]);
});

console.log('\n连堂课提醒合并');

function mkRemindItems(list) {
  return list.map(x => ({
    course: { id: x.cid, name: x.cid },
    session: { id: x.sid || (x.cid + '-' + x.startMin), day: x.day, start: 1, end: 1 },
    day: x.day,
    dateStr: x.dateStr,
    start: D.minToHM(x.startMin),
    end: D.minToHM(x.endMin),
    startMin: x.startMin,
    endMin: x.endMin
  }));
}

t('同一门课拆成 3 节，合并为一段（只在第一节提醒）', () => {
  const out = D.mergeAdjacentSessions(mkRemindItems([
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 480, endMin: 525 },
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 535, endMin: 580 },
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 600, endMin: 645 }
  ]));
  assert.equal(out.length, 1);
  assert.equal(out[0].startMin, 480, '开始时间应取第一节');
  assert.equal(out[0].endMin, 645, '结束时间应取最后一节');
  assert.equal(out[0].mergedCount, 3);
});

t('整段一条课不合并，保持原样', () => {
  const out = D.mergeAdjacentSessions(mkRemindItems([
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 480, endMin: 645 }
  ]));
  assert.equal(out.length, 1);
  assert.equal(out[0].mergedCount, 1);
  assert.equal(out[0].endMin, 645);
});

t('相邻但不同课程不合并', () => {
  const out = D.mergeAdjacentSessions(mkRemindItems([
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 480, endMin: 525 },
    { cid: 'B', day: 1, dateStr: '2026-12-07', startMin: 535, endMin: 580 }
  ]));
  assert.equal(out.length, 2);
});

t('同一门课上午与下午相隔很远，不合并', () => {
  const out = D.mergeAdjacentSessions(mkRemindItems([
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 480, endMin: 580 },
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 900, endMin: 990 }
  ]));
  assert.equal(out.length, 2);
});

t('同一门课不同天不合并', () => {
  const out = D.mergeAdjacentSessions(mkRemindItems([
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 480, endMin: 525 },
    { cid: 'A', day: 3, dateStr: '2026-12-09', startMin: 535, endMin: 580 }
  ]));
  assert.equal(out.length, 2);
});

t('合并后按日期与时间排序', () => {
  const out = D.mergeAdjacentSessions(mkRemindItems([
    { cid: 'A', day: 3, dateStr: '2026-12-09', startMin: 600, endMin: 645 },
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 535, endMin: 580 },
    { cid: 'A', day: 1, dateStr: '2026-12-07', startMin: 480, endMin: 525 }
  ]));
  assert.equal(out.length, 2);
  assert.equal(out[0].dateStr, '2026-12-07');
  assert.equal(out[0].startMin, 480);
  assert.equal(out[0].endMin, 580, '同一天相邻两条应合并');
  assert.equal(out[1].dateStr, '2026-12-09');
});

console.log('\n智能调整（smartSections）');

t('45 分钟一节 + 10 分钟课间：早上板块排满', () => {
  const r = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '11:40' }] });
  assert.equal(r.ok, true);
  assert.equal(r.total, 4);
  assert.deepEqual(r.sections.map(s => s.start + '-' + s.end), ['08:00-08:45', '08:55-09:40', '10:00-10:45', '10:55-11:40']);
  assert.equal(r.counts[0], 4);
  assert.equal(r.sections[3].no, 4);
});

t('三个板块连续编号，各自从板块开始时间起排', () => {
  const r = D.smartSections({ duration: 45, breakMin: 10, blocks: [
    { start: '08:00', end: '11:40' }, { start: '13:30', end: '18:00' }, { start: '19:00', end: '22:20' }
  ] });
  assert.equal(r.ok, true);
  assert.equal(r.total, 12);
  assert.deepEqual(r.counts, [4, 5, 3]);
  assert.equal(r.sections[4].start, '13:30');
  assert.equal(r.sections[9].start, '19:00');
  assert.deepEqual(r.sections.map(s => s.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

t('结束时间前放不下就少排一节，不会超出板块', () => {
  const r = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '09:50' }] });
  assert.equal(r.total, 2);
  assert.equal(r.sections[1].end, '09:40');
  const r2 = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '09:30' }] });
  assert.equal(r2.total, 1);
});

t('课间为 0 时连续排课', () => {
  const r = D.smartSections({ duration: 40, breakMin: 0, blocks: [{ start: '09:00', end: '11:00' }] });
  assert.equal(r.total, 3);
  assert.deepEqual(r.sections.map(s => s.start + '-' + s.end), ['09:00-09:40', '09:40-10:20', '10:20-11:00']);
});

t('板块排不下 0 节或时间非法时该板块跳过；全排不出返回错误', () => {
  const r = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '08:30' }, { start: '10:00', end: '09:00' }] });
  assert.equal(r.ok, false);
  assert.equal(r.total, 0);
  assert.ok(r.error.length > 0);
  const r2 = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '08:30' }, { start: '14:00', end: '15:40' }] });
  assert.equal(r2.ok, true);
  assert.equal(r2.total, 2);
  assert.deepEqual(r2.counts, [0, 2]);
});

t('总节数超过 20 节上限时报错', () => {
  const r = D.smartSections({ duration: 30, breakMin: 0, blocks: [{ start: '00:00', end: '23:00' }] });
  assert.equal(r.ok, false);
  assert.ok(/20 节/.test(r.error));
  assert.equal(r.total, 46);
});

t('时长非法时报错', () => {
  assert.equal(D.smartSections({ duration: 0, breakMin: 10, blocks: [{ start: '08:00', end: '10:00' }] }).ok, false);
  assert.equal(D.smartSections({ duration: 200, breakMin: 10, blocks: [{ start: '08:00', end: '10:00' }] }).ok, false);
  assert.equal(D.smartSections({ duration: 45, breakMin: 200, blocks: [{ start: '08:00', end: '10:00' }] }).ok, false);
});

t('大课间自动推断：08:00–11:40 + 45分钟/10分钟课间 → 第2节后 20 分钟大课间', () => {
  const r = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '11:40' }] });
  assert.equal(r.ok, true);
  assert.equal(r.total, 4);
  assert.deepEqual(r.sections.map(s => s.start + '-' + s.end), [
    '08:00-08:45', '08:55-09:40', '10:00-10:45', '10:55-11:40'
  ]);
  assert.deepEqual(r.bigBreaks, [{ after: 2, minutes: 20 }]);
});

t('正好排满时无大课间（板块结束时间 = 最后一节结束）', () => {
  const r = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '11:30' }] });
  assert.equal(r.ok, true);
  assert.equal(r.total, 4);
  assert.deepEqual(r.sections.map(s => s.start), ['08:00', '08:55', '09:50', '10:45']);
  assert.deepEqual(r.bigBreaks, []);
});

t('每个板块独立推断大课间（下午块也能推断）', () => {
  const r = D.smartSections({
    duration: 45, breakMin: 10,
    blocks: [{ start: '08:00', end: '11:40' }, { start: '14:00', end: '16:45' }]
  });
  assert.equal(r.ok, true);
  assert.equal(r.total, 7);
  assert.deepEqual(r.bigBreaks, [{ after: 2, minutes: 20 }, { after: 6, minutes: 20 }]);
});

t('节数不足 3 节时不推断大课间', () => {
  const r = D.smartSections({ duration: 45, breakMin: 10, blocks: [{ start: '08:00', end: '10:15' }] });
  assert.equal(r.ok, true);
  assert.equal(r.total, 2);
  assert.deepEqual(r.bigBreaks, []);
});

t('stoppedFrom：从指定周起停课（周视图虚化保留，提醒/今日视图不再触发）', () => {
  const sem = { startDate: '2026-09-07', totalWeeks: 18, sections: D.DEFAULT_SECTIONS };
  const courses = [{
    id: 'c-stop', name: '概论',
    sessions: [{ id: 's-stop', day: 1, start: 1, end: 2, weeks: [1, 2, 3, 4, 5, 6], stoppedFrom: 4 }]
  }];
  const w3 = D.weekOccurrences(sem, courses, 3, []);
  assert.equal(w3.list.length, 1);
  assert.equal(w3.list[0].dim, false);
  assert.equal(w3.list[0].stopped, false);

  const w4Grid = D.weekOccurrences(sem, courses, 4, [], { includeAll: true });
  assert.equal(w4Grid.list.length, 1);
  assert.equal(w4Grid.list[0].dim, true);
  assert.equal(w4Grid.list[0].stopped, true);

  const w4Actual = D.weekOccurrences(sem, courses, 4, [], { includeAll: false });
  assert.equal(w4Actual.list.length, 0, '实际待上/提醒列表不应再包含已停课课程');
  assert.equal(w4Actual.cancelled.length, 0, '永久停课不应混入单日临时取消列表');

  /* 单双周课从第 5 周停课后，第 4 周不应再出现淡化预告 */
  const oddCourse = [{
    id: 'c-odd-stop', name: '单周实验',
    sessions: [{ id: 's-odd-stop', day: 2, start: 3, end: 4, weeks: [1, 3, 5, 7, 9], stoppedFrom: 5 }]
  }];
  const w4Odd = D.weekOccurrences(sem, oddCourse, 4, [], { includeAll: true });
  assert.equal(w4Odd.list.length, 0, '单双周停课前一周不应再残留淡化预告块');

  /* toICS 不导出已停课的周次 */
  const ics = D.toICS(sem, oddCourse, new Date('2026-03-02T00:00:00Z'), []);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2, '停课前仅第 1/3 周应导出 ICS');
});

t('全量体检回归：parseYMD 非法日期、混合周次奇偶、边界节次分道、分享码教室与尾随文本', () => {
  assert.equal(D.parseYMD('2026-02-30'), null, '2 月 30 日应判非法返回 null');
  assert.deepEqual(D.parseWeeks('1-8周,9-16周(单)', 18), [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15]);
  const wb = D.weekBlocks([
    { id: 'a', name: 'A', sessions: [{ id: 'sa', day: 1, start: 1, end: 2, weeks: [1] }] },
    { id: 'b', name: 'B', sessions: [{ id: 'sb', day: 1, start: 2, end: 3, weeks: [1] }] }
  ], 1);
  assert.equal(wb.length, 2);
  assert.equal(wb[0].lanes, 2, '共享第 2 节的两门课应分成 2 道');
  assert.equal(wb[1].lanes, 2);
  assert.notEqual(wb[0].lane, wb[1].lane);

  const code = D.encodeShare({
    name: '测试', startDate: '2026-03-02', totalWeeks: 18,
    courses: [{ name: '高数', location: '教101', sessions: [{ day: 1, start: 1, end: 2, weeks: [1], location: '' }] }]
  });
  const dec = D.decodeShare('这是我的课表：' + code + ' 快导入吧！');
  assert.equal(dec.courses[0].sessions[0].location, '教101', '分享码应回落携带课程级教室');
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败\n');
process.exit(fail ? 1 : 0);
