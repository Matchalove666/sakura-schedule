/* ============================================================================
 * ui-ai.js — AI 助手面板（由 ui.js 拆出）
 * 依赖 ui.js 暴露的 global.SakuraUIKit（共享辅助与 UI 主对象），通过 Object.assign 挂回 SakuraUI。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const K = global.SakuraUIKit;
  const {
    D, S, $, esc, safeColor, ICON, currentWeek, i18nText
  } = K;

  Object.assign(K.UI, {
    /* ----------------------------- AI 助手 ----------------------------- */
    aiModal() {
      return this.overlayWrap(
        '<div class="modal ai-modal">' +
        '<div class="modal-head"><div><b>AI 助手</b><span>聊天改课表 · 改动需确认</span></div>' +
        '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="ai-body"><div class="ai-log" id="ai-log"></div>' +
        '<div class="ai-compose"><textarea id="ai-text" rows="2" placeholder="例如：把数据结构改到周三第 3–4 节"></textarea>' +
        '<button class="btn btn-primary" data-act="ai-send">发送</button></div></div>' +
        '</div>');
    },

    addMenuModal() {
      return this.overlayWrap(
        '<div class="modal add-menu-modal">' +
        '<div class="modal-head"><div><b>添加</b><span>选择一种方式</span></div>' +
        '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body add-menu-body">' +
        '<button class="add-menu-item" data-act="open-add">' +
        '<span class="ami-ico">' + ICON.edit + '</span>' +
        '<span class="ami-txt"><b>新建课程</b><i>手动创建一门课</i></span></button>' +
        '<button class="add-menu-item" data-act="nav" data-view="transfer">' +
        '<span class="ami-ico">' + ICON.upload + '</span>' +
        '<span class="ami-txt"><b>导入课程</b><i>从 PDF / 表格 / 分享码导入</i></span></button>' +
        '</div>' +
        '</div>'
      );
    },

    aiRender() {
      const box = $('#ai-log');
      if (!box) return;
      const st = this.state.aiChat || {};
      let h = '';
      (st.history || []).forEach(m => {
        h += m.role === 'user'
          ? '<div class="ai-msg is-user">' + esc(m.content) + '</div>'
          : '<div class="ai-msg">' + esc(m.content) + '</div>';
      });
      if (st.busy) h += '<div class="ai-msg ai-busy">正在想…</div>';
      (st.errors || []).forEach(e => { h += '<div class="ai-msg is-err">' + esc(e) + '</div>'; });
      if ((st.preview || []).length) {
        h += '<div class="ai-preview">' + st.preview.map(p =>
          '<div class="ai-prev-item"><span class="ai-prev-tag">' + esc(p.title) + '</span>' +
          '<span class="ai-prev-detail">' + esc(p.detail) + '</span></div>'
        ).join('') + '</div>';
        h += '<div class="ai-actions">';
        if (!st.applied) {
          h += '<button class="btn btn-primary" data-act="ai-confirm">确认应用</button>' +
               '<button class="btn btn-ghost" data-act="ai-cancel">算了</button>';
        } else {
          h += '<span class="ai-done">已应用 ' + st.applied + ' 处</span>' +
               '<button class="btn btn-ghost" data-act="ai-undo">撤销</button>';
        }
        h += '</div>';
      }
      box.innerHTML = h;
      box.scrollTop = box.scrollHeight;
    },

    courseModal() {
      const d = this.state.draft;
      const sem = S.activeSchedule();
      const isEdit = !!d.id;
      const sessions = d.sessions.map((s, i) => this.sessionCard(s, i, sem)).join('');

      return this.overlayWrap(
        '<form class="modal course-modal" data-form="course" novalidate>' +
          '<div class="modal-head"><div><h2>' + (isEdit ? '编辑课程' : '新建课程') + '</h2>' +
          '<p>同一门课可添加多个时间段</p></div>' +
          '<button type="button" class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body"><div class="form">' +
            '<div class="preview-card" id="course-preview" data-no-i18n style="--c:' + safeColor(d.color) + '">' + this.previewInner(d) + '</div>' +
            '<div class="field"><label for="form-name">课程名</label>' +
            '<input class="input" id="form-name" data-f="name" value="' + esc(d.name) + '" placeholder="例如：数据结构" maxlength="40"></div>' +
            '<div class="form-row is-compact-2">' +
              '<div class="field"><label>教师</label><input class="input" data-f="teacher" value="' + esc(d.teacher) + '" placeholder="选填" maxlength="40"></div>' +
              '<div class="field"><label>常用地点</label><input class="input" data-f="location" value="' + esc(d.location) + '" placeholder="例如：教 A-302" maxlength="30"></div>' +
            '</div>' +
            '<div class="sessions-list" style="display:flex;flex-direction:column;gap:10px">' + sessions + '</div>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-act="add-session" style="align-self:flex-start">' + ICON.plus + ' 再加一个时间段</button>' +
            '<div class="field"><label>颜色</label><div class="swatches">' +
              D.PALETTE.map(c => '<button type="button" class="swatch' + (safeColor(d.color).toLowerCase() === c.toLowerCase() ? ' is-active' : '') + '" style="--c:' + c + '" data-act="pick-color" data-color="' + c + '" aria-label="颜色 ' + c + '"></button>').join('') +
            '</div></div>' +
            '<div class="field"><label>备注</label><input class="input" data-f="note" value="' + esc(d.note) + '" placeholder="选填" maxlength="60"></div>' +
          '</div></div>' +
          '<div class="modal-foot"><span class="left" id="form-summary" style="font-size:11px;color:var(--ink-3)">' + this.draftSummary(d, sem) + '</span>' +
          '<button type="button" class="btn btn-ghost" data-act="close">取消</button>' +
          '<button type="submit" class="btn btn-primary">' + (isEdit ? '保存修改' : '保存课程') + '</button></div>' +
        '</form>'
      );
    },

    previewInner(d) {
      const first = d.sessions[0];
      const day = first ? i18nText(D.WEEKDAYS[first.day - 1]) : '';
      const time = first ? i18nText('第 ' + first.start + '–' + first.end + ' 节') : '';
      return '<b>' + esc(d.name || i18nText('新课程')) + '</b><span>' +
        esc([day, time, first && first.location].filter(Boolean).join(' · ')) + '</span>';
    },

    draftSummary(d) {
      const weeks = [...new Set(d.sessions.reduce((a, s) => a.concat(s.weeks || []), []))].sort((a, b) => a - b);
      const sem = S.activeSchedule();
      const weekText = weeks.length ? i18nText(D.summarizeWeeks(weeks, sem.totalWeeks)) : i18nText('还没选周次');
      return i18nText(d.sessions.length + ' 个时间段') + ' · ' + weekText;
    },

    sessionCard(s, i, sem) {
      const weeks = Array.from({ length: sem.totalWeeks }, (_, k) => k + 1);
      const chips = weeks.map(n =>
        '<button type="button" class="week-chip' + (s.weeks.indexOf(n) >= 0 ? ' is-on' : '') + '" data-act="toggle-week" data-si="' + i + '" data-week="' + n + '">' + n + '</button>'
      ).join('');
      const dayOpts = D.WEEKDAYS.map((w, k) =>
        '<option value="' + (k + 1) + '"' + (s.day === k + 1 ? ' selected' : '') + '>' + w + '</option>').join('');
      const secOpts = (sel) => sem.sections.map((_, k) =>
        '<option value="' + (k + 1) + '"' + (Number(sel) === k + 1 ? ' selected' : '') + '>第 ' + (k + 1) + ' 节</option>').join('');

      return '<div class="session-card">' +
        '<div class="session-head"><b>时间段 ' + (i + 1) + '</b>' +
        '<button type="button" class="rm" data-act="remove-session" data-si="' + i + '"' + (this.state.draft.sessions.length <= 1 ? ' disabled' : '') + '>移除</button></div>' +
        '<div class="form-row is-3">' +
          '<div class="field"><label>星期</label><select class="select" data-sf="day" data-si="' + i + '">' + dayOpts + '</select></div>' +
          '<div class="field"><label>开始</label><select class="select" data-sf="start" data-si="' + i + '">' + secOpts(s.start) + '</select></div>' +
          '<div class="field"><label>结束</label><select class="select" data-sf="end" data-si="' + i + '">' + secOpts(s.end) + '</select></div>' +
        '</div>' +
        '<div class="field"><label>地点</label><input class="input" data-sf="location" data-si="' + i + '" value="' + esc(s.location) + '" placeholder="这一段时间在哪上" maxlength="30"></div>' +
        '<div class="week-picker">' +
          '<div class="week-tools">' +
            '<button type="button" data-act="week-quick" data-si="' + i + '" data-mode="all">全选</button>' +
            '<button type="button" data-act="week-quick" data-si="' + i + '" data-mode="odd">单周</button>' +
            '<button type="button" data-act="week-quick" data-si="' + i + '" data-mode="even">双周</button>' +
            '<button type="button" data-act="week-quick" data-si="' + i + '" data-mode="clear">清空</button>' +
            '<span class="sum">' + i18nText(D.summarizeWeeks(s.weeks, sem.totalWeeks)) + '</span>' +
          '</div>' +
          '<div class="week-chips">' + chips + '</div>' +
        '</div>' +
      '</div>';
    },

    detailModal(id) {
      const course = S.course(id);
      if (!course) return '';
      const sem = S.schedule(course.scheduleId) || S.activeSchedule();
      const color = safeColor(course.color);
      const sessions = course.sessions.slice().sort((a, b) => a.day - b.day || a.start - b.start);
      const conflicts = [];
      S.coursesOf(sem.id).forEach(other => {
        if (other.id === course.id) return;
        const hit = course.sessions.some(a => other.sessions.some(b => D.sessionsOverlap(a, b)));
        if (hit) conflicts.push(other.name);
      });

      /* 每个时间段一组：周次（含星期）、节次 + 起止时间、地点、教师（参考底部卡片弹层的图标信息行） */
      let hasInfo = false;
      const sessRows = sessions.map(s => {
        const span = D.sessionSpan(sem.sections, s);
        const loc = s.location || course.location;
        const t = s.teacher || course.teacher;
        if (loc || t) hasInfo = true;
        const dayText = i18nText(D.WEEKDAYS[s.day - 1] || '');
        const weeksText = i18nText(D.summarizeWeeks(s.weeks, sem.totalWeeks));
        const periodsText = i18nText('第 ' + s.start + '–' + s.end + ' 节');
        const timeText = span && span.start && span.end ? span.start + ' – ' + span.end : '';
        return '<div class="ds-sess">' +
          '<div class="ds-row"><span class="ds-ico">' + ICON.week + '</span><b class="ds-val">' + esc(dayText) + ' · ' + esc(weeksText) + '</b></div>' +
          '<div class="ds-row"><span class="ds-ico">' + ICON.clock + '</span><b class="ds-val">' + esc(periodsText) +
            (timeText ? ' <span class="ds-time">' + esc(timeText) + '</span>' : '') + '</b></div>' +
          (loc ? '<div class="ds-row"><span class="ds-ico">' + ICON.pin + '</span><b class="ds-val" data-no-i18n>' + esc(loc) + '</b></div>' : '') +
          (t ? '<div class="ds-row"><span class="ds-ico">' + ICON.user + '</span><b class="ds-val" data-no-i18n>' + esc(t) + '</b></div>' : '') +
        '</div>';
      }).join('');

      const todayStr = D.ymd(new Date());
      const ovs = S.overridesOf(sem.id)
        .filter(o => o.courseId === course.id && o.date >= todayStr)
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      const ovRows = ovs.map(o => {
        const dt = D.parseYMD(o.date);
        const label = dt ? (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日 · ' + D.WEEKDAYS[D.weekdayOf(dt) - 1] : o.date;
        const desc = o.kind === 'cancel'
          ? '本次取消' + (o.note ? ' · ' + o.note : '')
          : '改到 ' + o.start + '–' + o.end + (o.location ? ' · ' + o.location : '') + (o.note ? ' · ' + o.note : '');
        return '<div class="ovr-row"><div><b>' + esc(label) + '</b><span>' + esc(desc) + '</span></div>' +
          '<button data-act="del-override" data-id="' + o.id + '" aria-label="删除这次调整">' + ICON.x + '</button></div>';
      }).join('');

      const stoppedWeeks = sessions.map(s => Number(s.stoppedFrom) || 0).filter(w => w > 0);
      const stoppedFrom = stoppedWeeks.length ? Math.min.apply(null, stoppedWeeks) : 0;
      const rawWeek = this.state.view === 'today' ? currentWeek(sem) : (Number(this.state.week) || currentWeek(sem));
      const curWeek = Math.max(1, Math.min(sem.totalWeeks || 18, rawWeek));
      const stopOpen = !!(this.state.modal && this.state.modal.stopOpen);

      const att = course.attendance || { leave: 0, absent: 0, limit: 3, marks: [] };
      const attMarks = Array.isArray(att.marks) ? att.marks : [];
      const attWarn = att.limit > 0 && att.absent >= Math.max(1, att.limit - 1);
      const attLimitOpen = !!(this.state.modal && this.state.modal.attLimitOpen);
      const firstSess = sessions[0] || { id: 'default' };
      const markKey = 'w' + curWeek + ':' + firstSess.id;
      const isMarkedAbsent = attMarks.indexOf(markKey) >= 0;

      /* 考试安排：有信息才作为课程信息最后一栏显示，未设置直接隐藏 */
      const ex = course.exam || null;
      let examRow = '';
      if (ex && ex.date) {
        const exParts = [
          ex.date.slice(5),
          ex.start ? ex.start + (ex.end ? '–' + ex.end : '') : '',
          ex.room || '',
          ex.seat ? ('座 ' + ex.seat) : ''
        ].filter(Boolean).join(' · ');
        examRow = '<div class="ds-row ds-exam-row"><span class="ds-ico">' + ICON.star + '</span><b class="ds-val" data-no-i18n>' + esc(i18nText('考试') + ' · ' + exParts) + '</b></div>';
      }

      const ovBlock = this.feat('tempOverride')
        ? '<div class="ovr-block"><div class="ovr-head"><span>临时调整</span>' +
          '<button class="btn btn-sm btn-soft" data-act="open-override" data-id="' + course.id + '">只改这一次</button></div>' +
          ovRows +
          '</div>'
        : '';

      const openSec = (this.state.modal && this.state.modal.openSec) || '';
      const tasks = Array.isArray(course.tasks) ? course.tasks : [];
      const todoCount = tasks.filter(t => !t.done).length;
      const taskSummary = tasks.length ? (todoCount ? todoCount + ' 项待办' : '已全部完成') : '暂无';
      const taskRows = tasks.map(t =>
        '<div class="ds-task-row' + (t.done ? ' is-done' : '') + '">' +
          '<button type="button" class="tt-check' + (t.done ? ' is-done' : '') + '" data-act="toggle-task" data-id="' + course.id + '" data-tid="' + esc(t.id) + '" aria-label="切换完成"></button>' +
          '<div class="ds-task-txt"><span data-no-i18n>' + esc(t.text) + '</span>' + (t.due ? '<em>' + esc(t.due.slice(5)) + '</em>' : '') + '</div>' +
          '<button type="button" class="ds-task-del" data-act="del-task" data-id="' + course.id + '" data-tid="' + esc(t.id) + '" aria-label="删除">' + ICON.x + '</button>' +
        '</div>'
      ).join('');
      const taskBlock =
        '<details class="ds-extra"' + (openSec === 'tasks' ? ' open' : '') + '>' +
          '<summary><span>备忘与提醒</span><em>' + esc(taskSummary) + '</em></summary>' +
          '<div class="ds-extra-body">' +
            (taskRows || '<p class="ovr-empty">记一条备忘或截止时间，课表块上会有小圆点并在「今日」里提醒。</p>') +
            '<div class="ds-task-add">' +
              '<input class="input" id="ds-task-text" maxlength="80" placeholder="备忘或提醒内容…">' +
              '<input class="input ds-task-due" type="date" id="ds-task-due">' +
              '<button type="button" class="btn btn-sm btn-primary" data-act="add-task" data-id="' + course.id + '">添加</button>' +
            '</div>' +
          '</div>' +
        '</details>';

      const stopNotice = stoppedFrom > 0
        ? '<div class="ds-stop-banner"><span>' + i18nText('第 ' + stoppedFrom + ' 周起已停课（虚化保留）') + '</span>' +
          '<button class="btn btn-sm" data-act="resume-course" data-id="' + course.id + '">' + i18nText('恢复上课') + '</button></div>'
        : '';

      const attLimitBar = attLimitOpen
        ? '<div class="ds-att-limit-bar">' +
            '<span>' + i18nText('缺勤提醒上限') + '</span>' +
            '<div class="ds-att-ctrl">' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="att-step" data-id="' + course.id + '" data-field="limit" data-delta="-1" aria-label="减少上限">−</button>' +
              '<b>' + (Number(att.limit) || 3) + '</b>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="att-step" data-id="' + course.id + '" data-field="limit" data-delta="1" aria-label="增加上限">+</button>' +
            '</div>' +
            '<button type="button" class="btn btn-sm btn-soft" data-act="toggle-att-limit" data-id="' + course.id + '">' + i18nText('完成') + '</button>' +
          '</div>'
        : '';

      /* 底部操作区仅保留：编辑 + 复制 / 删除图标按钮 */
      const actions = this.feat('editCourse')
        ? '<div class="ds-foot">' +
            '<div class="ds-foot-row">' +
              '<button class="btn ds-edit" data-act="edit-course" data-id="' + course.id + '">' + ICON.edit + ' 编辑</button>' +
              '<button class="ds-icon-btn" data-act="dup-course" data-id="' + course.id + '" aria-label="复制一门" title="复制一门">' + ICON.copy + '</button>' +
              '<button class="ds-icon-btn is-danger" data-act="del-course" data-id="' + course.id + '" aria-label="删除这门课" title="删除这门课">' + ICON.trash + '</button>' +
            '</div>' +
          '</div>'
        : '';

      return this.overlayWrap(
        '<aside class="detail-sheet" style="--c:' + color + '">' +
          '<div class="ds-handle" aria-hidden="true"></div>' +
          '<div class="ds-scroll">' +
            '<div class="ds-card">' +
              '<div class="ds-title"><span class="ds-bar"></span><h2 data-no-i18n>' + esc(course.name) + '</h2>' +
                '<button type="button" class="ds-att-badge' + (attWarn ? ' is-warn' : '') + '" data-act="toggle-att-limit" data-id="' + course.id + '" title="点击调整缺勤提醒上限" aria-label="调整缺勤提醒上限">' + esc(i18nText('缺勤 ' + att.absent + '/' + att.limit)) + '</button>' +
              '</div>' +
              attLimitBar +
              '<div class="ds-meta-wrap">' +
                '<div class="ds-meta">' + sessRows + examRow + '</div>' +
                '<button type="button" class="ds-absent-btn' + (isMarkedAbsent ? ' is-on' : '') + '" data-act="toggle-absent" data-id="' + course.id + '" data-mark="' + esc(markKey) + '">' +
                  esc(i18nText(isMarkedAbsent ? '已缺勤' : '缺勤')) +
                '</button>' +
              '</div>' +
              (!hasInfo ? '<p class="ds-muted">没有填写教师与地点</p>' : '') +
              (course.note ? '<div class="detail-note" data-no-i18n>' + esc(course.note) + '</div>' : '') +
              stopNotice +
              (this.feat('conflict') && conflicts.length ? '<div class="result-note is-warn">与 ' + esc(conflicts.join('、')) + ' 时间重叠。</div>' : '') +
              ovBlock +
              taskBlock +
            '</div>' +
          '</div>' +
          actions +
        '</aside>', 'sheet'
      );
    },

    memoDetailModal(modal) {
      const isMemo = modal.kind === 'memo';
      const course = isMemo ? null : S.course(modal.id);
      const item = isMemo
        ? (Array.isArray(S.memos) ? S.memos : []).find(x => x.id === modal.id)
        : (course && Array.isArray(course.tasks) ? course.tasks.find(x => x.id === modal.tid) : null);
      if (!item) return '';
      const priNames = ['普通', '重要', '紧急'];
      const pri = Number(item.priority) || 0;
      const accent = pri === 2 ? '#c64545' : (pri === 1 ? '#d97706' : (course ? this.paintColor(course.color) : 'var(--accent)'));
      const timeStr = [item.due, item.dueTime].filter(Boolean).join(' ');
      const idAttr = isMemo
        ? 'data-kind="memo" data-id="' + esc(item.id) + '"'
        : 'data-kind="task" data-id="' + esc(course.id) + '" data-tid="' + esc(item.id) + '"';
      return this.overlayWrap(
        '<aside class="detail-sheet memo-detail-sheet" style="--c:' + accent + '">' +
          '<div class="ds-handle" aria-hidden="true"></div>' +
          '<div class="ds-scroll">' +
            '<div class="ds-card">' +
              '<div class="ds-title"><span class="ds-bar"></span><h2 data-no-i18n>' + esc(item.text) + '</h2>' +
                '<span class="memo-pri-tag is-p' + pri + '">' + i18nText(priNames[pri]) + '</span>' +
              '</div>' +
              '<div class="ds-meta">' +
                (course ? '<div class="ds-row"><span class="ds-ico">' + ICON.star + '</span><b class="ds-val" data-no-i18n>' + esc(course.name) + '</b></div>' : '') +
                '<div class="ds-row"><span class="ds-ico">' + ICON.clock + '</span><b class="ds-val">' + esc(timeStr || i18nText('未设置提醒时间')) + '</b></div>' +
                '<div class="ds-row"><span class="ds-ico">' + ICON.check + '</span><b class="ds-val">' + i18nText(item.done ? '已完成' : '待完成') + (item.pinned ? ' · ' + i18nText('已置顶') : '') + '</b></div>' +
              '</div>' +
              (item.note ? '<div class="detail-note" data-no-i18n>' + esc(item.note) + '</div>' : '') +
            '</div>' +
          '</div>' +
          '<div class="ds-foot"><div class="ds-foot-row">' +
            '<button class="btn ds-edit" data-act="open-memo-edit" ' + idAttr + '>' + ICON.edit + ' 编辑</button>' +
            '<button class="ds-icon-btn' + (item.pinned ? ' is-accent' : '') + '" data-act="' + (isMemo ? 'pin-memo' : 'toggle-task-pin') + '" ' + idAttr + ' aria-label="置顶" title="置顶">' + (item.pinned ? '★' : '☆') + '</button>' +
            '<button class="ds-icon-btn is-danger" data-act="ask-del-todo" ' + idAttr + ' aria-label="删除" title="删除">' + ICON.trash + '</button>' +
          '</div></div>' +
        '</aside>', 'sheet'
      );
    },

    /* 解析任意 CSS 颜色（#hex / rgb / rgba / CSS 变量）为 RGB 对象 */
    _resolveRgb(colorStr, fallback) {
      const fb = fallback || { r: 164, g: 94, b: 63 };
      const probe = document.createElement('span');
      probe.style.cssText = 'position:fixed;left:-9999px;color:' + (colorStr || 'var(--accent)');
      document.body.appendChild(probe);
      const computed = getComputedStyle(probe).color || '';
      probe.remove();
      const mRgb = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(computed);
      if (mRgb) return { r: Number(mRgb[1]), g: Number(mRgb[2]), b: Number(mRgb[3]) };
      const raw = String(colorStr || '').trim();
      const mHex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw);
      if (mHex) {
        let h = mHex[1];
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
      }
      return fb;
    },

    /* 极速零卡顿粉尘消散：每个目标独立紧贴小画布（清屏面积降 10–15 倍）+ 总粒子封顶 420 + 零 GC 数组 */
    dissolveRects(targets) {
      if (!this.motionOn() || !targets || !targets.length) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.15);
      const BUCKETS = 4;
      const perTargetCap = Math.max(120, Math.floor(420 / targets.length));

      targets.forEach(tg => {
        const r = tg.rect;
        if (!r || r.width <= 0 || r.height <= 0) return;
        const cl = Math.max(0, Math.floor(r.left - 18));
        const ct = Math.max(0, Math.floor(r.top - 74));
        const cr = Math.min(vw, Math.ceil(r.right + 72));
        const cb = Math.min(vh, Math.ceil(r.bottom + 20));
        const cw = Math.max(1, cr - cl);
        const ch = Math.max(1, cb - ct);
        const canvas = document.createElement('canvas');
        canvas.className = 'todo-particle-canvas';
        canvas.width = Math.max(1, Math.round(cw * dpr));
        canvas.height = Math.max(1, Math.round(ch * dpr));
        canvas.style.cssText = 'position:fixed;left:' + cl + 'px;top:' + ct + 'px;width:' + cw + 'px;height:' + ch + 'px;pointer-events:none;z-index:220;';
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.scale(dpr, dpr);

        const rgb = this._resolveRgb(tg.color || 'var(--accent)');
        const fill = 'rgb(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ')';
        const area = Math.max(1, r.width * r.height);
        const count = Math.max(120, Math.min(perTargetCap, Math.round(area * 0.025)));
        const rw = Math.max(1, r.width);
        const px = new Float32Array(count);
        const py = new Float32Array(count);
        const pdx = new Float32Array(count);
        const pdy = new Float32Array(count);
        const psz = new Float32Array(count);
        const pdelay = new Float32Array(count);
        const pdur = new Float32Array(count);
        const palpha = new Float32Array(count);
        for (let i = 0; i < count; i++) {
          const rx = 0.01 + Math.random() * 0.98;
          px[i] = r.left - cl + rw * rx;
          py[i] = r.top - ct + r.height * (0.04 + Math.random() * 0.92);
          const lead = 1 - rx * 0.35;
          pdx[i] = 10 + lead * 30 + (Math.random() - 0.35) * 48;
          pdy[i] = (-10 - Math.random() * 52) * (0.8 + lead * 0.25);
          psz[i] = 0.65 + Math.random() * 0.55;
          pdelay[i] = rx * 200 + Math.random() * 80;
          pdur[i] = 620 + Math.random() * 240;
          palpha[i] = 0.55 + Math.random() * 0.4;
        }
        const bx = Array.from({ length: BUCKETS }, () => new Float32Array(count));
        const by = Array.from({ length: BUCKETS }, () => new Float32Array(count));
        const bs = Array.from({ length: BUCKETS }, () => new Float32Array(count));
        const bl = new Int32Array(BUCKETS);
        ctx.fillStyle = fill;
        document.body.appendChild(canvas);
        const t0 = performance.now();
        const total = 1150;
        const tick = now => {
          const elapsed = now - t0;
          ctx.clearRect(0, 0, cw, ch);
          bl.fill(0);
          for (let i = 0; i < count; i++) {
            const lt = elapsed - pdelay[i];
            if (lt < 0 || lt > pdur[i]) continue;
            const t = lt / pdur[i];
            const a = palpha[i] * (1 - t * t);
            if (a < 0.06) continue;
            const inv = 1 - t;
            const ease = 1 - inv * inv * inv;
            const bi = Math.min(BUCKETS - 1, (a * BUCKETS) | 0);
            const k = bl[bi]++;
            bx[bi][k] = px[i] + pdx[i] * ease;
            by[bi][k] = py[i] + pdy[i] * ease + 6 * t * t;
            bs[bi][k] = Math.max(0.45, psz[i] * (1 - t * 0.4));
          }
          for (let b = 0; b < BUCKETS; b++) {
            const len = bl[b];
            if (!len) continue;
            ctx.globalAlpha = (b + 0.5) / BUCKETS;
            const xArr = bx[b], yArr = by[b], sArr = bs[b];
            for (let j = 0; j < len; j++) {
              ctx.fillRect(xArr[j], yArr[j], sArr[j], sArr[j]);
            }
          }
          ctx.globalAlpha = 1;
          if (elapsed < total) requestAnimationFrame(tick);
          else canvas.remove();
        };
        requestAnimationFrame(tick);
      });
    },

    /* 提醒删除主题色粉尘消散 + 紧凑无空档平滑塌缩补位 */
    dissolveTodoRow(rowEl, afterMs) {
      if (!rowEl || !rowEl.getBoundingClientRect) { if (typeof afterMs === 'function') afterMs(); return; }
      const wrap = rowEl.closest ? rowEl.closest('.tt-swipe-wrap') : null;
      const targetEl = wrap || rowEl;
      const finish = () => {
        const list = targetEl.parentElement;
        const doneDetails = list && list.closest ? list.closest('.tt-done-details, .tt-day-done') : null;
        targetEl.remove();
        if (doneDetails) {
          const left = doneDetails.querySelectorAll('.tt-row').length;
          const sum = doneDetails.querySelector('summary');
          if (sum) sum.textContent = i18nText('已完成（' + left + '）');
          if (left === 0 && list) {
            const empty = document.createElement('div');
            empty.className = 'memo-empty-hint';
            empty.textContent = i18nText('还没有已完成的提醒');
            list.replaceWith(empty);
          }
        } else if (list && !list.querySelector('.tt-row') && typeof afterMs !== 'function') {
          const empty = document.createElement('div');
          empty.className = 'memo-empty-hint';
          empty.style.opacity = '0';
          empty.style.transition = 'opacity .22s ease';
          empty.textContent = i18nText('暂无待办，点右上角「新建提醒」，长按条目可删除');
          list.replaceWith(empty);
          requestAnimationFrame(() => { empty.style.opacity = '1'; });
        }
        if (typeof afterMs === 'function') afterMs();
      };
      if (wrap) {
        wrap.classList.remove('is-open');
        rowEl.style.transform = '';
      }
      if (!this.motionOn()) { finish(); return; }
      const r = targetEl.getBoundingClientRect();
      this.dissolveRects([{ rect: r, color: 'var(--accent)' }]);
      const h = targetEl.offsetHeight;
      targetEl.style.boxSizing = 'border-box';
      targetEl.style.height = h + 'px';
      targetEl.style.marginBottom = '0px';
      targetEl.style.overflow = 'hidden';
      /* 同步收起外层容器 height 与 -5px marginBottom（抵消 .today-tasks gap），避免露红与中间残留空提示 */
      targetEl.style.transition = 'height .48s cubic-bezier(.22,1,.36,1), margin-bottom .48s cubic-bezier(.22,1,.36,1), opacity .28s ease, transform .34s cubic-bezier(.22,1,.36,1)';
      requestAnimationFrame(() => {
        targetEl.style.opacity = '0';
        targetEl.style.transform = 'translate3d(6px, 0, 0)';
        targetEl.style.height = '0px';
        targetEl.style.marginBottom = '-5px';
      });
      setTimeout(finish, 500);
    },

    /* 轻量浮动删除确认菜单（类似主界面右上角下拉菜单，不用全屏弹窗） */
    openDeletePopover(anchorEl, titleText, onConfirm) {
      this.closePopMenu();
      const mask = document.createElement('div');
      mask.className = 'pop-menu-mask';
      const menu = document.createElement('div');
      menu.className = 'pop-menu pop-del-menu';
      menu.innerHTML =
        '<div class="pop-menu-title">' + esc(titleText) + '</div>' +
        '<button type="button" class="pop-menu-item is-danger" data-pop="ok"><span class="pop-menu-ico">' + ICON.trash + '</span><span class="pop-menu-lbl">' + i18nText('确认删除') + '</span></button>' +
        '<div class="pop-menu-sep"></div>' +
        '<button type="button" class="pop-menu-item" data-pop="cancel"><span class="pop-menu-lbl">' + i18nText('取消') + '</span></button>';
      mask.appendChild(menu);
      document.body.appendChild(mask);
      const r = anchorEl && anchorEl.getBoundingClientRect
        ? anchorEl.getBoundingClientRect()
        : { left: window.innerWidth / 2 - 90, right: window.innerWidth / 2 + 90, bottom: window.innerHeight / 2, top: window.innerHeight / 2 };
      const mw = 196;
      const left = Math.max(12, Math.min(window.innerWidth - mw - 12, Math.round((r.left + r.right) / 2 - mw / 2)));
      const below = r.bottom + 8 + 130 < window.innerHeight;
      menu.style.left = left + 'px';
      menu.style.right = 'auto';
      menu.style.width = mw + 'px';
      if (below) menu.style.top = Math.round(r.bottom + 6) + 'px';
      else menu.style.top = Math.max(12, Math.round(r.top - 126)) + 'px';
      mask.addEventListener('click', e => {
        e.stopPropagation();
        if (e.target === mask) { this.closePopMenu(); return; }
        const btn = e.target.closest('button[data-pop]');
        if (!btn) return;
        this.closePopMenu();
        if (btn.dataset.pop === 'ok' && typeof onConfirm === 'function') onConfirm();
      });
    },

    /* 内置主题色迷你日历 HTML（替代系统默认日历弹窗） */
    renderMemoCal(year, month, selectedYmd) {
      const todayYmd = D.ymd(new Date());
      const first = new Date(year, month, 1);
      const offset = (first.getDay() + 6) % 7; /* 周一为 0 */
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const heads = ['一', '二', '三', '四', '五', '六', '日'].map(d => '<span>' + d + '</span>').join('');
      let cells = '';
      for (let i = 0; i < offset; i++) cells += '<i class="mc-blank"></i>';
      for (let day = 1; day <= daysInMonth; day++) {
        const ymd = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
        const cls = 'mc-day' + (ymd === selectedYmd ? ' is-sel' : '') + (ymd === todayYmd ? ' is-today' : '');
        cells += '<button type="button" class="' + cls + '" data-act="memo-cal-pick" data-ymd="' + ymd + '">' + day + '</button>';
      }
      return '<div class="mc-head">' +
        '<button type="button" class="mc-nav" data-act="memo-cal-nav" data-delta="-1" aria-label="上月">‹</button>' +
        '<b>' + year + ' 年 ' + (month + 1) + ' 月</b>' +
        '<button type="button" class="mc-nav" data-act="memo-cal-nav" data-delta="1" aria-label="下月">›</button>' +
      '</div>' +
      '<div class="mc-week">' + heads + '</div>' +
      '<div class="mc-grid">' + cells + '</div>';
    },

    memoEditModal(modal) {
      const isEdit = !!(modal && modal.id);
      const isTask = !!(modal && modal.kind === 'task');
      const course = isTask ? S.course(modal.id) : null;
      const item = isEdit
        ? (isTask
            ? (course && Array.isArray(course.tasks) ? course.tasks.find(x => x.id === modal.tid) : null)
            : (Array.isArray(S.memos) ? S.memos : []).find(x => x.id === modal.id))
        : null;
      const text = item ? (item.text || '') : '';
      const note = item ? (item.note || '') : '';
      const due = item ? (item.due || '') : '';
      const dueTime = item ? (item.dueTime || '') : '';
      const pri = item ? (Number(item.priority) || 0) : 0;
      const pinned = !!(item && item.pinned);
      const priBtn = (lv, label) =>
        '<button type="button" class="' + (pri === lv ? 'is-active' : '') + '" data-act="memo-pri-pick" data-pri="' + lv + '">' + i18nText(label) + '</button>';
      const now = new Date();
      const hmMatch = /^(\d{1,2}):(\d{2})$/.exec(dueTime);
      const wh = hmMatch ? Math.min(23, Math.max(0, Number(hmMatch[1]))) : now.getHours();
      const wm = hmMatch ? Math.min(59, Math.max(0, Number(hmMatch[2]))) : now.getMinutes();
      const calBase = due ? (D.parseYMD(due) || now) : now;
      const calY = calBase.getFullYear(), calM = calBase.getMonth();
      const hours = Array.from({ length: 24 }, (_, i) => i);
      const mins = Array.from({ length: 60 }, (_, i) => i);
      const wheel = (key, list, sel, label) =>
        '<div class="wheel" data-wheel="' + key + '" data-value="' + sel + '">' +
        '<label>' + label + '</label>' +
        '<div class="wheel-scroll"><div class="wheel-list">' +
        list.map(v => '<div class="wheel-item' + (v === sel ? ' is-sel' : '') + '" data-v="' + v + '">' +
          String(v).padStart(2, '0') + '</div>').join('') +
        '</div></div></div>';
      const timeOpen = !!dueTime;
      const dateOpen = !!due;
      return this.overlayWrap(
        '<div class="modal is-narrow memo-edit-modal">' +
          '<div class="modal-head"><div><h2>' + i18nText(isEdit ? '编辑提醒' : '新建提醒') + '</h2>' +
          (course ? '<p data-no-i18n>' + esc(course.name) + '</p>' : '') +
          '</div><button type="button" class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body"><div class="form">' +
            '<div class="field"><label>标题</label><input class="input" id="me-text" maxlength="120" value="' + esc(text) + '" placeholder="例如：交高数作业、拿快递"></div>' +
            '<div class="field"><label>内容</label><textarea class="textarea memo-note-input" id="me-note" maxlength="500" placeholder="可选：补充说明、要求或地点…">' + esc(note) + '</textarea></div>' +
            '<div class="field"><label>重要等级</label><div class="seg me-pri-seg" id="me-pri-seg" data-pri="' + pri + '">' +
              priBtn(0, '普通') + priBtn(1, '重要') + priBtn(2, '紧急') +
            '</div></div>' +
            '<div class="field"><label>提醒日期</label>' +
              '<input type="hidden" id="me-due" value="' + esc(due) + '">' +
              '<div class="me-time-toggle-row">' +
                '<button type="button" class="btn btn-sm' + (dateOpen ? ' is-time-on' : '') + '" id="me-date-btn" data-act="memo-date-toggle">' +
                  ICON.calendar + ' <span id="me-date-lbl">' + (dateOpen ? esc(due) : i18nText('点此选择日期')) + '</span>' +
                '</button>' +
                '<button type="button" class="btn btn-sm btn-ghost" id="me-date-clear" data-act="memo-date-clear"' + (dateOpen ? '' : ' hidden') + '>' + i18nText('清除') + '</button>' +
              '</div>' +
              '<div class="memo-cal-box" id="me-cal-box" data-y="' + calY + '" data-m="' + calM + '"' + (dateOpen ? '' : ' hidden') + '>' +
                this.renderMemoCal(calY, calM, due) +
              '</div>' +
            '</div>' +
            '<div class="field"><label>提醒时间</label>' +
              '<div class="me-time-toggle-row">' +
                '<button type="button" class="btn btn-sm' + (timeOpen ? ' is-time-on' : '') + '" id="me-time-btn" data-act="memo-time-toggle" data-enabled="' + (timeOpen ? '1' : '0') + '">' +
                  ICON.clock + ' <span id="me-time-lbl">' + (timeOpen ? esc(dueTime) : i18nText('点此设置提醒时间')) + '</span>' +
                '</button>' +
                '<button type="button" class="btn btn-sm btn-ghost" id="me-time-clear" data-act="memo-time-clear"' + (timeOpen ? '' : ' hidden') + '>' + i18nText('清除') + '</button>' +
              '</div>' +
              '<div class="me-time-wheel-box" id="me-time-wheel-box"' + (timeOpen ? '' : ' hidden') + '>' +
                '<div class="wheel-row">' + wheel('mh', hours, wh, '时') + wheel('mm', mins, wm, '分') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="memo-pin-row">' +
              '<button type="button" class="memo-pin-star' + (pinned ? ' is-pin' : '') + '" id="me-pin-btn" data-act="memo-pin-pick" data-pinned="' + (pinned ? '1' : '0') + '" aria-label="置顶">' + (pinned ? '★' : '☆') + '</button>' +
              '<span data-act="memo-pin-pick">' + i18nText('置顶这条提醒') + '</span>' +
            '</div>' +
          '</div></div>' +
          '<div class="modal-foot">' +
            '<span style="flex:1"></span>' +
            '<button type="button" class="btn btn-ghost" data-act="close">取消</button>' +
            '<button type="button" class="btn btn-primary" data-act="save-memo" data-kind="' + (isTask ? 'task' : 'memo') + '" data-id="' + esc(modal.id || '') + '" data-tid="' + esc(modal.tid || '') + '">保存</button>' +
          '</div>' +
        '</div>'
      );
    },

  });
})(window);
