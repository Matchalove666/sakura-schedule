(async () => {
  const U = window.SakuraUI, S = window.SakuraStore, D = window.SakuraDomain;
  const results = [];
  const ok = (name, cond, extra) => results.push({ name, pass: !!cond, extra: extra === undefined ? '' : extra });
  const click = sel => { const el = document.querySelector(sel); if (!el) throw new Error('找不到 ' + sel); el.click(); return el; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // 预置一门课，供后面的调课 / override 测试使用（不再依赖示例课表）
  S.addCourses(S.activeSchedule().id, [{
    name: '数据结构实验', teacher: '张明', location: '机房 B-201', color: '#2F7E8C', note: '',
    sessions: [{ day: 4, start: 5, end: 6, weeks: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], location: '机房 B-201' }]
  }]);

  // 1. 点空格子预填
  U.state.view = 'week'; U.state.week = 11; U.render();
  click('.slot[data-day="3"][data-sec="5"]');
  ok('空格子预填星期/节次', U.state.draft && U.state.draft.sessions[0].day === 3 && U.state.draft.sessions[0].start === 5,
    U.state.draft && JSON.stringify(U.state.draft.sessions[0]));

  // 2. 保存新课程
  const before = S.coursesOf(S.activeSchedule().id).length;
  U.state.draft.name = '冒烟测试课';
  U.state.draft.sessions[0].weeks = [1, 2, 3];
  U.saveCourse();
  const after = S.coursesOf(S.activeSchedule().id).length;
  ok('保存课程 +1', after === before + 1, before + '→' + after);
  ok('弹层已关闭', !U.state.modal);

  // 3. 编辑
  const created = S.coursesOf(S.activeSchedule().id).find(c => c.name === '冒烟测试课');
  U.openCourse(created.id);
  ok('编辑时回填', U.state.draft && U.state.draft.name === '冒烟测试课');
  U.state.draft.name = '冒烟测试课·改';
  U.saveCourse();
  ok('改名生效', S.course(created.id).name === '冒烟测试课·改');

  // 4. 调课
  const weeksBefore = S.course(created.id).sessions[0].weeks.join(',');
  U.action('shift-course', { dataset: { id: created.id, delta: '1' } });
  const weeksAfter = S.course(created.id).sessions[0].weeks.join(',');
  ok('整体推后一周', weeksBefore !== weeksAfter && weeksAfter.startsWith('2'), weeksBefore + ' → ' + weeksAfter);

  // 5. 删除确认流程
  U.openDetail(created.id);
  click('[data-act="del-course"]');
  ok('删除前有确认', U.state.modal && U.state.modal.type === 'confirm');
  click('[data-act="confirm-action"]');
  ok('确认后删除', !S.course(created.id));

  // 6. 周次边界
  U.state.week = 1; U.state.view = 'week'; U.render();
  ok('第 1 周禁用上一周', document.querySelector('[data-act="week-prev"]').disabled === true);
  U.state.week = S.activeSchedule().totalWeeks; U.render();
  ok('最后一周禁用下一周', document.querySelector('[data-act="week-next"]').disabled === true);
  U.shiftWeek(-1);
  ok('键盘/箭头不会越界', U.state.week === S.activeSchedule().totalWeeks - 1);

  // 7. 新建课表并复制课程
  const schedCount = S.schedules.length;
  U.state.week = 11; U.render();
  click('[data-act="open-schedules"]');
  click('[data-act="open-schedule-new"]');
  const form = document.querySelector('[data-form="schedule"]');
  form.querySelector('[data-nf="name"]').value = '测试学期';
  form.querySelector('[data-nf="copy"]').checked = true;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  ok('新建课表', S.schedules.length === schedCount + 1 && S.activeSchedule().name === '测试学期');
  ok('复制了课程', S.coursesOf(S.activeSchedule().id).length > 0, String(S.coursesOf(S.activeSchedule().id).length));

  // 8. 新课程 block 渲染
  ok('周视图渲染出格子', document.querySelectorAll('.block').length > 0, String(document.querySelectorAll('.block').length));

  // 9. 主题（同步断言时暂关动态反馈，避免 GPU 波纹覆盖 175ms 延迟切换影响下一行断言）
  const origMotion = S.settings.motionEffects;
  S.updateSettings({ motionEffects: false });
  U.state.view = 'settings'; U.state.settingsPage = 'look'; U.render();
  click('[data-act="set-theme"][data-theme="sakura"]');
  ok('主题切到樱花', document.documentElement.getAttribute('data-theme') === 'sakura');
  click('[data-act="set-theme"][data-theme="dusk"]');
  ok('主题切回暮砂', document.documentElement.getAttribute('data-theme') === 'dusk');
  S.updateSettings({ motionEffects: origMotion });

  // 10. CSV 坏数据提示
  U.state.view = 'transfer'; U.render();
  U.state.transfer.csv = 'a,b,c\n1,2,3';
  U.action('parse-csv', {});
  ok('坏表头不写入', !U.state.transfer.pending.courses.length && U.state.transfer.warn === true);

  // 11. JSON 导出 / 恢复
  const json = S.exportJSON();
  const snap = JSON.stringify(S.db);
  S.importJSON(json, false);
  ok('JSON 往返不丢数据', JSON.stringify(S.db) === snap);

  // 12. 分享码往返
  const sem = S.activeSchedule();
  const code = D.encodeShare({ ...sem, courses: S.coursesOf(sem.id) });
  ok('分享码可解码', D.decodeShare(code, 30).courses.length === S.coursesOf(sem.id).length);

  // 13. 临时只改一次
  U.state.view = 'week';
  U.state.week = 11;
  U.state.modal = null;
  U.render();
  const lab = S.coursesOf(S.activeSchedule().id).find(c => c.name === '数据结构实验');
  U.openOverride(lab.id);
  const slot = { ...U.state.overrideDraft };
  const occWeek = D.weekOf(S.activeSchedule(), D.parseYMD(slot.date));
  U.state.overrideDraft.kind = 'cancel';
  U.saveOverride();
  U.state.week = occWeek; U.render();
  ok('临时取消这一天', S.overrideFor(slot.sessionId, slot.date) && S.overrideFor(slot.sessionId, slot.date).kind === 'cancel');
  ok('取消后没有临时块', ![...document.querySelectorAll('.block.is-temp')].some(b => b.dataset.session === slot.sessionId));
  U.openOverride(lab.id);
  U.state.overrideDraft.kind = 'move';
  U.state.overrideDraft.start = '19:00';
  U.state.overrideDraft.end = '20:40';
  U.saveOverride();
  U.state.week = occWeek; U.render();
  ok('再改回一次', S.overrideFor(slot.sessionId, slot.date).kind === 'move' && S.overrideFor(slot.sessionId, slot.date).start === '19:00');
  ok('临时块重新出现', [...document.querySelectorAll('.block.is-temp')].some(b => b.dataset.session === slot.sessionId));

  // 14. 留在当前课表
  U.state.week = 11; U.state.view = 'week'; U.render();

  // 15. 自定义显示范围
  const styleSnap = JSON.parse(JSON.stringify(S.activeSchedule().style));
  S.updateStyle({ dayFrom: 2, dayTo: 6, sectionFrom: 2, sectionTo: 8 });
  U.state.view = 'week'; U.state.week = 11; U.render();
  ok('自定义星期范围', document.querySelectorAll('.head-cell').length === 5);
  ok('自定义节次范围', document.querySelector('.days-wrap').style.getPropertyValue('--rows') === '7');
  S.updateStyle(styleSnap);
  U.render();

  // 16. 功能开关
  S.updateSettings({ features: { today: false } });
  U.state.view = 'today'; U.render();
  ok('关闭今日页后回落到周视图', U.state.view === 'week' && !document.querySelector('[data-view="today"]'));
  S.updateSettings({ features: { today: true } });
  U.state.view = 'week'; U.render();

  // 17. 语言与时间格式
  S.updateSettings({ lang: 'en' });
  SakuraI18n.setLang(); U.render();
  ok('英文界面', document.body.innerText.indexOf('Timetable') >= 0);
  S.updateSettings({ timeFormat: '12' });
  U.render();
  ok('12 小时制', /AM|PM/.test(document.body.innerText));
  S.updateSettings({ lang: 'zh', timeFormat: '24' });
  SakuraI18n.setLang(); U.render();
  ok('切回中文', document.body.innerText.indexOf('课表') >= 0);

  // 18. 更新弹窗：已下载后关闭仍可重新打开并安装
  U.state.view = 'week'; U.state.week = 11; U.render();
  U.state.update = { version: '99.0.0', body: '- x', apkUrl: 'https://x/a.apk', pageUrl: 'https://x', phase: 'downloaded', apkPath: '/x/a.apk' };
  U.state.modal = { type: 'update' }; U.renderModal();
  ok('更新弹窗已下载显示安装按钮', !!document.querySelector('[data-act="update-install"]'));
  U.closeModal();
  ok('关闭后保留已下载的安装包', !!(U.state.update && U.state.update.phase === 'downloaded' && U.state.update.apkPath === '/x/a.apk'));
  const vsNew = document.createElement('span');
  vsNew.id = 'version-status'; vsNew.className = 'is-new';
  vsNew.dataset.url = 'https://x/release'; vsNew.dataset.version = '99.0.0';
  vsNew.textContent = '发现新版本 v99.0.0';
  document.body.appendChild(vsNew);
  const openOrig = window.open; let opened = 0; window.open = () => { opened++; };
  vsNew.click();
  ok('点「发现新版本」重开更新弹窗并可直接安装',
    !!(U.state.modal && U.state.modal.type === 'update' && document.querySelector('[data-act="update-install"]')));
  ok('已下载时不跳外链', opened === 0);
  window.open = openOrig; vsNew.remove(); U.closeModal();
  ok('关闭已下载的更新后状态仍保留', !!(U.state.update && U.state.update.phase === 'downloaded'));

  // 18b. 未下载时点「发现新版本」：打开应用内更新弹窗，不在 WebView 里跳外链
  U.state.update = { version: '99.0.0', body: '- x', notes: [{ version: '99.0.0', items: ['x'] }], apkUrl: 'https://x/a.apk', pageUrl: 'https://x', phase: 'idle' };
  const vsNew2 = document.createElement('span');
  vsNew2.id = 'version-status'; vsNew2.className = 'is-new';
  vsNew2.dataset.url = 'https://x/release'; vsNew2.dataset.version = '99.0.0';
  document.body.appendChild(vsNew2);
  let opened2 = 0; window.open = () => { opened2++; };
  vsNew2.click();
  ok('未下载时点「发现新版本」也打开更新弹窗且不跳外链',
    !!(U.state.modal && U.state.modal.type === 'update' && document.querySelector('#modal-root .update-modal')) && opened2 === 0);
  window.open = openOrig; vsNew2.remove(); U.closeModal(); U.state.update = null;

  // 19. 点击版本状态重新检查更新
  const vsIdle = document.createElement('span');
  vsIdle.id = 'version-status'; vsIdle.textContent = '已是最新版本';
  document.body.appendChild(vsIdle);
  const checkOrig = U.checkVersion; let rechecked = 0;
  U.checkVersion = function () { rechecked++; };
  vsIdle.click();
  U.checkVersion = checkOrig;
  ok('点击版本状态重新检查更新', rechecked === 1);
  vsIdle.remove();
  U.state.update = null;

  // 19b. 版本检测：所有源并行请求；GitHub 失败时国内源（npmmirror / jsDelivr 数据接口 / 镜像）任一成功即可
  const vsCheck = document.createElement('span');
  vsCheck.id = 'version-status'; vsCheck.textContent = '检测中…';
  document.body.appendChild(vsCheck);
  const realFetch = window.fetch;
  try { localStorage.removeItem('sakura.version.cache.v1'); } catch (e) { /* 忽略 */ }
  const vcalls = [];
  window.fetch = url => {
    vcalls.push(String(url));
    if (String(url).indexOf('api.github.com') >= 0) return Promise.reject(new TypeError('Failed to fetch'));
    if (String(url).indexOf('registry.npmmirror.com') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ version: '9.9.9' }) });
    return Promise.reject(new TypeError('Failed to fetch'));
  };
  const rels = await U.fetchReleases();
  const calledAll = ['api.github.com', 'registry.npmmirror.com', 'data.jsdelivr.com', 'fastly.jsdelivr.net', 'gcore.jsdelivr.net', 'testingcf.jsdelivr.net', 'cdn.jsdelivr.net']
    .every(k => vcalls.some(u => u.indexOf(k) >= 0));
  ok('版本检测：所有源并行请求，npmmirror 返回即可用',
    rels.length === 1 && rels[0].tag_name === 'v9.9.9' && calledAll,
    vcalls.length + ' calls: ' + vcalls.map(u => u.split('/')[2]).join(','));

  // 19c. 版本检测失败原因细分：被限流 / 检测超时 / 网络不可用（没有缓存时）
  window.fetch = () => Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({}) });
  U.checkVersion(); await sleep(80);
  const rateText = vsCheck.textContent;
  window.fetch = () => Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
  U.checkVersion(); await sleep(80);
  const timeoutText = vsCheck.textContent;
  window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
  U.checkVersion(); await sleep(80);
  const netText = vsCheck.textContent;
  ok('版本检测失败细分提示：被限流 / 检测超时 / 网络不可用',
    rateText === '被限流' && timeoutText === '检测超时' && netText === '网络不可用',
    rateText + ' / ' + timeoutText + ' / ' + netText);

  // 19d. npmmirror 失败时 jsDelivr 数据接口（按 tag）可用
  window.fetch = url => {
    const u = String(url);
    if (u.indexOf('api.github.com') >= 0) return Promise.reject(new TypeError('Failed to fetch'));
    if (u.indexOf('registry.npmmirror.com') >= 0) return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    if (u.indexOf('data.jsdelivr.com') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ versions: [{ version: '9.9.8' }, { version: '9.9.9' }] }) });
    return Promise.reject(new TypeError('Failed to fetch'));
  };
  const rels2 = await U.fetchReleases();
  ok('版本检测：jsDelivr 数据接口取最高版本',
    rels2.length === 1 && rels2[0].tag_name === 'v9.9.9', JSON.stringify(rels2));

  // 19e. GitHub 完整数据优先：npmmirror 先返回旧版本号，GitHub 稍后返回带更新说明的新版本
  window.fetch = url => {
    const u = String(url);
    if (u.indexOf('api.github.com') >= 0) return sleep(80).then(() => ({ ok: true, status: 200, json: () => Promise.resolve([{ tag_name: 'v9.9.9', body: '- 新版本说明', assets: [] }]) }));
    if (u.indexOf('registry.npmmirror.com') >= 0) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ version: '9.9.8' }) });
    return Promise.reject(new TypeError('Failed to fetch'));
  };
  const rels3 = await U.fetchReleases();
  ok('版本检测：GitHub 完整数据优先于先返回的版本号源',
    rels3.length === 1 && rels3[0].tag_name === 'v9.9.9' && rels3[0].body === '- 新版本说明', JSON.stringify(rels3));

  // 19f. 缓存：成功检测后写入缓存；全部源失败时回退到上次结果（已是最新）
  window.fetch = url => String(url).indexOf('registry.npmmirror.com') >= 0
    ? Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ version: '1.45.8' }) })
    : Promise.reject(new TypeError('Failed to fetch'));
  U.checkVersion(); await sleep(150);
  const upToDateText = vsCheck.textContent;
  const cached = JSON.parse(localStorage.getItem('sakura.version.cache.v1') || '{}');
  window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
  U.checkVersion(); await sleep(80);
  const cachedText = vsCheck.textContent;
  ok('版本检测：全部失败时显示上次检测结果（已是最新）',
    upToDateText === '已是最新版本' && cached.version === '1.45.8' && /^已是最新版本（刚刚检测）$/.test(cachedText),
    upToDateText + ' | ' + cachedText + ' | ' + JSON.stringify(cached));

  // 19g. 缓存发现新版本：全部源失败时仍显示「发现新版本（N 小时前检测）」并可打开更新弹窗
  try {
    localStorage.setItem('sakura.version.cache.v1', JSON.stringify({ version: '99.0.0', at: Date.now() - 2 * 3600000, body: '- 缓存里的更新说明' }));
  } catch (e) { /* 忽略 */ }
  U.state.modal = null; U.state.update = null;
  U.checkVersion(false, true); await sleep(80);
  const cacheNewText = vsCheck.textContent;
  const cacheNewOk = cacheNewText === '发现新版本 v99.0.0（2 小时前检测）' && vsCheck.classList.contains('is-new') &&
    vsCheck.dataset.version === '99.0.0' && U.state.update && U.state.update.version === '99.0.0';
  if (vsCheck.dataset.url) vsCheck.click();
  const cacheModal = U.state.modal && U.state.modal.type;
  ok('版本检测：缓存发现新版本仍提示并可打开更新弹窗',
    cacheNewOk && cacheModal === 'update',
    cacheNewText + ' | ' + JSON.stringify(U.state.update && U.state.update.version) + ' | ' + JSON.stringify(U.state.modal));
  U.closeModal(); U.state.update = null;
  try { localStorage.removeItem('sakura.version.cache.v1'); } catch (e) { /* 忽略 */ }
  window.fetch = realFetch;
  vsCheck.remove();

  // 20. 图片导入：节次时间方案选择 + 自定义
  U.state.view = 'transfer';
  U.state.transfer.imagePending = {
    courses: [{ name: '图片课', teacher: '', location: '', color: '#2F7E8C', note: '', sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }] }],
    sections: D.DEFAULT_SECTIONS.slice(0, 8).map((x, i) => ({ no: i + 1, start: x.start, end: x.end })),
    term: null, warnings: []
  };
  U.state.transfer.message = null; U.state.transfer.warn = false;
  U.render(); U.openImportPreview();
  ok('图片导入列出节次时间方案', !!document.querySelector('[data-act="image-sections"][data-choice="p12"]') && !!document.querySelector('[data-act="image-sections"][data-choice="p10"]'));
  const firstOpt = document.querySelector('.sec-choice-opts .btn-primary');
  ok('默认选中「按图片识别」的作息', !!firstOpt && firstOpt.dataset.choice === 'image');
  U.action('image-sections', { dataset: { choice: 'p12' } });
  ok('可切换到 12 节预设', U.state.transfer.imagePending.sectionsChoice === 'p12');
  U.action('image-sections', { dataset: { choice: 'custom' } });
  ok('打开自定义节次时间弹窗', !!(U.state.modal && U.state.modal.type === 'sections-custom' && document.querySelector('#modal-root [data-sec-start="0"]')));
  document.querySelector('#modal-root [data-sec-start="0"]').value = '07:50';
  U.action('apply-custom-sections', {});
  ok('自定义节次时间已保存', U.state.transfer.imagePending.sectionsChoice === 'custom' && U.state.transfer.imagePending.customSections[0].start === '07:50');
  const schedBefore = S.db.schedules.length;
  U.action('confirm-image', {});
  const freshSem = S.db.schedules[S.db.schedules.length - 1];
  ok('写入新课表使用自定义节次时间', S.db.schedules.length === schedBefore + 1 && freshSem.sections[0].start === '07:50' && freshSem.sections.length === 12);
  ok('新课表写入课程', S.coursesOf(freshSem.id).some(c => c.name === '图片课'));
  if (U.state.modal) U.closeModal();

  // 21. 分享课表图片：canvas 生成；课程块用和界面一致的柔和浅色，不再高饱和实心
  const semBeforeShare = S.activeSchedule();
  const semShare = S.createSchedule('分享图片测试', { startDate: '2026-12-14', totalWeeks: 18 });
  S.addCourses(semShare.id, [{ name: '配色测试课', color: '#D92626', sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }] }]);
  U.state.view = 'week'; U.state.week = 1; U.render();
  const cvShare = U.renderWeekCanvas(S.activeSchedule());
  ok('分享课表图片生成画布', !!(cvShare && cvShare.width === 1080 && cvShare.height > 500 && cvShare.toDataURL('image/png').length > 5000));
  {
    const gp = cvShare.getContext('2d').getImageData(200, 330, 1, 1).data;
    const mx = Math.max(gp[0], gp[1], gp[2]), mn = Math.min(gp[0], gp[1], gp[2]);
    ok('导出图片课程块是柔和浅色', mx > 180 && (mx - mn) / mx < 0.5, [gp[0], gp[1], gp[2]].join(','));
  }
  {
    /* 格子不透明度调到 0 时，界面里整块不可见，导出也不该残留课程文字 */
    const darkInBlock = cv => {
      const d = cv.getContext('2d').getImageData(160, 256, 100, 150).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] < 160 && d[i + 1] < 160 && d[i + 2] < 160) n++;
      }
      return n;
    };
    const darkNormal = darkInBlock(cvShare);
    S.updateStyle({ itemAlpha: 0 });
    const cvZero = U.renderWeekCanvas(S.activeSchedule());
    ok('导出图片不透明度为 0 时不残留课程文字', darkNormal > 50 && darkInBlock(cvZero) === 0, darkNormal + '/' + darkInBlock(cvZero));
    S.updateStyle({ itemAlpha: 88 });
  }
  S.deleteSchedule(semShare.id);
  S.setActive(semBeforeShare.id);

  // 21b. 顶栏：周视图有导出图片按钮；不在本周时周切换带 has-today（窄屏据此收起日期行，不压到按钮）
  {
    const semT = S.activeSchedule();
    S.updateSchedule(semT.id, { startDate: D.ymd(new Date()), totalWeeks: 18 });
    U.state.view = 'week'; U.state.week = 1; U.render();
    ok('周视图顶栏有分享与导出下拉菜单按钮且已移除搜索按钮',
      !!document.querySelector('.topbar [data-act="menu-export"]') &&
      !document.querySelector('.topbar [data-act="open-search"]'));
    ok('在本周时周切换不带 has-today', !!document.querySelector('.weeknav') && !document.querySelector('.weeknav.has-today'));
    U.state.week = 2; U.render();
    ok('翻到其它周时出现回到本周并允许压缩日期行', !!document.querySelector('.weeknav.has-today') && !!document.querySelector('.week-today'));
    U.state.week = 1; U.render();
  }

  // 21c. 英文界面：详情弹窗的节次 / 周次 / 星期也要翻（图标信息行在渲染时已翻好）
  {
    const semE = S.activeSchedule();
    S.updateSettings({ lang: 'en' }); SakuraI18n.setLang();
    U.state.view = 'week'; U.state.week = 1;
    const cE = S.coursesOf(semE.id)[0];
    U.openDetail(cE.id);
    const meta = document.querySelector('#modal-root .ds-meta');
    const metaText = meta ? meta.textContent : '';
    ok('英文详情弹窗的节次与周次已翻译', !!meta && !/[\u4e00-\u9fff]/.test(metaText) &&
      /P\d+–\d+/.test(metaText) && /(Weeks? [\d,–]+|\d+ wks?|All weeks)/.test(metaText), metaText);
    if (U.state.modal) { U.state.modal = null; U.renderModal(); }
    S.updateSettings({ lang: 'zh' }); SakuraI18n.setLang();
    U.render();
  }

  // 22. 每日早报：生成闹钟条目
  const semDig = S.activeSchedule();
  S.updateSchedule(semDig.id, { startDate: '2026-11-30', totalWeeks: 20 });
  S.addCourses(semDig.id, [{ name: '早报课', sessions: [{ day: 1, start: 1, end: 2, weeks: Array.from({ length: 20 }, (_, i) => i + 1) }] }]);
  S.updateSettings({ reminder: true, dailyDigest: true, dailyDigestTime: '07:30' });
  const digAlarms = (window.SakuraNative && window.SakuraNative.alarmList)
    ? window.SakuraNative.alarmList().filter(a => String(a.id).indexOf('digest|') === 0) : [];
  ok('每日早报生成闹钟条目', digAlarms.length > 0 && /^今日 \d+ 节课$/.test(digAlarms[0].head));
  S.updateSettings({ dailyDigest: false });

  // 23. 中文界面警告 toast 不误翻成英文，且普通成功 toast 保持静默
  S.updateSettings({ lang: 'zh' }); SakuraI18n.setLang();
  const beforeQuiet = document.querySelectorAll('#toast-root .toast').length;
  U.toast('普通提示');
  ok('普通成功 toast 保持静默', document.querySelectorAll('#toast-root .toast').length === beforeQuiet);
  U.toast('删掉了', true);
  const toastEls = document.querySelectorAll('#toast-root .toast');
  const lastToast = toastEls[toastEls.length - 1];
  ok('中文界面警告 toast 保持中文', !!lastToast && lastToast.textContent === '删掉了');

  // 24. 点通知直达今日页，并高亮对应课程
  {
    const now = new Date();
    const todayKey = D.ymd(now);
    const wd = D.weekdayOf(now);
    const semN = S.activeSchedule();
    S.updateSchedule(semN.id, { startDate: todayKey, totalWeeks: 18 });
    S.addCourses(semN.id, [{ name: '通知高亮课', location: '教A101', sessions: [{ day: wd, start: 1, end: 2, weeks: [1] }] }]);
    const occN = D.dayOccurrences(semN, S.coursesOf(semN.id), now, S.overridesOf(semN.id)).list;
    const targetN = occN.find(o => o.course.name === '通知高亮课');
    U.state.view = 'week'; U.render();
    window.sakuraNative.onOpenToday(JSON.stringify({ date: todayKey, session: targetN.session.id, course: targetN.course.id }));
    const flashN = document.querySelector('.day-row.is-flash');
    ok('点通知跳到今日页', U.state.view === 'today');
    ok('今日页高亮通知对应的课程', !!flashN && flashN.dataset.sid === targetN.session.id && flashN.dataset.id === targetN.course.id);
    /* 每日早报（不带节次）：只跳今日页，不高亮 */
    U.state.view = 'week'; U.render();
    window.sakuraNative.onOpenToday(JSON.stringify({ date: todayKey, session: '', course: '', alarm: 'digest|' + todayKey }));
    ok('早报通知只跳今日页不高亮', U.state.view === 'today' && !document.querySelector('.day-row.is-flash'));
    U.state.todayHighlight = null;
    clearTimeout(U._todayHlTimer);
    U.state.view = 'week'; U.render();
  }

  // 25. 闹钟条目带定位字段（点通知后页面靠它找到那门课）
  {
    const now = new Date();
    const todayKey = D.ymd(now);
    const tomorrow = D.addDays(now, 1);
    const tomorrowKey = D.ymd(tomorrow);
    const semA = S.activeSchedule();
    S.updateSchedule(semA.id, { startDate: todayKey, totalWeeks: 18 });
    S.addCourses(semA.id, [{ name: '明日闹钟课', sessions: [{ day: D.weekdayOf(tomorrow), start: 1, end: 2, weeks: Array.from({ length: 18 }, (_, i) => i + 1) }] }]);
    S.updateSettings({ reminder: true, dailyDigest: false });
    const alA = SakuraNative.alarmList().find(a => a.date === tomorrowKey && a.session && a.course);
    ok('闹钟条目带 date / session / course', !!alA && alA.id.indexOf(alA.session) === 0);
  }

  // 25a. 选择学校：弹窗 + 搜索 + 选中自动回填教务地址与协议
  {
    U.state.view = 'transfer'; U.state.eduManualOpen = false; U.render();
    ok('导入页有「选择学校」入口', !!document.querySelector('[data-act="open-schools"]'));
    click('[data-act="edu-toggle-manual"]');
    ok('导入页有七种教务协议可选', ['qz', 'zf_new', 'servicehall', 'wisedu', 'urp', 'kingo', 'chaoxing']
      .every(p => !!document.querySelector('[data-act="edu-protocol"][data-protocol="' + p + '"]')));
    click('[data-act="edu-toggle-manual"]');
    U.action('open-schools', {});
    ok('学校弹窗打开且有列表', !!(U.state.modal && U.state.modal.type === 'school') &&
      document.querySelectorAll('#school-list .school-item').length > 0,
      String(document.querySelectorAll('#school-list .school-item').length));
    // 搜索拼音首字母
    U.state.schools.q = 'jndx';
    const box = document.querySelector('#school-list');
    box.innerHTML = U._schoolList();
    ok('按拼音首字母能搜到暨南大学', !!document.querySelector('#school-list [data-id="jnu"]'));
    // 省份筛选
    U.state.schools.q = '';
    U.state.schools.province = '广东';
    box.innerHTML = U._schoolList();
    ok('省份筛选后都是广东', Array.from(document.querySelectorAll('#school-list .school-item')).length > 0 &&
      U.state.schools.province === '广东');
    U.state.schools.province = '';
    // 选中暨南大学 → 自动回填
    U.action('pick-school', { dataset: { id: 'jnu' } });
    ok('选中学校自动回填地址与协议', U.state.transfer.eduUrl === 'https://jw.jnu.edu.cn' &&
      U.state.transfer.eduProtocol === 'servicehall' && !U.state.modal,
      U.state.transfer.eduUrl + '/' + U.state.transfer.eduProtocol);
  }

  // 25b. 教务系统导入（新正方：课表 + 校历 + 逐节作息；强智：HTML 课表）
  {
    const idxHtml = '<select id="xnm"><option value="2026" selected>2026</option></select><select id="xqm"><option value="3" selected>1</option></select><select id="xqh_id"><option value="2" selected>东校区</option></select>';
    const kb = JSON.stringify({ kbList: [
      { kcmc: '高等数学', xm: '张老师', cdmc: '教一101', xqj: '1', jcs: '1-2节', zcd: '1-16周', xqmc: '东校区', xqh_id: '2' },
      { kcmc: '大学英语', xm: '王老师', cdmc: '外语楼308', xqj: 3, jcs: '3-4节', zcd: '2-16周(单)', xqmc: '东校区', xqh_id: '2' }
    ] });
    const cal = JSON.stringify([{ zs: '1', rq: '2026-09-14/2026-09-20' }, { zs: '16', rq: '2026-12-28/2027-01-03' }]);
    const per = JSON.stringify([{ jcmc: '1', qssj: '08:00', jssj: '08:45' }, { jcmc: '2', qssj: '08:55', jssj: '09:40' }, { jcmc: '3', qssj: '10:00', jssj: '10:45' }]);
    let loginUrl = '';
    window.SakuraNative.eduAvailable = () => true;
    window.SakuraNative.eduLogin = async (url, opts) => { loginUrl = url; return { ok: true, captured: [] }; };
    window.SakuraNative.eduRequest = async req => {
      if (/XskbcxIndex/.test(req.url)) return { status: 200, body: idxHtml, url: req.url };
      if (/cxXsKb/.test(req.url)) return { status: 200, body: kb, url: req.url };
      if (/ZcByXnxq/.test(req.url)) return { status: 200, body: cal, url: req.url };
      if (/cxRjc/.test(req.url)) return { status: 200, body: per, url: req.url };
      return { status: 404, body: '', url: req.url };
    };
    U.state.transfer.eduUrl = 'https://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html';
    U.state.transfer.eduProtocol = 'zf_new';
    U.state.view = 'transfer'; U.render();
    ok('导入页有从教务系统导入入口', !!document.querySelector('[data-feature-card="edu"] [data-act="edu-toggle-manual"]'));
    click('[data-act="edu-toggle-manual"]');
    ok('点击手动填写后展开网址与进入网址按钮', !!document.querySelector('[data-feature-card="edu"] [data-act="edu-login"]') && !!document.querySelector('[data-tr="eduUrl"]'));
    await U.eduStartImport();
    ok('教务登录打开的是学校官方登录页', loginUrl === 'https://jw.abc.edu.cn/jwglxt/xtgl/login_slogin.html', loginUrl);
    const pEdu = U.state.transfer.imagePending;
    ok('新正方读取到课表、校历与逐节作息', !!pEdu && pEdu.source === 'edu' && pEdu.courses.length === 2 &&
      pEdu.sections.length === 3 && pEdu.term && pEdu.term.start === '2026-09-14' && pEdu.sectionsChoice === 'image',
      pEdu && JSON.stringify({ c: pEdu.courses.length, s: pEdu.sections && pEdu.sections.length }));
    ok('教务导入记住学校地址', !!(S.settings.eduLast && S.settings.eduLast.protocol === 'zf_new' && S.settings.eduLast.url === U.state.transfer.eduUrl));
    const beforeEdu = S.db.schedules.length;
    U.action('confirm-image', {});
    const semEdu = S.activeSchedule();
    ok('教务导入写入新课表（作息 + 开学日期）', S.db.schedules.length === beforeEdu + 1 && semEdu.name === '教务导入课表' &&
      semEdu.startDate === '2026-09-14' && semEdu.sections.length === 3 && semEdu.sections[0].start === '08:00');
    ok('教务导入自带作息，配置流程跳过智能调整', !!(U.state.modal && U.state.modal.type === 'import-flow' && U.state.importFlow && U.state.importFlow.hasOwnTime === true));
    if (U.state.modal) U.closeModal();

    /* 强智：HTML 课表页面（无逐节时间时回退到现有节次时间选择） */
    const qzHtml = '<table id="kbtable"><tr><th>节次</th><th>星期一</th><th>星期二</th></tr><tr><th>第1-2节<br>08:30-10:00</th><td><div class="kbcontent">大学物理<br><font title="老师">周老师</font><br><font title="教室">物理楼501</font><br><font title="周次(节次)">1-16(周) 1-2节</font></div></td><td><div class="kbcontent">&nbsp;</div></td></tr></table>';
    window.SakuraNative.eduRequest = async req => ({ status: 200, body: qzHtml, url: req.url });
    U.state.transfer.imagePending = null;
    U.state.transfer.eduUrl = 'http://jw.abc.edu.cn/jsxsd/';
    U.state.transfer.eduProtocol = 'qz';
    U.state.view = 'transfer'; U.render();
    await U.eduStartImport();
    const pQz = U.state.transfer.imagePending;
    ok('强智读取到课表并回退到择节次时间', !!pQz && pQz.source === 'edu' && pQz.courses.length === 1 &&
      pQz.sections === null && pQz.sectionsChoice === 'current' && pQz.warnings.some(w => w.indexOf('逐节时间') >= 0),
      pQz && JSON.stringify({ c: pQz.courses.length, sc: pQz.sectionsChoice }));
    U.action('cancel-image', {});
    U.state.view = 'week'; U.render();

    /* 服务大厅/CAS：登录后靠原生抓取桥捕获课表接口 JSON，再解析 */
    const capJson = JSON.stringify({ code: 0, data: { list: [
      { courseName: '离散数学', teacherName: '刘老师', room: '信B205', weekday: 5, section: '3-4', weeks: '1-16周' }
    ] } });
    let hallLoginUrl = '';
    window.SakuraNative.eduLogin = async (url, opts) => {
      hallLoginUrl = url;
      return { ok: true, captured: [{ url: 'https://jw.jnu.edu.cn/api/kb', body: capJson }] };
    };
    U.state.transfer.imagePending = null;
    U.state.transfer.eduUrl = 'https://jw.jnu.edu.cn';
    U.state.transfer.eduProtocol = 'servicehall';
    U.state.view = 'transfer'; U.render();
    ok('导入页有服务大厅/CAS 协议入口', !!document.querySelector('[data-act="edu-protocol"][data-protocol="servicehall"]'));
    await U.eduStartImport();
    ok('服务大厅登录带 capture 打开学校页面', hallLoginUrl === 'https://jw.jnu.edu.cn', hallLoginUrl);
    const pHall = U.state.transfer.imagePending;
    ok('服务大厅从捕获 JSON 解析出课表', !!pHall && pHall.source === 'edu' && pHall.courses.length === 1 &&
      pHall.courses[0].name === '离散数学' && pHall.courses[0].sessions[0].day === 5,
      pHall && JSON.stringify({ c: pHall.courses.length, n: pHall.courses[0] && pHall.courses[0].name }));
    U.action('cancel-image', {});
    U.state.view = 'week'; U.render();

    /* 解析失败（抓到数据但识别不出课表）时，提供「导出抓取数据」调试按钮 */
    window.SakuraNative.eduLogin = async (url, opts) => ({ ok: true, captured: [{ url: 'https://jw.jnu.edu.cn/api/kb', body: JSON.stringify({ foo: 'bar' }) }] });
    U.state.transfer.imagePending = null;
    U.state.transfer.eduUrl = 'https://jw.jnu.edu.cn';
    U.state.transfer.eduProtocol = 'servicehall';
    U.state.view = 'transfer'; U.render();
    await U.eduStartImport();
    ok('识别不出课表时进入 error 状态', !!(U.state.transfer.edu && U.state.transfer.edu.step === 'error'));
    ok('error 状态提供「导出抓取数据」按钮', !!document.querySelector('[data-act="edu-debug-export"]'));
    U.state.view = 'week'; U.render();

    /* 网页表格（HTML）兜底：没 JSON 接口时，从渲染出的表格 HTML 解析课表 */
    const hallHtml = '<table><tr><th>节次</th><th>星期一</th><th>星期二</th></tr>' +
      '<tr><th>第1-2节</th><td>大学英语<br>王老师<br>1-16周<br>A101</td><td>高等数学<br>李老师<br>1-8周<br>B202</td></tr></table>';
    window.SakuraNative.eduLogin = async (url, opts) => ({ ok: true, captured: [], html: hallHtml });
    U.state.transfer.imagePending = null;
    U.state.transfer.eduUrl = 'https://jw.jnu.edu.cn';
    U.state.transfer.eduProtocol = 'servicehall';
    U.state.view = 'transfer'; U.render();
    await U.eduStartImport();
    const pHtml = U.state.transfer.imagePending;
    ok('服务大厅从网页表格解析出课表', !!pHtml && pHtml.source === 'edu' && pHtml.courses.length === 2 &&
      pHtml.courses.some(c => c.name === '大学英语') && pHtml.courses.some(c => c.name === '高等数学'),
      pHtml && JSON.stringify({ c: pHtml.courses.length }));
    U.action('cancel-image', {});
    U.state.view = 'week'; U.render();

    /* 服务大厅「我的课表」FullCalendar 周视图：课名 / 老师 / 地点 / 周次 / 节次 + 逐节作息 */
    const hallCal = (() => {
      const ev = (name, sub, room, time, tips) => {
        const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        const rows = tips.map(([k, v]) => '<tr><th>' + k + '：</th><td>' + esc(v) + '</td></tr>').join('');
        return '<a class="fc-time-grid-event fc-v-event fc-event fc-start fc-end" lay-tips="<table class=&quot;kb-tips&quot;>' + rows + '</table>" style="inset: 0;">' +
          '<div class="fc-content"><div class="fc-time" data-start="' + time.split(' - ')[0] + '" data-full="' + time + '"><span>' + time + '</span></div>' +
          '<div class="fc-title"><div>' + name + '</div><div>' + sub + '</div><div>' + room + '</div></div></div><div class="fc-bg"></div></a>';
      };
      return '<html><body><div id="calendar" class="fc">' +
        ev('病理学', '金贺[1-2周][2学时]', '教学楼A503', '08:30 - 10:00', [['类型', '上课任务[理论教学]'], ['课程', '[TMP0119]病理学'], ['星期', '1'], ['节次', '第01-02节'], ['上课周次', '1-2'], ['教学场地', '教学楼A503'], ['授课教师', '金贺']]) +
        ev('体育(3)', '林苑[1-2周][2学时]', '游泳池', '14:00 - 15:30', [['类型', '上课任务[体育教学]'], ['课程', '[TMP0733]体育(3)'], ['星期', '2'], ['节次', '第06-07节'], ['上课周次', '1-2'], ['教学场地', '游泳池'], ['授课教师', '林苑']]) +
        '</div></body></html>';
    })();
    window.SakuraNative.eduLogin = async (url, opts) => ({ ok: true, captured: [], html: hallCal });
    U.state.transfer.imagePending = null;
    U.state.transfer.eduUrl = 'https://jw.gzucm.edu.cn';
    U.state.transfer.eduProtocol = 'servicehall';
    U.state.view = 'transfer'; U.render();
    await U.eduStartImport();
    const pCal = U.state.transfer.imagePending;
    ok('服务大厅从 FullCalendar 课表页解析出课表（含地点）', !!pCal && pCal.source === 'edu' && pCal.courses.length === 2 &&
      pCal.courses.some(c => c.name === '病理学' && c.location === '教学楼A503'),
      pCal && JSON.stringify({ c: pCal.courses.length, l: pCal.courses[0] && pCal.courses[0].location }));
    ok('服务大厅课表页反推出逐节作息并默认采用', !!pCal && Array.isArray(pCal.sections) && pCal.sections.length === 7 &&
      pCal.sections[0].start === '08:30' && pCal.sectionsChoice === 'image',
      pCal && JSON.stringify({ s: pCal.sections && pCal.sections.length, c: pCal.sectionsChoice }));
    const beforeCal = S.db.schedules.length;
    U.action('confirm-image', {});
    const semCal = S.activeSchedule();
    const calCourses = S.coursesOf(semCal.id);
    ok('FullCalendar 导入写入新课表与地点', S.db.schedules.length === beforeCal + 1 && semCal.sections.length === 7 &&
      semCal.style.sectionTo === 7 && calCourses.some(c => c.name === '病理学' && c.sessions[0].location === '教学楼A503'),
      JSON.stringify({ secs: semCal.sections.length, to: semCal.style.sectionTo, n: calCourses.length }));
    if (U.state.modal) U.closeModal();
  }

  // 26-28. 权限自检：通知 + 精确闹钟 + 锁屏通知 + 日历必须开启；通知被系统关掉；每次更新后检查其他权限
  {
    const permCalls = [];
    let pst = { native: true, sdk: 34, notifications: false, notificationsEnabled: true, notificationsChannel: true, calendar: false, installUnknown: true };
    window.SakuraNative = {
      available: true,
      status() { return JSON.parse(JSON.stringify(pst)); },
      requestNotifications() { permCalls.push('notify'); },
      requestCalendar() { permCalls.push('calendar'); },
      openNotificationSettings() { permCalls.push('openNotifySettings'); },
      openInstallSettings() { permCalls.push('openInstall'); },
      syncAlarms() {}, openCalendarApp() {}, saveFile() {}, saveImage() {}, toast() {}, setLang() {}
    };
    S.updateSettings({ lastSeenVersion: U.version, lastPermAuditVersion: '', lockScreenGuided: false });
    U._permSkipped = false;
    if (U.state.modal) { U.state.modal = null; U.renderModal(); }

    // 26. 缺通知 + 锁屏通知 + 日历：强制引导，关不掉；一键开启按顺序引导，开齐自动放行
    U.showPermissions();
    ok('缺通知/锁屏通知/日历弹出强制权限引导', !!(U.state.modal && U.state.modal.type === 'permissions' && !U.state.modal.audit));
    ok('三项必须权限且日历为按需、没有跳过按钮', document.querySelectorAll('#modal-root .perm-row').length === 4 &&
      document.querySelectorAll('#modal-root .perm-tag').length === 3 && !document.querySelector('#modal-root [data-act="close"]'));
    U.closeModal();
    ok('必须权限没开齐时关不掉引导', !!(U.state.modal && U.state.modal.type === 'permissions'));
    U.requestAllPermissions();
    ok('一键开启先申请通知', permCalls.join(',') === 'notify');
    pst.notifications = true;
    window.sakuraNative.onPermission('notification', true);
    await sleep(900);   /* 自动续请求要等上一个系统授权框完全关闭（700ms） */
    ok('通知开好后自动接着引导锁屏通知', permCalls.join(',') === 'notify,openNotifySettings');
    window.dispatchEvent(new Event('sakura:resume'));   /* 从系统通知管理返回 */
    await sleep(900);
    ok('锁屏通知引导完成后即算开启必须权限（日历按需不强制）', permCalls.join(',') === 'notify,openNotifySettings');
    ok('必须权限都开齐后自动关闭引导', !U.state.modal);

    // 27. 通知权限在但系统总开关被关：状态识别 + 去系统设置，回前台自动复查放行
    permCalls.length = 0;
    pst = { native: true, sdk: 34, notifications: true, notificationsEnabled: false, notificationsChannel: true, calendar: true, installUnknown: true };
    S.updateSettings({ lastSeenVersion: U.version, lastPermAuditVersion: U.version });
    U.showPermissions();
    ok('系统关闭通知时识别为未开启', !!(U.state.modal && document.querySelector('#modal-root .perm-state').textContent === '系统已关闭'));
    U.requestAllPermissions();
    ok('系统关闭通知时跳去通知设置页', permCalls.join(',') === 'openNotifySettings');
    U._permAuto = false;
    pst.notificationsEnabled = true;
    window.dispatchEvent(new Event('sakura:resume'));
    ok('回到前台复查后自动放行', !U.state.modal);

    // 28. 每次更新后检查其他权限（安装未知应用）：只查一次；更新弹窗里也有提示
    pst = { native: true, sdk: 34, notifications: true, notificationsEnabled: true, notificationsChannel: true, calendar: true, installUnknown: false };
    S.updateSettings({ lastSeenVersion: U.version, lastPermAuditVersion: '' });
    U.showPermissions();
    ok('更新后检查其他权限并弹出审计', !!(U.state.modal && U.state.modal.type === 'permissions' && U.state.modal.audit &&
      document.querySelectorAll('#modal-root .perm-row').length === 5 && S.settings.lastPermAuditVersion === U.version));
    ok('审计里给出安装未知应用入口', !!document.querySelector('#modal-root [data-act="native-install-perm"]'));
    U.closeModal();
    ok('审计可关闭且同一版本不再重复弹', !U.state.modal && (U.showPermissions(), !U.state.modal));
    U.state.update = { version: '9.9.9', body: '- x', apkUrl: 'https://x/a.apk', pageUrl: '', phase: 'idle' };
    U.state.modal = { type: 'update' }; U.renderModal();
    ok('更新弹窗提示安装未知应用未开启', !!document.querySelector('#modal-root .update-perm-note [data-act="native-install-perm"]'));
    U.state.modal = null; U.state.update = null; U.renderModal();

    // 设置页（手机与系统）列出其他权限与权限自检入口
    U.state.view = 'settings'; U.state.settingsPage = 'phone'; U.render();
    ok('设置页有安装未知应用与权限自检', document.body.innerHTML.indexOf('安装未知应用') >= 0 && !!document.querySelector('[data-act="check-permissions"]'));

    delete window.SakuraNative;
    U.state.settingsPage = null; U.state.view = 'week'; U.render();
  }

  // 29. 隔多个版本更新：更新公告把每个版本的更新内容都列出
  {
    // 首次进入新版本（showChangelog）：用内置 RELEASE_NOTES 聚合中间所有版本
    S.updateSettings({ lastSeenVersion: '1.30.0' });
    U.showChangelog();
    const clNotes = (U.state.modal && U.state.modal.type === 'changelog') ? (U.state.modal.notes || []) : [];
    ok('隔多版本时 changelog 聚合所有中间版本', clNotes.length >= 5, 'notes=' + clNotes.length);
    ok('changelog 最新版本排在最上', clNotes.length && clNotes[0].version === U.version, clNotes[0] && clNotes[0].version);
    const clGroups = document.querySelectorAll('#modal-root .changelog-group-title').length;
    ok('changelog 每个版本一个分组标题', clGroups === clNotes.length, clGroups + '/' + clNotes.length);
    U.state.modal = null; U.renderModal();

    // 应用内检测到新版本（updateModal）：notes 按版本分组渲染
    U.state.update = {
      version: '9.9.9', body: '- x',
      notes: [
        { version: '9.9.9', items: ['最新一条'] },
        { version: '9.9.8', items: ['中间一条'] },
        { version: '9.9.7', items: ['最早一条'] }
      ],
      apkUrl: 'https://x/a.apk', pageUrl: '', phase: 'idle'
    };
    U.state.modal = { type: 'update' }; U.renderModal();
    ok('update 弹窗列出每个版本分组', document.querySelectorAll('#modal-root .changelog-group-title').length === 3,
      document.querySelectorAll('#modal-root .changelog-group-title').length);
    ok('update 分组标题为版本号', !!document.querySelector('#modal-root .changelog-group-title') &&
      document.querySelector('#modal-root .changelog-group-title').textContent === 'v9.9.9');

    // 单版本更新公告不显示分组标题（保持原样）
    U.state.update = { version: '9.9.9', body: '- x', notes: [{ version: '9.9.9', items: ['单条'] }], apkUrl: '', pageUrl: '', phase: 'idle' };
    U.state.modal = { type: 'update' }; U.renderModal();
    ok('单版本更新公告不显示分组标题', document.querySelectorAll('#modal-root .changelog-group-title').length === 0);
    U.state.modal = null; U.state.update = null; U.renderModal();
    S.updateSettings({ lastSeenVersion: U.version });
  }

  // 30. Android 系统返回键：关弹层 → 退设置二级页 → 回周视图 → 交给原生退出
  {
    U.state.view = 'week'; U.state.settingsPage = null; U.state.modal = { type: 'add-menu' }; U.renderModal();
    ok('返回键先关弹层', U.androidBack() === 'handled' && !U.state.modal, U.state.modal && U.state.modal.type);
    U.state.view = 'settings'; U.state.settingsPage = 'look'; U.state.modal = null; U.render();
    ok('返回键从设置二级页回列表', U.androidBack() === 'handled' && U.state.settingsPage === null && U.state.view === 'settings', String(U.state.settingsPage));
    ok('返回键从其它标签回周视图', U.androidBack() === 'handled' && U.state.view === 'week', U.state.view);
    ok('周视图无弹层时返回 exit 交给原生退出', U.androidBack() === 'exit');
  }

  // 31. 坏 CSV 解析出 0 门课时，弹窗不显示「写入新课表」按钮
  {
    U.state.view = 'transfer'; U.state.transfer.pending = { courses: [], warnings: ['缺少必要表头：课程 / 星期 / 开始节次。'] }; U.render(); U.openImportPreview();
    ok('0 门课时弹窗不显示写入按钮', !document.querySelector('#modal-root [data-act="confirm-csv"]'));
    ok('0 门课时仍可点「算了」清掉预览', !!document.querySelector('#modal-root [data-act="cancel-csv"]'));
    U.action('cancel-csv', {}); U.state.transfer.message = null; U.state.view = 'week'; U.render();
  }

  // 32. 课表背景图：入口、压缩保存、套用样式、移除
  {
    S.updateSettings({ bgImage: '', bgDim: 62 });
    U.state.view = 'settings'; U.state.settingsPage = 'look'; U.state.modal = null; U.render();
    ok('外观页有背景图入口与遮罩滑块', !!document.querySelector('[data-act="pick-bg"]') && !!document.querySelector('[data-bg-dim]'));
    U.ensureBgInput();
    const bgInp = document.getElementById('bg-file');
    U.render(true);
    ok('选图 input 挂在 body 上，重绘 #app 后仍在（选图返回不丢 change）',
      !!bgInp && bgInp.parentElement === document.body && document.getElementById('bg-file') === bgInp && !document.querySelector('#app #bg-file'));
    U.state.view = 'week'; U.render();
    const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 900;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#336699'; ctx.fillRect(0, 0, 1600, 900);
    ctx.fillStyle = '#ffee88'; ctx.fillRect(100, 100, 600, 300);
    const blob = await new Promise(res => cv.toBlob(b => res(b), 'image/jpeg', 0.9));
    const applied = await U.setBgFromFile(new File([blob], 'bg.jpg', { type: 'image/jpeg' }));
    const saved = S.settings.bgImage || '';
    ok('选图后压缩成 data URL 并保存', applied === true && saved.indexOf('data:image/jpeg;base64,') === 0 && saved.length <= 700000, 'len=' + saved.length);
    const board = document.querySelector('.board');
    const bst = board ? (board.getAttribute('style') || '') : '';
    const bbg = board ? getComputedStyle(board).backgroundImage : '';
    ok('周视图课表板套用背景图与遮罩', !!board && board.classList.contains('has-bg') &&
      /--board-photo:\s*url\(/.test(bst) && /--photo-dim:\s*62%/.test(bst) && bbg.indexOf('data:image/jpeg') >= 0, String(bbg).slice(0, 60));
    U.state.view = 'settings'; U.state.settingsPage = 'look'; U.render();
    ok('外观页出现背景预览与移除按钮', !!document.querySelector('.bg-preview') && !!document.querySelector('[data-act="clear-bg"]'));
    document.querySelector('[data-act="clear-bg"]').click();
    U.state.view = 'week'; U.render();
    const board2 = document.querySelector('.board');
    ok('移除背景图后恢复纯色课表板', !S.settings.bgImage && !!board2 && !board2.classList.contains('has-bg'));
  }

  // 33. 导入一律新建课表 + 2 步配置向导（当前第几周反算开学日 / 实时回显 / 一键模板 / 按时段生成 / 顺延修改 / 完成）
  {
    /* 先准备一张已有课表与一门课，确认 CSV 导入不会覆盖它 */
    const oldSem = S.createSchedule('原有课表', { startDate: '2026-09-07', totalWeeks: 18 });
    S.addCourses(oldSem.id, [{ name: '原有课程', teacher: '', location: '', color: '#2F7E8C', note: '', sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2] }] }]);
    const oldCount = S.coursesOf(oldSem.id).length;
    const schedBeforeCsv = S.schedules.length;

    U.state.view = 'transfer'; U.state.modal = null; U.state.importFlow = null; U.state.secDraft = null;
    U.state.transfer.csv = '课程,教师,教室,星期,开始节次,结束节次,周次,备注\n高等数学,李老师,教A101,周一,1,2,1-16,';
    U.state.transfer.pending = null;
    U.render();
    U.action('parse-csv', {});
    ok('CSV 解析出待写入课程并弹出预览弹窗', !!(U.state.transfer.pending && U.state.transfer.pending.courses.length === 1) &&
      U.state.modal && U.state.modal.type === 'import-preview');
    U.action('confirm-csv', {});
    const csvSem = S.activeSchedule();
    ok('CSV 导入新建课表，不覆盖原有课表', S.schedules.length === schedBeforeCsv + 1 && csvSem.id !== oldSem.id &&
      S.coursesOf(oldSem.id).length === oldCount && S.coursesOf(csvSem.id).some(c => c.name === '高等数学'),
      'schedules=' + S.schedules.length);
    ok('CSV 导入后进入 2 步配置向导', U.state.modal && U.state.modal.type === 'import-flow' && U.state.importFlow && U.state.importFlow.step === 'basic');
    ok('第 1 步含命名 / 现在是第几周 / 开学日期 / 实时回显，且无冗余跳转与误跳直接完成',
      !!document.querySelector('#modal-root [data-flow="name"]') &&
      !!document.querySelector('#modal-root [data-flow="curWeek"]') &&
      !!document.querySelector('#modal-root [data-flow="weeks"]') &&
      !!document.querySelector('#modal-root .flow-week-live') &&
      !document.querySelector('#modal-root [data-act="flow-open-term"]') &&
      !document.querySelector('#modal-root [data-act="flow-quick-finish"]'));

    /* 改名 + 改周数 + 选「现在是第 5 周」自动反算开学日期 */
    const nameInp = document.querySelector('#modal-root [data-flow="name"]');
    nameInp.value = '大二上学期';
    nameInp.dispatchEvent(new Event('input', { bubbles: true }));
    nameInp.dispatchEvent(new Event('change', { bubbles: true }));
    const weekSel = document.querySelector('#modal-root [data-flow="weeks"]');
    weekSel.value = '16';
    weekSel.dispatchEvent(new Event('change', { bubbles: true }));
    const curSel = document.querySelector('#modal-root [data-flow="curWeek"]');
    curSel.value = '5';
    curSel.dispatchEvent(new Event('change', { bubbles: true }));
    ok('改名、总周数与「现在是第 5 周」反算开学日生效',
      S.schedule(csvSem.id).name === '大二上学期' && S.schedule(csvSem.id).totalWeeks === 16 &&
      D.weekOf(S.schedule(csvSem.id), new Date()) === 5 &&
      (document.querySelector('#modal-root .flow-week-live') || {}).textContent.indexOf('今天是第 5 周') >= 0);

    /* 第 2 步：一键作息模板 + 逐节修改同步顺延 + 确认并完成 */
    U.action('flow-next', {});
    ok('进入第 2 步上课时间核对（含一键模板与分组时间表）', U.state.importFlow.step === 'time' &&
      !!document.querySelector('#modal-root [data-act="flow-preset"][data-preset="p800"]') &&
      document.querySelectorAll('#modal-root .flow-sec-group').length >= 2);
    U.action('flow-preset', { dataset: { preset: 'p800' } });
    ok('点「8:00 开课」模板生成 11 节（上午 4 + 下午 4 + 晚上 3）',
      U.state.secDraft.sections.length === 11 &&
      U.state.secDraft.sections[0].start === '08:00' &&
      U.state.secDraft.sections[2].start === '10:00' &&
      U.state.secDraft.sections[4].start === '13:30' &&
      U.state.secDraft.sections[8].start === '19:00');

    /* 逐节调整第 1 节并勾选「同步顺延本时段后续节次」 */
    U.action('open-section-time', { dataset: { i: '0' } });
    ok('第 2 步可打开滚轮调整单节且含「同步顺延本时段后续节次」开关',
      U.state.modal.type === 'section-time' && U.state.modal.fromFlow === true &&
      !!document.querySelector('#modal-root #sec-shift-next'));
    document.querySelector('#modal-root [data-wheel="sh"]').dataset.value = '8';
    document.querySelector('#modal-root [data-wheel="sm"]').dataset.value = '30';
    document.querySelector('#modal-root [data-wheel="eh"]').dataset.value = '9';
    document.querySelector('#modal-root [data-wheel="em"]').dataset.value = '15';
    document.querySelector('#modal-root #sec-shift-next').checked = true;
    U.action('apply-section-time', { dataset: { i: '0' } });
    ok('顺延开关生效：上午第 1–4 节整体推后 30 分钟，下午第 5 节不受影响',
      U.state.modal.type === 'import-flow' &&
      U.state.secDraft.sections[0].start === '08:30' &&
      U.state.secDraft.sections[1].start === '09:25' &&
      U.state.secDraft.sections[4].start === '13:30',
      U.state.secDraft.sections.slice(0, 5).map(s => s.start).join(','));

    /* 确认并完成 */
    ok('无异常时「确认并完成」直接可用', document.querySelector('#modal-root [data-act="flow-finish"]').disabled === false);
    U.action('flow-finish', {});
    const doneSem = S.schedule(csvSem.id);
    ok('完成配置后新课表应用精确节次', !U.state.modal && !U.state.importFlow && doneSem.sections.length === 11 &&
      doneSem.sections[0].start === '08:30' && doneSem.sections[4].start === '13:30' && doneSem.sections[8].start === '19:00' &&
      doneSem.sectionsPreset === 0, JSON.stringify(doneSem.sections.slice(0, 2)));
  }

  // 34. 自带时间的导入保留原节次并支持「直接完成」与「已识别作息」模板
  {
    U.state.view = 'transfer'; U.state.modal = null; U.state.importFlow = null; U.state.secDraft = null;
    const imgSections = [{ no: 1, start: '08:10', end: '08:55' }, { no: 2, start: '09:05', end: '09:50' }, { no: 3, start: '10:10', end: '10:55' }, { no: 4, start: '11:05', end: '11:50' }];
    U.state.transfer.imagePending = {
      courses: [{ name: '自带时间课', teacher: '', location: '', color: '#2F7E8C', note: '', sessions: [{ day: 2, start: 1, end: 2, weeks: [1] }] }],
      sections: imgSections, term: { start: '2026-09-14', end: null }, warnings: []
    };
    U.state.transfer.message = null; U.state.transfer.warn = false;
    U.render();
    U.action('confirm-image', {});
    const imgSem = S.activeSchedule();
    ok('自带时间的导入进入向导且第 1 步提供「直接完成」', U.state.modal && U.state.modal.type === 'import-flow' &&
      U.state.importFlow.hasOwnTime === true && !!document.querySelector('#modal-root [data-act="flow-quick-finish"]') &&
      imgSem.sections.length === 4 && imgSem.sections[0].start === '08:10');
    U.action('flow-next', {});
    ok('第 2 步保留已识别 4 节且提供「已识别作息」快捷按钮', U.state.importFlow.step === 'time' &&
      document.querySelectorAll('#modal-root .flow-sec-row').length === 4 &&
      !!document.querySelector('#modal-root [data-act="flow-preset"][data-preset="own"]'));
    U.action('flow-finish', {});
    ok('自带时间确认后完成并保留原节次', !U.state.modal && S.schedule(imgSem.id).sections.length === 4 && S.schedule(imgSem.id).sections[0].start === '08:10');
  }

  // 35. 主题化进入加载页：四套主题各有对应配色，启动时按已存主题预判
  {
    const htmlText = await (await fetch('index.html')).text();
    const themeIds = ['dusk', 'sakura', 'light', 'night'];
    ok('进入加载页为四套主题都提供配色', themeIds.every(t => htmlText.indexOf('#splash[data-theme="' + t + '"]') >= 0));
    ok('启动时写入 __sakuraSplash（主题与顶色）', !!(window.__sakuraSplash && window.__sakuraSplash.theme === 'sakura' && /^#/.test(window.__sakuraSplash.top || '')),
      JSON.stringify(window.__sakuraSplash));
    S.updateSettings({ theme: 'sakura' });
    U.applyTheme('sakura');
    ok('切换主题后 html data-theme 同步', document.documentElement.getAttribute('data-theme') === 'sakura');
  }

  // 36. 测试上课提醒：提醒与通知页的按钮，5 秒后按上课提醒格式弹出「测试课程」，不写进课表
  {
    U.state.view = 'settings'; U.state.settingsPage = 'remind'; U.state.modal = null; U.render();
    const btn = document.querySelector('[data-act="test-class-reminder"]');
    ok('提醒与通知页有「测试上课提醒」按钮', !!btn && document.getElementById('view').textContent.indexOf('测试上课提醒') >= 0);
    const schedBeforeTest = S.schedules.length;
    const coursesBeforeTest = S.db.courses.length;

    /* 网页端：按钮派发 5 秒测试事件；把通知换成假的验证到点内容（用 1 秒缩短等待） */
    let evDetail = null;
    const onTestEv = ev => { evDetail = ev.detail; };
    window.addEventListener('sakura:test-reminder', onTestEv);
    btn.click();
    window.removeEventListener('sakura:test-reminder', onTestEv);
    ok('点击测试按钮派发 5 秒后提醒事件', !!(evDetail && evDetail.delayMs === 5000), JSON.stringify(evDetail));

    const realNotif = window.Notification;
    const notes = [];
    function FakeNotif(title, opts) { notes.push({ title, opts }); }
    FakeNotif.permission = 'granted';
    Object.defineProperty(window, 'Notification', { value: FakeNotif, configurable: true, writable: true });
    window.dispatchEvent(new CustomEvent('sakura:test-reminder', { detail: { delayMs: 1000 } }));
    await sleep(1250);
    Object.defineProperty(window, 'Notification', { value: realNotif, configurable: true, writable: true });
    ok('5 秒测试提醒按上课提醒格式弹出「测试课程」',
      notes.length === 1 && notes[0].title === '上课了' && /^测试课程 · \d{2}:\d{2} · 测试提醒$/.test(notes[0].opts.body),
      JSON.stringify(notes[0]));
    ok('测试课程不写进课表', S.schedules.length === schedBeforeTest && S.db.courses.length === coursesBeforeTest);
    U.state.view = 'week'; U.render();
  }

  // 37. 精确闹钟（Android 12+「闹钟和提醒」）是必须权限：缺了强制引导去允许，开齐才放行；测试提醒也要先允许
  {
    let exactOpened = 0;
    let notifySettingsOpened = 0;
    const nativeToasts = [];
    const testCalls = [];
    let exactState = false;
    const stub = {
      available: true,
      status() {
        return { native: true, notifications: true, notificationsEnabled: true, notificationsChannel: true, exact: exactState, calendar: true, installUnknown: true, sdk: 34 };
      },
      openExactAlarmSettings() { exactOpened++; },
      openNotificationSettings() { notifySettingsOpened++; },
      toast(m) { nativeToasts.push(m); },
      testClassReminder(ms) { testCalls.push(ms); return true; },
      testNotification() {}
    };
    window.SakuraNative = stub;
    S.updateSettings({ lastSeenVersion: U.version, lastPermAuditVersion: U.version });
    U.state.modal = null; U.renderModal();
    U.state.view = 'week'; U.render();

    U.showPermissions();
    ok('缺精确闹钟弹出强制权限引导', !!(U.state.modal && U.state.modal.type === 'permissions' && !U.state.modal.audit));
    ok('精确闹钟标为必须且没有跳过按钮', document.querySelectorAll('#modal-root .perm-row').length === 4 &&
      document.querySelectorAll('#modal-root .perm-tag').length === 3 &&
      !!document.querySelector('#modal-root [data-act="perm-request"][data-perm="exact"]') &&
      !document.querySelector('#modal-root [data-act="close"]'));
    U.closeModal();
    ok('精确闹钟没开时关不掉引导', !!(U.state.modal && U.state.modal.type === 'permissions'));
    U.requestAllPermissions();
    ok('一键开启跳到系统「闹钟和提醒」设置页',
      exactOpened === 1,
      'opened=' + exactOpened);
    exactState = true;
    window.dispatchEvent(new Event('sakura:resume'));
    ok('从系统设置允许精确闹钟后回到 App 自动放行', !U.state.modal);

    exactState = false;
    U.state.view = 'settings'; U.state.settingsPage = 'remind'; U.state.modal = null; U.render();
    ok('精确闹钟未开启时提醒页显示未开启与「去开启」入口',
      !!document.querySelector('[data-act="native-exact"]') && document.getElementById('view').textContent.indexOf('未开启') >= 0);
    click('[data-act="native-exact"]');
    ok('点击「去开启」调用原生精确闹钟设置页', exactOpened === 2);
    click('[data-act="test-class-reminder"]');
    ok('精确闹钟未开启时测试提醒不排上并强制引导',
      testCalls.length === 0 && !!(U.state.modal && U.state.modal.type === 'permissions') &&
      document.getElementById('toast-root').textContent.indexOf('先允许「闹钟和提醒」') >= 0,
      JSON.stringify(testCalls));
    exactState = true;
    window.dispatchEvent(new Event('sakura:resume'));
    ok('允许精确闹钟后引导自动关闭', !U.state.modal);
    U.render();
    ok('精确闹钟已开启时显示可以精确响铃且不再显示去开启', !document.querySelector('[data-act="native-exact"]') &&
      document.getElementById('view').textContent.indexOf('可以精确响铃') >= 0);
    click('[data-act="test-class-reminder"]');
    ok('精确闹钟开启后测试提醒正常排上 5 秒后提醒',
      testCalls.length === 1 && testCalls[0] === 5000,
      JSON.stringify(testCalls));
    ok('提醒页有「锁屏通知」行（状态 + 去设置入口）',
      !!document.querySelector('[data-act="native-lockscreen-guide"]') &&
      document.getElementById('view').textContent.indexOf('锁屏通知') >= 0 &&
      document.getElementById('view').textContent.indexOf('悬浮通知') >= 0);
    click('[data-act="native-lockscreen-guide"]');
    ok('点击锁屏通知引导跳到系统通知管理并提示勾选锁屏 / 悬浮通知',
      notifySettingsOpened === 1 && nativeToasts.some(t => t.indexOf('锁屏通知') >= 0 && t.indexOf('悬浮通知') >= 0),
      JSON.stringify({ opened: notifySettingsOpened, toasts: nativeToasts }));
    delete window.SakuraNative;
    U.state.view = 'week'; U.render();
  }

  // 38. 锁屏通知也是必须权限：缺了强制引导（跳系统通知管理页），返回 App 记为已完成；没完成关不掉
  {
    S.updateSettings({ lockScreenGuided: false });
    U._lockPending = false;
    let opened = 0;
    const toasts = [];
    window.SakuraNative = {
      available: true,
      status() { return { native: true, notifications: true, notificationsEnabled: true, notificationsChannel: true, exact: true, calendar: true, installUnknown: true, sdk: 34 }; },
      openNotificationSettings() { opened++; },
      toast(m) { toasts.push(m); }
    };
    U.state.modal = null; U.renderModal();
    U.state.view = 'week'; U.render();

    U.showPermissions();
    ok('缺锁屏通知弹出强制引导且关不掉',
      !!(U.state.modal && U.state.modal.type === 'permissions') &&
      document.querySelectorAll('#modal-root .perm-row').length === 4 &&
      document.querySelectorAll('#modal-root .perm-tag').length === 3 &&
      !!document.querySelector('#modal-root [data-act="perm-request"][data-perm="lockscreen"]'));
    U.closeModal();
    ok('锁屏通知没完成时关不掉引导', !!(U.state.modal && U.state.modal.type === 'permissions'));
    U.requestAllPermissions();
    ok('一键开启跳到系统通知管理并提示勾选锁屏 / 悬浮通知',
      opened === 1 && toasts.some(t => t.indexOf('锁屏通知') >= 0 && t.indexOf('悬浮通知') >= 0) && S.settings.lockScreenGuided !== true,
      JSON.stringify({ opened: opened, toasts: toasts }));
    window.dispatchEvent(new Event('sakura:resume'));
    ok('从系统通知管理返回后记为已完成并自动放行',
      S.settings.lockScreenGuided === true && !U.state.modal);

    U.state.view = 'settings'; U.state.settingsPage = 'remind'; U.state.modal = null; U.render();
    ok('提醒页锁屏通知显示已开启与说明',
      document.getElementById('view').textContent.indexOf('已开启') >= 0 &&
      document.getElementById('view').textContent.indexOf('已允许，锁屏也能看到提醒') >= 0);
    click('[data-act="native-lockscreen-guide"]');
    ok('已开启后仍可点去设置复查', opened === 2);
    delete window.SakuraNative;
    U._lockPending = false;
    U.state.view = 'week'; U.render();
  }

  // 39. 课程详情改为底部卡片弹层：内容贴合不占满；原有信息与操作全部保留
  {
    const semD = S.activeSchedule();
    S.clearCourses(semD.id);
    S.addCourses(semD.id, [{
      name: '模拟电子技术', teacher: '周建国', location: '实C202', color: '#C0563F', note: '实验报告第三周前交',
      sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3, 4, 5] }]
    }]);
    const cD = S.coursesOf(semD.id)[0];
    const spD = D.sessionSpan(semD.sections, cD.sessions[0]);
    U.state.view = 'week'; U.state.week = 1; U.render();
    U.openDetail(cD.id);
    const root = document.getElementById('modal-root');
    const sheet = root.querySelector('.detail-sheet');
    ok('详情是底部卡片弹层而不是全屏抽屉',
      !!sheet && !root.querySelector('.drawer') && !!root.querySelector('.overlay.is-sheet') && !!root.querySelector('.ds-handle'),
      sheet ? sheet.className : '');
    ok('详情保留标题、周次、节次时间、地点、教师与备注',
      !!sheet && sheet.textContent.indexOf('模拟电子技术') >= 0 &&
      sheet.textContent.indexOf('1–5 周') >= 0 &&
      sheet.textContent.indexOf('第 1–2 节') >= 0 &&
      sheet.textContent.indexOf(spD.start) >= 0 && sheet.textContent.indexOf(spD.end) >= 0 &&
      sheet.textContent.indexOf('实C202') >= 0 && sheet.textContent.indexOf('周建国') >= 0 &&
      sheet.textContent.indexOf('实验报告第三周前交') >= 0,
      sheet ? sheet.textContent.replace(/\s+/g, ' ').slice(0, 160) : '');
    ok('详情保留全部操作按钮（编辑 / 复制 / 删除 / 临时调整），且已去掉右上角关闭按钮',
      !!sheet && !sheet.querySelector('.ds-close') &&
      !!sheet.querySelector('[data-act="edit-course"]') &&
      !!sheet.querySelector('[data-act="dup-course"]') &&
      !!sheet.querySelector('[data-act="del-course"]') &&
      !!sheet.querySelector('[data-act="open-override"]'));
    ok('复制与删除是图标按钮并有可读标签',
      !!sheet && sheet.querySelector('[data-act="dup-course"]').getAttribute('aria-label') === '复制一门' &&
      sheet.querySelector('[data-act="del-course"]').getAttribute('aria-label') === '删除这门课');
    U.closeModal();
    ok('详情底部卡片可关闭（触发下拉动画并清空状态）', !U.state.modal && !!document.querySelector('.overlay.is-sheet.is-closing'));
    await sleep(280);
    ok('下拉动画结束后彻底移除详情抽屉', !document.querySelector('.detail-sheet'));
  }

  // 40. 闹钟排程诊断与后台运行引导（提醒与通知页）
  {
    let resyncs = 0, battery = 0, appSet = 0;
    const alarms = [
      { id: 's1|2026-12-21', at: Date.parse('2026-12-21T13:55:00'), lead: 20, title: '高等数学', head: '还有 20 分钟上课' }
    ];
    const stub = {
      available: true,
      status() { return { native: true, notifications: true, notificationsEnabled: true, notificationsChannel: true, exact: true, calendar: true, installUnknown: true, sdk: 34, alarms: 1, batteryFree: false }; },
      alarmList() { return alarms; },
      syncAlarms() { resyncs++; },
      requestIgnoreBattery() { battery++; },
      openAppSettings() { appSet++; }
    };
    window.SakuraNative = stub;
    S.updateSettings({ lastSeenVersion: U.version, lastPermAuditVersion: U.version });
    U.state.modal = null; U.renderModal();
    U.state.view = 'settings'; U.state.settingsPage = 'remind'; U.render();
    const txt = document.getElementById('view').textContent;
    ok('提醒页显示闹钟排程诊断（条数 + 下一条提醒时间）',
      txt.indexOf('闹钟排程') >= 0 && txt.indexOf('已排 1 条') >= 0 &&
      txt.indexOf('12-21 13:35') >= 0 && txt.indexOf('高等数学') >= 0,
      txt.replace(/\s+/g, ' ').slice(0, 220));
    click('[data-act="native-resync-alarms"]');
    ok('点重新同步会重排闹钟',
      resyncs === 1);
    alarms.length = 0;
    U.render();
    ok('没有待提醒课程时诊断给出空状态提示', document.getElementById('view').textContent.indexOf('当前没有待提醒的课') >= 0);
    click('[data-act="native-resync-alarms"]');
    ok('没有闹钟时重新同步仍可触发',
      resyncs === 2);
    ok('提醒页有后台运行引导（自启动 / 后台高耗电 / 忽略电池优化）',
      document.getElementById('view').textContent.indexOf('后台运行') >= 0 &&
      document.getElementById('view').textContent.indexOf('自启动') >= 0 &&
      !!document.querySelector('[data-act="native-battery-ignore"]') &&
      !!document.querySelector('[data-act="native-app-details"]'));
    ok('闹钟排程与后台运行两行带 keep-hint（手机端也显示说明）',
      !!document.querySelector('.row.keep-hint [data-act="native-resync-alarms"]') &&
      !!document.querySelector('.row.keep-hint [data-act="native-battery-ignore"]'));
    click('[data-act="native-battery-ignore"]');
    click('[data-act="native-app-details"]');
    ok('忽略电池优化与应用设置入口调用原生', battery === 1 && appSet === 1);
    delete window.SakuraNative;
    U.state.view = 'week'; U.render();
  }

  // 41. 按时段快速生成时间表（含大课间）+ 时间重叠红标校验
  {
    const sem = S.activeSchedule();
    S.updateSchedule(sem.id, { totalWeeks: 18, startDate: '2026-09-07' });
    U.state.view = 'week'; U.render();
    U.startImportFlow({ scheduleId: sem.id, hasOwnTime: false, termMissing: true });
    U.action('flow-next', {});
    U.state.importFlow.gen = {
      duration: 45, breakMin: 10, bigBreakMin: 20,
      blocks: [{ start: '08:00', count: 4 }, { start: '14:00', count: 3 }, { start: '19:00', count: 2 }]
    };
    U.action('flow-gen-apply', {});
    ok('按时段快速生成生效：上午第 2 节后插入 20 分钟大课间，共 9 节',
      U.state.secDraft.sections.length === 9 &&
      U.state.secDraft.sections[0].start === '08:00' && U.state.secDraft.sections[1].start === '08:55' &&
      U.state.secDraft.sections[2].start === '10:00' && U.state.secDraft.sections[3].start === '10:55',
      U.state.secDraft.sections.slice(0, 4).map(s => s.start).join(','));
    /* 制造重叠时间，确认红标并禁用完成 */
    U.state.secDraft.sections[1] = { no: 2, start: '08:30', end: '09:15' };
    U.renderModal();
    ok('时间重叠时红标提示并禁用「确认并完成」',
      !!document.querySelector('#modal-root .flow-sec-row.is-bad') &&
      document.querySelector('#modal-root [data-act="flow-finish"]').disabled === true);
    U.state.importFlow = null; U.state.secDraft = null; U.state.modal = null; U.renderModal();
    U.state.view = 'week'; U.render();
  }

  // 42. 课表列表删除：每行末尾垃圾桶，确认删除、取消不删
  {
    const n0 = S.schedules.length;
    const a = S.createSchedule('删除测试A', { totalWeeks: 18 });
    const b = S.createSchedule('删除测试B', { totalWeeks: 18 });
    S.setActive(a.id);
    U.state.view = 'week'; U.state.week = 1; U.render();
    U.openSchedules();
    ok('课表列表每行末尾都有删除按钮', document.querySelectorAll('#modal-root .sheet-del').length === S.schedules.length);
    click('[data-act="ask-del-schedule"][data-id="' + b.id + '"]');
    ok('点击删除弹出确认弹窗', U.state.modal && U.state.modal.type === 'confirm-del-schedule' &&
      !!document.querySelector('[data-act="confirm-del-schedule"]'));
    click('[data-act="cancel-del-schedule"]');
    ok('取消不删除并回到课表列表', !!S.schedule(b.id) && U.state.modal && U.state.modal.type === 'schedules');
    click('[data-act="ask-del-schedule"][data-id="' + b.id + '"]');
    click('[data-act="confirm-del-schedule"]');
    ok('确认后删除对应课表', !S.schedule(b.id) && S.schedules.length === n0 + 1,
      String(S.schedules.length));
    ok('删除后回到课表列表', U.state.modal && U.state.modal.type === 'schedules');
    click('[data-act="ask-del-schedule"][data-id="' + a.id + '"]');
    click('[data-act="confirm-del-schedule"]');
    ok('删除当前激活课表后自动切到另一张', S.schedules.length === n0 && S.activeSchedule().id !== a.id);
    U.closeModal(); U.state.view = 'week'; U.render();
  }

  // 43. 全屏提醒已移除（保留普通上课提醒测试）
  {
    U.state.view = 'settings'; U.state.settingsPage = 'remind'; U.state.modal = null; U.render();
    ok('提醒与通知页已移除全屏提醒开关与全屏提醒测试',
      !document.querySelector('[data-act="test-fullscreen-reminder"]') &&
      !document.querySelector('[data-setting="fullScreenReminder"]') &&
      !!document.querySelector('[data-act="test-class-reminder"]'));
    U.state.view = 'week'; U.render();
  }

  // 44. 导入导出三段 Tab 分类 + 移除顶部统计胶囊 + CSV 合并进智能识别 + 报错弹窗
  {
    U.state.view = 'transfer'; U.state.transfer.tab = 'import'; U.state.modal = null; U.render();
    ok('导入页顶部使用两段胶囊 Tab（导入课表 / 分享与导出）且已移除课数/时间段统计胶囊',
      document.querySelectorAll('.tr-tabs button').length === 2 &&
      !document.querySelector('#view .stat-row'));
    ok('独立 CSV 卡片已移除，合并进智能识别卡片（含模板按钮与折叠粘贴区）',
      !document.querySelector('[data-feature-card="csv"]') &&
      !!document.querySelector('[data-feature-card="smart"] [data-act="template-csv"]') &&
      !!document.querySelector('[data-feature-card="smart"] .tr-csv-details'));
    U.action('transfer-tab', { dataset: { tab: 'share' } });
    ok('切到「分享与导出」整体滑至第 2 页且顶部主题色滑块同步移动',
      document.getElementById('tr-swipe-track').style.transform === 'translateX(-100%)' &&
      document.getElementById('tr-tab-pill').style.transform === 'translateX(100%)' &&
      !!document.querySelector('#tr-tabs button[data-tab="share"].is-active'));
    U.state.view = 'settings'; U.state.settingsPage = 'backup'; U.render();
    ok('「备份与恢复」已迁至个人页独立入口',
      !!document.querySelector('#view [data-act="export-json"]') &&
      !!document.querySelector('#view [data-act="confirm-restore"]'));
    U.state.view = 'transfer'; U.state.transfer.tab = 'import'; U.render();
    U.openImportFeedback('没识别到星期表头', { title: '图片识别未成功' });
    ok('导入报错通过弹窗展示，不藏在页面顶部',
      U.state.modal && U.state.modal.type === 'import-feedback' &&
      (document.querySelector('#modal-root .import-fb-modal') || {}).textContent.indexOf('没识别到星期表头') >= 0);
    U.closeModal();
    U.state.view = 'week'; U.render();
  }

  // 45. 开学日期提醒：明确说明开学日期 = 开始上课那天
  {
    U.state.view = 'settings'; U.state.settingsPage = 'term'; U.state.modal = null; U.render();
    ok('学期设置说明开学日期是开始上课那天', document.getElementById('view').textContent.indexOf('开始上课那天') >= 0 &&
      document.getElementById('view').textContent.indexOf('报到日') >= 0);
    U.state.modal = { type: 'term-date' }; U.renderModal();
    ok('学期日期弹窗有「开学日期=开始上课那天」提醒', (document.querySelector('#modal-root') || {}).textContent.indexOf('开始上课那天') >= 0);
    U.state.modal = null; U.renderModal();
    U.state.modal = { type: 'schedule-new' }; U.renderModal();
    ok('新建课表开学日期处提示开始上课那天', (document.querySelector('#modal-root') || {}).textContent.indexOf('开始上课那天') >= 0 &&
      (document.querySelector('#modal-root') || {}).textContent.indexOf('报到日') >= 0);
    U.state.modal = null; U.renderModal();
    U.state.view = 'week'; U.render();
  }

  // 46. 首屏空课表：3 步上手引导 + 导入大按钮
  {
    const emptySem = S.createSchedule('空课表测试', { totalWeeks: 18 });
    U.state.view = 'week'; U.state.week = 1; U.render();
    const empty = document.querySelector('#view .empty');
    ok('空课表显示「3 步上手」引导（导入→确认时间→开启提醒）', !!empty &&
      empty.textContent.indexOf('导入课表') >= 0 && empty.textContent.indexOf('确认时间') >= 0 && empty.textContent.indexOf('开启提醒') >= 0);
    ok('空课表有醒目的「导入课表」主按钮', !!empty && !!empty.querySelector('[data-act="nav"][data-view="transfer"].btn-primary'));
    S.deleteSchedule(emptySem.id);
    U.state.view = 'week'; U.render();
  }

  // 47. 分享码完整克隆：节次 / 开学日期 / 周数 / 外观随码导入，直接可用、跳过配置流程
  {
    const srcSem = S.activeSchedule();
    S.updateSchedule(srcSem.id, { sections: [{ no: 1, start: '08:00', end: '08:45' }, { no: 2, start: '08:50', end: '09:35' }], sectionsPreset: 0, startDate: '2026-09-07', totalWeeks: 18 });
    S.updateStyle({ itemHeight: 110, colorHue: 300 });
    const cloneCode = D.encodeShare({ ...srcSem, courses: S.coursesOf(srcSem.id) });
    const before = S.schedules.length;
    U.state.transfer.code = cloneCode;
    U.action('import-share', {});
    ok('分享码导入新建课表并直接可用（不弹配置流程）', S.schedules.length === before + 1 && !U.state.modal);
    const ns = S.activeSchedule();
    ok('克隆带过开学日期 / 周数 / 节次时间 / 外观', ns.startDate === '2026-09-07' && ns.totalWeeks === 18 &&
      ns.sections.length === 2 && ns.sections[0].start === '08:00' && ns.style.itemHeight === 110 && ns.style.colorHue === 300);
    S.deleteSchedule(ns.id);
    U.state.view = 'week'; U.render();
  }

  // 48. 选择学校：全屏 + A-Z 分组 + 右侧字母索引栏
  {
    U.state.view = 'transfer'; U.render();
    U.action('open-schools', {});
    const m = document.querySelector('#modal-root');
    ok('学校弹窗为全屏', !!(m && m.querySelector('.school-modal.is-fullscreen')));
    ok('学校列表按 A-Z 分组且有右侧字母索引栏', (m ? m.querySelectorAll('.school-az-group').length : 0) > 0 && (m ? m.querySelectorAll('#school-az-bar button').length : 0) === 26);
    U.state.modal = null; U.renderModal();
    U.state.view = 'week'; U.render();
  }

  // 49. 未配置 AI 时图片识别走友好引导（去配置 / 改用文件导入）
  {
    const AI = window.SakuraAI;
    const origConfigured = AI && AI.configured;
    if (AI) AI.configured = () => false;
    U.state.view = 'transfer'; U.render();
    U.state.modal = { type: 'image-ai-guide' }; U.renderModal();
    ok('图片识别引导弹层有「去配置」与「改用文件导入」', (document.querySelector('#modal-root') || {}).textContent.indexOf('去配置') >= 0 &&
      (document.querySelector('#modal-root') || {}).textContent.indexOf('文件导入') >= 0);
    U.action('image-ai-config', {});
    ok('点「去配置」进入 AI 设置', U.state.view === 'settings' && U.state.settingsPage === 'ai');
    U.state.settingsPage = null; U.state.view = 'week'; U.render();
    if (AI) AI.configured = origConfigured;
  }

  // 49b. 安卓离线 OCR：未配置 AI 也能识别图片，且不再弹「必须 AI」引导
  {
    const AI = window.SakuraAI, natWas = window.SakuraNative, nat = natWas || (window.SakuraNative = {});
    const origConfigured = AI && AI.configured;
    const origRec = AI && AI.recognizeImage;
    const origAvail = nat.ocrAvailable, origOcr = nat.ocrImage;
    if (AI) { AI.configured = () => false; AI.recognizeImage = async () => { throw new Error('不该走 AI'); }; }
    let ocrCalled = 0, lastUrl = '';
    nat.ocrAvailable = () => true;
    nat.ocrImage = async (dataUrl) => {
      ocrCalled++; lastUrl = dataUrl;
      return {
        width: 700, height: 500,
        lines: [
          { t: '星期一', x: 170, y: 80, w: 50, h: 18 },
          { t: '星期二', x: 300, y: 80, w: 50, h: 18 },
          { t: '星期三', x: 430, y: 80, w: 50, h: 18 },
          { t: '第1-2节', x: 40, y: 140, w: 60, h: 18 },
          { t: '高等数学A', x: 140, y: 140, w: 80, h: 18 },
          { t: '张伟', x: 140, y: 166, w: 30, h: 16 },
          { t: '1-16周', x: 140, y: 190, w: 50, h: 16 },
          { t: '教A-101', x: 140, y: 214, w: 60, h: 16 }
        ]
      };
    };
    U.state.view = 'transfer'; U.state.transfer.imagePending = null; U.state.transfer.message = null; U.render();
    const imgCard = document.querySelector('[data-feature-card="smart"]');
    ok('文件识别与图片识别已合并为单张智能识别卡片', document.querySelectorAll('[data-feature-card="smart"]').length === 1);
    const cardHint = imgCard && imgCard.querySelector('.tool-hint');
    ok('未配置 AI 且支持离线 OCR：图片卡片提示本机离线识别', !!cardHint && cardHint.textContent.indexOf('本机离线识别') >= 0, cardHint && cardHint.textContent);
    const cv = document.createElement('canvas'); cv.width = 40; cv.height = 30;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 40, 30); cx.fillStyle = '#222'; cx.fillRect(5, 5, 20, 8);
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const input = document.querySelector('input[data-file="image"]');
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'timetable.png', { type: 'image/png' })); input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(600);
    ok('选图片后走原生离线 OCR（compressImage → ocrImage）', ocrCalled === 1 && /^data:image\/jpeg;base64,/.test(lastUrl), 'called=' + ocrCalled);
    const p = U.state.transfer.imagePending;
    ok('离线 OCR 结果写入 imagePending（课名 / 地点 / 星期 / 节次）', !!p && p.courses.length === 1 && p.courses[0].name === '高等数学A' &&
      p.courses[0].location === '教A-101' && p.courses[0].sessions[0].day === 1 && p.courses[0].sessions[0].start === 1,
      p && JSON.stringify(p.courses[0]));
    const note = document.querySelector('#modal-root .import-prev-modal');
    ok('预览弹窗显示识别结果且不出现 null 学期', !!note && note.textContent.indexOf('图片识别到 1 门课') >= 0 && note.textContent.indexOf('null') < 0, note && note.textContent.slice(0, 140));
    U.state.transfer.imagePending = null; U.closeModal(); U.render();
    nat.ocrAvailable = origAvail; nat.ocrImage = origOcr;
    if (natWas === undefined) delete window.SakuraNative; else window.SakuraNative = natWas;
    if (AI) { AI.configured = origConfigured; AI.recognizeImage = origRec; }
  }

  // 49c. 其他平台（无原生 OCR）未配置 AI：仍弹引导，并说明离线识别其他平台正在研发中
  {
    const AI = window.SakuraAI, natWas = window.SakuraNative, nat = natWas || (window.SakuraNative = {});
    const origConfigured = AI && AI.configured, origAvail = nat.ocrAvailable;
    if (AI) AI.configured = () => false;
    nat.ocrAvailable = () => false;
    U.state.view = 'transfer'; U.state.transfer.message = null; U.render();
    const imgCard = document.querySelector('[data-feature-card="smart"]');
    const cardHint = imgCard && imgCard.querySelector('.tool-hint');
    ok('无原生 OCR 时图片卡片仍是去配置 AI 的提示', !!cardHint && cardHint.textContent.indexOf('一步步配置') >= 0, cardHint && cardHint.textContent);
    const cv = document.createElement('canvas'); cv.width = 20; cv.height = 20;
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const input = document.querySelector('input[data-file="image"]');
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'x.png', { type: 'image/png' })); input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(80);
    const modalTxt = (document.querySelector('#modal-root') || {}).textContent || '';
    ok('其他平台未配置 AI：弹原引导并说明「离线图片识别正在研发中」', U.state.modal && U.state.modal.type === 'image-ai-guide' &&
      modalTxt.indexOf('离线图片识别') >= 0 && modalTxt.indexOf('其他平台正在研发中') >= 0, modalTxt.slice(0, 160));
    U.closeModal();
    nat.ocrAvailable = origAvail;
    if (natWas === undefined) delete window.SakuraNative; else window.SakuraNative = natWas;
    if (AI) AI.configured = origConfigured;
    U.state.view = 'week'; U.render();
  }

  // 49d. 已配置 AI：即使安卓支持离线 OCR 也优先走 AI
  {
    const AI = window.SakuraAI, natWas = window.SakuraNative, nat = natWas || (window.SakuraNative = {});
    const origConfigured = AI && AI.configured, origRec = AI && AI.recognizeImage;
    const origAvail = nat.ocrAvailable, origOcr = nat.ocrImage;
    let aiCalled = 0, ocrCalled = 0;
    if (AI) {
      AI.configured = () => true;
      AI.recognizeImage = async () => {
        aiCalled++;
        return { courses: [{ name: 'AI识别课', teacher: '', location: '', sessions: [{ day: 2, start: 3, end: 4, weeks: [1, 2] }] }], warnings: [], term: null, sections: null };
      };
    }
    nat.ocrAvailable = () => true;
    nat.ocrImage = async () => { ocrCalled++; return { width: 10, height: 10, lines: [] }; };
    U.state.view = 'transfer'; U.state.transfer.imagePending = null; U.state.transfer.message = null; U.render();
    const cv = document.createElement('canvas'); cv.width = 20; cv.height = 20;
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const input = document.querySelector('input[data-file="image"]');
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'y.png', { type: 'image/png' })); input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(300);
    const p = U.state.transfer.imagePending;
    ok('已配置 AI 时优先用 AI 识别，不调用离线 OCR', aiCalled === 1 && ocrCalled === 0 && !!p && p.courses[0].name === 'AI识别课', 'ai=' + aiCalled + ' ocr=' + ocrCalled);
    const imgCard = document.querySelector('[data-feature-card="smart"]');
    const cardHint = imgCard && imgCard.querySelector('.tool-hint');
    ok('已配置 AI 时图片卡片不显示离线提示', !cardHint || cardHint.textContent.indexOf('本机离线识别') < 0, cardHint && cardHint.textContent);
    U.state.transfer.imagePending = null; U.render();
    nat.ocrAvailable = origAvail; nat.ocrImage = origOcr;
    if (natWas === undefined) delete window.SakuraNative; else window.SakuraNative = natWas;
    if (AI) { AI.configured = origConfigured; AI.recognizeImage = origRec; }
    U.state.view = 'week'; U.render();
  }

  // 49e. 已配纯文本 AI 识图报错时自动回退桌面/原生离线 OCR，且支持预览内联编辑与移除
  {
    const AI = window.SakuraAI, elWas = window.electronOcr, deskWas = U.state.desktopOcr;
    const origConfigured = AI && AI.configured, origRec = AI && AI.recognizeImage;
    let aiTried = 0, deskOcrCalled = 0;
    if (AI) {
      AI.configured = () => true;
      AI.recognizeImage = async () => { aiTried++; throw new Error('deepseek-chat does not support image_url'); };
    }
    window.electronOcr = {
      available: async () => true,
      recognize: async () => {
        deskOcrCalled++;
        return {
          width: 600, height: 420,
          lines: [
            { t: '一 二 三', x: 140, y: 60, w: 300, h: 18 },
            { t: '1', x: 35, y: 130, w: 16, h: 16 },
            { t: '计算机网络', x: 130, y: 130, w: 80, h: 18 },
            { t: '教B-201 · 刘洋', x: 130, y: 156, w: 90, h: 15 },
            { t: '噪点误识块', x: 270, y: 130, w: 70, h: 18 }
          ]
        };
      }
    };
    U.state.desktopOcr = true;
    U.state.view = 'transfer'; U.state.transfer.imagePending = null; U.state.transfer.message = null; U.render();
    const offBtn = document.querySelector('[data-act="pick-image-offline"]');
    ok('同时具备 AI 与离线 OCR 时提供独立「离线识别」按钮', !!offBtn);
    const cv = document.createElement('canvas'); cv.width = 40; cv.height = 30;
    const cx = cv.getContext('2d'); cx.fillStyle = '#181a20'; cx.fillRect(0, 0, 40, 30);
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const dropZone = document.querySelector('.drop[data-target="smart"]');
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'dark.png', { type: 'image/png' }));
    const dropEv = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
    dropZone.dispatchEvent(dropEv);
    await sleep(600);
    const p = U.state.transfer.imagePending;
    ok('拖拽图片 + AI 报错自动回退桌面离线 OCR 成功', aiTried === 1 && deskOcrCalled === 1 && !!p && p.courses.length === 2,
      'ai=' + aiTried + ' desk=' + deskOcrCalled);
    const nameInput = document.querySelector('.ocr-prev-name[data-img-ci="0"]');
    if (nameInput) {
      nameInput.value = '计算机网络（荣誉）';
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const delBtn = document.querySelector('[data-act="img-del-course"][data-ci="1"]');
    if (delBtn) delBtn.click();
    ok('识图预览支持直接改课名与剔除误识课程', p && p.courses.length === 1 && p.courses[0].name === '计算机网络（荣誉）' && p.courses[0].teacher === '刘洋',
      p && JSON.stringify(p.courses));
    U.state.transfer.imagePending = null;
    U.state.desktopOcr = deskWas;
    if (elWas === undefined) delete window.electronOcr; else window.electronOcr = elWas;
    if (AI) { AI.configured = origConfigured; AI.recognizeImage = origRec; }
    U.state.view = 'week'; U.render();
  }

  // 50. 分享码二维码弹层
  {
    U.state.view = 'transfer';
    const mini = { name: '测试', startDate: '2026-09-07', totalWeeks: 18, sections: [{ no: 1, start: '08:00', end: '08:45' }], style: null, courses: [{ name: '数学', teacher: '', color: '#333', note: '', sessions: [{ day: 1, start: 1, end: 1, weeks: [1], location: '', teacher: '' }] }] };
    U.state.transfer.code = D.encodeShare(mini);
    U.render();
    U.action('gen-qr', {});
    ok('二维码弹层打开', U.state.modal && U.state.modal.type === 'share-qr');
    ok('二维码 SVG 已生成', !!document.querySelector('#modal-root .qr-box svg'));
    U.state.modal = null; U.renderModal();
    U.state.view = 'week'; U.render();
  }

  // 51. 课程块虚化仅限明确单双周
  {
    const sid = S.activeSchedule().id;
    const tw = Math.max(4, S.activeSchedule().totalWeeks || 18);
    const oddWeeks = Array.from({ length: Math.ceil(tw / 2) }, (_, i) => i * 2 + 1);
    S.addCourses(sid, [
      { name: '单周虚化课', teacher: '', location: '', color: '#2F7E8C', note: '',
        sessions: [{ day: 6, start: 1, end: 1, weeks: oddWeeks, location: '' }] },
      { name: '普通周次课', teacher: '', location: '', color: '#B25B7C', note: '',
        sessions: [{ day: 6, start: 1, end: 1, weeks: [1, 2, 3, 4, 5, 6, 7, 8], location: '' }] }
    ]);
    const oddC = S.coursesOf(sid).find(c => c.name === '单周虚化课');
    const regC = S.coursesOf(sid).find(c => c.name === '普通周次课');
    const oddSid = oddC.sessions[0].id, regSid = regC.sessions[0].id;
    U.state.view = 'week'; U.state.week = 2; U.render();
    let blocks = [...document.querySelectorAll('.board-pane.is-current .block')];
    const oddB = blocks.find(b => b.dataset.session === oddSid);
    const regB = blocks.find(b => b.dataset.session === regSid);
    ok('第 2 周：单周课淡化显示', !!oddB && oddB.classList.contains('is-dim'));
    ok('第 2 周：普通周次课正常显示', !!regB && !regB.classList.contains('is-dim'));
    U.state.week = 9; U.render();
    blocks = [...document.querySelectorAll('.board-pane.is-current .block')];
    ok('第 9 周：已结束的普通周次课不残留淡化块', !blocks.some(b => b.dataset.session === regSid));
    U.state.view = 'settings'; U.state.settingsPage = 'look'; U.render();
    ok('外观页开关为「淡化显示单双周课程」', (document.querySelector('.settings-detail') || {}).textContent.indexOf('淡化显示单双周课程') >= 0);
    S.deleteCourse(oddC.id); S.deleteCourse(regC.id);
    U.state.settingsPage = null; U.state.view = 'week'; U.state.week = 11; U.render();
  }

  // 52. 应用内更新：多源加速镜像顺序、下载进度速度/线路与取消、失败后浏览器下载兜底
  {
    const mirrors = U.buildApkMirrors('v1.46.1', 'https://github.com/Matchalove666/sakura-schedule/releases/download/v1.46.1/sakura-schedule.apk');
    ok('APK 镜像列表：GitCode 国内源排第一，GitHub 直连排最后',
      mirrors.length >= 4 &&
      mirrors[0].url.indexOf('https://gitcode.com/') === 0 &&
      mirrors[mirrors.length - 1].url.indexOf('https://github.com/') === 0 &&
      mirrors.some(m => m.url.indexOf('gh-proxy.com') >= 0),
      JSON.stringify(mirrors.map(m => m.name)));

    U.state.update = {
      version: '1.46.1', body: '- x', notes: [{ version: '1.46.1', items: ['测试'] }],
      apkUrl: mirrors[mirrors.length - 1].url, apkUrls: mirrors, pageUrl: 'https://github.com/x',
      phase: 'downloading',
      progress: { downloaded: 1024 * 1024, total: 2 * 1024 * 1024, speed: 512 * 1024, source: 'GitCode 国内源' }
    };
    U.state.modal = { type: 'update' }; U.renderModal();
    const progTxt = (document.querySelector('[data-update-progress] .update-progress-text') || {}).textContent || '';
    ok('更新下载中显示速度、当前线路与「取消下载」按钮',
      progTxt.indexOf('50%') >= 0 && progTxt.indexOf('/s') >= 0 && progTxt.indexOf('GitCode 国内源') >= 0 &&
      !!document.querySelector('[data-act="update-cancel"]'),
      progTxt);

    U.state.update.phase = 'idle';
    U.state.update.progress = null;
    U.state.update.lastError = 'HTTP 502';
    U.renderModal();
    ok('更新下载失败后显示「浏览器下载」兜底按钮', !!document.querySelector('[data-act="update-browser"]'));
    U.state.modal = null; U.state.update = null; U.renderModal();
  }

  // 53. 导入体验升级：统一可编辑预览 + 异常标黄置顶 + 内联改时间 + 覆盖当前课表与撤销 + 向导直接改开学日期与直接完成
  {
    U.state.view = 'transfer';
    U.completeSmartImport('高数课表.docx', {
      courses: [
        { name: '正常课程', teacher: '张明', location: '一教101', sessions: [{ day: 2, start: 1, end: 2, weeks: [1, 2, 3] }] },
        { name: '冲突课程A', teacher: '李华', location: '二教201', sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3] }] },
        { name: '冲突课程B', teacher: '王刚', location: '', sessions: [{ day: 1, start: 2, end: 3, weeks: [2, 3, 4] }] }
      ],
      sections: null, term: null, warnings: []
    });
    const flaggedRows = document.querySelectorAll('.ocr-prev-row.is-flagged');
    ok('文件导入进入统一可编辑预览并标黄置顶冲突/缺教室课程',
      !!U.state.transfer.imagePending && flaggedRows.length === 2 &&
      document.querySelectorAll('.ocr-prev-flag.is-conflict').length === 2,
      'flagged=' + flaggedRows.length);

    U.action('prev-toggle-sess', { dataset: { kind: 'img', ci: '0' } });
    ok('点击预览时间可展开星期/节次/周次内联编辑', !!document.querySelector('.ocr-sess-panel [data-prev-sf="day"]'));

    const beforeCount = S.schedules.length;
    const beforeCourses = S.coursesOf(S.activeSchedule().id).length;
    U.action('confirm-image-replace', {});
    ok('「覆盖当前课表」不新建课表并记录可撤销快照',
      S.schedules.length === beforeCount && S.coursesOf(S.activeSchedule().id).length === 3 && !!U.state.lastImportUndo);
    U.action('undo-import', {});
    ok('「撤销本次导入」可恢复覆盖前的课表内容',
      S.coursesOf(S.activeSchedule().id).length === beforeCourses && !U.state.lastImportUndo);

    // 向导直接改开学日期 + 非周一对齐 + 直接完成（自带作息时显示直接完成）
    U.startImportFlow({ scheduleId: S.activeSchedule().id, hasOwnTime: true, termMissing: true });
    S.updateSchedule(S.activeSchedule().id, { startDate: '2026-09-02' }); // 周三
    U.renderModal();
    ok('导入向导含直接日期输入、快捷周一、非周一对齐提示与「直接完成」',
      !!document.querySelector('#modal-root [data-flow="startDate"]') &&
      !!document.querySelector('#modal-root [data-act="flow-pick-monday"]') &&
      !!document.querySelector('#modal-root [data-act="flow-align-monday"]') &&
      !!document.querySelector('#modal-root [data-act="flow-quick-finish"]'));
    U.action('flow-align-monday', {});
    ok('点「对齐到该周周一」将 2026-09-02（周三）对齐为 2026-08-31（周一）',
      S.activeSchedule().startDate === '2026-08-31', S.activeSchedule().startDate);
    U.action('flow-quick-finish', {});
    ok('点「直接完成」跳过后续步骤并关闭向导', !U.state.modal && !U.state.importFlow);
    U.state.view = 'week'; U.render();
  }

  // 54. 编辑课程不自动聚焦弹键盘 + 课程详情「此后停课」（虚化保留/恢复/直接删掉）与底部胶囊快捷栏
  {
    const sid = S.activeSchedule().id;
    S.addCourses(sid, [{
      name: '停课测试课', teacher: '张老师', location: '一教101', color: '#3F7DA3', note: '',
      sessions: [{ day: 3, start: 1, end: 2, weeks: [1, 2, 3, 4, 5, 6, 7, 8], location: '一教101' }]
    }]);
    const c = S.coursesOf(sid).find(x => x.name === '停课测试课');
    U.state.view = 'week'; U.state.week = 5; U.render();
    // 编辑课程不自动聚焦 #form-name
    U.action('edit-course', { dataset: { id: c.id } });
    await sleep(80);
    ok('打开编辑课程不自动聚焦输入框（不主动弹软键盘）', document.activeElement !== document.getElementById('form-name'));
    U.closeModal();

    // 只改这一次弹层：整门课快捷栏 + 此后停课（虚化保留 → 恢复 → 直接删掉）
    U.openOverride(c.id);
    ok('「只改这一次」弹层包含整门课快捷栏且含「此后停课」',
      document.querySelectorAll('#modal-root .ds-quick-btn').length === 3 &&
      !!document.querySelector('#modal-root [data-act="toggle-stop-panel"]'));
    U.action('toggle-stop-panel', { dataset: { id: c.id } });
    ok('点「此后停课」展开「虚化保留 / 直接删掉」选择面板',
      !!document.querySelector('#modal-root [data-act="stop-course"][data-mode="dim"]') &&
      !!document.querySelector('#modal-root [data-act="stop-course"][data-mode="delete"]'));
    U.action('stop-course', { dataset: { id: c.id, mode: 'dim' } });
    const cDim = S.course(c.id);
    const dimBlock = document.querySelector('.board-pane.is-current .block.is-dim.is-stopped');
    ok('「虚化保留」标记 stoppedFrom=5 且周视图渲染为虚化删除线块',
      cDim && cDim.sessions[0].stoppedFrom === 5 && !!dimBlock && !!document.querySelector('#modal-root [data-act="resume-course"]'));
    U.action('resume-course', { dataset: { id: c.id } });
    ok('「恢复上课」清除 stoppedFrom', S.course(c.id).sessions[0].stoppedFrom === 0);
    U.action('stop-course', { dataset: { id: c.id, mode: 'delete' } });
    const cDel = S.course(c.id);
    ok('「直接删掉」从第 5 周起移除后续周次（仅保留 1–4 周）',
      cDel && cDel.sessions[0].weeks.join(',') === '1,2,3,4', cDel && cDel.sessions[0].weeks.join(','));
    S.deleteCourse(c.id);
    U.state.week = 11; U.render();
  }

  // 55. v1.49.0：顶栏按页减法 + 周末无课自动 5 列 + 设置瘦身去搜索框 + 锁屏壁纸导出 + 色盘与自定义字体
  {
    U.state.view = 'transfer'; U.render();
    ok('导入导出页右上角顶栏清空（按页做减法）', document.querySelectorAll('.top-actions .icon-btn').length === 0);
    U.state.view = 'settings'; U.state.settingsPage = null; U.render();
    ok('个人页右上角顶栏清空且顶部提供设置搜索框',
      document.querySelectorAll('.top-actions .icon-btn').length === 0 && !!document.getElementById('set-q'));
    U.state.settingsPage = 'look'; U.render();
    ok('外观与显示页合并了显示范围，且包含预设色盘与自定义字体入口',
      document.querySelectorAll('.palette-btn').length === 4 &&
      !!document.querySelector('[data-act="pick-font"]') &&
      !!document.querySelector('[data-style-toggle="autoHideWeekend"]'));
    U.action('apply-palette', { dataset: { palette: 'morandi' } });
    ok('套用莫兰迪色盘后更新当前课表课程颜色', S.coursesOf(S.activeSchedule().id).every(c => /^#[0-9a-fA-F]{6}$/.test(c.color)));

    // 锁屏壁纸课表图导出弹窗
    U.state.view = 'week'; U.state.settingsPage = null; U.render();
    ok('周视图已移除底部课数/门数统计胶囊', !document.querySelector('.week-page .stat-row'));
    U.action('share-week-image', {});
    ok('点分享课表图弹出锁屏壁纸导出弹窗并生成预览',
      U.state.modal && U.state.modal.type === 'export-image' &&
      !!document.querySelector('#modal-root [data-act="exp-img-mode"][data-mode="wallpaper"].is-active') &&
      !!document.querySelector('#modal-root .exp-img-preview img'));
    U.action('exp-img-mode', { dataset: { mode: 'standard' } });
    ok('可切换到「标准课表图」模式', U.state.exportImg.mode === 'standard');
    U.closeModal();
  }

  // 56. v1.50.0：应用内更新「后台下载」按钮与「Wi-Fi 下自动下载更新」开关
  {
    U.state.update = {
      version: '9.9.9',
      notes: [{ version: '9.9.9', items: ['测试更新'] }],
      apkUrl: 'https://example.com/a.apk',
      phase: 'downloading',
      progress: { downloaded: 1024 * 512, total: 1024 * 1024, speed: 1024 * 200, source: 'GitCode 国内源' }
    };
    U.state.modal = { type: 'update' };
    U.renderModal();
    ok('下载中更新弹窗提供「后台下载」按钮', !!document.querySelector('#modal-root [data-act="update-bg"]'));
    U.action('update-bg', {});
    ok('点「后台下载」收起弹窗但不中断下载状态', !U.state.modal && U.state.update.phase === 'downloading');
    U.state.update = null;
    U.state.view = 'settings'; U.state.settingsPage = 'features'; U.render();
    ok('设置页提供「Wi-Fi 下自动下载更新」开关', !!document.querySelector('[data-setting="autoDownloadUpdate"]'));
    U.state.view = 'week'; U.state.settingsPage = null; U.render();
  }

  // 57. v1.51.0：考试倒计时、作业备忘与课表红点、请假考勤计数、双人空课对比、上课自动静音开关
  {
    const sem = S.activeSchedule();
    const c = S.upsertCourse({
      scheduleId: sem.id, name: '编译原理', teacher: '赵老师', location: '教C-202',
      sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }]
    });
    U.state.week = 11;
    U.state.modal = { type: 'detail', id: c.id };
    U.renderModal();
    // 考试安排（通过课程数据直接保存后作为课程信息最后一栏显示，未设置时不占位）
    const futureDate = D.ymd(D.addDays(new Date(), 5));
    S.upsertCourse({
      ...S.course(c.id),
      exam: { date: futureDate, start: '09:00', end: '11:00', room: '教A-401', seat: '09' }
    });
    U.renderModal();
    ok('有考试安排时作为顶部课程信息最后一栏显示',
      S.course(c.id).exam && S.course(c.id).exam.room === '教A-401' &&
      !!document.querySelector('#modal-root .ds-meta .ds-exam-row'));
    // 作业备忘（保留）
    document.getElementById('ds-task-text').value = '完成词法分析实验';
    U.action('add-task', { dataset: { id: c.id } });
    const cWithTask = S.course(c.id);
    ok('课程详情添加待办作业成功，周视图课程块显示 .task-dot',
      cWithTask.tasks.length === 1 && !!document.querySelector('.block[data-id="' + c.id + '"] .task-dot'));
    // 标题右侧缺勤计数 + 信息卡右下角一键缺勤切换
    const absBtn = document.querySelector('#modal-root .ds-absent-btn');
    ok('课程名右侧显示缺勤计数，信息卡右下角提供缺勤按钮',
      !!document.querySelector('#modal-root .ds-title .ds-att-badge') && !!absBtn);
    U.action('toggle-absent', { dataset: { id: c.id, mark: absBtn.dataset.mark } });
    ok('点击缺勤按钮标记本节缺勤，再点取消', S.course(c.id).attendance.absent === 1);
    U.action('toggle-att-limit', { dataset: { id: c.id } });
    ok('点击缺勤计数展开提醒上限调节栏', !!document.querySelector('#modal-root .ds-att-limit-bar'));
    U.action('att-step', { dataset: { id: c.id, field: 'limit', delta: '2' } });
    ok('调整缺勤上限生效且保留已标记的缺勤记录',
      S.course(c.id).attendance.limit === 5 && Array.isArray(S.course(c.id).attendance.marks) && S.course(c.id).attendance.marks.length === 1);
    U.action('toggle-absent', { dataset: { id: c.id, mark: absBtn.dataset.mark } });
    ok('再次点击缺勤按钮取消本节缺勤标记', S.course(c.id).attendance.absent === 0);
    // 提前一周 / 推后一周 / 此后停课已移入「只改这一次」弹层
    ok('课程详情主界面不再直接堆叠快捷调整栏',
      !document.querySelector('#modal-root .ovr-block .ovr-quick-bar'));
    U.openOverride(c.id);
    ok('提前一周 / 推后一周 / 此后停课已移入「只改这一次」弹层',
      !!document.querySelector('#modal-root .ovr-quick-wrap .ovr-quick-bar'));
    U.closeModal();

    // 今日页展示考试倒计时与待办作业，并可直接勾选完成
    U.state.view = 'today'; U.render();
    ok('今日页展示考试倒计时条与待办作业列表',
      !!document.querySelector('.exam-strip .exam-card') && !!document.querySelector('.today-tasks .tt-row'));
    U.action('toggle-task', { dataset: { id: c.id, tid: cWithTask.tasks[0].id } });
    ok('今日页勾选待办后任务标记为已完成', S.course(c.id).tasks[0].done === true);

    // 提醒页提供「上课自动静音」开关
    U.state.view = 'settings'; U.state.settingsPage = 'remind'; U.render();
    ok('提醒与权限页提供「上课自动静音」开关', !!document.querySelector('[data-setting="autoMuteInClass"]'));

    // 双人空课对比
    const s2 = S.createSchedule('室友课表', { copySections: true });
    U.action('open-compare', {});
    ok('拥有两张课表时可打开双人空课对比弹窗并渲染网格',
      U.state.modal && U.state.modal.type === 'compare-pair' && document.querySelectorAll('#modal-root .cmp-cell.is-free').length > 0);
    U.closeModal();
    S.setActive(sem.id);
    S.deleteSchedule(s2.id);
    S.deleteCourse(c.id);
    U.state.view = 'week'; U.state.settingsPage = null; U.render();
  }

  // 58. v1.52.0：动态反馈开关 + 极淡柔光涟漪 + 分级线性马达触感桥
  {
    U.state.view = 'settings'; U.state.settingsPage = 'features'; U.render();
    const motionCb = document.querySelector('[data-setting="motionEffects"]');
    ok('触感与开关页提供「动态反馈」开关且默认开启', !!motionCb && motionCb.checked === true && document.documentElement.dataset.motion === 'on');
    S.updateSettings({ motionEffects: false });
    U.applyMotion();
    ok('关闭「动态反馈」后 html[data-motion="off"] 生效', document.documentElement.dataset.motion === 'off');
    S.updateSettings({ motionEffects: true });
    U.applyMotion();

    const calls = [];
    const origBridge = window.AndroidSakura;
    const origHaptics = S.settings.haptics;
    S.updateSettings({ haptics: true, hapticsLevel: 2 });
    window.AndroidSakura = { hapticKind: (k, lv) => calls.push(k + ':' + lv) };
    U.tapFeedback('success');
    U.tapFeedback('error');
    ok('tapFeedback 优先调用原生 hapticKind 并透传语义波形与强度', calls.includes('success:2') && calls.includes('error:2'), calls.join(','));
    S.updateSettings({ haptics: origHaptics });
    if (origBridge === undefined) delete window.AndroidSakura; else window.AndroidSakura = origBridge;
    U.state.view = 'transfer'; U.state.transfer.tab = 'import'; U.render();
    ok('导入页已移除重复的独立主流课表卡片，仅保留智能识别卡片',
      !document.querySelector('[data-feature-card="apps"]') && !!document.querySelector('[data-feature-card="smart"]'));
    U.state.view = 'week'; U.state.settingsPage = null; U.render();
  }

  // 手感：同一弹层内部重绘不再重放入场动画
  U.state.modal = { type: 'add-menu' }; U.renderModal();
  ok('弹层首次打开不标 is-same', !document.getElementById('modal-root').classList.contains('is-same'));
  U.renderModal();
  ok('同一弹层内部重绘带上 is-same（不重放入场动画）', document.getElementById('modal-root').classList.contains('is-same'));
  U.closeModal();

  // 59. v1.57.0：关闭动态反馈删待办不播粒子；英文界面公告直接读内置英文条目
  {
    const host = document.createElement('div');
    host.innerHTML = '<div class="tt-row" style="height:20px">x</div>';
    document.body.appendChild(host);
    S.updateSettings({ motionEffects: false });
    let afterDone = 0;
    U.dissolveTodoRow(host.querySelector('.tt-row'), () => { afterDone++; });
    ok('关闭动态反馈后删除待办：不生成粒子画布并立即移除条目',
      afterDone === 1 && !host.querySelector('.tt-row') && !document.querySelector('.todo-particle-canvas'));
    S.updateSettings({ motionEffects: true });
    host.remove();
    /* CI 的无头 Edge 可能默认 prefers-reduced-motion: reduce，这里显式关闭系统减少动态效果，确保测到的是开关打开时的粒子路径 */
    const origMM = window.matchMedia;
    window.matchMedia = (q) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } });
    const host2 = document.createElement('div');
    host2.innerHTML = '<div class="tt-row">y</div>';
    document.body.appendChild(host2);
    try { U.dissolveTodoRow(host2.querySelector('.tt-row')); } finally { window.matchMedia = origMM; }
    ok('开启动态反馈后删除待办仍生成粒子画布', !!document.querySelector('.todo-particle-canvas'));
    host2.remove();
    const cv = document.querySelector('.todo-particle-canvas'); if (cv) cv.remove();
  }
  {
    const origLang = S.settings.lang, origSeen = S.settings.lastSeenVersion;
    S.updateSettings({ lang: 'en', lastSeenVersion: '1.30.0' });
    U.showChangelog();
    const firstLi = document.querySelector('#modal-root .changelog-list li');
    const txt = firstLi ? firstLi.textContent : '';
    ok('英文界面更新公告直接显示内置英文条目', !!firstLi && /[A-Za-z]/.test(txt) && !/[\u4e00-\u9fff]/.test(txt), txt.slice(0, 40));
    U.state.modal = null; U.renderModal();
    S.updateSettings({ lang: origLang || 'auto', lastSeenVersion: origSeen || U.version });
  }

  // 两个空课对比入口互不遮蔽：双人对比（open-compare）与多课表对比（open-compare-multi）
  {
    const origSchedules = S.db.schedules;
    if (S.schedules.length < 2) {
      const first = S.activeSchedule();
      S.db.schedules.push(Object.assign({}, first, { id: 'audit-pair', name: '对比课表B', courses: [] }));
    }
    U.action('open-compare', {});
    ok('双人空课对比打开 compareModal（不再被重复 case 遮蔽）',
      U.state.modal && U.state.modal.type === 'compare-pair' && !!document.querySelector('#modal-root [data-cmp="a"]'));
    const selA = document.querySelector('#modal-root [data-cmp="a"]');
    const other = S.schedules.find(s => s.id !== U.state.compare.a);
    if (selA && other) {
      selA.value = other.id;
      selA.dispatchEvent(new Event('change', { bubbles: true }));
      ok('双人空课对比 A/B 下拉切换生效', U.state.compare.a === other.id);
    }
    U.action('open-compare-multi', {});
    ok('多课表空课对比仍正常打开',
      U.state.modal && U.state.modal.type === 'compare' && !!document.querySelector('#modal-root [data-act="compare-toggle"]'));
    U.state.modal = null; U.renderModal();
    S.db.schedules = origSchedules;
  }

  // WebDAV 云端恢复后状态提示写入重建后的 DOM
  {
    const origFetch = window.fetch;
    const backup = S.exportJSON();
    window.fetch = () => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(backup) });
    U.state.view = 'settings'; U.state.settingsPage = 'backup'; U.render();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('wd-url', 'https://dav.example.com/sakura/');
    set('wd-user', 'demo');
    set('wd-pass', 'secret');
    U.action('webdav-download', {});
    await new Promise(r => setTimeout(r, 200));
    const txt = (document.getElementById('wd-status') || {}).textContent || '';
    ok('WebDAV 云端恢复后提示仍在页面上可见', /已从云端恢复备份/.test(txt), txt);
    window.fetch = origFetch;
  }

  // P2: WebDAV 密码不明文落 localStorage + 文件名防路径穿越
  {
    const WD = window.SakuraWebDAV;
    await WD.setPassword('');
    localStorage.setItem('sakura.webdav.pass.v1', 'legacy-pass');
    await WD.loadPassword();
    ok('WebDAV 旧明文密码迁移到安全后端并清除 localStorage',
      WD.getPassword() === 'legacy-pass' && !localStorage.getItem('sakura.webdav.pass.v1'));
    await WD.setPassword('new-pass');
    ok('WebDAV 新密码不写入 localStorage',
      WD.getPassword() === 'new-pass' && !localStorage.getItem('sakura.webdav.pass.v1') &&
      sessionStorage.getItem('sakura.webdav.pass') === 'new-pass');
    ok('WebDAV 文件名阻止 ../ 路径穿越',
      WD.joinFileUrl('https://dav.example.com/sakura/', '../escape.json') === 'https://dav.example.com/sakura/sakura-backup.json' &&
      WD.joinFileUrl('https://dav.example.com/sakura/', 'sub/backup.json') === 'https://dav.example.com/sakura/sub/backup.json');
  }

  // v1.63.0: 全局改名任务栏 + 按日分组 + 内嵌已完成 + 表头置顶星星 + ICON.calendar 修复 + 多格式导入
  {
    const prevView = U.state.view;
    const prevFilter = U.state.remFilter;
    const tabs = Array.from(document.querySelectorAll('.tabbar .tab span')).map(el => el.textContent);
    ok('底栏重构为 课表/今日/任务栏/个人', tabs.join(',') === '课表,今日,任务栏,个人', tabs.join(','));

    U.state.view = 'settings'; U.state.settingsPage = null; U.render();
    const firstLabel = (document.querySelector('.set-item .set-label') || {}).textContent || '';
    ok('个人页顶部第一位为「导入与导出 / 分享码」', firstLabel === '导入与导出 / 分享码', firstLabel);

    const todayKey = D.ymd(new Date());
    const tmrD = new Date(); tmrD.setDate(tmrD.getDate() + 1);
    const tmrKey = D.ymd(tmrD);
    const farD = new Date(); farD.setDate(farD.getDate() + 5);
    const farKey = D.ymd(farD);

    const mTodayLate = S.addMemo({ text: '晚间任务', due: todayKey, dueTime: '20:00', priority: 1, pinned: false });
    const mTodayEarly = S.addMemo({ text: '早间任务', due: todayKey, dueTime: '08:00', priority: 0, pinned: false });
    const mTodayPin = S.addMemo({ text: '置顶紧急', due: todayKey, dueTime: '22:00', priority: 2, pinned: true });
    const mFar = S.addMemo({ text: '五天后任务', due: farKey, priority: 0, pinned: false });

    U.state.view = 'reminders'; U.state.remFilter = 'all'; U.render();
    const headings = Array.from(document.querySelectorAll('.rem-group-head b')).map(b => b.textContent);
    ok('任务栏包含今天/明天/后天/大后天与五天后纯日期分组',
      headings.some(h => h.startsWith('今天')) &&
      headings.some(h => h.startsWith('明天')) &&
      headings.some(h => h.startsWith('后天')) &&
      headings.some(h => h.startsWith('大后天')) &&
      headings.some(h => h === ((farD.getMonth() + 1) + '月' + farD.getDate() + '日')),
      JSON.stringify(headings));
    ok('任务栏已移除快捷输入框并显示「新建任务」按钮与右上角导入按钮',
      !document.querySelector('#rem-quick-input') &&
      !!document.querySelector('.rem-new-btn') &&
      !!document.querySelector('[data-act="open-memo-import"]'));
    ok('滑动条只保留「删除」按钮（无改明天按钮）',
      document.querySelectorAll('.tt-sw-btn.is-tmr').length === 0 &&
      document.querySelectorAll('.tt-sw-btn.is-del').length > 0);
    const todayTitles = Array.from(document.querySelectorAll('.rem-group.is-today .tt-body b')).map(b => b.textContent);
    ok('当日置顶排最上，其余按时间排序，且标题后带重要程度小字',
      todayTitles[0].includes('置顶紧急') && todayTitles[0].includes('紧急') &&
      todayTitles[1].includes('早间任务') && todayTitles[1].includes('普通') &&
      todayTitles[2].includes('晚间任务') && todayTitles[2].includes('重要'),
      JSON.stringify(todayTitles));

    // 筛选顺序：今天 / 本周 / 全部 / ★ 置顶（默认今天）
    const fBtns = Array.from(document.querySelectorAll('#rem-filters button')).map(b => b.textContent.trim());
    ok('顶部筛选药丸为 今天/本周/全部/★ 置顶', fBtns.join(',') === '今天,本周,全部,★ 置顶', fBtns.join(','));

    // 今日筛选下：无过期任务时不显示「已过期」；有过期任务时在底部显示
    U.state.remFilter = 'today'; U.render();
    ok('无过期任务时任务栏今日页不显示已过期标题', !document.querySelector('.rem-group.is-overdue'));
    const yestD = new Date(); yestD.setDate(yestD.getDate() - 1);
    const mOver = S.addMemo({ text: '昨日未完成', due: D.ymd(yestD), priority: 1, pinned: false });
    U.render();
    ok('有过期任务时任务栏今日页显示已过期分组',
      !!document.querySelector('.rem-group.is-overdue') &&
      document.querySelector('.rem-group.is-overdue').textContent.includes('昨日未完成'));
    S.deleteMemo(mOver.id);
    U.state.remFilter = 'all'; U.render();

    // 完成今日一项 -> 收在「今天」分组自己的 .tt-day-done 内
    S.toggleMemo(mTodayEarly.id, true);
    U.render();
    ok('已完成收在对应日期小标题内的 .tt-day-done 中',
      !!document.querySelector('.rem-group.is-today .tt-day-done'));

    // 验证编辑提醒弹窗无 undefined 图标（ICON.calendar 修复）
    U.action('open-memo-edit', { dataset: {} });
    const meHtml = (document.getElementById('me-date-btn') || {}).innerHTML || '';
    ok('编辑任务日期按钮图标正常（不含 undefined）', meHtml.includes('<svg') && !meHtml.includes('undefined'), meHtml);
    U.closeModal();

    // 验证课表表头置顶星星与右下角数量角标
    const sem = S.activeSchedule();
    const dates = D.weekDates(sem, U.state.week);
    const monKey = D.ymd(dates[0]);
    const st1 = S.addMemo({ text: '表头置顶A', due: monKey, pinned: true });
    const st2 = S.addMemo({ text: '表头置顶B', due: monKey, pinned: true });
    U.state.view = 'week'; U.render();
    const whStar = document.querySelector('.board-head .wh-star');
    ok('课表表头显示置顶任务金星且右下角数量为 2',
      !!whStar && (whStar.querySelector('.wh-star-cnt') || {}).textContent === '2',
      whStar ? whStar.innerHTML : 'missing');

    // 验证多格式任务导入（ICS / CSV / Markdown / JSON）
    const MI = window.SakuraMemoImporter;
    const icsR = MI.parseAuto('BEGIN:VCALENDAR\nBEGIN:VTODO\nSUMMARY:交高数作业\nDUE:20261228T180000\nPRIORITY:1\nEND:VTODO\nEND:VCALENDAR', 'a.ics');
    const csvR = MI.parseAuto('标题,截止日期,时间,优先级,置顶\n买电池,2026-12-26,12:00,重要,是', 'b.csv');
    const mdR = MI.parseAuto('- [ ] 背英语单词 📅 2026-12-27 ⏰ 09:00 🔺\n- [x] 已完成条目', 'c.md');
    ok('任务导入器支持 ICS / CSV / Markdown 自动识别解析',
      icsR.items.length === 1 && icsR.items[0].due === '2026-12-28' && icsR.items[0].priority === 2 &&
      csvR.items.length === 1 && csvR.items[0].pinned === true && csvR.items[0].priority === 1 &&
      mdR.items.length === 2 && mdR.items[0].due === '2026-12-27' && mdR.items[1].done === true);

    // 今日页精简且含「查看全部」跳转入口
    U.state.view = 'today'; U.render();
    ok('今日页精简并含「查看全部」跳任务栏入口', !!document.querySelector('.today-more-rem[data-view="reminders"]'));

    // 清理测试数据
    [mTodayLate, mTodayEarly, mTodayPin, mFar, st1, st2].forEach(m => { if (m && m.id) S.deleteMemo(m.id); });
    U.state.remFilter = prevFilter || 'all';
    U.state.view = prevView || 'week';
    U.render();
  }

  const failed = results.filter(r => !r.pass);
  return JSON.stringify({ total: results.length, failed: failed.length, results }, null, 1);
})()
