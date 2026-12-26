/* ============================================================================
 * ui-import.js — 导入导出、导入后配置流程、课程时间滚轮与账号同步（由 ui.js 拆出）
 * 依赖 ui.js 暴露的 global.SakuraUIKit（共享辅助与 UI 主对象），通过 Object.assign 挂回 SakuraUI。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const K = global.SakuraUIKit;
  const {
    D, S, $, esc, safeColor, ICON, currentWeek, i18nText, download, EDU_PROTO_OPTIONS, eduProtoLabel
  } = K;

  Object.assign(K.UI, {
    /* ----------------------------- 导入导出 ----------------------------- */

    /* 扫描导入预览中的异常课程（时间冲突 / 缺教室 / 周次默认全学期），标黄并排到前面方便核对 */
    analyzePreviewCourses(courses, totalWeeks) {
      const list = Array.isArray(courses) ? courses : [];
      const tw = Math.max(1, Number(totalWeeks) || 18);
      const flagsByIdx = list.map(() => []);
      /* 1. 时间冲突检测（同星期、节次重叠且周次有交集） */
      const slots = [];
      list.forEach((c, ci) => {
        (c.sessions || []).forEach(s => {
          const wks = new Set((s.weeks || []).map(Number).filter(w => w >= 1 && w <= Math.max(30, tw)));
          slots.push({ ci, day: Number(s.day) || 1, start: Number(s.start) || 1, end: Number(s.end) || 1, wks });
        });
      });
      for (let i = 0; i < slots.length; i++) {
        for (let j = i + 1; j < slots.length; j++) {
          const a = slots[i], b = slots[j];
          if (a.ci === b.ci || a.day !== b.day) continue;
          if (a.end < b.start || b.end < a.start) continue;
          let overlap = false;
          for (const w of a.wks) { if (b.wks.has(w)) { overlap = true; break; } }
          if (overlap) {
            if (flagsByIdx[a.ci].indexOf('conflict') < 0) flagsByIdx[a.ci].push('conflict');
            if (flagsByIdx[b.ci].indexOf('conflict') < 0) flagsByIdx[b.ci].push('conflict');
          }
        }
      }
      /* 2. 缺教室 / 周次待核对 */
      list.forEach((c, ci) => {
        const hasLoc = !!(String(c.location || '').trim() || (c.sessions || []).some(s => String(s.location || '').trim()));
        if (!hasLoc) flagsByIdx[ci].push('no-loc');
        const noWks = !!(c._inferredWeeks || !(c.sessions || []).some(s => Array.isArray(s.weeks) && s.weeks.length));
        if (noWks) flagsByIdx[ci].push('weeks');
      });
      const items = list.map((c, ci) => ({ ci, course: c, flags: flagsByIdx[ci] }));
      items.sort((a, b) => (b.flags.length ? 1 : 0) - (a.flags.length ? 1 : 0) || a.ci - b.ci);
      const flagCount = items.filter(x => x.flags.length > 0).length;
      return { items, flagCount };
    },

    /* 缩略周课表预览（7 列 × 最大节次，一眼看出课程分布与冲突/缺教室位置） */
    renderMiniPreviewGrid(courses, sem, analysis) {
      if (!courses || !courses.length) return '';
      const flagMap = {};
      (analysis.items || []).forEach(it => { flagMap[it.ci] = it.flags || []; });
      let maxSec = 10;
      const cells = [];
      courses.forEach((c, ci) => {
        const flags = flagMap[ci] || [];
        const cls = flags.indexOf('conflict') >= 0 ? ' is-conflict' : (flags.length ? ' is-warn' : '');
        const bg = safeColor(c.color || '#A45E3F');
        (c.sessions || []).forEach(s => {
          const day = Math.max(1, Math.min(7, Number(s.day) || 1));
          const st = Math.max(1, Number(s.start) || 1);
          const ed = Math.max(st, Number(s.end) || st);
          if (ed > maxSec) maxSec = Math.min(16, ed);
          cells.push('<span class="pmg-blk' + cls + '" style="grid-column:' + day + ';grid-row:' + st + ' / ' + (ed + 1) + ';background:' + bg + '" title="' + esc(c.name || '') + '"></span>');
        });
      });
      if (!cells.length) return '';
      const days = ['一', '二', '三', '四', '五', '六', '日'].map(d => '<i>' + i18nText(d) + '</i>').join('');
      return '<div class="prev-mini-wrap">' +
        '<div class="prev-mini-head">' + days + '</div>' +
        '<div class="prev-mini-grid" style="grid-template-rows:repeat(' + maxSec + ', 6px)">' + cells.join('') + '</div>' +
      '</div>';
    },

    /* 读取用户保存的常用作息模板 */
    loadMySectionsTemplate() {
      try {
        const raw = localStorage.getItem('sakura.mySectionsTemplate.v1');
        const arr = raw ? JSON.parse(raw) : null;
        return Array.isArray(arr) && arr.length ? arr : null;
      } catch (e) { return null; }
    },

    /* 统一可编辑课程预览列表（图片 / 教务 / 文件 / CSV 共用）：缩略周课表 + 异常行优先折叠 */
    renderPreviewListHtml(courses, sem, kind) {
      const analysis = this.analyzePreviewCourses(courses, sem.totalWeeks);
      const expanded = this.state.transfer.prevExpand || '';
      const flagText = f => f === 'conflict' ? i18nText('时间冲突') : (f === 'weeks' ? i18nText('周次待核对') : i18nText('缺教室'));
      const delAct = kind === 'csv' ? 'csv-del-course' : 'img-del-course';
      /* 检查同名重复课程，决定是否显示「一键合并同名」轻量入口 */
      const nameCount = {};
      courses.forEach(c => {
        const k = String(c && c.name || '').trim().toLowerCase();
        if (k) nameCount[k] = (nameCount[k] || 0) + 1;
      });
      const dupNames = Object.keys(nameCount).filter(k => nameCount[k] > 1).length;
      const renderRow = ({ ci, course: c, flags }) => {
        const sessSummary = (c.sessions || []).map(s => {
          const wd = i18nText(D.WEEKDAYS[(Number(s.day) || 1) - 1] || '');
          const pd = i18nText('第 ' + s.start + (s.end > s.start ? '–' + s.end : '') + ' 节');
          const wk = i18nText(D.summarizeWeeks(s.weeks || [], sem.totalWeeks));
          return [wd, pd, wk].filter(Boolean).join(' · ');
        }).join('；');
        const locVal = c.location || ((c.sessions && c.sessions[0] && c.sessions[0].location) || '');
        const key = kind + ':' + ci;
        const isOpen = expanded === key;
        const badges = flags.map(f => '<span class="ocr-prev-flag is-' + f + '">' + esc(flagText(f)) + '</span>').join('');
        let sessEditor = '';
        if (isOpen) {
          const maxSec = Math.max(13, (sem.sections || []).length || 13);
          const sessRows = (c.sessions || []).map((s, si) => {
            const dayOpts = D.WEEKDAYS.map((w, wi) =>
              '<option value="' + (wi + 1) + '"' + (Number(s.day) === wi + 1 ? ' selected' : '') + '>' + esc(i18nText(w)) + '</option>').join('');
            const wkVal = D.summarizeWeeks(s.weeks || [], sem.totalWeeks).replace(/周$/, '');
            return '<div class="ocr-sess-edit">' +
              '<select class="select" data-prev-kind="' + kind + '" data-prev-ci="' + ci + '" data-prev-si="' + si + '" data-prev-sf="day" aria-label="' + esc(i18nText('星期')) + '">' + dayOpts + '</select>' +
              '<input class="input ocr-sess-num" type="number" min="1" max="' + maxSec + '" value="' + Number(s.start || 1) + '" data-prev-kind="' + kind + '" data-prev-ci="' + ci + '" data-prev-si="' + si + '" data-prev-sf="start" aria-label="' + esc(i18nText('开始节次')) + '">' +
              '<span>–</span>' +
              '<input class="input ocr-sess-num" type="number" min="1" max="' + maxSec + '" value="' + Number(s.end || s.start || 1) + '" data-prev-kind="' + kind + '" data-prev-ci="' + ci + '" data-prev-si="' + si + '" data-prev-sf="end" aria-label="' + esc(i18nText('结束节次')) + '">' +
              '<input class="input ocr-sess-wk" value="' + esc(wkVal) + '" placeholder="1-16" data-prev-kind="' + kind + '" data-prev-ci="' + ci + '" data-prev-si="' + si + '" data-prev-sf="weeks" aria-label="' + esc(i18nText('周次')) + '">' +
            '</div>' +
            '<div class="prev-wk-chips">' +
              '<button type="button" class="prev-wk-chip" data-act="prev-quick-wk" data-kind="' + kind + '" data-ci="' + ci + '" data-si="' + si + '" data-mode="all">' + i18nText('全学期') + '</button>' +
              '<button type="button" class="prev-wk-chip" data-act="prev-quick-wk" data-kind="' + kind + '" data-ci="' + ci + '" data-si="' + si + '" data-mode="odd">' + i18nText('单周') + '</button>' +
              '<button type="button" class="prev-wk-chip" data-act="prev-quick-wk" data-kind="' + kind + '" data-ci="' + ci + '" data-si="' + si + '" data-mode="even">' + i18nText('双周') + '</button>' +
            '</div>';
          }).join('');
          sessEditor = '<div class="ocr-sess-panel">' + sessRows + '</div>';
        }
        return '<div class="ocr-prev-row' + (flags.length ? ' is-flagged' : '') + '" data-no-i18n>' +
          '<input class="input ocr-prev-name" data-prev-kind="' + kind + '" data-img-ci="' + ci + '" data-img-f="name" value="' + esc(c.name) + '" placeholder="' + esc(i18nText('课程名')) + '" aria-label="' + esc(i18nText('课程名')) + '">' +
          '<input class="input ocr-prev-loc" data-prev-kind="' + kind + '" data-img-ci="' + ci + '" data-img-f="location" value="' + esc(locVal) + '" placeholder="' + esc(i18nText('教室')) + '" aria-label="' + esc(i18nText('教室')) + '">' +
          '<button type="button" class="ocr-prev-meta-btn" data-act="prev-toggle-sess" data-kind="' + kind + '" data-ci="' + ci + '">' +
            (badges ? '<span class="ocr-prev-flags">' + badges + '</span>' : '') +
            '<span class="ocr-prev-meta">' + esc(sessSummary) + (c.teacher ? ' · ' + esc(c.teacher) : '') + ' · ' + esc(i18nText(isOpen ? '收起' : '改时间')) + '</span>' +
          '</button>' +
          '<button type="button" class="ocr-prev-del" data-act="' + delAct + '" data-ci="' + ci + '" title="' + esc(i18nText('移除')) + '" aria-label="' + esc(i18nText('移除')) + '">' + ICON.x + '</button>' +
          sessEditor +
        '</div>';
      };
      const flaggedItems = analysis.items.filter(it => it.flags.length);
      const okItems = analysis.items.filter(it => !it.flags.length);
      const mergeBtn = dupNames
        ? '<button type="button" class="prev-merge-btn" data-act="prev-merge-dups" data-kind="' + kind + '">' + i18nText('一键合并同名') + '</button>'
        : '';
      const flagNote = (analysis.flagCount || dupNames)
        ? '<div class="tr-flag-hint"><span>' + esc(analysis.flagCount ? i18nText('已把 ' + analysis.flagCount + ' 门待核对课程置顶（标黄），点时间可微调星期/节次/周次') : i18nText('检测到同名课程，可合并到一起')) + '</span>' + mergeBtn + '</div>'
        : '';
      const miniGrid = this.renderMiniPreviewGrid(courses, sem, analysis);
      let bodyHtml = '';
      if (flaggedItems.length && okItems.length) {
        const hasOpenOk = okItems.some(it => expanded === (kind + ':' + it.ci));
        bodyHtml =
          '<div class="ocr-preview-list">' + flaggedItems.map(renderRow).join('') + '</div>' +
          '<details class="prev-ok-fold"' + (hasOpenOk ? ' open' : '') + '>' +
            '<summary>' + esc(i18nText('已识别 ' + okItems.length + ' 门正常课程')) + '</summary>' +
            '<div class="ocr-preview-list">' + okItems.map(renderRow).join('') + '</div>' +
          '</details>';
      } else {
        const allRows = analysis.items.map(renderRow).join('');
        bodyHtml = allRows ? '<div class="ocr-preview-list">' + allRows + '</div>' : '';
      }
      return miniGrid + flagNote + bodyHtml;
    },

    openImportPreview() {
      const t = this.state.transfer;
      if (!t.imagePending && !t.pending) return;
      this.state.modal = { type: 'import-preview' };
      this.renderModal();
    },

    openImportFeedback(message, opts) {
      opts = opts || {};
      this.state.modal = {
        type: 'import-feedback',
        title: opts.title || '导入提示',
        message: String(message || '识别失败，换个文件或截图试试'),
        warn: opts.warn !== false
      };
      this.renderModal();
    },

    importFeedbackModal() {
      const m = this.state.modal || {};
      return this.overlayWrap(
        '<div class="modal is-narrow import-fb-modal">' +
          '<div class="modal-head"><div><h2>' + esc(i18nText(m.title || '导入提示')) + '</h2></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body">' +
            '<div class="result-note' + (m.warn ? ' is-warn' : '') + '" style="margin:0">' + esc(m.message || '') + '</div>' +
          '</div>' +
          '<div class="modal-foot">' +
            '<button class="btn btn-primary" data-act="close">' + i18nText('知道了') + '</button>' +
          '</div>' +
        '</div>'
      );
    },

    importPreviewModal() {
      const t = this.state.transfer;
      const sem = S.activeSchedule();
      const img = t.imagePending;
      const pending = t.pending;
      if (img) {
        const isEdu = img.source === 'edu';
        const isFile = img.source === 'file';
        const curRaw = sem.sections;
        const curSecs = (curRaw && curRaw.length) ? curRaw : D.DEFAULT_SECTIONS;
        const imgChoice = img.sectionsChoice || (img.sections && img.sections.length ? 'image' : 'current');
        const rangeOf = arr => (arr && arr.length ? arr[0].start + '–' + arr[arr.length - 1].end : '');
        const optBtn = (v, label) => '<button type="button" class="btn btn-sm sec-opt' + (v === imgChoice ? ' btn-primary' : ' btn-ghost') + '" data-act="image-sections" data-choice="' + v + '" aria-pressed="' + (v === imgChoice ? 'true' : 'false') + '">' + esc(label) + '</button>';
        const opts = [];
        let activeSecLabel = '沿用当前课表（' + curSecs.length + ' 节 · ' + rangeOf(curSecs) + '）';
        if (img.sections && img.sections.length) {
          const lb = (isEdu ? '按教务系统作息' : (isFile ? '按文件识别作息' : '按图片识别')) + '（' + img.sections.length + ' 节 · ' + rangeOf(img.sections) + '）';
          opts.push(optBtn('image', lb));
          if (imgChoice === 'image') activeSecLabel = lb;
        }
        D.SECTION_PRESETS.forEach(pr => {
          const lb = pr.name + '（' + rangeOf(pr.sections) + '）';
          opts.push(optBtn(pr.id, lb));
          if (imgChoice === pr.id) activeSecLabel = lb;
        });
        opts.push(optBtn('current', '沿用当前课表（' + curSecs.length + ' 节 · ' + rangeOf(curSecs) + '）'));
        const customLb = img.customSections && img.customSections.length ? ('自定义（' + img.customSections.length + ' 节 · ' + rangeOf(img.customSections) + '）') : '自定义时间…';
        opts.push(optBtn('custom', customLb));
        if (imgChoice === 'custom') activeSecLabel = customLb;
        const slotCount = img.courses.reduce((n, c) => n + c.sessions.length, 0);
        const summaryHead = isEdu ? '教务系统读取到 ' : (isFile ? '文件识别到 ' : '图片识别到 ');
        return this.overlayWrap(
          '<div class="modal import-prev-modal">' +
            '<div class="modal-head"><div><h2>' + i18nText('核对识别结果') + '</h2><p>' + summaryHead + img.courses.length + ' 门课、' + slotCount + ' 个时间段</p></div>' +
            '<button class="close" data-act="cancel-image" aria-label="关闭">' + ICON.x + '</button></div>' +
            '<div class="modal-body">' +
              (!isEdu && !isFile ? '<div class="tr-img-hint">' + i18nText('识别结果可能不准确，请手动核对调整') + '</div>' : '') +
              (img.term && img.term.start ? '<div class="tr-term">学期开始：' + esc(img.term.start) + (img.term.end ? ' · 结束：' + esc(img.term.end) : '') + '</div>' : '') +
              (img.warnings && img.warnings.length ? '<div class="tr-warn">' + esc(img.warnings.slice(0, 4).join(' ')) + '</div>' : '') +
              this.renderPreviewListHtml(img.courses, sem, 'img') +
              '<details class="sec-choice sec-choice-details"><summary class="sec-choice-title">上课时间：' + esc(activeSecLabel) + '（点此更改）</summary>' +
              '<div class="sec-choice-opts sec-opt-list">' + opts.join('') + '</div></details>' +
            '</div>' +
            '<div class="modal-foot">' +
              (isEdu && t.edu && ((t.edu.captured && t.edu.captured.length) || (t.edu.html && t.edu.html.length))
                ? '<button type="button" class="btn btn-sm btn-ghost" data-act="edu-debug-export" style="margin-right:auto">导出抓取数据</button>'
                : '') +
              '<button class="btn btn-ghost" data-act="cancel-image">算了</button>' +
              '<button class="btn" data-act="confirm-image-replace"' + (!img.courses.length ? ' disabled' : '') + '>覆盖当前课表</button>' +
              '<button class="btn btn-primary" data-act="confirm-image"' + (!img.courses.length ? ' disabled' : '') + '>写入新课表</button>' +
            '</div>' +
          '</div>'
        );
      }
      if (pending) {
        const slotCount = pending.courses.reduce((n, c) => n + c.sessions.length, 0);
        return this.overlayWrap(
          '<div class="modal import-prev-modal">' +
            '<div class="modal-head"><div><h2>' + i18nText('核对 CSV 课表') + '</h2><p>解析到 ' + pending.courses.length + ' 门课、' + slotCount + ' 个时间段</p></div>' +
            '<button class="close" data-act="cancel-csv" aria-label="关闭">' + ICON.x + '</button></div>' +
            '<div class="modal-body">' +
              (pending.warnings.length ? '<div class="tr-warn">' + esc(pending.warnings.slice(0, 3).join(' ')) + (pending.warnings.length > 3 ? '…' : '') + '</div>' : '') +
              (pending.courses.length ? this.renderPreviewListHtml(pending.courses, sem, 'csv') : '<div class="result-note is-warn">没有解析出课程。</div>') +
            '</div>' +
            '<div class="modal-foot">' +
              '<button class="btn btn-ghost" data-act="cancel-csv">算了</button>' +
              (pending.courses.length
                ? '<button class="btn" data-act="confirm-csv-replace">覆盖当前课表</button>' +
                  '<button class="btn btn-primary" data-act="confirm-csv">写入新课表</button>'
                : '') +
            '</div>' +
          '</div>'
        );
      }
      return '';
    },

    transferView(sem) {
      const t = this.state.transfer;
      const tab = (t.tab === 'share' || t.tab === 'backup') ? t.tab : 'import';
      const undoNote = this.state.lastImportUndo
        ? '<div class="result-note transfer-undo"><span>' + esc(i18nText('刚刚完成了一次导入，如有误可一键撤销')) + '</span>' +
          '<button type="button" class="btn btn-sm" data-act="undo-import">' + esc(i18nText('撤销本次导入')) + '</button></div>'
        : '';
      /* 仅在进行中（非错误）时在页面保留轻状态条；识别错误与识别成功预览均通过弹窗展示 */
      const busyNote = (t.message && !t.warn)
        ? '<div class="result-note">' + esc(t.message) + '</div>' : '';

      const Edu = global.SakuraEdu;
      const natEdu = global.SakuraNative;
      const eduOk = !!(Edu && natEdu && natEdu.eduAvailable && natEdu.eduAvailable());
      const edu = t.edu || {};
      const eduProto = edu.protocol || t.eduProtocol || (S.settings.eduLast && S.settings.eduLast.protocol) || 'qz';
      const eduUrl = t.eduUrl || (S.settings.eduLast && S.settings.eduLast.url) || '';
      const eduDetected = Edu ? Edu.detectProtocol(eduUrl) : '';
      const eduActiveProto = eduDetected || eduProto;
      const eduBusy = edu.step === 'login' || edu.step === 'fetching';
      const isGeneric = eduActiveProto !== 'qz' && eduActiveProto !== 'zf_new';
      const eduReport = (edu.step === 'error' && ((edu.captured && edu.captured.length) || (edu.html && edu.html.length)))
        ? (() => {
            const parts = [];
            if (edu.captured && edu.captured.length) parts.push('抓到 ' + edu.captured.length + ' 个接口响应');
            if (edu.html && edu.html.length) parts.push('页面 HTML 已捕获（约 ' + Math.round(edu.html.length / 1024) + ' KB）');
            return '<div class="tool-hint">' + esc(parts.join(' · ')) + '</div>';
          })()
        : '';
      const eduMsg = edu.step === 'login'
        ? '<div class="result-note">' + (isGeneric
          ? '已打开教务登录页：登录成功后，请打开课表页面、等它加载出来，再点右上角「完成登录，读取课表」。'
          : '已打开教务系统登录页：在学校页面登录成功后，点右上角「完成登录，读取课表」。') + '</div>'
        : (edu.step === 'fetching' ? '<div class="result-note">正在读取教务系统课表和作息时间…</div>' : eduReport);
      const eduManualOpen = !!(this.state.eduManualOpen || eduUrl || edu.step === 'error');
      const eduHasDebug = !!((edu.captured && edu.captured.length) || (edu.html && edu.html.length));
      const eduDebugBar = eduHasDebug
        ? '<div class="edu-actions">' +
            (edu.step === 'error' ? '<button class="btn btn-sm" data-act="edu-clear">清除登录状态</button>' : '') +
            '<button class="btn btn-sm" data-act="edu-debug-export">导出抓取数据</button>' +
          '</div>'
        : '';
      const eduCard = '<section class="tool" data-feature-card="edu">' +
        '<div class="tool-head"><div class="tool-ico">' + ICON.week + '</div><div><h3>从教务系统导入</h3>' +
        '<p>在 App 里登录学校教务系统，直接读取课表、节次时间和开学日期；账号密码只填在学校官方页面里。</p></div></div>' +
        '<div class="edu-form">' +
          '<button type="button" class="btn btn-sm btn-primary school-pick-btn" data-act="open-schools">' + ICON.search + ' 选择学校（自动填地址）</button>' +
          '<button type="button" class="btn btn-sm edu-manual-toggle" data-act="edu-toggle-manual" aria-expanded="' + (eduManualOpen ? 'true' : 'false') + '">' + i18nText('手动填写教务处地址') + '</button>' +
          (eduManualOpen
            ? '<div class="edu-manual-panel">' +
                '<div class="edu-proto">' +
                  EDU_PROTO_OPTIONS
                    .map(p => '<button type="button" class="btn btn-sm edu-proto-btn' + (eduActiveProto === p[0] ? ' is-on' : '') + '" data-act="edu-protocol" data-protocol="' + p[0] + '" aria-pressed="' + (eduActiveProto === p[0] ? 'true' : 'false') + '">' + p[1] + '</button>').join('') +
                '</div>' +
                '<div class="edu-url-row">' +
                  '<input class="input" data-tr="eduUrl" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(eduUrl) + '" placeholder="教务系统地址，例如 https://jw.jnu.edu.cn">' +
                  '<button type="button" class="btn btn-sm edu-paste-btn" data-act="edu-paste-url">' + i18nText('粘贴') + '</button>' +
                '</div>' +
                (eduDetected
                  ? '<div class="edu-detect-note is-ok" id="edu-detect-note">' + i18nText('已识别为') + '：' + i18nText(eduProtoLabel(eduDetected)) + '</div>'
                  : '<div class="edu-detect-note" id="edu-detect-note"></div>') +
                '<div class="edu-actions">' +
                  '<button class="btn btn-sm btn-primary edu-login-btn" data-act="edu-login"' + (!eduOk || eduBusy ? ' disabled' : '') + '>' + ICON.upload + ' ' + (edu.step === 'fetching' ? '正在读取…' : i18nText('进入网址')) + '</button>' +
                '</div>' +
              '</div>'
            : '') +
          eduDebugBar +
        '</div>' +
        (eduOk ? '' : '<div class="tool-hint">网页版受浏览器跨域限制，暂不支持直连；请用下面的文件 / 图片 / CSV 导入，或在安卓 App 里使用。</div>') +
        eduMsg +
        '</section>';

      const smartCard = '<section class="tool" data-feature-card="smart">' +
        '<div class="tool-head"><div class="tool-ico">' + ICON.upload + '</div><div><h3>智能识别课程表（文件 / 图片 / CSV / 主流课表）</h3>' +
        '<p>上传 PDF / Word / Excel / CSV / 课表截图，或 WakeUp、拾光、小爱、超级、纯纯、嘎嘎课程表与 ICS 导出文件，自动按格式分流。</p></div></div>' +
        '<div class="drop" data-act="pick-file" data-target="smart"><b>选择文件、主流课表导出文件或课表截图（自动分流）</b>支持 .pdf .docx .xlsx .xls .csv .wakeup_schedule .json .ics .txt 与 JPG / PNG</div>' +
        '<div class="tool-foot"><button class="btn btn-sm btn-primary" data-act="pick-file" data-target="smart">' + ICON.upload + ' 选文件 / 截图</button>' +
        '<button class="btn btn-sm" data-act="template-csv" data-feature-csv="1">' + ICON.download + ' 下 CSV 模板</button>' +
        (global.SakuraAI && global.SakuraAI.configured()
          ? (this.offlineOcrAvailable() ? '<button class="btn btn-sm" data-act="pick-image-offline">离线识别</button>' : '')
          : (this.nativeOcrAvailable()
            ? '<span class="tool-hint">未配置 AI 也能用：安卓版会用本机离线识别（不联网）</span>'
            : (this.desktopOcrAvailable()
              ? '<span class="tool-hint">未配置 AI 也能用：桌面版会用本机离线识别（不联网）</span>'
              : '<span class="tool-hint">未配置 AI？选图片会带你一步步配置</span>'))) + '</div>' +
        '<details class="tr-csv-details" data-feature-csv="1"><summary>手动粘贴 CSV 文本</summary>' +
          '<textarea class="textarea" data-tr="csv" placeholder="课程,教师,教室,星期,开始节次,结束节次,周次,备注&#10;数据结构,张明,教A302,周一,1,2,1-16,">' + esc(t.csv) + '</textarea>' +
          '<div class="tool-foot"><button class="btn btn-sm btn-primary" data-act="parse-csv">解析预览</button></div>' +
        '</details>' +
      '</section>';

      const shareCard = '<section class="tool" data-feature-card="share">' +
        '<div class="tool-head"><div class="tool-ico">' + ICON.share + '</div><div><h3>分享码</h3>' +
        '<p>把整张课表（含节次时间、开学日期、外观）压成一段文字或二维码，发给同学即可，不经过服务器。</p></div></div>' +
        '<textarea class="textarea" data-tr="code" placeholder="在这里粘贴同学的分享码，或者点「生成」。">' + esc(t.code) + '</textarea>' +
        '<div class="tool-foot"><button class="btn btn-sm" data-act="gen-share">' + ICON.refresh + ' 生成我的</button>' +
        '<button class="btn btn-sm" data-act="gen-qr">' + ICON.qr + ' 二维码</button>' +
        '<button class="btn btn-sm" data-act="copy-share">复制</button>' +
        '<button class="btn btn-sm btn-primary" data-act="import-share">导入这段码</button>' +
        '<button class="btn btn-sm" data-act="open-compare-multi">共同空课对比</button></div>' +
      '</section>';

      const exportCard = '<section class="tool" data-feature-card="export">' +
        '<div class="tool-head"><div class="tool-ico">' + ICON.download + '</div><div><h3>导出课表</h3>' +
        '<p>导出为表格给 Excel / WPS，或导出 ICS 导入系统日历。</p></div></div>' +
        '<div class="code-hint">CSV · 每行一个时间段，Excel / WPS 直接打开</div>' +
        '<div class="code-hint">XLS · Excel 表格，中文不乱码，Excel / WPS 打开</div>' +
        '<div class="code-hint">ICS · 导入系统日历，提醒交给日历也行</div>' +
        '<div class="tool-foot"><button class="btn btn-sm" data-act="export-csv" data-feature-btn="csv">导出 CSV</button>' +
        '<button class="btn btn-sm" data-act="export-xls" data-feature-btn="xls">导出 XLS</button>' +
        '<button class="btn btn-sm" data-act="export-ics" data-feature-btn="ics">导出 ICS</button></div>' +
      '</section>';

      const tabOrder = ['import', 'share'];
      const tabIdx = Math.max(0, tabOrder.indexOf(tab));
      const tabBtn = (id, label) =>
        '<button type="button" class="' + (tab === id ? 'is-active' : '') + '" data-act="transfer-tab" data-tab="' + id + '" aria-pressed="' + (tab === id ? 'true' : 'false') + '">' + i18nText(label) + '</button>';
      const tabBar = '<div class="seg tr-tabs tr-tabs-2" id="tr-tabs">' +
        '<i class="tr-tab-pill" id="tr-tab-pill" style="transform:translateX(' + (tabIdx * 100) + '%)"></i>' +
        tabBtn('import', '导入课表') +
        tabBtn('share', '分享与导出') +
      '</div>';

      return tabBar + undoNote + busyNote +
        '<div class="tr-swipe-viewport" id="tr-swipe-viewport">' +
          '<div class="tr-swipe-track" id="tr-swipe-track" style="transform:translateX(-' + (tabIdx * 100) + '%)">' +
            '<div class="tr-pane" data-tab="import">' + eduCard + smartCard + '</div>' +
            '<div class="tr-pane" data-tab="share">' + shareCard + exportCard + '</div>' +
          '</div>' +
        '</div>' +
        '<input type="file" accept=".csv,text/csv" data-file="csv" hidden>' +
        '<input type="file" accept=".json,application/json" data-file="json" hidden>' +
        '<input type="file" accept=".pdf,.docx,.xlsx,.doc,.xls,.txt,.text,.md,.csv,.wakeup_schedule,.json,.ics,text/plain,application/json,image/*" data-file="smart" hidden>' +
        '<input type="file" accept="image/*" data-file="image" hidden>';
    },

    /* ---------------------- 导入后的新课表配置流程 ---------------------- */

    /* 从当前节次推导智能调整的初始参数：时长 / 课间取最常见的值，三个板块取各自首尾节次 */
    deriveSmartParams(sections) {
      const list = (sections && sections.length ? sections : D.DEFAULT_SECTIONS).map(s => ({
        start: s.start, end: s.end, sm: D.hmToMin(s.start), em: D.hmToMin(s.end)
      })).filter(s => s.sm != null && s.em != null && s.em > s.sm);
      const tally = arr => {
        const m = {};
        arr.forEach(v => { m[v] = (m[v] || 0) + 1; });
        let best = 0, bestN = 0;
        Object.keys(m).forEach(k => { if (m[k] > bestN) { bestN = m[k]; best = Number(k); } });
        return best;
      };
      const duration = tally(list.map(s => s.em - s.sm)) || 45;
      const gaps = [];
      for (let i = 1; i < list.length; i++) {
        const gap = list[i].sm - list[i - 1].em;
        if (gap >= 0 && gap <= 60) gaps.push(gap);
      }
      const breakMin = gaps.length ? tally(gaps) : 10;
      const blocks = [
        { start: '08:00', end: '11:40' },
        { start: '13:30', end: '18:00' },
        { start: '19:00', end: '22:20' }
      ];
      const groups = [[], [], []];
      list.forEach(s => {
        const h = Math.floor(s.sm / 60);
        groups[h < 12 ? 0 : (h < 18 ? 1 : 2)].push(s);
      });
      groups.forEach((g, i) => {
        if (!g.length) return;
        g.sort((a, b) => a.sm - b.sm);
        blocks[i] = { start: D.minToHM(g[0].sm), end: D.minToHM(g[g.length - 1].em) };
      });
      return { duration: duration || 45, breakMin, blocks };
    },

    /* 从当前节次推导「按时段快速生成」初始参数（上午/下午/晚上各自开始时间与节数 + 每节/小课间/大课间） */
    deriveFlowGen(sections) {
      const sp = this.deriveSmartParams(sections);
      const list = (sections && sections.length ? sections : D.DEFAULT_SECTIONS).map(s => ({
        sm: D.hmToMin(s.start), em: D.hmToMin(s.end)
      })).filter(s => s.sm != null && s.em != null && s.em > s.sm).sort((a, b) => a.sm - b.sm);
      const groups = [[], [], []];
      /* 优先按大空档（≥ 35 分钟，即午休/晚饭）切分三段，兜底再按小时判断 */
      let gi = 0;
      for (let i = 0; i < list.length; i++) {
        if (i > 0) {
          const g = list[i].sm - list[i - 1].em;
          if (g >= 35 && gi < 2) {
            gi = list[i].sm >= 17 * 60 + 30 ? 2 : gi + 1;
          } else if (gi === 0 && list[i].sm >= 12 * 60 + 30) {
            gi = 1;
          } else if (gi === 1 && list[i].sm >= 18 * 60) {
            gi = 2;
          }
        }
        groups[gi].push(list[i]);
      }
      const defaults = [
        { start: '08:00', count: 4 },
        { start: '13:30', count: 4 },
        { start: '19:00', count: 3 }
      ];
      const blocks = groups.map((g, i) => {
        if (!g.length) return { start: defaults[i].start, count: 0 };
        g.sort((a, b) => a.sm - b.sm);
        return { start: D.minToHM(g[0].sm), count: g.length };
      });
      let bigBreakMin = 20;
      const bigGaps = [];
      for (let i = 1; i < list.length; i++) {
        const gap = list[i].sm - list[i - 1].em;
        if (gap > sp.breakMin && gap <= 45) bigGaps.push(gap);
      }
      if (bigGaps.length) bigBreakMin = bigGaps[0];
      return { duration: sp.duration || 45, breakMin: sp.breakMin, bigBreakMin, blocks };
    },

    /* 按「每节时长 + 小课间 + 大课间（每 2 节后）+ 上午/下午/晚上开始时间与节数」精确生成节次 */
    buildFlowSections(gen) {
      const duration = Math.max(10, Math.min(180, Number(gen && gen.duration) || 45));
      const breakMin = Math.max(0, Math.min(60, Number(gen && gen.breakMin) || 0));
      const bigBreakMin = Math.max(0, Math.min(60, Number(gen && gen.bigBreakMin) || 0));
      const blocks = (gen && Array.isArray(gen.blocks)) ? gen.blocks : [];
      const out = [];
      for (let bi = 0; bi < blocks.length; bi++) {
        const b = blocks[bi];
        const cnt = Math.max(0, Math.min(10, Math.round(Number(b && b.count) || 0)));
        if (!cnt) continue;
        let cur = D.hmToMin(b.start);
        if (cur == null) return { ok: false, error: '开始时间格式不对', sections: [] };
        for (let j = 0; j < cnt; j++) {
          const end = cur + duration;
          if (end >= 24 * 60) return { ok: false, error: '部分节次超过了 24:00', sections: [] };
          out.push({ no: out.length + 1, start: D.minToHM(cur), end: D.minToHM(end) });
          if (j < cnt - 1) {
            const gap = (bigBreakMin > 0 && j % 2 === 1) ? bigBreakMin : breakMin;
            cur = end + gap;
          }
        }
      }
      if (!out.length) return { ok: false, error: '至少保留 1 节课', sections: [] };
      if (out.length > 20) return { ok: false, error: '总节数不能超过 20 节', sections: [] };
      return { ok: true, sections: out };
    },

    /* 校验导入向导第 2 步的节次表：时间重叠 / 倒序 / 少于已导入课程的最大节次 */
    validateFlowSections(sections, scheduleId) {
      const list = Array.isArray(sections) ? sections : [];
      const rowErrors = {};
      let prevEnd = -1;
      list.forEach((s, i) => {
        const sm = D.hmToMin(s.start);
        const em = D.hmToMin(s.end);
        if (sm == null || em == null || em <= sm) {
          rowErrors[i] = '结束早于开始';
        } else if (prevEnd >= 0 && sm < prevEnd) {
          rowErrors[i] = '与上一节重叠';
        }
        if (em != null) prevEnd = em;
      });
      let maxCourseSec = 0;
      S.coursesOf(scheduleId).forEach(c => {
        (c.sessions || []).forEach(s => {
          maxCourseSec = Math.max(maxCourseSec, Number(s.end) || Number(s.start) || 0);
        });
      });
      const tooFew = maxCourseSec > list.length;
      const ok = list.length > 0 && Object.keys(rowErrors).length === 0 && !tooFew;
      return { ok, rowErrors, maxCourseSec, tooFew };
    },

    /* 导入完成后进入 2 步配置向导：第 1 步课表名与开始周数，第 2 步上课时间核对 */
    startImportFlow(opts) {
      opts = opts || {};
      const sem = S.schedule(opts.scheduleId) || S.activeSchedule();
      const draft = sem.sections.map(s => ({ no: s.no, start: s.start, end: s.end }));
      this.state.secDraft = { id: sem.id, sections: draft };
      this.state.importFlow = {
        scheduleId: sem.id,
        hasOwnTime: !!opts.hasOwnTime,
        ownSections: opts.hasOwnTime ? draft.map(s => ({ ...s })) : null,
        termMissing: !!opts.termMissing,
        step: 'basic',
        name: sem.name,
        totalWeeks: sem.totalWeeks,
        gen: this.deriveFlowGen(draft),
        genOpen: false,
        returnFromTerm: false
      };
      this.state.modal = { type: 'import-flow' };
      this.renderModal();
    },

    /* 智能识别（PDF / Word / Excel / 文本）导入：进入统一可编辑预览（支持异常标黄、微调与覆盖/新建选择） */
    completeSmartImport(fileName, result) {
      const courses = (result && result.courses) || [];
      if (!courses.length) { this.toast('没识别出课程，换个文件试试', true); return; }
      const baseName = String(fileName || '').replace(/\.(pdf|docx?|xlsx?|xls|txt|text|md|csv|wakeup_schedule|ics|json)$/i, '').trim() || '导入课表';
      const recSections = (result && result.sections) || null;
      const term = (result && result.term) || null;
      this.state.transfer.imagePending = {
        source: 'file',
        fileName: baseName,
        courses: courses,
        sections: recSections && recSections.length ? recSections : null,
        term: term && term.start ? term : null,
        warnings: (result && result.warnings) || [],
        sectionsChoice: recSections && recSections.length ? 'image' : 'current'
      };
      this.state.transfer.prevExpand = '';
      this.state.transfer.message = null;
      this.state.transfer.warn = false;
      this.render(true);
      this.openImportPreview();
      this.toast('识别到 ' + courses.length + ' 门课，核对后点写入');
    },

    /* 把流程里的名称 / 周数写回课表（切步骤、去学期设置、关闭流程时都会先落盘） */
    commitFlowBasic() {
      const f = this.state.importFlow;
      if (!f) return;
      const sem = S.schedule(f.scheduleId);
      if (!sem) return;
      const name = String(f.name || '').trim().slice(0, 30) || '我的课表';
      const weeks = Math.max(1, Math.min(30, Number(f.totalWeeks) || sem.totalWeeks || 18));
      f.name = name;
      f.totalWeeks = weeks;
      if (sem.name !== name || sem.totalWeeks !== weeks) S.updateSchedule(sem.id, { name, totalWeeks: weeks });
    },

    syncFlowFromSchedule() {
      const f = this.state.importFlow;
      if (!f) return;
      const sem = S.schedule(f.scheduleId);
      if (!sem) return;
      f.name = sem.name;
      f.totalWeeks = sem.totalWeeks;
      f.termMissing = false;
    },

    /* 把节次写回课表；节数变少时把越界课程时段夹回有效范围。返回 { clamped, badIdx } */
    applySections(semId, sections) {
      const list = sections.map((s, i) => ({ no: i + 1, start: s.start, end: s.end }));
      let badIdx = -1;
      for (let i = 1; i < list.length; i++) {
        if (D.hmToMin(list[i].start) < D.hmToMin(list[i - 1].start)) { badIdx = i; break; }
      }
      S.updateSchedule(semId, { sections: list, sectionsPreset: 0 });
      let clamped = 0;
      S.coursesOf(semId).forEach(c => {
        const beyond = c.sessions.some(s => Number(s.start) > list.length || Number(s.end) > list.length);
        if (!beyond) return;
        S.upsertCourse({
          id: c.id, scheduleId: c.scheduleId, name: c.name, teacher: c.teacher,
          location: c.location, color: c.color, note: c.note, sessions: c.sessions
        });
        clamped++;
      });
      return { clamped, badIdx };
    },

    finishImportFlow() {
      const f = this.state.importFlow;
      if (!f) return;
      this.commitFlowBasic();
      const createdId = f.scheduleId;
      const draft = this.state.secDraft && this.state.secDraft.id === createdId ? this.state.secDraft.sections : null;
      let clamped = 0;
      if (draft && draft.length) clamped = this.applySections(createdId, draft).clamped;
      const count = S.coursesOf(createdId).length;
      this.state.importFlow = null;
      this.state.secDraft = null;
      this.state.modal = null;
      this.renderModal();
      this.state.week = currentWeek(S.activeSchedule());
      /* 轻量非阻塞收尾卡（支持一键开提醒 / 了解小组件 / 跳过） */
      this.state.importDoneCard = { scheduleId: createdId, count, clamped };
      this.render(true);
      if (clamped) {
        this.toast('新课表已配置完成，' + clamped + ' 门课超出新节数，已夹到最后一节', true);
      } else if (S.schedules.length > 1) {
        this.toastUndo('已导入 ' + count + ' 门课程', () => {
          if (S.schedules.length > 1) {
            S.deleteSchedule(createdId);
            this.state.importDoneCard = null;
            this.state.week = currentWeek(S.activeSchedule());
            this.render(true);
          }
        });
      }
    },

    /* 回到导入配置流程（从「修改周数和起始开学日」设置页返回） */
    backToImportFlow() {
      const f = this.state.importFlow;
      if (!f) return false;
      f.returnFromTerm = false;
      this.syncFlowFromSchedule();
      this.state.settingsPage = null;
      this.state.view = 'week';
      this.state.modal = { type: 'import-flow' };
      this.render();
      this.renderModal();
      return true;
    },

    flowSmartResult(f) {
      return D.smartSections(f.smart);
    },

    flowSmartPreviewHtml(f) {
      const res = this.flowSmartResult(f);
      const chips = res.sections.map((s, i) =>
        '<span class="flow-chip"><b>' + (i + 1) + '</b>' + esc(s.start) + '–' + esc(s.end) + '</span>').join('');
      if (!res.ok) {
        return '<div class="flow-preview is-bad" id="flow-smart-preview">' +
          '<div class="flow-preview-head"><b>' + i18nText('排不出来') + '</b><span>' + esc(i18nText(res.error || '')) + '</span></div></div>';
      }
      const bbNote = (res.bigBreaks && res.bigBreaks.length)
        ? '<div class="flow-bbnote">' + i18nText('自动识别大课间') + '：' +
          res.bigBreaks.map(x => i18nText('第 ' + x.after + ' 节后 · ' + x.minutes + ' 分钟')).join('；') + '</div>'
        : '';
      return '<div class="flow-preview" id="flow-smart-preview">' +
        '<div class="flow-preview-head"><b>' + i18nText('共 ' + res.total + ' 节') + '</b>' +
        '<span>' + i18nText('确认后进入精确调整页，逐节确认') + '</span></div>' +
        bbNote +
        '<div class="flow-chips">' + chips + '</div></div>';
    },

    /* 智能调整输入时只刷新预览与按钮状态，不重建弹窗（避免输入框失焦） */
    patchFlowSmart() {
      const f = this.state.importFlow;
      if (!f) return;
      const res = this.flowSmartResult(f);
      const box = $('#flow-smart-preview');
      if (box) box.outerHTML = this.flowSmartPreviewHtml(f);
      res.counts.forEach((n, i) => {
        const el = $('[data-flow-count="' + i + '"]');
        if (el) el.textContent = i18nText(n + ' 节');
      });
      const btn = $('[data-act="flow-smart-confirm"]');
      if (btn) btn.disabled = !res.ok;
      if (global.SakuraI18n) global.SakuraI18n.apply($('#modal-root'));
    },

    importFlowModal() {
      const f = this.state.importFlow;
      if (!f) return '';
      const sem = S.schedule(f.scheduleId) || S.activeSchedule();
      const d = this.ensureSectionDraft();
      const totalSteps = 2;
      const stepNo = f.step === 'basic' ? 1 : 2;
      const sub = f.step === 'basic'
        ? i18nText('确认课表名称、当前第几周与开学日期')
        : i18nText('核对每节课的上下课时间，确保提醒准确');
      const head = '<div class="modal-head"><div><b>' + i18nText('新课表设置') + '</b>' +
        '<span>' + sub + ' · ' + stepNo + ' / ' + totalSteps + '</span></div>' +
        '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>';

      let body = '';
      if (f.step === 'basic') {
        const totalW = Math.max(1, Math.min(30, Number(f.totalWeeks) || sem.totalWeeks || 18));
        const now = new Date();
        const calcWeek = Math.max(1, Math.min(totalW, D.weekOf(sem, now)));
        const curWeekOpts = Array.from({ length: totalW }, (_, i) => i + 1).map(n =>
          '<option value="' + n + '"' + (n === calcWeek ? ' selected' : '') + '>' + i18nText('第 ' + n + ' 周') + '</option>').join('');
        const opts = Array.from({ length: 30 }, (_, i) => i + 1).map(n =>
          '<option value="' + n + '"' + (n === totalW ? ' selected' : '') + '>' + i18nText(n + ' 周') + '</option>').join('');
        const sdObj = D.parseYMD(sem.startDate);
        const notMonday = !!(sdObj && sdObj.getDay() !== 1);
        const todayWd = D.WEEKDAYS[(now.getDay() + 6) % 7];
        const liveText = i18nText('按当前设置，今天是第 ' + calcWeek + ' 周') + ' · ' + i18nText(todayWd) +
          '（' + i18nText('第 1 周从 ' + sem.startDate + ' 开始') + '）';
        body = '<div class="modal-body flow-body">' +
          '<label class="flow-field"><span>' + i18nText('课表名称') + '</span>' +
          '<input class="input" data-flow="name" maxlength="30" value="' + esc(f.name) + '" placeholder="' + esc(i18nText('我的课表')) + '"></label>' +
          '<div class="flow-row"><div class="flow-row-label"><b>' + i18nText('现在是第几周') + '</b>' +
          '<span>' + i18nText('选完自动推算第 1 周周一，不用翻日历') + '</span></div>' +
          '<select class="select" data-flow="curWeek" aria-label="' + esc(i18nText('现在是第几周')) + '">' + curWeekOpts + '</select></div>' +
          '<div class="flow-row flow-date-row">' +
            '<div class="flow-date-top"><div class="flow-row-label"><b>' + i18nText('开学日期') + '</b>' +
            '<span>' + esc(sem.startDate) + (f.termMissing ? ' · ' + i18nText('未识别到开学日期，已默认本周一') : '') + '</span></div>' +
            '<input class="input flow-date-input" type="date" data-flow="startDate" value="' + esc(sem.startDate) + '" aria-label="' + esc(i18nText('开学日期')) + '"></div>' +
            '<div class="flow-quick-days">' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="flow-pick-monday" data-offset="-1">' + i18nText('上周一') + '</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="flow-pick-monday" data-offset="0">' + i18nText('本周一') + '</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="flow-pick-monday" data-offset="1">' + i18nText('下周一') + '</button>' +
            '</div>' +
          '</div>' +
          (notMonday
            ? '<div class="flow-monday-warn"><span>' + i18nText('这天不是周一，周次可能偏移') + '</span>' +
              '<button type="button" class="btn btn-sm" data-act="flow-align-monday">' + i18nText('对齐到该周周一') + '</button></div>'
            : '') +
          '<div class="flow-row"><div class="flow-row-label"><b>' + i18nText('学期总周数') + '</b>' +
          '<span>' + i18nText('周次选择器会出现 1 到这一周') + '</span></div>' +
          '<select class="select" data-flow="weeks" aria-label="' + esc(i18nText('学期周数')) + '">' + opts + '</select></div>' +
          '<div class="flow-week-live">' + esc(liveText) + '</div>' +
          '</div>' +
          '<div class="modal-foot"><button class="btn btn-ghost" data-act="close">' + i18nText('稍后设置') + '</button>' +
          (f.hasOwnTime ? '<button class="btn" data-act="flow-quick-finish">' + i18nText('直接完成') + '</button>' : '') +
          '<button class="btn btn-primary" data-act="flow-next">' + i18nText(f.hasOwnTime ? '下一步：核对时间' : '下一步：设置上课时间') + '</button></div>';
      } else {
        const list = d.sections;
        const val = this.validateFlowSections(list, f.scheduleId);
        const gen = f.gen || this.deriveFlowGen(list);
        f.gen = gen;
        const names = ['上午', '下午', '晚上'];
        const myTpl = this.loadMySectionsTemplate();
        const presetsHtml = '<div class="flow-presets">' +
          (f.ownSections && f.ownSections.length
            ? '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="own">' + i18nText('已识别作息') + '</button>'
            : '') +
          (myTpl
            ? '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="mine">' + i18nText('我的作息') + '</button>'
            : '') +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="p800">8:00 开课</button>' +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="p820">8:20 开课</button>' +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="p830">8:30 开课</button>' +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="default">默认 13 节</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-act="flow-save-mine">' + i18nText('存为我的作息') + '</button>' +
        '</div>';
        const genBlocksHtml = (gen.blocks || []).map((b, i) =>
          '<div class="flow-gen-row">' +
            '<b>' + i18nText(names[i] || ('第 ' + (i + 1) + ' 段')) + '</b>' +
            '<input class="input" type="time" value="' + esc(b.start || '08:00') + '" data-flow="gen-start" data-bi="' + i + '" aria-label="' + esc(names[i] + '开始') + '">' +
            '<label class="flow-gen-cnt"><span>' + i18nText('节数') + '</span><input class="input" type="number" inputmode="numeric" min="0" max="10" value="' + Number(b.count || 0) + '" data-flow="gen-count" data-bi="' + i + '"></label>' +
          '</div>').join('');
        const genPanel = '<div class="flow-gen-details flow-gen-open">' +
          '<div class="flow-gen-title">' + i18nText('按时段设置上课时间（上午 / 下午 / 晚上分开算）') + '</div>' +
          '<div class="flow-gen-body">' +
            '<div class="flow-gen-blocks">' + genBlocksHtml + '</div>' +
            '<div class="flow-grid3">' +
              '<label class="flow-field"><span>' + i18nText('每节时长') + '</span><div class="flow-unit"><input class="input" type="number" inputmode="numeric" min="10" max="180" value="' + Number(gen.duration) + '" data-flow="gen-dur"><i>' + i18nText('分') + '</i></div></label>' +
              '<label class="flow-field"><span>' + i18nText('小课间') + '</span><div class="flow-unit"><input class="input" type="number" inputmode="numeric" min="0" max="60" value="' + Number(gen.breakMin) + '" data-flow="gen-brk"><i>' + i18nText('分') + '</i></div></label>' +
              '<label class="flow-field"><span>' + i18nText('大课间(每2节)') + '</span><div class="flow-unit"><input class="input" type="number" inputmode="numeric" min="0" max="60" value="' + Number(gen.bigBreakMin) + '" data-flow="gen-big"><i>' + i18nText('分') + '</i></div></label>' +
            '</div>' +
            '<button type="button" class="btn btn-sm btn-primary" data-act="flow-gen-apply">' + i18nText('生成时间表') + '</button>' +
          '</div></div>';

        const tooFewWarn = val.tooFew
          ? '<div class="flow-monday-warn is-err"><span>' + i18nText('你的课表用到了第 ' + val.maxCourseSec + ' 节，目前只有 ' + list.length + ' 节') + '</span>' +
            '<button type="button" class="btn btn-sm" data-act="flow-pad-sections">' + i18nText('补齐到 ' + val.maxCourseSec + ' 节') + '</button></div>'
          : '';
        const errCount = Object.keys(val.rowErrors).length;
        const orderWarn = errCount
          ? '<div class="flow-monday-warn is-err"><span>' + i18nText('有 ' + errCount + ' 节课的时间存在重叠或倒序，请先点右侧「调整」修正') + '</span></div>'
          : '';

        const grouped = [[], [], []];
        list.forEach((s, i) => {
          const sm = D.hmToMin(s.start);
          const h = sm != null ? Math.floor(sm / 60) : 8;
          grouped[h < 12 ? 0 : (h < 18 ? 1 : 2)].push({ s, i });
        });
        const listHtml = grouped.map((g, gi) => {
          if (!g.length) return '';
          return '<div class="flow-sec-group">' +
            '<div class="flow-sec-gtitle">' + i18nText(names[gi]) + ' · ' + i18nText(g.length + ' 节') + '</div>' +
            g.map(({ s, i }) => {
              const sm = D.hmToMin(s.start);
              const em = D.hmToMin(s.end);
              const dur = (sm != null && em != null && em > sm) ? (em - sm) : 0;
              const err = val.rowErrors[i];
              return '<div class="flow-sec-row' + (err ? ' is-bad' : '') + '">' +
                '<span class="flow-sec-no">' + i18nText('第 ' + (i + 1) + ' 节') + '</span>' +
                '<span class="flow-sec-time">' + esc(s.start) + ' – ' + esc(s.end) +
                (dur ? ' <small>(' + dur + i18nText('分') + ')</small>' : '') +
                (err ? ' <em class="flow-sec-err">' + i18nText(err) + '</em>' : '') + '</span>' +
                '<button class="btn btn-sm btn-ghost" data-act="open-section-time" data-i="' + i + '">' + i18nText('调整') + '</button>' +
              '</div>';
            }).join('') +
          '</div>';
        }).join('');

        body = '<div class="modal-body flow-body">' +
          presetsHtml +
          genPanel +
          tooFewWarn + orderWarn +
          '<div class="flow-sec-bar"><span>' + i18nText('共 ' + list.length + ' 节') + '</span>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-act="open-section-count">' + i18nText('调整节数') + '</button></div>' +
          '<div class="flow-sec-list">' + listHtml + '</div>' +
          '</div>' +
          '<div class="modal-foot"><button class="btn btn-ghost" data-act="flow-back">' + i18nText('上一步') + '</button>' +
          '<button class="btn btn-primary" data-act="flow-finish"' + (val.ok ? '' : ' disabled') + '>' + i18nText('确认并完成') + '</button></div>';
      }
      return this.overlayWrap('<div class="modal flow-modal">' + head + body + '</div>');
    },

    /* ---------------------- 课程时间（滚轮编辑） ---------------------- */

    ensureSectionDraft() {
      const sem = S.activeSchedule();
      const cur = this.state.secDraft;
      if (!cur || cur.id !== sem.id) {
        this.state.secDraft = {
          id: sem.id,
          sections: sem.sections.map(s => ({ no: s.no, start: s.start, end: s.end }))
        };
      }
      return this.state.secDraft;
    },

    nativeOcrAvailable() {
      const nat = global.SakuraNative;
      return !!(nat && nat.ocrAvailable && nat.ocrAvailable());
    },

    desktopOcrAvailable() {
      return !!(this.state.desktopOcr && global.electronOcr && typeof global.electronOcr.recognize === 'function');
    },

    offlineOcrAvailable() {
      return this.nativeOcrAvailable() || this.desktopOcrAvailable();
    },

    /* 离线 OCR 专用图像预处理：
       1. 在原始配色上提取彩色课程卡片矩形 detectOcrCells（防无边框跨节卡片被腰斩）；
       2. 低清截图平滑超分至 ~2000px 宽，长截图独立限制高 <=4400px 防止横向被压窄；
       3. 深色模式截图（中位亮度 <96）自动反相为白底黑字；
       4. 高光锚定幂次墨迹增强（只加深灰字与边缘，不截断浅色高光）。 */
    prepareOcrImage(file) {
      const unreadable = () => new Error('图片读不出来，换 JPG / PNG 试试');
      return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type || '')) {
          reject(new Error('请选择图片文件'));
          return;
        }
        const processImg = img => {
          const sw = img.naturalWidth || img.width || 1;
          const sh = img.naturalHeight || img.height || 1;
          let scale = 1;
          if (sw >= 240 && sw < 1800) {
            scale = Math.min(2.4, 2000 / sw, 4400 / Math.max(1, sh));
          }
          if (sw * scale > 2200) scale = 2200 / sw;
          if (sh * scale > 4400) scale = Math.min(scale, 4400 / sh);
          const w = Math.max(1, Math.round(sw * scale));
          const h = Math.max(1, Math.round(sh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);

          let cells = [];
          try {
            const imgData = ctx.getImageData(0, 0, w, h);
            const data = imgData.data;
            const TI = global.SakuraImport;
            if (TI && TI.detectOcrCells && w >= 120 && h >= 120) {
              cells = TI.detectOcrCells(data, w, h);
            }
            const totalPx = w * h;
            if (totalPx >= 1600) {
              const stride = Math.max(1, Math.floor(totalPx / 2400));
              const samples = [];
              for (let p = 0; p < totalPx; p += stride) {
                const idx = p * 4;
                samples.push((data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8);
              }
              samples.sort((a, b) => a - b);
              const medLum = samples[samples.length >> 1] || 200;
              const isDark = medLum < 96;
              if (isDark) {
                for (let i = 0; i < data.length; i += 4) {
                  data[i] = 255 - data[i];
                  data[i + 1] = 255 - data[i + 1];
                  data[i + 2] = 255 - data[i + 2];
                }
              }
              const bgLum = Math.max(180, isDark
                ? (255 - (samples[Math.floor(samples.length * 0.1)] || 30))
                : (samples[Math.floor(samples.length * 0.9)] || 245));
              const thresh = bgLum - 10;
              for (let i = 0; i < data.length; i += 4) {
                const r = data[i], g = data[i + 1], b = data[i + 2];
                const lum = (r * 77 + g * 150 + b * 29) >> 8;
                if (lum < thresh && lum > 0) {
                  const target = Math.pow(lum / bgLum, 1.42) * bgLum;
                  const ratio = Math.max(0.35, Math.min(1, target / lum));
                  data[i] = Math.round(r * ratio);
                  data[i + 1] = Math.round(g * ratio);
                  data[i + 2] = Math.round(b * ratio);
                }
              }
              ctx.putImageData(imgData, 0, 0);
            }
          } catch (e) { /* Canvas 像素读取受限时退回原图直出 */ }
          return { dataUrl: canvas.toDataURL('image/jpeg', 0.95), cells, width: w, height: h };
        };
        const load = (src, revoke, fallback) => {
          const img = new Image();
          img.onload = () => {
            try {
              const out = processImg(img);
              if (revoke) URL.revokeObjectURL(src);
              resolve(out);
            } catch (e) {
              if (revoke) URL.revokeObjectURL(src);
              reject(e);
            }
          };
          img.onerror = () => {
            if (revoke) URL.revokeObjectURL(src);
            if (fallback) fallback();
            else reject(unreadable());
          };
          img.src = src;
        };
        load(URL.createObjectURL(file), true, () => {
          const fr = new FileReader();
          fr.onload = () => load(String(fr.result || ''), false, null);
          fr.onerror = () => reject(unreadable());
          fr.readAsDataURL(file);
        });
      });
    },

    async runOfflineOcr(file) {
      const TI = global.SakuraImport;
      if (!TI || !TI.parseOcrTimetable) throw new Error('识别模块没加载');
      const prep = await this.prepareOcrImage(file);
      let ocr = null;
      if (this.nativeOcrAvailable()) {
        ocr = await global.SakuraNative.ocrImage(prep.dataUrl);
      } else if (this.desktopOcrAvailable()) {
        ocr = await global.electronOcr.recognize(prep.dataUrl);
      } else {
        throw new Error('当前设备不支持离线图片识别');
      }
      if (ocr && Array.isArray(prep.cells) && prep.cells.length && !ocr.cells) {
        if (ocr.width && prep.width && Math.abs(ocr.width - prep.width) > 4) {
          const sx = ocr.width / prep.width;
          const sy = (ocr.height || prep.height) / prep.height;
          ocr.cells = prep.cells.map(c => ({
            x: Math.round(c.x * sx),
            y: Math.round(c.y * sy),
            w: Math.max(1, Math.round(c.w * sx)),
            h: Math.max(1, Math.round(c.h * sy))
          }));
        } else {
          ocr.cells = prep.cells;
        }
      }
      const result = TI.parseOcrTimetable(ocr, S.activeSchedule().totalWeeks);
      if (!result || !result.courses || !result.courses.length) {
        const hint = result && result.warnings && result.warnings.length ? result.warnings[0] : '没识别出课程，换一张更清晰的课表截图试试';
        throw new Error(hint);
      }
      return result;
    },

    handleImageFile(file, forceOffline) {
      if (!file) return;
      if (!/^image\//.test(file.type || '')) {
        this.toast('请选择图片文件', true);
        return;
      }
      const AI = global.SakuraAI;
      const aiOn = !!(AI && AI.configured());
      const offOn = this.offlineOcrAvailable();
      if (!aiOn && !offOn) {
        this.state.modal = { type: 'image-ai-guide' };
        this.renderModal();
        return;
      }
      const applyResult = (result, viaFallback) => {
        if (viaFallback) {
          result.warnings = ['AI 识图未成功，已自动改用本机离线识别。'].concat(result.warnings || []);
        }
        this.state.transfer.imagePending = result;
        this.state.transfer.message = null;
        this.state.transfer.warn = false;
        if (this.state.view === 'transfer') this.render(true);
        this.openImportPreview();
        this.toast((viaFallback ? '已自动改用本机离线识别，识别到 ' : '识别到 ') + result.courses.length + ' 门课');
      };
      const applyError = err => {
        this.state.transfer.imagePending = null;
        const msg = (err && err.message) || '识别失败';
        this.state.transfer.message = msg;
        this.state.transfer.warn = true;
        if (this.state.view === 'transfer') this.render(true);
        this.openImportFeedback(msg, { title: '图片识别未成功' });
      };
      if (forceOffline || !aiOn) {
        this.state.transfer.message = '正在本机识别图片…';
        this.state.transfer.warn = false;
        this.state.transfer.imagePending = null;
        if (this.state.view === 'transfer') this.render(true);
        this.runOfflineOcr(file).then(r => applyResult(r, false)).catch(applyError);
        return;
      }
      this.state.transfer.message = '正在识别图片…';
      this.state.transfer.warn = false;
      this.state.transfer.imagePending = null;
      if (this.state.view === 'transfer') this.render(true);
      this.compressImage(file)
        .then(dataUrl => AI.recognizeImage(dataUrl, S.activeSchedule().totalWeeks))
        .then(r => applyResult(r, false))
        .catch(aiErr => {
          if (!offOn) { applyError(aiErr); return; }
          /* 已配置纯文本 AI（如 deepseek-chat）或网络波动时，自动回退本机离线 OCR */
          this.state.transfer.message = '正在本机识别图片…';
          if (this.state.view === 'transfer') this.render(true);
          this.runOfflineOcr(file).then(r => applyResult(r, true)).catch(() => applyError(aiErr));
        });
    },

    /* 图片压缩：长边不超过 maxSide（默认 1600），统一转 JPEG，减少上传体积 */
    compressImage(file, maxSide, quality) {
      const unreadable = () => new Error('图片读不出来，换 JPG / PNG 试试');
      return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type || '')) {
          reject(new Error('请选择图片文件'));
          return;
        }
        const draw = img => {
          const sw = img.naturalWidth || img.width || 1;
          const sh = img.naturalHeight || img.height || 1;
          const scale = Math.min(1, (maxSide || 1600) / Math.max(sw, sh));
          const w = Math.max(1, Math.round(sw * scale));
          const h = Math.max(1, Math.round(sh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          /* 透明 PNG 转 JPEG 会变黑，先铺白底 */
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', quality || 0.82);
        };
        const load = (src, revoke, fallback) => {
          const img = new Image();
          img.onload = () => {
            try {
              const out = draw(img);
              if (revoke) URL.revokeObjectURL(src);
              resolve(out);
            } catch (e) {
              if (revoke) URL.revokeObjectURL(src);
              reject(e);
            }
          };
          img.onerror = () => {
            if (revoke) URL.revokeObjectURL(src);
            if (fallback) fallback();
            else reject(unreadable());
          };
          img.src = src;
        };
        /* 部分安卓 WebView 加载不了 blob: 图片，失败时回退到 FileReader 的 data: URL */
        load(URL.createObjectURL(file), true, () => {
          const fr = new FileReader();
          fr.onload = () => load(String(fr.result || ''), false, null);
          fr.onerror = () => reject(unreadable());
          fr.readAsDataURL(file);
        });
      });
    },

    timetablePanel() {
      const d = this.ensureSectionDraft();
      const first = d.sections[0] || { start: '08:00', end: '08:45' };
      const last = d.sections[d.sections.length - 1] || first;
      const rows = d.sections.map((s, i) =>
        '<div class="row sec-row"><div class="row-label"><b>第 ' + (i + 1) + ' 节</b>' +
        '<em class="sec-time">' + esc(s.start) + ' – ' + esc(s.end) + '</em></div>' +
        '<div class="row-control"><button class="btn btn-sm" data-act="open-section-time" data-i="' + i + '">调整</button></div></div>'
      ).join('');
      return '<section class="panel"><div class="panel-head"><div><h2>课程时间</h2>' +
        '<p>调整总节数与每节起止时间，保存后立刻应用到课表、提醒和日历。</p></div></div>' +
        '<div class="row sec-row"><div class="row-label"><b>一天 ' + d.sections.length + ' 节</b>' +
        '<em class="sec-time">' + esc(first.start) + ' 开始 · ' + esc(last.end) + ' 结束</em></div>' +
        '<div class="row-control"><button class="btn btn-sm btn-primary" data-act="open-section-count">调整节数</button></div></div>' +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>每节时间</h2><p>点「调整」用滚轮选择开始和结束的时、分。</p></div></div>' +
        rows + '</section>' +
        '<div class="timetable-foot">' +
        '<button class="btn btn-primary" data-act="save-sections">保存并应用</button>' +
        '<button class="btn btn-ghost" data-act="reset-draft-sections">恢复默认</button>' +
        '</div>';
    },

    /* ----------------------------- 账号与同步 ----------------------------- */

    syncModule() {
      return global.SakuraSync || null;
    },

    syncInputs() {
      const root = $('#app') || document;
      const get = (k, raw) => {
        const el = root.querySelector('[data-sync="' + k + '"]');
        return el ? (raw ? el.value : el.value.trim()) : '';
      };
      return {
        endpoint: get('endpoint'),
        name: get('name'),
        password: get('password', true),
        recovery: get('recovery'),
        newPassword: get('newPassword', true),
        confirmPassword: get('confirmPassword', true)
      };
    },

    /** 跑一个网络动作，统一把服务端错误码翻成人话 */
    syncRun(fn) {
      const self = this;
      const SY = self.syncModule();
      if (!SY) { self.toast('同步模块没加载', true); return; }
      Promise.resolve()
        .then(() => fn(self, SY))
        .catch(e => self.toast(SY.describe(e), true));
    },

    accountPanel() {
      const SY = this.syncModule();
      const head = (title, note) =>
        '<section class="panel"><div class="panel-head"><div><h2>' + title + '</h2>' +
        (note ? '<p>' + note + '</p>' : '') + '</div></div>';

      if (!SY) {
        return head('账号与同步', '同步模块没有加载，检查 scripts 是否完整。') + '</section>';
      }

      const s = SY.status();
      const fmt = ts => (ts ? new Date(ts).toLocaleString() : '—');

      if (s.signedIn) {
        return head('已登录 · ' + esc(s.name), '课表在本机加密后才上传，服务端只存密文，看不到内容。') +
          '<div class="row sec-row"><div class="row-label"><b>云端版本</b>' +
          '<em class="sec-time">' + (s.rev ? '第 ' + s.rev + ' 版' : '还没上传') + '</em></div>' +
          '<div class="row-control"><span class="sync-dot"></span></div></div>' +
          '<div class="row sec-row"><div class="row-label"><b>上次上传</b>' +
          '<em class="sec-time">' + esc(fmt(s.lastUpload)) + '</em></div></div>' +
          '<div class="row sec-row"><div class="row-label"><b>上次下载</b>' +
          '<em class="sec-time">' + esc(fmt(s.lastDownload)) + '</em></div></div>' +
          '<div class="row sec-row"><div class="row-label"><b>服务器</b>' +
          '<em class="sec-time">' + esc(s.endpoint) + '</em></div></div>' +
          '</section>' +

          head('同步', '上传会覆盖云端；下载会用云端整份替换本机课表（背景图只在本机，不上传也不被覆盖）。') +
          '<div class="sync-actions">' +
          '<button class="btn btn-primary" data-act="sync-upload">上传当前课表</button>' +
          '<button class="btn" data-act="sync-download">从云端恢复</button>' +
          '</div></section>' +

          head('账号', '退出只断开本机；注销会把云端的备份一起删掉。') +
          '<div class="row is-stack"><div class="row-label"><b>确认密码</b>' +
          '<em class="sec-time">注销前需要再输一次</em></div>' +
          '<div class="row-control"><input class="input" type="password" data-sync="confirmPassword" autocomplete="current-password"></div></div>' +
          '<div class="sync-actions">' +
          '<button class="btn btn-ghost" data-act="sync-logout">退出登录</button>' +
          '<button class="btn btn-danger" data-act="sync-remove">注销并删除云端数据</button>' +
          '</div></section>';
      }

      return head('账号与同步', '把课表加密后备份到自己的服务器。换手机时登录一次就能取回，服务端看不到课表内容。') +
        '<div class="row is-stack"><div class="row-label"><b>服务器地址</b>' +
        '<em class="sec-time">填你自己部署的 Worker 地址</em></div>' +
        '<div class="row-control"><input class="input" data-sync="endpoint" value="' + esc(s.endpoint) +
        '" placeholder="https://sakura-sync.xxx.workers.dev" autocomplete="off" spellcheck="false"></div></div>' +
        '<div class="row is-stack"><div class="row-label"><b>用户名</b>' +
        '<em class="sec-time">3–24 位，字母、数字、下划线或中文</em></div>' +
        '<div class="row-control"><input class="input" data-sync="name" autocomplete="username" spellcheck="false"></div></div>' +
        '<div class="row is-stack"><div class="row-label"><b>密码</b>' +
        '<em class="sec-time">至少 8 位；忘了只能用恢复码找回</em></div>' +
        '<div class="row-control"><input class="input" type="password" data-sync="password" autocomplete="current-password"></div></div>' +
        '<div class="sync-actions">' +
        '<button class="btn btn-primary" data-act="sync-register">注册新账号</button>' +
        '<button class="btn" data-act="sync-login">登录</button>' +
        '</div></section>' +

        head('忘记密码', '用注册时保存的恢复码取回数据，并顺便设置新密码。') +
        '<div class="row is-stack"><div class="row-label"><b>恢复码</b>' +
        '<em class="sec-time">5 组，每组 4 位，横线可以不打</em></div>' +
        '<div class="row-control"><input class="input" data-sync="recovery" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false"></div></div>' +
        '<div class="row is-stack"><div class="row-label"><b>新密码</b></div>' +
        '<div class="row-control"><input class="input" type="password" data-sync="newPassword" autocomplete="new-password"></div></div>' +
        '<div class="sync-actions">' +
        '<button class="btn" data-act="sync-recover">用恢复码找回</button>' +
        '</div></section>';
    },

    recoveryModal() {
      const m = this.state.modal || {};
      return this.overlayWrap(
        '<div class="modal"><div class="modal-head"><div><b>保存你的恢复码</b>' +
        '<span>忘记密码时，只有它能取回课表</span></div>' +
        '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body"><p class="recovery-code">' + esc(m.code || '') + '</p>' +
        '<p class="term-date-hint">抄到纸上或存进密码管理器。这串码只显示这一次，服务端只存它的哈希，也给不回来。</p></div>' +
        '<div class="modal-foot"><button class="btn btn-primary" data-act="close">我已保存</button></div></div>'
      );
    },

    sectionCountModal() {
      const m = this.state.modal || {};
      const d = this.ensureSectionDraft();
      const cur = Math.max(1, Math.min(20, Number(m.value) || d.sections.length));
      const list = Array.from({ length: 20 }, (_, i) => i + 1);
      return this.overlayWrap(
        '<div class="modal term-date-modal">' +
        '<div class="modal-head"><div><b>一天几节课</b><span>1–20 节，只影响当前这张课表</span></div>' +
        '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body"><div class="wheel-row">' +
        '<div class="wheel" data-wheel="count" data-value="' + cur + '">' +
        '<label>节数</label><div class="wheel-scroll"><div class="wheel-list">' +
        list.map(v => '<div class="wheel-item' + (v === cur ? ' is-sel' : '') + '" data-v="' + v + '">' + v + '</div>').join('') +
        '</div></div></div>' +
        '</div><p class="term-date-hint">增加节数会按上一节的时长顺延，减少会从末尾截掉。</p></div>' +
        '<div class="modal-foot"><button class="btn btn-ghost" data-act="close">取消</button>' +
        '<button class="btn btn-primary" data-act="apply-section-count">确认</button></div>' +
        '</div>'
      );
    },

    sectionTimeModal() {
      const m = this.state.modal || {};
      const d = this.ensureSectionDraft();
      const idx = Math.max(0, Math.min(d.sections.length - 1, Number(m.index) || 0));
      const cur = d.sections[idx] || { start: '08:00', end: '08:45' };
      const parse = v => {
        const p = String(v || '').split(':');
        return [Math.max(0, Math.min(23, Number(p[0]) || 0)), Math.max(0, Math.min(59, Number(p[1]) || 0))];
      };
      const [sh, sm] = parse(cur.start);
      const [eh, em] = parse(cur.end);
      const hours = Array.from({ length: 24 }, (_, i) => i);
      const mins = Array.from({ length: 60 }, (_, i) => i);
      const wheel = (key, list, sel, label) =>
        '<div class="wheel" data-wheel="' + key + '" data-value="' + sel + '">' +
        '<label>' + label + '</label>' +
        '<div class="wheel-scroll"><div class="wheel-list">' +
        list.map(v => '<div class="wheel-item' + (v === sel ? ' is-sel' : '') + '" data-v="' + v + '">' +
          String(v).padStart(2, '0') + '</div>').join('') +
        '</div></div></div>';
      return this.overlayWrap(
        '<div class="modal term-date-modal">' +
        '<div class="modal-head"><div><b>第 ' + (idx + 1) + ' 节</b><span>上下滑动选择时和分，滚到中间即选中</span></div>' +
        '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body">' +
        '<div class="term-block"><div class="term-block-label">开始</div>' +
        '<div class="wheel-row">' + wheel('sh', hours, sh, '时') + wheel('sm', mins, sm, '分') + '</div></div>' +
        '<div class="term-block"><div class="term-block-label">结束</div>' +
        '<div class="wheel-row">' + wheel('eh', hours, eh, '时') + wheel('em', mins, em, '分') + '</div></div>' +
        '<label class="sec-shift-opt"><input type="checkbox" id="sec-shift-next" checked> <span>同步顺延本时段后续节次</span></label>' +
        '</div>' +
        '<div class="modal-foot"><button class="btn btn-ghost" data-act="close">取消</button>' +
        '<button class="btn btn-primary" data-act="apply-section-time" data-i="' + idx + '">确认</button></div>' +
        '</div>'
      );
    },

  });
})(window);
