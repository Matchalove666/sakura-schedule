/* edu.test.js — 教务系统导入（强智 / 新正方）解析与流程单测：node tests/edu.test.js */
const assert = require('node:assert/strict');
const Edu = require('../assets/js/edu.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

/* ------------------------------ 强智样本 ------------------------------ */
const QZ_HTML = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>个人课表</title></head><body>
<table id="kbtable" border="1"><tbody>
  <tr><th>节次</th><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th><th>星期五</th><th>星期六</th><th>星期日</th></tr>
  <tr><th>第1-2节<br>08:30-10:00</th>
    <td>
      <div class="kbcontent">大学英语<br>
        <font title="老师">王老师</font><br>
        <font title="教室">外语楼302</font><br>
        <font title="周次(节次)">1-16(周) 1-2节</font>
      </div>
      <div class="kbcontent" style="display: none;">大学英语<br><font title="老师">王老师</font></div>
    </td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td>
      <div class="kbcontent">高等数学<br>
        <font title="老师">张老师</font><br>
        <font title="教室">教一101</font><br>
        <font title="周次(节次)">3-15(单周) 1-2节</font>
      </div>
    </td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td>
  </tr>
  <tr><th>第3-4节<br>10:20-11:50</th>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td>
      <div class="kbcontent">大学物理<br>
        <span title="老师">周老师</span><br>
        <span title="教室">物理楼501</span><br>
        <span title="周次(节次)">1-16(周)</span>
        ---------------------<br>
        计算机网络<br>
        <span title="老师">吴老师</span><br>
        <span title="教室">信息楼201</span><br>
        <span title="周次(节次)">5-15,17(周)</span>
      </div>
    </td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td>
  </tr>
  <tr><th>第9-10节<br>19:00-20:30</th>
    <td><div class="kbcontent">&nbsp;</div></td><td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td><td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">&nbsp;</div></td><td><div class="kbcontent">&nbsp;</div></td>
    <td><div class="kbcontent">大学物理实验<br><font title="老师">孙老师</font><br><font title="教室">实验楼201</font><br><font title="周次(节次)">10-17(周) 9-10节</font></div></td>
  </tr>
</tbody></table></body></html>`;

/* 老版强智：单元格里直接是 <div>纯文本</div>，周次带 [节次]，同格两个 div 两门课 */
const QZ_OLD_HTML = `<table id="kbtable"><tr><td>第1-2节</td>
  <td><div>高等数学<br>张老师<br>1-16周[1-2节]<br>教一101</div></td>
  <td><div>大学英语<br>王老师<br>2-16周(双)[1-2节]<br>外语楼302</div><div>体育<br>刘老师<br>1-16周[1-2节]<br>体育馆</div></td>
</tr></table>`;

/* 节次栏带单节时间的强智页面（少数学校） */
const QZ_TIME_HTML = `<table id="kbtable">
  <tr><th>节次</th><th>星期一</th><th>星期二</th></tr>
  <tr><th>第1节<br>08:00-08:45</th><td><div class="kbcontent">语文<br><font title="老师">李老师</font><br><font title="教室">101</font><br><font title="周次(节次)">1-16周</font></div></td><td><div class="kbcontent">&nbsp;</div></td></tr>
  <tr><th>第2节<br>08:50-09:35</th><td><div class="kbcontent">&nbsp;</div></td><td><div class="kbcontent">数学<br><font title="老师">赵老师</font><br><font title="教室">102</font><br><font title="周次(节次)">1-16周</font></div></td></tr>
</table>`;

console.log('\n地址与协议');
t('识别教务系统协议', () => {
  assert.equal(Edu.detectProtocol('http://jw.abc.edu.cn/jsxsd/'), 'qz');
  assert.equal(Edu.detectProtocol('https://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html'), 'zf_new');
  assert.equal(Edu.detectProtocol('https://jw.abc.edu.cn/xtgl/login_slogin.html'), 'zf_new');
  assert.equal(Edu.detectProtocol('http://jw.abc.edu.cn/jsxsd/xskb/xskb_list.do'), 'qz');
  assert.equal(Edu.detectProtocol('https://jw.hualixy.edu.cn/sso/ddlogin'), 'zf_new', '新正方 SSO 登录不误判为服务大厅');
  assert.equal(Edu.detectProtocol('https://example.com/'), '');
});
t('规范化强智地址', () => {
  const a = Edu.normalizeEduUrl('qz', 'jw.abc.edu.cn/jsxsd/xsMain.jsp');
  assert.equal(a.base, 'http://jw.abc.edu.cn/jsxsd');
  assert.equal(a.loginUrl, 'http://jw.abc.edu.cn/jsxsd/');
  const b = Edu.normalizeEduUrl('qz', 'http://jw.abc.edu.cn/');
  assert.equal(b.base, 'http://jw.abc.edu.cn/jsxsd');
  const c = Edu.normalizeEduUrl('qz', 'http://jw.abc.edu.cn/yckjxy_jsxsd/index.jsp');
  assert.equal(c.base, 'http://jw.abc.edu.cn/yckjxy_jsxsd');
  assert.equal(Edu.normalizeEduUrl('qz', ''), null);
});
t('规范化新正方地址', () => {
  const a = Edu.normalizeEduUrl('zf_new', 'https://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html');
  assert.equal(a.base, 'https://jw.abc.edu.cn/jwglxt');
  assert.equal(a.loginUrl, 'https://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html');
  const b = Edu.normalizeEduUrl('zf_new', 'https://jw.abc.edu.cn/xtgl/login_slogin.html');
  assert.equal(b.base, 'https://jw.abc.edu.cn');
  assert.equal(b.loginUrl, 'https://jw.abc.edu.cn/xtgl/login_slogin.html');
  const c = Edu.normalizeEduUrl('zf_new', 'https://jw.abc.edu.cn/');
  assert.equal(c.loginUrl, 'https://jw.abc.edu.cn/xtgl/login_slogin.html');
});

console.log('\n周次 / 节次解析');
t('周次文本解析（范围 / 单双周 / 多段）', () => {
  assert.deepEqual(Edu.parseWeeksText('1-16周'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  assert.deepEqual(Edu.parseWeeksText('第1-16周(单)'), [1, 3, 5, 7, 9, 11, 13, 15]);
  assert.deepEqual(Edu.parseWeeksText('第2-16周(双)'), [2, 4, 6, 8, 10, 12, 14, 16]);
  assert.deepEqual(Edu.parseWeeksText('1-8周,10-16周'), [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16]);
  assert.deepEqual(Edu.parseWeeksText('5-15,17(周)'), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17]);
  assert.deepEqual(Edu.parseWeeksText(''), []);
});
t('节次文本解析（含 0102 与时间剔除）', () => {
  assert.deepEqual(Edu.parseSectionSpec('1-2节'), [{ start: 1, end: 2 }]);
  assert.deepEqual(Edu.parseSectionSpec('0102'), [{ start: 1, end: 2 }]);
  assert.deepEqual(Edu.parseSectionSpec('3-4,6-7'), [{ start: 3, end: 4 }, { start: 6, end: 7 }]);
  assert.deepEqual(Edu.parseSectionSpec('第3节 08:30-10:00'), [{ start: 3, end: 3 }]);
  assert.deepEqual(Edu.parseSectionSpec('第1-2节<br>08:30-10:00'.replace(/<[^>]+>/g, ' ')), [{ start: 1, end: 2 }]);
});
t('中文节次标签与课程文字节次解析', () => {
  assert.deepEqual(Edu.parseSectionSpec('第一二节'), [{ start: 1, end: 2 }]);
  assert.deepEqual(Edu.parseSectionSpec('第三四节'), [{ start: 3, end: 4 }]);
  assert.deepEqual(Edu.parseSectionSpec('第五节'), [{ start: 5, end: 5 }]);
  assert.deepEqual(Edu.parseSectionSpec('第七八节'), [{ start: 7, end: 8 }]);
  assert.deepEqual(Edu.parseSectionSpec('第九十节'), [{ start: 9, end: 10 }]);
  assert.deepEqual(Edu.parseSectionSpec('第十一二节'), [{ start: 11, end: 12 }]);
  assert.deepEqual(Edu.parseSectionSpec('第十一十二节'), [{ start: 11, end: 12 }]);
  assert.deepEqual(Edu.parseSectionSpec('第五至七节'), [{ start: 5, end: 7 }]);
  assert.deepEqual(Edu.parseSectionSpec('[05-06-07]节'), [{ start: 5, end: 7 }]);
  const t = Edu.parseQzTimeText('1-16周 第五至七节');
  assert.deepEqual([t.start, t.end], [5, 7]);
  assert.equal(t.weeks.length, 16);
  const t2 = Edu.parseQzTimeText('1-16(周)[05-06-07]节');
  assert.deepEqual([t2.start, t2.end], [5, 7]);
  assert.equal(t2.weeks.length, 16);
});

console.log('\n强智解析');
t('强智标准页面：多课分隔、单双周、周日、隐藏层去重', () => {
  const r = Edu.parseQiangzhiTimetable(QZ_HTML);
  assert.equal(r.error, undefined);
  assert.equal(r.courses.length, 5);
  const eng = r.courses.find(c => c.name === '大学英语');
  assert.equal(eng.teacher, '王老师');
  assert.equal(eng.location, '外语楼302');
  assert.equal(eng.sessions.length, 1);
  assert.deepEqual([eng.sessions[0].day, eng.sessions[0].start, eng.sessions[0].end], [1, 1, 2]);
  assert.equal(eng.sessions[0].weeks.length, 16);
  const math = r.courses.find(c => c.name === '高等数学');
  assert.deepEqual(math.sessions[0].weeks, [3, 5, 7, 9, 11, 13, 15]);
  const net = r.courses.find(c => c.name === '计算机网络');
  assert.ok(net && net.sessions[0].weeks.includes(17) && !net.sessions[0].weeks.includes(16));
  assert.deepEqual([net.sessions[0].start, net.sessions[0].end], [3, 4]);
  const physLab = r.courses.find(c => c.name === '大学物理实验');
  assert.equal(physLab.sessions[0].day, 7);
  assert.deepEqual([physLab.sessions[0].start, physLab.sessions[0].end], [9, 10]);
  assert.equal(r.sections, null);
  assert.ok(r.warnings.some(w => w.indexOf('逐节时间') >= 0));
});
t('强智老版页面：纯文本格子、[节次]、双周、同格两门课', () => {
  const r = Edu.parseQiangzhiTimetable(QZ_OLD_HTML);
  assert.equal(r.courses.length, 3);
  const pe = r.courses.find(c => c.name === '体育');
  assert.ok(pe && pe.teacher === '刘老师' && pe.location === '体育馆');
  assert.equal(pe.sessions[0].day, 2);
  assert.deepEqual([pe.sessions[0].start, pe.sessions[0].end], [1, 2]);
  const eng = r.courses.find(c => c.name === '大学英语');
  assert.deepEqual(eng.sessions[0].weeks, [2, 4, 6, 8, 10, 12, 14, 16]);
});
t('强智单节时间列可还原逐节作息', () => {
  const r = Edu.parseQiangzhiTimetable(QZ_TIME_HTML);
  assert.equal(r.courses.length, 2);
  assert.equal(r.sections.length, 2);
  assert.deepEqual(r.sections[0], { no: 1, start: '08:00', end: '08:45' });
  assert.deepEqual(r.sections[1], { no: 2, start: '08:50', end: '09:35' });
});
t('强智登录页识别', () => {
  const r = Edu.parseQiangzhiTimetable('<html><body><input type=password name=pwd><input type=submit value=登录></body></html>');
  assert.equal(r.error, 'LOGIN');
  assert.equal(Edu.looksLikeLogin('<html><input type="password" name="password"></html>', 'http://x/'), true);
  assert.equal(Edu.looksLikeLogin(QZ_HTML, 'http://x/jsxsd/xskb/xskb_list.do'), false);
});
t('强智中文行标签：表头不偏移、课程文字节次优先', () => {
  const qzCourse = (name, teacher, room, time) => '<div class="kbcontent">' +
    '<font title="课程">' + name + '</font><br>' +
    '<font title="教师">' + teacher + '</font><br>' +
    '<font title="教室">' + room + '</font><br>' +
    '<font title="周次(节次)">' + time + '</font></div>';
  const days = ['一', '二', '三', '四', '五', '六', '日'];
  const rows = [
    ['第一二节', '08:00-09:40', '学术论文写作', '张老师', '博学楼101', '1-16周'],
    ['第三四节', '10:00-11:40', '实变函数', '李老师', '博学楼201', '1-16周'],
    ['第五节', '14:10-14:55', '国际交流英语', '王老师', '博学楼301', '1-16周'],
    ['第七八节', '16:10-17:50', '宏观经济学', '赵老师', '博学楼208', '1-16周 第五至七节'],
    ['第九十节', '18:40-20:20', '宏观经济学', '赵老师', '博学楼200', '1-16周'],
    ['第十一二节', '20:30-22:10', '健康与养生', '陈老师', '博学楼401', '1-16周']
  ];
  let html = '<table id="kbtable"><tr><td><div class="kbcontent">节次</div></td>' +
    days.map(d => '<td>星期' + d + '</td>').join('') + '</tr>';
  rows.forEach((r, i) => {
    html += '<tr><td>' + r[0] + '<br>' + r[1] + '</td>';
    for (let d = 0; d < 7; d++) html += '<td>' + (d === i ? qzCourse(r[2], r[3], r[4], r[5]) : '') + '</td>';
    html += '</tr>';
  });
  html += '</table>';
  const r = Edu.parseQiangzhiTimetable(html);
  assert.equal(r.courses.length, 5);
  const paper = r.courses.find(c => c.name === '学术论文写作');
  assert.deepEqual([paper.sessions[0].start, paper.sessions[0].end], [1, 2]);
  const eng = r.courses.find(c => c.name === '国际交流英语');
  assert.deepEqual([eng.sessions[0].start, eng.sessions[0].end], [5, 5]);
  const macro = r.courses.find(c => c.name === '宏观经济学');
  assert.deepEqual([macro.sessions[0].start, macro.sessions[0].end], [5, 7]);
  assert.deepEqual([macro.sessions[1].start, macro.sessions[1].end], [9, 10]);
  const health = r.courses.find(c => c.name === '健康与养生');
  assert.deepEqual([health.sessions[0].start, health.sessions[0].end], [11, 12]);
});
t('强智新版：展示态 kbcontent1 + 隐藏明细 kbcontent 合并出老师与地点', () => {
  /* 新版强智每格两个 div：展示态 kbcontent1 只有课名+周次；display:none 的 kbcontent 才有老师/教室明细 */
  const cell = '<div class="kbcontent1" style="display: block;">病理学<br><font title="周次(节次)">1-16(周)</font></div>' +
    '<div class="kbcontent" style="display: none;">病理学<br><font title="老师">张三</font><br><font title="教室">博学楼304</font><br><font title="周次(节次)">1-16(周)[05-06-07]节</font></div>';
  const days = ['一', '二', '三', '四', '五', '六', '日'];
  let html = '<table id="kbtable"><tr><th>节次</th>' + days.map(d => '<th>星期' + d + '</th>').join('') + '</tr>';
  html += '<tr><td>第五六节<br>14:00-15:40</td>' + days.map((d, i) => '<td>' + (i === 0 ? cell : '') + '</td>').join('') + '</tr>';
  html += '<tr><td>第十一十二节<br>19:00-20:40</td>' + days.map((d, i) =>
    '<td>' + (i === 1 ? '<div class="kbcontent">健康与养生<br>陈老师<br>1-16(周)<br>勤学楼105<br>[11-12]节</div>' : '') + '</td>').join('') + '</tr>';
  html += '</table>';
  const r = Edu.parseQiangzhiTimetable(html);
  assert.equal(r.courses.length, 2, '同格的展示态和隐藏明细不能算成两门课');
  const path = r.courses.find(c => c.name === '病理学');
  assert.ok(path, '病理学要能认出来');
  assert.equal(path.teacher, '张三');
  assert.equal(path.location, '博学楼304');
  assert.deepEqual([path.sessions[0].start, path.sessions[0].end], [5, 7], '课程文字写了 [05-06-07]节 就以它为准');
  const health = r.courses.find(c => c.name === '健康与养生');
  assert.equal(health.location, '勤学楼105');
  assert.equal(health.teacher, '陈老师');
  assert.deepEqual([health.sessions[0].start, health.sessions[0].end], [11, 12], '「第十一十二节」是 11–12 节');
});

console.log('\n新正方解析');
const ZF_DATA = {
  kbList: [
    { kcmc: '高等数学', xm: '张老师', cdmc: '教一101', xqj: '1', jcs: '1-2节', zcd: '1-16周', xqmc: '主校区', xqh_id: '1' },
    { kcmc: '大学英语', xm: '王老师', cdmc: '外语楼308', xqj: 3, jcs: '3-4,6-7', zcd: '2-16周(单)', xqmc: '主校区' },
    { kcmc: '数据结构', xm: '李老师', cdmc: '信息楼B205', xqj: '5', jcs: '0102', zcd: '第1-8周,10-16周' },
    { kcmc: '线性代数', xm: '陈老师', cdmc: '教二205', xqj: '2', jcs: '3-4节', zcd: '1-16周(双)' },
    null,
    { kcmc: '', xm: '空名' }
  ]
};
t('新正方课表 JSON：多种节次/周次写法与空项', () => {
  const r = Edu.parseZhengfangData(ZF_DATA, { xnm: '2026', xqm: '3' });
  assert.equal(r.courses.length, 4);
  const eng = r.courses.find(c => c.name === '大学英语');
  assert.equal(eng.sessions.length, 2);
  assert.deepEqual(eng.sessions.map(s => [s.start, s.end]), [[3, 4], [6, 7]]);
  assert.deepEqual(eng.sessions[0].weeks, [3, 5, 7, 9, 11, 13, 15]);
  const ds = r.courses.find(c => c.name === '数据结构');
  assert.deepEqual([ds.sessions[0].start, ds.sessions[0].end], [1, 2]);
  assert.equal(ds.sessions[0].weeks.length, 15);
  assert.ok(r.meta.campus.includes('主校区'));
});
t('新正方查询页下拉 / 校历 / 逐节作息', () => {
  const idx = Edu.parseZhengfangIndex('<select id="xnm"><option value="2025">2025</option><option value="2026" selected>2026</option></select><select id="xqm"><option value="12">2</option><option value="3" selected>1</option></select><select id="xqh_id"><option value="2" selected>东校区</option></select>');
  assert.deepEqual(idx, { xnm: '2026', xqm: '3', xqhId: '2' });
  const cal = Edu.parseZhengfangCalendar([{ zs: '1', rq: '2026-09-14/2026-09-20' }, { zs: '16', rq: '2026-12-28/2027-01-03' }]);
  assert.deepEqual(cal, { start: '2026-09-14', end: '2027-01-03', weeks: 16 });
  const per = Edu.parseZhengfangPeriods([{ jcmc: '1', qssj: '8:00', jssj: '08:45' }, { jcmc: '2', qssj: '08:55', jssj: '09:40:00' }]);
  assert.deepEqual(per, [{ no: 1, start: '08:00', end: '08:45' }, { no: 2, start: '08:55', end: '09:40' }]);
  assert.equal(Edu.parseZhengfangPeriods([{ jcmc: '1', qssj: '08:00', jssj: '08:45' }, { jcmc: '3', qssj: '10:00', jssj: '10:45' }]), null);
});
t('新正方学期猜测', () => {
  assert.deepEqual(Edu.guessZhengfangTerm(new Date(2026, 8, 20)), { xnm: '2026', xqm: '3' });
  assert.deepEqual(Edu.guessZhengfangTerm(new Date(2026, 2, 5)), { xnm: '2025', xqm: '12' });
  assert.deepEqual(Edu.guessZhengfangTerm(new Date(2026, 0, 10)), { xnm: '2025', xqm: '3' });
});

console.log('\n请求编排（模拟 request）');
(async () => {
  await ta('新正方完整流程：查学期 → 读课表 → 校历 → 逐节作息', async () => {
    const calls = [];
    const idxHtml = '<select id="xnm"><option value="2026" selected>2026</option></select><select id="xqm"><option value="3" selected>1</option><option value="12">2</option></select><select id="xqh_id"><option value="2">东校区</option></select>';
    const kb = JSON.stringify({ kbList: [{ kcmc: '高等数学', xm: '张老师', cdmc: '教一101', xqj: '1', jcs: '1-2节', zcd: '1-16周', xqmc: '东校区', xqh_id: '2' }] });
    const cal = JSON.stringify([{ zs: '1', rq: '2026-09-14/2026-09-20' }, { zs: '3', rq: '2026-09-28/2026-10-04' }]);
    const per = JSON.stringify([{ jcmc: '1', qssj: '08:00', jssj: '08:45' }, { jcmc: '2', qssj: '08:55', jssj: '09:40' }]);
    const request = async o => {
      calls.push(o.method + ' ' + o.url + ' ' + (o.body || ''));
      if (/XskbcxIndex/.test(o.url)) return { status: 200, body: idxHtml, url: o.url };
      if (/cxXsKb/.test(o.url)) return { status: 200, body: kb, url: o.url };
      if (/ZcByXnxq/.test(o.url)) return { status: 200, body: cal, url: o.url };
      if (/cxRjc/.test(o.url)) return { status: 200, body: per, url: o.url };
      return { status: 404, body: '', url: o.url };
    };
    const r = await Edu.fetchZhengfangTimetable({ base: 'https://jw.abc.edu.cn/jwglxt', request });
    assert.equal(r.courses.length, 1);
    assert.equal(r.sections.length, 2);
    assert.deepEqual(r.term, { start: '2026-09-14', end: '2026-10-04', weeks: 3 });
    assert.equal(r.warnings.length, 0);
    assert.ok(calls.some(c => c.indexOf('POST https://jw.abc.edu.cn/jwglxt/kbcx/xskbcx_cxXsKb.html?gnmkdm=N2151 xnm=2026&xqm=3') === 0));
    assert.ok(calls.some(c => c.indexOf('POST https://jw.abc.edu.cn/jwglxt/kbcx/xskbcx_cxRjc.html?gnmkdm=N2151 xnm=2026&xqm=3&xqh_id=2') === 0));
  });
  await ta('新正方登录失效时报 LOGIN', async () => {
    const request = async o => ({ status: 200, body: '<html>请重新登录 <input type="password" name="password"></html>', url: 'https://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html' });
    await assert.rejects(() => Edu.fetchZhengfangTimetable({ base: 'https://jw.abc.edu.cn/jwglxt', request }), e => e.code === 'LOGIN');
  });
  await ta('新正方首选入口 404 时回退到 cxXsgrkb.html', async () => {
    const kb = JSON.stringify({ kbList: [{ kcmc: '大学物理', xm: '周老师', cdmc: '物理楼', xqj: '4', jcs: '5-6节', zcd: '1-8周' }] });
    const request = async o => {
      if (/XskbcxIndex/.test(o.url)) return { status: 200, body: '<html>no select</html>', url: o.url };
      if (/cxXsKb\.html/.test(o.url)) return { status: 404, body: '', url: o.url };
      if (/cxXsgrkb\.html/.test(o.url)) return { status: 200, body: kb, url: o.url };
      return { status: 404, body: '', url: o.url };
    };
    const r = await Edu.fetchZhengfangTimetable({ base: 'https://jw.abc.edu.cn/jwglxt', request });
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].name, '大学物理');
  });
  await ta('强智完整流程与登录失效', async () => {
    let used = [];
    const request = async o => {
      used.push(o.method + ' ' + o.url);
      if (/xskb_list\.do/.test(o.url)) return { status: 200, body: QZ_HTML, url: o.url };
      return { status: 404, body: '', url: o.url };
    };
    const r = await Edu.fetchQiangzhiTimetable({ base: 'http://jw.abc.edu.cn/jsxsd', request });
    assert.equal(r.courses.length, 5);
    assert.ok(used[0].indexOf('GET http://jw.abc.edu.cn/jsxsd/xskb/xskb_list.do') === 0);
    const loginReq = async () => ({ status: 200, body: '<html><form><input type="password" name="password"></form></html>', url: 'http://jw.abc.edu.cn/jsxsd/' });
    await assert.rejects(() => Edu.fetchQiangzhiTimetable({ base: 'http://jw.abc.edu.cn/jsxsd', request: loginReq }), e => e.code === 'LOGIN');
  });

  /* ------------------------------ 服务大厅 / CAS ------------------------------ */
  t('服务大厅/CAS 协议识别', () => {
    assert.equal(Edu.detectProtocol('https://icas.jnu.edu.cn/cas/login'), 'servicehall');
    assert.equal(Edu.detectProtocol('https://ehall.xxx.edu.cn'), 'servicehall');
    assert.equal(Edu.detectProtocol('https://auth4.jnu.edu.cn/cas_auth/public/casLogin'), 'servicehall');
    assert.equal(Edu.detectProtocol('https://jw.abc.edu.cn/jsxsd/'), 'qz');
    assert.equal(Edu.detectProtocol('https://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html'), 'zf_new');
  });

  t('其余主流教务系统协议识别', () => {
    assert.equal(Edu.detectProtocol('http://jw.abc.edu.cn/eams/login.action'), 'wisedu');
    assert.equal(Edu.detectProtocol('http://urp.abc.edu.cn/loginAction.do'), 'urp');
    assert.equal(Edu.detectProtocol('http://jw.abc.edu.cn/kingo/login'), 'kingo');
    assert.equal(Edu.detectProtocol('http://jw.abc.cn/fanya/chaoxing'), 'chaoxing');
    // 不误判
    assert.equal(Edu.detectProtocol('http://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html'), 'zf_new');
    assert.equal(Edu.detectProtocol('http://jw.abc.edu.cn/jsxsd/'), 'qz');
  });

  t('其余主流教务系统地址规范化（通用流程）', () => {
    const n = Edu.normalizeEduUrl('wisedu', 'jw.abc.edu.cn/eams/login.action');
    assert.equal(n.protocol, 'wisedu');
    assert.equal(n.loginUrl, 'http://jw.abc.edu.cn/eams/login.action');
    assert.equal(n.base, 'http://jw.abc.edu.cn');
  });

  t('服务大厅地址规范化', () => {
    const n = Edu.normalizeEduUrl('servicehall', 'jw.jnu.edu.cn');
    assert.equal(n.protocol, 'servicehall');
    assert.equal(n.loginUrl, 'http://jw.jnu.edu.cn');
    assert.equal(n.base, 'http://jw.jnu.edu.cn');
  });

  t('星期值解析（数字/中文/英文）', () => {
    assert.equal(Edu.parseDayValue(1), 1);
    assert.equal(Edu.parseDayValue('一'), 1);
    assert.equal(Edu.parseDayValue('星期五'), 5);
    assert.equal(Edu.parseDayValue('Mon'), 1);
    assert.equal(Edu.parseDayValue('7'), 7);
    assert.equal(Edu.parseDayValue('日'), 7);
    assert.equal(Edu.parseDayValue('周六'), 6);
    assert.equal(Edu.parseDayValue('abc'), 0);
  });

  t('服务大厅多形态 JSON 解析', () => {
    const cases = [
      { kbList: [{ kcmc: '高等数学', xm: '张', cdmc: 'A101', xqj: '1', jcs: '1-2节', zcd: '1-16周' }] },
      { code: 0, data: { list: [{ courseName: '大学英语', teacherName: '王', room: 'B202', weekday: '2', section: '3-4', weeks: '2-16(双)' }] } },
      { result: { rows: [{ name: '数据结构', teacher: '李', location: 'C303', day: 3, startSection: 5, endSection: 6, weeks: [1, 3, 5, 7] }] } },
      { items: [{ title: '物理', instructor: '陈', place: 'D404', xingqi: '四', jcStart: 1, jcEnd: 2, weekRange: '1-8周' }] }
    ];
    const expect = [
      { name: '高等数学', day: 1, s: 1, e: 2, n: 16 },
      { name: '大学英语', day: 2, s: 3, e: 4, n: 8 },
      { name: '数据结构', day: 3, s: 5, e: 6, n: 4 },
      { name: '物理', day: 4, s: 1, e: 2, n: 8 }
    ];
    cases.forEach((c, i) => {
      const r = Edu.parseServiceHallData(c);
      assert.equal(r.courses.length, 1, 'case ' + i);
      const cr = r.courses[0];
      assert.equal(cr.name, expect[i].name);
      assert.equal(cr.sessions[0].day, expect[i].day);
      assert.equal(cr.sessions[0].start, expect[i].s);
      assert.equal(cr.sessions[0].end, expect[i].e);
      assert.equal(cr.sessions[0].weeks.length, expect[i].n);
    });
  });

  t('服务大厅解析：无课表数据时不误报', () => {
    const r = Edu.parseServiceHallData({ a: 1, user: { name: '张三' } });
    assert.equal(r.courses.length, 0);
    assert.equal(r.error, 'NO_COURSES');
  });

  await ta('服务大厅编排：从捕获响应里挑出课表', async () => {
    const captured = [
      { url: 'https://jw.jnu.edu.cn/api/user', body: JSON.stringify({ name: '张三' }) },
      { url: 'https://jw.jnu.edu.cn/api/kb', body: JSON.stringify({ kbList: [{ kcmc: '高数', xm: '张', cdmc: 'A101', xqj: 1, jcs: '1-2节', zcd: '1-16周' }] }) }
    ];
    const r = await Edu.fetchServiceHallTimetable({ captured });
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].name, '高数');
    assert.equal(r.meta.sourceUrl, 'https://jw.jnu.edu.cn/api/kb');
    // 全是无关 JSON：给明确错误
    await assert.rejects(() => Edu.fetchServiceHallTimetable({ captured: [{ url: 'x', body: '{"a":1}' }] }), e => e.code === 'PARSE');
    // 没有捕获数据：CAPTURE 错误
    await assert.rejects(() => Edu.fetchServiceHallTimetable({ captured: [] }), e => e.code === 'CAPTURE');
  });

  t('服务大厅网页表格解析', () => {
    const html = '<html><body><table border="1">' +
      '<tr><th>节次</th><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th><th>星期五</th><th>星期六</th><th>星期日</th></tr>' +
      '<tr><th>第1-2节<br>08:30-10:05</th>' +
      '<td>08063061<br>自动化专业概论[01]<br>姚琦、阿榜<br>1-15周<br>实验楼 C105</td>' +
      '<td>01040002<br>体育Ⅱ<br>李明<br>1-16周<br>田径场</td>' +
      '<td></td><td></td><td></td><td></td><td></td></tr>' +
      '<tr><th>第3-4节<br>10:20-11:55</th>' +
      '<td>07009378<br>大学生心理成长<br>王芳<br>1-8周<br>教学楼 A203</td>' +
      '<td></td><td></td><td></td><td></td><td></td><td></td></tr>' +
      '</table></body></html>';
    const r = Edu.parseServiceHallHtml(html);
    assert.equal(r.courses.length, 3);
    const c1 = r.courses.find(c => c.name === '自动化专业概论');
    assert.ok(c1, '应解析出自动化专业概论');
    assert.equal(c1.sessions[0].day, 1);
    assert.equal(c1.sessions[0].start, 1);
    assert.equal(c1.sessions[0].end, 2);
    assert.equal(c1.sessions[0].weeks.length, 15);
    assert.equal(c1.teacher, '姚琦、阿榜');
    assert.equal(c1.location, '实验楼 C105');
    const c2 = r.courses.find(c => c.name === '体育Ⅱ');
    assert.equal(c2.sessions[0].day, 2);
  });

  t('服务大厅网页表格：一格多课拆分', () => {
    const html = '<table><tr><th>节次</th><th>星期一</th></tr>' +
      '<tr><th>第1-2节</th><td>08063061<br>自动化概论[01]<br>张三、李四<br>1-8周<br>A101<br>01040002<br>体育Ⅱ<br>王五<br>9-16周<br>田径场</td></tr></table>';
    const r = Edu.parseServiceHallHtml(html);
    assert.equal(r.courses.length, 2);
    const c1 = r.courses.find(c => c.name === '自动化概论');
    assert.equal(c1.location, 'A101');
    assert.equal(c1.sessions[0].weeks.length, 8);
    const c2 = r.courses.find(c => c.name === '体育Ⅱ');
    assert.equal(c2.location, '田径场');
    assert.equal(c2.sessions[0].weeks.length, 8);
  });

  t('服务大厅网页表格：无表格时不误报', () => {
    const r = Edu.parseServiceHallHtml('<html><body><div>没有表格</div></body></html>');
    assert.equal(r.error, 'NO_TABLE');
    assert.equal(r.courses.length, 0);
  });

  await ta('服务大厅编排：JSON 没课表时退回网页表格', async () => {
    const html = '<html><body><table><tr><th>节次</th><th>星期一</th></tr>' +
      '<tr><th>第1-2节</th><td>大学英语<br>王老师<br>1-16周<br>A101</td></tr>' +
      '</table></body></html>';
    // captured 里只有无关 JSON，html 里有课表表格 → 应回退到 HTML
    const r = await Edu.fetchServiceHallTimetable({ captured: [{ url: 'x', body: '{"a":1}' }], html: html });
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].name, '大学英语');
    assert.equal(r.meta.source, 'html');
  });

  t('周次位图解析', () => {
    assert.deepEqual(Edu.parseWeeksBitmap('000000000000001'), [15]);
    assert.deepEqual(Edu.parseWeeksBitmap('111111111111111111'), Array.from({ length: 18 }, (_, i) => i + 1));
    assert.deepEqual(Edu.parseWeeksBitmap('01100000000000000000'), [2, 3]);
    assert.equal(Edu.parseWeeksBitmap('abc'), null);
  });

  t('学期开始日期提取（XQKSRQ）', () => {
    const term = Edu.findTerm({ datas: { cxxljc: { rows: [{ XQKSRQ: '2026-09-06 00:00:00', ZJXZC: 18, ZZC: 20 }] } } });
    assert.deepEqual(term, { start: '2026-09-06', weeks: 18, end: '2027-01-09' });
  });

  t('暨大风格 JSON（大写字段 + 周次位图 + YPSJDD 多时段）', () => {
    const body = JSON.stringify({ datas: { xskcb: { totalSize: 2, rows: [
      { KCM: '自动化专业概论', KCH: '08063061', SKJS: '邓慧', JASMC: '实C205', SKXQ: '4', KSJC: '9', JSJC: '10', SKZC: '000000000000001', YPSJDD: '1-15周,17-18周 星期一 第1节-第2节 实C105,15周 星期四 第9节-第10节 实C205' },
      { KCM: '复变函数与积分变换', KCH: '07010122', SKJS: '张扬名', JASMC: '教304', SKXQ: '1', KSJC: '7', JSJC: '8', SKZC: '111111111111111111' }
    ] } } });
    const r = Edu.parseServiceHallData(body);
    assert.equal(r.courses.length, 2);
    const c1 = r.courses.find(c => c.name === '自动化专业概论');
    assert.equal(c1.sessions.length, 2, 'YPSJDD 应拆出两个时段');
    assert.equal(c1.sessions[0].day, 1);
    assert.equal(c1.sessions[0].weeks.length, 17, '1-15 + 17-18');
    const c2 = r.courses.find(c => c.name === '复变函数与积分变换');
    assert.equal(c2.sessions.length, 1);
    assert.equal(c2.sessions[0].weeks.length, 18, '位图 111111111111111111');
  });

  t('字段值带 HTML 标签时正确去标签', () => {
    const body = { rows: [{ kcmc: '<font>高等数学</font>', xm: '<span>张老师</span>', cdmc: '<b>A101</b>', xqj: '1', jcs: '1-2节', zcd: '1-16周' }] };
    const r = Edu.parseServiceHallData(body);
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].name, '高等数学');
    assert.equal(r.courses[0].teacher, '张老师');
    assert.equal(r.courses[0].location, 'A101');
  });

  t('通用时间地点自由文本解析（周次/星期/节次/地点顺序可变）', () => {
    const a = Edu.parseScheduleText('1-16周 星期一 第1节-第2节 实C105');
    assert.equal(a.length, 1);
    assert.equal(a[0].day, 1);
    assert.equal(a[0].start, 1);
    assert.equal(a[0].end, 2);
    assert.equal(a[0].weeks.length, 16);
    assert.equal(a[0].location, '实C105');

    const b = Edu.parseScheduleText('星期二 3-4节 1-8周(单) 实验楼C105');
    assert.equal(b[0].day, 2);
    assert.deepEqual(b[0].weeks, [1, 3, 5, 7]);

    const c = Edu.parseScheduleText('第1节-第2节 1-15周,17-18周 星期三 A-203');
    assert.equal(c[0].weeks.length, 17, '多段周次 1-15 + 17-18');
    assert.ok(c[0].weeks.includes(17) && c[0].weeks.includes(18));
  });

  t('字段名未知兜底：时间地点写在未知字段', () => {
    const body = { data: [{ kcmc: '大学英语', teacher: '王', weird: '星期一 1-2节 1-16周 B202' }] };
    const r = Edu.parseServiceHallData(body);
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].sessions[0].day, 1);
    assert.equal(r.courses[0].sessions[0].start, 1);
    assert.equal(r.courses[0].sessions[0].end, 2);
  });

  t('时间地点字段别名（sksj）', () => {
    const body = { list: [{ courseName: '体育', instructor: '李', sksj: '1-16周 星期二 3-4节 田径场' }] };
    const r = Edu.parseServiceHallData(body);
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].sessions[0].day, 2);
    assert.equal(r.courses[0].sessions[0].start, 3);
  });

  t('无编号一格多课（按周次行拆分）', () => {
    const html = '<table><tr><th>节次</th><th>星期一</th></tr>' +
      '<tr><th>第1-2节</th><td>高等数学<br>张三<br>1-16周<br>A101<br>大学英语<br>李四<br>1-8周<br>B202</td></tr></table>';
    const r = Edu.parseServiceHallHtml(html);
    assert.equal(r.courses.length, 2);
    assert.equal(r.courses[0].name, '高等数学');
    assert.equal(r.courses[0].location, 'A101');
    assert.equal(r.courses[1].name, '大学英语');
    assert.equal(r.courses[1].location, 'B202');
    assert.equal(r.courses[1].sessions[0].weeks.length, 8);
  });

  t('无「星期/周」前缀的表头（纯一~日）', () => {
    const html = '<table><tr><th>节次</th><th>一</th><th>二</th><th>三</th><th>四</th><th>五</th></tr>' +
      '<tr><th>第1-2节</th><td>物理<br>王<br>1-8周<br>A1</td><td></td><td></td><td></td><td></td></tr></table>';
    const r = Edu.parseServiceHallHtml(html);
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].name, '物理');
    assert.equal(r.courses[0].sessions[0].day, 1);
  });

  t('嵌套更深的课表数组包裹（xskcb 子对象）', () => {
    const body = { code: 0, result: { data: { xskcb: { rows: [{ kcmc: '线性代数', xm: '赵', cdmc: 'E505', xqj: '5', jcs: '3-4', zcd: '1-8,10-12' }] } } } };
    const r = Edu.parseServiceHallData(body);
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].sessions[0].day, 5);
    assert.equal(r.courses[0].sessions[0].weeks.length, 11, '1-8 + 10-12');
  });

  /* ---------- 服务大厅「我的课表」：FullCalendar 周视图（lay-tips 明细表） ---------- */
  const calEv = o => {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const rows = o.tips.map(([k, v]) => '<tr><th>' + k + '：</th><td>' + esc(v) + '</td></tr>').join('');
    const tips = '<table class=&quot;kb-tips&quot; border=&quot;1&quot;>' + rows + '</table>';
    return '<a class="fc-time-grid-event fc-v-event fc-event fc-start fc-end" lay-tips="' + tips + '" style="inset: 0;">' +
      '<div class="fc-content"><div class="fc-time" data-start="' + (o.time || '').split(' - ')[0] + '" data-full="' + (o.time || '') + '"><span>' + (o.time || '') + '</span></div>' +
      '<div class="fc-title"><div>' + o.name + '</div><div>' + (o.sub || '') + '</div><div>' + (o.room || '') + '</div></div></div><div class="fc-bg"></div></a>';
  };
  const HALL_CAL_HTML = '<html><body><div id="calendar" class="fc">' +
    calEv({ name: '病理生理学', sub: '王馨苑[3周][2学时]', room: '教学楼B501', time: '08:30 - 10:00',
      tips: [['类型', '上课任务[理论教学]'], ['课程', '[TMP0419]病理生理学'], ['星期', '7'], ['节次', '第01-02节'], ['上课周次', '3'], ['教学场地', '教学楼B501'], ['授课教师', '王馨苑']] }) +
    calEv({ name: '体育(3)', sub: '林苑[1-4,6-16周][2学时]', room: '篮球场1,游泳池', time: '14:00 - 15:30',
      tips: [['类型', '上课任务[体育教学]'], ['课程', '[TMP0733]体育(3)'], ['星期', '2'], ['节次', '第06-07节'], ['上课周次', '1-4,6-16'], ['教学场地', '篮球场1 [4,6-16周]游泳池 [1-3周]'], ['授课教师', '林苑']] }) +
    calEv({ name: '毛概', sub: '邢华平[2,4周][2学时]', room: '', time: '17:20 - 18:50',
      tips: [['类型', '上课任务[理论教学]'], ['课程', '[TMP0087]毛泽东思想和中国特色社会主义理论体系概论'], ['星期', '2'], ['节次', '第10-11节'], ['上课周次', '2,4,7-8'], ['教学场地', '不用场地'], ['授课教师', '邢华平']] }) +
    calEv({ name: '病理学', sub: '金贺,王馨苑[3周][1学时]', room: '教学楼A503', time: '08:30 - 09:10',
      tips: [['类型', '上课任务[理论教学]'], ['课程', '[TMP0119]病理学'], ['星期', '1'], ['节次', '第01-01节'], ['上课周次', '3'], ['教学场地', '教学楼A503'], ['授课教师', '金贺,王馨苑']] }) +
    calEv({ name: '病理学', sub: '金贺[3周][1学时]', room: '教学楼A503', time: '09:20 - 10:00',
      tips: [['类型', '上课任务[理论教学]'], ['课程', '[TMP0119]病理学'], ['星期', '1'], ['节次', '第02-02节'], ['上课周次', '3'], ['教学场地', '教学楼A503'], ['授课教师', '金贺']] }) +
    /* 只有可见标题、lay-tips 缺教师/场地：回退到 fc-title 第二、三行 */
    calEv({ name: '分析化学', sub: '曹骋,迟玉广[4周][4学时]', room: '药科楼A503', time: '10:20 - 11:50',
      tips: [['类型', '上课任务[实验教学]'], ['课程', '[TMP0789]分析化学'], ['星期', '1'], ['节次', '第03-04节'], ['上课周次', '4']] }) +
    '</div></body></html>';

  t('服务大厅 FullCalendar 课表：课名/老师/地点/周次/节次', () => {
    const r = Edu.parseServiceHallHtml(HALL_CAL_HTML);
    assert.equal(r.error, undefined);
    assert.equal(r.courses.length, 5, JSON.stringify(r.courses.map(c => c.name)));
    const patho = r.courses.find(c => c.name === '病理生理学');
    assert.ok(patho, '应解析出病理生理学（去掉 [课程代码]）');
    assert.equal(patho.teacher, '王馨苑');
    assert.equal(patho.location, '教学楼B501', '地点取 lay-tips 教学场地');
    assert.deepEqual([patho.sessions[0].day, patho.sessions[0].start, patho.sessions[0].end], [7, 1, 2]);
    assert.deepEqual(patho.sessions[0].weeks, [3]);
    const pe = r.courses.find(c => c.name === '体育(3)');
    assert.equal(pe.sessions.length, 2, '轮换场地按周次拆成两节');
    const pool = pe.sessions.find(s => s.location === '游泳池');
    const court = pe.sessions.find(s => s.location === '篮球场1');
    assert.deepEqual(pool.weeks, [1, 2, 3]);
    assert.deepEqual(court.weeks, [4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    const mao = r.courses.find(c => c.name === '毛泽东思想和中国特色社会主义理论体系概论');
    assert.equal(mao.location, '', '「不用场地」不算地点');
    assert.equal(mao.teacher, '邢华平');
    const path = r.courses.find(c => c.name === '病理学');
    assert.equal(path.teacher, '金贺、王馨苑', '教师逗号统一成顿号');
    assert.equal(path.sessions.length, 2);
    const chem = r.courses.find(c => c.name === '分析化学');
    assert.equal(chem.location, '药科楼A503', 'lay-tips 缺场地时退回 fc-title 第三行');
    assert.equal(chem.teacher, '曹骋、迟玉广', 'lay-tips 缺教师时退回 fc-title 第二行');
    assert.equal(r.meta.via, 'calendar');
  });

  t('服务大厅 FullCalendar 课表：从事件时间反推逐节作息', () => {
    const r = Edu.parseServiceHallHtml(HALL_CAL_HTML);
    assert.ok(Array.isArray(r.sections), '应推出逐节作息');
    assert.equal(r.sections.length, 11, '第 1–11 节');
    assert.deepEqual(r.sections[0], { no: 1, start: '08:30', end: '09:10' });
    assert.deepEqual(r.sections[1], { no: 2, start: '09:20', end: '10:00' });
    assert.deepEqual(r.sections[5], { no: 6, start: '14:00', end: '14:40' });
    assert.deepEqual(r.sections[10], { no: 11, start: '18:10', end: '18:50' });
  });

  await ta('服务大厅编排：FullCalendar 页面（无 JSON 接口）也能识别', async () => {
    const r = await Edu.fetchServiceHallTimetable({ captured: [], html: HALL_CAL_HTML });
    assert.equal(r.courses.length, 5);
    assert.equal(r.meta.source, 'html');
    assert.ok(r.sections && r.sections.length === 11);
    assert.ok(r.courses.some(c => c.name === '体育(3)' && c.sessions.some(s => s.location === '游泳池')));
  });

  t('教务表格 rowspan / colspan 展开：左侧「上午」合并列与跨节合并单元格不导致星期错位', () => {
    const html = `
      <table>
        <tr><th colspan="2">节次</th><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th><th>星期五</th></tr>
        <tr>
          <td rowspan="2">上午</td>
          <td>第1-2节</td>
          <td rowspan="2">高等数学<br>1-16周<br>一教101</td>
          <td>大学英语<br>1-16周<br>外语楼202</td>
          <td></td><td></td><td></td>
        </tr>
        <tr>
          <td>第3-4节</td>
          <td>线性代数<br>1-12周<br>二教301</td>
          <td></td><td></td><td></td>
        </tr>
      </table>`;
    const r = Edu.parseServiceHallHtml(html);
    assert.equal(r.courses.length, 3);
    const math = r.courses.find(c => c.name === '高等数学');
    const eng = r.courses.find(c => c.name === '大学英语');
    const alg = r.courses.find(c => c.name === '线性代数');
    assert.ok(math && eng && alg);
    assert.equal(math.sessions[0].day, 1);
    assert.equal(math.sessions[0].start, 1);
    assert.equal(math.sessions[0].end, 4, 'rowspan=2 应覆盖第 1–4 节');
    assert.equal(eng.sessions[0].day, 2);
    assert.equal(alg.sessions[0].day, 2, '第 2 行周二不应因左侧 rowspan 而左移成周一');
    assert.equal(alg.sessions[0].start, 3);
    assert.equal(alg.sessions[0].end, 4);
  });

  t('强智表格含左侧合并列与自定义表头时列对齐不偏移', () => {
    const html = `
      <table id="kbtable">
        <tr><th colspan="2">上课时间</th><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th><th>星期五</th></tr>
        <tr>
          <td rowspan="2">上午</td>
          <td>第一二节</td>
          <td><div class="kbcontent">数据结构<br/><font title="老师">王强</font><br/><font title="周次(节次)">1-16(周)</font><br/><font title="教室">计科楼201</font></div></td>
          <td></td><td></td><td></td><td></td>
        </tr>
        <tr>
          <td>第三四节</td>
          <td></td>
          <td><div class="kbcontent">操作系统<br/><font title="老师">李敏</font><br/><font title="周次(节次)">1-16(周)</font><br/><font title="教室">计科楼305</font></div></td>
          <td></td><td></td><td></td>
        </tr>
      </table>`;
    const r = Edu.parseQiangzhiTimetable(html);
    assert.equal(r.courses.length, 2);
    const os = r.courses.find(c => c.name === '操作系统');
    assert.ok(os);
    assert.equal(os.sessions[0].day, 2, '第 2 行星期二不应左移');
    assert.equal(os.sessions[0].start, 3);
    assert.equal(os.sessions[0].end, 4);
  });

  t('通用表格：「大学物理实验」等带「实验」字样的课程名不被误判成教室', () => {
    const html = `
      <table>
        <tr><th>节次</th><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th><th>星期五</th></tr>
        <tr>
          <td>第5-6节</td>
          <td>大学物理实验<br>张老师<br>1-8周<br>物理实验中心302</td>
          <td></td><td></td><td></td><td></td>
        </tr>
      </table>`;
    const r = Edu.parseServiceHallHtml(html);
    assert.equal(r.courses.length, 1);
    assert.equal(r.courses[0].name, '大学物理实验');
    assert.equal(r.courses[0].location, '物理实验中心302');
  });

  t('服务大厅 FullCalendar 兼容 <div class="fc-event"> 事件容器', () => {
    const html = `
      <div class="fc-view">
        <div class="fc-event fc-v-event" data-full="08:00 - 09:40" lay-tips="<table class=kb-tips><tr><th>课程</th><td>[CS101]编译原理</td></tr><tr><th>星期</th><td>3</td></tr><tr><th>节次</th><td>第1-2节</td></tr><tr><th>上课周次</th><td>1-16周</td></tr><tr><th>教学场地</th><td>信工楼A201</td></tr><tr><th>授课教师</th><td>赵明</td></tr></table>">
          <div class="fc-title"><div>编译原理</div><div>赵明[1-16周]</div><div>信工楼A201</div></div>
        </div>
      </div>`;
    const r = Edu.parseServiceHallCalendar(html);
    assert.ok(r && r.courses.length === 1);
    assert.equal(r.courses[0].name, '编译原理');
    assert.equal(r.courses[0].sessions[0].day, 3);
    assert.equal(r.courses[0].sessions[0].location, '信工楼A201');
  });

  t('服务大厅 FullCalendar：fc-event-container 不得吞并同列多门课', () => {
    const html = `
      <div class="fc-content-col"><div class="fc-event-container">
        <a class="fc-time-grid-event fc-v-event fc-event fc-start fc-end" data-full="08:30 - 10:00" lay-tips="<table class=kb-tips><tr><th>课程</th><td>[C01]数据结构</td></tr><tr><th>星期</th><td>2</td></tr><tr><th>节次</th><td>第01-02节</td></tr><tr><th>上课周次</th><td>1-16周</td></tr><tr><th>教学场地</th><td>教B201</td></tr><tr><th>授课教师</th><td>刘老师</td></tr></table>"><div class="fc-title"><div>数据结构</div></div></a>
        <a class="fc-time-grid-event fc-v-event fc-event fc-start fc-end" data-full="14:00 - 15:40" lay-tips="<table class=kb-tips><tr><th>课程</th><td>[C02]操作系统</td></tr><tr><th>星期</th><td>2</td></tr><tr><th>节次</th><td>第05-06节</td></tr><tr><th>上课周次</th><td>1-16周</td></tr><tr><th>教学场地</th><td>教C301</td></tr></table>"><div class="fc-title"><div>操作系统</div></div></a>
      </div></div>`;
    const r = Edu.parseServiceHallCalendar(html);
    assert.ok(r && r.courses.length === 2, '应解析出同列两门课，不得只剩第一节');
    assert.equal(r.courses[0].name, '数据结构');
    assert.equal(r.courses[0].sessions[0].start, 1);
    assert.equal(r.courses[1].name, '操作系统');
    assert.equal(r.courses[1].sessions[0].start, 5);
  });

  t('通用 JSON 嗅探兼容 URP（classSessions+continuingSession）与树维（startUnit/endUnit）字段', () => {
    const urp = [{
      coureName: '线性代数', attendClassTeacher: '王教授', classroomName: '主楼201',
      classDay: 2, classSessions: 3, continuingSession: 2, classWeek: '1111111100000000'
    }];
    const r1 = Edu.parseServiceHallData(urp);
    assert.equal(r1.courses.length, 1);
    assert.equal(r1.courses[0].name, '线性代数');
    assert.equal(r1.courses[0].sessions[0].start, 3);
    assert.equal(r1.courses[0].sessions[0].end, 4);
    assert.equal(r1.courses[0].sessions[0].weeks.length, 8);

    const shuwei = [{
      courseName: '概率论', teachers: '李老师', roomName: '教B305',
      weekday: 4, startUnit: 5, endUnit: 6, vaildWeeks: '01010101'
    }];
    const r2 = Edu.parseServiceHallData(shuwei);
    assert.equal(r2.courses.length, 1);
    assert.equal(r2.courses[0].sessions[0].start, 5);
    assert.equal(r2.courses[0].sessions[0].end, 6);
    assert.deepEqual(r2.courses[0].sessions[0].weeks, [2, 4, 6, 8]);
  });

  t('视觉坐标定位法（parseVisualGrid）、AISchedule 兼容层与本地脱敏样本（sanitizeEduDebugSample）', () => {
    const vg = Edu.parseVisualGrid([
      { day: 1, start: 1, end: 2, text: '计算机网络\n1-12周\n信息楼305\n陈明' }
    ], 16);
    assert.equal(vg.courses.length, 1);
    assert.equal(vg.courses[0].name, '计算机网络');
    assert.equal(vg.courses[0].location, '信息楼305');
    assert.equal(vg.courses[0].sessions[0].weeks.length, 12);

    const ai = Edu.parseAiScheduleResult([
      { name: '操作系统', teacher: '周涛', position: '东教102', day: 5, weeks: [1, 2, 3, 4], sections: [{ section: 3 }, { section: 4 }] }
    ], 16);
    assert.equal(ai.courses.length, 1);
    assert.equal(ai.courses[0].sessions[0].start, 3);
    assert.equal(ai.courses[0].sessions[0].end, 4);

    const scrubbed = Edu.sanitizeEduDebugSample({
      captured: [{ url: 'https://jw.edu/kb?token=secret123', body: '{"xh":"2024010203","phone":"13812345678"}' }],
      html: '<div>学号：2024010203 cookie=abc123</div>'
    });
    assert.ok(scrubbed.indexOf('2024010203') < 0, '学号必须被脱敏');
    assert.ok(scrubbed.indexOf('13812345678') < 0, '手机号必须被脱敏');
    assert.ok(scrubbed.indexOf('secret123') < 0, 'token 必须被脱敏');
  });

  t('视觉坐标解析丢弃缺失 day/start 的脏数据、非连续节次拆成多个时段', () => {
    /* Bug1 回归：day/start 缺失（0）不应被夹成「周一第 1 节」的脏课程 */
    const dirty = Edu.parseVisualGrid([{ text: '高等数学\n1-16周', day: 0, start: 0, end: 0 }], 18);
    assert.equal(dirty.courses.length, 0, '缺失 day/start 的脏数据必须被丢弃');
    /* Bug2 回归：第 1/3/5 节应拆成 3 个独立时段，而不是误并成连续的 1-5 节 */
    const ai = Edu.parseAiScheduleResult([
      { name: '高数', day: 1, weeks: [1, 2, 3], sections: [{ section: 1 }, { section: 3 }, { section: 5 }] }
    ], 18);
    assert.equal(ai.courses[0].sessions.length, 3, '非连续节次应拆成多个时段');
    assert.deepEqual(ai.courses[0].sessions.map(s => [s.start, s.end]), [[1, 1], [3, 3], [5, 5]]);
  });

  await ta('开源拾光脚本兼容层：parseShiguangResult 解析课程/作息/开学日 + fetchShiguangAdapterScript 校验安全路径', async () => {
    const sg = Edu.parseShiguangResult({
      courses: JSON.stringify([
        { name: '微观经济学', teacher: '刘敏', position: '博学楼204', day: 2, startSection: 3, endSection: 4, weeks: [1, 2, 3, 4] },
        { name: '微观经济学', teacher: '刘敏', position: '博学楼204', day: 4, startSection: 1, endSection: 2, weeks: [1, 2, 3, 4] }
      ]),
      timeSlots: JSON.stringify([
        { number: 1, startTime: '08:00', endTime: '08:45' },
        { number: 2, startTime: '8:55', endTime: '9:40' }
      ]),
      config: JSON.stringify({ semesterStartDate: '2026-09-07', semesterTotalWeeks: 18 })
    }, 18);
    assert.equal(sg.courses.length, 1, '同名课程合并为 1 门多时段');
    assert.equal(sg.courses[0].sessions.length, 2);
    assert.equal(sg.sections.length, 2);
    assert.equal(sg.sections[1].start, '08:55');
    assert.equal(sg.term.start, '2026-09-07');
    assert.equal(sg.term.totalWeeks, 18);

    // 路径穿越直接拒绝
    const bad = await Edu.fetchShiguangAdapterScript('../evil.js', async () => { throw new Error('不应发起请求'); });
    assert.equal(bad, null);
    // 合法路径从模拟镜像拉取成功
    const okJs = await Edu.fetchShiguangAdapterScript('AUFE/aufe_01.js', async () => ({
      ok: true,
      text: async () => '// valid adapter script payload length > 40 chars ok ok ok ok'
    }));
    assert.ok(okJs && okJs.includes('valid adapter'));
  });

  await t('全量体检回归：晚间 11-17 单节不误拆、多时段文本不串格、教师分隔符统一去重与嵌套 table 兼容', () => {
    assert.deepEqual(Edu.parseSectionSpec('第11节'), [{ start: 11, end: 11 }]);
    assert.deepEqual(Edu.parseSectionSpec('第12节'), [{ start: 12, end: 12 }]);
    assert.deepEqual(Edu.parseSectionSpec('13'), [{ start: 13, end: 13 }]);

    const multi = Edu.parseScheduleText('1-8周 星期一 第1-2节 教A101, 9-16周 星期三 第3-4节 教B202');
    assert.equal(multi.length, 2);
    assert.equal(multi[0].day, 1);
    assert.deepEqual([multi[0].start, multi[0].end], [1, 2]);
    assert.equal(multi[0].location, '教A101');
    assert.equal(multi[1].day, 3);
    assert.deepEqual([multi[1].start, multi[1].end], [3, 4]);
    assert.deepEqual(multi[1].weeks, [9, 10, 11, 12, 13, 14, 15, 16]);
    assert.equal(multi[1].location, '教B202');

    const merged = [{
      name: '大学物理', teacher: '张三,李四', location: '教101',
      sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3, 4], location: '教101', teacher: '张三,李四' }]
    }];
    Edu.mergeServiceHallCourses(merged, [{
      name: '大学物理', teacher: '张三、李四', location: '教101',
      sessions: [{ day: 1, start: 1, end: 2, weeks: [1], location: '教101', teacher: '张三、李四' }]
    }]);
    assert.equal(merged.length, 1, '逗号与顿号教师名应归并同一门课');
    assert.equal(merged[0].sessions.length, 1, '子集周次时段不应重复追加');

    const nestedHtml = '<table><tr><th>节次</th><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th><th>星期五</th></tr>' +
      '<tr><td>第1-2节</td><td><table><tr><td>内嵌提示</td></tr></table>高等数学<br>1-16周<br>教A101</td><td></td><td></td><td></td><td></td></tr>' +
      '<tr><td>第3-4节</td><td>大学英语<br>1-16周<br>教B202</td><td></td><td></td><td></td><td></td></tr></table>';
    const parsedHtml = Edu.parseServiceHallHtml(nestedHtml);
    assert.equal(parsedHtml.courses.length, 2, '嵌套子 table 不应截断外层课表');
  });

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
