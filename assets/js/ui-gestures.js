/* ============================================================================
 * ui-gestures.js — 临时调整、事件绑定与手势（滑动 / 长按 / 拖动，由 ui.js 拆出）
 * 依赖 ui.js 暴露的 global.SakuraUIKit（共享辅助与 UI 主对象），通过 Object.assign 挂回 SakuraUI。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const K = global.SakuraUIKit;
  const {
    D, S, $, $$, esc, applyThemeBoost, ICON, currentWeek, i18nText, download, openLink
  } = K;

  Object.assign(K.UI, {
    /* ------------------------- 临时调整这一次 ------------------------- */

    upcomingForCourse(course, sem, limit) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const list = [];
      (course.sessions || []).forEach(session => {
        (session.weeks || []).forEach(w => {
          if (w < 1 || w > sem.totalWeeks) return;
          const date = D.dateOfWeek(sem, w, session.day);
          if (date < today) return;
          list.push({ session, week: w, date, dateStr: D.ymd(date) });
        });
      });
      list.sort((a, b) => a.date - b.date || a.session.start - b.session.start);
      return list.slice(0, limit || 8);
    },

    buildOverrideDraft(course, occ, sem) {
      const ov = S.overrideFor(occ.session.id, occ.dateStr);
      const span = D.sessionSpan(sem.sections, occ.session);
      return {
        courseId: course.id,
        sessionId: occ.session.id,
        date: occ.dateStr,
        kind: ov ? ov.kind : 'normal',
        start: ov && ov.kind === 'move' ? ov.start : (span.start || '08:00'),
        end: ov && ov.kind === 'move' ? ov.end : (span.end || '08:45'),
        location: ov && ov.location ? ov.location : (occ.session.location || course.location || ''),
        note: ov && ov.note ? ov.note : ''
      };
    },

    openOverride(courseId) {
      if (!this.feat('tempOverride')) return;
      const course = S.course(courseId);
      if (!course) return;
      const sem = S.schedule(course.scheduleId) || S.activeSchedule();
      const occs = this.upcomingForCourse(course, sem, 8);
      this.state.overrideOccurrences = occs;
      this.state.overrideCourseId = course.id;
      this.state.overrideDraft = occs.length ? this.buildOverrideDraft(course, occs[0], sem) : null;
      this.state.modal = { type: 'override' };
      this.renderModal();
    },

    overrideModal() {
      const d = this.state.overrideDraft;
      const cid = (d && d.courseId) || this.state.overrideCourseId;
      const course = cid ? S.course(cid) : null;
      const sem = S.activeSchedule();
      if (!course) return '';
      const occs = this.state.overrideOccurrences || [];
      const existing = d ? S.overrideFor(d.sessionId, d.date) : null;
      const options = occs.map(o => {
        const dt = o.date;
        const t = D.sessionSpan(sem.sections, o.session);
        const label = (dt.getMonth() + 1) + '/' + dt.getDate() + ' ' + D.WEEKDAYS[D.weekdayOf(dt) - 1] +
          ' · 原定 ' + (t.start || '') + '–' + (t.end || '');
        return '<option value="' + o.session.id + '|' + o.dateStr + '"' +
          (d && o.session.id === d.sessionId && o.dateStr === d.date ? ' selected' : '') + '>' + label + '</option>';
      }).join('');

      const moveFields = d && d.kind === 'move'
        ? '<div class="form-row"><div class="field"><label>开始</label><input class="input" type="time" data-of="start" value="' + esc(d.start) + '"></div>' +
          '<div class="field"><label>结束</label><input class="input" type="time" data-of="end" value="' + esc(d.end) + '"></div></div>' +
          '<div class="field"><label>临时地点</label><input class="input" data-of="location" value="' + esc(d.location) + '" placeholder="换教室就写这里" maxlength="30"></div>'
        : '';

      const singleFormBody = d
        ? '<div class="field"><label>哪一次</label><select class="select" data-of="occurrence">' + options + '</select></div>' +
          '<div class="field"><label>怎么处理</label><div class="seg">' +
            '<button type="button" class="' + (d.kind === 'normal' ? 'is-active' : '') + '" data-act="ovr-kind" data-kind="normal">照常</button>' +
            '<button type="button" class="' + (d.kind === 'move' ? 'is-active' : '') + '" data-act="ovr-kind" data-kind="move">改时间地点</button>' +
            '<button type="button" class="' + (d.kind === 'cancel' ? 'is-active' : '') + '" data-act="ovr-kind" data-kind="cancel">取消本次</button>' +
          '</div></div>' +
          moveFields +
          '<div class="field"><label>一句话说明</label><input class="input" data-of="note" value="' + esc(d.note) + '" placeholder="例如：调课、实验室占用、老师请假" maxlength="40"></div>'
        : '<p class="ovr-empty">' + i18nText('这门课剩下的周次都已经过去了，仍可在下方整门课快捷调整。') + '</p>';

      const sessions = course.sessions || [];
      const stoppedWeeks = sessions.map(s => Number(s.stoppedFrom) || 0).filter(w => w > 0);
      const stoppedFrom = stoppedWeeks.length ? Math.min.apply(null, stoppedWeeks) : 0;
      const rawWeek = this.state.view === 'today' ? currentWeek(sem) : (Number(this.state.week) || currentWeek(sem));
      const curWeek = Math.max(1, Math.min(sem.totalWeeks || 18, rawWeek));
      const stopOpen = !!(this.state.modal && this.state.modal.stopOpen);
      const stopPanel = stopOpen
        ? '<div class="ds-stop-panel">' +
            '<div class="ds-stop-title">' + i18nText('从第 ' + curWeek + ' 周起停掉往后这节课') + '</div>' +
            '<div class="ds-stop-opts">' +
              '<button type="button" class="btn btn-sm" data-act="stop-course" data-id="' + course.id + '" data-mode="dim">' + i18nText('虚化保留') + '</button>' +
              '<button type="button" class="btn btn-sm btn-danger" data-act="stop-course" data-id="' + course.id + '" data-mode="delete">' + i18nText('直接删掉') + '</button>' +
            '</div>' +
          '</div>'
        : '';
      const quickWrap = this.feat('editCourse')
        ? '<div class="ovr-quick-wrap">' +
            '<div class="ovr-quick-label">' + i18nText('整门课快捷调整') + '</div>' +
            '<div class="ds-quick-bar ovr-quick-bar">' +
              '<button type="button" class="ds-quick-btn" data-act="shift-course" data-id="' + course.id + '" data-delta="-1">提前一周</button>' +
              '<button type="button" class="ds-quick-btn" data-act="shift-course" data-id="' + course.id + '" data-delta="1">推后一周</button>' +
              (stoppedFrom > 0
                ? '<button type="button" class="ds-quick-btn is-accent" data-act="resume-course" data-id="' + course.id + '">恢复上课</button>'
                : '<button type="button" class="ds-quick-btn' + (stopOpen ? ' is-on' : '') + '" data-act="toggle-stop-panel" data-id="' + course.id + '">此后停课</button>') +
            '</div>' +
            stopPanel +
          '</div>'
        : '';

      return this.overlayWrap(
        '<form class="modal is-narrow" data-form="override">' +
          '<div class="modal-head"><div><h2>只改这一次</h2><p>' + esc(course.name) + ' · 不影响其他周次</p></div>' +
          '<button type="button" class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body"><div class="form">' +
            singleFormBody +
            quickWrap +
          '</div></div>' +
          '<div class="modal-foot">' +
            (existing ? '<button type="button" class="btn btn-sm btn-danger" data-act="del-override" data-id="' + existing.id + '">删除这次调整</button>' : '') +
            '<span style="flex:1"></span><button type="button" class="btn btn-ghost" data-act="close">' + (d ? '取消' : '关闭') + '</button>' +
            (d ? '<button type="submit" class="btn btn-primary">保存</button>' : '') + '</div>' +
        '</form>'
      );
    },

    weekModal() {
      const sem = S.activeSchedule();
      const style = sem.style || {};
      const wf = Math.max(1, Math.min(sem.totalWeeks, Number(style.weekFrom) || 1));
      const wt = Math.max(wf, Math.min(sem.totalWeeks, Number(style.weekTo) || sem.totalWeeks));
      const cur = currentWeek(sem);
      const cells = Array.from({ length: wt - wf + 1 }, (_, i) => wf + i).map(n =>
        '<button class="week-cell' + (n === this.state.week ? ' is-active' : '') + (n === cur ? ' is-current' : '') + '" data-act="goto-week" data-week="' + n + '">第 ' + n + ' 周</button>'
      ).join('');
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="modal-head"><div><h2>跳到哪一周</h2><p>本学期一共 ' + sem.totalWeeks + ' 周，现在第 ' + cur + ' 周；当前显示第 ' + wf + '–' + wt + ' 周。</p></div>' +
          '<button class="close" data-act="close">' + ICON.x + '</button></div>' +
          '<div class="modal-body"><div class="week-grid">' + cells + '</div></div>' +
        '</div>'
      );
    },

    schoolModal() {
      const Ss = global.SakuraSchools;
      if (!Ss) return '';
      const st = this.state.schools || { q: '', province: '' };
      const provChips = ['全部'].concat(Ss.provinces()).map(p => {
        const val = p === '全部' ? '' : p;
        const on = st.province === val;
        return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" data-act="school-province" data-province="' + esc(val) + '">' + esc(p) + '</button>';
      }).join('');
      const hotCount = Ss.hot ? Ss.hot().length : 0;
      const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
      const azBar = !String(st.q || '').trim()
        ? '<div class="school-az-bar" id="school-az-bar" aria-label="字母索引">' +
          letters.map(l => '<button type="button" data-act="school-jump-az" data-az="' + l + '">' + l + '</button>').join('') +
          '</div>'
        : '';
      return this.overlayWrap(
        '<div class="modal school-modal is-fullscreen">' +
          '<div class="modal-head"><div><h2>选择学校</h2><p>已收录 ' + hotCount + ' 所高校教务直连地址，选中自动填入；其余可查看官网。没找到？手动输入教务处地址。</p></div>' +
          '<button class="close" data-act="close">' + ICON.x + '</button></div>' +
          '<div class="modal-body school-body-full">' +
            '<div class="school-top-bar">' +
              '<div class="search-box">' + ICON.search +
              '<input id="school-q" placeholder="搜学校名、省份或拼音首字母…" value="' + esc(st.q) + '" autocomplete="off"></div>' +
              '<div class="school-prov">' + provChips + '</div>' +
            '</div>' +
            '<div class="school-list-wrap">' +
              '<div class="result-list school-list" id="school-list">' + this._schoolList() + '</div>' +
              azBar +
            '</div>' +
          '</div>' +
        '</div>', 'fullscreen'
      );
    },

    _schoolItemHtml(s, Ss) {
      const edu = s.edu;
      const sub = '<span class="school-item-sub" data-no-i18n>' + esc(s.province + ' · ' + s.city) + '</span>';
      const name = '<b data-no-i18n>' + esc(s.name) + '</b>';
      const arrow = '<em class="school-arrow">' + ICON.right + '</em>';
      if (edu && edu.url) {
        const tag = '<span class="school-tag is-ok">' + esc(Ss.protocolName(edu.protocol)) + '</span>';
        return '<button type="button" class="school-item" data-act="pick-school" data-id="' + esc(s.id) + '">' +
          '<div class="school-item-main">' + name + sub + '</div>' +
          '<div class="school-item-side">' + tag + arrow + '</div></button>';
      }
      if (edu && edu.protocol) {
        const tag = '<span class="school-tag">' + esc(Ss.protocolName(edu.protocol)) + ' · 待填地址</span>';
        return '<button type="button" class="school-item" data-act="pick-school" data-id="' + esc(s.id) + '">' +
          '<div class="school-item-main">' + name + sub + '</div>' +
          '<div class="school-item-side">' + tag + arrow + '</div></button>';
      }
      if (s.website) {
        const tag = '<span class="school-tag is-web">官网</span>';
        return '<a class="school-item" href="' + esc(s.website) + '" target="_blank" rel="noopener">' +
          '<div class="school-item-main">' + name + sub + '</div>' +
          '<div class="school-item-side">' + tag + arrow + '</div></a>';
      }
      const tag = '<span class="school-tag">官网待补充</span>';
      return '<button type="button" class="school-item" data-act="pick-school" data-id="' + esc(s.id) + '">' +
        '<div class="school-item-main">' + name + sub + '</div>' +
        '<div class="school-item-side">' + tag + arrow + '</div></button>';
    },

    _schoolList() {
      const Ss = global.SakuraSchools;
      if (!Ss) return '';
      const st = this.state.schools || { q: '', province: '' };
      const q = String(st.q || '').trim().toLowerCase();
      const rawList = Ss.search(st.q, st.province);
      if (!rawList.length) return '<div class="search-empty">没找到匹配的学校，试试简称或拼音首字母。</div>';
      /* 搜索态：相关度置顶（名称精确/前缀/包含 > 拼音前缀 > 直连地址） */
      if (q) {
        const score = s => {
          const nm = String(s.name || '').toLowerCase();
          const py = String(s.py || '').toLowerCase();
          let sc = 0;
          if (nm === q) sc += 100;
          else if (nm.indexOf(q) === 0) sc += 60;
          else if (nm.indexOf(q) >= 0) sc += 40;
          if (py.indexOf(q) === 0) sc += 25;
          if (s.edu && s.edu.url) sc += 10;
          return sc;
        };
        const sorted = rawList.slice().sort((a, b) => score(b) - score(a) || String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hans-CN'));
        return sorted.slice(0, 120).map(s => this._schoolItemHtml(s, Ss)).join('');
      }
      /* 默认态：按拼音首字母 A–Z 分组，组内按学校名排序 */
      const groups = new Map();
      rawList.forEach(s => {
        const ch = String(s.py || '').trim().charAt(0).toUpperCase();
        const k = /^[A-Z]$/.test(ch) ? ch : '#';
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(s);
      });
      const keys = [...groups.keys()].sort((a, b) => (a === '#' ? 1 : (b === '#' ? -1 : a.localeCompare(b))));
      return keys.map(k => {
        const items = groups.get(k).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hans-CN'));
        return '<div class="school-az-group" data-az="' + k + '">' +
          items.map(s => this._schoolItemHtml(s, Ss)).join('') +
        '</div>';
      }).join('');
    },

    _schoolJumpAz(letter) {
      const list = $('#school-list');
      const grp = list ? list.querySelector('.school-az-group[data-az="' + letter + '"]') : null;
      if (!grp || !list) return;
      list.scrollTo({ top: Math.max(0, grp.offsetTop - list.offsetTop), behavior: 'auto' });
      $$('#school-az-bar button').forEach(b => b.classList.toggle('is-on', b.dataset.az === letter));
      this._schoolAzBubble(letter);
    },

    _schoolAzBubble(letter) {
      let bubble = $('#school-az-bubble');
      if (!bubble) {
        bubble = document.createElement('div');
        bubble.id = 'school-az-bubble';
        bubble.className = 'school-az-bubble';
        document.body.appendChild(bubble);
      }
      bubble.textContent = letter;
      bubble.classList.add('is-show');
      clearTimeout(this._schoolAzBubbleTimer);
      this._schoolAzBubbleTimer = setTimeout(() => bubble.classList.remove('is-show'), 650);
    },

    _schoolAzFromTouch(e) {
      const bar = $('#school-az-bar');
      if (!bar || !e.touches || !e.touches.length) return;
      const rect = bar.getBoundingClientRect();
      const btns = bar.querySelectorAll('button');
      if (!btns.length) return;
      const y = e.touches[0].clientY - rect.top;
      const h = rect.height / btns.length;
      const i = Math.max(0, Math.min(btns.length - 1, Math.floor(y / h)));
      this._schoolJumpAz(btns[i].getAttribute('data-az'));
    },

    /* 图片识别需要视觉模型：未配置 AI 时不再硬拦，改成友好引导（去配置 / 改用文件导入） */
    imageAIGuideModal() {
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="modal-head"><div><b>识别图片需要 AI 视觉模型</b><span>图片识别要把图交给能「看」图的大模型，需要先配一个 API Key（只存这台设备，不经过服务器）。</span></div>' +
          '<button class="close" data-act="close">' + ICON.x + '</button></div>' +
          '<div class="modal-body">' +
            '<div class="guide-row">' +
              '<div><b>① 去配置 AI 助手</b><span>在「个人 → AI 助手」填一个视觉模型的 Key（如 gpt-4o-mini / qwen-vl-plus / glm-4v），一次配置长期用。</span></div>' +
              '<button class="btn btn-sm btn-primary" data-act="image-ai-config">去配置</button>' +
            '</div>' +
            '<div class="guide-row">' +
              '<div><b>② 改用文件导入（不需要 AI）</b><span>PDF / Word / Excel / 文本的「智能识别」无需配置，直接把课表文件拖进来就能导入。</span></div>' +
            '</div>' +
            '<div class="guide-row">' +
              '<div><b>③ 离线图片识别（不用配置 AI）</b><span>安卓版已支持本机离线识别，其他平台正在研发中，暂时先配置 AI 或用文件导入。</span></div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    },

    /* 分享码二维码：把当前分享码生成二维码，供对方扫码复制 */
    shareQrModal() {
      let svg = '';
      let tooLong = false;
      const text = this.state.transfer.code || '';
      if (text) {
        try {
          const qr = window.qrcode(0, 'M');
          qr.addData(text);
          qr.make();
          svg = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
        } catch (e) {
          tooLong = true;
        }
      }
      const body = tooLong
        ? '<p class="flow-hint">这段分享码比较长，二维码放不下，请用下面的「复制」通过文字发送。</p>'
        : (svg ? '<div class="qr-box">' + svg + '</div><p class="flow-hint">让对方用手机相机 / 微信扫一扫，复制内容后到「分享码 → 导入这段码」粘贴即可。</p>'
               : '<p class="flow-hint">先点「生成我的」生成一段分享码，再来生成二维码。</p>');
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="modal-head"><div><b>分享码二维码</b><span>扫码复制分享码，对方粘贴导入即可，不用打字。</span></div>' +
          '<button class="close" data-act="close">' + ICON.x + '</button></div>' +
          '<div class="modal-body">' + body +
            '<div class="modal-foot" style="padding:0;margin-top:14px"><button class="btn btn-sm" data-act="copy-share">复制分享码</button>' +
            '<button class="btn btn-sm btn-primary" data-act="close">完成</button></div>' +
          '</div>' +
        '</div>'
      );
    },

    searchModal() {
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="search-box">' + ICON.search +
          '<input id="search-input" placeholder="搜课程、老师、教室…" value="' + esc(this.state.search) + '" autocomplete="off">' +
          '<button class="close" data-act="close">' + ICON.x + '</button></div>' +
          '<div class="result-list" id="search-results">' + this.searchResults(this.state.search) + '</div>' +
        '</div>'
      );
    },

    searchResults(query) {
      const sem = S.activeSchedule();
      const q = String(query || '').trim().toLowerCase();
      const courses = S.coursesOf(sem.id);
      const hits = courses.filter(c => {
        if (!q) return true;
        return [c.name, c.teacher, c.location, c.note].concat(
          c.sessions.map(s => s.location + ' ' + s.teacher)
        ).join(' ').toLowerCase().indexOf(q) >= 0;
      }).slice(0, 30);
      if (!hits.length) return '<div class="search-empty">没找到。换个词试试，或者直接新建。</div>';
      return hits.map(c => {
        const first = c.sessions[0];
        /* 整段在 data-no-i18n 里，先把节次/星期翻好再和教室、老师拼起来 */
        const when = first ? i18nText(D.WEEKDAYS[first.day - 1] + ' · 第 ' + first.start + '–' + first.end + ' 节') : '';
        return '<button class="result-item" data-act="goto-course" data-id="' + c.id + '">' +
          '<i style="--c:' + this.paintColor(c.color) + '"></i>' +
          '<div><b data-no-i18n>' + esc(c.name) + '</b><span data-no-i18n>' + esc([when, c.location || (first && first.location), c.teacher].filter(Boolean).join(' · ')) + '</span></div>' +
          '<em>' + c.sessions.length + ' 段</em></button>';
      }).join('');
    },

    scheduleModal() {
      const active = S.activeSchedule();
      const rows = S.schedules.map(s => {
        const n = S.coursesOf(s.id).length;
        return '<div class="sheet-item' + (s.id === active.id ? ' is-active' : '') + '">' +
          '<button type="button" class="sheet-main" data-act="activate-schedule" data-id="' + s.id + '">' +
            '<i class="dot" style="--c:var(--accent)"></i>' +
            '<div><b data-no-i18n>' + esc(s.name) + '</b><br><span>' + n + ' 门课 · 第 ' + Math.max(1, currentWeek(s)) + ' 周</span></div>' +
            (s.id === active.id ? '<span class="sheet-check">' + ICON.check + '</span>' : '') +
          '</button>' +
          '<button type="button" class="sheet-del" data-act="ask-del-schedule" data-id="' + s.id + '" aria-label="删除课表" title="删除课表">' + ICON.trash + '</button>' +
        '</div>';
      }).join('');
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="modal-head"><div><h2>我的课表</h2><p>各自独立，互不影响。</p></div>' +
          '<button class="close" data-act="close">' + ICON.x + '</button></div>' +
          '<div class="modal-body"><div class="sheet-list">' + rows + '</div>' +
          '<button class="btn btn-block" data-act="open-schedule-new" style="margin-top:12px">' + ICON.plus + ' 新建一张课表</button>' +
          (S.schedules.length >= 2 ? '<button class="btn btn-block btn-soft" data-act="open-compare" style="margin-top:8px">双人空课对比</button>' : '') +
          '</div>' +
        '</div>'
      );
    },

    /* 双人空课对比：选两张课表与周次，高亮共同空课时间段 */
    compareModal() {
      const list = S.schedules || [];
      if (list.length < 2) return '';
      const active = S.activeSchedule();
      const cmp = this.state.compare || (this.state.compare = {
        a: active.id,
        b: (list.find(x => x.id !== active.id) || list[0]).id,
        week: currentWeek(active)
      });
      const semA = S.schedule(cmp.a) || list[0];
      let semB = S.schedule(cmp.b);
      if (!semB || (semB.id === semA.id && cmp.b !== cmp.a)) {
        semB = list.find(x => x.id !== semA.id) || list[0];
        cmp.b = semB.id;
      }
      const maxW = Math.max(semA.totalWeeks || 18, semB.totalWeeks || 18);
      const week = Math.max(1, Math.min(maxW, Number(cmp.week) || 1));
      const maxSec = Math.max((semA.sections || []).length || 10, (semB.sections || []).length || 10, 8);
      const occA = D.weekOccurrences(semA, S.coursesOf(semA.id), week, S.overridesOf(semA.id), { includeAll: false }).list || [];
      const occB = D.weekOccurrences(semB, S.coursesOf(semB.id), week, S.overridesOf(semB.id), { includeAll: false }).list || [];
      const busyA = new Set();
      const busyB = new Set();
      occA.forEach(b => {
        if (b.dim || b.stopped) return;
        for (let s = Math.max(1, b.session.start); s <= Math.min(maxSec, b.session.end); s++) busyA.add(b.day + ':' + s);
      });
      occB.forEach(b => {
        if (b.dim || b.stopped) return;
        for (let s = Math.max(1, b.session.start); s <= Math.min(maxSec, b.session.end); s++) busyB.add(b.day + ':' + s);
      });
      let freeCount = 0;
      const head = '<div class="cmp-cell is-head"></div>' +
        ['一', '二', '三', '四', '五', '六', '日'].map(d => '<div class="cmp-cell is-head">' + d + '</div>').join('');
      let grid = head;
      for (let sec = 1; sec <= maxSec; sec++) {
        grid += '<div class="cmp-cell is-sec">' + sec + '</div>';
        for (let day = 1; day <= 7; day++) {
          const k = day + ':' + sec;
          const a = busyA.has(k), b = busyB.has(k);
          if (!a && !b) freeCount++;
          const cls = (!a && !b) ? 'is-free' : (a && b ? 'is-both' : (a ? 'is-a' : 'is-b'));
          const label = (!a && !b) ? '空' : (a && b ? '满' : (a ? 'A' : 'B'));
          grid += '<div class="cmp-cell ' + cls + '">' + label + '</div>';
        }
      }
      const opts = (selId) => list.map(s => '<option value="' + esc(s.id) + '"' + (s.id === selId ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');
      const weekOpts = Array.from({ length: maxW }, (_, i) => i + 1)
        .map(w => '<option value="' + w + '"' + (w === week ? ' selected' : '') + '>第 ' + w + ' 周</option>').join('');
      return this.overlayWrap(
        '<div class="modal compare-modal">' +
          '<div class="modal-head"><div><h2>双人空课对比</h2><p>第 ' + week + ' 周共同空课 <b>' + freeCount + '</b> 节</p></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body">' +
            '<div class="cmp-pickers">' +
              '<label>课表 A<select class="select" data-cmp="a">' + opts(semA.id) + '</select></label>' +
              '<label>课表 B<select class="select" data-cmp="b">' + opts(semB.id) + '</select></label>' +
              '<label>周次<select class="select" data-cmp="week">' + weekOpts + '</select></label>' +
            '</div>' +
            '<div class="cmp-legend">' +
              '<span><i class="is-free"></i>共同空课</span>' +
              '<span><i class="is-a"></i>A 有课</span>' +
              '<span><i class="is-b"></i>B 有课</span>' +
              '<span><i class="is-both"></i>都有课</span>' +
            '</div>' +
            '<div class="cmp-grid">' + grid + '</div>' +
          '</div>' +
          '<div class="modal-foot"><button class="btn btn-primary" data-act="close">完成</button></div>' +
        '</div>'
      );
    },

    /* 删除课表确认：确认才删，取消回到课表列表 */
    scheduleDeleteModal() {
      const m = this.state.modal || {};
      const s = S.schedule(m.id);
      if (!s) return '';
      const n = S.coursesOf(s.id).length;
      return this.overlayWrap(
        '<div class="modal is-narrow confirm-del-schedule">' +
          '<div class="modal-head"><div><h2>删除课表？</h2><p>这张课表下的课程和临时调整会一起删除，无法恢复。</p></div></div>' +
          '<div class="modal-body">' +
            '<div class="del-sched-card"><i class="dot" style="--c:var(--accent)"></i>' +
              '<div><b data-no-i18n>' + esc(s.name) + '</b><span>' + n + ' 门课 · 第 ' + Math.max(1, currentWeek(s)) + ' 周</span></div></div>' +
          '</div>' +
          '<div class="modal-foot"><button class="btn btn-ghost" data-act="cancel-del-schedule">取消</button>' +
          '<button class="btn btn-danger" data-act="confirm-del-schedule" data-id="' + s.id + '">' + ICON.trash + ' 删除课表</button></div>' +
        '</div>'
      );
    },

    scheduleNewModal() {
      const today = new Date();
      const monday = D.mondayOf(today);
      return this.overlayWrap(
        '<form class="modal is-narrow" data-form="schedule">' +
          '<div class="modal-head"><div><h2>新建课表</h2><p>可以只建空的，也可以把现在这张复制过去。</p></div>' +
          '<button type="button" class="close" data-act="close">' + ICON.x + '</button></div>' +
          '<div class="modal-body"><div class="form">' +
            '<div class="field"><label>名称</label><input class="input" data-nf="name" value="新课表" maxlength="30"></div>' +
            '<div class="form-row">' +
              '<div class="field"><label>开学日期</label><input class="input" type="date" data-nf="startDate" value="' + D.ymd(monday) + '">' +
              '<span class="field-hint">填开始上课那天（第 1 周周一），不是报到日</span></div>' +
              '<div class="field"><label>总周数</label><select class="select" data-nf="totalWeeks">' +
              Array.from({ length: 26 }, (_, i) => i + 5).map(n => '<option value="' + n + '"' + (n === 18 ? ' selected' : '') + '>' + n + ' 周</option>').join('') +
              '</select></div>' +
            '</div>' +
            '<label style="display:flex;gap:9px;align-items:flex-start;font-size:11.5px;color:var(--ink-2);line-height:1.6">' +
              '<input type="checkbox" data-nf="copy" style="margin-top:2px"> 复制当前课表的课程与节次时间</label>' +
          '</div></div>' +
          '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-act="close">取消</button>' +
          '<button type="submit" class="btn btn-primary">建立课表</button></div>' +
        '</form>'
      );
    },

    confirmModal() {
      const c = this.state.modal.confirm || {};
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="modal-head"><div><h2>' + esc(c.title || '确认一下') + '</h2><p>' + esc(c.text || '') + '</p></div></div>' +
          '<div class="modal-foot"><button class="btn btn-ghost" data-act="close">再想想</button>' +
          '<button class="btn ' + (c.danger ? 'btn-danger' : 'btn-primary') + '" data-act="confirm-action">' + esc(c.label || '确定') + '</button></div>' +
        '</div>'
      );
    },

    /* 同步上传冲突：另一台设备改过云端，给用户三选一，避免二选一覆盖丢数据 */
    syncConflictModal() {
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="modal-head"><div><h2>云端有新改动</h2>' +
          '<p>另一台设备改过云端备份，直接覆盖会丢一边。</p></div></div>' +
          '<div class="modal-foot" style="flex-direction:column;align-items:stretch;gap:8px">' +
            '<button class="btn btn-primary" data-act="sync-merge-upload">合并后上传（两边都保留）</button>' +
            '<button class="btn" data-act="sync-force-upload">用本机覆盖云端</button>' +
            '<button class="btn btn-ghost" data-act="sync-conflict-download">用云端覆盖本机</button>' +
            '<button class="btn btn-ghost" data-act="close">再想想</button>' +
          '</div>' +
        '</div>'
      );
    },

    /* ----------------------------- 事件绑定 ----------------------------- */

    bind() {
      const self = this;

      document.addEventListener('pointerdown', e => {
        const disc = e.target.closest('#hue-disc');
        if (!disc) return;
        e.preventDefault();
        const rect = disc.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const bumpFollow = !(Number((S.activeSchedule().style || {}).colorFollow) > 0);
        let lastHue = -1;
        const apply = (x, y) => {
          const dx = x - cx, dy = y - cy;
          if (Math.abs(dx) + Math.abs(dy) < 5) return;
          const ang = Math.atan2(dx, -dy) * 180 / Math.PI;
          const hue = Math.round(((ang % 360) + 360) % 360);
          if (hue === lastHue) return;
          lastHue = hue;
          const patch = { colorHue: hue };
          if (bumpFollow) patch.colorFollow = 100;
          disc.style.setProperty('--hue', hue);
          disc.classList.remove('is-off');
          const name = disc.parentElement.querySelector('.hue-name');
          if (name) name.textContent = i18nText('主色 H ' + hue + '°');
          self.repaintBlocks(patch);
          if (bumpFollow) {
            const sl = $('[data-style-range="colorFollow"]');
            if (sl) {
              sl.value = 100;
              const out = sl.parentElement.querySelector('.range-val');
              if (out) out.textContent = '100%';
            }
          }
        };
        apply(e.clientX, e.clientY);
        const move = ev => apply(ev.clientX, ev.clientY);
        const up = () => {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          if (lastHue < 0) return;
          const patch = { colorHue: lastHue };
          if (bumpFollow) patch.colorFollow = 100;
          S.updateStyle(patch);
          self.render(true);
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
      });

      /* 使用系统原生 1:1 滚动与物理惯性（参考微信跟手度），不再用 JS preventDefault 人工限速拦截 */

      /* ---- 课程详情底部抽屉跟手下拉关闭 ---- */
      (function swipeDetailSheet() {
        let sheet = null, y0 = 0, dy = 0, t0 = 0, dragging = false;
        document.addEventListener('touchstart', e => {
          if (e.touches.length !== 1) return;
          const el = e.target.closest && e.target.closest('.detail-sheet');
          if (!el) return;
          const sc = el.querySelector('.ds-scroll');
          if (sc && sc.scrollTop > 2 && !e.target.closest('.ds-handle')) return;
          sheet = el; y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); dragging = false;
        }, { passive: true });
        document.addEventListener('touchmove', e => {
          if (!sheet || e.touches.length !== 1) return;
          const diff = e.touches[0].clientY - y0;
          if (!dragging) {
            if (diff > 10) { dragging = true; sheet.style.transition = 'none'; }
            else if (diff < -10) { sheet = null; return; }
            else return;
          }
          dy = Math.max(0, diff);
          sheet.style.transform = 'translateY(' + dy + 'px)';
        }, { passive: true });
        const finish = () => {
          if (!sheet) return;
          const el = sheet; sheet = null;
          if (!dragging) return;
          const dt = Math.max(1, Date.now() - t0);
          const vel = dy / dt;
          if (dy > 75 || (dy > 32 && vel > 0.45)) {
            el.style.transition = 'transform .18s ease-out';
            el.style.transform = 'translateY(100%)';
            setTimeout(() => self.closeModal(), 160);
          } else {
            el.style.transition = 'transform .22s cubic-bezier(.22,1,.36,1)';
            el.style.transform = 'translateY(0)';
            setTimeout(() => { if (el) { el.style.transition = ''; el.style.transform = ''; } }, 230);
          }
          dragging = false;
        };
        document.addEventListener('touchend', finish, { passive: true });
        document.addEventListener('touchcancel', finish, { passive: true });
      })();

      /* ---- 课表左右滑动切换周数（带衔接动效）---- */
      (function swipeWeek() {
        const d = { id: null, active: false, moved: false, x0: 0, y0: 0, dx: 0, lastX: 0, lastT: 0, vel: 0, track: null, base: 0, w: 1 };
        /* 位移阈值：25% 宽度（最小 48px）；速度阈值：300px/s（快速轻扫也算一次切换） */
        const TH_RATIO = 0.25, TH_MIN = 48, FLICK = 300;
        const bounds = () => {
          const sem = S.activeSchedule();
          const style = sem && sem.style ? sem.style : {};
          const total = Math.max(1, Number(sem && sem.totalWeeks) || 18);
          const wf = Math.max(1, Math.min(total, Number(style.weekFrom) || 1));
          const wt = Math.max(wf, Math.min(total, Number(style.weekTo) || total));
          return { wf, wt };
        };
        const clear = () => {
          d.id = null; d.active = false; d.moved = false; d.track = null;
          document.body.classList.remove('is-board-swiping');
        };

        document.addEventListener('pointerdown', e => {
          if (self.state.view !== 'week') return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (self._draggingBlock) return;
          if (d.id != null) return;                     /* 已有拖动，忽略第二根手指 */
          const sc = e.target.closest('.board-scroll');
          if (!sc) return;
          const track = sc.querySelector('.board-track');
          if (!track) return;
          d.id = e.pointerId;
          d.x0 = e.clientX; d.y0 = e.clientY;
          d.dx = 0; d.vel = 0; d.moved = false; d.active = false;
          d.lastX = e.clientX; d.lastT = performance.now();
          d.track = track;
          d.w = (track.parentElement && track.parentElement.clientWidth) || track.clientWidth || 1;
          const m = getComputedStyle(track).transform.match(/matrix\(([^)]+)\)/);
          d.base = m ? (parseFloat(m[1].split(',')[4]) || 0) : 0;
          if (e.pointerType === 'mouse') e.preventDefault();   /* 鼠标拖动不选中文字 */
        });

        document.addEventListener('pointermove', e => {
          if (e.pointerId !== d.id || !d.track) return;
          if (self._draggingBlock) { clear(); return; }   /* 长按拖动课程块时不切周 */
          const dx = e.clientX - d.x0;
          const dy = e.clientY - d.y0;
          if (!d.active) {
            if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return;   /* 10px + 横向意图 */
            d.active = true;
            d.moved = true;
            d.track.classList.add('is-swiping');
            document.body.classList.add('is-board-swiping');
          }
          const now = performance.now();
          const dt = Math.max(1, now - d.lastT);
          const instant = (e.clientX - d.lastX) / dt * 1000;   /* px/s */
          d.vel = d.vel * 0.7 + instant * 0.3;                 /* 平滑速度 */
          d.lastX = e.clientX; d.lastT = now;
          d.dx = dx;
          const { wf, wt } = bounds();
          const atEdge = (dx > 0 && self.state.week <= wf) || (dx < 0 && self.state.week >= wt);
          const k = atEdge ? 0.35 : 1;                         /* 首/末周边界阻尼 */
          d.track.style.transition = 'none';
          d.track.style.transform = 'translateX(' + (d.base + dx * k) + 'px)';
        });

        const finish = (e, cancelled) => {
          if (e.pointerId !== d.id) return;
          const track = d.track;
          const active = d.active, dx = d.dx, vel = d.vel, base = d.base, w = d.w;
          clear();
          if (!track) return;
          track.classList.remove('is-swiping');
          if (!active) return;                               /* 没真正横滑，交给点击 */
          if (cancelled) {                                   /* Esc / 系统中断 → 回弹 */
            track.style.transition = 'transform 300ms cubic-bezier(.22,.61,.36,1)';
            track.style.transform = 'translateX(' + base + 'px)';
            setTimeout(() => { track.style.transition = ''; }, 320);
            return;
          }
          const { wf, wt } = bounds();
          const atEdge = (dx > 0 && self.state.week <= wf) || (dx < 0 && self.state.week >= wt);
          const threshold = Math.max(TH_MIN, w * TH_RATIO);
          let next = self.state.week;
          let target = base;
          if (!atEdge) {
            const dir = dx < 0 ? 1 : -1;                     /* 左滑 = 下一周 */
            const flick = Math.abs(vel) > FLICK && Math.sign(vel) === Math.sign(dx);
            if (Math.abs(dx) > threshold || flick) {
              next = Math.max(wf, Math.min(wt, self.state.week + dir));
              if (next !== self.state.week) target = base - dir * w;   /* 内容随手指方向继续平移 */
            }
          }
          const willSwitch = next !== self.state.week;
          const dur = willSwitch ? 320 : 380;
          const ease = willSwitch ? 'cubic-bezier(.22,.61,.36,1)' : 'cubic-bezier(.2,0,0,1)';
          track.style.transition = 'transform ' + dur + 'ms ' + ease;
          track.style.transform = 'translateX(' + target + 'px)';
          if (willSwitch) {
            self._swipeJustEnded = Date.now();
            self.state.week = next;                          /* 立即更新周次，连续快滑边界正确 */
            setTimeout(() => { self.settleWeekBoard(); }, dur + 20);   /* 动画结束后无缝归位，不整页重建 */
          } else {
            setTimeout(() => { track.style.transition = ''; }, dur + 20);
          }
        };

        document.addEventListener('pointerup', e => finish(e, false));
        document.addEventListener('pointercancel', e => finish(e, true));
        document.addEventListener('keydown', e => {
          if (e.key === 'Escape' && d.track && d.active) finish({ pointerId: d.id }, true);
        });
      })();

      /* ---- 导入导出页左右滑动切换（顶部三段主题色滑块同步跟随）---- */
      (function swipeTransfer() {
        const ORDER = ['import', 'share'];
        const d = { id: null, active: false, locked: '', x0: 0, y0: 0, dx: 0, lastX: 0, lastT: 0, vel: 0, vp: null, track: null, pill: null, idx: 0, w: 1 };
        const clear = () => {
          if (d.vp && d.id != null) {
            try { if (d.vp.hasPointerCapture && d.vp.hasPointerCapture(d.id)) d.vp.releasePointerCapture(d.id); } catch (e) { /* 忽略 */ }
          }
          d.id = null; d.active = false; d.locked = ''; d.vp = null; d.track = null; d.pill = null;
        };
        const applyIdx = (idx, animate) => {
          const track = $('#tr-swipe-track');
          const pill = $('#tr-tab-pill');
          const btns = $$('#tr-tabs button[data-tab]');
          if (track) {
            track.style.transition = animate ? '' : 'none';
            track.style.transform = 'translateX(-' + (idx * 100) + '%)';
          }
          if (pill) {
            pill.style.transition = animate ? '' : 'none';
            pill.style.transform = 'translateX(' + (idx * 100) + '%)';
          }
          const cur = ORDER[idx] || 'import';
          btns.forEach(b => {
            const on = b.dataset.tab === cur;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
        };
        self._syncTransferTab = applyIdx;

        document.addEventListener('pointerdown', e => {
          if (self.state.view !== 'transfer') return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (e.target.closest('textarea, input, select')) return;
          const vp = e.target.closest('#tr-swipe-viewport');
          if (!vp) return;
          const track = $('#tr-swipe-track');
          if (!track) return;
          clear();
          d.id = e.pointerId;
          d.x0 = e.clientX; d.y0 = e.clientY;
          d.dx = 0; d.vel = 0; d.active = false; d.locked = '';
          d.lastX = e.clientX; d.lastT = performance.now();
          d.vp = vp;
          d.track = track;
          d.pill = $('#tr-tab-pill');
          d.idx = Math.max(0, ORDER.indexOf(self.state.transfer.tab || 'import'));
          d.w = vp.clientWidth || 1;
        });

        document.addEventListener('pointermove', e => {
          if (e.pointerId !== d.id || !d.track || d.locked === 'y') return;
          const dx = e.clientX - d.x0;
          const dy = e.clientY - d.y0;
          if (!d.active) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.15) {
              d.locked = 'y';
              return;
            }
            if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 0.9) return;
            d.active = true;
            d.locked = 'x';
            d.track.style.transition = 'none';
            if (d.pill) d.pill.style.transition = 'none';
            if (d.vp && d.vp.setPointerCapture) {
              try { d.vp.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
            }
          }
          const now = performance.now();
          const dt = Math.max(1, now - d.lastT);
          d.vel = d.vel * 0.7 + ((e.clientX - d.lastX) / dt * 1000) * 0.3;
          d.lastX = e.clientX; d.lastT = now;
          d.dx = dx;
          const atEdge = (dx > 0 && d.idx <= 0) || (dx < 0 && d.idx >= ORDER.length - 1);
          const k = atEdge ? 0.32 : 1;
          const shiftPct = (-d.idx + (dx * k) / d.w) * 100;
          d.track.style.transform = 'translateX(' + shiftPct + '%)';
          if (d.pill) {
            const pillPct = (d.idx - (dx * k) / d.w) * 100;
            d.pill.style.transform = 'translateX(' + pillPct + '%)';
          }
        });

        /* 锁定为横向滑动后阻止垂直滚动抢走手势 */
        document.addEventListener('touchmove', e => {
          if (d.active && d.locked === 'x' && e.cancelable) e.preventDefault();
        }, { passive: false });

        const finish = (e, cancelled) => {
          if (e.pointerId !== d.id) return;
          const active = d.active, dx = d.dx, vel = d.vel, idx = d.idx, w = d.w;
          clear();
          if (!active) return;
          let next = idx;
          const th = Math.max(44, w * 0.2);
          const flick = !cancelled && Math.abs(vel) > 220 && Math.sign(vel) === Math.sign(dx);
          const strongDrag = Math.abs(dx) > Math.max(64, w * 0.35);
          if (!cancelled || strongDrag) {
            if ((dx < -th || (flick && dx < 0)) && idx < ORDER.length - 1) next = idx + 1;
            else if ((dx > th || (flick && dx > 0)) && idx > 0) next = idx - 1;
          }
          if (next !== idx) {
            self.state.transfer.tab = ORDER[next];
            self.tapFeedback('tick');
          }
          applyIdx(next, true);
          self._swipeJustEnded = Date.now();
        };
        document.addEventListener('pointerup', e => finish(e, false));
        document.addEventListener('pointercancel', e => finish(e, true));
      })();

      /* ---- 底部抽屉（课程详情）下拉跟手与顺滑关闭 ---- */
      (function sheetDrag() {
        const s = { id: null, y0: 0, dy: 0, lastY: 0, lastT: 0, vel: 0, active: false, ov: null, sheet: null };
        const clear = () => { s.id = null; s.active = false; s.ov = null; s.sheet = null; };
        document.addEventListener('pointerdown', e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          const ov = e.target.closest('.overlay.is-sheet');
          const sheet = ov ? ov.querySelector('.detail-sheet') : null;
          if (!ov || !sheet || ov.classList.contains('is-closing')) return;
          /* 仅在抽屉把手 / 标题区 / 或内容滚到顶部往下拉时触发 */
          if (e.target.closest('button, input, textarea, select, a, summary')) return;
          const scroll = sheet.querySelector('.ds-scroll');
          const onHandle = !!e.target.closest('.ds-handle, .ds-title');
          if (!onHandle && scroll && scroll.scrollTop > 0) return;
          s.id = e.pointerId;
          s.y0 = e.clientY; s.dy = 0; s.vel = 0; s.active = false;
          s.lastY = e.clientY; s.lastT = performance.now();
          s.ov = ov; s.sheet = sheet;
        });
        document.addEventListener('pointermove', e => {
          if (e.pointerId !== s.id || !s.sheet) return;
          const dy = e.clientY - s.y0;
          if (!s.active) {
            if (dy < 8) return;
            s.active = true;
            s.sheet.style.animation = 'none';
            s.sheet.style.transition = 'none';
            s.ov.style.animation = 'none';
            s.ov.style.transition = 'none';
          }
          const now = performance.now();
          const dt = Math.max(1, now - s.lastT);
          s.vel = s.vel * 0.65 + ((e.clientY - s.lastY) / dt * 1000) * 0.35;
          s.lastY = e.clientY; s.lastT = now;
          const clamped = Math.max(0, dy);
          /* 超过关闭阈值后施加柔和阻尼，拖感更沉稳 */
          const damped = clamped <= 76 ? clamped : 76 + (clamped - 76) * 0.62;
          s.dy = clamped;
          s.sheet.style.transform = 'translateY(' + damped.toFixed(1) + 'px)';
          const fade = Math.max(0.25, 1 - damped / 340);
          s.ov.style.opacity = String(fade);
        });
        const end = (e, cancelled) => {
          if (e.pointerId !== s.id) return;
          const active = s.active, dy = s.dy, vel = s.vel, ov = s.ov, sheet = s.sheet;
          clear();
          if (!active || !sheet || !ov) return;
          if (!cancelled && (dy > 76 || vel > 420)) {
            self.closeModal();
          } else {
            sheet.style.transition = 'transform .26s cubic-bezier(.22, 1, .36, 1)';
            sheet.style.transform = 'translateY(0)';
            ov.style.transition = 'opacity .22s ease';
            ov.style.opacity = '1';
          }
        };
        document.addEventListener('pointerup', e => end(e, false));
        document.addEventListener('pointercancel', e => end(e, true));
      })();

      /* ---- 今日待办长按删除（500ms） ---- */
      (function longPressTodo() {
        let timer = null, x0 = 0, y0 = 0;
        const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
        document.addEventListener('pointerdown', e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          const row = e.target.closest('.today-tasks .tt-row[data-todo-kind]');
          if (!row || e.target.closest('.tt-check, .tt-mini-btn')) return;
          cancel();
          x0 = e.clientX; y0 = e.clientY;
          timer = setTimeout(() => {
            timer = null;
            self.tapFeedback('click');
            self.action('ask-del-todo', {
              getBoundingClientRect: () => row.getBoundingClientRect(),
              dataset: { kind: row.dataset.todoKind, id: row.dataset.id, tid: row.dataset.tid || '' }
            });
          }, 520);
        });
        document.addEventListener('pointermove', e => {
          if (timer && (Math.abs(e.clientX - x0) > 10 || Math.abs(e.clientY - y0) > 10)) cancel();
        });
        document.addEventListener('pointerup', cancel);
        document.addEventListener('pointercancel', cancel);
      })();

      /* ---- 长按课程块拖动改上课时间 ---- */
      (function dragBlock() {
        const st = { x0: 0, y0: 0, grabX: 0, grabY: 0, blockW: 0, blockH: 0, timer: null, dragging: false, block: null, courseId: null, sessionId: null, spanCount: 1, ghost: null, preview: null, targetDay: 0, targetSec: 0 };
        const clear = () => {
          if (st.timer) { clearTimeout(st.timer); st.timer = null; }
          if (st.ghost) { st.ghost.remove(); st.ghost = null; }
          if (st.preview) { st.preview.remove(); st.preview = null; }
          if (st.block) { st.block.classList.remove('is-dragging'); st.block = null; }
          st.targetDay = 0; st.targetSec = 0;
          document.body.classList.remove('is-block-drag');
          self._draggingBlock = false;
        };
        const updatePreview = (slot) => {
          if (!slot) {
            if (st.preview) { st.preview.remove(); st.preview = null; }
            st.targetDay = 0; st.targetSec = 0;
            return;
          }
          const day = Number(slot.dataset.day) || 0;
          const sec = Number(slot.dataset.sec) || 0;
          if (!day || !sec) return;
          if (day === st.targetDay && sec === st.targetSec && st.preview) return;
          st.targetDay = day;
          st.targetSec = sec;
          const col = slot.closest('.day-col');
          if (!col) return;
          const slots = Array.prototype.slice.call(col.querySelectorAll('.slot'));
          const startIdx = slots.indexOf(slot);
          if (startIdx < 0) return;
          const endIdx = Math.min(slots.length - 1, startIdx + Math.max(1, st.spanCount) - 1);
          const endSlot = slots[endIdx] || slot;
          const topPx = slot.offsetTop + 2;
          const bottomPx = endSlot.offsetTop + endSlot.offsetHeight - 2;
          const heightPx = Math.max(20, bottomPx - topPx);
          if (!st.preview) {
            st.preview = document.createElement('div');
            st.preview.className = 'drop-preview';
          }
          if (st.preview.parentElement !== col) col.appendChild(st.preview);
          st.preview.style.top = topPx + 'px';
          st.preview.style.height = heightPx + 'px';
          const endSec = Number(endSlot.dataset.sec) || sec;
          st.preview.textContent = endSec > sec ? ('第 ' + sec + '–' + endSec + ' 节') : ('第 ' + sec + ' 节');
        };
        const apply = (day, sec) => {
          const course = S.course(st.courseId);
          if (!course) return;
          const session = course.sessions.find(s => s.id === st.sessionId);
          if (!session) return;
          const span = Math.max(0, (Number(session.end) || Number(session.start)) - Number(session.start));
          const maxSec = Math.max(1, (S.activeSchedule().sections || []).length);
          session.day = Math.min(7, Math.max(1, Number(day) || 1));
          session.start = Math.max(1, Math.min(maxSec, Number(sec) || 1));
          session.end = Math.min(maxSec, session.start + span);
          S.upsertCourse({ ...course, sessions: course.sessions });
          self.tapFeedback('success');
          self.settleWeekBoard();
        };
        document.addEventListener('pointerdown', e => {
          if (self.state.view !== 'week') return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          const block = e.target.closest('.block');
          if (!block || block.classList.contains('is-dim')) return;
          if (!self.feat('editCourse')) return;
          st.block = block;
          st.courseId = block.dataset.id;
          st.sessionId = block.dataset.session;
          const cObj = S.course(st.courseId);
          const sObj = cObj && cObj.sessions.find(s => s.id === st.sessionId);
          st.spanCount = sObj ? Math.max(1, (Number(sObj.end) || Number(sObj.start)) - Number(sObj.start) + 1) : 1;
          const grabRect = block.getBoundingClientRect();
          st.x0 = e.clientX;
          st.y0 = e.clientY;
          st.grabX = e.clientX - grabRect.left;
          st.grabY = e.clientY - grabRect.top;
          st.blockW = grabRect.width;
          st.blockH = grabRect.height;
          st.dragging = false;
          st.timer = setTimeout(() => {
            st.timer = null;
            if (Math.abs(e.clientX - st.x0) > 9 || Math.abs(e.clientY - st.y0) > 9) return;
            st.dragging = true;
            self._draggingBlock = true;
            const rect = block.getBoundingClientRect();
            /* 重新校准抓手偏移，防止长按期间轻微滚动造成跳动 */
            st.grabX = st.x0 - rect.left;
            st.grabY = st.y0 - rect.top;
            st.blockW = rect.width;
            st.blockH = rect.height;
            block.classList.add('is-dragging');
            document.body.classList.add('is-block-drag');
            self.tapFeedback('heavy');
          }, 420);
          const move = ev => {
            if (st.dragging) {
              ev.preventDefault();
              const gLeft = ev.clientX - st.grabX;
              const gTop = ev.clientY - st.grabY;
              /* 不再渲染跟随虚化块，只按抓取偏移连续更新目标位置的完整跨度虚线框 */
              const unitH = st.blockH / Math.max(1, st.spanCount);
              const probeX = gLeft + st.blockW / 2;
              const probeY = gTop + Math.min(unitH * 0.5, st.blockH * 0.5);
              const el = document.elementFromPoint(probeX, probeY);
              let slot = el && el.closest('.slot');
              if (!slot && el) {
                const col = el.closest('.day-col');
                if (col) {
                  const slots = col.querySelectorAll('.slot');
                  for (let i = 0; i < slots.length; i++) {
                    const r = slots[i].getBoundingClientRect();
                    if (probeY >= r.top && probeY <= r.bottom) { slot = slots[i]; break; }
                  }
                }
              }
              updatePreview(slot);
            } else if (Math.abs(ev.clientX - st.x0) > 9 || Math.abs(ev.clientY - st.y0) > 9) {
              if (st.timer) { clearTimeout(st.timer); st.timer = null; }
            }
          };
          const touchGuard = ev => {
            if (st.dragging && ev.cancelable) ev.preventDefault();
          };
          const up = ev => {
            const wasDragging = st.dragging;
            if (st.timer) { clearTimeout(st.timer); st.timer = null; }
            if (wasDragging && st.targetDay && st.targetSec) {
              apply(st.targetDay, st.targetSec);
              self._dragJustEnded = Date.now();
            }
            clear();
            document.removeEventListener('pointermove', move);
            document.removeEventListener('touchmove', touchGuard);
            document.removeEventListener('pointerup', up);
            document.removeEventListener('pointercancel', up);
          };
          document.addEventListener('pointermove', move, { passive: false });
          document.addEventListener('touchmove', touchGuard, { passive: false });
          document.addEventListener('pointerup', up);
          document.addEventListener('pointercancel', up);
        });
      })();

      /* 全局落指按压态（.is-pressed）+ 柔和涟漪：规避 Android WebView 滚动容器内 :active 延迟/失效 */
      let pressedEl = null, pressX0 = 0, pressY0 = 0;
      const clearPressed = () => {
        if (pressedEl) { pressedEl.classList.remove('is-pressed'); pressedEl = null; }
      };
      document.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const hit = e.target.closest('.btn, .icon-btn, .tab, .set-item, .day-row, .block, .tt-row, .memo-pin-star, .pop-menu-item, .mini-card, .exam-card, .ds-quick-btn, .ds-icon-btn, .seg button, .seg-tab, .palette-btn, .sheet-main, .week-cell, .chip');
        if (!hit || hit.closest('#hue-disc')) return;
        /* 底部导航已在当前页时：重复点击无任何回弹/涟漪反馈 */
        if (hit.classList.contains('tab') && hit.dataset.view === self.state.view) return;
        clearPressed();
        pressX0 = e.clientX;
        pressY0 = e.clientY;
        if (self.motionOn() && !hit.disabled) {
          pressedEl = hit;
          hit.classList.add('is-pressed');
        }
        self.spawnRipple(hit, e);
      }, { passive: true });
      document.addEventListener('pointermove', e => {
        if (pressedEl && (Math.abs(e.clientX - pressX0) > 8 || Math.abs(e.clientY - pressY0) > 8)) {
          clearPressed();
        }
      }, { passive: true });
      document.addEventListener('pointerup', clearPressed, { passive: true });
      document.addEventListener('pointercancel', clearPressed, { passive: true });
      document.addEventListener('pointerleave', clearPressed, { passive: true });

      document.addEventListener('click', e => {
        /* 刚完成长按拖动或左右滑周时忽略这次 click，避免误开课程详情 */
        if (self._dragJustEnded && Date.now() - self._dragJustEnded < 350) return;
        if (self._swipeJustEnded && Date.now() - self._swipeJustEnded < 350) return;
        /* 发现新版本：已有对应版本的更新信息就直接打开更新弹窗（应用内下载/安装）；否则才跳下载页 */
        const vs = e.target.closest('#version-status.is-new');
        if (vs && vs.dataset.url) {
          const u = self.state.update;
          if (u && (!vs.dataset.version || u.version === vs.dataset.version)) {
            self.state.modal = { type: 'update' };
            self.renderModal();
            return;
          }
          openLink(vs.dataset.url);
          return;
        }
        /* 点击版本状态（不是「发现新版本」时）：重新检查一次；用户主动点则发现新版本直接弹窗 */
        const vsIdle = e.target.closest('#version-status');
        if (vsIdle && !vsIdle.classList.contains('is-new')) {
          self.checkVersion(false, true);
          return;
        }
        const overlay = e.target.closest('[data-overlay]');
        if (overlay && e.target === overlay) { self.closeModal(); return; }
        /* 分级线性马达触感：课程块/导航/开关轻触 tick，主按钮 heavy，危险按钮 error，其余 click */
        const tapped = e.target.closest('button, .set-item, .tab, .seg-tab, .swatch, label.switch, .chip');
        if (tapped && !tapped.closest('#hue-disc')) {
          const isSameTab = tapped.classList.contains('tab') && tapped.dataset.view === self.state.view;
          if (!isSameTab) {
            let kind = 'click';
            if (tapped.classList.contains('btn-danger') || tapped.classList.contains('is-danger')) kind = 'error';
            else if (tapped.classList.contains('btn-primary')) kind = 'heavy';
            else if (tapped.classList.contains('block') || tapped.classList.contains('set-item') ||
                     tapped.classList.contains('tab') || tapped.classList.contains('seg-tab') ||
                     tapped.classList.contains('chip') || tapped.classList.contains('tt-check') ||
                     tapped.classList.contains('ds-quick-btn') || tapped.closest('label.switch') ||
                     tapped.closest('.seg')) kind = 'tick';
            self.tapFeedback(kind);
          }
        }
        const el = e.target.closest('[data-act]');
        if (!el || el.disabled) return;
        const act = el.dataset.act;
        self.action(act, el, e);
      });

      document.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset.termEndToggle != null) {
          const row = $('.term-end-row');
          if (row) row.classList.toggle('is-hidden', !t.checked);
          return;
        }
        if (t.dataset.flow) {
          const f = self.state.importFlow;
          if (!f) return;
          const k = t.dataset.flow;
          if (k === 'name') f.name = t.value;
          else if (k === 'weeks') f.totalWeeks = Number(t.value) || f.totalWeeks;
          else if (k === 'gen-dur' && f.gen) f.gen.duration = Number(t.value) || 45;
          else if (k === 'gen-brk' && f.gen) f.gen.breakMin = Math.max(0, Number(t.value) || 0);
          else if (k === 'gen-big' && f.gen) f.gen.bigBreakMin = Math.max(0, Number(t.value) || 0);
          else if ((k === 'gen-start' || k === 'gen-count') && f.gen) {
            const bi = Number(t.dataset.bi) || 0;
            if (f.gen.blocks && f.gen.blocks[bi]) {
              if (k === 'gen-start') f.gen.blocks[bi].start = t.value;
              else f.gen.blocks[bi].count = Math.max(0, Math.min(10, Number(t.value) || 0));
            }
          }
          return;
        }
        if (t.dataset.f) {
          if (self.state.draft) self.state.draft[t.dataset.f] = t.value;
          self.updatePreview();
        } else if (t.dataset.of) {
          if (self.state.overrideDraft) self.state.overrideDraft[t.dataset.of] = t.value;
        } else if (t.dataset.sf) {
          const i = Number(t.dataset.si);
          if (self.state.draft && self.state.draft.sessions[i]) {
            const s = self.state.draft.sessions[i];
            const key = t.dataset.sf;
            s[key] = key === 'location' ? t.value : Number(t.value);
            if (key === 'start' && s.end < s.start) {
              s.end = s.start;
              const endEl = document.querySelector('[data-sf="end"][data-si="' + i + '"]');
              if (endEl) endEl.value = s.start;
            }
            self.updatePreview();
          }
        } else if (t.id === 'set-q') {
          self.state.setQuery = t.value;
          const box = $('#set-list');
          if (box && typeof self._setList === 'function') {
            box.innerHTML = self._setList(t.value);
            if (global.SakuraI18n) global.SakuraI18n.apply(box);
          }
        } else if (t.id === 'search-input') {
          self.state.search = t.value;
          const box = $('#search-results');
          if (box) {
            box.innerHTML = self.searchResults(t.value);
            if (global.SakuraI18n) global.SakuraI18n.apply(box);
          }
        } else if (t.id === 'school-q') {
          self.state.schools.q = t.value;
          const box = $('#school-list');
          if (box && typeof self._schoolList === 'function') {
            box.innerHTML = self._schoolList();
            if (global.SakuraI18n) global.SakuraI18n.apply(box);
          }
        } else if (t.dataset.tr) {
          const val = t.dataset.tr === 'eduUrl'
            ? String(t.value || '').replace(/[\r\n\t\u3000]+/g, '').trim()
            : t.value;
          self.state.transfer[t.dataset.tr] = val;
          if (t.dataset.tr === 'eduUrl') self.applyEduDetect(val);
        } else if (t.dataset.styleRange) {
          self.previewStyle(t.dataset.styleRange, t.value);
          const out = t.parentElement.querySelector('.range-val');
          if (out) out.textContent = t.value + (t.dataset.unit || '');
        } else if (t.dataset.themeBoost != null) {
          const out = t.parentElement.querySelector('.range-val');
          if (out) out.textContent = t.value + '%';
          applyThemeBoost(document.documentElement, S.settings.theme, Number(t.value));
        } else if (t.dataset.bgDim != null) {
          const out = t.parentElement.querySelector('.range-val');
          if (out) out.textContent = t.value + '%';
          const b = document.querySelector('.board.has-bg');
          if (b) b.style.setProperty('--photo-dim', t.value + '%');
        } else if (t.dataset.imgCi !== undefined && t.dataset.imgF) {
          const p = t.dataset.prevKind === 'csv' ? self.state.transfer.pending : self.state.transfer.imagePending;
          const ci = Number(t.dataset.imgCi);
          if (p && p.courses && p.courses[ci]) {
            const val = String(t.value || '').trim();
            if (t.dataset.imgF === 'name') {
              if (val) p.courses[ci].name = val;
            } else if (t.dataset.imgF === 'location') {
              p.courses[ci].location = val;
              (p.courses[ci].sessions || []).forEach(s => { s.location = val; });
            }
          }
        }
      });

      document.addEventListener('change', e => {
        const t = e.target;
        if (t.dataset.cmp) {
          const cmp = self.state.compare;
          if (!cmp) return;
          cmp[t.dataset.cmp] = t.dataset.cmp === 'week' ? Math.max(1, Number(t.value) || 1) : t.value;
          self.renderModal();
          return;
        }
        if (t.id === 'bg-file') { self.setBgFromFile(t.files && t.files[0]); return; }
        if (t.id === 'font-file') { self.setCustomFontFromFile(t.files && t.files[0]); t.value = ''; return; }
        if (t.dataset.expOpt && self.state.exportImg) {
          self.state.exportImg[t.dataset.expOpt] = !!t.checked;
          self.refreshExportImagePreview();
          return;
        }
        if (t.dataset.flow) {
          const f = self.state.importFlow;
          if (!f) return;
          const k = t.dataset.flow;
          if (k === 'name') { f.name = t.value; self.commitFlowBasic(); }
          else if (k === 'weeks') { f.totalWeeks = Number(t.value) || f.totalWeeks; self.commitFlowBasic(); self.renderModal(); }
          else if (k === 'curWeek') {
            const w = Math.max(1, Math.min(30, Number(t.value) || 1));
            const now = new Date();
            const wd = (now.getDay() + 6) % 7;
            now.setDate(now.getDate() - wd - (w - 1) * 7);
            S.updateSchedule(f.scheduleId, { startDate: D.ymd(now) });
            f.termMissing = false;
            self.renderModal();
          } else if (k === 'startDate') {
            if (/^\d{4}-\d{2}-\d{2}$/.test(String(t.value || ''))) {
              S.updateSchedule(f.scheduleId, { startDate: t.value });
              f.termMissing = false;
              self.renderModal();
            }
          }
          return;
        }
        if (t.dataset.prevSf) {
          const p = t.dataset.prevKind === 'csv' ? self.state.transfer.pending : self.state.transfer.imagePending;
          const ci = Number(t.dataset.prevCi);
          const si = Number(t.dataset.prevSi);
          const sess = p && p.courses && p.courses[ci] && p.courses[ci].sessions && p.courses[ci].sessions[si];
          if (sess) {
            const sf = t.dataset.prevSf;
            if (sf === 'day') sess.day = Math.min(7, Math.max(1, Number(t.value) || 1));
            else if (sf === 'start') {
              sess.start = Math.min(20, Math.max(1, Number(t.value) || 1));
              if (sess.end < sess.start) sess.end = sess.start;
            } else if (sf === 'end') {
              sess.end = Math.min(20, Math.max(sess.start || 1, Number(t.value) || sess.start || 1));
            } else if (sf === 'weeks') {
              const parsedWks = D.parseWeeks(t.value, Math.max(30, S.activeSchedule().totalWeeks || 18));
              if (parsedWks.length) {
                sess.weeks = parsedWks;
                delete p.courses[ci]._inferredWeeks;
              }
            }
            self.render(true);
          }
          return;
        }
        if (t.dataset.bgDim != null) { S.updateSettings({ bgDim: Number(t.value) }); return; }
        if (t.dataset.of === 'occurrence') {
          const cut = t.value.lastIndexOf('|');
          const sessionId = t.value.slice(0, cut);
          const date = t.value.slice(cut + 1);
          const sem = S.activeSchedule();
          const occ = (self.state.overrideOccurrences || []).find(o => o.session.id === sessionId && o.dateStr === date);
          const course = self.state.overrideDraft && S.course(self.state.overrideDraft.courseId);
          if (occ && course) {
            self.state.overrideDraft = self.buildOverrideDraft(course, occ, sem);
            self.renderModal();
          }
          return;
        }
        if (t.dataset.ai) {
          if (t.dataset.ai === 'apiKey') {
            /* API Key 只走安全存储，绝不写入 settings / localStorage / 备份 */
            if (global.SakuraSecret) global.SakuraSecret.setKey(t.value);
            return;
          }
          const ai = Object.assign({}, S.settings.ai || {}, { [t.dataset.ai]: t.value });
          delete ai.apiKey;
          S.updateSettings({ ai });
          return;
        }
        if (t.dataset.themeBoost != null) {
          S.updateSettings({ themeBoost: Number(t.value) });
          return;
        }
        if (t.dataset.setting && t.type !== 'range') {
          const key = t.dataset.setting;
          const val = t.type === 'checkbox' ? t.checked : (isNaN(Number(t.value)) ? t.value : Number(t.value));
          S.updateSettings({ [key]: val });
          if (key === 'reminder' && val) self.askNotify(true);
          if (key === 'motionEffects') self.applyMotion();
          if (key === 'haptics' && val) self.tapFeedback('success');
          if (key === 'hapticsLevel') self.tapFeedback('click');
          if (key === 'themeFollow') { self.applyTheme(S.settings.theme); self.render(true); }
          if (key === 'lang') {
            /* 语言切换需要重新生成整页文字，其余设置项只存值、不整页刷新 */
            if (global.SakuraI18n) global.SakuraI18n.setLang(val);
            self.render(true);
          }
          return;
        }
        if (t.dataset.styleRange) {
          S.updateStyle({ [t.dataset.styleRange]: Number(t.value) });
          return;
        }
        if (t.dataset.styleColor) {
          S.updateStyle({ [t.dataset.styleColor]: t.value });
          return;
        }
        if (t.dataset.styleToggle) {
          S.updateStyle({ [t.dataset.styleToggle]: t.checked });
          return;
        }
        if (t.dataset.styleText) {
          S.updateStyle({ [t.dataset.styleText]: t.value });
          return;
        }
        if (t.dataset.styleSelect) {
          S.updateStyle({ [t.dataset.styleSelect]: Number(t.value) });
          return;
        }
        if (t.dataset.feature) {
          S.updateSettings({ features: { [t.dataset.feature]: t.checked } });
          return;
        }
        if (t.dataset.sem) {
          const sem = S.activeSchedule();
          const key = t.dataset.sem;
          let val = t.value;
          if (key === 'totalWeeks' || key === 'weekOverride') val = Number(val);
          if (key === 'name') val = String(val).trim().slice(0, 30) || '我的课表';
          if (key === 'startDate' && !val) return;
          const patch = { [key]: val };
          if (key === 'totalWeeks') patch.sections = sem.sections;
          S.updateSchedule(sem.id, patch);
          const next = S.activeSchedule();
          if (key === 'startDate') self.state.week = currentWeek(next);
          else {
            const nf = Math.max(1, Math.min(next.totalWeeks, Number(next.style.weekFrom) || 1));
            const nt = Math.max(nf, Math.min(next.totalWeeks, Number(next.style.weekTo) || next.totalWeeks));
            self.state.week = Math.max(nf, Math.min(nt, self.state.week));
          }
          self.render(true);
          return;
        }
        if (t.dataset.cmp) {
          const cmp = self.state.compare || (self.state.compare = {});
          cmp[t.dataset.cmp] = t.dataset.cmp === 'week' ? Number(t.value) : t.value;
          self.renderModal();
          return;
        }
        if (t.dataset.sec !== undefined) {
          const sem = S.activeSchedule();
          const i = Number(t.dataset.sec);
          const secs = sem.sections.map((s, k) => k === i ? { ...s, [t.dataset.secf]: t.value } : { ...s });
          S.updateSchedule(sem.id, { sections: secs });
          return;
        }
        if (t.dataset.imgCi !== undefined && t.dataset.imgF) {
          const p = t.dataset.prevKind === 'csv' ? self.state.transfer.pending : self.state.transfer.imagePending;
          const ci = Number(t.dataset.imgCi);
          if (p && p.courses && p.courses[ci]) {
            const val = String(t.value || '').trim();
            if (t.dataset.imgF === 'name') {
              if (val) p.courses[ci].name = val;
            } else if (t.dataset.imgF === 'location') {
              p.courses[ci].location = val;
              (p.courses[ci].sessions || []).forEach(s => { s.location = val; });
            }
          }
          return;
        }
        if (t.dataset.file) {
          const file = t.files && t.files[0];
          if (!file) return;
          const kind = t.dataset.file;
          if (kind === 'image' || (kind === 'smart' && (/^image\//.test(file.type || '') || /\.(jpe?g|png|webp|bmp)$/i.test(file.name || '')))) {
            t.value = '';
            const forceOffline = !!self._forceOfflineOcr;
            self._forceOfflineOcr = false;
            self.handleImageFile(file, forceOffline);
            return;
          }
          if (kind === 'smart' && /\.csv$/i.test(file.name || '')) {
            t.value = '';
            file.arrayBuffer().then(buf => {
              const TI = window.SakuraImport;
              const text = (TI && TI.bufToText) ? TI.bufToText(buf) : new TextDecoder('utf-8').decode(buf);
              self.state.transfer.csv = text;
              const parsed = D.csvToCourses(text, S.activeSchedule().totalWeeks);
              self.state.transfer.pending = parsed;
              self.state.transfer.message = parsed.courses.length ? null : '没有解析出课程。';
              self.state.transfer.warn = !parsed.courses.length;
              if (self.state.view === 'transfer') self.render(true);
              if (parsed.courses.length) {
                self.openImportPreview();
                self.toast('解析到 ' + parsed.courses.length + ' 门课');
              } else {
                self.openImportFeedback('没有解析出课程，请检查 CSV 表头和内容格式。', { title: 'CSV 解析未成功' });
              }
            }).catch(() => self.toast('这个文件读不出来', true));
            return;
          }
          if (kind === 'smart') {
            const TI = window.SakuraImport;
            if (!TI) { self.toast('识别组件没加载好', true); return; }
            self.toast('正在识别 ' + file.name + '…');
            TI.importFile(file, S.activeSchedule().totalWeeks).then(result => {
              t.value = '';
              self.completeSmartImport(file && file.name, result);
            }).catch(err => {
              self.state.transfer.pending = null;
              const msg = (err && err.message) || '识别失败';
              self.state.transfer.message = msg;
              self.state.transfer.warn = true;
              t.value = '';
              if (self.state.view === 'transfer') self.render(true);
              self.openImportFeedback(msg, { title: '文件识别未成功' });
            });
            return;
          }
          file.text().then(text => {
            if (kind === 'csv') {
              self.state.transfer.csv = text;
            } else {
              self.importJSONText(text);
            }
            t.value = '';
            if (self.state.view === 'transfer') self.render(true);
          }).catch(() => self.toast('这个文件读不出来', true));
        }
      });

      document.addEventListener('submit', e => {
        e.preventDefault();
        const form = e.target;
        if (form.dataset.form === 'course') self.saveCourse();
        if (form.dataset.form === 'schedule') self.saveNewSchedule(form);
        if (form.dataset.form === 'override') self.saveOverride();
      });

      document.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.id === 'ai-text') {
          e.preventDefault();
          self.action('ai-send', {}, e);
          return;
        }
        if (e.key === 'Escape' && self.state.modal) { self.closeModal(); return; }
        /* 弹层内的焦点陷阱：Tab / Shift+Tab 循环在弹层可交互元素之间 */
        if (e.key === 'Tab' && self.state.modal) {
          const root = $('#modal-root');
          const focusables = root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select, [tabindex]:not([tabindex="-1"])');
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); return; }
          if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); return; }
          return;
        }
        if (!self.feat('keyboard')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          self.openSearch();
          return;
        }
        const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
        if (typing || self.state.modal) return;
        if (e.key === 'ArrowLeft') { self.shiftWeek(-1); }
        if (e.key === 'ArrowRight') { self.shiftWeek(1); }
        if (e.key.toLowerCase() === 't') {
          const sem = S.activeSchedule();
          const style = sem.style || {};
          const wf = Math.max(1, Math.min(sem.totalWeeks, Number(style.weekFrom) || 1));
          const wt = Math.max(wf, Math.min(sem.totalWeeks, Number(style.weekTo) || sem.totalWeeks));
          self.state.view = 'week';
          self.state.week = Math.max(wf, Math.min(wt, currentWeek(sem)));
          self.render();
        }
      });

      // 拖拽 CSV / JSON
      document.addEventListener('dragover', e => {
        const drop = e.target.closest('[data-act="pick-file"]');
        if (drop) { e.preventDefault(); drop.classList.add('is-over'); }
      });
      document.addEventListener('dragleave', e => {
        const drop = e.target.closest('[data-act="pick-file"]');
        if (drop) drop.classList.remove('is-over');
      });
      document.addEventListener('drop', e => {
        const drop = e.target.closest('[data-act="pick-file"]');
        if (!drop) return;
        e.preventDefault();
        drop.classList.remove('is-over');
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        if (drop.dataset.target === 'image' || (drop.dataset.target === 'smart' && (/^image\//.test(file.type || '') || /\.(jpe?g|png|webp|bmp)$/i.test(file.name || '')))) {
          self.handleImageFile(file, false);
          return;
        }
        if (drop.dataset.target === 'smart') {
          const TI = window.SakuraImport;
          if (TI) {
            TI.importFile(file, S.activeSchedule().totalWeeks).then(result => {
              self.completeSmartImport(file && file.name, result);
            }).catch(err => self.toast('识别失败：' + ((err && err.message) || ''), true));
          }
          return;
        }
        file.text().then(text => {
          if (drop.dataset.target === 'csv') {
            self.state.transfer.csv = text;
            self.render(true);
            self.toast('已读入 ' + file.name);
          } else {
            self.importJSONText(text);
          }
        });
      });

      /* 导入页支持 Ctrl+V 直接粘贴剪贴板截图识别 */
      document.addEventListener('paste', e => {
        if (self.state.view !== 'transfer' || self.state.modal) return;
        const items = (e.clipboardData && e.clipboardData.items) || [];
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          if (it && /^image\//.test(it.type || '')) {
            const imgFile = it.getAsFile && it.getAsFile();
            if (imgFile) {
              e.preventDefault();
              self.handleImageFile(imgFile, false);
              return;
            }
          }
        }
      });

      window.addEventListener('sakura:calendar', ev => {
        const data = ev.detail || {};
        self.toast(data.message || (data.ok ? '日历同步好了' : '日历没写成'), !data.ok);
        if (self.state.view === 'settings') self.render(true);
      });
      window.addEventListener('sakura:update-progress', ev => {
        const d = ev.detail || {};
        if (!self.state.update || self.state.update.phase !== 'downloading') return;
        self.state.update.progress = {
          downloaded: Number(d.downloaded) || 0,
          total: Number(d.total) || 0,
          speed: Number(d.speed) || 0,
          source: String(d.source || '')
        };
        self.patchUpdateProgress();
      });
      window.addEventListener('sakura:update-downloaded', ev => {
        const path = ev.detail && ev.detail.path;
        if (self.state.update && path) {
          self.state.update.apkPath = path;
          self.state.update.phase = 'downloaded';
          self.state.update.progress = null;
          self.state.update.lastError = '';
          if (self.state.modal && self.state.modal.type === 'update') self.renderModal();
          /* 下载完直接拉起系统安装器；弹窗仍停在「已下载」，保留「安装更新 / 暂不更新」按钮。
             缺「安装未知应用」权限时 installApk 会跳到系统授权页并提示，
             用户回来后再点「安装更新」即可继续，不会卡在「正在下载」。 */
          const nat = window.SakuraNative;
          if (nat && nat.available && typeof nat.installApk === 'function') nat.installApk(path);
        }
      });
      window.addEventListener('sakura:update-error', ev => {
        const msg = (ev.detail && ev.detail.message) || '下载失败';
        self.toast('更新下载失败：' + msg, true);
        if (self.state.update) {
          self.state.update.phase = 'idle';
          self.state.update.progress = null;
          self.state.update.lastError = msg;
        }
        if (self.state.modal && self.state.modal.type === 'update') self.renderModal();
      });
      window.addEventListener('sakura:permission', ev => {
        const d = ev.detail || {};
        const name = d.name;
        const granted = !!d.granted;
        if (name === 'notification' || name === 'notifications') {
          self.toast(granted ? '通知权限已开启，到点会提醒你' : '通知权限未开启，需要时可在系统设置里打开', !granted);
        } else if (name === 'calendar') {
          self.toast(granted ? '日历权限已开启，可以同步课表' : '日历权限未开启', !granted);
        }
        if (self.state.view === 'settings') self.render(true);
        /* 自动检测：权限一变就刷新引导；开齐自动放行，点过「一键开启」就接着申请下一项 */
        self.afterPermissionChange(name, granted);
      });
      window.addEventListener('sakura:open-today', ev => {
        self.openTodayFromNotification(ev.detail || {});
      });
      window.addEventListener('sakura:config', () => {
        /* 系统深浅色切换：跟随系统时立刻换主题（原生 onConfigurationChanged 推过来） */
        const before = document.documentElement.getAttribute('data-theme');
        self.applyTheme(S.settings.theme);
        if (document.documentElement.getAttribute('data-theme') !== before) self.render(true);
      });
      /* 切到后台 / 离开页面时，把还在 250ms 合并窗口里的 IndexedDB 写入立刻落盘（减小被强杀时丢最后一次改动的窗口） */
      const flushNow = () => { try { if (S.flush) S.flush(); } catch (e) { /* 忽略 */ } };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
      window.addEventListener('pagehide', flushNow);
      let lastResumeDay = D.ymd(new Date());
      window.addEventListener('sakura:resume', () => {
        /* 回到前台时兜底复查一次系统深浅色（跟随系统时） */
        let needRender = false;
        if (S.settings && S.settings.themeFollow) {
          const before = document.documentElement.getAttribute('data-theme');
          self.applyTheme(S.settings.theme);
          if (document.documentElement.getAttribute('data-theme') !== before) needRender = true;
        }
        self.tick();
        const todayNow = D.ymd(new Date());
        const dayChanged = todayNow !== lastResumeDay;
        lastResumeDay = todayNow;
        if (self.state.view === 'week') {
          const cw = currentWeek(S.activeSchedule());
          if (needRender) self.render(true);
          else if (cw !== self.state.week || dayChanged) {
            self.state.week = cw;
            self.settleWeekBoard();
          }
        } else if (needRender || (dayChanged && (self.state.view === 'today' || self.state.view === 'clock'))) {
          self.render(true);
        }
        /* 回到前台（比如从系统设置改完权限回来）：自动复查权限，弹窗状态跟着刷新 */
        self.afterPermissionChange();
        if (self.state.modal && (self.state.modal.type === 'permissions' || self.state.modal.type === 'update')) self.renderModal();
      });

      /* 回到顶部按钮：整页滚动与课表内部滚动都会触发显示 */
      const updateBacktop = () => {
        const btn = $('.backtop');
        if (!btn) return;
        const sc = document.querySelector('.board-scroll');
        const y = Math.max(window.scrollY || 0, sc ? (sc.scrollTop || 0) : 0);
        btn.classList.toggle('is-show', y > 420);
      };
      window.addEventListener('scroll', updateBacktop, { passive: true });
      document.addEventListener('scroll', updateBacktop, { passive: true, capture: true });

      /* 提醒页快捷回车新增（不打断心流） */
      document.addEventListener('submit', e => {
        const form = e.target && e.target.closest ? e.target.closest('form[data-rem-quick]') : null;
        if (!form) return;
        e.preventDefault();
        const inp = form.querySelector('#rem-quick-input');
        const text = inp ? String(inp.value || '').trim() : '';
        if (!text) return;
        const due = (self.state.remFilter === 'today') ? D.ymd(new Date()) : '';
        S.addMemo({ text, due, priority: 0 });
        if (inp) inp.value = '';
        if (self.tapFeedback) self.tapFeedback('click');
        self.render(true);
        self.syncTabBadge();
      });

      /* 提醒条目左滑露出快捷操作（改明天 / 删除）：锁定在单条 .tt-swipe-wrap 内，
         水平位移 > 10px 且明显大于垂直位移才接管，避免误触滚动或切页 */
      let swState = null;
      document.addEventListener('touchstart', e => {
        const wrap = e.target && e.target.closest ? e.target.closest('.tt-swipe-wrap') : null;
        if (!wrap) {
          document.querySelectorAll('.tt-swipe-wrap.is-open').forEach(w => w.classList.remove('is-open'));
          return;
        }
        const t = e.touches && e.touches[0];
        if (!t) return;
        document.querySelectorAll('.tt-swipe-wrap.is-open').forEach(w => { if (w !== wrap) w.classList.remove('is-open'); });
        swState = {
          wrap,
          row: wrap.querySelector('.tt-row'),
          x0: t.clientX,
          y0: t.clientY,
          dx: 0,
          locked: false,
          wasOpen: wrap.classList.contains('is-open'),
          buzzed: false
        };
      }, { passive: true });
      document.addEventListener('touchmove', e => {
        if (!swState || !swState.row) return;
        const t = e.touches && e.touches[0];
        if (!t) return;
        const dx = t.clientX - swState.x0;
        const dy = t.clientY - swState.y0;
        if (!swState.locked) {
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
          if (Math.abs(dx) <= Math.abs(dy) * 1.4) { swState = null; return; }
          swState.locked = true;
          swState.wrap.classList.add('is-dragging');
        }
        const base = swState.wasOpen ? -128 : 0;
        const next = Math.max(-144, Math.min(0, base + dx));
        swState.dx = next;
        swState.row.style.transform = 'translateX(' + next + 'px)';
        if (!swState.buzzed && next <= -64) {
          swState.buzzed = true;
          if (self.tapFeedback) self.tapFeedback('click');
        }
      }, { passive: true });
      const endSwipe = () => {
        if (!swState) return;
        const { wrap, row, locked, dx } = swState;
        swState = null;
        if (!locked) return;
        wrap.classList.remove('is-dragging');
        if (row) row.style.transform = '';
        wrap.classList.toggle('is-open', dx <= -56);
      };
      document.addEventListener('touchend', endSwipe, { passive: true });
      document.addEventListener('touchcancel', endSwipe, { passive: true });
    },

    updatePreview() {
      const d = this.state.draft;
      if (!d) return;
      const p = $('#course-preview');
      if (p) {
        p.style.setProperty('--c', this.paintColor(d.color));
        p.innerHTML = this.previewInner(d);
      }
      const summary = $('#form-summary');
      if (summary) summary.textContent = this.draftSummary(d, S.activeSchedule());
      $$('.swatch').forEach(el => el.classList.toggle('is-active', el.dataset.color === d.color));
    },

  });
})(window);
