/* ============================================================================
 * ui-actions.js — 动作分发、配置流程动作、账号同步动作与定时器（由 ui.js 拆出）
 * 依赖 ui.js 暴露的 global.SakuraUIKit（共享辅助与 UI 主对象），通过 Object.assign 挂回 SakuraUI。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const K = global.SakuraUIKit;
  const {
    D, S, $, esc, pad2, copyText, THEMES, PALETTE_PRESETS, CUSTOM_FONT_KEY, APP_VERSION, ICON, currentWeek, i18nText, download, openLink
  } = K;

  Object.assign(K.UI, {
    /* ----------------------------- 动作分发 ----------------------------- */

    action(act, el, e) {
      switch (act) {
        case 'nav': {
          const view = el.dataset.view;
          /* 已在当前页时重复点击底部导航：不刷新、不动、不触发动画 */
          if (view === this.state.view) break;
          this.closeModal();
          /* 从导入配置流程里跳去别的页面：视为放弃配置，把名称 / 周数落盘后结束流程 */
          if (this.state.importFlow) {
            this.commitFlowBasic();
            this.state.importFlow = null;
            this.state.secDraft = null;
          }
          this.state.view = view;
          if (view === 'settings') { this.state.settingsPage = null; this.state.setQuery = ''; }
          if (view === 'week') this.state.week = currentWeek(S.activeSchedule());
          this.render(false, { useCache: true });
          /* 立即重置滚动到顶部，避免被全局 scroll-behavior: smooth 拖成斜向「往左上/右上刷新」 */
          try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (err) { window.scrollTo(0, 0); }
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
          /* 底部图标点击动画：render 重建后给对应 tab 加 is-anim 触发 CSS 动画 */
          const navView = view;
          requestAnimationFrame(() => {
            const tab = $('.tab[data-view="' + navView + '"]');
            if (tab) {
              tab.classList.add('is-anim');
              setTimeout(() => tab.classList.remove('is-anim'), 820);
            }
          });
          break;
        }
        case 'backtop': {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          const sc = document.querySelector('.board-scroll');
          if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' });
          break;
        }
        case 'open-ai': {
          const AI = global.SakuraAI;
          if (!AI || !AI.configured()) {
            this.toast('先去「个人 → AI 助手」填好 API Key');
            this.state.view = 'settings';
            this.state.settingsPage = 'ai';
            this.closeModal();
            this.render();
            window.scrollTo(0, 0);
            return;
          }
          this.state.modal = { type: 'ai' };
          if (!this.state.aiChat) this.state.aiChat = { history: [], reply: '', preview: [], errors: [], busy: false, applied: 0 };
          this.renderModal();
          break;
        }
        case 'ai-send': {
          const t = $('#ai-text');
          const text = t ? String(t.value || '').trim() : '';
          if (!text) return;
          const AI = global.SakuraAI;
          if (!AI) return;
          const st = this.state.aiChat || (this.state.aiChat = { history: [], reply: '', preview: [], errors: [], busy: false, applied: 0 });
          st.history.push({ role: 'user', content: text });
          st.busy = true; st.reply = ''; st.preview = []; st.errors = []; st.applied = 0;
          if (t) t.value = '';
          this.aiRender();
          const prior = st.history.slice(0, -1).map(m => ({ role: m.role, content: m.content }));
          AI.chat(text, prior)
            .then(res => {
              st.busy = false;
              st.reply = res.reply;
              st.errors = res.resolved.errors || [];
              st.preview = res.resolved.preview || [];
              st.history.push({ role: 'assistant', content: res.reply });
              this.aiRender();
            })
            .catch(err => {
              st.busy = false;
              st.errors = [(err && err.message) || '出错了，稍后再试'];
              this.aiRender();
            });
          break;
        }
        case 'ai-confirm': {
          const st = this.state.aiChat;
          const AI = global.SakuraAI;
          if (!st || !AI || !st.preview.length) return;
          const n = AI.apply(st.preview);
          st.applied = n;
          st.preview = [];
          this.toast('已应用 ' + n + ' 处改动');
          this.render(true);
          this.aiRender();
          break;
        }
        case 'ai-cancel': {
          const st = this.state.aiChat;
          if (st) { st.preview = []; }
          this.aiRender();
          break;
        }
        case 'ai-undo': {
          const AI = global.SakuraAI;
          const ok = AI && AI.undo();
          this.toast(ok ? '已撤销本次改动' : '撤销失败');
          const st = this.state.aiChat;
          if (st) st.applied = 0;
          this.render(true);
          this.aiRender();
          break;
        }
        case 'ai-test': {
          const out = $('#ai-test-result');
          const AI = global.SakuraAI;
          if (!AI) return;
          if (out) out.textContent = i18nText('测试中…');
          AI.test()
            .then(r => { if (out) out.textContent = '✓ ' + i18nText(r.reply || '连接成功'); })
            .catch(e => { if (out) out.textContent = '✗ ' + i18nText((e && e.message) || '失败'); });
          break;
        }
        case 'reset-colors':
          S.updateStyle({ colorHue: null, colorFollow: 0, colorSat: 190, blockFill: 62 });
          this.render(true);
          this.toast('配色已恢复原样');
          break;
        case 'pick-bg': {
          const f = this.ensureBgInput();
          f.value = '';
          f.click();
          break;
        }
        case 'clear-bg':
          S.updateSettings({ bgImage: '' });
          this.render(true);
          this.toast('已移除背景图');
          break;
        case 'week-prev': this.shiftWeek(-1); break;
        case 'week-next': this.shiftWeek(1); break;
        case 'week-today': {
          const sem = S.activeSchedule();
          const st = sem.style || {};
          const wf = Math.max(1, Math.min(sem.totalWeeks, Number(st.weekFrom) || 1));
          const wt = Math.max(wf, Math.min(sem.totalWeeks, Number(st.weekTo) || sem.totalWeeks));
          this.state.week = Math.max(wf, Math.min(wt, currentWeek(sem)));
          this.render();
          break;
        }
        case 'tip-dismiss': S.updateSettings({ onboarded: true }); this.render(true); break;
        case 'week-pick': this.openWeek(); break;
        case 'goto-week': this.state.week = Number(el.dataset.week); this.closeModal(); this.state.view = 'week'; this.render(); break;
        case 'goto-course': {
          const course = S.course(el.dataset.id);
          if (!course) break;
          const first = course.sessions.slice().sort((a, b) => a.weeks[0] - b.weeks[0])[0];
          const sem = S.activeSchedule();
          this.state.week = first ? Math.max(1, Math.min(sem.totalWeeks, first.weeks[0])) : this.state.week;
          this.state.view = 'week';
          this.state.flashId = course.id;
          this.closeModal();
          this.render();
          break;
        }
        case 'open-add': this.openCourse(); break;
        case 'open-add-menu': this.state.modal = { type: 'add-menu' }; this.renderModal(); break;
        case 'term-date-confirm': {
          const get = key => { const s = $('[data-wheel="' + key + '"]'); return s ? Number(s.dataset.value) : NaN; };
          const year = get('year') || new Date().getFullYear();
          const month = Math.min(12, Math.max(1, get('month') || 9));
          const maxDay = new Date(year, month, 0).getDate();
          const day = Math.min(maxDay, Math.max(1, get('day') || 1));
          const startDate = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
          const patch = { startDate: startDate };
          const endToggle = $('[data-term-end-toggle]');
          if (endToggle && endToggle.checked) {
            const ey = get('eyear') || year;
            const em = Math.min(12, Math.max(1, get('emonth') || 7));
            const maxEDay = new Date(ey, em, 0).getDate();
            const ed = Math.min(maxEDay, Math.max(1, get('eday') || 1));
            const endDate = ey + '-' + String(em).padStart(2, '0') + '-' + String(ed).padStart(2, '0');
            const sd = D.parseYMD(startDate), edd = D.parseYMD(endDate);
            if (sd && edd) {
              const w = Math.round(D.daysBetween(sd, edd) / 7) + 1;
              if (w >= 1 && w <= 30) patch.totalWeeks = w;
            }
          }
          S.updateSchedule(S.activeSchedule().id, patch);
          this.toast('开学日期设为 ' + startDate);
          this.closeModal();
          /* 设置完开学日期后立即按新日期刷新当前周，避免停留在导入时的第 1 周 */
          this.state.week = currentWeek(S.activeSchedule());
          if (this.state.view === 'week') this.render();
          break;
        }
        case 'add-at': this.openCourse(null, Number(el.dataset.day), Number(el.dataset.sec)); break;
        case 'open-detail': this.openDetail(el.dataset.id); break;
        case 'close': this.closeModal(); break;
        case 'perm-request-all': this.requestAllPermissions(); break;
        case 'perm-request': this.requestPermission(el.dataset.perm); break;
        case 'open-search': this.openSearch(); break;
        case 'open-schedules': this.openSchedules(); break;
        case 'open-schedule-new': this.state.modal = { type: 'schedule-new' }; this.renderModal(); break;
        case 'activate-schedule':
          S.setActive(el.dataset.id);
          this.state.week = currentWeek(S.activeSchedule());
          this.closeModal();
          this.render();
          this.toast('已切到「' + S.activeSchedule().name + '」');
          break;
        /* 课表列表末尾的垃圾桶：先弹确认，确认才删，取消不删 */
        case 'ask-del-schedule': {
          const s = S.schedule(el.dataset.id);
          if (!s) break;
          if (S.schedules.length <= 1) { this.toast('至少留一张课表', true); break; }
          this.state.modal = { type: 'confirm-del-schedule', id: s.id };
          this.renderModal();
          break;
        }
        case 'cancel-del-schedule':
          this.openSchedules();
          break;
        case 'confirm-del-schedule': {
          const id = el.dataset.id || (this.state.modal && this.state.modal.id);
          const s = S.schedule(id);
          if (!s) { this.openSchedules(); break; }
          const name = s.name;
          const wasActive = S.activeSchedule().id === id;
          if (!S.deleteSchedule(id)) { this.toast('至少留一张课表', true); break; }
          if (wasActive) {
            this.state.week = currentWeek(S.activeSchedule());
            if (this.state.view === 'today') this.state.view = 'week';
          }
          this.render();
          this.openSchedules();
          this.toast('已删除课表「' + name + '」');
          break;
        }
        case 'switch-schedule':
          S.setActive(el.dataset.id);
          this.state.week = currentWeek(S.activeSchedule());
          this.render();
          break;
        case 'share-week-image': this.shareWeekImage(); break;
        case 'menu-export': {
          this.openPopMenu(el, [
            { title: '导出图片', items: [
              { label: '导出课表图 / 锁屏壁纸', icon: ICON.share, act: 'share-week-image' }
            ]},
            { title: '导出文件', items: [
              { label: '导出 CSV', icon: ICON.download, act: 'export-csv' },
              { label: '导出 XLS', icon: ICON.download, act: 'export-xls' },
              { label: '导出 ICS', icon: ICON.download, act: 'export-ics' }
            ]},
            { title: '分享码', items: [
              { label: '生成分享码', icon: ICON.refresh, act: 'menu-share-gen' },
              { label: '复制分享码', icon: ICON.copy, act: 'copy-share' },
              { label: '分享码二维码', icon: ICON.qr, act: 'gen-qr' },
              { label: '导入分享码', icon: ICON.upload, act: 'menu-share-import' }
            ]}
          ]);
          break;
        }
        case 'menu-share-gen': {
          this.state.view = 'transfer';
          this.state.transfer.tab = 'share';
          this.render(true);
          this.action('gen-share', {});
          break;
        }
        case 'menu-share-import': {
          this.state.view = 'transfer';
          this.state.transfer.tab = 'share';
          this.render(true);
          break;
        }
        case 'menu-add': {
          const items = [
            { label: '手动添加课程', icon: ICON.plus, act: 'open-add' },
            { label: '导入课表', icon: ICON.upload, act: 'nav', attrs: 'data-view="transfer"' }
          ];
          if (this.feat('ai') && global.SakuraAI && global.SakuraAI.configured()) {
            items.push({ label: 'AI 助手', icon: ICON.ai, act: 'open-ai' });
          }
          this.openPopMenu(el, [{ items }]);
          break;
        }
        case 'menu-schedules': {
          const activeId = S.activeSchedule().id;
          const schedItems = S.schedules.map(sc => ({
            label: sc.name,
            noI18n: true,
            active: sc.id === activeId,
            act: 'switch-schedule',
            attrs: 'data-id="' + esc(sc.id) + '"'
          }));
          const manageItems = [{ label: '新建 / 管理课表', icon: ICON.edit, act: 'open-schedules' }];
          if (S.schedules.length >= 2) manageItems.push({ label: '共同空课对比', icon: ICON.list, act: 'open-compare-multi' });
          this.openPopMenu(el, [
            { title: '切换课表', items: schedItems },
            { title: '管理与工具', items: manageItems }
          ]);
          break;
        }
        case 'exp-img-mode':
          if (this.state.exportImg) {
            this.state.exportImg.mode = el.dataset.mode === 'standard' ? 'standard' : 'wallpaper';
            this.refreshExportImagePreview();
          }
          break;
        case 'export-image-save': this.saveExportImage(); break;
        case 'apply-palette': {
          const p = PALETTE_PRESETS.find(x => x.id === el.dataset.palette);
          if (!p) break;
          const sem = S.activeSchedule();
          const list = S.coursesOf(sem.id);
          list.forEach((c, idx) => {
            S.upsertCourse({ ...c, color: p.colors[idx % p.colors.length] });
          });
          S.updateStyle({ colorHue: null, colorFollow: 0, paletteId: p.id });
          this.render(true);
          break;
        }
        case 'pick-font': {
          let inp = document.getElementById('font-file');
          if (!inp) {
            inp = document.createElement('input');
            inp.type = 'file';
            inp.id = 'font-file';
            inp.accept = '.ttf,.otf,.woff2,font/ttf,font/otf';
            inp.hidden = true;
            document.body.appendChild(inp);
          }
          inp.value = '';
          inp.click();
          break;
        }
        case 'clear-font':
          try { localStorage.removeItem(CUSTOM_FONT_KEY); } catch (e) { /* ignore */ }
          S.updateSettings({ customFontName: '' });
          this.applyCustomFont();
          this.render(true);
          this.toast('已恢复系统默认字体');
          break;
        case 'cycle-theme': {
          const cur = S.settings.theme;
          const idx = THEMES.findIndex(t => t.id === cur);
          const next = THEMES[(idx + 1) % THEMES.length].id;
          this.switchThemeSmooth(next, el);
          break;
        }
        case 'set-theme':
          this.switchThemeSmooth(el.dataset.theme, el);
          break;
        case 'settings-open':
          if (this.state.view === 'settings') {
            this.state.settingsPage = el.dataset.page || null;
            /* 每次从列表进入课程时间都从当前课表重建草稿，避免显示上一次没保存的改动 */
            if (this.state.settingsPage === 'timetable') this.state.secDraft = null;
          }
          this.render(false, { useCache: true });
          /* 立即重置滚动到顶部，避免被全局 scroll-behavior: smooth 拖成斜向「往左上/右上刷新」 */
          try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (err) { window.scrollTo(0, 0); }
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
          break;
        case 'settings-back':
          if (this.state.importFlow && this.state.importFlow.returnFromTerm) { this.backToImportFlow(); break; }
          this.state.settingsPage = null;
          this.render(false, { useCache: true });
          /* 立即重置滚动到顶部，避免被全局 scroll-behavior: smooth 拖成斜向「往左上/右上刷新」 */
          try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (err) { window.scrollTo(0, 0); }
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
          break;
        case 'settings-tab':
          this.state.settingsPage = el.dataset.tab || null;
          this.render(true);
          break;
        case 'style-color-reset':
          S.updateStyle({ [el.dataset.key]: '' });
          this.render(true);
          break;
        case 'range-preset': {
          const sem = S.activeSchedule();
          const preset = el.dataset.preset;
          if (preset === 'all-weeks') S.updateStyle({ weekFrom: 1, weekTo: sem.totalWeeks });
          if (preset === 'all-sections') S.updateStyle({ sectionFrom: 1, sectionTo: sem.sections.length });
          if (preset === 'weekdays') S.updateStyle({ dayFrom: 1, dayTo: 5 });
          if (preset === 'all-days') S.updateStyle({ dayFrom: 1, dayTo: 7 });
          const st = S.activeSchedule().style;
          const wf = Math.max(1, Math.min(sem.totalWeeks, st.weekFrom));
          const wt = Math.max(wf, Math.min(sem.totalWeeks, st.weekTo));
          this.state.week = Math.max(wf, Math.min(wt, this.state.week));
          this.render(true);
          break;
        }
        case 'pick-color':
          if (this.state.draft) {
            this.state.draft.color = el.dataset.color;
            this.updatePreview();
          }
          break;
        case 'add-session':
          this.state.draft.sessions.push({
            id: null, day: 1, start: 1, end: 2,
            weeks: Array.from({ length: S.activeSchedule().totalWeeks }, (_, i) => i + 1),
            location: '', teacher: ''
          });
          this.renderModal();
          break;
        case 'remove-session': {
          const i = Number(el.dataset.si);
          if (this.state.draft.sessions.length <= 1) { this.toast('至少留一个时间段', true); break; }
          this.state.draft.sessions.splice(i, 1);
          this.renderModal();
          break;
        }
        case 'toggle-week': {
          const i = Number(el.dataset.si), w = Number(el.dataset.week);
          const s = this.state.draft.sessions[i];
          const idx = s.weeks.indexOf(w);
          if (idx >= 0) s.weeks.splice(idx, 1); else { s.weeks.push(w); s.weeks.sort((a, b) => a - b); }
          el.classList.toggle('is-on', idx < 0);
          const sum = el.closest('.week-picker').querySelector('.sum');
          if (sum) sum.textContent = i18nText(D.summarizeWeeks(s.weeks, S.activeSchedule().totalWeeks));
          const smy = $('#form-summary');
          if (smy) smy.textContent = this.draftSummary(this.state.draft, S.activeSchedule());
          break;
        }
        case 'week-quick': {
          const i = Number(el.dataset.si), mode = el.dataset.mode;
          const total = S.activeSchedule().totalWeeks;
          const all = Array.from({ length: total }, (_, k) => k + 1);
          let weeks = all;
          if (mode === 'odd') weeks = all.filter(n => n % 2 === 1);
          if (mode === 'even') weeks = all.filter(n => n % 2 === 0);
          if (mode === 'clear') weeks = [];
          this.state.draft.sessions[i].weeks = weeks;
          this.renderModal();
          break;
        }
        case 'open-override': this.openOverride(el.dataset.id); break;
        case 'ovr-kind':
          if (this.state.overrideDraft) {
            this.state.overrideDraft.kind = el.dataset.kind;
            this.renderModal();
          }
          break;
        case 'del-override': {
          S.deleteOverride(el.dataset.id);
          if (this.state.modal && this.state.modal.type === 'override') {
            this.closeModal();
            this.render(true);
          } else {
            this.render(true);
            this.renderModal();
          }
          this.toast('这次调整删掉了');
          break;
        }
        case 'edit-course': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          this.state.draft = {
            id: c.id, scheduleId: c.scheduleId,
            name: c.name, teacher: c.teacher, location: c.location,
            note: c.note, color: c.color,
            sessions: c.sessions.map(s => ({ ...s, weeks: s.weeks.slice() }))
          };
          this.state.modal = { type: 'course' };
          this.renderModal();
          break;
        }
        case 'dup-course': {
          const c = S.duplicateCourse(el.dataset.id);
          this.closeModal();
          this.render(true);
          if (c) this.toast('复制了一份「' + c.name + '」，记得改时间');
          break;
        }
        case 'del-course': {
          const id = el.dataset.id;
          const c = S.course(id);
          this.confirm('删除「' + (c ? c.name : '这门课') + '」？', '这门课的所有时间段都会一起删掉，撤不回来。', '删除', true, () => {
            /* 采样该课程在当前周可见面板中的课程块，用课程块自身颜色播放粉尘消散 */
            const blocks = Array.from(document.querySelectorAll('.week-page .board-pane.is-current .block[data-id="' + id + '"]'));
            const targets = blocks.map(b => ({
              rect: b.getBoundingClientRect(),
              color: (c && c.color) || getComputedStyle(b).borderLeftColor || 'var(--accent)'
            })).filter(t => t.rect.width > 0 && t.rect.height > 0);
            S.deleteCourse(id);
            this.closeModal();
            if (this.state.view === 'week') this.settleWeekBoard();
            else this.render(true);
            /* 错开一帧启动粒子画布，避免与删数据/关弹窗/重建棋盘抢同一帧 */
            if (targets.length && this.dissolveRects) {
              requestAnimationFrame(() => this.dissolveRects(targets));
            }
          });
          break;
        }
        case 'shift-course': {
          const c = S.shiftCourse(el.dataset.id, Number(el.dataset.delta));
          this.closeModal();
          this.render(true);
          this.toast(c ? '周次整体' + (Number(el.dataset.delta) > 0 ? '推后' : '提前') + '了一周' : '移出学期范围，课程已移除', !c);
          break;
        }
        case 'toggle-stop-panel': {
          if (this.state.modal && (this.state.modal.type === 'detail' || this.state.modal.type === 'override')) {
            this.state.modal.stopOpen = !this.state.modal.stopOpen;
            this.renderModal();
          }
          break;
        }
        case 'stop-course': {
          const id = el.dataset.id;
          const mode = el.dataset.mode === 'delete' ? 'delete' : 'dim';
          const c = S.course(id);
          if (!c) break;
          const sem = S.schedule(c.scheduleId) || S.activeSchedule();
          const rawWeek = this.state.view === 'today' ? currentWeek(sem) : (Number(this.state.week) || currentWeek(sem));
          const curWeek = Math.max(1, Math.min(sem.totalWeeks || 18, rawWeek));
          if (mode === 'dim') {
            const nextSessions = c.sessions.map(s => ({ ...s, weeks: s.weeks.slice(), stoppedFrom: curWeek }));
            S.upsertCourse({ ...c, sessions: nextSessions });
            if (this.state.modal && (this.state.modal.type === 'detail' || this.state.modal.type === 'override')) this.state.modal.stopOpen = false;
            this.render(true);
            this.renderModal();
            this.toast('已从第 ' + curWeek + ' 周起停课（虚化保留）');
          } else {
            const nextSessions = c.sessions
              .map(s => ({ ...s, weeks: (s.weeks || []).filter(w => w < curWeek), stoppedFrom: 0 }))
              .filter(s => s.weeks.length > 0);
            if (!nextSessions.length) {
              S.deleteCourse(id);
              this.closeModal();
              this.render(true);
              this.toast('已删掉「' + c.name + '」');
            } else {
              S.upsertCourse({ ...c, sessions: nextSessions });
              this.closeModal();
              this.render(true);
              this.toast('已删掉第 ' + curWeek + ' 周及之后的课');
            }
          }
          break;
        }
        case 'resume-course': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const nextSessions = c.sessions.map(s => ({ ...s, weeks: s.weeks.slice(), stoppedFrom: 0 }));
          S.upsertCourse({ ...c, sessions: nextSessions });
          if (this.state.modal && (this.state.modal.type === 'detail' || this.state.modal.type === 'override')) this.state.modal.stopOpen = false;
          this.render(true);
          this.renderModal();
          this.toast('已恢复上课');
          break;
        }
        case 'save-exam': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const dateEl = $('#ds-ex-date');
          const date = ((dateEl || {}).value || '').trim();
          if (!date) { this.shakeEl(dateEl); this.tapFeedback('error'); this.toast('请先选择考试日期', true); break; }
          const exam = {
            date,
            start: (($('#ds-ex-start') || {}).value || '').trim(),
            end: (($('#ds-ex-end') || {}).value || '').trim(),
            room: (($('#ds-ex-room') || {}).value || '').trim(),
            seat: (($('#ds-ex-seat') || {}).value || '').trim()
          };
          S.upsertCourse({ ...c, exam });
          if (this.state.modal && this.state.modal.type === 'detail') this.state.modal.openSec = 'exam';
          this.tapFeedback('success');
          this.render(true);
          this.renderModal();
          this.toast('已保存考试安排');
          break;
        }
        case 'clear-exam': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          S.upsertCourse({ ...c, exam: null });
          if (this.state.modal && this.state.modal.type === 'detail') this.state.modal.openSec = 'exam';
          this.render(true);
          this.renderModal();
          this.toast('已清除考试安排');
          break;
        }
        case 'add-task': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const textEl = $('#ds-task-text');
          const text = ((textEl || {}).value || '').trim();
          if (!text) { this.shakeEl(textEl); this.tapFeedback('error'); this.toast('先写一点作业内容吧', true); break; }
          const due = (($('#ds-task-due') || {}).value || '').trim();
          const tasks = (c.tasks || []).concat([{ id: 't_' + Date.now().toString(36), text, due, done: false }]);
          S.upsertCourse({ ...c, tasks });
          if (this.state.modal && this.state.modal.type === 'detail') this.state.modal.openSec = 'tasks';
          this.tapFeedback('success');
          this.render(true);
          this.renderModal();
          this.toast('已添加待办');
          break;
        }
        case 'open-memo-detail': {
          this.state.modal = { type: 'memo-detail', kind: el.dataset.kind || 'memo', id: el.dataset.id, tid: el.dataset.tid || '' };
          this.renderModal();
          break;
        }
        case 'open-memo-edit': {
          this.state.modal = { type: 'memo-edit', kind: el.dataset.kind || 'memo', id: el.dataset.id || '', tid: el.dataset.tid || '' };
          this.renderModal();
          break;
        }
        case 'open-memo-import': {
          this.state.modal = { type: 'memo-import' };
          this.renderModal();
          break;
        }
        case 'memo-pick-file': {
          const fi = document.getElementById('memo-import-file');
          if (fi) {
            fi.onchange = () => {
              const f = fi.files && fi.files[0];
              if (!f) return;
              const rd = new FileReader();
              rd.onload = () => {
                const MI = global.SakuraMemoImporter;
                const parsed = MI ? MI.parseAuto(String(rd.result || ''), f.name) : { items: [] };
                if (!parsed.items || !parsed.items.length) {
                  this.toast(parsed.error || '没在这个文件里识别到任务或提醒', true);
                  return;
                }
                parsed.items.forEach(it => {
                  const m = S.addMemo({ text: it.text, note: it.note, due: it.due, dueTime: it.dueTime, priority: it.priority, pinned: it.pinned });
                  if (m && it.done) S.toggleMemo(m.id, true);
                });
                this.closeModal();
                this.render(true);
                this.syncTabBadge();
                this.toast('已导入 ' + parsed.items.length + ' 条任务（' + parsed.format.toUpperCase() + '）', true);
              };
              rd.readAsText(f, 'utf-8');
            };
            fi.click();
          }
          break;
        }
        case 'memo-import-paste': {
          const ta = document.getElementById('memo-import-text');
          const txt = ta ? String(ta.value || '').trim() : '';
          if (!txt) { this.toast('先粘贴内容或选择文件', true); break; }
          const MI = global.SakuraMemoImporter;
          const parsed = MI ? MI.parseAuto(txt, '') : { items: [] };
          if (!parsed.items || !parsed.items.length) {
            this.toast(parsed.error || '没有识别出可导入的任务', true);
            break;
          }
          parsed.items.forEach(it => {
            const m = S.addMemo({ text: it.text, note: it.note, due: it.due, dueTime: it.dueTime, priority: it.priority, pinned: it.pinned });
            if (m && it.done) S.toggleMemo(m.id, true);
          });
          this.closeModal();
          this.render(true);
          this.syncTabBadge();
          this.toast('已导入 ' + parsed.items.length + ' 条任务（' + parsed.format.toUpperCase() + '）', true);
          break;
        }
        case 'memo-pri-pick': {
          const seg = $('#me-pri-seg');
          if (!seg) break;
          const pri = String(el.dataset.pri || '0');
          seg.dataset.pri = pri;
          seg.querySelectorAll('button').forEach(b => b.classList.toggle('is-active', b.dataset.pri === pri));
          this.tapFeedback('tick');
          break;
        }
        case 'memo-chip-date': {
          const inp = $('#me-due');
          if (!inp) break;
          inp.value = el.dataset.val || '';
          const wrap = el.closest('.memo-chips');
          if (wrap) wrap.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b === el));
          this.tapFeedback('tick');
          break;
        }
        case 'memo-chip-time': {
          const inp = $('#me-time');
          if (!inp) break;
          inp.value = el.dataset.val || '';
          const wrap = el.closest('.memo-chips');
          if (wrap) wrap.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b === el));
          this.tapFeedback('tick');
          break;
        }
        case 'memo-date-toggle': {
          const box = $('#me-cal-box');
          if (!box) break;
          box.hidden = !box.hidden;
          this.tapFeedback('tick');
          break;
        }
        case 'memo-date-clear': {
          const inp = $('#me-due'), lbl = $('#me-date-lbl'), btn = $('#me-date-btn'), clr = $('#me-date-clear'), box = $('#me-cal-box');
          if (inp) inp.value = '';
          if (lbl) lbl.textContent = i18nText('点此选择日期');
          if (btn) btn.classList.remove('is-time-on');
          if (clr) clr.hidden = true;
          if (box) {
            box.hidden = true;
            box.querySelectorAll('.mc-day.is-sel').forEach(x => x.classList.remove('is-sel'));
          }
          this.tapFeedback('tick');
          break;
        }
        case 'memo-cal-nav': {
          const box = $('#me-cal-box'), inp = $('#me-due');
          if (!box) break;
          const dt = new Date(Number(box.dataset.y) || new Date().getFullYear(), (Number(box.dataset.m) || 0) + (Number(el.dataset.delta) || 0), 1);
          box.dataset.y = String(dt.getFullYear());
          box.dataset.m = String(dt.getMonth());
          box.innerHTML = this.renderMemoCal(dt.getFullYear(), dt.getMonth(), inp ? inp.value : '');
          this.tapFeedback('tick');
          break;
        }
        case 'memo-cal-pick': {
          const ymd = el.dataset.ymd || '';
          const inp = $('#me-due'), lbl = $('#me-date-lbl'), btn = $('#me-date-btn'), clr = $('#me-date-clear'), box = $('#me-cal-box');
          if (inp) inp.value = ymd;
          if (lbl) lbl.textContent = ymd;
          if (btn) btn.classList.add('is-time-on');
          if (clr) clr.hidden = false;
          if (box) box.querySelectorAll('.mc-day').forEach(x => x.classList.toggle('is-sel', x.dataset.ymd === ymd));
          this.tapFeedback('tick');
          break;
        }
        case 'memo-time-toggle': {
          const box = $('#me-time-wheel-box');
          const btn = $('#me-time-btn');
          const clr = $('#me-time-clear');
          const lbl = $('#me-time-lbl');
          if (!box || !btn) break;
          const willOpen = box.hidden;
          box.hidden = !willOpen;
          btn.dataset.enabled = '1';
          btn.classList.add('is-time-on');
          if (clr) clr.hidden = false;
          if (willOpen) {
            this.initTermWheels(box);
            const mh = box.querySelector('[data-wheel="mh"]');
            const mm = box.querySelector('[data-wheel="mm"]');
            const h = String(mh ? mh.dataset.value : new Date().getHours()).padStart(2, '0');
            const m = String(mm ? mm.dataset.value : new Date().getMinutes()).padStart(2, '0');
            if (lbl) lbl.textContent = h + ':' + m;
            requestAnimationFrame(() => this.initTermWheels(box));
          }
          this.tapFeedback('tick');
          break;
        }
        case 'memo-time-clear': {
          const box = $('#me-time-wheel-box');
          const btn = $('#me-time-btn');
          const clr = $('#me-time-clear');
          const lbl = $('#me-time-lbl');
          if (box) box.hidden = true;
          if (btn) { btn.dataset.enabled = '0'; btn.classList.remove('is-time-on'); }
          if (clr) clr.hidden = true;
          if (lbl) lbl.textContent = i18nText('点此设置提醒时间');
          this.tapFeedback('tick');
          break;
        }
        case 'memo-pin-pick': {
          const btn = $('#me-pin-btn');
          if (!btn) break;
          const next = btn.dataset.pinned !== '1';
          btn.dataset.pinned = next ? '1' : '0';
          btn.classList.toggle('is-pin', next);
          btn.textContent = next ? '★' : '☆';
          this.tapFeedback('tick');
          break;
        }
        case 'save-memo': {
          const tEl = $('#me-text');
          const text = ((tEl || {}).value || '').trim();
          if (!text) { this.shakeEl(tEl); this.tapFeedback('error'); this.toast('先写一点标题吧', true); break; }
          const note = (($('#me-note') || {}).value || '').trim();
          const due = (($('#me-due') || {}).value || '').trim();
          let dueTime = '';
          const timeBtn = $('#me-time-btn');
          if (timeBtn && timeBtn.dataset.enabled === '1') {
            const mh = $('#modal-root [data-wheel="mh"]');
            const mm = $('#modal-root [data-wheel="mm"]');
            const h = String(mh ? mh.dataset.value : 9).padStart(2, '0');
            const m = String(mm ? mm.dataset.value : 0).padStart(2, '0');
            dueTime = h + ':' + m;
          }
          const priority = Number((($('#me-pri-seg') || {}).dataset || {}).pri) || 0;
          const pinBtn = $('#me-pin-btn');
          const pinned = !!(pinBtn && pinBtn.dataset.pinned === '1');
          const isTask = el.dataset.kind === 'task';
          if (isTask && el.dataset.id && el.dataset.tid) {
            const c = S.course(el.dataset.id);
            if (c) {
              const tasks = (c.tasks || []).map(t => t.id === el.dataset.tid ? { ...t, text, note, due, dueTime, priority, pinned } : t);
              S.upsertCourse({ ...c, tasks });
            }
          } else if (el.dataset.id) {
            S.updateMemo(el.dataset.id, { text, note, due, dueTime, priority, pinned });
          } else {
            S.addMemo({ text, note, due, dueTime, priority, pinned });
          }
          this.tapFeedback('success');
          this.closeModal();
          this.render(true);
          this.toast(el.dataset.id ? '已保存提醒' : (due && dueTime ? '已添加并设置 ' + dueTime + ' 提醒' : '已添加提醒'));
          break;
        }
        case 'ask-del-todo': {
          const isMemo = el.dataset.kind === 'memo';
          const id = el.dataset.id, tid = el.dataset.tid || '';
          const c = isMemo ? null : S.course(id);
          const target = isMemo
            ? (Array.isArray(S.memos) ? S.memos : []).find(x => x.id === id)
            : (c && Array.isArray(c.tasks) ? c.tasks.find(x => x.id === tid) : null);
          if (!target) break;
          const selector = isMemo
            ? '.today-tasks .tt-row[data-todo-kind="memo"][data-id="' + id + '"]'
            : '.today-tasks .tt-row[data-todo-kind="task"][data-id="' + id + '"][data-tid="' + tid + '"]';
          const rowEl = document.querySelector(selector);
          const anchor = (el && el.getBoundingClientRect) ? el : rowEl;
          this.openDeletePopover(anchor, '删除「' + target.text.slice(0, 12) + '」？', () => {
            const doDel = () => {
              if (isMemo) S.deleteMemo(id);
              else if (c) S.upsertCourse({ ...c, tasks: (c.tasks || []).filter(t => t.id !== tid) });
              this.render(true);
              this.syncTabBadge();
              this.toast('已删除');
            };
            const fromModal = !!(this.state.modal && this.state.modal.type === 'memo-detail');
            if (fromModal) this.closeModal();
            if (rowEl && !fromModal) {
              this.tapFeedback('click');
              this.dissolveTodoRow(rowEl, doDel);
            } else if (rowEl && fromModal) {
              this.tapFeedback('click');
              setTimeout(() => this.dissolveTodoRow(rowEl, doDel), 120);
            } else {
              doDel();
            }
          });
          break;
        }
        case 'toggle-memo': {
          const id = el.dataset.id;
          const cur = (Array.isArray(S.memos) ? S.memos : []).find(x => x.id === id);
          if (!cur) break;
          const nextDone = !cur.done;
          const row = el.closest ? el.closest('.tt-row') : null;
          const wrap = row && row.closest ? row.closest('.tt-swipe-wrap') : null;
          const animEl = wrap || row;
          const commit = () => {
            S.toggleMemo(id, nextDone);
            this.render(true);
            this.syncTabBadge();
          };
          if (nextDone && this.tapFeedback) {
            this.tapFeedback((cur.pinned || cur.priority >= 1) ? 'success' : 'click');
          }
          if (nextDone && row && (cur.pinned || cur.priority >= 1) && row.classList) {
            row.classList.add('is-glow-done');
          }
          if (nextDone && row) {
            if (wrap) {
              wrap.classList.remove('is-open');
              row.style.transform = '';
            }
            if (this.motionOn()) {
              /* 阶段 1：缓慢柔和的笔尖涂抹划掉（440ms）+ 纸片轻压；阶段 2：同步收起外层容器 height 与 -5px gap（480ms），避免露红与跳动 */
              row.classList.add('is-completing');
              setTimeout(() => {
                animEl.style.boxSizing = 'border-box';
                animEl.style.height = animEl.offsetHeight + 'px';
                animEl.style.marginBottom = '0px';
                animEl.style.overflow = 'hidden';
                animEl.style.transition = 'height .48s cubic-bezier(.22,1,.36,1), margin-bottom .48s cubic-bezier(.22,1,.36,1), opacity .32s ease, transform .36s cubic-bezier(.22,1,.36,1)';
                requestAnimationFrame(() => {
                  row.classList.add('is-collapsing');
                  animEl.style.height = '0px';
                  animEl.style.marginBottom = '-5px';
                });
                setTimeout(() => requestAnimationFrame(commit), 500);
              }, 440);
            } else {
              commit();
            }
          } else {
            this.tapFeedback('tick');
            commit();
          }
          break;
        }
        case 'pin-memo': {
          const id = el.dataset.id;
          const cur = (Array.isArray(S.memos) ? S.memos : []).find(x => x.id === id);
          if (!cur) break;
          const nextPin = !cur.pinned;
          S.updateMemo(id, { pinned: nextPin });
          this.tapFeedback('tick');
          this.render(true);
          if (this.state.modal && this.state.modal.type === 'memo-detail') this.renderModal();
          break;
        }
        case 'toggle-task-pin': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const tid = el.dataset.tid;
          let nextPin = false;
          const tasks = (c.tasks || []).map(t => {
            if (t.id !== tid) return t;
            nextPin = !t.pinned;
            return { ...t, pinned: nextPin };
          });
          S.upsertCourse({ ...c, tasks });
          this.tapFeedback('tick');
          this.render(true);
          if (this.state.modal && this.state.modal.type === 'memo-detail') this.renderModal();
          break;
        }
        case 'open-memo-from-week': {
          const kind = el.dataset.kind || 'memo';
          const id = el.dataset.id || '';
          const tid = el.dataset.tid || '';
          this.state.view = 'today';
          this.render();
          this.state.modal = { type: 'memo-detail', kind, id, tid };
          this.renderModal();
          break;
        }
        case 'edu-toggle-manual': {
          this.state.eduManualOpen = !this.state.eduManualOpen;
          this.render(true);
          break;
        }
        case 'edu-paste-url': {
          const applyUrl = (raw) => {
            let cleaned = String(raw || '').replace(/[\r\n\t\s\u3000]+/g, '').trim();
            if (!cleaned) { this.toast('剪贴板里没有网址', true); return; }
            if (!/^https?:\/\//i.test(cleaned) && /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(cleaned)) {
              cleaned = 'https://' + cleaned;
            }
            this.state.transfer.eduUrl = cleaned;
            this.state.eduManualOpen = true;
            const inp = document.querySelector('[data-tr="eduUrl"]');
            if (inp) inp.value = cleaned;
            if (this.applyEduDetect) this.applyEduDetect(cleaned);
            this.toast('已填入网址');
          };
          if (navigator.clipboard && navigator.clipboard.readText) {
            navigator.clipboard.readText().then(applyUrl, () => {
              this.toast('无法读取剪贴板，请长按输入框粘贴', true);
            });
          } else {
            this.toast('当前环境不支持读取剪贴板，请长按输入框粘贴', true);
          }
          break;
        }
        case 'toggle-task': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const tid = el.dataset.tid;
          const orig = (c.tasks || []).find(t => t.id === tid);
          if (!orig) break;
          const nextDone = !orig.done;
          const row = el.closest ? el.closest('.tt-row') : null;
          const commit = () => {
            const cNow = S.course(el.dataset.id);
            if (!cNow) return;
            const tasks = (cNow.tasks || []).map(t => t.id === tid ? { ...t, done: nextDone, doneAt: nextDone ? Date.now() : 0 } : t);
            S.upsertCourse({ ...cNow, tasks });
            if (this.state.modal && this.state.modal.type === 'detail') {
              this.state.modal.openSec = 'tasks';
              this.render(true);
              this.renderModal();
            } else {
              this.render(true);
            }
            this.syncTabBadge();
          };
          if (nextDone && this.tapFeedback) {
            this.tapFeedback((orig.pinned || orig.priority >= 1) ? 'success' : 'click');
          }
          if (nextDone && row && (orig.pinned || orig.priority >= 1) && row.classList) {
            row.classList.add('is-glow-done');
          }
          if (nextDone && row && !this.state.modal) {
            this.tapFeedback('success');
            row.classList.add('is-completing');
            setTimeout(commit, 220);
          } else {
            if (nextDone) this.tapFeedback('success');
            commit();
          }
          break;
        }
        case 'del-task': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const tid = el.dataset.tid;
          const tasks = (c.tasks || []).filter(t => t.id !== tid);
          S.upsertCourse({ ...c, tasks });
          if (this.state.modal && this.state.modal.type === 'detail') this.state.modal.openSec = 'tasks';
          this.render(true);
          this.renderModal();
          break;
        }
        case 'toggle-absent': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const mark = String(el.dataset.mark || '').trim();
          const cur = c.attendance || { leave: 0, absent: 0, limit: 3, marks: [] };
          const marks = Array.isArray(cur.marks) ? cur.marks.slice() : [];
          const idx = marks.indexOf(mark);
          const limit = Number(cur.limit) || 3;
          let nextAbsent = Number(cur.absent) || 0;
          const nowMarked = idx < 0;
          if (idx >= 0) {
            marks.splice(idx, 1);
            nextAbsent = Math.max(0, nextAbsent - 1);
            this.tapFeedback('tick');
            this.toast('已取消缺勤标记');
          } else {
            if (mark) marks.push(mark);
            nextAbsent = Math.min(99, nextAbsent + 1);
            this.tapFeedback(nextAbsent >= Math.max(1, limit - 1) ? 'error' : 'click');
            this.toast('已标记缺勤（' + nextAbsent + '/' + limit + '）', nextAbsent >= limit);
          }
          S.upsertCourse({
            ...c,
            attendance: { leave: cur.leave || 0, absent: nextAbsent, limit, marks }
          });
          /* 局部更新详情抽屉内的缺勤计数与按钮，不重建整个弹窗 DOM */
          const sheet = el.closest ? el.closest('.detail-sheet') : document.querySelector('.detail-sheet');
          if (sheet) {
            const badge = sheet.querySelector('.ds-att-badge');
            if (badge) {
              badge.textContent = i18nText('缺勤 ' + nextAbsent + '/' + limit);
              badge.classList.toggle('is-warn', nextAbsent >= Math.max(1, limit - 1));
            }
            const btn = (el.classList && el.classList.toggle) ? el : sheet.querySelector('.ds-absent-btn');
            if (btn) {
              btn.classList.toggle('is-on', nowMarked);
              btn.textContent = i18nText(nowMarked ? '已缺勤' : '缺勤');
            }
          } else {
            this.renderModal();
          }
          break;
        }
        case 'toggle-att-limit': {
          if (this.state.modal && this.state.modal.type === 'detail') {
            this.state.modal.attLimitOpen = !this.state.modal.attLimitOpen;
            this.tapFeedback('tick');
            const sheet = el.closest ? el.closest('.detail-sheet') : document.querySelector('.detail-sheet');
            const card = sheet ? sheet.querySelector('.ds-card') : null;
            const c = S.course(el.dataset.id);
            if (card && c) {
              const exist = card.querySelector('.ds-att-limit-bar');
              if (!this.state.modal.attLimitOpen) {
                if (exist) exist.remove();
              } else if (!exist) {
                const limitVal = Number((c.attendance || {}).limit) || 3;
                const bar = document.createElement('div');
                bar.className = 'ds-att-limit-bar';
                bar.innerHTML =
                  '<span>' + i18nText('缺勤提醒上限') + '</span>' +
                  '<div class="ds-att-ctrl">' +
                    '<button type="button" class="btn btn-sm btn-ghost" data-act="att-step" data-id="' + c.id + '" data-field="limit" data-delta="-1" aria-label="减少上限">−</button>' +
                    '<b>' + limitVal + '</b>' +
                    '<button type="button" class="btn btn-sm btn-ghost" data-act="att-step" data-id="' + c.id + '" data-field="limit" data-delta="1" aria-label="增加上限">+</button>' +
                  '</div>' +
                  '<button type="button" class="btn btn-sm btn-soft" data-act="toggle-att-limit" data-id="' + c.id + '">' + i18nText('完成') + '</button>';
                const titleEl = card.querySelector('.ds-title');
                if (titleEl && titleEl.nextSibling) card.insertBefore(bar, titleEl.nextSibling);
                else card.appendChild(bar);
              }
            } else {
              this.renderModal();
            }
          }
          break;
        }
        case 'att-step': {
          const c = S.course(el.dataset.id);
          if (!c) break;
          const field = el.dataset.field;
          const delta = Number(el.dataset.delta) || 0;
          const cur = c.attendance || { leave: 0, absent: 0, limit: 3, marks: [] };
          const next = {
            leave: cur.leave || 0,
            absent: cur.absent || 0,
            limit: cur.limit || 3,
            marks: Array.isArray(cur.marks) ? cur.marks.slice() : []
          };
          if (field === 'limit') next.limit = Math.max(1, Math.min(99, next.limit + delta));
          else if (field === 'leave' || field === 'absent') next[field] = Math.max(0, Math.min(99, next[field] + delta));
          S.upsertCourse({ ...c, attendance: next });
          if (field === 'absent' && delta > 0 && next.absent >= Math.max(1, next.limit - 1)) this.tapFeedback('error');
          if (this.state.modal && this.state.modal.type === 'detail') this.state.modal.attLimitOpen = true;
          const sheet = el.closest ? el.closest('.detail-sheet') : document.querySelector('.detail-sheet');
          if (sheet) {
            const badge = sheet.querySelector('.ds-att-badge');
            if (badge) {
              badge.textContent = i18nText('缺勤 ' + next.absent + '/' + next.limit);
              badge.classList.toggle('is-warn', next.absent >= Math.max(1, next.limit - 1));
            }
            const limNum = sheet.querySelector('.ds-att-limit-bar .ds-att-ctrl b');
            if (limNum) limNum.textContent = String(next.limit);
          } else {
            this.renderModal();
          }
          break;
        }
        case 'open-compare': {
          if (S.schedules.length < 2) { this.toast('至少需要两张课表才能对比', true); break; }
          const active = S.activeSchedule();
          const other = S.schedules.find(x => x.id !== active.id) || S.schedules[0];
          this.state.compare = { a: active.id, b: other.id, week: currentWeek(active) };
          this.state.modal = { type: 'compare-pair' };
          this.renderModal();
          break;
        }
        case 'add-section': {
          const sem = S.activeSchedule();
          const last = sem.sections[sem.sections.length - 1] || { end: '17:40' };
          const start = D.minToHM((D.hmToMin(last.end) || 1060) + 10);
          const end = D.minToHM((D.hmToMin(last.end) || 1060) + 55);
          S.updateSchedule(sem.id, { sections: sem.sections.concat([{ no: sem.sections.length + 1, start, end }]) });
          this.render(true);
          break;
        }
        case 'remove-section': {
          const sem = S.activeSchedule();
          if (sem.sections.length <= 1) { this.toast('总得留一节课吧', true); break; }
          const sections = sem.sections.filter((_, i) => i !== Number(el.dataset.i));
          S.updateSchedule(sem.id, { sections });
          this.render(true);
          break;
        }
        case 'reset-sections':
          S.updateSchedule(S.activeSchedule().id, {
            sections: D.DEFAULT_SECTIONS.map(s => ({ ...s })),
            sectionsPreset: D.SECTIONS_REV
          });
          this.state.secDraft = null;
          this.render(true);
          this.toast('节次时间已恢复默认');
          break;
        case 'confirm-image':
        case 'confirm-image-replace': {
          const p = this.state.transfer.imagePending;
          if (!p) break;
          const isReplace = act === 'confirm-image-replace';
          const isEdu = p.source === 'edu';
          const isFile = p.source === 'file';
          const choice = p.sectionsChoice || (p.sections && p.sections.length ? 'image' : 'current');
          let secs = null;
          if (choice === 'image') secs = p.sections || null;
          else if (choice === 'custom') secs = p.customSections || null;
          else if (choice !== 'current') {
            const pre = D.SECTION_PRESETS.find(x => x.id === choice);
            if (pre) secs = pre.sections;
          }
          const prevSem = S.activeSchedule();
          let sem;
          if (isReplace) {
            sem = prevSem;
            const prevCourses = S.coursesOf(sem.id).map(c => JSON.parse(JSON.stringify(c)));
            this.state.lastImportUndo = {
              mode: 'replace',
              scheduleId: sem.id,
              prevCourses: prevCourses,
              prevSections: (sem.sections || []).map(x => ({ ...x })),
              prevStartDate: sem.startDate,
              prevTotalWeeks: sem.totalWeeks
            };
            S.coursesOf(sem.id).slice().forEach(c => S.deleteCourse(c.id));
          } else {
            const rawFileTitle = String(p.fileName || '')
              .replace(/\.(pdf|docx?|xlsx?|xls|txt|text|md|csv|wakeup_schedule|ics|json)$/i, '')
              .trim();
            const isUglyFileName = !rawFileTitle
              || /^(timetable|schedule|export|download|kb|kcb|course|table|untitled|index|document|file)\b/i.test(rawFileTitle)
              || /^[a-z0-9_-]{1,30}(?:\s*\(\d+\))?$/i.test(rawFileTitle);
            const nowD = new Date();
            const prettyFileTitle = isUglyFileName
              ? ('新课表 ' + (nowD.getMonth() + 1) + '-' + nowD.getDate())
              : rawFileTitle;
            const schTitle = isEdu ? '教务导入课表' : (isFile ? prettyFileTitle : '图片识别课表');
            sem = S.createSchedule(schTitle, { copySections: !secs });
            this.state.lastImportUndo = { mode: 'create', prevScheduleId: prevSem.id, createdScheduleId: sem.id };
          }
          const baseSecCount = ((S.schedule(sem.id) || sem).sections || []).length;
          /* 自带时间：导入结果本身带节次时间（教务系统作息 / 图片 / 文件识别出的作息），跳过智能调整 */
          const hasOwnTime = choice === 'image' && !!(p.sections && p.sections.length);
          if (secs && secs.length) {
            S.updateSchedule(sem.id, {
              sections: secs.map((x, i) => ({ no: i + 1, start: x.start, end: x.end })),
              sectionsPreset: 0
            });
          }
          this.state.secCustom = null;
          const termMissing = !(p.term && p.term.start);
          if (p.term) {
            if (p.term.start) S.updateSchedule(sem.id, { startDate: p.term.start });
            const explicitWeeks = Number(p.term.totalWeeks || p.term.weeks) || 0;
            if (explicitWeeks >= 1 && explicitWeeks <= 30) {
              S.updateSchedule(sem.id, { totalWeeks: explicitWeeks });
            } else if (p.term.start && p.term.end) {
              const sd = D.parseYMD(p.term.start);
              const ed = D.parseYMD(p.term.end);
              if (sd && ed) {
                const w = Math.round(D.daysBetween(sd, ed) / 7) + 1;
                if (w >= 1 && w <= 30) S.updateSchedule(sem.id, { totalWeeks: w });
              }
            }
          }
          /* 没带作息（沿用当前作息）但课程用到更多节次（如第 14 节）时：顺延补足末尾节次并放开显示范围，避免最后一节被裁掉 */
          const curSem = S.schedule(sem.id) || sem;
          const curSecs = (curSem.sections || []).slice();
          let maxEnd = 0;
          (p.courses || []).forEach(c => (c.sessions || []).forEach(s => { maxEnd = Math.max(maxEnd, Number(s.end) || 0); }));
          if (!secs && curSecs.length && maxEnd > curSecs.length) {
            const grown = D.resizeSections(curSecs, Math.min(20, maxEnd));
            if (grown.length > curSecs.length) S.updateSchedule(sem.id, { sections: grown, sectionsPreset: 0 });
          }
          const finalSem = S.schedule(sem.id) || sem;
          const finalCount = (finalSem.sections || []).length;
          const stTo = Number((finalSem.style || {}).sectionTo) || 0;
          if (finalCount > baseSecCount && stTo === baseSecCount) S.updateStyle({ sectionTo: finalCount });
          const n = S.addCourses(sem.id, p.courses);
          this.state.transfer.imagePending = null;
          this.state.transfer.prevExpand = '';
          if (isEdu) this.state.transfer.edu = { protocol: p.protocol || this.state.transfer.eduProtocol || 'qz', step: 'idle', message: '' };
          this.state.view = 'week';
          this.state.week = currentWeek(S.activeSchedule());
          if (isReplace) this.closeModal();
          this.render();
          this.toast((isReplace ? '已覆盖当前课表，' : '导入完成，') + n + ' 门课');
          if (!isReplace) this.startImportFlow({ scheduleId: sem.id, hasOwnTime, termMissing });
          break;
        }
        case 'transfer-tab': {
          const tb = el.dataset.tab;
          const next = tb === 'share' ? 'share' : 'import';
          this.state.transfer.tab = next;
          const idx = ['import', 'share'].indexOf(next);
          if ($('#tr-swipe-track') && this._syncTransferTab) {
            this._syncTransferTab(Math.max(0, idx), true);
          } else {
            this.render(true);
          }
          break;
        }
        case 'image-sections': {
          const p = this.state.transfer.imagePending;
          if (!p) break;
          const choice = el.dataset.choice;
          if (choice === 'custom') {
            const base = (p.customSections && p.customSections.length) ? p.customSections
              : (p.sectionsChoice === 'image' && p.sections && p.sections.length) ? p.sections
              : (p.sectionsChoice === 'current') ? ((S.activeSchedule().sections || D.DEFAULT_SECTIONS))
              : (p.sectionsChoice && D.SECTION_PRESETS.find(x => x.id === p.sectionsChoice)) ? D.SECTION_PRESETS.find(x => x.id === p.sectionsChoice).sections
              : (p.sections && p.sections.length) ? p.sections
              : D.DEFAULT_SECTIONS;
            this.state.secCustom = base.map(x => ({ start: x.start, end: x.end }));
            this.state.modal = { type: 'sections-custom' };
            this.renderModal();
            break;
          }
          p.sectionsChoice = choice;
          if (this.state.modal && this.state.modal.type === 'import-preview') this.renderModal();
          else this.render(true);
          break;
        }
        case 'apply-custom-sections': {
          const p = this.state.transfer.imagePending;
          const draft = this.state.secCustom || [];
          const arr = [];
          let bad = -1;
          for (let i = 0; i < draft.length; i++) {
            const sEl = document.querySelector('#modal-root [data-sec-start="' + i + '"]');
            const eEl = document.querySelector('#modal-root [data-sec-end="' + i + '"]');
            const st = sEl ? sEl.value : draft[i].start;
            const en = eEl ? eEl.value : draft[i].end;
            if (!st || !en || st >= en) { bad = i; break; }
            arr.push({ no: arr.length + 1, start: st, end: en });
          }
          if (bad >= 0) { this.toast('结束时间要晚于开始时间', true); break; }
          if (arr.length < 2) { this.toast('至少要有 2 节', true); break; }
          if (p && arr.length) {
            p.customSections = arr;
            p.sectionsChoice = 'custom';
          }
          this.state.secCustom = null;
          this.state.modal = p ? { type: 'import-preview' } : null;
          this.renderModal();
          this.render(true);
          break;
        }
        case 'cancel-image':
          this.state.transfer.imagePending = null;
          this.state.secCustom = null;
          if (this.state.modal && this.state.modal.type === 'import-preview') this.closeModal();
          this.render(true);
          break;
        case 'img-del-course': {
          const p = this.state.transfer.imagePending;
          const ci = Number(el.dataset.ci);
          if (p && Array.isArray(p.courses) && ci >= 0 && ci < p.courses.length) {
            p.courses.splice(ci, 1);
            this.state.transfer.prevExpand = '';
            if (!p.courses.length) {
              this.state.transfer.imagePending = null;
              if (this.state.modal && this.state.modal.type === 'import-preview') this.closeModal();
            } else if (this.state.modal && this.state.modal.type === 'import-preview') {
              this.renderModal();
            }
            this.render(true);
          }
          break;
        }
        case 'csv-del-course': {
          const p = this.state.transfer.pending;
          const ci = Number(el.dataset.ci);
          if (p && Array.isArray(p.courses) && ci >= 0 && ci < p.courses.length) {
            p.courses.splice(ci, 1);
            this.state.transfer.prevExpand = '';
            if (!p.courses.length) {
              this.state.transfer.pending = null;
              if (this.state.modal && this.state.modal.type === 'import-preview') this.closeModal();
            } else if (this.state.modal && this.state.modal.type === 'import-preview') {
              this.renderModal();
            }
            this.render(true);
          }
          break;
        }
        case 'prev-toggle-sess': {
          const key = (el.dataset.kind || 'img') + ':' + Number(el.dataset.ci);
          this.state.transfer.prevExpand = this.state.transfer.prevExpand === key ? '' : key;
          if (this.state.modal && this.state.modal.type === 'import-preview') this.renderModal();
          else this.render(true);
          break;
        }
        case 'undo-import': {
          const u = this.state.lastImportUndo;
          if (!u) break;
          if (u.mode === 'create') {
            if (u.prevScheduleId && S.schedule(u.prevScheduleId)) S.setActive(u.prevScheduleId);
            if (u.createdScheduleId && S.schedules.length > 1) S.deleteSchedule(u.createdScheduleId);
          } else if (u.mode === 'replace' && S.schedule(u.scheduleId)) {
            S.coursesOf(u.scheduleId).slice().forEach(c => S.deleteCourse(c.id));
            S.updateSchedule(u.scheduleId, {
              sections: u.prevSections,
              startDate: u.prevStartDate,
              totalWeeks: u.prevTotalWeeks
            });
            if (u.prevCourses && u.prevCourses.length) S.addCourses(u.scheduleId, u.prevCourses);
          }
          this.state.lastImportUndo = null;
          this.render();
          this.toast('已撤销上次导入');
          break;
        }
        case 'pick-image-offline': {
          const input = document.querySelector('[data-file="image"]');
          if (input) {
            this._forceOfflineOcr = true;
            input.click();
          }
          break;
        }
        case 'open-timetable':
          this.state.settingsPage = 'timetable';
          this.state.secDraft = null;
          this.render();
          break;
        case 'open-section-count': {
          const fromFlow = !!(this.state.importFlow && this.state.modal && this.state.modal.type === 'import-flow');
          this.state.modal = { type: 'section-count', value: this.ensureSectionDraft().sections.length, fromFlow };
          this.renderModal();
          break;
        }
        case 'open-section-time': {
          const fromFlow = !!(this.state.importFlow && this.state.modal && this.state.modal.type === 'import-flow');
          this.state.modal = { type: 'section-time', index: Number(el.dataset.i) || 0, fromFlow };
          this.renderModal();
          break;
        }
        case 'apply-section-count': {
          const fromFlow = !!(this.state.modal && this.state.modal.fromFlow && this.state.importFlow);
          const w = $('#modal-root').querySelector('[data-wheel="count"]');
          const n = Number(w && w.dataset.value) || 0;
          const d = this.ensureSectionDraft();
          if (n) d.sections = D.resizeSections(d.sections, n);
          const short = n && d.sections.length < n ? d.sections.length : 0;
          if (fromFlow) {
            this.state.importFlow.gen = this.deriveFlowGen(d.sections);
            this.state.modal = { type: 'import-flow' };
            this.renderModal();
          } else {
            this.state.modal = null;
            this.renderModal();
            this.render(true);
          }
          if (short) this.toast('时间排不下，最多 ' + short + ' 节', true);
          break;
        }
        case 'apply-section-time': {
          const fromFlow = !!(this.state.modal && this.state.modal.fromFlow && this.state.importFlow);
          const root = $('#modal-root');
          const val = k => {
            const w = root.querySelector('[data-wheel="' + k + '"]');
            return w ? Number(w.dataset.value) : 0;
          };
          const pad = n => String(n).padStart(2, '0');
          const i = Number(el.dataset.i) || 0;
          const start = pad(val('sh')) + ':' + pad(val('sm'));
          const end = pad(val('eh')) + ':' + pad(val('em'));
          const toMin = t => {
            const p = t.split(':');
            return Number(p[0]) * 60 + Number(p[1]);
          };
          if (toMin(end) <= toMin(start)) {
            this.toast('结束时间要晚于开始时间', true);
            break;
          }
          const d = this.ensureSectionDraft();
          const shiftNext = !!(root.querySelector('#sec-shift-next') && root.querySelector('#sec-shift-next').checked);
          const oldSec = d.sections[i] ? { ...d.sections[i] } : null;
          if (d.sections[i]) d.sections[i] = { no: i + 1, start, end };
          if (shiftNext && oldSec) {
            const dEnd = toMin(end) - toMin(oldSec.end);
            const dStart = toMin(start) - toMin(oldSec.start);
            const delta = dEnd !== 0 ? dEnd : dStart;
            if (delta !== 0) {
              let prevOldEnd = toMin(oldSec.end);
              for (let k = i + 1; k < d.sections.length; k++) {
                const sMin = toMin(d.sections[k].start);
                const eMin = toMin(d.sections[k].end);
                if (sMin - prevOldEnd >= 60) break;
                prevOldEnd = eMin;
                const ns = Math.max(0, Math.min(23 * 60 + 50, sMin + delta));
                const ne = Math.max(ns + 5, Math.min(23 * 60 + 59, eMin + delta));
                d.sections[k] = { no: k + 1, start: D.minToHM(ns), end: D.minToHM(ne) };
              }
            }
          }
          if (fromFlow) {
            this.state.modal = { type: 'import-flow' };
            this.renderModal();
          } else {
            this.state.modal = null;
            this.renderModal();
            this.render(true);
          }
          break;
        }
        case 'reset-draft-sections': {
          const d = this.ensureSectionDraft();
          d.sections = D.DEFAULT_SECTIONS.map(s => ({ ...s }));
          if (this.state.importFlow && this.state.modal && this.state.modal.type === 'import-flow') {
            this.state.importFlow.gen = this.deriveFlowGen(d.sections);
            this.renderModal();
            this.toast('已恢复默认');
          } else {
            this.render(true);
            this.toast('已恢复默认，记得点「保存并应用」');
          }
          break;
        }
        case 'save-sections': {
          const d = this.ensureSectionDraft();
          const semId = S.activeSchedule().id;
          const r = this.applySections(semId, d.sections);
          this.state.secDraft = null;
          if (r.badIdx > 0) {
            this.toast('已保存，但第 ' + (r.badIdx + 1) + ' 节早于上一节，课表可能显示异常', true);
          } else if (r.clamped) {
            this.toast('课程时间已更新，' + r.clamped + ' 门课超出新节数，已夹到最后一节', true);
          } else {
            this.toast('课程时间已更新');
          }
          this.render(true);
          break;
        }
        case 'copy-schedule':
          S.copySchedule(S.activeSchedule().id);
          this.state.week = currentWeek(S.activeSchedule());
          this.render();
          this.toast('已复制一张，改名在个人页');
          break;
        case 'confirm-delete-schedule':
          this.confirm('删掉当前课表？', '这张课表和它下面的课程都会被删除。', '删除课表', true, () => {
            if (!S.deleteSchedule(S.activeSchedule().id)) { this.toast('至少留一张课表', true); return; }
            this.state.week = currentWeek(S.activeSchedule());
            this.closeModal();
            this.render();
            this.toast('删掉了');
          });
          break;
        case 'confirm-clear':
          this.confirm('清空当前课表的课程？', '学期和节次设置保留，课程会全部删除。', '清空', true, () => {
            S.clearCourses(S.activeSchedule().id);
            this.closeModal();
            this.render(true);
            this.toast('清空了，重新开始');
          });
          break;
        case 'ask-notify': this.askNotify(true); break;
        case 'native-notify': this.askNotify(true); break;
        case 'native-notify-settings': if (window.SakuraNative) window.SakuraNative.openNotificationSettings(); break;
        /* 锁屏通知引导：跳到系统应用通知管理页，并用系统 Toast 提示要勾选哪两项 */
        case 'native-lockscreen-guide': this.requestPermission('lockscreen'); break;
        /* 闹钟排程诊断：重新把当前课表排成闹钟交给原生，并提示条数 */
        case 'native-resync-alarms': {
          const sn = window.SakuraNative;
          if (sn && sn.syncAlarms) {
            sn.syncAlarms();
            const n = (sn.alarmList ? sn.alarmList() : []).length;
            this.toast(n ? '已重新同步 ' + n + ' 条闹钟' : '当前没有待提醒的课程', !n);
            if (this.state.view === 'settings') this.render(true);
          }
          break;
        }
        case 'native-battery-ignore': if (window.SakuraNative && window.SakuraNative.requestIgnoreBattery) window.SakuraNative.requestIgnoreBattery(); break;
        case 'native-app-details': if (window.SakuraNative && window.SakuraNative.openAppSettings) window.SakuraNative.openAppSettings(); break;
        case 'native-test-notify': if (window.SakuraNative && window.SakuraNative.testNotification) window.SakuraNative.testNotification(); break;
        case 'native-exact': if (window.SakuraNative && window.SakuraNative.openExactAlarmSettings) window.SakuraNative.openExactAlarmSettings(); break;
        case 'native-dnd': if (window.SakuraNative && window.SakuraNative.openDndSettings) window.SakuraNative.openDndSettings(); break;
        /* 测试上课提醒：临时生成一门 5 秒后开始的「测试课程」并弹出上课提醒，不写进课表 */
        case 'test-class-reminder': {
          const nat = global.SakuraNative;
          if (nat && nat.available && nat.testClassReminder) {
            const ps = this.permissionState();
            if (!ps.notifications) { this.toast('通知还没开启，先点「申请通知权限」', true); break; }
            /* 精确闹钟是必须权限：没允许前不排测试提醒，先弹强制引导去系统里允许 */
            if (!ps.exact) {
              this._permAuto = false;
              this.state.modal = { type: 'permissions' };
              this.renderModal();
              this.toast('先允许「闹钟和提醒」，才能准时提醒', true);
              break;
            }
            const ok = nat.testClassReminder(5000);
            if (!ok) { this.toast('测试提醒没排上，稍后再试', true); break; }
            this.toast('5 秒后会提醒「测试课程」');
          } else {
            const noPerm = (typeof Notification !== 'undefined') && Notification.permission !== 'granted';
            global.dispatchEvent(new CustomEvent('sakura:test-reminder', { detail: { delayMs: 5000 } }));
            this.toast(noPerm ? '通知权限未开启，5 秒后会在页面内提示「测试课程」' : '5 秒后会提醒「测试课程」', noPerm);
          }
          break;
        }
        case 'native-calendar': if (window.SakuraNative) window.SakuraNative.requestCalendar(); break;
        case 'native-install-perm': if (window.SakuraNative && window.SakuraNative.openInstallSettings) window.SakuraNative.openInstallSettings(); break;
        case 'check-permissions': {
          const ps = this.permissionState();
          if (this.missingMandatory(ps).length) {
            this._permAuto = false;
            this.state.modal = { type: 'permissions' };
            this.renderModal();
          } else {
            this.toast(this.permissionState().native ? '通知、精确闹钟、锁屏通知和日历都已开启' : '通知已开启');
            if (this.state.view === 'settings') this.render(true);
          }
          break;
        }
        case 'update-download': {
          const u = this.state.update;
          if (!u || !u.apkUrl) break;
          const nat = window.SakuraNative;
          if (nat && nat.available) {
            u.lastError = '';
            u.phase = 'downloading';
            u.progress = { downloaded: 0, total: 0, speed: 0, source: '' };
            this.renderModal();
            const mirrors = (Array.isArray(u.apkUrls) && u.apkUrls.length)
              ? u.apkUrls
              : this.buildApkMirrors('v' + u.version, u.apkUrl);
            nat.downloadUpdate(u.apkUrl, '樱花课程表-v' + u.version + '.apk', mirrors);
          }
          break;
        }
        case 'update-bg':
          this.closeModal();
          this.toast('已转入后台下载，可在通知栏查看进度');
          break;
        case 'update-cancel': {
          const u = this.state.update;
          const nat = window.SakuraNative;
          if (nat && typeof nat.cancelUpdateDownload === 'function') nat.cancelUpdateDownload();
          if (u) { u.phase = 'idle'; u.progress = null; }
          this.renderModal();
          break;
        }
        case 'update-browser': {
          const u = this.state.update;
          const target = (u && ((u.apkUrls && u.apkUrls[0] && u.apkUrls[0].url) || u.apkUrl || u.pageUrl)) || '';
          if (!target) break;
          const nat = window.SakuraNative;
          if (nat && typeof nat.openExternalUrl === 'function') nat.openExternalUrl(target);
          else window.open(target, '_blank', 'noopener');
          break;
        }
        case 'update-install': {
          const u = this.state.update;
          const nat = window.SakuraNative;
          if (u && u.apkPath && nat && nat.available) {
            nat.installApk(u.apkPath);
          }
          break;
        }
        case 'update-later': {
          const u = this.state.update;
          if (u && u.version) S.updateSettings({ dismissedUpdateVersion: u.version });
          this.closeModal();
          break;
        }
        case 'sync-calendar': {
          if (!window.SakuraNative) break;
          const r = window.SakuraNative.syncCalendar();
          this.toast(r.message || '正在同步…');
          break;
        }
        case 'open-calendar': if (window.SakuraNative) window.SakuraNative.openCalendarApp(); break;

        /* 导入导出 */
        case 'parse-csv': {
          const text = this.state.transfer.csv;
          if (!text.trim()) { this.openImportFeedback('先粘一段 CSV 文本，或者在上面直接选 .csv 文件。', { title: 'CSV 解析提示' }); break; }
          const parsed = D.csvToCourses(text, S.activeSchedule().totalWeeks);
          this.state.transfer.pending = parsed;
          this.state.transfer.message = parsed.courses.length ? null : '没有解析出课程。';
          this.state.transfer.warn = !parsed.courses.length;
          this.render(true);
          if (parsed.courses.length) {
            this.openImportPreview();
            this.toast('解析到 ' + parsed.courses.length + ' 门课');
          } else {
            this.openImportFeedback((parsed.warnings && parsed.warnings[0]) || '没有解析出课程，请检查 CSV 表头与内容。', { title: 'CSV 解析未成功' });
          }
          break;
        }
        case 'confirm-csv':
        case 'confirm-csv-replace': {
          const pending = this.state.transfer.pending;
          if (!pending) break;
          if (!pending.courses.length) { this.toast('没有可写入的课程', true); break; }
          const isReplace = act === 'confirm-csv-replace';
          const base = S.activeSchedule();
          let sem;
          if (isReplace) {
            sem = base;
            const prevCourses = S.coursesOf(sem.id).map(c => JSON.parse(JSON.stringify(c)));
            this.state.lastImportUndo = {
              mode: 'replace',
              scheduleId: sem.id,
              prevCourses: prevCourses,
              prevSections: (sem.sections || []).map(x => ({ ...x })),
              prevStartDate: sem.startDate,
              prevTotalWeeks: sem.totalWeeks
            };
            S.coursesOf(sem.id).slice().forEach(c => S.deleteCourse(c.id));
          } else {
            sem = S.createSchedule('CSV 导入课表', { totalWeeks: base.totalWeeks, copySections: true });
            this.state.lastImportUndo = { mode: 'create', prevScheduleId: base.id, createdScheduleId: sem.id };
          }
          const n = S.addCourses(sem.id, pending.courses);
          this.state.transfer.pending = null;
          this.state.transfer.prevExpand = '';
          this.state.transfer.csv = '';
          this.state.transfer.message = null;
          this.state.transfer.warn = false;
          this.state.view = 'week';
          this.state.week = currentWeek(S.activeSchedule());
          if (isReplace) this.closeModal();
          this.render();
          this.toast((isReplace ? '已覆盖当前课表，' : '导入完成，') + n + ' 门课');
          if (!isReplace) this.startImportFlow({ scheduleId: sem.id, hasOwnTime: false, termMissing: true });
          break;
        }
        case 'cancel-csv':
          this.state.transfer.pending = null;
          if (this.state.modal && this.state.modal.type === 'import-preview') this.closeModal();
          this.render(true);
          break;
        case 'edu-protocol': {
          const p = el.dataset.protocol;
          this.state.transfer.eduProtocol = p || 'qz';
          const curEdu = this.state.transfer.edu;
          if (curEdu && curEdu.step !== 'fetching' && curEdu.step !== 'login') {
            this.state.transfer.edu = { protocol: this.state.transfer.eduProtocol, step: 'idle', message: '' };
          }
          this.render(true);
          break;
        }
        case 'edu-login':
          this.eduStartImport();
          break;
        case 'open-schools': {
          this.state.schools = { q: '', province: '' };
          this.state.modal = { type: 'school' };
          this.renderModal();
          break;
        }
        case 'rem-filter': {
          const next = el.dataset.filter || 'today';
          if (next === (this.state.remFilter || 'today')) break;
          this.state.remFilter = next;
          if (this.tapFeedback) this.tapFeedback('click');
          this.render(true);
          break;
        }
        case 'todo-tomorrow': {
          const tmr = new Date();
          tmr.setDate(tmr.getDate() + 1);
          const due = D.ymd(tmr);
          const kind = el.dataset.kind;
          if (kind === 'memo') {
            S.updateMemo(el.dataset.id, { due });
          } else {
            const c = S.course(el.dataset.id);
            if (c) S.upsertCourse({ ...c, tasks: (c.tasks || []).map(t => t.id === el.dataset.tid ? { ...t, due } : t) });
          }
          if (this.tapFeedback) this.tapFeedback('click');
          this.render(true);
          this.syncTabBadge();
          break;
        }
        case 'todo-swipe-del': {
          const kind = el.dataset.kind;
          const wrap = el.closest ? el.closest('.tt-swipe-wrap') : null;
          const row = wrap ? wrap.querySelector('.tt-row') : null;
          const doDel = () => {
            if (kind === 'memo') S.deleteMemo(el.dataset.id);
            else {
              const c = S.course(el.dataset.id);
              if (c) S.upsertCourse({ ...c, tasks: (c.tasks || []).filter(t => t.id !== el.dataset.tid) });
            }
            this.render(true);
            this.syncTabBadge();
          };
          if (this.tapFeedback) this.tapFeedback('warn');
          if (row && this.dissolveTodoRow) {
            this.dissolveTodoRow(row, doDel);
          } else {
            doDel();
          }
          break;
        }
        case 'quick-due-pick': {
          const kind = el.dataset.kind;
          const id = el.dataset.id;
          const tid = el.dataset.tid || '';
          const mkDate = offsetDays => {
            const d = new Date();
            d.setDate(d.getDate() + offsetDays);
            return D.ymd(d);
          };
          const nowD = new Date();
          const daysToNextMon = ((8 - (nowD.getDay() || 7)) % 7) || 7;
          const attr = 'data-kind="' + esc(kind) + '" data-id="' + esc(id) + '"' + (tid ? ' data-tid="' + esc(tid) + '"' : '');
          this.openPopMenu(el, [{
            title: '快捷改期',
            items: [
              { label: '今天', act: 'quick-due-set', attrs: attr + ' data-due="' + mkDate(0) + '"' },
              { label: '明天', act: 'quick-due-set', attrs: attr + ' data-due="' + mkDate(1) + '"' },
              { label: '后天', act: 'quick-due-set', attrs: attr + ' data-due="' + mkDate(2) + '"' },
              { label: '下周一', act: 'quick-due-set', attrs: attr + ' data-due="' + mkDate(daysToNextMon) + '"' },
              { label: '清除日期', act: 'quick-due-set', attrs: attr + ' data-due=""' }
            ]
          }]);
          break;
        }
        case 'quick-due-set': {
          const kind = el.dataset.kind;
          const due = el.dataset.due || '';
          if (kind === 'memo') {
            S.updateMemo(el.dataset.id, { due });
          } else {
            const c = S.course(el.dataset.id);
            if (c) S.upsertCourse({ ...c, tasks: (c.tasks || []).map(t => t.id === el.dataset.tid ? { ...t, due } : t) });
          }
          if (this.tapFeedback) this.tapFeedback('click');
          this.render(true);
          this.syncTabBadge();
          break;
        }
        case 'open-compare-multi': {
          const allIds = (S.schedules || []).slice(0, 2).map(s => s.id);
          this.state.modal = { type: 'compare', ids: allIds, week: this.state.week || currentWeek(S.activeSchedule()) };
          this.renderModal();
          break;
        }
        case 'compare-toggle': {
          const m = this.state.modal;
          if (!m || m.type !== 'compare') break;
          const id = el.dataset.id;
          const list = Array.isArray(m.ids) ? m.ids.slice() : [];
          const idx = list.indexOf(id);
          if (idx >= 0) list.splice(idx, 1);
          else list.push(id);
          m.ids = list;
          this.renderModal();
          break;
        }
        case 'compare-week': {
          const m = this.state.modal;
          if (!m || m.type !== 'compare') break;
          const d = Number(el.dataset.d) || 0;
          const selIds = Array.isArray(m.ids) && m.ids.length ? m.ids : (S.schedules || []).map(s => s.id);
          const maxW = Math.max(1, ...selIds.map(id => Number((S.schedule(id) || {}).totalWeeks) || 18));
          m.week = Math.max(1, Math.min(maxW, (Number(m.week) || 1) + d));
          this.renderModal();
          break;
        }
        case 'school-province': {
          this.state.schools.province = el.dataset.province || '';
          const box = $('#school-list');
          if (box) {
            box.innerHTML = this._schoolList();
            if (global.SakuraI18n) global.SakuraI18n.apply(box);
          }
          this.renderModal();
          break;
        }
        case 'school-jump-az': {
          this._schoolJumpAz(el.dataset.az);
          break;
        }
        case 'pick-school': {
          const Ss = global.SakuraSchools;
          const s = Ss && Ss.byId(el.dataset.id);
          if (!s) break;
          const edu = s.edu;
          if (edu && edu.url) {
            this.state.transfer.eduProtocol = edu.protocol;
            this.state.transfer.eduUrl = edu.url;
            this.state.transfer.eduAdapter = edu.adapter || '';
            this.state.transfer.edu = { protocol: edu.protocol, step: 'idle', message: '' };
            this.state.modal = null;
            this.renderModal();
            this.render(true);
            if (window.SakuraNative && window.SakuraNative.available) {
              this.eduStartImport();
            } else {
              this.toast('已选「' + s.name + '」，地址已自动填入');
            }
          } else if (edu && edu.protocol) {
            this.state.transfer.eduProtocol = edu.protocol;
            this.state.transfer.eduUrl = '';
            this.state.transfer.edu = { protocol: edu.protocol, step: 'idle', message: '' };
            this.state.modal = null;
            this.renderModal();
            this.render(true);
            this.toast('已选「' + s.name + '」，请手动补全教务系统地址');
          } else {
            this.state.modal = null;
            this.renderModal();
            this.toast('「' + s.name + '」的官网与教务系统待补充，可先手动填写教务地址');
          }
          break;
        }
        case 'edu-clear': {
          const nat = global.SakuraNative;
          if (nat && nat.eduClearCookies) nat.eduClearCookies();
          this.state.transfer.edu = { protocol: this.state.transfer.eduProtocol || 'qz', step: 'idle', message: '' };
          this.render(true);
          this.toast('已清除教务登录状态');
          break;
        }
        case 'edu-debug-export': {
          const edu = this.state.transfer.edu || {};
          const Edu = global.SakuraEdu;
          const payload = (Edu && Edu.sanitizeEduDebugSample)
            ? Edu.sanitizeEduDebugSample({ captured: edu.captured, html: edu.html })
            : JSON.stringify({ app: APP_VERSION, protocol: edu.protocol || '', captured: edu.captured || [], html: edu.html || '' }, null, 2);
          download('樱花课程表-脱敏样本.json', payload, 'application/json;charset=utf-8');
          this.toast('已导出脱敏样本（学号/Cookie 已抹除），反馈缺课时直接附上即可', true);
          break;
        }
        /* ---------------------- 导入后的新课表配置流程 ---------------------- */
        case 'flow-next': {
          const f = this.state.importFlow;
          if (!f) break;
          if (f.step === 'basic') {
            this.commitFlowBasic();
            f.step = 'time';
          }
          this.renderModal();
          break;
        }
        case 'flow-back': {
          const f = this.state.importFlow;
          if (!f) break;
          if (f.step === 'time') f.step = 'basic';
          this.renderModal();
          break;
        }
        case 'flow-preset': {
          const f = this.state.importFlow;
          if (!f) break;
          const p = el.dataset.preset;
          const d = this.ensureSectionDraft();
          let secs = null;
          if (p === 'own' && f.ownSections && f.ownSections.length) {
            secs = f.ownSections.map(s => ({ ...s }));
          } else if (p === 'mine') {
            const tpl = this.loadMySectionsTemplate();
            if (tpl) secs = tpl.map(s => ({ no: s.no, start: s.start, end: s.end }));
          } else if (p === 'p800' || p === 'p820' || p === 'p830') {
            const mStart = p === 'p820' ? '08:20' : (p === 'p830' ? '08:30' : '08:00');
            const g = { duration: 45, breakMin: 10, bigBreakMin: 20, blocks: [{ start: mStart, count: 4 }, { start: '13:30', count: 4 }, { start: '19:00', count: 3 }] };
            const r = this.buildFlowSections(g);
            if (r.ok) { secs = r.sections; f.gen = g; }
          } else if (p === 'default') {
            secs = D.DEFAULT_SECTIONS.map(s => ({ no: s.no, start: s.start, end: s.end }));
          }
          if (secs && secs.length) {
            d.sections = secs;
            f.gen = this.deriveFlowGen(secs);
            this.renderModal();
          }
          break;
        }
        case 'flow-save-mine': {
          const f = this.state.importFlow;
          if (!f) break;
          const d = this.ensureSectionDraft();
          if (d && d.sections && d.sections.length) {
            try { localStorage.setItem('sakura.mySectionsTemplate.v1', JSON.stringify(d.sections.map((s, i) => ({ no: i + 1, start: s.start, end: s.end })))); } catch (e) { /* ignore */ }
            this.renderModal();
          }
          break;
        }
        case 'prev-merge-dups': {
          const kind = el.dataset.kind || 'img';
          const p = kind === 'csv' ? this.state.transfer.pending : this.state.transfer.imagePending;
          if (!p || !Array.isArray(p.courses)) break;
          const map = new Map();
          const merged = [];
          p.courses.forEach(c => {
            const key = String(c && c.name || '').trim().toLowerCase();
            if (!key) { merged.push(c); return; }
            if (!map.has(key)) {
              const copy = { ...c, sessions: (c.sessions || []).slice() };
              map.set(key, copy);
              merged.push(copy);
            } else {
              const base = map.get(key);
              if (!base.location && c.location) base.location = c.location;
              if (!base.teacher && c.teacher) base.teacher = c.teacher;
              (c.sessions || []).forEach(s => base.sessions.push(s));
            }
          });
          p.courses = merged;
          this.renderModal();
          break;
        }
        case 'prev-quick-wk': {
          const kind = el.dataset.kind || 'img';
          const ci = Number(el.dataset.ci);
          const si = Number(el.dataset.si);
          const mode = el.dataset.mode || 'all';
          const p = kind === 'csv' ? this.state.transfer.pending : this.state.transfer.imagePending;
          const sess = p && p.courses && p.courses[ci] && p.courses[ci].sessions && p.courses[ci].sessions[si];
          if (!sess) break;
          const total = Math.max(1, Number(S.activeSchedule().totalWeeks) || 18);
          const wks = [];
          for (let w = 1; w <= total; w++) {
            if (mode === 'odd' && w % 2 === 0) continue;
            if (mode === 'even' && w % 2 === 1) continue;
            wks.push(w);
          }
          sess.weeks = wks;
          delete p.courses[ci]._inferredWeeks;
          this.renderModal();
          break;
        }
        case 'import-done-dismiss': {
          this.state.importDoneCard = null;
          const elCard = document.querySelector('.import-done-card');
          if (elCard) elCard.remove();
          break;
        }
        case 'import-done-remind': {
          this.state.importDoneCard = null;
          if (this.showPermissions && window.SakuraNative && window.SakuraNative.available) {
            this.render(true);
            this.showPermissions();
          } else {
            this.state.view = 'settings';
            this.state.settingsPage = 'remind';
            this.render();
          }
          break;
        }
        case 'import-done-widget': {
          this.state.importDoneCard = null;
          this.state.view = 'settings';
          this.state.settingsPage = 'look';
          this.render();
          break;
        }
        case 'flow-gen-apply': {
          const f = this.state.importFlow;
          if (!f || !f.gen) break;
          const r = this.buildFlowSections(f.gen);
          if (!r.ok) { this.toast(r.error || '排不出来', true); break; }
          const d = this.ensureSectionDraft();
          d.sections = r.sections;
          f.genOpen = false;
          this.renderModal();
          this.toast('已生成 ' + r.sections.length + ' 节时间表');
          break;
        }
        case 'flow-pad-sections': {
          const f = this.state.importFlow;
          if (!f) break;
          const d = this.ensureSectionDraft();
          const val = this.validateFlowSections(d.sections, f.scheduleId);
          if (val.maxCourseSec > d.sections.length) {
            d.sections = D.resizeSections(d.sections, Math.min(20, val.maxCourseSec));
            f.gen = this.deriveFlowGen(d.sections);
            this.renderModal();
            this.toast('已补齐到 ' + d.sections.length + ' 节');
          }
          break;
        }
        case 'flow-pick-monday': {
          const f = this.state.importFlow;
          if (!f) break;
          const off = Number(el.dataset.offset) || 0;
          const now = new Date();
          const wd = (now.getDay() + 6) % 7;
          now.setDate(now.getDate() - wd + off * 7);
          const ymd = D.ymd(now);
          S.updateSchedule(f.scheduleId, { startDate: ymd });
          f.termMissing = false;
          this.renderModal();
          break;
        }
        case 'flow-align-monday': {
          const f = this.state.importFlow;
          if (!f) break;
          const sem = S.schedule(f.scheduleId);
          const d = sem && D.parseYMD(sem.startDate);
          if (!d) break;
          const wd = (d.getDay() + 6) % 7;
          d.setDate(d.getDate() - wd);
          S.updateSchedule(f.scheduleId, { startDate: D.ymd(d) });
          f.termMissing = false;
          this.renderModal();
          this.toast('已对齐到该周周一');
          break;
        }
        case 'flow-quick-finish': {
          const f = this.state.importFlow;
          if (!f) break;
          this.commitFlowBasic();
          this.finishImportFlow();
          break;
        }
        case 'flow-finish': {
          const f = this.state.importFlow;
          if (!f) break;
          const d = this.ensureSectionDraft();
          const val = this.validateFlowSections(d.sections, f.scheduleId);
          if (!val.ok) {
            this.toast(val.tooFew ? '节数少于课表最大节次，请先补齐' : '存在时间重叠或倒序，请先修正', true);
            break;
          }
          this.finishImportFlow();
          break;
        }
        case 'template-csv':
          download('樱花课程表模板.csv', D.coursesToCSV([{
            name: '数据结构', teacher: '张明', color: '#3F7DA3', note: '',
            sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3, 4, 5, 6, 7, 8], location: '教 A-302', teacher: '' }]
          }]), 'text/csv;charset=utf-8');
          this.toast('模板已下载，照这个表头填');
          break;
        case 'pick-file': {
          const input = document.querySelector('[data-file="' + el.dataset.target + '"]');
          if (input) input.click();
          break;
        }
        case 'export-csv': {
          const sem = S.activeSchedule();
          download(sem.name + '.csv', D.coursesToCSV(S.coursesOf(sem.id)), 'text/csv;charset=utf-8');
          this.toast('CSV 导出了');
          break;
        }
        case 'export-xls': {
          const sem = S.activeSchedule();
          download(sem.name + '.xls', D.coursesToXLS(S.coursesOf(sem.id)), 'application/vnd.ms-excel;charset=utf-8');
          this.toast('XLS 导出了，Excel / WPS 直接打开');
          break;
        }
        case 'export-ics': {
          const sem = S.activeSchedule();
          download(sem.name + '.ics', D.toICS(sem, S.coursesOf(sem.id), null, S.overridesOf(sem.id)), 'text/calendar;charset=utf-8');
          this.toast('ICS 导出了，丢进系统日历试试');
          break;
        }
        case 'export-json':
          download('樱花课程表备份-' + D.ymd(new Date()) + '.json', S.exportJSON(), 'application/json');
          S.updateSettings({ lastBackupAt: Date.now() });
          this.toast('整份备份已下载');
          break;
        case 'webdav-test':
        case 'webdav-upload':
        case 'webdav-download': {
          const WD = global.SakuraWebDAV;
          if (!WD) { this.toast('WebDAV 模块未加载', true); break; }
          const url = String((document.getElementById('wd-url') || {}).value || '').trim();
          const username = String((document.getElementById('wd-user') || {}).value || '').trim();
          const password = String((document.getElementById('wd-pass') || {}).value || '');
          const filename = String((document.getElementById('wd-file') || {}).value || 'sakura-backup.json').trim() || 'sakura-backup.json';
          S.updateSettings({ webdav: { url, username, filename } });
          WD.setPassword(password);
          /* 每次按 id 重新取状态节点：恢复备份后会 render() 重建设置页，旧引用会脱离 DOM */
          const setMsg = (m, bad) => {
            const statusEl = document.getElementById('wd-status');
            if (statusEl) {
              statusEl.textContent = i18nText(m);
              statusEl.style.color = bad ? 'var(--danger, #c64545)' : 'var(--ink-3)';
            }
            if (bad) this.toast(m, true);
          };
          setMsg(act === 'webdav-test' ? '正在测试连接…' : (act === 'webdav-upload' ? '正在上传备份…' : '正在拉取云端备份…'), false);
          if (act === 'webdav-test') {
            WD.testConnection({ url, username, password, filename }).then(r => {
              setMsg(r.ok ? '连接成功！可以直接上传或恢复备份' : (r.error || '连接失败'), !r.ok);
            });
          } else if (act === 'webdav-upload') {
            WD.uploadBackup({ url, username, password, filename }, S.exportJSON()).then(r => {
              if (r.ok) {
                S.updateSettings({ lastBackupAt: Date.now() });
                setMsg('已上传到 WebDAV（' + filename + '）', false);
              } else {
                setMsg(r.error || '上传失败', true);
              }
            });
          } else {
            WD.downloadBackup({ url, username, password, filename }).then(r => {
              if (!r.ok) { setMsg(r.error || '拉取失败', true); return; }
              try {
                const keepBg = (S.settings && S.settings.bgImage) || '';
                const keepWd = { url, username, filename };
                S.importJSON(r.text);
                const keepPatch = { webdav: keepWd };
                if (keepBg) keepPatch.bgImage = keepBg;
                S.updateSettings(keepPatch);
                this.state.week = currentWeek(S.activeSchedule());
                this.render();
                setMsg('已从云端恢复备份', false);
              } catch (e) {
                setMsg('云端备份文件格式不对：' + (e && e.message || e), true);
              }
            });
          }
          break;
        }
        case 'gen-share': {
          const sem = S.activeSchedule();
          const code = D.encodeShare({ ...sem, courses: S.coursesOf(sem.id) });
          this.state.transfer.code = code;
          this.render(true);
          copyText(code).then(ok => this.toast(ok ? '分享码已生成并复制' : '分享码已生成，手动复制一下'));
          break;
        }
        case 'gen-qr': {
          let code = this.state.transfer.code || (document.querySelector('[data-tr="code"]') || {}).value || '';
          if (!code) {
            const sem = S.activeSchedule();
            code = D.encodeShare({ ...sem, courses: S.coursesOf(sem.id) });
            this.state.transfer.code = code;
          }
          this.state.modal = { type: 'share-qr' };
          this.renderModal();
          break;
        }
        case 'image-ai-config': {
          this.closeModal();
          this.state.view = 'settings';
          this.state.settingsPage = 'ai';
          this.render(false, { useCache: true });
          /* 立即重置滚动到顶部，避免被全局 scroll-behavior: smooth 拖成斜向「往左上/右上刷新」 */
          try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (err) { window.scrollTo(0, 0); }
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
          break;
        }
        case 'copy-share': {
          const ta = document.querySelector('[data-tr="code"]');
          const text = (ta && ta.value) || this.state.transfer.code || '';
          if (!text) { this.toast('还没有分享码，先点「生成我的」', true); break; }
          copyText(text).then(ok => this.toast(ok ? '复制好了' : '复制失败，手动选一下'));
          break;
        }
        case 'feedback': {
          const F = global.SakuraFeedback;
          const url = F ? F.feedbackUrl() : '';
          if (F) {
            F.copyDiagnostics().then(ok => {
              if (!url) this.toast(ok ? '诊断信息已复制，把问题和这段信息发给开发者' : '复制失败，手动选一下');
              else if (!ok) this.toast('问卷已打开，简单描述一下问题即可');
              else this.toast('诊断信息已复制，粘贴到问卷里即可');
            });
          }
          if (url) openLink(url);
          break;
        }
        case 'import-share': {
          const text = this.state.transfer.code || (document.querySelector('[data-tr="code"]') || {}).value || '';
          try {
            const data = D.decodeShare(text, 30);
            const sem = S.createSchedule(data.name, { startDate: data.startDate, totalWeeks: data.totalWeeks });
            if (data.sections && data.sections.length) S.updateSchedule(sem.id, { sections: data.sections, sectionsPreset: 0 });
            if (data.style) S.updateSchedule(sem.id, { style: data.style });
            S.addCourses(sem.id, data.courses.map(c => ({
              name: c.name, teacher: c.teacher, location: c.location || '', color: c.color, note: c.note,
              sessions: c.sessions.map(x => ({ day: x.day, start: x.start, end: x.end, weeks: x.weeks, location: x.location, teacher: x.teacher }))
            })));
            this.state.week = currentWeek(S.activeSchedule());
            this.state.transfer.code = '';
            this.state.view = 'week';
            this.render();
            /* 完整克隆：节次时间 / 开学日期 / 周数 / 外观都带过来了，直接可用，跳过配置流程 */
            this.toast('已导入「' + data.name + '」，共 ' + data.courses.length + ' 门课');
          } catch (err) {
            this.toast('这段码读不出来：' + err.message, true);
          }
          break;
        }
        case 'confirm-restore':
          this.confirm('用备份覆盖本地数据？', '现在的课表会被备份里的内容整个替换。', '恢复', true, () => {
            const input = document.querySelector('[data-file="json"]');
            this.closeModal();
            if (input) input.click();
          });
          break;
        case 'confirm-action': {
          const fn = this.state.modal && this.state.modal.confirm && this.state.modal.confirm.action;
          this.closeModal();
          if (fn) fn();
          break;
        }
        /* ---------------------------- 账号与同步 ---------------------------- */
        case 'sync-register':
          this.syncRun(async ui => {
            const v = ui.syncInputs();
            const r = await global.SakuraSync.register({ endpoint: v.endpoint, name: v.name, password: v.password });
            ui.render(true);
            ui.state.modal = { type: 'recovery', code: r.recoveryCode };
            ui.renderModal();
          });
          break;

        case 'sync-login':
          this.syncRun(async ui => {
            const v = ui.syncInputs();
            await global.SakuraSync.login({ endpoint: v.endpoint, name: v.name, password: v.password });
            ui.render(true);
            ui.toast('已登录');
          });
          break;

        case 'sync-logout':
          this.syncRun(async ui => {
            await global.SakuraSync.logout();
            ui.render(true);
            ui.toast('已退出登录');
          });
          break;

        case 'sync-upload':
          this.syncRun(async ui => {
            try {
              const r = await global.SakuraSync.upload();
              ui.render(true);
              ui.toast('已上传 · 云端第 ' + r.rev + ' 版');
            } catch (e) {
              if (e && e.code === 'conflict') {
                this.state.modal = { type: 'sync-conflict' };
                this.renderModal();
              } else {
                throw e;
              }
            }
          });
          break;

        case 'sync-merge-upload':
          this.closeModal();
          this.syncRun(async ui => {
            const r = await global.SakuraSync.mergeUpload();
            ui.render(true);
            const n = Number(r.courses || 0) + Number(r.schedules || 0) + Number(r.overrides || 0);
            ui.toast('已合并上传 · 云端第 ' + r.rev + ' 版' + (n ? '（补进 ' + n + ' 项）' : ''));
          });
          break;

        case 'sync-force-upload':
          this.closeModal();
          this.syncRun(async ui => {
            const r = await global.SakuraSync.upload({ force: true });
            ui.render(true);
            ui.toast('已用本机覆盖 · 云端第 ' + r.rev + ' 版');
          });
          break;

        case 'sync-conflict-download':
          this.closeModal();
          this.confirm('用云端备份覆盖本地课表？', '现在的课表会被云端那份整个替换，撤不回来。', '恢复', true, () => {
            this.syncRun(async ui => {
              const r = await global.SakuraSync.download();
              ui.render(true);
              ui.toast(r.empty ? '云端还没有备份' : '已从云端恢复');
            });
          });
          break;

        case 'sync-download':
          this.confirm('用云端备份覆盖本地课表？', '现在的课表会被云端那份整个替换，撤不回来。', '恢复', true, () => {
            this.syncRun(async ui => {
              const r = await global.SakuraSync.download();
              ui.render(true);
              ui.toast(r.empty ? '云端还没有备份' : '已从云端恢复');
            });
          });
          break;

        case 'sync-recover':
          this.syncRun(async ui => {
            const v = ui.syncInputs();
            const r = await global.SakuraSync.recover({
              endpoint: v.endpoint, name: v.name, code: v.recovery, password: v.newPassword
            });
            ui.render(true);
            if (!r.hasBackup) { ui.toast('密码已重设，云端还没有备份'); return; }
            ui.confirm('用找回的备份覆盖本机课表？', '本机现在的课表会被云端那份替换。', '恢复', true, () => {
              try {
                /* 云端备份不含背景图（见 SakuraSync.cloudPayload），找回时保留本机那张 */
                const keepBg = (S.settings && S.settings.bgImage) || '';
                S.importJSON(r.plain);
                if (keepBg) S.updateSettings({ bgImage: keepBg });
                ui.render(true);
                ui.toast('已恢复云端课表');
              } catch (e) {
                ui.toast('备份读不出来：' + e.message, true);
              }
            });
          });
          break;

        case 'sync-remove': {
          const v = this.syncInputs();
          if (!v.confirmPassword) { this.toast('先在上面输入密码确认', true); break; }
          this.confirm('注销并删除云端数据？', '云端备份会被永久删除，本机课表不受影响。', '注销', true, () => {
            this.syncRun(async ui => {
              await global.SakuraSync.remove(v.confirmPassword);
              ui.render(true);
              ui.toast('云端账号已删除');
            });
          });
          break;
        }

        default: break;
      }
    },

    shiftWeek(delta) {
      const sem = S.activeSchedule();
      const style = sem.style || {};
      const wf = Math.max(1, Math.min(sem.totalWeeks, Number(style.weekFrom) || 1));
      const wt = Math.max(wf, Math.min(sem.totalWeeks, Number(style.weekTo) || sem.totalWeeks));
      const next = Math.max(wf, Math.min(wt, this.state.week + delta));
      if (next === this.state.week) return;
      const track = this.state.view === 'week' ? $('.board-track') : null;
      this.state.week = next;
      if (this.state.view !== 'week') { this.state.view = 'week'; this.render(); return; }
      /* 箭头/键盘切周：用同一套 transform 动画，滑到目标 pane 后无缝归位 */
      if (track) {
        const w = track.clientWidth || (track.parentElement && track.parentElement.clientWidth) || 1;
        const m = getComputedStyle(track).transform.match(/matrix\(([^)]+)\)/);
        const curX = m ? (parseFloat(m[1].split(',')[4]) || 0) : 0;
        const targetPx = curX - delta * w;   /* delta>0 下一周左移一格；delta<0 上一周右移一格 */
        track.style.transition = 'transform 300ms cubic-bezier(.22,.61,.36,1)';
        track.style.transform = 'translateX(' + targetPx + 'px)';
        setTimeout(() => { this.settleWeekBoard(); }, 320);
        return;
      }
      this.render();
    },

    confirm(title, text, label, danger, action) {
      this.state.modal = { type: 'confirm', confirm: { title, text, label, danger, action } };
      this.renderModal();
    },

    openCourse(courseId, day, sec) {
      if (courseId ? !this.feat('editCourse') : !this.feat('addCourse')) return;
      const sem = S.activeSchedule();
      if (courseId) {
        const c = S.course(courseId);
        if (!c) return;
        this.state.draft = {
          id: c.id, scheduleId: c.scheduleId, name: c.name, teacher: c.teacher,
          location: c.location, note: c.note, color: c.color,
          sessions: c.sessions.map(s => ({ ...s, weeks: s.weeks.slice() }))
        };
      } else {
        const all = Array.from({ length: sem.totalWeeks }, (_, i) => i + 1);
        const start = Math.min(sec || 1, sem.sections.length);
        const end = Math.min(start + 1, sem.sections.length);
        this.state.draft = {
          id: null, scheduleId: sem.id, name: '', teacher: '', location: '', note: '',
          color: D.PALETTE[S.coursesOf(sem.id).length % D.PALETTE.length],
          sessions: [{
            id: null,
            day: day || D.weekdayOf(new Date()),
            start, end,
            weeks: all,
            location: '', teacher: ''
          }]
        };
      }
      this.state.modal = { type: 'course' };
      this.renderModal();
    },

    openDetail(id) {
      this.state.modal = { type: 'detail', id };
      this.renderModal();
    },

    /* 点提醒通知 → 直达「今日」页，并高亮对应的那门课（通知里带着日期 / 节次 / 课程 id） */
    openTodayFromNotification(d) {
      d = d || {};
      if (this.state.modal) { this.state.modal = null; this.renderModal(); }
      this.state.view = 'today';
      this.state.settingsPage = null;
      const todayKey = D.ymd(new Date());
      const sameDay = !d.date || d.date === todayKey;
      this.state.todayHighlight = (sameDay && (d.session || d.course))
        ? { sessionId: d.session || '', courseId: d.course || '', date: d.date || todayKey, at: Date.now() }
        : null;
      this.render();
      window.scrollTo(0, 0);
      const row = document.querySelector('.day-row.is-flash');
      if (row && row.scrollIntoView) {
        try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* 旧内核忽略 */ }
      }
      clearTimeout(this._todayHlTimer);
      this._todayHlTimer = setTimeout(() => {
        this.state.todayHighlight = null;
        document.querySelectorAll('.day-row.is-flash').forEach(el => el.classList.remove('is-flash'));
      }, 4200);
    },

    openWeek() {
      this.state.modal = { type: 'week' };
      this.renderModal();
    },

    openSearch() {
      if (!this.feat('search')) return;
      this.state.search = '';
      this.state.modal = { type: 'search' };
      this.renderModal();
    },

    openSchedules() {
      this.state.modal = { type: 'schedules' };
      this.renderModal();
    },

    saveCourse() {
      const d = this.state.draft;
      if (!d) return;
      if (!String(d.name || '').trim()) { this.toast('课程名还没写', true); const el = $('#form-name'); if (el) el.focus(); return; }
      const sessions = d.sessions.filter(s => s.weeks && s.weeks.length);
      if (!sessions.length) { this.toast('至少给它一个周次', true); return; }
      S.upsertCourse({ ...d, sessions });
      this.closeModal();
      this.render(true);
      this.toast(d.id ? '改好了' : '添加了「' + d.name + '」');
    },

    saveOverride() {
      const d = this.state.overrideDraft;
      if (!d) return;
      const sem = S.activeSchedule();
      if (d.kind === 'move') {
        const s = D.hmToMin(d.start), e = D.hmToMin(d.end);
        if (s == null || e == null || e <= s) { this.toast('结束时间要晚于开始时间', true); return; }
        if (e - s > 8 * 60) { this.toast('这一段有点太长了，再确认一下', true); return; }
      }
      if (d.kind === 'normal') {
        const existing = S.overrideFor(d.sessionId, d.date);
        if (existing) S.deleteOverride(existing.id);
      } else {
        S.upsertOverride({
          scheduleId: sem.id,
          courseId: d.courseId,
          sessionId: d.sessionId,
          date: d.date,
          kind: d.kind,
          start: d.start,
          end: d.end,
          location: d.location,
          note: d.note
        });
      }
      this.closeModal();
      this.render(true);
      this.toast(d.kind === 'normal' ? '恢复照常了' : (d.kind === 'cancel' ? '这一节已取消' : '这一次改好了'));
    },

    saveNewSchedule(form) {
      const name = (form.querySelector('[data-nf="name"]').value || '').trim() || '新课表';
      const startDate = form.querySelector('[data-nf="startDate"]').value;
      const totalWeeks = Number(form.querySelector('[data-nf="totalWeeks"]').value);
      const copy = form.querySelector('[data-nf="copy"]').checked;
      const source = S.activeSchedule();
      const sourceCourses = copy ? S.coursesOf(source.id) : [];
      const sections = copy ? source.sections.map(s => ({ ...s })) : null;
      const s = S.createSchedule(name, { startDate, totalWeeks });
      if (sections) S.updateSchedule(s.id, { sections });
      if (copy && sourceCourses.length) {
        S.addCourses(s.id, sourceCourses.map(c => ({
          name: c.name, teacher: c.teacher, location: c.location, color: c.color, note: c.note,
          sessions: c.sessions.map(x => ({ day: x.day, start: x.start, end: x.end, weeks: x.weeks, location: x.location, teacher: x.teacher }))
        })));
      }
      this.state.week = currentWeek(S.activeSchedule());
      this.closeModal();
      this.render();
      this.toast('新课表建好了');
    },

    importJSONText(text) {
      try {
        S.importJSON(text, false);
        this.applyTheme(S.settings.theme);
      this.applyMotion();
      this.applyCustomFont();
        this.state.week = currentWeek(S.activeSchedule());
        this.closeModal();
        this.render();
        this.toast('备份已恢复');
      } catch (err) {
        const msg = String((err && err.message) || '');
        this.toast('备份读不出来：' + (/[\u4e00-\u9fff]/.test(msg) ? msg : '文件不是有效的备份'), true);
      }
    },

    askNotify(force) {
      const nat = window.SakuraNative;
      if (nat && nat.available) {
        const ps = this.permissionState();
        if (ps.notifications) { this.toast('通知已经开着'); return; }
        if (ps.notifyPerm && (!ps.notifyEnabled || !ps.notifyChannel)) {
          nat.openNotificationSettings();
          this.toast('通知被系统关掉了，在设置里打开');
          return;
        }
        nat.requestNotifications();
        this.toast('在系统弹窗里允许一下通知；如果没弹，点「系统设置」手动打开');
        return;
      }
      if (!('Notification' in window)) { this.toast('这个浏览器不支持通知', true); return; }
      if (Notification.permission === 'granted') { this.toast('通知已经开着'); return; }
      if (Notification.permission === 'denied') { this.toast('通知被浏览器拦了，去站点设置里打开', true); return; }
      Notification.requestPermission().then(p => {
        S.updateSettings({ notifyAsked: true });
        this.toast(p === 'granted' ? '好，到点会提醒你' : '那就在页面里提醒', p !== 'granted');
        if (this.state.view === 'settings') this.render(true);
      });
    },

    /* ----------------------------- 定时 ----------------------------- */

    tick() {
      if (!this.state.lastSignature) this.state.lastSignature = '';
      const sem = S.activeSchedule();
      const courses = S.coursesOf(sem.id);
      const now = new Date();
      const st = D.nowState(courses, sem.sections, sem, now, S.overridesOf(sem.id));
      /* 倒计时按分钟精确变化：放进当前节剩余、下一节开始前剩余分钟，今日页/时钟页不会滞后 5 分钟 */
      const mins = D.nowMinutes(now);
      const curLeft = st.current ? (st.current.endMin - mins) : '';
      const nextIn = st.next ? (st.next.startMin - mins) : '';
      const sig = [st.kind, st.current && st.current.session.id, st.next && st.next.session.id, curLeft, nextIn].join('|');
      if (sig !== this.state.lastSignature) {
        this.state.lastSignature = sig;
        if (this.state.view === 'today' || this.state.view === 'clock') this.render(true);
      }
      const clock = $('[data-clock]');
      if (clock) {
        const now = new Date();
        clock.childNodes[0].nodeValue = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
        const small = clock.querySelector('small');
        if (small) small.textContent = pad2(now.getSeconds());
      }
      /* 防烧屏：时钟页是长时间静态画面，每 60 秒微移几个像素，避免 OLED 烧屏 */
      if (this.state.view === 'clock' && this.feat('burnIn')) {
        const off = [[0, 0], [2, 1], [1, 2], [-2, 1], [-1, -2]][Math.floor(Date.now() / 60000) % 5];
        const focus = $('.focus');
        if (focus) focus.style.transform = 'translate(' + off[0] + 'px,' + off[1] + 'px)';
      }
    }
  });
})(window);
