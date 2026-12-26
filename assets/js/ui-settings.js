/* ============================================================================
 * ui-settings.js — 设置、弹层（含更新公告）与权限自检（由 ui.js 拆出）
 * 依赖 ui.js 暴露的 global.SakuraUIKit（共享辅助与 UI 主对象），通过 Object.assign 挂回 SakuraUI。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const K = global.SakuraUIKit;
  const {
    D, S, $, $$, esc, SETTINGS_PAGES, THEMES, PALETTE_PRESETS, APP_VERSION, RELEASE_NOTES, ICON, sakuraMark, WEATHER_ICONS, weatherMeta, fmtSize, currentWeek, i18nText, download
  } = K;

  Object.assign(K.UI, {
    /* ----------------------------- 设置 ----------------------------- */

    settingsView(sem) {
      const st = S.settings;
      const style = sem.style || {};
      const courses = S.coursesOf(sem.id);
      const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
      const inWebView = /Android.*;\s*wv\)/i.test(navigator.userAgent || '');
      const nat = (window.SakuraNative && window.SakuraNative.available) ? window.SakuraNative.status() : null;
      const ps = nat ? this.permissionState() : null;

      const row = (label, hint, control, cls) =>
        '<div class="row' + (cls ? ' ' + cls : '') + '"><div class="row-label"><b>' + label + '</b><span>' + hint + '</span></div>' +
        '<div class="row-control">' + control + '</div></div>';
      const sw = (key, on) =>
        '<label class="switch"><input type="checkbox" data-style-toggle="' + key + '"' + (on ? ' checked' : '') + '><i></i></label>';
      const styleSwitch = (label, hint, key, on) => row(label, hint, sw(key, on));
      const rng = (key, val, min, max, step, unit) =>
        '<input class="range" type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-style-range="' + key + '" data-unit="' + (unit || '') + '">' +
        '<span class="range-val">' + val + (unit || '') + '</span>';
      const styleRange = (label, hint, key, val, min, max, step, unit) => row(label, hint, rng(key, val, min, max, step, unit));
      const styleText = (label, hint, key, val, opts) =>
        row(label, hint, '<select class="select" data-style-text="' + key + '">' +
          opts.map(([v, text]) => '<option value="' + v + '"' + (val === v ? ' selected' : '') + '>' + text + '</option>').join('') +
          '</select>');
      const colorRow = (label, hint, key, fallback) =>
        row(label, hint, '<input class="color-input" type="color" value="' + (style[key] || fallback) + '" data-style-color="' + key + '">' +
          '<button class="btn btn-sm btn-ghost" data-act="style-color-reset" data-key="' + key + '">跟随主题</button>');
      const selectRange = (key, val, min, max, unit, labels) =>
        '<select class="select" data-style-select="' + key + '">' +
        Array.from({ length: max - min + 1 }, (_, i) => min + i).map(n =>
          '<option value="' + n + '"' + (Number(val) === n ? ' selected' : '') + '>' +
          (labels && labels[n - 1] ? labels[n - 1] : n + (unit || '')) + '</option>'
        ).join('') + '</select>';

      const themeCards = THEMES.map(t =>
        '<button class="theme-card' + (t.id === st.theme ? ' is-active' : '') + '" data-act="set-theme" data-theme="' + t.id + '">' +
        '<div class="theme-swatch" data-swatch="' + t.id + '"><i></i><i></i></div>' +
        '<b>' + t.name + '</b><span>' + t.note + '</span></button>'
      ).join('');

      const nativePanel = nat
        ? '<section class="panel"><div class="panel-head"><div><h2>手机</h2><p>装进 App 之后，闹钟与日历交给系统，关掉页面也能提醒。</p></div>' +
          '<span class="stat is-accent"><b>原生</b> 已连接</span></div>' +
          row('通知权限', '没这个就弹不出提醒',
            '<span class="stat"><b>' + (ps.notifications ? '已允许' : (!ps.notifyPerm ? '未允许' : (!ps.notifyEnabled ? '系统已关闭' : '提醒渠道已关闭'))) + '</b></span>' +
            '<button class="btn btn-sm" data-act="native-notify">' + (ps.notifications ? '再检查一次' : (ps.notifyPerm ? '去设置' : '申请通知权限')) + '</button>' +
            (ps.notifications ? '' : '<button class="btn btn-sm btn-ghost" data-act="native-notify-settings">系统设置</button>')) +
          (this.feat('calendar') ? row('系统日历', '写进「樱花课程表」日历，并自带提前 10 分钟的日历提醒',
            '<span class="stat"><b>' + (ps.calendar ? '可写入' : '未授权') + '</b></span>' +
            '<button class="btn btn-sm' + (ps.calendar ? ' btn-ghost' : '') + '" data-act="native-calendar">' + (ps.calendar ? '已授权' : '授权日历') + '</button>' +
            '<button class="btn btn-sm btn-primary" data-act="sync-calendar">同步未来 8 周</button>' +
            '<button class="btn btn-sm btn-ghost" data-act="open-calendar">打开日历</button>') : '') +
          row('安装未知应用', '应用内更新下载后安装用；每次更新检查一次',
            '<span class="stat"><b>' + (ps.installUnknown ? '已允许' : '未开启') + '</b></span>' +
            '<button class="btn btn-sm' + (ps.installUnknown ? ' btn-ghost' : '') + '" data-act="native-install-perm">' + (ps.installUnknown ? '已允许' : '去开启') + '</button>') +
          row('权限自检', '通知、精确闹钟、锁屏通知、日历、安装未知应用；缺哪个都会提示',
            '<button class="btn btn-sm" data-act="check-permissions">重新检查</button>') +
          '<div class="row is-stack"><div class="row-label"><b>怎么工作</b><span>每次改课表都会重排未来 60 天的闹钟；日历要手动点同步</span></div>' +
          '<div class="row-control"><span style="font-size:11px;color:var(--ink-3);line-height:1.7">' +
          '临时调整会自动带进提醒和日历。重新同步只替换上一次生成的课表事件，不碰你原有的日程。</span></div></div>' +
          '</section>'
        : '';

      const featurePanel =
        '<section class="panel"><div class="panel-head"><div><h2>触感与动态反馈</h2><p>线性马达分级震动、按压回弹与极淡柔光反馈，随时可关闭。</p></div></div>' +
        row('按键震动', '操作时的线性马达清脆震动反馈', '<label class="switch"><input type="checkbox" data-setting="haptics"' + (st.haptics === true ? ' checked' : '') + '><i></i></label>') +
        row('震动强度', '低 / 中 / 高，开启后按此强度生效', '<select class="select" data-setting="hapticsLevel">' +
          [['1', '低'], ['2', '中'], ['3', '高']].map(([v, t]) => '<option value="' + v + '"' + (Number(st.hapticsLevel) === Number(v) ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>') +
        row('动态反馈', '按压弹簧回弹、极淡柔光涟漪与流畅微动效', '<label class="switch"><input type="checkbox" data-setting="motionEffects"' + (st.motionEffects !== false ? ' checked' : '') + '><i></i></label>') +
        row('Wi-Fi 下自动下载更新', '检测到新版本且连着 Wi-Fi 时在后台静默下好安装包，下次点开直接安装（流量不偷跑）',
          '<label class="switch"><input type="checkbox" data-setting="autoDownloadUpdate"' + (st.autoDownloadUpdate !== false ? ' checked' : '') + '><i></i></label>') +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>界面与辅助开关</h2><p>仅保留常用开关，关掉后入口隐藏、数据不会丢失。</p></div></div>' +
        [
          ['ai', 'AI 助手', '右下角快捷聊天改课表入口'],
          ['conflict', '冲突提示', '同时间多门课时在课程块上标出红点'],
          ['weekChanges', '临时变动条', '在周视图顶部列出本周临时调课/停课'],
          ['animations', '过渡动画', '弹窗与导航切换动画']
        ].map(([key, label, hint]) => row(label, hint, '<label class="switch"><input type="checkbox" data-feature="' + key + '"' +
          (this.feat(key) ? ' checked' : '') + '><i></i></label>')).join('') +
        '</section>';

      const termPanel =
        '<section class="panel"><div class="panel-head"><div><h2>学期</h2><p>开学日期决定第几周，填开始上课那天（通常是第 1 周周一）。</p></div>' +
        '<span class="stat"><b>' + sem.totalWeeks + '</b> 周</span></div>' +
        row('课表名称', '可以按学期或方案命名', '<input class="input grow" value="' + esc(sem.name) + '" data-sem="name" maxlength="30">') +
        row('开学日期', '开始上课那天（第 1 周的周一，不是报到日）', '<input class="input" type="date" value="' + esc(sem.startDate) + '" data-sem="startDate">' +
          '<span style="font-size:11px;color:var(--ink-3)">今天是第 ' + Math.max(1, Math.min(sem.totalWeeks, D.weekOf(sem, new Date()))) + ' 周</span>') +
        row('学期总周数', '周次选择器会出现 1 到这一周', '<select class="select" data-sem="totalWeeks">' +
          Array.from({ length: 26 }, (_, i) => i + 5).map(n => '<option value="' + n + '"' + (n === sem.totalWeeks ? ' selected' : '') + '>' + n + ' 周</option>').join('') +
          '</select>') +
        row('当前周', '可以手动指定；设成「跟随日期」就按开学日期算',
          '<select class="select" data-sem="weekOverride">' +
          '<option value="0"' + (!Number(sem.weekOverride) ? ' selected' : '') + '>跟随日期（第 ' + Math.max(1, Math.min(sem.totalWeeks, D.weekOf(sem, new Date()))) + ' 周）</option>' +
          Array.from({ length: sem.totalWeeks }, (_, i) => i + 1).map(n =>
            '<option value="' + n + '"' + (Number(sem.weekOverride) === n ? ' selected' : '') + '>第 ' + n + ' 周</option>'
          ).join('') + '</select>') +
        row('课表操作', '复制一份做新学期，或删掉不要的',
          '<button class="btn btn-sm" data-act="copy-schedule">复制当前</button>' +
          '<button class="btn btn-sm btn-danger" data-act="confirm-delete-schedule"' + (S.schedules.length <= 1 ? ' disabled' : '') + '>删除当前</button>') +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>课程时间</h2><p>用滚轮调整一天几节、每节什么时候上课；保存后立刻应用到周视图与提醒。</p></div></div>' +
        '<div class="row"><div class="row-label"><b>一天 ' + sem.sections.length + ' 节</b><span>' +
          esc((sem.sections[0] || {}).start || '') + ' 开始 · ' + esc((sem.sections[sem.sections.length - 1] || {}).end || '') + ' 结束</span></div>' +
        '<div class="row-control"><button class="btn btn-sm btn-primary" data-act="open-timetable">用滚轮调整</button></div></div>' +
        '</section>';

      const hueVal = style.colorHue == null ? 205 : Number(style.colorHue);
      const hueWheel =
        '<div class="hue-row">' +
          '<div class="hue-disc' + (style.colorHue == null ? ' is-off' : '') + '" id="hue-disc" data-act="pick-hue"' +
            ' style="--hue:' + hueVal + '" title="拖动圆点选主色">' +
            '<span class="hue-center"></span><i class="hue-knob"></i>' +
          '</div>' +
          '<div class="hue-side">' +
            '<b class="hue-name">' + (style.colorHue == null ? '未选主色' : '主色 H ' + hueVal + '°') + '</b>' +
            '<span class="hue-tip">拖圆点选主色，跟随越高换得越多</span>' +
          '</div>' +
        '</div>';

      const bgImg = String(st.bgImage || '');
      const bgDim = Number(st.bgDim != null ? st.bgDim : 62) || 0;
      const bgPanel =
        '<section class="panel"><div class="panel-head"><div><h2>课表背景图</h2><p>给周视图垫一张图片，文字照样看得清；图片压缩后只存在这台设备。</p></div>' +
        (bgImg ? '<button class="btn btn-sm btn-ghost" data-act="clear-bg">移除图片</button>' : '') + '</div>' +
        row('背景图片', bgImg ? '已设置；可以换一张或移除' : '选一张 JPG / PNG，自动压缩后保存',
          '<button class="btn btn-sm' + (bgImg ? '' : ' btn-primary') + '" data-act="pick-bg">' + (bgImg ? '更换图片' : '选择图片') + '</button>') +
        (bgImg ? '<div class="bg-preview" style="background-image:url(&quot;' + bgImg + '&quot;)"></div>' : '') +
        '<div class="row"><div class="row-label"><b>遮罩浓度</b><span>越高图片越淡、文字越清楚</span></div>' +
        '<div class="row-control"><input class="range" type="range" min="0" max="85" step="1" value="' + bgDim + '" data-bg-dim><span class="range-val">' + bgDim + '%</span></div></div>' +
        '</section>';

      const activePal = String((style && style.paletteId) || '');
      const paletteCards = PALETTE_PRESETS.map(p => {
        const isOn = activePal === p.id;
        return '<button type="button" class="palette-btn' + (isOn ? ' is-active' : '') + '" data-act="apply-palette" data-palette="' + p.id + '" aria-pressed="' + (isOn ? 'true' : 'false') + '">' +
        '<div class="palette-head"><b>' + i18nText(p.name) + '</b>' + (isOn ? '<span class="palette-badge">✓ ' + i18nText('已选用') + '</span>' : '') + '</div><div class="palette-dots">' +
        p.colors.slice(0, 6).map(c => '<i style="background:' + c + '"></i>').join('') +
        '</div></button>';
      }).join('');
      const fontName = String(st.customFontName || '');
      const fontPanel =
        '<section class="panel"><div class="panel-head"><div><h2>自定义字体</h2><p>导入本地 .ttf / .otf 字体文件，立刻应用到整张课表与导出图片。</p></div>' +
        (fontName ? '<button class="btn btn-sm btn-ghost" data-act="clear-font">恢复默认</button>' : '') + '</div>' +
        row('当前字体', fontName ? esc(fontName) : '系统默认字体',
          '<button class="btn btn-sm' + (fontName ? '' : ' btn-primary') + '" data-act="pick-font">' + (fontName ? '更换字体' : '选择字体文件') + '</button>') +
        '</section>';

      const lookPanel =
        '<section class="panel"><div class="panel-head"><div><h2>主题</h2><p>四套配色；颜色、字号、格子都能单独改。</p></div></div>' +
        '<div class="row"><div class="row-control" style="grid-column:1/-1;display:block;width:100%"><div class="theme-grid">' + themeCards + '</div></div></div>' +
        row('跟随系统深色', '系统切到深色时自动用「深色」主题', '<label class="switch"><input type="checkbox" data-setting="themeFollow"' + (st.themeFollow ? ' checked' : '') + '><i></i></label>') +
        '<div class="row"><div class="row-label"><b>主题浓度</b><span>整体颜色的浓淡和亮度，屏幕色差大就往右调</span></div>' +
        '<div class="row-control"><input class="range" type="range" min="0" max="100" step="1" value="' + (Number(st.themeBoost) || 50) + '" data-theme-boost><span class="range-val">' + (Number(st.themeBoost) || 50) + '%</span></div></div></section>' +
        '<section class="panel"><div class="panel-head"><div><h2>预设课程色盘</h2><p>一键把当前课表的所有课程重新配色，风格统一更好看。</p></div></div>' +
        '<div class="palette-grid">' + paletteCards + '</div></section>' +
        fontPanel +
        bgPanel +
        '<section class="panel"><div class="panel-head"><div><h2>配色</h2><p>给整张课表定一个主色，课程色跟着它换。</p></div>' +
        '<button class="btn btn-sm btn-ghost" data-act="reset-colors">恢复原配色</button></div>' +
        row('主色色盘', '拖动圆点挑颜色，中心就是当前主色', hueWheel) +
        styleRange('跟随主色', '0 保持每门课自己的颜色，100 全部统一到主色', 'colorFollow', style.colorFollow, 0, 100, 5, '%') +
        styleRange('课程饱和度', '越高越艳，100 是原色', 'colorSat', style.colorSat, 100, 280, 5, '%') +
        styleRange('色块浓度', '格子里颜色的深浅，62% 是默认', 'blockFill', style.blockFill, 8, 92, 2, '%') +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>格子内容</h2><p>格子小的时候会自动省略，不用怕挤。</p></div></div>' +
        styleSwitch('显示上课时间', '在格子里写 08:00–09:40', 'showTime', style.showTime) +
        styleSwitch('显示地点', '教室或线上链接', 'showLocation', style.showLocation) +
        styleSwitch('显示教师', '老师姓名', 'showTeacher', style.showTeacher) +
        styleSwitch('显示备注', '课程备注，格子有空间才显示', 'showRemark', style.showRemark) +
        styleSwitch('地点前加 @', '像 @教 A-302 这样', 'showRoomPrefix', style.showRoomPrefix) +
        styleSwitch('文字水平居中', '默认靠左', 'centerH', style.centerH) +
        styleSwitch('文字竖直居中', '默认贴着顶部', 'centerV', style.centerV) +
        styleSwitch('淡化显示单双周课程', '只有明确单双周的课程会在非本周淡化显示，其余课程直接隐藏', 'showOtherWeek', style.showOtherWeek) +
        styleRange('非本周不透明度', '0 完全看不见，100 和不淡化一样', 'otherWeekAlpha', style.otherWeekAlpha, 0, 100, 1, '%') +
        styleSwitch('详情里显示时间条', '课程详情顶部的时间范围', 'showTimeBar', style.showTimeBar) +
        '</section>';

      const rangePanel =
        '<section class="panel"><div class="panel-head"><div><h2>显示周次</h2><p>只显示学期中的一段，翻周和选择器都会被限制在这段里。</p></div>' +
        '<button class="btn btn-sm btn-ghost" data-act="range-preset" data-preset="all-weeks">全部</button></div>' +
        row('从第几周开始', '设成 1 就是整学期', selectRange('weekFrom', style.weekFrom, 1, sem.totalWeeks, ' 周')) +
        row('到第几周结束', '包含这一周', selectRange('weekTo', style.weekTo, 1, sem.totalWeeks, ' 周')) +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>显示节次</h2><p>早上没课就把范围缩到下午，课表会更紧凑。</p></div>' +
        '<button class="btn btn-sm btn-ghost" data-act="range-preset" data-preset="all-sections">全部</button></div>' +
        row('从第几节开始', '课表从这一节往下排', selectRange('sectionFrom', style.sectionFrom, 1, sem.sections.length, ' 节')) +
        row('到第几节结束', '包含这一节', selectRange('sectionTo', style.sectionTo, 1, sem.sections.length, ' 节')) +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>显示星期</h2><p>只留工作日，或者把周日也带上。</p></div>' +
        '<button class="btn btn-sm btn-ghost" data-act="range-preset" data-preset="weekdays">工作日</button>' +
        '<button class="btn btn-sm btn-ghost" data-act="range-preset" data-preset="all-days">全周</button></div>' +
        styleSwitch('忽略周六日', '默认关闭；开启后周末没课时自动隐藏周六日，5 列铺满更宽敞', 'autoHideWeekend', !!style.autoHideWeekend) +
        row('从周几开始', '显示范围从这一天开始', selectRange('dayFrom', style.dayFrom, 1, 7, '', D.WEEKDAYS)) +
        row('到周几结束', '包含这一天', selectRange('dayTo', style.dayTo, 1, 7, '', D.WEEKDAYS)) +
        row('周起始日', '第一列排哪一天，之后按顺序循环', selectRange('weekStart', style.weekStart, 1, 7, '', D.WEEKDAYS)) +
        '<div class="row is-stack"><div class="row-label"><b>提示</b><span>范围只是显示，课程和提醒都还在；把范围放宽就会回来。</span></div></div>' +
        '</section>';

      const remindPanel =
        '<section class="panel"><div class="panel-head"><div><h2>上课提醒</h2><p>' +
        (nat ? '到点由系统闹钟弹出通知，App 关着也会响。' : '浏览器通知只在页面开着时有效；要更可靠，把课表装到桌面并允许通知。') +
        '</p></div><span class="stat"><b>' + courses.length + '</b> 门课待提醒</span></div>' +
        row('开启提醒', '到点弹一条', '<label class="switch"><input type="checkbox" data-setting="reminder"' + (st.reminder ? ' checked' : '') + '><i></i></label>') +
        (nat ? row('每日早报', '有课的日子早上推一条今日课程', '<label class="switch"><input type="checkbox" data-setting="dailyDigest"' + (st.dailyDigest ? ' checked' : '') + '><i></i></label>') +
          row('早报时间', '每天几点推送', '<select class="select" data-setting="dailyDigestTime">' +
            ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '10:00'].map(hm => '<option value="' + hm + '"' + ((st.dailyDigestTime || '07:30') === hm ? ' selected' : '') + '>' + hm + '</option>').join('') +
            '</select>') : '') +
        row('提前多久', '上课前多少分钟提醒', '<select class="select" data-setting="leadMinutes">' +
          [0, 5, 10, 15, 20, 30].map(n => '<option value="' + n + '"' + (Number(st.leadMinutes) === n ? ' selected' : '') + '>' + (n === 0 ? '准时' : '提前 ' + n + ' 分钟') + '</option>').join('') +
          '</select><button class="btn btn-sm" data-act="ask-notify">' +
          (nat ? (ps.notifications ? '已授权通知' : (!ps.notifyPerm ? '申请通知权限' : '去设置'))
               : (perm === 'granted' ? '已授权通知' : perm === 'denied' ? '通知被拒绝' : '申请通知权限')) + '</button>' +
          (nat && !ps.notifications ? '<button class="btn btn-sm btn-ghost" data-act="native-notify-settings">系统设置</button>' : '')) +
        (nat ? row('精确闹钟', ps.exact ? '已允许，到点即响' : '必须允许「闹钟和提醒」，否则无法准时提醒',
          '<span class="stat"><b>' + (ps.exact ? '可以精确响铃' : '未开启') + '</b></span>' +
          (ps.exact ? '' : '<button class="btn btn-sm btn-primary" data-act="native-exact">去开启</button>')) : '') +
        (nat ? row('锁屏通知', ps.lockScreen
            ? '已允许，锁屏也能看到提醒；没显示就到系统通知管理里检查「锁屏通知」和「悬浮通知」'
            : '必须到系统通知管理里勾选「锁屏通知」和「悬浮通知」，否则锁屏看不到提醒；想熄屏自动亮屏再开「亮屏提醒」',
          '<span class="stat"><b>' + (ps.lockScreen ? '已开启' : '未开启') + '</b></span>' +
          '<button class="btn btn-sm' + (ps.lockScreen ? ' btn-ghost' : ' btn-primary') + '" data-act="native-lockscreen-guide">去设置</button>') : '') +
        (nat ? (function () {
          /* 闹钟排程诊断：把 JS 算出的待提醒条数与下一条时间摆出来，方便判断是「没排上」还是「被系统拦了」 */
          const list = (window.SakuraNative && window.SakuraNative.alarmList) ? window.SakuraNative.alarmList() : [];
          const next = list[0];
          let desc;
          if (next) {
            const pad = n => String(n).padStart(2, '0');
            const d = new Date(Math.max(0, next.at - (Number(next.lead) || 0) * 60000));
            const when = pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
            desc = i18nText('已排 ' + list.length + ' 条') + ' · ' + i18nText('下一条：') + when + ' · ' + esc(next.title || '');
          } else {
            desc = '当前没有待提醒的课（检查「开启提醒」、开学日期与周数）';
          }
          return row('闹钟排程', desc, '<button class="btn btn-sm" data-act="native-resync-alarms">重新同步</button>', 'keep-hint');
        })() : '') +
        (nat ? row('后台运行', '收不到提醒？在系统设置里允许本应用「自启动」和「后台高耗电」，并在最近任务里锁定它',
          '<button class="btn btn-sm" data-act="native-battery-ignore">忽略电池优化</button>' +
          '<button class="btn btn-sm btn-ghost" data-act="native-app-details">应用设置</button>', 'keep-hint') : '') +
        (nat && !ps.notifications ? '<div class="row is-stack keep-hint"><div class="row-label"><b>' + (ps.notifyPerm ? '通知被系统关掉了' : '通知未授权') + '</b>' +
          '<span>' + (ps.notifyPerm ? '点「去设置」在系统设置里打开通知总开关或提醒渠道' : '点「申请通知权限」；系统不弹窗就点「系统设置」手动打开') + '</span></div></div>' : '') +
        (nat ? row('测试通知', '点一下看通知能不能到达', '<button class="btn btn-sm" data-act="native-test-notify">发送测试通知</button>') : '') +
        row('测试上课提醒', '5 秒后提醒「测试课程」，不写进课表', '<button class="btn btn-sm" data-act="test-class-reminder">5 秒后提醒</button>') +
        row('下课提醒', '下课时再提醒一次', '<label class="switch"><input type="checkbox" data-setting="endReminder"' + (st.endReminder ? ' checked' : '') + '><i></i></label>') +
        row('下课后多久', '0 就是准点', '<select class="select" data-setting="endLeadMinutes">' +
          [0, 5, 10, 15].map(n => '<option value="' + n + '"' + (Number(st.endLeadMinutes) === n ? ' selected' : '') + '>' + n + ' 分钟</option>').join('') +
          '</select>') +
        row('通知常驻', '提醒不自动消失，要手动划掉', '<label class="switch"><input type="checkbox" data-setting="notifyPersistent"' + (st.notifyPersistent ? ' checked' : '') + '><i></i></label>') +
        row('振动', '通知到达时振动', '<label class="switch"><input type="checkbox" data-setting="notifyVibrate"' + (st.notifyVibrate ? ' checked' : '') + '><i></i></label>') +
        row('上课自动静音', nat ? (ps.dnd ? '上课时自动切勿扰静音，下课自动恢复' : '需先授予系统「勿扰权限」才能自动静音') : 'Android 端支持上课时自动勿扰静音、下课自动恢复',
          '<label class="switch"><input type="checkbox" data-setting="autoMuteInClass"' + (st.autoMuteInClass ? ' checked' : '') + '><i></i></label>' +
          (nat && !ps.dnd ? '<button class="btn btn-sm" data-act="native-dnd" style="margin-left:6px">去授权</button>' : ''), 'keep-hint') +
        (inWebView && !nat ? '<div class="row is-stack keep-hint"><div class="row-label"><b>原生桥未连接</b>' +
          '<span>检测到在 App 里打开，但原生桥没生效：先完全退出 App 再打开；仍不行就重装最新版 APK</span></div></div>' : '') +
        '</section>';

      const langPanel =
        '<section class="panel"><div class="panel-head"><div><h2>语言</h2><p>界面文字会立刻切换；课程名、教室这些你自己写的内容不翻译。</p></div></div>' +
        row('语言', '自动跟随系统语言', '<select class="select" data-setting="lang">' +
          '<option value="auto"' + ((st.lang || 'auto') === 'auto' ? ' selected' : '') + '>自动（跟随系统）</option>' +
          '<option value="zh"' + (st.lang === 'zh' ? ' selected' : '') + '>简体中文</option>' +
          '<option value="zh-TW"' + (st.lang === 'zh-TW' ? ' selected' : '') + '>繁體中文</option>' +
          '<option value="en"' + (st.lang === 'en' ? ' selected' : '') + '>English</option></select>') +
        row('时间格式', '只影响显示，不改存储', '<select class="select" data-setting="timeFormat">' +
          '<option value="24"' + (st.timeFormat === '24' ? ' selected' : '') + '>24 小时 · 19:00</option>' +
          '<option value="12"' + (st.timeFormat === '12' ? ' selected' : '') + '>12 小时 · 7:00 PM</option></select>') +
        '</section>';

      const usage = (S.usage && S.usage()) || { usageBytes: 0, quotaBytes: 5 * 1024 * 1024, ratio: 0 };
      const usageKb = Math.round(usage.usageBytes / 1024);
      const usageText = usage.ratio >= 0.92 ? '存储接近上限，请立即导出备份'
        : usage.ratio >= 0.7 ? '数据较大，建议导出备份'
        : '存储空间充足';
      const wd = (st.webdav && typeof st.webdav === 'object') ? st.webdav : {};
      const wdPass = (global.SakuraWebDAV && global.SakuraWebDAV.getPassword()) || '';
      if (global.SakuraWebDAV && global.SakuraWebDAV.loadPassword && this.state.settingsPage === 'backup') {
        global.SakuraWebDAV.loadPassword().then(p => {
          const el = document.getElementById('wd-pass');
          if (el && !el.value && p) el.value = p;
        }).catch(() => {});
      }
      const backupPanel =
        '<section class="panel"><div class="panel-head"><div><h2>完整备份与恢复</h2><p>JSON 备份包含所有课表、节次与外观设置；换设备时先导出，再在新设备恢复（恢复会覆盖本地数据）。</p></div></div>' +
        '<div class="backup-panel-body">' +
          '<button class="btn btn-primary backup-export-btn" data-act="export-json" data-feature-btn="backup">' + ICON.download + ' 导出完整备份</button>' +
          '<div class="drop backup-drop" data-act="pick-file" data-target="json"><b>选择备份文件恢复</b><span>.json，或者拖进来</span></div>' +
          '<div class="backup-meta-row"><span>当前版本 v1 · 仅本地存储</span><button class="btn btn-sm btn-danger" data-act="confirm-restore">恢复并覆盖</button></div>' +
        '</div>' +
        '<input type="file" accept=".json,application/json" data-file="json" hidden>' +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>WebDAV 多端同步</h2><p>支持坚果云 / Alist / 群晖等 WebDAV 网盘，手机、平板、电脑三端轻松备份与恢复。密码只存在本机，不进备份文件。</p></div></div>' +
        row('服务地址', '例如 https://dav.jianguoyun.com/dav/sakura/', '<input class="input" id="wd-url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(wd.url || '') + '" placeholder="https://dav.jianguoyun.com/dav/sakura/">') +
        row('账号', '网盘邮箱或用户名', '<input class="input" id="wd-user" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(wd.username || '') + '" placeholder="user@example.com">') +
        row('应用密码', '坚果云请使用第三方应用密码', '<input class="input" id="wd-pass" type="password" value="' + esc(wdPass) + '" placeholder="应用专用密码">') +
        row('备份文件名', '默认 sakura-backup.json', '<input class="input" id="wd-file" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(wd.filename || 'sakura-backup.json') + '" placeholder="sakura-backup.json">') +
        '<div class="row is-stack"><div class="edu-actions" style="grid-column:1/-1">' +
          '<button class="btn btn-sm" data-act="webdav-test">测试连接</button>' +
          '<button class="btn btn-sm btn-primary" data-act="webdav-upload">上传备份</button>' +
          '<button class="btn btn-sm" data-act="webdav-download">从云端恢复</button>' +
        '</div><span id="wd-status" style="grid-column:1/-1;font-size:12px;color:var(--ink-3)"></span></div>' +
        '</section>';

      const dataPanel =
        '<section class="panel danger-zone"><div class="panel-head"><div><h2>数据</h2><p>没有云端，删了就真没了。</p></div></div>' +
        row('存储占用', usageText, '约 ' + usageKb + ' KB') +
        row('清空当前课表', '只删这门课表的课程，学期设置保留', '<button class="btn btn-sm btn-danger" data-act="confirm-clear">清空课程</button>') +
        '</section>';

      const aiConf = (st.ai && typeof st.ai === 'object') ? st.ai : { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' };
      const aiKeyVal = (global.SakuraSecret && global.SakuraSecret.getKey()) || '';
      const aiKeyHint = (global.SakuraSecret && global.SakuraSecret.hasSecure())
        ? '系统密钥库加密保存，不进备份'
        : '会话内保存，关闭浏览器即清';
      const aiPanel =
        '<section class="panel"><div class="panel-head"><div><h2>AI 助手 <span class="set-tag">实验功能</span></h2><p>接你自己的大模型接口，用聊天直接改课表。Key 只存这台设备。</p></div></div>' +
        row('服务地址', 'OpenAI 兼容接口', '<input class="input" data-ai="baseUrl" value="' + esc(aiConf.baseUrl) + '" placeholder="https://api.deepseek.com">') +
        row('API Key', aiKeyHint, '<input class="input" type="password" data-ai="apiKey" value="' + esc(aiKeyVal) + '" placeholder="sk-…">') +
        row('模型', 'deepseek-chat / gpt-4o 等', '<input class="input" data-ai="model" value="' + esc(aiConf.model) + '" placeholder="deepseek-chat">') +
        row('测试连接', '发一条 ping 验证地址和 Key', '<button class="btn btn-sm" data-act="ai-test">测试连接</button><span id="ai-test-result" style="font-size:12px;color:var(--ink-3)"></span>') +
        '</section>' +
        '<section class="panel"><div class="panel-head"><div><h2>怎么用</h2></div></div>' +
        '<div class="row is-stack"><div class="row-control" style="grid-column:1/-1;font-size:12px;color:var(--ink-3);line-height:1.8">' +
        '配好后回到课表页，右下角会出现 AI 按钮。可以说「把数据结构改到周三第 3–4 节」「删掉电影美学」「把所有课改成 16 周」，也能贴一段文字生成整张课表。每次改动都先列清单，确认后才写入，写错能一键撤销。</div></div>' +
        '</section>';

      const mergedLook = lookPanel + rangePanel;
      const mergedRemind = remindPanel + nativePanel;
      const panels = { term: termPanel, look: mergedLook, range: mergedLook, remind: mergedRemind, features: featurePanel, lang: langPanel, backup: backupPanel, data: dataPanel, phone: mergedRemind, ai: aiPanel };

      /* 二级页：点列表里的条目进来，顶栏会变成「返回 + 页名」 */
      const page = SETTINGS_PAGES[this.state.settingsPage] ? this.state.settingsPage : null;
      if (page) {
        const html = page === 'timetable' ? this.timetablePanel()
          : page === 'account' ? this.accountPanel()
          : (panels[page] || mergedLook);
        return '<div class="settings-detail">' + html + '</div>';
      }

      const curTheme = (THEMES.find(t => t.id === st.theme) || THEMES[0]).name;
      const syncReady = global.SakuraSync ? global.SakuraSync.status() : null;
      const remindWarn = !!(nat && ps && (!ps.notifications || !ps.exact || !ps.lockScreen));
      const hasCourses = !!(sem && S.coursesOf && S.coursesOf(sem.id).length > 0);
      const nowMs = Date.now();
      const lastBackupAt = Number(st.lastBackupAt) || 0;
      const DAYS_30 = 30 * 24 * 60 * 60 * 1000;
      if (hasCourses && !lastBackupAt && !st.backupHintSince) {
        S.updateSettings({ backupHintSince: nowMs });
      }
      const backupBaseAt = lastBackupAt || Number(st.backupHintSince) || 0;
      const backupDue = !!(hasCourses && backupBaseAt > 0 && (nowMs - backupBaseAt > DAYS_30));
      const entries = [
        { group: '常用设置', act: 'nav', view: 'transfer', label: '导入与导出 / 分享码', hint: '教务 / 文件 / 分享码', kw: '导入 导出 教务 分享码 课表 二维码 对比 空课 csv ics' },
        { group: '常用设置', page: 'term', hint: sem.name, kw: '学期 开学 日期 周数 课表 名称' },
        { group: '常用设置', page: 'timetable', hint: '一天 ' + sem.sections.length + ' 节', kw: '课程 时间 节次 上课 下课 作息' },
        { group: '常用设置', page: 'look', hint: curTheme, kw: '外观 显示 主题 颜色 配色 字体 背景 周末 范围 色盘' },
        { group: '常用设置', page: 'remind', hint: st.reminder ? '已开启' : '已关闭', badge: remindWarn ? '需开权限' : '', badgeWarn: remindWarn, kw: '提醒 权限 通知 闹钟 静音 勿扰 锁屏 日历 后台' },
        { group: '更多', page: 'features', hint: st.haptics ? '震动已开' : '', kw: '触感 震动 动态 反馈 开关 动画 自动下载 更新' },
        { group: '更多', page: 'lang', hint: st.timeFormat === '12' ? '12 小时' : '24 小时', kw: '语言 中文 英文 时间 格式 12 24' },
        { group: '更多', page: 'account', hint: syncReady && syncReady.signedIn ? syncReady.name : '未登录', kw: '账号 同步 登录 云端 密码 恢复码' },
        { group: '更多', page: 'ai', tag: '实验功能', hint: (global.SakuraAI && global.SakuraAI.configured()) ? '已配置' : '未配置', kw: 'ai 助手 大模型 api key deepseek' },
        { group: '更多', page: 'backup', hint: backupDue ? '建议备份' : '', dot: backupDue, kw: '备份 恢复 json 导出 导入 换设备' },
        { group: '更多', page: 'data', hint: '', kw: '存储 清空 数据' }
      ];

      const listHTML = (query) => {
        const q = String(query || '').trim().toLowerCase();
        const filtered = q ? entries.filter(e => {
          const hay = (SETTINGS_PAGES[e.page] + ' ' + (e.hint || '') + ' ' + (e.kw || '')).toLowerCase();
          return hay.indexOf(q) >= 0;
        }) : entries;
        if (!filtered.length) return '<div class="search-empty">没找到匹配的设置项，换个关键词试试。</div>';
        let html = '';
        let last = '';
        let cardOpen = false;
        filtered.forEach(e => {
          if (e.group !== last) {
            if (cardOpen) html += '</div>';
            html += '<p class="set-group-label">' + e.group + '</p><div class="set-card">';
            last = e.group;
            cardOpen = true;
          }
          if (e.act === 'nav') {
            html += '<button class="set-item" data-act="nav" data-view="' + esc(e.view) + '">' +
              '<span class="set-label">' + esc(e.label) + '</span>' +
              (e.hint ? '<span class="set-value">' + esc(e.hint) + '</span>' : '') +
              '<i class="set-chev">' + ICON.right + '</i></button>';
            return;
          }
          html += '<button class="set-item" data-act="settings-open" data-page="' + e.page + '">' +
            '<span class="set-label">' + SETTINGS_PAGES[e.page] + '</span>' +
            (e.dot ? '<i class="set-dot" aria-label="建议备份"></i>' : '') +
            (e.tag ? '<span class="set-tag">' + esc(e.tag) + '</span>' : '') +
            (e.badge ? '<span class="set-badge' + (e.badgeWarn ? ' is-warn' : '') + '">' + esc(e.badge) + '</span>' : '') +
            (e.hint ? '<span class="set-value">' + esc(e.hint) + '</span>' : '') +
            '<i class="set-chev">' + ICON.right + '</i></button>';
        });
        if (cardOpen) html += '</div>';
        return html;
      };

      this._setList = listHTML;

      return '<div class="settings-list-page">' +
        '<label class="set-search"><i>' + ICON.search + '</i>' +
        '<input id="set-q" class="set-search-input" type="search" placeholder="搜索设置项：配色、提醒、备份…"' +
        ' value="' + esc(this.state.setQuery || '') + '" autocomplete="off" spellcheck="false"></label>' +
        '<div class="set-list" id="set-list">' + listHTML(this.state.setQuery) + '</div>' +
        '<p class="set-foot">快捷键：← → 翻周 · T 回到本周 · Ctrl / ⌘ + K 搜索。<br>' +
        '数据保存在本地：没有会员、没有广告。</p>' +
        '<section class="support-card">' +
        '<div class="support-head">' +
        '<span class="support-ico">' + ICON.star + '</span>' +
        '<div class="support-txt"><b>支持作者</b><span>如果喜欢我的项目，欢迎前往 GitHub 点个 Star 支持一下～</span></div>' +
        '</div>' +
        '<a class="btn btn-primary support-btn" href="https://github.com/Matchalove666/sakura-schedule" target="_blank" rel="noopener">' +
        ICON.github + '<span>去 GitHub 点 Star</span></a>' +
        '<a class="btn support-btn support-afdian-btn" href="https://afdian.com/item/aaa2e41afee411f1ba9152540083324c" target="_blank" rel="noopener">' +
        ICON.afdian + '<span>去爱发电支持<small class="support-sub">（图穷匕见）</small></span></a>' +
        '<button class="btn support-btn" data-act="feedback">' +
        ICON.feedback + '<span>反馈问题</span></button>' +
        '</section>' +
        '<div class="version-row"><span>版本 v' + APP_VERSION + '</span><span id="version-status">检测中…</span></div>' +
        '</div>';
    },

    /* 顶栏按钮下方浮动下拉菜单（任务 6） */
    closePopMenu() {
      const old = document.querySelector('.pop-menu-mask');
      if (old) old.remove();
    },

    openPopMenu(anchorEl, groups) {
      this.closePopMenu();
      const mask = document.createElement('div');
      mask.className = 'pop-menu-mask';
      const menu = document.createElement('div');
      menu.className = 'pop-menu';
      menu.innerHTML = groups.map((g, gi) => {
        const title = g.title ? '<div class="pop-menu-title">' + esc(i18nText(g.title)) + '</div>' : '';
        const items = g.items.map(it => {
          const attrs = it.attrs || '';
          return '<button type="button" class="pop-menu-item' + (it.active ? ' is-active' : '') + '" data-act="' + esc(it.act) + '" ' + attrs + '>' +
            (it.icon ? '<span class="pop-menu-ico">' + it.icon + '</span>' : '') +
            '<span class="pop-menu-lbl" data-no-i18n>' + esc(it.noI18n ? it.label : i18nText(it.label)) + '</span>' +
            (it.active ? '<span class="pop-menu-check">' + ICON.check + '</span>' : '') +
          '</button>';
        }).join('');
        return (gi > 0 ? '<div class="pop-menu-sep"></div>' : '') + title + items;
      }).join('');
      mask.appendChild(menu);
      document.body.appendChild(mask);
      const r = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : { top: 48, right: window.innerWidth - 12, bottom: 56 };
      const right = Math.max(10, Math.round(window.innerWidth - r.right));
      menu.style.right = right + 'px';
      const menuH = menu.offsetHeight || 180;
      let top = Math.round(r.bottom + 8);
      if (top + menuH > window.innerHeight - 12 && r.top - 8 - menuH >= 12) {
        top = Math.round(r.top - 8 - menuH);
      } else {
        top = Math.max(12, Math.min(window.innerHeight - menuH - 12, top));
      }
      menu.style.top = top + 'px';
      mask.addEventListener('click', e => {
        e.stopPropagation();
        if (e.target === mask) { this.closePopMenu(); return; }
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        this.closePopMenu();
        this.action(btn.dataset.act, btn);
      });
    },

    /* 版本比较与检测：对比 GitHub 最新 release；autoPopup=true 时若发现新版本直接弹更新框 */
    versionNewer(a, b) {
      const pa = String(a).split('.').map(n => parseInt(n, 10) || 0);
      const pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
      for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const x = pa[i] || 0, y = pb[i] || 0;
        if (x !== y) return x > y;
      }
      return false;
    },

    /* 拉取发布列表：所有源同时请求，谁先给出有效结果用谁（GitHub API 带完整更新说明，
       直接采用；其余源只有版本号，稍等 1 秒看有没有更完整 / 更新的结果）。
       源：GitHub Releases、npm 淘宝镜像 npmmirror、jsDelivr 数据接口（按 tag）、
       jsDelivr 文件镜像（fastly / gcore / testingcf / cdn 的 @main/package.json）。
       每个源单独限时，整体最坏 6 秒；全部失败时抛出带 kind 的错误：
       net（网络不可用）/ timeout（检测超时）/ rate（被限流）。
       返回统一结构的数组：{ tag_name, body, assets } */
    fetchReleases() {
      const path = 'gh/Matchalove666/sakura-schedule@main/package.json';
      const verArr = v => [{ tag_name: 'v' + v, body: '', assets: [] }];
      const sources = [
        { name: 'github-latest', ms: 6500, full: true,
          url: 'https://api.github.com/repos/Matchalove666/sakura-schedule/releases/latest',
          parse: j => (j && j.tag_name) ? [j] : null },
        { name: 'github', ms: 6500, full: true,
          url: 'https://api.github.com/repos/Matchalove666/sakura-schedule/releases?per_page=10',
          parse: j => (Array.isArray(j) && j.length > 0) ? j : null },
        { name: 'npmmirror', ms: 5000,
          url: 'https://registry.npmmirror.com/sakura-schedule/latest?t=' + Date.now(),
          parse: j => (j && j.version) ? verArr(j.version) : null },
        { name: 'jsdelivr-data', ms: 5000,
          url: 'https://data.jsdelivr.com/v1/packages/gh/Matchalove666/sakura-schedule',
          parse: j => {
            const list = (j && Array.isArray(j.versions))
              ? j.versions.map(v => String((v && v.version) || '')).filter(v => /^\d+(\.\d+)*$/.test(v))
              : [];
            if (!list.length) return null;
            return verArr(list.reduce((a, b) => this.versionNewer(b, a) ? b : a, list[0]));
          } },
        /* @main/package.json 镜像可能被 CDN 长期缓存为旧版本：仅作全部权威源失败后的兜底，不提前触发 grace 截断 */
        { name: 'fastly', ms: 4000, staleFallback: true, url: 'https://fastly.jsdelivr.net/' + path,
          parse: j => (j && j.version) ? verArr(j.version) : null },
        { name: 'gcore', ms: 4000, staleFallback: true, url: 'https://gcore.jsdelivr.net/' + path,
          parse: j => (j && j.version) ? verArr(j.version) : null },
        { name: 'testingcf', ms: 4000, staleFallback: true, url: 'https://testingcf.jsdelivr.net/' + path,
          parse: j => (j && j.version) ? verArr(j.version) : null },
        { name: 'cdn', ms: 4000, staleFallback: true, url: 'https://cdn.jsdelivr.net/' + path,
          parse: j => (j && j.version) ? verArr(j.version) : null }
      ];
      const GRACE = 3500;   /* 权威版本源返回后，再等最多 3.5 秒看 GitHub / 更高版本源有没有回来 */
      const OVERALL = 7500;
      const kinds = [];
      const kindErr = (kind, msg) => { const e = new Error(msg || kind); e.kind = kind; return e; };
      const req = (url, ms, ctl) => new Promise((resolve, reject) => {
        let timedOut = false;
        const timer = setTimeout(() => { timedOut = true; try { ctl.abort(); } catch (e) { /* 忽略 */ } }, ms);
        fetch(url, { cache: 'no-store', signal: ctl.signal }).then(r => {
          clearTimeout(timer);
          if (!r || !r.ok) {
            const status = r ? r.status : 0;
            reject(kindErr((status === 403 || status === 429) ? 'rate' : 'net', 'http ' + status));
            return;
          }
          r.json().then(v => resolve(v), () => reject(kindErr('net', 'bad json')));
        }, e => {
          clearTimeout(timer);
          reject(kindErr((timedOut || (e && e.name === 'AbortError')) ? 'timeout' : 'net'));
        });
      });
      return new Promise((resolve, reject) => {
        let finished = false, settled = 0, best = null, graceTimer = null, overallTimer = null;
        const ctls = sources.map(() => new AbortController());
        const failKind = () => {
          let kind = 'net';
          if (!(typeof navigator !== 'undefined' && navigator.onLine === false)) {
            if (kinds.indexOf('timeout') >= 0) kind = 'timeout';
            else if (kinds.indexOf('rate') >= 0) kind = 'rate';
          }
          return kind;
        };
        const finish = (arr, err) => {
          if (finished) return;
          finished = true;
          clearTimeout(overallTimer);
          clearTimeout(graceTimer);
          ctls.forEach(c => { try { c.abort(); } catch (e) { /* 忽略 */ } });
          if (err) reject(err); else resolve(arr);
        };
        const finishIfSettled = () => {
          if (finished || settled < sources.length) return;
          if (best) finish(best.arr);
          else finish(null, kindErr(failKind(), 'all sources failed'));
        };
        const scheduleGrace = () => {
          if (finished || graceTimer) return;
          graceTimer = setTimeout(() => {
            if (best) finish(best.arr);
            else finish(null, kindErr(failKind(), 'all sources failed'));
          }, GRACE);
        };
        overallTimer = setTimeout(() => {
          if (best) finish(best.arr);
          else finish(null, kindErr(failKind(), 'all sources failed'));
        }, OVERALL);
        sources.forEach((src, i) => {
          req(src.url, src.ms, ctls[i]).then(j => {
            if (finished) return;
            let arr = null;
            try { arr = src.parse(j); } catch (e) { arr = null; }
            settled++;
            if (!arr) { kinds.push('net'); finishIfSettled(); return; }
            if (src.full) { finish(arr); return; }
            const v = String(arr[0].tag_name || '').replace(/^v/i, '');
            const bv = best ? String(best.arr[0].tag_name || '').replace(/^v/i, '') : '';
            if (!best || this.versionNewer(v, bv)) best = { arr: arr };
            if (settled >= sources.length) finishIfSettled();
            else if (!src.staleFallback) scheduleGrace();
          }, e => {
            if (finished) return;
            kinds.push((e && e.kind) || 'net');
            settled++;
            finishIfSettled();
          });
        });
      });
    },

    /* 上次成功检测的结果缓存在本地：所有源都失败时回退显示，避免只剩「网络不可用」 */
    readVersionCache() {
      try {
        const raw = localStorage.getItem('sakura.version.cache.v1');
        if (!raw) return null;
        const c = JSON.parse(raw);
        if (!c || !/^\d+(\.\d+)*$/.test(String(c.version || '')) || !Number(c.at)) return null;
        return c;
      } catch (e) { return null; }
    },

    saveVersionCache(arr) {
      try {
        const rel = arr && arr[0];
        const version = String((rel && rel.tag_name) || '').replace(/^v/i, '');
        if (!/^\d+(\.\d+)*$/.test(version)) return;
        const prev = this.readVersionCache();
        if (prev && prev.version && this.versionNewer(prev.version, version)) return;
        localStorage.setItem('sakura.version.cache.v1', JSON.stringify({
          version: version,
          at: Date.now(),
          body: String((rel && rel.body) || '').slice(0, 4000)
        }));
      } catch (e) { /* 忽略 */ }
    },

    versionAgo(at) {
      const ms = Math.max(0, Date.now() - Number(at || 0));
      if (ms < 60000) return '刚刚';
      if (ms < 3600000) return Math.floor(ms / 60000) + ' 分钟前';
      if (ms < 86400000) return Math.floor(ms / 3600000) + ' 小时前';
      return Math.floor(ms / 86400000) + ' 天前';
    },

    /* 构造 APK 多源下载列表：GitCode 国内源优先，其次多条 GitHub 加速镜像，最后 GitHub 直连兜底 */
    buildApkMirrors(tag, directUrl) {
      let t = String(tag || '').trim();
      if (t && !/^v/i.test(t)) t = 'v' + t;
      const direct = String(directUrl || (t
        ? 'https://github.com/Matchalove666/sakura-schedule/releases/download/' + t + '/sakura-schedule.apk'
        : '')).trim();
      const raw = [];
      if (t) {
        raw.push({
          name: 'GitCode 国内源',
          url: 'https://gitcode.com/Matchalove666/sakura-schedule/releases/download/' + t + '/sakura-schedule.apk'
        });
      }
      if (direct) {
        raw.push({ name: '加速镜像 1', url: 'https://gh-proxy.com/' + direct });
        raw.push({ name: '加速镜像 2', url: 'https://ghfast.top/' + direct });
        raw.push({ name: '加速镜像 3', url: 'https://ghproxy.net/' + direct });
        raw.push({ name: 'GitHub 直连', url: direct });
      }
      const seen = new Set();
      return raw.filter(item => {
        if (!item.url || seen.has(item.url)) return false;
        seen.add(item.url);
        return true;
      });
    },

    /* 版本检测：对比最新发布；autoPopup=true 时发现新版本自动弹更新框；
       forcePopup=true（用户手动点版本状态）时忽略「暂不更新」，直接弹更新框。
       全部源都失败时用上次成功的缓存结果（标注检测时间），发现新版本仍可更新 */
    checkVersion(autoPopup, forcePopup) {
      /* 每次检测带序号：启动时的慢请求晚回来也不会覆盖用户/测试刚触发的新结果与版本缓存 */
      const seq = (this._versionCheckSeq = (this._versionCheckSeq || 0) + 1);
      const el = $('#version-status');
      const done = txt => { const e = $('#version-status'); if (e) { e.textContent = i18nText(txt); e.classList.remove('is-new'); e.dataset.url = ''; e.dataset.version = ''; } };
      if (el) { el.textContent = i18nText('检测中…'); el.classList.remove('is-new'); el.dataset.url = ''; el.dataset.version = ''; }
      const apply = (arr, cachedAt) => {
        if (!arr || !arr.length) { done('暂无发布版本'); return; }
        const rel = arr[0];
        const tag = String(rel.tag_name || '');
        const latest = tag.replace(/^v/i, '');
        const suffix = cachedAt ? '（' + this.versionAgo(cachedAt) + '检测）' : '';
        if (!this.versionNewer(latest, APP_VERSION)) { done('已是最新版本' + suffix); return; }
        const e = $('#version-status');
        if (e) {
          e.textContent = i18nText('发现新版本 v' + latest + suffix);
          e.classList.add('is-new');
          e.dataset.url = 'https://github.com/Matchalove666/sakura-schedule/releases/tag/' + tag;
          e.dataset.version = latest;
        }
        /* 更新信息始终准备好：手动检测 / 再次点「发现新版本」时也能直接打开更新弹窗 */
        const had = this.state.update;
        const hasApk = had && had.phase === 'downloaded' && had.apkPath && had.version === latest;
        if (!hasApk) {
          const apkAsset = ((rel.assets || []).find(a => /\.apk$/i.test(a.name || ''))) || null;
          /* 隔多个版本时，把每个新版本的更新内容都收集进来（新→旧） */
          const notes = arr
            .filter(r => this.versionNewer(String(r.tag_name || '').replace(/^v/i, ''), APP_VERSION))
            .map(r => ({
              version: String(r.tag_name || '').replace(/^v/i, ''),
              items: this.updateNoteItems(r.body || '')
            }));
          const apkUrl = apkAsset ? apkAsset.browser_download_url
            : 'https://github.com/Matchalove666/sakura-schedule/releases/download/' + tag + '/sakura-schedule.apk';
          this.state.update = {
            version: latest,
            body: rel.body || '',
            notes: notes,
            /* 备用源没有 assets：按发布流程固定产物名拼下载地址，并附带多源镜像列表 */
            apkUrl: apkUrl,
            apkUrls: this.buildApkMirrors(tag, apkUrl),
            pageUrl: 'https://github.com/Matchalove666/sakura-schedule/releases/tag/' + tag,
            phase: 'idle'
          };
          /* 检查本地是否已缓存同版本完整 APK；未缓存且连着 Wi-Fi 且开关开启时静默后台预下载 */
          const nat = window.SakuraNative;
          if (nat && nat.available) {
            const fname = '樱花课程表-v' + latest + '.apk';
            const cached = typeof nat.checkCachedApk === 'function' ? nat.checkCachedApk(fname) : '';
            if (cached) {
              this.state.update.phase = 'downloaded';
              this.state.update.apkPath = cached;
            } else if (S.settings.autoDownloadUpdate !== false && typeof nat.isWifi === 'function' && nat.isWifi()) {
              this.state.update.phase = 'downloading';
              this.state.update.progress = { downloaded: 0, total: 0, speed: 0, source: '' };
              nat.downloadUpdate(apkUrl, fname, this.state.update.apkUrls);
            }
          }
        }
        /* 启动时自动弹更新框；用户取消过本次版本就不再打扰（手动检测不受此限） */
        if ((autoPopup || forcePopup) && (forcePopup || (S.settings.dismissedUpdateVersion || '') !== latest)) {
          /* 通知 / 日历还没开齐时先不弹更新框：强制权限引导排在最前面，开齐后再弹 */
          if (this.missingMandatory().length) { this._updateDeferred = true; return; }
          this.state.modal = { type: 'update' };
          this.renderModal();
        }
      };
      this.fetchReleases().then(arr => {
        if (seq !== this._versionCheckSeq) return;
        this.saveVersionCache(arr);
        apply(arr, 0);
      }).catch(err => {
        if (seq !== this._versionCheckSeq) return;
        const c = this.readVersionCache();
        if (c) {
          apply([{ tag_name: 'v' + c.version, body: c.body || '', assets: [] }], c.at);
          return;
        }
        const kind = err && err.kind;
        done(kind === 'timeout' ? '检测超时' : kind === 'rate' ? '被限流' : '网络不可用');
      });
    },

    /* ----------------------------- 弹层 ----------------------------- */

    renderModal() {
      const root = $('#modal-root');
      const modal = this.state.modal;
      if (this._sheetCloseTimer) { clearTimeout(this._sheetCloseTimer); this._sheetCloseTimer = null; }
      if (!modal) { root.innerHTML = ''; delete root.dataset.modalType; delete root.dataset.flowKey; document.body.style.overflow = ''; return; }
      /* 记住打开前的焦点，关闭时还原，方便键盘/读屏用户 */
      if (!this._lastFocus) this._lastFocus = document.activeElement;
      document.body.style.overflow = 'hidden';
      /* 同一弹层内部重绘（如加 / 删时间段）：保持滚动位置，也不重新抢焦点弹键盘；
         导入配置流程切换步骤 / 调整方式时不算「同一屏」，滚回顶部并重放入场动画 */
      const sameModal = root.dataset.modalType === modal.type;
      const flowKey = modal.type === 'import-flow' && this.state.importFlow ? this.state.importFlow.step + '|' + this.state.importFlow.timeMode : '';
      const flowChanged = modal.type === 'import-flow' && !!root.dataset.flowKey && root.dataset.flowKey !== flowKey;
      const keepSame = sameModal && !flowChanged;
      const prevBody = keepSame ? root.querySelector('.modal-body') : null;
      const prevScroll = prevBody ? prevBody.scrollTop : null;
      let html = '';
      switch (modal.type) {
        case 'course': html = this.courseModal(); break;
        case 'detail': html = this.detailModal(modal.id); break;
        case 'memo-detail': html = this.memoDetailModal(modal); break;
        case 'memo-edit': html = this.memoEditModal(modal); break;
        case 'override': html = this.overrideModal(); break;
        case 'week': html = this.weekModal(); break;
        case 'search': html = this.searchModal(); break;
        case 'schedules': html = this.scheduleModal(); break;
        case 'schedule-new': html = this.scheduleNewModal(); break;
        case 'confirm-del-schedule': html = this.scheduleDeleteModal(); break;
        case 'confirm': html = this.confirmModal(); break;
        case 'sync-conflict': html = this.syncConflictModal(); break;
        case 'ai': html = this.aiModal(); break;
        case 'term-date': html = this.termDateModal(); break;
        case 'section-count': html = this.sectionCountModal(); break;
        case 'recovery': html = this.recoveryModal(); break;
        case 'section-time': html = this.sectionTimeModal(); break;
        case 'sections-custom': html = this.sectionsCustomModal(); break;
        case 'add-menu': html = this.addMenuModal(); break;
        case 'changelog': html = this.changelogModal(); break;
        case 'permissions': html = this.permissionsModal(); break;
        case 'update': html = this.updateModal(); break;
        case 'school': html = this.schoolModal(); break;
        case 'compare': html = this.compareSchedulesModal(); break;
        case 'memo-import': html = this.memoImportModal(); break;
        case 'image-ai-guide': html = this.imageAIGuideModal(); break;
        case 'share-qr': html = this.shareQrModal(); break;
        case 'import-flow': html = this.importFlowModal(); break;
        case 'import-preview': html = this.importPreviewModal(); break;
        case 'import-feedback': html = this.importFeedbackModal(); break;
        case 'export-image': html = this.exportImageModal(); break;
        case 'compare-pair': html = this.compareModal(); break;
      }
      root.innerHTML = html;
      root.dataset.modalType = modal.type;
      if (flowKey) root.dataset.flowKey = flowKey; else delete root.dataset.flowKey;
      /* 同一弹层内部重绘（加/删时间段、搜索过滤等）不再重放入场动画，避免“抖一下” */
      root.classList.toggle('is-same', keepSame);
      if (prevScroll != null) {
        const body = root.querySelector('.modal-body');
        if (body) body.scrollTop = prevScroll;
      }
      if (global.SakuraI18n) global.SakuraI18n.apply(root);
      if (modal.type === 'term-date' || modal.type === 'section-count' || modal.type === 'section-time' || modal.type === 'memo-edit') {
        this.initTermWheels(root);
      }
      if (modal.type === 'ai') {
        this.aiRender();
        const input = $('#ai-text');
        if (input && !sameModal) setTimeout(() => input.focus(), 40);
      }
      /* 编辑/新建课程不自动聚焦输入框，避免手机端一打开就弹软键盘遮住表单 */
      if (modal.type === 'search') {
        const input = $('#search-input');
        if (input && !sameModal) setTimeout(() => input.focus(), 40);
      }
      if (modal.type === 'school') {
        /* 不自动聚焦 #school-q，避免一打开选校界面就弹起软键盘遮挡列表 */
        const azBar = $('#school-az-bar');
        const listEl = $('#school-list');
        if (azBar) {
          const onTouch = (e) => { if (e.cancelable) e.preventDefault(); this._schoolAzFromTouch(e); };
          const onEnd = () => { const b = $('#school-az-bubble'); if (b) b.classList.remove('is-show'); clearTimeout(this._schoolAzBubbleTimer); };
          azBar.addEventListener('touchstart', onTouch, { passive: false });
          azBar.addEventListener('touchmove', onTouch, { passive: false });
          azBar.addEventListener('touchend', onEnd);
        }
        if (listEl) {
          let raf = 0;
          const syncAz = () => {
            raf = 0;
            const grps = listEl.querySelectorAll('.school-az-group[data-az]');
            if (!grps.length) return;
            const top = listEl.getBoundingClientRect().top + 28;
            let cur = grps[0].getAttribute('data-az');
            for (let i = 0; i < grps.length; i++) {
              if (grps[i].getBoundingClientRect().top <= top) cur = grps[i].getAttribute('data-az');
              else break;
            }
            $$('#school-az-bar button').forEach(b => b.classList.toggle('is-on', b.dataset.az === cur));
          };
          listEl.addEventListener('scroll', () => {
            if (!raf) raf = requestAnimationFrame(syncAz);
          }, { passive: true });
          syncAz();
        }
      }
      /* 其它弹层：聚焦第一个可交互元素，保证键盘可操作 */
      if (!['ai', 'course', 'search', 'school'].includes(modal.type) && !sameModal) {
        const first = root.querySelector('input, textarea, select, button, a[href], [tabindex]');
        if (first) setTimeout(() => first.focus(), 40);
      }
    },

    /* Android 系统返回键（原生 onBackPressed 通过 evaluateJavascript 调用）：
       先关弹层 → 退设置二级页 → 回周视图；都处理完返回 'exit' 交还原生退出。
       此前依赖 web.canGoBack()，但本应用不写浏览器历史，导致任何页面按返回键都直接退出。 */
    androidBack() {
      if (this.state.modal) { this.closeModal(); return 'handled'; }
      if (this.state.settingsPage) {
        if (this.state.importFlow && this.state.importFlow.returnFromTerm) { this.backToImportFlow(); return 'handled'; }
        this.state.settingsPage = null; this.render(); return 'handled';
      }
      if (this.state.view !== 'week') { this.state.view = 'week'; this.render(); return 'handled'; }
      return 'exit';
    },

    closeModal() {
      const modal = this.state.modal || {};
      const type = modal.type;
      /* 从导入配置流程里打开的节次滚轮：取消 / 关闭只回到流程，不整个退出 */
      if ((type === 'section-time' || type === 'section-count') && modal.fromFlow && this.state.importFlow) {
        this.state.modal = { type: 'import-flow' };
        this.renderModal();
        return;
      }
      if (type === 'import-flow') {
        this.commitFlowBasic();
        this.state.importFlow = null;
        this.state.secDraft = null;
      }
      if (type === 'sections-custom') this.state.secCustom = null;
      if (type === 'changelog') {
        S.updateSettings({ lastSeenVersion: APP_VERSION });
      }
      if (type === 'permissions') {
        const ps = this.permissionState();
        /* 原生：通知 / 精确闹钟 / 锁屏通知必须开启，没开齐不允许关闭（日历按需） */
        if (ps.native && this.missingMandatory(ps).length) return;
        /* 网页版：跳过一次就不再自动弹 */
        this._permSkipped = true;
      }
      /* 关闭更新弹窗即视为「本次版本不再推荐」；但如果 APK 已经下好，保留它，
         让用户还能从设置里的「发现新版本 vX」把弹窗重新打开并安装 */
      if (type === 'update') {
        const u = this.state.update;
        const keep = u && (u.phase === 'downloading' || (u.phase === 'downloaded' && u.apkPath));
        if (u && u.version && u.phase !== 'downloading') S.updateSettings({ dismissedUpdateVersion: u.version });
        if (!keep) this.state.update = null;
      }
      this.state.modal = null;
      this.state.draft = null;
      /* 底部抽屉关闭：先播放顺滑下拉动画与遮罩淡出，结束后再移除节点 */
      const root = $('#modal-root');
      const sheetOv = root ? root.querySelector('.overlay.is-sheet') : null;
      const sheetEl = sheetOv ? sheetOv.querySelector('.detail-sheet') : null;
      const finishClose = () => {
        if (this._sheetCloseTimer) { clearTimeout(this._sheetCloseTimer); this._sheetCloseTimer = null; }
        this.renderModal();
        if (this._lastFocus && this._lastFocus.focus) {
          try { this._lastFocus.focus(); } catch (e) { /* 忽略 */ }
        }
        this._lastFocus = null;
        /* 权限引导 / 公告关闭后，按顺序继续启动流程（公告 → 待弹更新 → 权限检查）；
           启动时被延迟的更新弹窗关掉后，再接着做更新后的权限检查 */
        if (type === 'permissions' || type === 'changelog') this.continueStartupFlow();
        if (type === 'update' && this._auditAfterUpdate) {
          this._auditAfterUpdate = false;
          this.maybeAuditPermissions();
        }
      };
      if (sheetOv && sheetEl && !sheetOv.classList.contains('is-closing')) {
        if (this._sheetCloseTimer) clearTimeout(this._sheetCloseTimer);
        /* 从当前位移直接过渡到 translateY(100%)，不清空 inline transform，彻底杜绝回缩末尾「弹出来再收回去」 */
        sheetOv.classList.add('is-closing');
        sheetEl.style.animation = 'none';
        sheetOv.style.animation = 'none';
        sheetEl.style.transition = 'transform .24s cubic-bezier(.32, .72, 0, 1)';
        sheetOv.style.transition = 'opacity .22s ease';
        requestAnimationFrame(() => {
          sheetEl.style.transform = 'translateY(100%)';
          sheetOv.style.opacity = '0';
        });
        this._sheetCloseTimer = setTimeout(finishClose, 260);
        return;
      }
      /* 普通居中弹窗关闭：播放 140ms 淡出微缩动画（若紧接启动链/权限审计则直接衔接，避免竞态与空档） */
      const chaining = type === 'permissions' || type === 'changelog' || (type === 'update' && this._auditAfterUpdate);
      const plainOv = root ? root.querySelector('.overlay') : null;
      if (plainOv && this.motionOn() && !chaining && !plainOv.classList.contains('is-modal-closing')) {
        if (this._sheetCloseTimer) clearTimeout(this._sheetCloseTimer);
        plainOv.classList.add('is-modal-closing');
        this._sheetCloseTimer = setTimeout(finishClose, 140);
        return;
      }
      finishClose();
    },

    /* 版本更新公告：新版本首次进入时弹出；隔多个版本时，把每个版本的更新内容都列出 */
    showChangelog() {
      const seen = (S.settings && S.settings.lastSeenVersion) || '';
      if (seen === APP_VERSION) return;
      const notes = RELEASE_NOTES.filter(n => this.versionNewer(n.version, seen));
      if (!notes.length) return;
      this.state.modal = { type: 'changelog', notes };
      this.renderModal();
    },

    changelogModal() {
      const notes = (this.state.modal && this.state.modal.notes) || [];
      if (!notes.length) return '';
      const latest = notes[0];
      const multi = notes.length > 1;
      /* 公告数据自带中英双语（release-notes.js）：英文界面直接取 en，不再靠运行时文本匹配 */
      const lang = (global.SakuraI18n && global.SakuraI18n.currentLang) ? global.SakuraI18n.currentLang() : 'zh';
      const isEn = lang === 'en';
      const itemsOf = n => {
        const loc = isEn ? (n.en || n.zh) : (n.zh || n.en);
        if (loc && Array.isArray(loc.items)) return loc.items;
        return Array.isArray(n.items) ? n.items : [];
      };
      const groups = notes.map(n =>
        '<div class="changelog-group">' +
        (multi ? '<div class="changelog-group-title">v' + esc(n.version) + '</div>' : '') +
        '<ul class="changelog-list">' + itemsOf(n).map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
        '</div>'
      ).join('');
      return this.overlayWrap(
        '<div class="modal changelog-modal">' +
        '<div class="changelog-hero">' +
          '<span class="changelog-mark">' + sakuraMark() + '</span>' +
          '<div class="changelog-title"><b>樱花课程表</b><span>更新到 v' + esc(latest.version) + '</span></div>' +
        '</div>' +
        '<div class="modal-head"><div><b>更新内容</b><span>' + esc(latest.date || '') + '</span></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body changelog-body">' + groups + '</div>' +
        '<div class="modal-foot"><button class="btn btn-primary" data-act="close">我知道了</button></div>' +
        '</div>'
      );
    },

    overlayWrap(inner, variant) {
      return '<div class="overlay' + (variant === 'sheet' ? ' is-sheet' : (variant ? ' is-drawer' : '')) + '" data-overlay role="dialog" aria-modal="true">' + inner + '</div>';
    },

    /* ----------------------------- 权限自检 ----------------------------- */

    /* 实时读取权限状态：通知（运行时权限 + 系统总开关 + 提醒渠道）、日历（读写）、安装未知应用 */
    permissionState() {
      const nat = window.SakuraNative && window.SakuraNative.available;
      if (nat) {
        let st = null;
        try { st = window.SakuraNative.status(); } catch (e) { st = null; }
        st = st || {};
        const notifyPerm = !!st.notifications;
        const notifyEnabled = st.notificationsEnabled !== false;
        const notifyChannel = st.notificationsChannel !== false;
        return {
          native: true,
          notifications: notifyPerm && notifyEnabled && notifyChannel,
          notifyPerm, notifyEnabled, notifyChannel,
          /* 精确闹钟（Android 12+「闹钟和提醒」）：没开时提醒自动降级为非精确，可能晚几分钟 */
          exact: st.exact !== false,
          /* 锁屏通知：系统没有查询锁屏开关的接口，强制引导去系统通知管理页允许后，返回 App 记一个持久化标记 */
          lockScreen: S.settings.lockScreenGuided === true,
          /* 原生已保存的闹钟条数（诊断用）与是否已忽略电池优化 */
          alarms: Number(st.alarms) || 0,
          batteryFree: st.batteryFree === true,
          calendar: !!st.calendar,
          dnd: !!st.dnd,
          installUnknown: st.installUnknown !== false,
          sdk: Number(st.sdk) || 0
        };
      }
      const hasNotify = typeof Notification !== 'undefined';
      const perm = hasNotify ? Notification.permission : 'unsupported';
      const webOk = !hasNotify || perm === 'granted';
      return {
        native: false,
        notifications: webOk,
        notifyPerm: webOk,
        notifyEnabled: true,
        notifyChannel: true,
        exact: true,
        lockScreen: true,
        calendar: true,
        installUnknown: true,
        sdk: 0
      };
    },

    /* 还没开齐的必须权限：通知 + 精确闹钟 + 锁屏通知（日历改为按需申请，不强制） */
    missingMandatory(ps) {
      ps = ps || this.permissionState();
      const miss = [];
      if (!ps.notifications) miss.push('notifications');
      if (ps.native && !ps.exact) miss.push('exact');
      if (ps.native && !ps.lockScreen) miss.push('lockscreen');
      return miss;
    },

    /* 按需触发权限检查：通知、精确闹钟和锁屏通知为强制项，缺一个不允许关闭；
       日历、电池优化、未知来源等保持按需申请；网页版通知未开只给一次可跳过的引导 */
    showPermissions() {
      const ps = this.permissionState();
      const missing = this.missingMandatory(ps);
      if (ps.native && missing.length) {
        this._permAuto = false;
        this.state.modal = { type: 'permissions' };
        this.renderModal();
        return;
      }
      if (!ps.native && missing.length && !this._permSkipped) {
        this.state.modal = { type: 'permissions' };
        this.renderModal();
        return;
      }
      this.continueStartupFlow();
    },

    /* 每次版本更新后（新版本第一次进入）把其他权限全部检查一遍，只查一次 */
    maybeAuditPermissions() {
      const ps = this.permissionState();
      if (!ps.native || this.state.modal) return false;
      const audited = (S.settings && S.settings.lastPermAuditVersion) || '';
      if (audited === APP_VERSION) return false;
      S.updateSettings({ lastPermAuditVersion: APP_VERSION });
      if (ps.installUnknown) return false;
      this.state.modal = { type: 'permissions', audit: true };
      this.renderModal();
      return true;
    },

    /* 启动阶段弹窗顺序：未读公告 → 待弹的更新 → 每次更新后的权限检查 */
    continueStartupFlow() {
      if (this.state.modal) return;
      this.showChangelog();
      if (this.state.modal) return;
      if (this._updateDeferred) {
        this._updateDeferred = false;
        this._auditAfterUpdate = true;
        this.checkVersion(true);
        return;
      }
      this.maybeAuditPermissions();
    },

    compareSchedulesModal() {
      const m = this.state.modal || {};
      const all = S.schedules || [];
      const selected = Array.isArray(m.ids)
        ? m.ids.filter(id => all.some(s => s.id === id))
        : all.slice(0, 2).map(s => s.id);
      const activeSem = S.activeSchedule();
      const week = Math.max(1, Number(m.week) || this.state.week || currentWeek(activeSem));
      const maxSec = Math.max(10, ...selected.map(id => {
        const sc = S.schedule(id);
        return sc && sc.sections ? sc.sections.length : 12;
      }));
      const busy = {};
      selected.forEach(id => {
        const sc = S.schedule(id);
        if (!sc) return;
        const wb = D.weekOccurrences(sc, S.coursesOf(sc.id), week, S.overridesOf(sc.id), { includeAll: false }).list;
        const perSch = new Set();
        wb.forEach(occ => {
          if (occ.dim || occ.stopped) return;
          const st = occ.moved && occ.posStart != null ? Math.max(1, Math.floor(occ.posStart) + 1) : Math.max(1, occ.session.start || 1);
          const ed = occ.moved && occ.posEnd != null ? Math.max(st, Math.ceil(occ.posEnd)) : Math.max(st, occ.session.end || st);
          for (let sec = st; sec <= Math.min(maxSec, ed); sec++) {
            perSch.add(occ.day + ':' + sec);
          }
        });
        perSch.forEach(k => { busy[k] = (busy[k] || 0) + 1; });
      });
      const chips = all.map(s => {
        const on = selected.indexOf(s.id) >= 0;
        return '<button type="button" class="btn btn-sm' + (on ? ' btn-primary' : '') + '" data-act="compare-toggle" data-id="' + esc(s.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(s.name) + '</button>';
      }).join('');
      let freeCount = 0;
      let gridHtml = '';
      if (selected.length < 2) {
        gridHtml = '<div class="result-note">至少需要 2 张课表才能对比共同空课。先通过「分享码 / 导入」把室友或同学的课表导进来即可。</div>';
      } else {
        const head = '<div class="cmp-cell is-head"></div>' + ['一', '二', '三', '四', '五', '六', '日'].map(d => '<div class="cmp-cell is-head">' + i18nText(d) + '</div>').join('');
        const rows = [];
        for (let sec = 1; sec <= maxSec; sec++) {
          let r = '<div class="cmp-cell is-sec">' + sec + '</div>';
          for (let day = 1; day <= 7; day++) {
            const cnt = busy[day + ':' + sec] || 0;
            if (cnt === 0) {
              freeCount++;
              r += '<div class="cmp-cell is-free" title="共同空闲">空</div>';
            } else if (cnt < selected.length) {
              r += '<div class="cmp-cell is-part" title="' + cnt + ' 人有课">' + cnt + '</div>';
            } else {
              r += '<div class="cmp-cell is-busy" title="都有课">满</div>';
            }
          }
          rows.push(r);
        }
        gridHtml = '<div class="cmp-summary">第 ' + week + ' 周 · ' + selected.length + ' 张课表 · 共 <b>' + freeCount + '</b> 节共同空闲</div>' +
          '<div class="cmp-grid">' + head + rows.join('') + '</div>' +
          '<div class="cmp-legend"><span><i class="lg-free"></i>共同空闲</span><span><i class="lg-part"></i>部分有课</span><span><i class="lg-busy"></i>都有课</span></div>';
      }
      return this.overlayWrap(
        '<div class="modal cmp-modal">' +
          '<div class="modal-head"><div><h2>对比共同空课</h2><p>叠加多张本地课表，一眼找到约饭、自习与小组讨论时间</p></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body">' +
            '<div class="cmp-toolbar">' +
              '<div class="cmp-chips">' + chips + '</div>' +
              '<div class="cmp-week">' +
                '<button type="button" class="btn btn-sm btn-ghost" data-act="compare-week" data-d="-1">上周</button>' +
                '<span>第 ' + week + ' 周</span>' +
                '<button type="button" class="btn btn-sm btn-ghost" data-act="compare-week" data-d="1">下周</button>' +
              '</div>' +
            '</div>' +
            gridHtml +
          '</div>' +
          '<div class="modal-foot"><button class="btn btn-primary" data-act="close">知道了</button></div>' +
        '</div>'
      );
    },

    memoImportModal() {
      return this.overlayWrap(
        '<div class="modal is-narrow">' +
          '<div class="modal-head"><div><h2>导入任务 / 日历 / 备忘</h2><p>支持 .ics 日历、.csv（滴答/Todoist/Excel）、.json、.md / .txt 与手机自带备忘文本</p></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body" style="display:flex;flex-direction:column;gap:10px">' +
            '<div class="drop" data-act="memo-pick-file"><b>选择文件导入</b><span>.ics .csv .json .md .txt（自动识别格式）</span></div>' +
            '<textarea class="textarea" id="memo-import-text" rows="4" placeholder="也可以直接粘贴手机备忘录内容、Markdown 任务（- [ ] ...）或 ICS 日历文本"></textarea>' +
            '<input type="file" id="memo-import-file" accept=".ics,.csv,.json,.md,.markdown,.txt,text/calendar,text/csv,application/json,text/plain" hidden>' +
          '</div>' +
          '<div class="modal-foot">' +
            '<button class="btn btn-ghost" data-act="close">取消</button>' +
            '<button class="btn btn-primary" data-act="memo-import-paste">识别并导入</button>' +
          '</div>' +
        '</div>'
      );
    },

    permissionsModal() {
      const modal = this.state.modal || {};
      const audit = !!modal.audit;
      const ps = this.permissionState();
      const nat = ps.native;
      const permRow = (ico, name, desc, stateText, on, action, required) =>
        '<div class="perm-row">' +
          '<span class="perm-ico">' + ico + '</span>' +
          '<div class="perm-txt"><b>' + name + (required ? '<i class="perm-tag">必须</i>' : '') + '</b><span>' + desc + '</span></div>' +
          '<div class="perm-side"><span class="perm-state' + (on ? ' is-on' : '') + '">' + stateText + '</span>' + (action || '') + '</div>' +
        '</div>';

      const rows = [];
      /* 通知：权限 + 系统总开关 + 提醒渠道 */
      let nState = '已授权';
      let nAction = '';
      if (!ps.notifications) {
        if (!ps.notifyPerm) {
          nState = '未开启';
          nAction = '<button class="btn btn-sm' + (!audit ? ' btn-primary' : '') + '" data-act="perm-request" data-perm="notifications">' + (audit ? '去开启' : '开启') + '</button>';
        } else if (!ps.notifyEnabled) {
          nState = '系统已关闭';
          nAction = '<button class="btn btn-sm" data-act="native-notify-settings">去设置</button>';
        } else {
          nState = '提醒渠道已关闭';
          nAction = '<button class="btn btn-sm" data-act="native-notify-settings">去设置</button>';
        }
      }
      rows.push(permRow(ICON.bell, '通知', '上课前弹出提醒；到点由系统闹钟提醒', nState, ps.notifications, nAction, nat && !audit));

      /* 精确闹钟（Android 12+「闹钟和提醒」）：必须允许，否则只能降级为非精确提醒 */
      if (nat) {
        const eAction = ps.exact ? '' :
          '<button class="btn btn-sm' + (!audit ? ' btn-primary' : '') + '" data-act="perm-request" data-perm="exact">' + (audit ? '去开启' : '开启') + '</button>';
        rows.push(permRow(ICON.clock, '精确闹钟', '到点准时弹出上课提醒；Android 12 起需在系统设置允许「闹钟和提醒」',
          ps.exact ? '已允许' : '未开启', ps.exact, eAction, nat && !audit));
      }

      /* 锁屏通知（系统没有查询接口，引导去系统通知管理页允许） */
      if (nat) {
        const lAction = ps.lockScreen ? '' :
          '<button class="btn btn-sm' + (!audit ? ' btn-primary' : '') + '" data-act="perm-request" data-perm="lockscreen">' + (audit ? '去开启' : '开启') + '</button>';
        rows.push(permRow(ICON.lock, '锁屏通知', '锁屏时也能看到上课提醒；到系统通知管理里勾选「锁屏通知」和「悬浮通知」',
          ps.lockScreen ? '已开启' : '未开启', ps.lockScreen, lAction, nat && !audit));
      }

      /* 日历（原生才有）：按需申请，非强制项 */
      if (nat) {
        const cAction = ps.calendar ? '' :
          '<button class="btn btn-sm" data-act="native-calendar">按需开启</button>';
        rows.push(permRow(ICON.week, '日历', '同步课表到系统日历时才需要，可先跳过',
          ps.calendar ? '已授权' : '按需', ps.calendar, cAction, false));
      }

      /* 其他权限：每次版本更新后检查一次 */
      if (audit && nat) {
        const iAction = ps.installUnknown ? '' :
          '<button class="btn btn-sm btn-primary" data-act="native-install-perm">去开启</button>';
        rows.push(permRow(ICON.download, '安装未知应用', '应用内更新下载后安装用；每次更新检查一次',
          ps.installUnknown ? '已允许' : '未开启', ps.installUnknown, iAction, false));
      }

      const head = audit
        ? '<div class="modal-head"><div><b>权限检查</b><span>每次更新后把全部权限检查一遍</span></div></div>'
        : '<div class="modal-head"><div><b>开启提醒必要权限</b><span>通知、精确闹钟和锁屏通知必须开启，才能准时提醒上课；日历等权限可按需开启</span></div>' +
          (nat ? '' : '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button>') + '</div>';

      const anyMissing = !ps.notifications || (nat && (!ps.exact || !ps.lockScreen || (audit && !ps.installUnknown)));
      let foot;
      if (audit) {
        const needMust = nat && (!ps.exact || !ps.lockScreen);
        foot = (needMust ? '' : '<button class="btn btn-ghost" data-act="close">知道了</button>') +
          (anyMissing ? '<button class="btn btn-primary" data-act="perm-request-all">一键开启</button>' : '');
      } else {
        foot = (nat ? '' : '<button class="btn btn-ghost" data-act="close">跳过</button>') +
          '<button class="btn btn-primary" data-act="perm-request-all">一键开启</button>';
      }
      const hint = audit ? '' : '<div class="perm-hint">如果点了没有弹窗，系统会带你到设置页手动打开。</div>';
      return this.overlayWrap(
        '<div class="modal permissions-modal">' +
        head +
        '<div class="modal-body"><div class="perm-list">' + rows.join('') + '</div>' + hint + '</div>' +
        '<div class="modal-foot">' + foot + '</div>' +
        '</div>'
      );
    },

    requestPermission(name) {
      const nat = window.SakuraNative;
      const ps = this.permissionState();
      if (name === 'notifications') {
        if (ps.native) {
          if (ps.notifyPerm && (!ps.notifyEnabled || !ps.notifyChannel)) nat.openNotificationSettings();
          else nat.requestNotifications();
          return;
        }
        if (typeof Notification === 'undefined') { this.toast('这个浏览器不支持通知', true); return; }
        if (Notification.permission === 'granted') { this.afterPermissionChange('notification', true); return; }
        if (Notification.permission === 'denied') { this.toast('通知被拒绝，可在浏览器设置里打开', true); return; }
        Notification.requestPermission().then(p => {
          S.updateSettings({ notifyAsked: true });
          this.toast(p === 'granted' ? '通知已开启' : '通知未开启，可在浏览器设置里打开', p !== 'granted');
          this.afterPermissionChange('notification', p === 'granted');
        });
        return;
      }
      if (name === 'exact') {
        if (nat && nat.available && nat.openExactAlarmSettings) nat.openExactAlarmSettings();
        return;
      }
      if (name === 'lockscreen') {
        if (nat && nat.available && nat.openNotificationSettings) {
          /* 系统没有锁屏通知开关的查询接口：跳去系统通知管理页，返回 App 后在 afterPermissionChange 里记为已完成 */
          this._lockPending = true;
          nat.openNotificationSettings();
          if (nat.toast) nat.toast(i18nText('在系统通知管理里勾选「锁屏通知」和「悬浮通知」'));
        }
        return;
      }
      if (name === 'calendar') {
        if (nat && nat.available) nat.requestCalendar();
        return;
      }
      if (name === 'install') {
        if (nat && nat.available && nat.openInstallSettings) nat.openInstallSettings();
      }
    },

    requestAllPermissions() {
      const ps = this.permissionState();
      const modal = this.state.modal || {};
      if (modal.audit) {
        if (ps.native && !ps.exact) { this.requestPermission('exact'); return; }
        if (ps.native && !ps.lockScreen) { this.requestPermission('lockscreen'); return; }
        if (ps.native && !ps.installUnknown) { this.requestPermission('install'); return; }
        if (this.state.modal && this.state.modal.type === 'permissions') this.closeModal();
        return;
      }
      const missing = this.missingMandatory(ps);
      if (!missing.length) {
        if (this.state.modal && this.state.modal.type === 'permissions') this.closeModal();
        return;
      }
      if (!ps.native) {
        this.requestPermission('notifications');
        return;
      }
      const next = missing[0];
      /* 权限在但系统总开关 / 渠道被关：只能去系统设置，回来后再自动复查 */
      if (next === 'notifications' && ps.notifyPerm && (!ps.notifyEnabled || !ps.notifyChannel)) {
        this._permAuto = false;
        this.requestPermission('notifications');
        this.toast('通知被系统关掉了，在设置里打开');
        return;
      }
      /* 精确闹钟只能去系统「闹钟和提醒」页允许，回来后 onResume 自动复查并接着申请下一项 */
      if (next === 'exact') {
        this._permAuto = true;
        this.requestPermission('exact');
        this.toast('请在系统设置里打开「闹钟和提醒」');
        return;
      }
      /* 锁屏通知只能去系统通知管理里打开，回来后 onResume 自动复查并接着申请下一项 */
      if (next === 'lockscreen') {
        this._permAuto = true;
        this.requestPermission('lockscreen');
        return;
      }
      this.toast('请在系统弹窗里允许一下');
      this._permAuto = true;
      this.requestPermission(next);
    },

    /* 权限变化 / 回到前台：自动复查；强制引导开着就刷新状态，
       必须权限都开齐自动放行；点了「一键开启」就接着申请下一项 */
    afterPermissionChange(name, granted) {
      if (granted === false) this._permAuto = false;
      /* 从系统通知管理页返回：锁屏通知引导视为已完成（系统没有查询锁屏开关的接口，按「已引导去设置」记录） */
      if (this._lockPending) {
        this._lockPending = false;
        if (S.settings.lockScreenGuided !== true) {
          S.updateSettings({ lockScreenGuided: true });
          if (this.state.view === 'settings' && !this.state.modal) this.render(true);
        }
      }
      const ps = this.permissionState();
      const missing = this.missingMandatory(ps);
      const modal = this.state.modal;
      if (modal && modal.type === 'permissions') {
        if (!missing.length && !modal.audit) {
          this.closeModal();
          return;
        }
        this.renderModal();
        if (ps.native && !modal.audit && this._permAuto && missing.length) {
          /* 等上一个系统授权框完全关闭、Activity 回到前台后再申请下一项：
             紧跟着立刻 requestPermissions 会被系统当成无效请求直接取消（Android 14 实测） */
          clearTimeout(this._permTimer);
          this._permTimer = setTimeout(() => {
            if (!(this.state.modal && this.state.modal.type === 'permissions')) return;
            if (!this._permAuto) return;
            if (!this.missingMandatory().length) return;
            this.requestAllPermissions();
          }, 700);
        }
        return;
      }
      /* 仅当权限弹窗已打开时才推进/刷新；返回前台时不再无故强弹无法关闭的权限拦截框 */
    },

    /* 天气：IP 定位 + Open-Meteo（免费无 key），结果缓存 1 小时 */
    loadWeather() {
      const cached = S.settings.weather;
      if (cached && cached.at && Date.now() - cached.at < 3600000) {
        this.state.weather = cached;
        this.patchWeather();
        return;
      }
      const fail = () => { this.state.weather = null; this.patchWeather(); };
      fetch('https://ipwho.is/', { cache: 'no-store' })
        .then(r => { if (!r.ok) throw new Error('geo ' + r.status); return r.json(); })
        .then(geo => {
          const lat = Number(geo && geo.latitude);
          const lon = Number(geo && geo.longitude);
          if (!lat || !lon) throw new Error('no location');
          return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current_weather=true', { cache: 'no-store' })
            .then(r => { if (!r.ok) throw new Error('weather ' + r.status); return r.json(); });
        })
        .then(data => {
          const cw = data && data.current_weather;
          if (!cw || cw.weathercode == null) throw new Error('no weather');
          const w = { at: Date.now(), code: cw.weathercode, temp: cw.temperature };
          S.updateSettings({ weather: w });
          this.state.weather = w;
          this.patchWeather();
        })
        .catch(fail);
    },

    /* 天气数据到达后，局部刷新今日页右上角天气组件，不整页重载 */
    patchWeather() {
      if (this.state.view !== 'today') return;
      const el = $('.weather-box');
      if (el) el.outerHTML = this.weatherHTML();
    },

    weatherHTML() {
      const w = this.state.weather;
      if (!w || w.code == null) {
        return '<div class="weather-box is-empty"><span class="weather-ico">' + WEATHER_ICONS.cloudy + '</span>' +
          '<span class="weather-name">—</span></div>';
      }
      const meta = weatherMeta(w.code);
      return '<div class="weather-box">' +
        '<span class="weather-ico">' + meta.icon + '</span>' +
        '<span class="weather-name">' + meta.name + '</span></div>';
    },

    /* 学期开始日期选择（导入识别失败时弹出） */
    termDateModal() {
      const now = new Date();
      const year = now.getFullYear();
      const months = Array.from({ length: 12 }, (_, i) => i + 1);
      const days = Array.from({ length: 31 }, (_, i) => i + 1);
      const years = [year - 1, year, year + 1];
      const defMonth = now.getMonth() >= 6 ? 9 : 2;
      const endMonth = defMonth >= 9 ? 1 : 7;
      const lang = (global.SakuraI18n && global.SakuraI18n.currentLang()) || 'zh';
      const L = lang === 'en' ? ['Month', 'Day', 'Year'] : ['月', '日', '年'];
      const wheel = (prefix, kind, list, sel, label) =>
        '<div class="wheel" data-wheel="' + prefix + kind + '" data-value="' + sel + '">' +
        '<label>' + label + '</label>' +
        '<div class="wheel-scroll"><div class="wheel-list">' +
        list.map(v => '<div class="wheel-item' + (v === sel ? ' is-sel' : '') + '" data-v="' + v + '">' + v + '</div>').join('') +
        '</div></div></div>';
      const row = (prefix, selMonth, selDay, selYear) =>
        '<div class="wheel-row">' +
        wheel(prefix, 'month', months, selMonth, L[0]) +
        wheel(prefix, 'day', days, selDay, L[1]) +
        wheel(prefix, 'year', years, selYear, L[2]) +
        '</div>';
      return this.overlayWrap(
        '<div class="modal term-date-modal">' +
        '<div class="modal-head"><div><b>学期日期</b><span>开学日期必填，结束日期可不填</span></div>' +
        '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body">' +
        '<div class="term-block">' +
        '<div class="term-block-label">学期开始 · 必填</div>' +
        row('', defMonth, 1, year) +
        '</div>' +
        '<div class="term-block">' +
        '<div class="term-block-label"><span>学期结束 · 选填</span>' +
        '<label class="term-end-switch"><input type="checkbox" data-term-end-toggle><i></i></label></div>' +
        '<div class="term-end-row is-hidden">' + row('e', endMonth, 1, year) + '</div>' +
        '</div>' +
        '<div class="term-date-notice"><b>开学日期 = 开始上课那天</b><span>请填第 1 周正式上课的第一天（通常是周一），不是报到日或注册日；课表周次从这一天开始计算。</span></div>' +
        '<p class="term-date-hint">结束日期不填也能正常使用。</p>' +
        '</div>' +
        '<div class="modal-foot">' +
        '<button class="btn btn-ghost" data-act="close">取消</button>' +
        '<button class="btn btn-primary" data-act="term-date-confirm">确认</button>' +
        '</div>' +
        '</div>'
      );
    },

    /* 日期滚轮：上下滑动选数，滚到中间即选中，松手吸附到最近项 */
    initTermWheels(root) {
      const wheels = (root || document).querySelectorAll('.wheel-scroll');
      const ITEM = 44; /* 与 CSS 中 .wheel-item 高度一致 */
      const pad = ITEM * 2; /* 上下各留两格空白，让首尾项也能滚到中间 */
      wheels.forEach(scroll => {
        const list = scroll.querySelector('.wheel-list');
        if (!list) return;
        const wheel = scroll.closest('.wheel');
        /* 容器尚未显示（如折叠在 hidden 中）时跳过，等真正展开后再初始化，避免 scrollTop=0 卡在顶部空白 */
        if (!scroll.clientHeight) return;
        if (list.__wheelInit) return;
        list.__wheelInit = true;
        const items = Array.from(list.querySelectorAll('.wheel-item'));
        if (!items.length) return;
        /* 初始滚动到选中项居中 */
        const sel = items.find(it => it.classList.contains('is-sel')) || items[0];
        list.style.paddingTop = pad + 'px';
        list.style.paddingBottom = pad + 'px';
        scroll.style.scrollBehavior = 'auto';
        const pos = () => Math.max(0, sel.offsetTop + ITEM / 2 - scroll.clientHeight / 2);
        scroll.scrollTop = pos();
        let raf = null;
        const settle = () => {
          if (raf) return;
          raf = requestAnimationFrame(() => {
            raf = null;
            const center = scroll.scrollTop + scroll.clientHeight / 2;
            let best = items[0], bd = Infinity;
            items.forEach(it => {
              const d = Math.abs(it.offsetTop + ITEM / 2 - center);
              if (d < bd) { bd = d; best = it; }
            });
            items.forEach(it => it.classList.toggle('is-sel', it === best));
            if (wheel) wheel.dataset.value = best.dataset.v;
            if (wheel && (wheel.dataset.wheel === 'mh' || wheel.dataset.wheel === 'mm')) {
              const scope = (root && root.querySelector && root.querySelector('#me-time-lbl')) ? root : document;
              const lbl = scope.querySelector('#me-time-lbl');
              const btn = scope.querySelector('#me-time-btn');
              if (lbl && btn && btn.dataset.enabled === '1') {
                const mh = scope.querySelector('[data-wheel="mh"]');
                const mm = scope.querySelector('[data-wheel="mm"]');
                lbl.textContent = String(mh ? mh.dataset.value : 9).padStart(2, '0') + ':' + String(mm ? mm.dataset.value : 0).padStart(2, '0');
              }
            }
          });
        };
        let settleTimer = null;
        scroll.addEventListener('scroll', () => {
          settle();
          clearTimeout(settleTimer);
          settleTimer = setTimeout(() => {
            const center = scroll.scrollTop + scroll.clientHeight / 2;
            let best = items[0], bd = Infinity;
            items.forEach(it => {
              const d = Math.abs(it.offsetTop + ITEM / 2 - center);
              if (d < bd) { bd = d; best = it; }
            });
            scroll.scrollTo({ top: best.offsetTop + ITEM / 2 - scroll.clientHeight / 2, behavior: 'smooth' });
          }, 90);
        }, { passive: true });
      });
    },

    /* 应用内更新：显示更新内容，支持直接下载安装（APK 内）或跳到发布页（网页版） */
    /* Release 正文 → 「一条更新 = 一个列表项」（界面上一条一个圆点）。
       只认 markdown 列表项；续行并回同一条；去掉 **粗体** / `代码` / [文字](链接)；
       标题（更新内容 / Changed …）、分隔线、引用行都跳过。旧版没有列表项的正文按行兜底。 */
    updateNoteItems(body) {
      const items = [];
      const pushLine = (t) => {
        const prev = items[items.length - 1];
        items[items.length - 1] = prev + (/[A-Za-z0-9.,;:]$/.test(prev) ? ' ' : '') + t;
      };
      for (const raw of String(body || '').split(/\r?\n/)) {
        const t = raw.trim();
        if (!t) continue;
        if (/^#{1,6}\s/.test(t)) continue;
        if (/^[-*_]{3,}$/.test(t)) continue;
        if (t.startsWith('>')) continue;
        const m = t.match(/^[-*+]\s+(.*)$/);
        if (m) { items.push(m[1]); continue; }
        if (items.length) pushLine(t);
      }
      if (!items.length) {
        for (const raw of String(body || '').split(/\r?\n/)) {
          const t = raw.trim();
          if (t && !/^#{1,6}\s/.test(t) && !/^[-*_]{3,}$/.test(t) && !t.startsWith('>')) items.push(t);
        }
      }
      const clean = (s) => String(s)
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        /* 旧版 Release 正文把 CHANGELOG 的「（详情：…）」并进了最后一条，这里裁掉 */
        .replace(/（详情[：:][\s\S]*$/, '')
        .trim();
      return items.map(clean).filter(Boolean).slice(0, 12);
    },

    updateModal() {
      const u = this.state.update || {};
      const notes = (Array.isArray(u.notes) && u.notes.length) ? u.notes : null;
      const multi = !!(notes && notes.length > 1);
      const lines = notes ? [] : this.updateNoteItems(u.body);
      const listHtml = notes
        ? notes.map(n =>
            '<div class="changelog-group">' +
            (multi ? '<div class="changelog-group-title">v' + esc(n.version) + '</div>' : '') +
            '<ul class="changelog-list">' +
            ((n.items && n.items.length) ? n.items.map(t => '<li>' + esc(t) + '</li>').join('') : '<li>优化与问题修复</li>') +
            '</ul></div>'
          ).join('')
        : '<ul class="changelog-list">' +
          (lines.length ? lines.map(t => '<li>' + esc(t) + '</li>').join('') : '<li>优化与问题修复</li>') +
          '</ul>';
      const nativeOk = !!(window.SakuraNative && window.SakuraNative.available);
      const ps = this.permissionState();
      const installNote = (nativeOk && !ps.installUnknown)
        ? '<div class="update-perm-note"><span>安装未知应用未开启，下载完没法自动安装</span>' +
          '<button class="btn btn-sm" data-act="native-install-perm">去开启</button></div>'
        : '';
      const phase = u.phase || 'idle';
      const errNote = (u.lastError && phase === 'idle')
        ? '<div class="update-perm-note"><span>下载失败，可重试或改用浏览器下载</span>' +
          '<button class="btn btn-sm" data-act="update-browser">浏览器下载</button></div>'
        : '';
      let foot;
      if (phase === 'downloading') {
        foot = '<button class="btn btn-ghost" data-act="update-cancel">取消下载</button>' +
               '<button class="btn btn-primary" data-act="update-bg">后台下载</button>';
      } else if (phase === 'downloaded') {
        foot = '<button class="btn btn-ghost" data-act="update-later">暂不更新</button>' +
               '<button class="btn btn-primary" data-act="update-install">安装更新</button>';
      } else if (nativeOk && u.apkUrl) {
        foot = '<button class="btn btn-ghost" data-act="update-later">暂不更新</button>' +
               '<button class="btn btn-primary" data-act="update-download">下载更新</button>';
      } else {
        foot = '<button class="btn btn-ghost" data-act="update-later">暂不更新</button>' +
               '<a class="btn btn-primary" href="' + esc(u.pageUrl || '') + '" target="_blank" rel="noopener">去下载页</a>';
      }
      return this.overlayWrap(
        '<div class="modal update-modal">' +
        '<div class="changelog-hero">' +
          '<span class="changelog-mark">' + sakuraMark() + '</span>' +
          '<div class="changelog-title"><b>樱花课程表</b><span>发现新版本 v' + esc(u.version || '') + '</span></div>' +
        '</div>' +
        '<div class="modal-head"><div><b>更新内容</b><span>更新到 v' + esc(u.version || '') + '</span></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body changelog-body">' + listHtml + '</div>' +
        this.updateProgressHtml(u) +
        errNote +
        installNote +
        '<div class="modal-foot">' + foot + '</div>' +
        '</div>'
      );
    },

    formatUpdateProgressText(p) {
      const total = Number(p.total) > 0 ? Number(p.total) : 0;
      const downloaded = Number(p.downloaded) || 0;
      const speed = Number(p.speed) > 0 ? Number(p.speed) : 0;
      const source = String(p.source || '').trim();
      const pct = total ? Math.min(100, Math.round(downloaded * 100 / total)) : null;
      const parts = [];
      if (pct != null) {
        parts.push(pct + '% · ' + fmtSize(downloaded) + ' / ' + fmtSize(total));
      } else if (downloaded) {
        parts.push(fmtSize(downloaded) + ' …');
      } else {
        parts.push(source ? i18nText('正在下载…') : i18nText('正在连接下载源…'));
      }
      if (speed > 0) parts.push(fmtSize(speed) + '/s');
      if (source) parts.push(i18nText('线路：') + i18nText(source));
      return parts.join(' · ');
    },

    updateProgressHtml(u) {
      if (!u || u.phase !== 'downloading') return '';
      const p = u.progress || { downloaded: 0, total: 0, speed: 0, source: '' };
      const total = Number(p.total) > 0 ? Number(p.total) : 0;
      const downloaded = Number(p.downloaded) || 0;
      const pct = total ? Math.min(100, Math.round(downloaded * 100 / total)) : null;
      const indeterminate = pct == null;
      const width = indeterminate ? 34 : Math.max(2, pct);
      const text = this.formatUpdateProgressText(p);
      return '<div class="update-progress' + (indeterminate ? ' is-indeterminate' : '') + '" data-update-progress>' +
        '<div class="progress"><i style="width:' + width + '%"></i></div>' +
        '<div class="update-progress-text">' + esc(text) + '</div></div>';
    },

    /* 进度事件来得频繁（每 250ms），只改进度条 DOM，不重建弹窗 */
    patchUpdateProgress() {
      const u = this.state.update;
      const el = document.querySelector('[data-update-progress]');
      if (!u || !el) return;
      const p = u.progress || { downloaded: 0, total: 0, speed: 0, source: '' };
      const total = Number(p.total) > 0 ? Number(p.total) : 0;
      const pct = total ? Math.min(100, Math.round((Number(p.downloaded) || 0) * 100 / total)) : null;
      const indeterminate = pct == null;
      el.classList.toggle('is-indeterminate', indeterminate);
      const bar = el.querySelector('.progress i');
      if (bar) bar.style.width = (indeterminate ? 34 : Math.max(2, pct)) + '%';
      const txt = el.querySelector('.update-progress-text');
      if (txt) txt.textContent = this.formatUpdateProgressText(p);
    },

    sectionsCustomModal() {
      const draft = this.state.secCustom || [];
      const rows = draft.map((s, i) =>
        '<div class="sec-custom-row"><b>第 ' + (i + 1) + ' 节</b>' +
        '<input class="input" type="time" data-sec-start="' + i + '" value="' + esc(s.start) + '" aria-label="第 ' + (i + 1) + ' 节开始时间">' +
        '<span class="sec-custom-sep">–</span>' +
        '<input class="input" type="time" data-sec-end="' + i + '" value="' + esc(s.end) + '" aria-label="第 ' + (i + 1) + ' 节结束时间"></div>'
      ).join('');
      return this.overlayWrap(
        '<div class="modal sec-custom-modal">' +
        '<div class="modal-head"><div><b>自定义节次时间</b><span>每节的开始 / 结束时间，改完点确认</span></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
        '<div class="modal-body">' + rows + '</div>' +
        '<div class="modal-foot">' +
          '<button class="btn btn-ghost" data-act="close">取消</button>' +
          '<button class="btn btn-primary" data-act="apply-custom-sections">确认</button>' +
        '</div></div>');
    },

  });
})(window);
