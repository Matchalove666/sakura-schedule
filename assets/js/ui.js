/* ============================================================================
 * ui.js — 渲染层 + 交互（视图、表单、弹层）
 * ==========================================================================*/
(function (global) {
  'use strict';

  const D = global.SakuraDomain;
  const S = global.SakuraStore;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const safeColor = c => (/^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? c : '#3F7DA3');
  const contrastInk = hex => {
    const h = String(hex || '').replace('#', '');
    if (h.length !== 6) return '#17272E';
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#17272E' : '#FFFFFF';
  };
  const pad2 = n => String(n).padStart(2, '0');

  /* ---- 颜色换算：供「主色色盘 + 饱和度」这类整体调色使用 ---- */
  function rgbOf(hex) {
    const h = String(hex || '').replace('#', '');
    return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
  }
  function toHsl(hex) {
    const [r0, g0, b0] = rgbOf(hex).map(v => v / 255);
    const max = Math.max(r0, g0, b0), min = Math.min(r0, g0, b0);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l * 100];
    const d = max - min;
    const sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r0) h = ((g0 - b0) / d + (g0 < b0 ? 6 : 0)) * 60;
    else if (max === g0) h = ((b0 - r0) / d + 2) * 60;
    else h = ((r0 - g0) / d + 4) * 60;
    return [h, sat * 100, l * 100];
  }
  function toHex(h, sat, l) {
    h = ((h % 360) + 360) % 360;
    sat = Math.max(0, Math.min(100, sat)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    const seg = Math.floor(h / 60) % 6;
    const r1 = [c, x, 0, 0, x, c][seg];
    const g1 = [x, c, c, x, 0, 0][seg];
    const b1 = [0, 0, x, c, c, x][seg];
    const to = v => pad2(Math.round((v + m) * 255).toString(16));
    return '#' + to(r1) + to(g1) + to(b1);
  }

  const SETTINGS_PAGES = {
    term: '学期与课表',
    timetable: '课程时间',
    look: '外观与显示',
    range: '外观与显示',
    remind: '提醒与权限',
    features: '触感与开关',
    lang: '语言与时间',
    backup: '备份与恢复',
    data: '存储与清空',
    phone: '提醒与权限',
    account: '账号与同步',
    ai: 'AI 助手'
  };

  const THEMES = [
    { id: 'dusk', name: '暮砂', note: '傍晚 · 琥珀' },
    { id: 'sakura', name: '樱花', note: '春日 · 樱粉' },
    { id: 'light', name: '素雅', note: '素净 · 米白' },
    { id: 'night', name: '深色', note: '夜幕 · 深蓝' }
  ];
  const PALETTE_PRESETS = [
    { id: 'morandi', name: '莫兰迪', colors: ['#8FA3AD', '#C9A89B', '#9FB09E', '#B7A2B8', '#C9B79C', '#93A8AC', '#C29A9A', '#A5B399'] },
    { id: 'candy', name: '糖果马卡龙', colors: ['#FF8FAB', '#72C8FF', '#8EE3B5', '#FFB870', '#B69CFF', '#FF9CEE', '#7DD9C8', '#FFD166'] },
    { id: 'retro', name: '复古胶片', colors: ['#C86D51', '#4F7768', '#C9963B', '#6B5B7B', '#3E6B89', '#A85858', '#7D8B52', '#B57B50'] },
    { id: 'pastel', name: '柔和粉彩', colors: ['#E8A0BF', '#9AC5F4', '#A7D7C5', '#F7C8A0', '#C3B1E1', '#F4B6C2', '#A8DADC', '#E9D8A6'] }
  ];
  const CUSTOM_FONT_KEY = 'sakura.custom.font.v1';
  const META_COLOR = { dusk: '#F7F0E6', sakura: '#FBE9F2', light: '#FFFFFF', night: '#0E1418' };

  /* 主题浓度调节：以各主题强调色/晕染为基准，整体缩放饱和度、明度与晕染透明度 */
  const THEME_BOOST = {
    dusk: { accent: '#A45E3F', accent2: '#C07B54', wash: [[226, 172, 122, .32], [196, 132, 122, .18], [255, 255, 255, .34]] },
    sakura: { accent: '#E15A95', accent2: '#F79AB8', wash: [[255, 178, 204, .58], [246, 140, 182, .38], [255, 240, 246, .48]] },
    light: { accent: '#6C7A8D', accent2: '#94A2B4', wash: [[232, 236, 241, .55], [224, 230, 238, .35], [255, 255, 255, .55]] },
    night: { accent: '#4FA8DC', accent2: '#82C4EA', wash: [[44, 74, 94, .45], [52, 84, 104, .32], [18, 26, 32, .5]] }
  };
  function applyThemeBoost(root, theme, boost) {
    const b = THEME_BOOST[theme] || THEME_BOOST.sakura;
    const v = Math.max(0, Math.min(100, Number(boost) || 0));
    const k = 0.7 + (v / 50) * 0.4;          /* 饱和度 0.7 → 1.5，50 为原色 */
    const lf = 1 + ((v - 50) / 50) * 0.09;    /* 明度 0.91 → 1.09，往上更亮 */
    const adj = hex => {
      const hsv = toHsl(hex);
      const s2 = Math.min(100, hsv[1] * k);
      const l2 = Math.min(94, Math.max(10, hsv[2] * lf));
      return 'hsl(' + hsv[0].toFixed(1) + ' ' + s2.toFixed(1) + '% ' + l2.toFixed(1) + '%)';
    };
    const wa = 1 + ((v - 50) / 50) * 0.6;     /* 晕染透明度 0.4 → 1.6 */
    root.style.setProperty('--accent', adj(b.accent));
    root.style.setProperty('--accent-2', adj(b.accent2));
    b.wash.forEach((w, i) => {
      root.style.setProperty('--wash-' + (i + 1),
        'rgba(' + w[0] + ',' + w[1] + ',' + w[2] + ',' + Math.min(1, w[3] * wa) + ')');
    });
  }

  const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const APP_VERSION = '1.56.24';

  /* 版本更新说明：新版本在此追加一条（version 与 APP_VERSION 对齐），首次进入会弹公告 */
  const RELEASE_NOTES = [
    {
      version: '1.56.24',
      date: '2026-12-24',
      title: '列表排版节奏优化与课程详情局部无闪更新',
      items: [
        '收紧设置、今日待办与导入导出卡片的内外边距节奏，设置分组补齐清晰细边框与紧凑圆角',
        '课程详情中的一键缺勤、展开缺勤上限与调整上限改为局部 DOM 更新，不再重建整个抽屉'
      ]
    },
    {
      version: '1.56.23',
      date: '2026-12-24',
      title: '实色稳重质感、阻尼按压与滑动/底栏修复',
      items: [
        '卡片表面改为高不透明实色并去掉普通卡片的冷色悬浮阴影，改用清晰细边区分层次',
        '全局按压与切换动画由 Q 弹过冲改为无过冲阻尼曲线，并收敛按压缩放幅度',
        '修复今日页面左右滑动待办卡片时页面抽搐的问题（增加 pan-y 锁轴与横向裁剪）',
        '彻底修复底部导航栏重复点击当前页时 CSS :active 仍触发回弹的问题'
      ]
    },
    {
      version: '1.56.22',
      date: '2026-12-24',
      title: '修复时间滚轮空白、细腻尘埃消散与提醒按压回弹',
      items: [
        '修复展开提醒时间滚轮时因隐藏态提前锁定导致空白的问题，默认定位到当前时间',
        '删除粒子消散改为单画布微粒尘埃（312 颗、尺寸缩至四分之一、动画放缓至 1.55 秒），保持主题色且更流畅',
        '补齐提醒条与置顶星标的按压弹簧回弹效果',
        '底部导航栏重复点击当前页时不再刷新页面，也不触发涟漪、回弹和震动'
      ]
    },
    {
      version: '1.56.21',
      date: '2026-12-24',
      title: '主题色粒子消散、修复滚轮初显与主题色日历',
      items: [
        '删除粒子消散增加到 52 颗并统一使用当前主题色，适当延长并优化消散与补位动画曲线',
        '修复新建提醒展开时间滚轮时初始空白的问题，并将默认初始时间设为当前时间',
        '日期选择改为内置主题色迷你日历（支持切月、今天标圈、清除），不再弹出系统默认日历'
      ]
    },
    {
      version: '1.56.20',
      date: '2026-12-24',
      title: '提醒编辑去表盘改滚轮、深色等级高亮与粒子消散删除',
      items: [
        '重要等级选中改为深色高对比样式（普通主题色 / 重要深琥珀 / 紧急深红），不再用浅色',
        '移除日期与时间快捷选项；置顶改为星星按钮；提醒条同步接入与课程块相同的按压回弹与涟漪触感',
        '去掉系统时钟表盘弹窗，改用更顺手的内置「时 / 分」滚轮选择时间',
        '修复长按删除确认按钮文字异常；删除确认改为轻量浮动小菜单，并新增粒子消散与列表平滑补位动画（不刷新全屏）'
      ]
    },
    {
      version: '1.56.19',
      date: '2026-12-24',
      title: '备忘详情与编辑弹窗化，取消无谓整页刷新并支持长按删除',
      items: [
        '只有点击待办前的圆圈才标记完成，点击本体打开类似课程详情的底抽屉（无临时调整按钮）',
        '新建与编辑提醒改为独立弹窗（标题/内容/重要等级/快捷日期时间/置顶），移除右侧叉号改为长按条目删除',
        '优化置顶与等级切换交互：原地更新状态不再触发整页刷新'
      ]
    },
    {
      version: '1.56.18',
      date: '2026-12-24',
      title: '今日页升级独立任务栏，选校字母条自适应显示',
      items: [
        '「今日」页升级「备忘与提醒」独立任务栏：支持随手记与课程备忘统一管理，可直接快速添加、置顶及设置普通/重要/紧急优先级',
        '支持点击划掉动画、底部「已完成」折叠栏与 3.6 秒一键撤销提示',
        '备忘填写日期与具体时间后自动接入安卓系统闹钟，到点弹出通知提醒',
        '「选择学校」右侧 A–Z 字母索引条改为自适应容器高度，刚好完整显示不滚动不裁切'
      ]
    },
    {
      version: '1.56.17',
      date: '2026-12-24',
      title: '优化选校交互与备份卡片排版',
      items: [
        '进入「选择学校」不再自动弹出软键盘；移除列表中的分组字母头，放宽右侧字母索引间距',
        '滑动学校列表时，右侧字母索引高亮同步跟随当前首字母',
        '重新编排「备份与恢复」卡片内边距、说明与按钮布局，视觉更整齐'
      ]
    },
    {
      version: '1.56.16',
      date: '2026-12-24',
      title: '选择学校去热门与索引滑动，备份卡片对齐',
      items: [
        '「选择学校」移除热门学校栏，右侧字母索引支持按住快速滑动定位；没找到学校可直接手动输入教务处地址',
        '修复「备份与恢复」卡片选择文件的虚线框与文字重叠错位',
        '修复选择学校全屏弹层四周留白'
      ]
    },
    {
      version: '1.56.15',
      date: '2026-12-24',
      title: '微信扫码防呆、全屏选校、顶栏下拉菜单与备份迁移',
      items: [
        '安卓教务登录页检测到微信扫码/二维码登录入口时，顶部弹出可关闭的黄色提示条引导改用账号密码登录',
        '「选择学校」改为全屏并按拼音首字母 A–Z 分组排列，右侧支持字母索引跳转，搜索结果按相关度置顶',
        '移除主页面右上角「搜索课程」按钮，将导出 / 添加 / 切换课表改为按钮下方的浮动下拉菜单（涵盖分享与导出全部功能）',
        '精简「外观与显示」：删去「格子尺寸」与「颜色」区块（保留「配色」）',
        '「备份与恢复」从导入页迁至「个人」页独立入口，移除底部数据备份提醒卡片并与「数据」页去重',
        '图片导入「核对识别结果」弹窗新增提示：识别结果可能不准确，请手动核对调整'
      ]
    },
    {
      version: '1.56.14',
      date: '2026-12-24',
      title: '修复教务登录页误报，向导布局更顺手',
      items: [
        '修复教务登录页还没登录就误提示「已检测到课表」，只有真正抓到课表或课表接口才提示',
        '开学日期卡片整合上周一/本周一/下周一快捷按钮，底部按钮单行且「下一步」更醒目'
      ]
    },
    {
      version: '1.56.13',
      date: '2026-12-24',
      title: '账号同步冲突可合并上传',
      items: [
        '上传遇到「另一台设备改过云端」时，新增「合并后上传」：云端与本机的新增都会保留，不用再二选一覆盖丢数据',
        '冲突弹窗还提供「用本机覆盖云端」「用云端覆盖本机」，按需选择'
      ]
    },
    {
      version: '1.56.12',
      date: '2026-12-24',
      title: '修复视觉网格脏数据与非连续节次误合并',
      items: [
        '修复坐标定位解析在缺失节次信息时把脏数据误解析成周一第 1 节的问题',
        '修复小爱/第三方课表把不连续节次（第 1、3、5 节）误合并成连续大块的问题'
      ]
    },
    {
      version: '1.56.11',
      date: '2026-12-23',
      title: '爱发电按钮换为品牌紫色与专属图标',
      items: [
        '「去爱发电支持」按钮改为爱发电品牌紫色，并配上与 GitHub 按钮对齐的专属线描图标'
      ]
    },
    {
      version: '1.56.10',
      date: '2026-12-23',
      title: '「支持作者」新增爱发电入口',
      items: [
        '「支持作者」卡片中新增「去爱发电支持（图穷匕见）」按钮，位于「反馈问题」上方',
        'GitHub README 挂上爱发电主页与商品链接'
      ]
    },
    {
      version: '1.56.9',
      date: '2026-12-23',
      title: '单节调时间默认顺延后续节次，并加固 FullCalendar 标题匹配',
      items: [
        '单节时间调整弹窗里的「同步顺延本时段后续节次」改为默认勾选，且只改结束时间也会自动带动本时段后续节次顺延',
        '加固 FullCalendar fc-title 类名边界匹配，避免被外层包装容器误匹配'
      ]
    },
    {
      version: '1.56.8',
      date: '2026-12-23',
      title: '完成计划表：备忘与提醒统一命名，移除个人页回到顶部按钮',
      items: [
        '课程详情卡片里的「作业 / 实验备忘」及「今日」页对应标题统一改为「备忘与提醒」',
        '移除「个人」页面里的「回到顶部」悬浮按钮，页面更清爽'
      ]
    },
    {
      version: '1.56.7',
      date: '2026-12-23',
      title: '修复服务大厅 FullCalendar 课表只抓到每天第一节课的问题',
      items: [
        '修复 FullCalendar 事件匹配正则：不再误匹配外层 fc-event-container 容器，完整导入全天上午 / 下午 / 晚上所有课程与作息时间'
      ]
    },
    {
      version: '1.56.6',
      date: '2026-12-23',
      title: '修复导入导出页从「备份与恢复」往回滑动手势易中断问题',
      items: [
        '修复导入导出页横向滑动手势：补齐视口与面板 touch-action: pan-y、方向锁、pointer capture 及手势取消兜底，从「备份与恢复」拖回「分享与导出」更顺滑'
      ]
    },
    {
      version: '1.56.5',
      date: '2026-12-23',
      title: '作息时间确认直接摊开，识别自动拆连堂且不再误吞午休',
      items: [
        '导入向导「确认上课时间」直接展开「上午 / 下午 / 晚上」开始时间、节数与时长设置，不再藏在折叠面板里',
        '改进节次时间识别：过滤异常时长噪声，遇到合并写的连堂时间（如 08:00–09:40）自动按 10 分钟课间拆成两节单节',
        '修复教务作息反推：默认单节时长改为 45 分钟，无锚点跨越午休/晚饭时不再硬推吃掉休息时间，时段切分优先按大空档判断'
      ]
    },
    {
      version: '1.56.4',
      date: '2026-12-23',
      title: '预埋本地情境感知引擎，回调导入向导下午/晚上默认上课时间',
      items: [
        '新增纯本地情境感知模块（剪贴板识别分享码/教务网址、通知关键词解析调课/停课/换教室/考试），默认全部关闭且暂不开放开关',
        '统一导入向导「按时段快速生成」与开课预设的下午/晚上默认开始时间为 13:30 / 19:00，与默认作息保持一致'
      ]
    },
    {
      version: '1.56.3',
      date: '2026-12-23',
      title: '细节打磨：课程抽屉顺滑下拉、缺勤上限可调与忽略周六日开关',
      items: [
        '课程详情更清爽：去掉右上角关闭叉号；缺勤计数紧跟课程名且去掉外圈，点击即可调整缺勤提醒上限',
        '快捷调整归位：「提前一周 / 推后一周 / 此后停课」移入「只改这一次」弹层，课程已过往周次也可使用',
        '顺滑抽屉动画与顶栏居中：课程详情新增跟手下拉与关闭动画；导入导出页顶栏选项文字微调垂直居中',
        '新增「忽略周六日」设置开关（默认关闭），可在「个人 → 外观与显示 → 显示星期」按需开启'
      ]
    },
    {
      version: '1.56.2',
      date: '2026-12-23',
      title: '修复版本检测被过期镜像截断导致检查不出更新',
      items: [
        '修复版本检测竞速漏洞：过期 CDN 镜像（@main/package.json）不再提前中断 GitHub / npmmirror / jsDelivr 数据接口，新增轻量 /releases/latest 优先源',
        '防止旧版本污染缓存：本地版本缓存只在新版本号不低于已缓存版本时才更新'
      ]
    },
    {
      version: '1.56.1',
      date: '2026-12-23',
      title: '精简课程详情卡片：融合快捷调整、一键标记缺勤与考试信息内置',
      items: [
        '课程详情更清爽：「提前一周 / 推后一周 / 此后停课」并入「临时调整」区并移除说明废话；底栏仅保留编辑 / 复制 / 删除',
        '一键缺勤标记：课程名右侧显示累计缺勤数，课程信息卡片右下角新增「缺勤 / 已缺勤」切换按钮，再点即可取消',
        '考试信息融入顶部课程栏：有考试安排时自动作为课程信息最后一栏显示，未设置时不再占位，保留「作业 / 实验备忘」'
      ]
    },
    {
      version: '1.56.0',
      date: '2026-12-23',
      title: '导入导出页支持左右滑动切换与主题色滑块标签',
      items: [
        '导入导出三页支持左右滑动无缝切换：顶部「导入课表 / 分享与导出 / 备份与恢复」滑块跟随手指同步移动',
        '点击顶部标签改为整体平滑滑动切换，选中态改用主题色实底白字，层次清晰一眼可辨'
      ]
    },
    {
      version: '1.55.3',
      date: '2026-12-23',
      title: '彻底移除底栏毛玻璃，拖动课程块精简为纯虚线落点框',
      items: [
        '彻底移除底部导航栏毛玻璃背景（backdrop-filter），改为纯色实底',
        '拖动课程块取消跟随的虚化课程块，只保留原位置轻淡提示与目标位置完整跨度虚线框'
      ]
    },
    {
      version: '1.55.2',
      date: '2026-12-23',
      title: '拖动跟手连续化、修复触感动画失效与精简导入卡片',
      items: [
        '拖动课程块保持抓手连续：按住课程块任意位置拖动都不会跳变到顶部或中心，目标落点预览也与课程块本身对齐',
        '修复点击触感动画：新增即时按压态（.is-pressed）解决安卓 WebView 内 :active 延迟/失效，补齐底栏与课程块涟漪并调到轻柔可见的透明度',
        '精简导入页：移除重复的「从主流课程表软件导入」独立卡片，统一保留在「智能识别课程表」卡片内自动分流'
      ]
    },
    {
      version: '1.55.1',
      date: '2026-12-23',
      title: '优化课程块拖动体验：保持原样虚化 + 完整跨度落点预览',
      items: [
        '拖动课程块保持原样：拖动时课程块不再放大变形、字体与颜色和原块完全一致，并保持半透明虚化便于看清下方格子',
        '完整跨度落点预览：拖动连堂课（如 2 节 / 3 节）时，目标位置直接按整块课程的实际节数高亮展示，松手后的落位一目了然'
      ]
    },
    {
      version: '1.55.0',
      date: '2026-12-23',
      title: '底栏与课名视觉回归清爽、个人页恢复搜索、新增主流课表软件导入',
      items: [
        '界面细节回调：底部导航恢复清爽实底（去除毛玻璃与选项周围深色块）、课程块课程名字恢复柔和原色、个人页顶部恢复设置搜索框',
        '主流课程表软件一键导入：导入页新增主流课表直导适配，直接识别 WakeUp（.wakeup_schedule）、拾光课程表、小爱课程表、超级 / 纯纯 / 嘎嘎课程表（.json）与通用日历（.ics）'
      ]
    },
    {
      version: '1.54.0',
      date: '2026-12-23',
      title: '教务导入接入 287 所高校开源专属抓取脚本 + 通用引擎自动兜底',
      items: [
        '开源高校专属抓取引擎：按 MIT 协议兼容 shiguang_warehouse 287 所高校专属抓取脚本（云端按需拉取、不增 APK 体积），可自动选学期并同步抓回课表、逐节作息与开学日期',
        '双保险自动兜底：无专属脚本、脚本拉取失败或执行异常时，自动无缝回落至内置通用教务解析引擎（强智/新正方/URP/青果/树维/金智/视觉坐标/手动点选）'
      ]
    },
    {
      version: '1.53.0',
      date: '2026-12-23',
      title: '高校教务直连库扩充至 428 所，选校优先展示直连学校',
      items: [
        '高校教务网址大幅扩充：整合开源社区高校适配库（shiguang_warehouse / WakeupSchedule），内置直连教务高校从 9 所暴增至 428 所（同步更新云端热更新规则 rules/schools.json）',
        '选校体验优化：「选择学校」弹窗按省份或搜索浏览时优先展示支持教务直连的高校，并显示当前已收录的直连学校数量'
      ]
    },
    {
      version: '1.52.0',
      date: '2026-12-23',
      title: '全局线性马达触感、微动效反馈与稳定性修复',
      items: [
        '线性马达分级触感：支持轻触 / 确认 / 重击 / 成功双震 / 警告震动 5 种波形，课程块点击、拖拽、开关与待办勾选都有细腻手感',
        '全局按压回弹与极淡柔光涟漪：按钮、卡片、课程块与开关新增弹簧按压回弹、果冻拉伸与极克制的落指柔光反馈，支持在「触感与开关」一键关闭',
        '修复稳定性问题：修复关闭自动静音或改课后旧静音闹钟未取消、复制课程共享考试/作业/考勤数据、未开弹窗提醒时自动静音不生效及考试时间解析边界'
      ]
    },
    {
      version: '1.51.0',
      date: '2026-12-23',
      title: '桌面小组件、考试倒计时、作业备忘、请假计数与双人空课对比',
      items: [
        '桌面小组件：Android 4×2 桌面小组件重新启用，实时展示今日课程与下一节倒计时',
        '上课自动静音：在「提醒与权限」开启后，上课自动切勿扰静音、下课自动恢复原状（Android）',
        '考试安排与倒计时：课程详情可记录考试日期、时间、考场与座位号，今日页展示考试倒计时并提前 1 小时提醒',
        '作业 / 实验备忘：课程详情新增待办清单，有未完成任务时课表块右上角显示小圆点，今日页可直接勾选完成',
        '请假 / 考勤计数：课程详情记录请假与缺勤次数，接近红线自动高亮提醒',
        '双人空课对比：拥有两张及以上课表时，在「我的课表」可一键对比两人同周共同空课时间'
      ]
    },
    {
      version: '1.50.0',
      date: '2026-12-23',
      items: [
        '教务浏览器防卡死与手动辅助：新增顶部实时加载进度条、11 秒慢加载校园网/VPN 提示与 HTTP/HTTPS 一键切换、修复 window.open 新窗口白屏、放行微信/企微/钉钉认证跳转、同域 SSL 记忆、清缓存重登，并支持「手动点选」页面课表区。',
        '教务识别与生态全面强化：支持 URP / 树维 / 青果 / 金智协议字段、视觉坐标定位法（Vue/React 现代课表）、JSON+DOM 交叉补全、AISchedule 兼容层、.ics 日历导入、一键本地脱敏样本与学校规则云端热更新。',
        '应用内更新支持后台下载与自动预下载：下载中可点「后台下载」退回课表并在通知栏查看进度/下完一键安装；Wi-Fi 下可自动静默预下载并复用同版本缓存安装包（设置可开关）。'
      ]
    },
    {
      version: '1.49.0',
      date: '2026-12-23',
      items: [
        '界面与原生手感全面精修：顶栏按页面做减法、周视图今日列头胶囊与正在上课柔和边框、周末无课自动 5 列铺满、底部导航轻毛玻璃与 4 图标弹性点击动画、课程详情抽屉支持跟手下拉关闭。',
        '设置页大幅瘦身：合并「外观与显示」「提醒与权限」，精简冗余功能开关与设置搜索框，移除周视图底部统计胶囊与残留时钟页，新增提醒权限状态徽标。',
        '支持从 WakeUp 课程表一键迁移（.wakeup_schedule），课表图升级为锁屏壁纸导出（自动避开顶部锁屏时间区），外观页新增莫兰迪等 4 套预设色盘与本地自定义字体（.ttf/.otf）。'
      ]
    },
    {
      version: '1.48.0',
      date: '2026-12-23',
      items: [
        '导入导出全面重构：顶部三段标签清晰分类「导入课表 / 分享与导出 / 备份与恢复」，移除顶部冗余统计胶囊，CSV 合并进智能识别卡片。',
        '识别反馈与预览确认统一弹窗化，无论滚动到哪都不会漏看；导入后设置精简为 2 步，支持「现在是第几周」直接反算开学日、常见作息一键模板、大课间生成、逐节修改顺延后续节次与重叠红标校验。',
        '移除全屏提醒功能（保留高优先级横幅通知与 5 分钟稍后提醒），并修复「此后停课」在今日页、单双周预告和整体平移中的 4 处边界问题。'
      ]
    },
    {
      version: '1.47.2',
      date: '2026-12-23',
      items: [
        '编辑课程体验优化：打开时不再自动弹键盘遮挡内容，重新编排为顶部预览 + 教师/地点并排 + 时间段前置，编辑更顺手。',
        '课程详情新增「此后停课」：从当前周起停掉后续课程，支持「虚化保留」（可随时恢复）或「直接删掉」；底部快捷栏升级为整齐胶囊按钮。'
      ]
    },
    {
      version: '1.47.1',
      date: '2026-12-23',
      items: [
        '上课通知更稳更准：有精确闹钟权限时优先走系统级闹钟通道（穿透深度休眠），权限恢复或校时/跨时区后自动重排。',
        '通知栏与全屏提醒新增「5 分钟后再提醒」，同节课通知自动合并防堆叠，全屏页 60 秒自动熄屏防耗电；修复提前 5 分钟连弹两条重复通知与早报连堂计数。',
        '导入页将文件识别与图片识别彻底合并为单张「智能识别课程表（文件 / 图片）」卡片。'
      ]
    },
    {
      version: '1.47.0',
      date: '2026-12-23',
      items: [
        '导入体验全面升级：PDF / Word / Excel / CSV / 图片 / 教务统一可编辑预览，自动标黄置顶时间冲突与待核对课程，支持点开微调星期、节次和周次。',
        '配置更省步：导入向导支持直接改开学日期（含快捷周一与非周一提醒）和「直接完成」，预览支持「覆盖当前课表」与撤销本次导入。',
        '教务登录页检测到课表后自动高亮提示一键导入，协议选项收进高级折叠，文件选区支持自动分流图片与文档。'
      ]
    },
    {
      version: '1.46.2',
      date: '2026-12-23',
      items: [
        '教务直连更稳：修复学校证书警告点「继续访问」无效、合并单元格导致星期错位、「实验」课程被误判成教室等问题，接口异常时自动回退解析页面。',
        '文件导入升级：支持 Word（.docx）表格课表、Excel 合并单元格与一格多课、单双周与单教师识别，以及 GBK 编码文本/CSV 自动解码。'
      ]
    },
    {
      version: '1.46.1',
      date: '2026-12-23',
      items: [
        '应用内更新新增多源加速（GitCode 国内源 + 多条镜像 + GitHub 兜底）与断点续传，慢速或断连自动切换线路，下载更稳更快。',
        '更新弹窗支持查看下载速度与当前线路、随时取消下载，失败时可一键改用浏览器下载。'
      ]
    },
    {
      version: '1.46.0',
      date: '2026-12-22',
      items: [
        '桌面版新增本机离线图片识别：不用配置 AI 也能识别课表截图（Windows / macOS / Linux 调用系统自带 OCR，不联网、不需要 Key）。',
        '图片识别更准：支持单字/英文星期表头、彩色跨节卡片与竖排节次时间，识别后可先改课名教室再写入新课表。',
        '修复深色主题刷新后被重置回樱花、单日调课/停课在今日状态与日历导出中不生效、网页端下课提醒忽略开关等问题。'
      ]
    },
    {
      version: '1.45.9',
      date: '2026-12-22',
      items: [
        '版本检测元数据发布改用 npm 可信发布（OIDC），不再依赖长期令牌，npmmirror 同步更稳定。'
      ]
    },
    {
      version: '1.45.8',
      date: '2026-12-22',
      items: [
        '版本检测再提速：新增 npm 淘宝镜像（npmmirror）、jsDelivr 数据接口等国内源，所有源同时请求、谁先返回有效结果用谁，最坏 6 秒出结果。',
        '所有源都失败时显示上次成功检测的版本与时间（发现新版本仍可直接更新），不再只剩一句「网络不可用」。'
      ]
    },
    {
      version: '1.45.7',
      date: '2026-12-22',
      items: [
        '安卓版新增离线图片识别：没配置 AI 也能直接识别课表截图（本机 ML Kit 中文 OCR，不联网、不需要 Key）；已配置 AI 的仍优先用 AI。',
        '其他平台未配置 AI 时仍按原引导配置；离线图片识别正在研发中。'
      ]
    },
    {
      version: '1.45.6',
      date: '2026-12-22',
      items: [
        '版本检测更稳：GitHub 接口连不上时依次尝试 jsDelivr 的国内镜像（fastly / gcore / testingcf / cdn），每个源单独限时，不再干等半分钟。',
        '版本检测失败会说明原因：网络不可用、检测超时或被限流，不再只显示笼统的「版本检测不可用」。'
      ]
    },
    {
      version: '1.45.5',
      date: '2026-12-22',
      items: [
        '服务大厅教务导入支持「我的课表」周视图页面：课名、老师、教室、周次、节次都能识别，导入后课程块正常显示地点。',
        '服务大厅课表页会从课程时间反推出学校的逐节作息（如 08:30–21:20、14 节），导入后直接按学校作息排课。'
      ]
    },
    {
      version: '1.45.4',
      date: '2026-12-22',
      items: [
        '教务导入不再丢地点：课程格里分开展示的课名/周次和老师/教室明细会合并解析，导入后课程块重新显示教室。',
        '课程格里的节次写法更全：像「[05-06-07]节」按 5–7 节计，「第十一十二节」按 11–12 节计。'
      ]
    },
    {
      version: '1.45.3',
      date: '2026-12-22',
      items: [
        '课程块虚化更清爽：只有明确单双周的课程会在非本周淡化显示（隔周的另一半），普通周次课程非本周直接隐藏。'
      ]
    },
    {
      version: '1.45.2',
      date: '2026-12-21',
      items: [
        '教务导入不再整体下移：识别课表左侧的「第一二节 / 第七八节 / 第九十节」等中文节次标签，按真实节次对齐，不再靠表格行号猜。',
        '课程格里写的节次优先：同一门课占多行时，按课表文字标注的节次计（如「第五至七节」按 3 节），不再被排版占几行误导。'
      ]
    },
    {
      version: '1.45.1',
      date: '2026-12-21',
      items: [
        '智能调整不再需要手动开关大课间：根据你填的每个时段起止时间、每节课时长和课间时长，自动判断有没有大课间、该留多长时间。',
        '导入识别更准：课程格里的节次以课表里写的信息为准（如「05-06(07)节」按 5–7 节计），不再被排版占几行误导。'
      ]
    },
    {
      version: '1.45.0',
      date: '2026-12-21',
      items: [
        '上手更快：空课表一键「导入课表」，新增 3 步上手引导；分享码升级为「完整克隆」，节次时间、开学日期、周数和外观一并带走，扫码或粘贴即可导入，不用再配置。',
        '导入更好用：选择学校新增「热门学校 · 可直接导入」快捷入口、搜索自动聚焦，教务登录默认电脑版；图片识别未配置 AI 时改为友好引导，不再硬拦。'
      ]
    },
    {
      version: '1.44.1',
      date: '2026-12-21',
      items: [
        '教务系统登录加固：内嵌浏览器打不开学校网站时显示「重新加载 / 用浏览器打开」，证书异常可「继续访问」，新增「电脑版」切换与 window.open 新窗口支持，老教务系统不再一直白屏。'
      ]
    },
    {
      version: '1.44.0',
      date: '2026-12-21',
      items: [
        '全屏提醒上线：提醒与通知新增「全屏提醒测试」，5 秒后弹出全屏「测试课程」并可直接关闭；真实上课提醒到点也会拉起全屏提醒页。',
        '导入后的智能调整新增大课间开关：上午每两节课视为一节大课，相邻两节大课之间自动插入可配置的大课间。',
        '我的课表每行末尾新增删除按钮，确认后才会删除对应课表。',
        '修复部分教务 PDF 课表识别（缺少中文字体映射、横向旋转页面）；同类课表可正确导入并带出节次时间。',
        '「选择开学日期」处新增说明：开学日期填开始上课那天，不是报到日。'
      ]
    },
    {
      version: '1.43.6',
      date: '2026-12-21',
      items: [
        '修复上课提醒收不到：去掉未获 vivo 准入的原子通知字段，通知改走与「测试通知」一致的标准通道；提醒设置新增「闹钟排程」诊断与「后台运行」引导。'
      ]
    },
    {
      version: '1.43.5',
      date: '2026-12-20',
      items: [
        '点课程改为底部卡片弹层：内容贴合不占满全屏，周次 / 节次时间 / 地点 / 教师与全部操作按钮都保留。'
      ]
    },
    {
      version: '1.43.4',
      date: '2026-12-20',
      items: [
        '锁屏通知也改为必须权限：启动强制引导里新增「锁屏通知」，按提示到系统通知管理勾选「锁屏通知」和「悬浮通知」后才能继续。'
      ]
    },
    {
      version: '1.43.3',
      date: '2026-12-20',
      items: [
        '设置 → 提醒与通知新增「锁屏通知」引导：一键跳到系统通知管理，按提示勾选「锁屏通知」和「悬浮通知」。'
      ]
    },
    {
      version: '1.43.2',
      date: '2026-12-20',
      items: [
        '精确闹钟改为必须开启：启动和提醒设置里都会强制引导去系统里允许「闹钟和提醒」，开齐后才能继续。'
      ]
    },
    {
      version: '1.43.1',
      date: '2026-12-20',
      items: [
        '修好 Android 14 及以上收不到上课提醒的问题（没有精确闹钟权限时自动改用可用的提醒方式），并在提醒设置里显示「精确闹钟」状态与开启入口。'
      ]
    },
    {
      version: '1.43.0',
      date: '2026-12-20',
      items: [
        '设置 → 提醒与通知新增「测试上课提醒」：点一下 5 秒后弹出「测试课程」的上课通知，不写进课表。'
      ]
    },
    {
      version: '1.42.0',
      date: '2026-12-20',
      items: [
        '导入课表一律新建课表并进入配置流程（命名、周数、智能调整或精细调整上课时间）；每个主题都有了配套的进入加载页。'
      ]
    },
    {
      version: '1.41.1',
      date: '2026-12-20',
      items: [
        '修复服务大厅课表导入：内嵌课表页的学校（如广州中医药大学）也能导入了。'
      ]
    },
    {
      version: '1.41.0',
      date: '2026-12-20',
      items: [
        '智能识别新增横向周课表解析，教务导出的 xls 也能识别。'
      ]
    },
    {
      version: '1.40.0',
      date: '2026-12-20',
      items: [
        '智能识别新增文本格式：支持 .pdf .docx .xlsx .xls .txt。'
      ]
    },
    {
      version: '1.39.0',
      date: '2026-12-20',
      items: [
        '导出新增 XLS 格式：Excel / WPS 直接打开，中文不乱码。'
      ]
    },
    {
      version: '1.38.0',
      date: '2026-12-20',
      items: [
        '学校目录扩充至全部本科院校（1400 余所），官网与教务地址持续补充。'
      ]
    },
    {
      version: '1.37.0',
      date: '2026-12-20',
      items: [
        '教务系统自动识别：选学校或填网址后自动判断教务系统类型。'
      ]
    },
    {
      version: '1.36.7',
      date: '2026-12-20',
      items: [
        '上课提醒改为精确闹钟：到点即响，不再延迟几分钟。'
      ]
    },
    {
      version: '1.36.6',
      date: '2026-12-20',
      items: [
        '统一更新公告：下载页面与 App 内更新说明保持一致。'
      ]
    },
    {
      version: '1.36.5',
      date: '2026-12-20',
      items: [
        '微调界面滑动灵敏度：手指拖动跟手比例上调，更接近原生手感。'
      ]
    },
    {
      version: '1.36.4',
      date: '2026-12-20',
      items: [
        '恢复系统数据备份：课表数据可随系统自动备份到云端。'
      ]
    },
    {
      version: '1.36.3',
      date: '2026-12-20',
      items: [
        '发布前安全加固：修复导出文件名路径穿越，关闭系统备份。'
      ]
    },
    {
      version: '1.36.2',
      date: '2026-12-19',
      items: [
        '修复安卓上点「反馈问题」打不开问卷的问题。'
      ]
    },
    {
      version: '1.36.1',
      date: '2026-12-19',
      items: [
        '反馈问卷已上线：点「反馈问题」直达问卷填写。'
      ]
    },
    {
      version: '1.36.0',
      date: '2026-12-19',
      items: [
        '新增「反馈问题」入口：一键复制诊断信息，跳转问卷填写（无需登录）。'
      ]
    },
    {
      version: '1.35.3',
      date: '2026-12-19',
      items: [
        '更新公告更精简了：每个版本只留一句更新说明。'
      ]
    },
    {
      version: '1.35.2',
      date: '2026-12-19',
      items: [
        '点按更跟手：按钮、课程块点完不再卡“悬浮”高亮，快速连点也不会误触放大。'
      ]
    },
    {
      version: '1.35.1',
      date: '2026-12-19',
      items: [
        '修好了选完背景图不生效、以及设背景图后云同步报“备份太大”的问题。'
      ]
    },
    {
      version: '1.35.0',
      date: '2026-12-19',
      items: [
        '课表能换背景图了，还能拖遮罩浓度让文字更清楚。'
      ]
    },
    {
      version: '1.34.4',
      date: '2026-12-19',
      items: [
        '修好了安卓返回键一按就退出、AI 连接失败、加时间段跳回顶部等问题，并补齐英文界面。'
      ]
    },
    {
      version: '1.34.3',
      date: '2026-12-19',
      items: [
        '界面和功能都没变，把 94 项界面自动检查接进了持续集成。'
      ]
    },
    {
      version: '1.34.2',
      date: '2026-12-19',
      items: [
        '版本检测更稳：网络慢会自动超时，接口连不上会用备用源。'
      ]
    },
    {
      version: '1.34.1',
      date: '2026-12-18',
      items: [
        '导入页更好认：选项带单选圆点，能点的地方更明显。'
      ]
    },
    {
      version: '1.34.0',
      date: '2026-12-18',
      items: [
        'AI 请求更稳，桌面版 AI 助手也能直接用了。'
      ]
    },
    {
      version: '1.33.3',
      date: '2026-12-18',
      items: [
        '隔多个版本没更新时，公告会把每个版本的更新都列出来。'
      ]
    },
    {
      version: '1.33.2',
      date: '2026-12-18',
      items: [
        '课表识别更稳，一格多门课、各种格式都能正确解析。'
      ]
    },
    {
      version: '1.33.1',
      date: '2026-12-18',
      items: [
        '修好暨南大学等教务系统识别失败，导入后自动带出开学日期和周数。'
      ]
    },
    {
      version: '1.33.0',
      date: '2026-12-18',
      items: [
        '教务导入新增金智、URP、青果、超星等系统，成功率更高。'
      ]
    },
    {
      version: '1.32.2',
      date: '2026-12-18',
      items: [
        '教务导入支持直接读取网页里的课表表格（如暨南大学）。'
      ]
    },
    {
      version: '1.32.1',
      date: '2026-12-18',
      items: [
        '教务导入失败时新增「导出抓取数据」，方便反馈排查。'
      ]
    },
    {
      version: '1.32.0',
      date: '2026-12-18',
      items: [
        '新增「选择学校」：一键选中并自动填好地址和协议。'
      ]
    },
    {
      version: '1.31.0',
      date: '2026-12-18',
      items: [
        '新增「服务大厅/CAS」教务导入，登录后自动抓取课表。'
      ]
    },
    {
      version: '1.30.0',
      date: '2026-12-18',
      items: [
        '新增「从教务系统导入」，首批支持强智、新正方。'
      ]
    },
    {
      version: '1.29.4',
      date: '2026-12-17',
      items: [
        '修好英文界面部分仍显示中文、以及课表图残留文字的问题。'
      ]
    },
    {
      version: '1.29.3',
      date: '2026-12-17',
      items: [
        '修好导出课表图颜色与错位、手机窄屏按钮重叠的问题。'
      ]
    },
    {
      version: '1.29.2',
      date: '2026-12-17',
      items: [
        '修好「跟随系统深色」在手机上不生效、英文节次单复数的问题。'
      ]
    },
    {
      version: '1.29.1',
      date: '2026-12-17',
      items: [
        '修好「一键开启」后日历弹窗被系统取消的问题。'
      ]
    },
    {
      version: '1.29.0',
      date: '2026-12-17',
      items: [
        '启动时自动检查通知和日历，更新后自动复查全部权限。'
      ]
    },
    {
      version: '1.28.0',
      date: '2026-12-17',
      items: [
        '点提醒通知直达今日页并高亮对应课程。'
      ]
    },
    {
      version: '1.27.0',
      date: '2026-12-17',
      items: [
        '新增每日早报、课表分享成图、跟随系统深色。'
      ]
    },
    {
      version: '1.26.1',
      date: '2026-12-17',
      items: [
        '修好今日页和时钟页倒计时滞后、补齐英文翻译。'
      ]
    },
    {
      version: '1.26.0',
      date: '2026-12-16',
      items: [
        '图片导入后可选节次时间，也能自定义。'
      ]
    },
    {
      version: '1.25.0',
      date: '2026-12-16',
      items: [
        '设置里可发测试通知，弹窗补上无障碍语义。'
      ]
    },
    {
      version: '1.24.3',
      date: '2026-12-16',
      items: [
        '已下载的更新关掉后仍可从设置里重新打开安装。'
      ]
    },
    {
      version: '1.24.2',
      date: '2026-12-16',
      items: [
        '补齐英文界面遗漏文案，修好备份导入多出空字段的问题。'
      ]
    },
    {
      version: '1.24.1',
      date: '2026-12-16',
      items: [
        '修好更新弹窗「更新内容」一条更新被拆成多条的问题。'
      ]
    },
    {
      version: '1.24.0',
      date: '2026-12-16',
      items: [
        '下载完更新直接跳到安装。'
      ]
    },
    {
      version: '1.23.0',
      date: '2026-12-15',
      items: [
        '下载更新时显示进度条和已下载大小。'
      ]
    },
    {
      version: '1.22.4',
      date: '2026-12-15',
      items: [
        '公告列表更紧凑，每条前一个圆点。'
      ]
    },
    {
      version: '1.22.3',
      date: '2026-12-15',
      items: [
        '日历权限被永久拒绝时自动跳到系统设置，天气定位也修好了。'
      ]
    },
    {
      version: '1.22.2',
      date: '2026-12-15',
      items: [
        '补齐英文界面的权限提示文案。'
      ]
    },
    {
      version: '1.22.1',
      date: '2026-12-15',
      items: [
        '修好通知权限显示错误、以及点了没反应的问题。'
      ]
    },
    {
      version: '1.22.0',
      date: '2026-12-10',
      items: [
        '新增「账号与同步」：课表加密备份到自己的服务器，换机可取回。'
      ]
    },
    {
      version: '1.21.2',
      date: '2026-12-10',
      items: [
        '连堂课只在第一节提醒一次，下课也只响一次。'
      ]
    },
    {
      version: '1.21.1',
      date: '2026-12-09',
      items: [
        '修好课程时间重叠或倒序，节数超出自动夹到最后一节。'
      ]
    },
    {
      version: '1.21.0',
      date: '2026-12-09',
      items: [
        '新增「课程时间」滚轮设置和课程表图片识别。'
      ]
    },
    {
      version: '1.20.1',
      date: '2026-12-09',
      items: [
        '入场页按语言直接显示，文字排版不再拥挤溢出。'
      ]
    },
    {
      version: '1.20.0',
      date: '2026-12-09',
      items: [
        '默认节次时间升级后自动应用，改过的课表原样保留。'
      ]
    },
    {
      version: '1.19.3',
      date: '2026-12-09',
      items: [
        '第 6 节课调整为 14:30 开始。'
      ]
    },
    {
      version: '1.19.2',
      date: '2026-12-09',
      items: [
        '下午第 5–9 节整体提前 30 分钟。'
      ]
    },
    {
      version: '1.19.1',
      date: '2026-12-09',
      items: [
        '修好应用内更新下载完卡住、无法继续安装的问题。'
      ]
    },
    {
      version: '1.19.0',
      date: '2026-12-09',
      items: [
        '修好 PDF 课表导入识别，新增 13 节默认课表和应用内更新。'
      ]
    },
    {
      version: '1.18.4',
      date: '2026-12-07',
      items: [
        '移除时钟页入口，界面更简洁。'
      ]
    },
  ];

  const ICON = {
    week: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><g class="tick-highlight"><rect x="5" y="12" width="14" height="5" rx="2.2" fill="currentColor" stroke="none" opacity="0"/></g></svg>',
    today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><g class="tick-rays"><path class="ray" d="M12 2.5v2"/><path class="ray" d="M12 19.5v2"/><path class="ray" d="M2.5 12h2"/><path class="ray" d="M19.5 12h2"/><path class="ray" d="M5.2 5.2l1.4 1.4"/><path class="ray" d="M17.4 17.4l1.4 1.4"/><path class="ray" d="M18.8 5.2l-1.4 1.4"/><path class="ray" d="M6.6 17.4l-1.4 1.4"/></g></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><g class="tick-hand"><path d="M12 7.5V12l3 2"/></g></svg>',
    transfer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g class="tick-arrow tick-arrow-a"><path d="M7 20V5M7 20l-3-3M7 20l3-3"/></g><g class="tick-arrow tick-arrow-b"><path d="M17 4v15M17 4l-3 3M17 4l3 3"/></g></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g class="tick-head"><circle cx="12" cy="8.2" r="3.2"/></g><path d="M5.6 19.2c.9-3.3 3.4-5.1 6.4-5.1s5.5 1.8 6.4 5.1"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 5.5L16 12l-6.5 6.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L20 8l-4-4L4 16v4z"/><path d="M14.5 5.5l4 4"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5H6a2 2 0 0 0-2 2v9"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M12 15l-4-4M12 15l4-4M5 19h14"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M12 5L8 9M12 5l4 4M5 19h14"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M12 4L8 8M12 4l4 4"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>',
    palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.7 1.8-1.6 0-1.3-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5h1.6c2 0 3.4-1.4 3.4-3.4A7.9 7.9 0 0 0 12 3.5z"/><circle cx="8" cy="9" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="9" r="1.1" fill="currentColor" stroke="none"/></svg>',
    ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.9L19 9.5l-5.2 1.6L12 16l-1.8-4.9L5 9.5l5.2-1.6L12 3z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"/><path d="M5.5 15l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5z"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2.6"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/><path d="M12 14.6v2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.8s6.2-5.2 6.2-10.3a6.2 6.2 0 1 0-12.4 0C5.8 15.6 12 20.8 12 20.8z"/><circle cx="12" cy="10.4" r="2.2"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 7h10M4 12h16M4 17h7"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.4"/><path d="M20 5v6h-6"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.5L12 16.4l-5 2.5.9-5.5-4-3.9 5.6-.8L12 3.6z"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h3v3h-3zM20 14h.01M14 20h.01M17 17h3v3h-3z"/></svg>',
    github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.72-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .96-.31 3.15 1.18.91-.25 1.89-.38 2.87-.38.98 0 1.96.13 2.87.38 2.19-1.49 3.15-1.18 3.15-1.18.62 1.59.23 2.76.11 3.05.73.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.4-5.25 5.68.41.35.77 1.05.77 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.21.67.8.56C20.71 21.39 23.5 17.08 23.5 12 23.5 5.65 18.35.5 12 .5z"/></svg>',
    afdian: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 6.6c1.5-.8 3.4-.3 4.8.7 1.4 1 3 1.1 4.6 1.1 3.2 0 5.6 2.1 5.6 4.7 0 2.7-2.4 4.8-5.5 4.8-3 0-5.4-1.8-5.4-4.2 0-1.8 1.1-3.3 2.8-3.9"/><path d="M5.2 6.6c1.1 1.2 2.4 1.6 3.7 1.5"/><path d="M18.6 16.2l2.1-.6"/><circle cx="13.2" cy="13.8" r=".7" fill="currentColor" stroke="none"/><circle cx="16.4" cy="13.2" r=".7" fill="currentColor" stroke="none"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>',
    reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14L3.5 9l5-5"/><path d="M3.5 9h10.5a6 6 0 0 1 0 12H9"/></svg>',
    feedback: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16v11h-8.5L6 21v-4.5H4z"/><path d="M12 9.5v3.5"/><path d="M12 15.5v.01"/></svg>'
  };

  /* 樱花标志（五瓣），与 App / PWA / iOS 图标一致，替代旧的海浪 logo */
  function sakuraMark() {
    const petal = 'M-1.4 -3.7 Q-27.4 -64.4 -45.2 -117.6 Q-51.4 -149.4 -37.2 -167.9 Q-19.5 -158.8 0 -142 Q19.5 -158.8 37.2 -167.9 Q51.4 -149.4 45.2 -117.6 Q27.4 -64.4 1.4 -3.7 Z';
    const petals = [0, 72, 144, 216, 288].map(r => '<path d="' + petal + '" transform="rotate(' + r + ')"/>').join('');
    return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><g transform="translate(12 12.1) scale(0.053)">' + petals + '</g></svg>';
  }

  /* 天气图标（stroke 风格，与主题一致） */
  const WEATHER_ICONS = {
    clear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/></svg>',
    partly: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="8" r="3"/><path d="M5.3 6V5M7.5 3.2V2.6M9.8 5.2H8.8"/><path d="M9 16.5a4 4 0 1 1 .6-7.9A5 5 0 0 1 19 11.5a3.2 3.2 0 0 1-1 6H9z"/></svg>',
    cloudy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18.5a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 11a4 4 0 0 1-1 7.5H7z"/></svg>',
    fog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 15h16M6 18h12M8 12h8"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 7.5a4 4 0 0 1-1 7.5H7z"/><path d="M8.5 17.5v2.5M12.5 17.5v2.5M16.5 17.5v2.5"/></svg>',
    snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 7.5a4 4 0 0 1-1 7.5H7z"/><path d="M9 18l.01 0M12.5 18l.01 0M16 18l.01 0"/></svg>',
    thunder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15a4.5 4.5 0 1 1 .8-8.9A5.5 5.5 0 0 1 18.6 7.5a4 4 0 0 1-1 7.5H7z"/><path d="M12.5 15.5l-2.2 3h2.6l-1.7 3"/></svg>'
  };

  /* Open-Meteo WMO 天气代码 → 图标 + 中文名 */
  function weatherMeta(code) {
    const c = Number(code);
    if (c === 0 || c === 1) return { icon: WEATHER_ICONS.clear, name: '晴' };
    if (c === 2) return { icon: WEATHER_ICONS.partly, name: '多云' };
    if (c === 3) return { icon: WEATHER_ICONS.cloudy, name: '阴' };
    if (c === 45 || c === 48) return { icon: WEATHER_ICONS.fog, name: '雾' };
    if (c >= 51 && c <= 57) return { icon: WEATHER_ICONS.rain, name: '毛毛雨' };
    if (c >= 61 && c <= 67) return { icon: WEATHER_ICONS.rain, name: '雨' };
    if (c >= 71 && c <= 77) return { icon: WEATHER_ICONS.snow, name: '雪' };
    if (c >= 80 && c <= 82) return { icon: WEATHER_ICONS.rain, name: '阵雨' };
    if (c >= 85 && c <= 86) return { icon: WEATHER_ICONS.snow, name: '阵雪' };
    if (c >= 95) return { icon: WEATHER_ICONS.thunder, name: '雷暴' };
    return { icon: WEATHER_ICONS.cloudy, name: '多云' };
  }

  /* ------------------------------- 工具函数 ------------------------------- */

  function fmtSize(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return Math.round(b) + ' B';
  }

  function fmtGap(min) {
    min = Math.max(0, Math.round(min));
    if (min < 60) return min + ' 分钟';
    const h = Math.floor(min / 60), m = min % 60;
    return h + ' 小时' + (m ? ' ' + pad2(m) + ' 分' : '');
  }
  function fmtCountdown(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60), s = total % 60;
    return pad2(m) + ':' + pad2(s);
  }
  function fmtMMDD(d) { return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()); }
  function fmtTime(mins) { return pad2(Math.floor(mins / 60)) + ':' + pad2(mins % 60); }
  function cnWeekday(d) { return '星期' + '一二三四五六日'[D.weekdayOf(d) - 1]; }

  /* 手机竖屏：课表按屏幕宽度铺满，不再横向拖动 */
  function isPhone() {
    return global.matchMedia
      ? global.matchMedia('(max-width: 760px)').matches
      : (global.innerWidth <= 760);
  }

  function currentWeek(sem) {
    const manual = Number(sem.weekOverride) || 0;
    if (manual > 0) return Math.max(1, Math.min(Number(sem.totalWeeks) || 18, manual));
    const w = D.weekOf(sem, new Date());
    return Math.max(1, Math.min(Number(sem.totalWeeks) || 18, w));
  }

  function nowLineRatio(sem, now) {
    const mins = D.nowMinutes(now);
    const secs = sem.sections;
    if (!secs || !secs.length) return 0;
    const first = D.hmToMin(secs[0].start), last = D.hmToMin(secs[secs.length - 1].end);
    if (mins <= first) return 0;
    if (mins >= last) return 1;
    for (let i = 0; i < secs.length; i++) {
      const s = D.hmToMin(secs[i].start), e = D.hmToMin(secs[i].end);
      if (mins >= s && mins <= e) return (i + (mins - s) / Math.max(1, e - s)) / secs.length;
      const nextStart = secs[i + 1] ? D.hmToMin(secs[i + 1].start) : e;
      if (mins > e && mins < nextStart) return (i + 1) / secs.length;
    }
    return 0;
  }

  /* 按当前界面语言翻译一条文本：英文界面才查英文词表，繁体走简转繁，简体原样返回 */
  function i18nText(s) {
    const I = global.SakuraI18n;
    if (!I) return s;
    const lang = I.currentLang ? I.currentLang() : 'zh';
    if (lang === 'en') return I.translate(s);
    if (lang === 'zh-TW' && I.toTraditional) return I.toTraditional(s);
    return s;
  }

  function download(filename, text, type) {
    if (window.electronSave && window.electronSave.saveFile) {
      window.electronSave.saveFile(filename, text);
      return;
    }
    if (window.SakuraNative && window.SakuraNative.available) {
      window.SakuraNative.saveFile(filename, type || 'text/plain', text);
      return;
    }
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  /* 打开外部链接：用 <a target="_blank"> 模拟点击。Android WebView 里 window.open 被
     setJavaScriptCanOpenWindowsAutomatically(false) 禁用，只有 <a> 的导航才会走
     shouldOverrideUrlLoading 交给系统浏览器；网页 / 桌面壳则新标签打开。 */
  function openLink(url) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* 教务系统协议选项：id + 展示名（与 edu.js 的 PROTOCOLS 对齐），胶囊按钮与自动识别共用 */
  const EDU_PROTO_OPTIONS = [
    ['qz', '强智教务'], ['zf_new', '新正方教务'], ['servicehall', '服务大厅/CAS'],
    ['wisedu', '金智'], ['urp', 'URP'], ['kingo', '青果'], ['chaoxing', '超星']
  ];
  function eduProtoLabel(proto) {
    const hit = EDU_PROTO_OPTIONS.find(p => p[0] === proto);
    return hit ? hit[1] : (proto || '');
  }

  /* ------------------------------- 主对象 ------------------------------- */

  const UI = {
    /* 当前版本号（测试与调试用） */
    version: APP_VERSION,
    state: {
      view: 'week',
      week: 1,
      modal: null,
      draft: null,
      search: '',
      settingsTab: 'look',
      settingsPage: null,
      setQuery: '',
      flashId: null,
      todayHighlight: null,
      weather: null,
      update: null,
      transfer: { tab: 'import', csv: '', code: '', pending: null, message: null, warn: false, imagePending: null, edu: null, eduUrl: '', eduProtocol: 'qz' },
      secDraft: null,
      secCustom: null,
      importFlow: null,
      schools: { q: '', province: '' },
    },

    /* 生命周期 */
    boot() {
      window.addEventListener('sakura:corrupt', () => this.toast('检测到本地数据损坏，已保留原数据副本并重建。', true));
      window.addEventListener('sakura:save-error', () => this.toast('保存失败，可能是存储空间不足，请及时导出备份。', true));
      window.addEventListener('sakura:quota', ev => this.warnQuota(ev && ev.detail));
      S.init();
      if (S.hydrate) S.hydrate().then(restored => { if (restored) this.render(true); });
      if (global.SakuraSecret) {
        global.SakuraSecret.load().then(() => {
          /* 迁移旧版本的明文 Key（如果还留在 settings.ai 里）到安全存储，并清除明文 */
          const legacy = S.settings.ai && S.settings.ai.apiKey;
          if (legacy) {
            global.SakuraSecret.setKey(legacy).then(() => {
              const ai = Object.assign({}, S.settings.ai || {});
              delete ai.apiKey;
              S.updateSettings({ ai });
              this.render(true);
            });
          } else {
            this.render(true);
          }
        });
      }
      const sem = S.activeSchedule();
      this.state.week = currentWeek(sem);
      if (global.SakuraI18n) global.SakuraI18n.setLang();
      this.applyTheme(S.settings.theme);
      this.applyMotion();
      this.applyCustomFont();
      /* 跟随系统深色：系统切换深浅色时立刻换主题 */
      if (global.matchMedia && !this._themeMqBound) {
        this._themeMqBound = true;
        const mq = global.matchMedia('(prefers-color-scheme: dark)');
        const onScheme = () => {
          if (!(S.settings && S.settings.themeFollow)) return;
          this.applyTheme(S.settings.theme);
      this.applyMotion();
      this.applyCustomFont();
          this.render(true);
        };
        if (mq.addEventListener) mq.addEventListener('change', onScheme);
        else if (mq.addListener) mq.addListener(onScheme);
      }
      this.render();
      this.bind();
      /* 桌面端（Electron）异步探测本机离线 OCR 可用性，就绪后缓存状态 */
      if (global.electronOcr && typeof global.electronOcr.available === 'function') {
        Promise.resolve(global.electronOcr.available()).then(ok => {
          this.state.desktopOcr = !!ok;
          if (ok && this.state.view === 'transfer') this.render(true);
        }).catch(() => { this.state.desktopOcr = false; });
      }
      /* 点通知冷启动：取走原生留下的「打开今日页」请求（没有就返回 null） */
      if (global.SakuraNative && global.SakuraNative.available && global.SakuraNative.consumeOpenRequest) {
        try {
          const req = global.SakuraNative.consumeOpenRequest();
          if (req) this.openTodayFromNotification(req);
        } catch (e) { /* 取不到就按默认首页 */ }
      }
      this.tick();
      this.showPermissions();
      this.loadWeather();
      /* 启动时自动检测更新与异步热更新学校规则 */
      this.checkVersion(true);
      if (global.SakuraSchools && typeof global.SakuraSchools.syncRemoteRules === 'function') {
        global.SakuraSchools.syncRemoteRules().catch(() => {});
      }
    },

    /* 外观跟随系统：系统是深色时用「深色」主题（设置里选的主题当作浅色时的选择） */
    effectiveTheme(theme) {
      const t = THEMES.some(x => x.id === theme) ? theme : 'sakura';
      if (!(S.settings && S.settings.themeFollow)) return t;
      let dark = false;
      const nat = window.SakuraNative && window.SakuraNative.available;
      if (nat) {
        /* Android WebView 的 prefers-color-scheme 不一定会跟系统切，原生直接读 uiMode 最可靠 */
        try {
          const st = window.SakuraNative.status();
          if (st && typeof st.night === 'boolean') dark = st.night;
          else if (global.matchMedia) dark = global.matchMedia('(prefers-color-scheme: dark)').matches;
        } catch (e) {
          if (global.matchMedia) dark = global.matchMedia('(prefers-color-scheme: dark)').matches;
        }
      } else if (global.matchMedia) {
        dark = global.matchMedia('(prefers-color-scheme: dark)').matches;
      }
      return dark ? 'night' : t;
    },

    applyTheme(theme) {
      const stored = THEMES.some(t => t.id === theme) ? theme : 'sakura';
      const eff = this.effectiveTheme(stored);
      document.documentElement.setAttribute('data-theme', eff);
      const meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', META_COLOR[eff] || META_COLOR.sakura);
      /* 手机状态栏 / 底部导航条跟着主题一起换，别留一条别的颜色 */
      const bg = META_COLOR[eff] || META_COLOR.sakura;
      applyThemeBoost(document.documentElement, eff, Number((S.settings && S.settings.themeBoost) != null ? S.settings.themeBoost : 50));
      if (global.AndroidSakura && global.AndroidSakura.setBars) {
        try { global.AndroidSakura.setBars(bg, eff !== 'night'); } catch (e) { /* 网页版忽略 */ }
      }
    },

    /* 选图用的 input 挂在 body 上，不放在设置页里：从系统选图返回时 sakura:resume 会重绘 #app，
       若 input 在 #app 里会被替换成新元素，选图结果的 change 事件就落在已移除的旧元素上（选了图没反应）。 */
    ensureBgInput() {
      let f = document.getElementById('bg-file');
      if (!f) {
        f = document.createElement('input');
        f.type = 'file';
        f.id = 'bg-file';
        f.accept = 'image/*';
        f.hidden = true;
        f.setAttribute('aria-hidden', 'true');
        document.body.appendChild(f);
      }
      return f;
    },

    /* 课表背景图：选择 → canvas 压到 ≤1024px 的 JPEG → 存 settings.bgImage（只在本机） */
    compressBg(file) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onerror = () => reject(new Error('read'));
        fr.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('decode'));
          img.onload = () => {
            const MAX = 1024;
            const scale = Math.min(1, MAX / Math.max(img.width || 1, img.height || 1));
            const w = Math.max(1, Math.round((img.width || 1) * scale));
            const h = Math.max(1, Math.round((img.height || 1) * scale));
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = h;
            const ctx = cv.getContext('2d');
            if (!ctx) { reject(new Error('canvas')); return; }
            ctx.drawImage(img, 0, 0, w, h);
            let out = cv.toDataURL('image/jpeg', 0.72);
            if (out.length > 620000) out = cv.toDataURL('image/jpeg', 0.5);
            resolve(out);
          };
          img.src = String(fr.result || '');
        };
        fr.readAsDataURL(file);
      });
    },

    async setBgFromFile(file) {
      if (!file) return false;
      if (!/^image\//.test(file.type || '')) { this.toast('请选择图片文件（JPG / PNG）', true); return false; }
      if (file.size > 12 * 1024 * 1024) { this.toast('图片超过 12MB，换一张小一点的', true); return false; }
      let data = '';
      try { data = await this.compressBg(file); }
      catch (e) { this.toast('这张图片读不出来，换一张试试', true); return false; }
      if (!data || data.length > 700000) { this.toast('图片处理失败，换一张试试', true); return false; }
      S.updateSettings({ bgImage: data });
      this.render(true);
      this.toast('背景图设好了');
      return true;
    },

    /* 动态反馈总开关：控制按压回弹、极淡柔光涟漪与微动效 */
    motionOn() {
      if (S.settings && S.settings.motionEffects === false) return false;
      if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      return true;
    },

    applyMotion() {
      const on = !(S.settings && S.settings.motionEffects === false);
      document.documentElement.dataset.motion = on ? 'on' : 'off';
    },

    /* 极淡落指柔光涟漪（弱到刚好可感知落点，不抢视觉） */
    spawnRipple(el, ev) {
      if (!el || !this.motionOn()) return;
      if (el.disabled || el.classList.contains('is-dragging')) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const old = el.querySelector('.sakura-ripple');
      if (old) old.remove();
      const sp = document.createElement('span');
      sp.className = 'sakura-ripple';
      const size = Math.max(rect.width, rect.height) * 1.45;
      const x = (ev && typeof ev.clientX === 'number' ? ev.clientX - rect.left : rect.width / 2) - size / 2;
      const y = (ev && typeof ev.clientY === 'number' ? ev.clientY - rect.top : rect.height / 2) - size / 2;
      sp.style.width = size + 'px';
      sp.style.height = size + 'px';
      sp.style.left = x + 'px';
      sp.style.top = y + 'px';
      el.appendChild(sp);
      setTimeout(() => { if (sp.parentNode) sp.remove(); }, 340);
    },

    /* 输入框校验轻抖动提示 */
    shakeEl(el) {
      if (!el || !this.motionOn()) return;
      el.classList.remove('is-shake');
      void el.offsetWidth;
      el.classList.add('is-shake');
      setTimeout(() => el.classList.remove('is-shake'), 400);
    },

    /* 按键震动：原生线性马达分级波形优先，网页版退回 Vibration API */
    hapticsOn() {
      return !!(S.settings && S.settings.haptics === true);
    },

    tapFeedback(kind) {
      if (!this.hapticsOn()) return;
      const k = typeof kind === 'string'
        ? kind
        : (kind >= 3 ? 'heavy' : (kind <= 1 ? 'tick' : 'click'));
      const isSemantic = k === 'success' || k === 'error';
      const now = Date.now();
      if (!isSemantic && now - (this._lastTap || 0) < 42) return;
      this._lastTap = now;
      const strength = Number(S.settings.hapticsLevel) || 2;
      if (global.AndroidSakura && global.AndroidSakura.hapticKind) {
        try { global.AndroidSakura.hapticKind(k, strength); return; } catch (e) { /* 回退 */ }
      } else if (global.AndroidSakura && global.AndroidSakura.tapLevel) {
        try { global.AndroidSakura.tapLevel(strength); return; } catch (e) { /* 回退 */ }
      } else if (global.AndroidSakura && global.AndroidSakura.tap) {
        try { global.AndroidSakura.tap(); return; } catch (e) { /* 回退 */ }
      }
      if (navigator.vibrate) {
        const pat = k === 'success' ? [8, 38, 12]
          : k === 'error' ? [15, 36, 18]
          : k === 'heavy' ? (strength >= 3 ? 16 : 12)
          : k === 'tick' ? (strength <= 1 ? 4 : 6)
          : (strength >= 3 ? 13 : strength <= 1 ? 6 : 9);
        try { navigator.vibrate(pat); } catch (e) { /* 没有就算了 */ }
      }
    },

    /* 按当前课表的「主色 / 跟随 / 饱和度」重算一门课的颜色 */
    paintColor(raw, style) {
      const hex = safeColor(raw);
      const st = style || ((S.activeSchedule() || {}).style || {});
      const base = st.colorHue == null ? null : Number(st.colorHue);
      const follow = Math.max(0, Math.min(100, Number(st.colorFollow) || 0)) / 100;
      const sat = st.colorSat == null ? 100 : Number(st.colorSat);
      if (sat === 100 && (base == null || !follow)) return hex;
      let [h0, s0, l0] = toHsl(hex);
      let h = h0;
      if (base != null && follow > 0) {
        const diff = ((base - h0 + 540) % 360) - 180;
        h = (h0 + diff * follow + 360) % 360;
      }
      const k = sat / 100;
      const s2 = Math.max(6, Math.min(100, s0 * k));
      /* 色度到 100% 就封顶，越往后越用“提亮”表达更鲜明，而不是压暗 */
      let l2 = l0;
      if (k > 1) l2 = Math.min(88, l0 + (100 - l0) * Math.min(0.40, (k - 1) * 0.34));
      return toHex(h, s2, l2);
    },

    /* 拖动色盘时的即时重绘：只改每个课程块的 --c，不重建整页 */
    repaintBlocks(huePatch) {
      const sem = S.activeSchedule();
      if (!sem) return;
      const style = huePatch ? Object.assign({}, sem.style, huePatch) : sem.style;
      $$('.board .block').forEach(el => {
        const raw = el.getAttribute('data-c');
        if (raw) el.style.setProperty('--c', this.paintColor(raw, style));
      });
    },

    previewStyle(key, raw) {
      const board = $('.board');
      if (!board) return;
      const v = Number(raw);
      if (key === 'colorSat' || key === 'colorFollow') {
        this.repaintBlocks({ [key]: v });
        return;
      }
      const map = {
        itemHeight: [['--row-h', v + 'px']],
        radius: [['--block-radius', v + 'px']],
        itemAlpha: [['--block-alpha', v / 100]],
        itemTextSize: [['--block-text', v + 'px']],
        headerTextSize: [['--head-text', v + 'px']],
        otherWeekAlpha: [['--other-alpha', v / 100]],
        blockFill: [
          ['--fill', v + '%'],
          ['--fill-low', (v * 0.75).toFixed(1) + '%'],
          ['--fill-ring', (v * 0.76).toFixed(1) + '%'],
          ['--fill-ring2', (v * 1.05).toFixed(1) + '%'],
          ['--fill-hatch', (v * 0.29).toFixed(1) + '%']
        ]
      };
      if (map[key]) map[key].forEach(pair => board.style.setProperty(pair[0], pair[1]));
      if (key === 'blankArea') {
        const sc = board.closest('.board-scroll');
        if (sc) sc.style.paddingBottom = v + 'px';
      }
    },

    toast(msg, warn) {
      const root = $('#toast-root');
      const el = document.createElement('div');
      el.className = 'toast' + (warn ? ' is-warn' : '');
      el.textContent = i18nText(msg);
      root.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'opacity .3s, transform .3s';
        el.style.opacity = '0';
        el.style.transform = 'translateY(6px)';
        setTimeout(() => el.remove(), 320);
      }, 2600);
    },

    toastUndo(msg, onUndo) {
      const root = $('#toast-root');
      const el = document.createElement('div');
      el.className = 'toast has-action';
      const txt = document.createElement('span');
      txt.textContent = i18nText(msg);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = i18nText('撤销');
      let done = false;
      const close = () => {
        if (done) return;
        done = true;
        el.style.transition = 'opacity .25s, transform .25s';
        el.style.opacity = '0';
        el.style.transform = 'translateY(6px)';
        setTimeout(() => el.remove(), 260);
      };
      btn.addEventListener('click', () => {
        if (done) return;
        try { if (typeof onUndo === 'function') onUndo(); } catch (e) { /* 忽略 */ }
        close();
      });
      el.appendChild(txt);
      el.appendChild(btn);
      root.appendChild(el);
      setTimeout(close, 3600);
    },

    /* 存储接近上限时的分级提示：每个等级只弹一次，避免反复打扰 */
    warnQuota(d) {
      const level = (d && d.level) || 'warn';
      const kb = Math.round(((d && d.usageBytes) || 0) / 1024);
      const key = 'quota:' + level;
      this._quotaShown = this._quotaShown || {};
      if (this._quotaShown[key]) return;
      this._quotaShown[key] = true;
      if (level === 'critical') {
        this.toast('数据较大（约 ' + kb + ' KB），本地存储接近上限，请立即导出备份。', true);
      } else {
        this.toast('数据约 ' + kb + ' KB，建议导出备份以防存储写满。');
      }
    },

    /* ----------------------------- 渲染入口 ----------------------------- */

    feat(key) {
      const f = S.settings.features || {};
      return f[key] !== false;
    },

    render(keepScroll) {
      const y = window.scrollY;
      const sem = S.activeSchedule();
      if (['today', 'clock', 'transfer'].includes(this.state.view) && !this.feat(this.state.view)) {
        this.state.view = 'week';
      }
      document.documentElement.classList.toggle('no-anim', !this.feat('animations'));
      /* 手机课表页固定一屏，禁止整页滚动（空课表/其它页照常滚） */
      const weekLock = this.state.view === 'week' && isPhone() && S.coursesOf(sem.id).length > 0;
      document.documentElement.classList.toggle('week-lock', weekLock);
      const aiFab = (this.state.view === 'week' && this.feat('ai') && global.SakuraAI && global.SakuraAI.configured())
        ? '<button class="ai-fab" data-act="open-ai" aria-label="AI 助手">' + ICON.ai + '</button>'
        : '';
      const backtop = this.state.view === 'settings'
        ? ''
        : '<button class="backtop" data-act="backtop" aria-label="回到顶部">' + ICON.up + '</button>';
      /* 视图切换（课表/今日/时钟等）给主容器加轻量淡入，缓解整页重建的闪烁感 */
      const viewChanged = this._lastView !== undefined && this._lastView !== this.state.view;
      this._lastView = this.state.view;
      $('#app').innerHTML = '<div class="app' + (viewChanged ? ' is-view-switch' : '') + '">' + this.sidebar(sem) + this.main(sem) + '</div>' + this.tabbar() + aiFab + backtop;
      if (keepScroll) window.scrollTo(0, y);
      if (this.state.flashId) {
        const el = $('.block[data-id="' + this.state.flashId + '"]');
        if (el) {
          el.classList.add('is-flash');
          setTimeout(() => el.classList.remove('is-flash'), 1600);
        }
        this.state.flashId = null;
      }
      if (global.SakuraI18n) global.SakuraI18n.apply($('#app'));
      if (this.state.view === 'transfer') this.pruneTransfer();
      if (this.state.view === 'settings' && !this.state.settingsPage) this.checkVersion();
    },

    pruneTransfer() {
      const grid = $('.tool-grid');
      if (!grid) return;
      ['share', 'backup'].forEach(key => {
        if (!this.feat(key)) {
          const el = grid.querySelector('[data-feature-card="' + key + '"]');
          if (el) el.remove();
        }
      });
      if (!this.feat('csv')) {
        grid.querySelectorAll('[data-feature-csv]').forEach(el => el.remove());
      }
      const exp = grid.querySelector('[data-feature-card="export"]');
      if (exp) {
        ['csv', 'ics', 'backup'].forEach(key => {
          if (!this.feat(key)) {
            const b = exp.querySelector('[data-feature-btn="' + key + '"]');
            if (b) b.remove();
          }
        });
        /* XLS 与 CSV 同为 Excel 导出，跟随 csv 功能开关 */
        if (!this.feat('csv')) {
          const xb = exp.querySelector('[data-feature-btn="xls"]');
          if (xb) xb.remove();
        }
        if (!exp.querySelector('[data-feature-btn]')) exp.remove();
      }
      if (!grid.children.length) {
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>导入导出都关掉了</b>' +
          '<span>去 个人 → 功能 里重新打开。</span></div>';
      }
      if (global.SakuraI18n) global.SakuraI18n.apply(grid);
    },

    renderView() {
      this.render(true);
    },

    /* 切周后无缝归位：只替换课表区，保留 sidebar/tabbar 与 transform 连续性，避免整页闪烁。
       board-track 的三个 pane 已经重算为 [新周-1, 新周, 新周+1] 并归位到 -100%，而 -100% 显示的
       内容与平移后视口里显示的内容一致，因此替换瞬间视觉无缝。 */
    settleWeekBoard() {
      const sem = S.activeSchedule();
      if (this.state.view !== 'week') { this.render(true); return; }
      const page = $('.week-page');
      const tmp = document.createElement('div');
      tmp.innerHTML = this.weekView(sem);
      const fresh = tmp.querySelector('.week-page');
      if (!page || !fresh) { this.render(true); return; }
      page.replaceWith(fresh);
      /* 同步顶部周导航（第几周 / 日期 / 箭头禁用态），否则切周后周数不会变化 */
      const slot = $('#topbar-slot');
      if (slot) slot.innerHTML = this.topbarLeft(sem);
      if (global.SakuraI18n) global.SakuraI18n.apply($('#app'));
    },

    /* ----------------------------- 侧边栏 ----------------------------- */

    sidebar(sem) {
      const settings = S.settings;
      const week = currentWeek(sem);
      const total = Number(sem.totalWeeks) || 18;
      const pct = Math.round(D.semesterProgress(sem, new Date()) * 100);
      const courses = S.coursesOf(sem.id);
      const leftWeeks = Math.max(0, total - week);
      const next = this.nextInfo(sem, courses);

      const navDefs = [
        ['week', '课表', ICON.week],
        ['today', '今日', ICON.today],
        ['clock', '时钟', ICON.clock],
        ['transfer', '导入导出', ICON.transfer],
        ['settings', '个人', ICON.user]
      ];
      const items = navDefs
        .filter(([id]) => id === 'week' || id === 'settings' || this.feat(id))
        .map(([id, label, icon]) =>
          '<button class="nav-item' + (this.state.view === id ? ' is-active' : '') + '" data-act="nav" data-view="' + id + '">' +
          icon + '<span>' + label + '</span></button>'
        ).join('');

      const scheds = S.schedules.map(s => {
        const n = S.coursesOf(s.id).length;
        const firstCourse = S.coursesOf(s.id)[0];
        return '<button class="sched-item' + (s.id === sem.id ? ' is-active' : '') + '" data-act="switch-schedule" data-id="' + s.id + '">' +
          '<i class="dot" style="--c:' + (firstCourse ? this.paintColor(firstCourse.color) : 'var(--accent)') + '"></i>' +
          '<span data-no-i18n>' + esc(s.name) + '</span>' +
          '<em>' + n + '</em>' +
          '</button>';
      }).join('');

      const curWeek = currentWeek(sem);
      const wb = D.weekOccurrences(sem, courses, curWeek, S.overridesOf(sem.id), { includeAll: false }).list;
      const perDay = Array.from({ length: 7 }, (_, i) => wb.filter(b => b.day === i + 1));
      const maxDay = Math.max(1, ...perDay.map(d => d.length));
      const todayDow = D.weekdayOf(new Date());
      const weekCount = wb.reduce((n, b) => n + Math.max(1, b.session.end - b.session.start + 1), 0);
      const dayOrder = D.reorderDays(1, 7, Number((sem && sem.style && sem.style.weekStart) || 1));
      const glance = dayOrder.map(d => {
        const i = d - 1;
        return '<div class="gd' + (d === todayDow ? ' is-today' : '') + '" title="' + D.WEEKDAYS[i] + ' ' + perDay[i].length + ' 段课">' +
          '<b style="height:' + (4 + Math.round(perDay[i].length / maxDay * 36)) + 'px"></b>' +
          '<span>' + D.WEEKDAYS_SHORT[i] + '</span></div>';
      }).join('');

      return '<aside class="sidebar">' +
        '<div class="brand"><div class="brand-mark">' + sakuraMark() + '</div>' +
        '<div><div class="brand-name">樱花课程表</div><div class="brand-sub">SAKURA SCHEDULE</div></div></div>' +
        '<nav class="nav">' + items + '</nav>' +
        (this.feat('sidebarProgress') ? '<div class="sem-card">' +
          '<div class="sem-top"><span class="sem-name" data-no-i18n>' + esc(sem.name) + '</span><span class="sem-week">第 ' + week + ' 周</span></div>' +
          '<div class="sem-bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="sem-foot"><span>共 ' + total + ' 周</span><span>' + (leftWeeks > 0 ? '还剩 ' + leftWeeks + ' 周' : '学期已结束') + '</span></div>' +
        '</div>' : '') +
        '<div class="side-head">我的课表<button data-act="open-schedules" title="课表管理" aria-label="课表管理">+</button></div>' +
        '<div class="sched-list">' + scheds + '</div>' +
        (this.feat('sidebarGlance') ? '<div class="glance"><div class="glance-head"><span>本周节奏</span><span>' + weekCount + ' 节</span></div>' +
          '<div class="glance-days">' + glance + '</div></div>' : '') +
        (this.feat('sidebarNext') ? '<div class="next-card">' +
          '<div class="next-label"><i class="live-dot"></i>' + next.label + '</div>' +
          '<div class="next-time">' + next.time + '</div>' +
          '<div class="next-name" data-no-i18n>' + esc(next.name) + '</div>' +
          '<div class="next-meta">' + esc(next.meta) + '</div>' +
        '</div>' : '') +
        '<div class="side-foot">本地保存 · 无账号 · 无广告</div>' +
        '</aside>';
    },

    nextInfo(sem, courses) {
      const now = new Date();
      const overrides = S.overridesOf(sem.id);
      const today = D.dayOccurrences(sem, courses, now, overrides).list;
      const st = D.stateFromList(today, now, D.weekOf(sem, now), sem.totalWeeks);
      if (st.kind === 'class') {
        return {
          label: '正在上', time: st.current.end,
          name: st.current.course.name,
          meta: (st.current.location || '') + (st.current.location ? ' · ' : '') + '还有 ' + st.minutesLeft + ' 分钟'
        };
      }
      if (st.kind === 'before') {
        return {
          label: '接下来', time: st.next.start,
          name: st.next.course.name,
          meta: (st.next.location || '') + (st.next.location ? ' · ' : '') + fmtGap(st.minutesToNext) + '后'
        };
      }
      if (st.kind === 'done') {
        const nextDay = this.tomorrowInfo(sem, courses);
        return { label: '今天收工', time: st.list[st.list.length - 1].end, name: '今天的课上完了', meta: nextDay };
      }
      const nextDay = this.tomorrowInfo(sem, courses);
      return { label: '今天', time: '—', name: st.kind === 'weekend' ? '周末没有课' : '今天没有课', meta: nextDay };
    },

    tomorrowInfo(sem, courses) {
      const tomorrow = D.addDays(new Date(), 1);
      const list = D.dayOccurrences(sem, courses, tomorrow, S.overridesOf(sem.id)).list;
      if (!list.length) return '明天也没有课，好好休息';
      const sections = list.reduce((n, x) => n + Math.max(1, Math.round(x.posEnd - x.posStart)), 0);
      return '明天 ' + sections + ' 节 · 第一节 ' + list[0].start;
    },

    /* 把当前周视图画成一张 PNG（分享给同学用）；不依赖第三方库。
       配色与排版对齐 App 里的无边界课表：浅色卡片 + 柔和色块 + 墨色文字。 */
    renderWeekCanvas(semOrOpts) {
      const opts = (semOrOpts && !semOrOpts.sections && typeof semOrOpts === 'object') ? semOrOpts : {};
      const sem = (semOrOpts && semOrOpts.sections) ? semOrOpts : S.activeSchedule();
      const style = sem.style || {};
      const courses = S.coursesOf(sem.id);
      const totalWeeks = Math.max(1, Number(sem.totalWeeks) || 18);
      const week = Math.max(1, Math.min(totalWeeks, Number(this.state.week) || 1));
      const dates = D.weekDates(sem, week);
      const sections = (sem.sections && sem.sections.length) ? sem.sections : D.DEFAULT_SECTIONS;
      const secFrom = Math.max(1, Math.min(sections.length, Number(style.sectionFrom) || 1));
      const secTo = Math.max(secFrom, Math.min(sections.length, Number(style.sectionTo) || sections.length));
      const offset = secFrom - 1;
      const rows = secTo - offset;
      const dayFrom = Math.max(1, Math.min(7, Number(style.dayFrom) || 1));
      let dayTo = opts.showWeekend === true ? 7 : (opts.showWeekend === false ? 5 : Math.max(dayFrom, Math.min(7, Number(style.dayTo) || 7)));
      if (opts.showWeekend == null && !!style.autoHideWeekend && dayFrom === 1 && dayTo === 7 && courses.length > 0) {
        const hasWeekend = courses.some(c => (c.sessions || []).some(s => Number(s.day) >= 6));
        if (!hasWeekend) dayTo = 5;
      }
      const days = D.reorderDays(dayFrom, dayTo, Number(style.weekStart) || 1);
      const occ = D.weekOccurrences(sem, courses, week, S.overridesOf(sem.id), { includeAll: false });
      const tr = i18nText;

      const themeId = this.effectiveTheme(S.settings.theme);
      const night = themeId === 'night';
      /* 和界面同一套主题色（tokens.css）：底色 / 卡片 / 墨色 / 强调色 */
      const TONES = {
        dusk: { bg: '#F7F0E6', card: '#FDF9F2', ink: '#2B211A', accent: '#A45E3F' },
        sakura: { bg: '#FBE9F2', card: '#FFF4F9', ink: '#3A2530', accent: '#E15A95' },
        light: { bg: '#FFFFFF', card: '#FFFFFF', ink: '#1C1C1E', accent: '#6C7A8D' },
        night: { bg: '#0E1418', card: '#182228', ink: '#E4ECF1', accent: '#4FA8DC' }
      };
      const tone = TONES[themeId] || TONES.sakura;
      const mix = (a, b, t) => {
        const A = rgbOf(safeColor(a)), B = rgbOf(safeColor(b));
        const k = Math.max(0, Math.min(1, t));
        return '#' + A.map((v, i) => pad2(Math.round(v + (B[i] - v) * k).toString(16))).join('');
      };
      const inkA = a => {
        const c = rgbOf(tone.ink);
        return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
      };
      const ink = tone.ink;
      const sub = mix(tone.card, tone.ink, 0.55);
      const faint = mix(tone.card, tone.ink, 0.34);

      const isWall = opts.mode === 'wallpaper';
      const showRail = opts.showTimeRail !== false;
      const W = 1080, pad = 48, timeColW = showRail ? 86 : 0;
      const wallTopReserve = isWall ? 460 : 0;
      const cardX = 36, cardW = W - cardX * 2, innerPad = 24;
      const contentX = cardX + innerPad;
      const contentW = cardW - innerPad * 2;
      const dayW = Math.floor((contentW - timeColW) / Math.max(1, days.length));
      const cardTop = (isWall ? wallTopReserve + 96 : 156), headH = 86, gridTop = cardTop + headH;
      const gridX = contentX + timeColW;
      const gridRight = gridX + dayW * days.length;
      const targetWallH = 2340;
      const rowH = isWall ? Math.max(66, Math.min(110, Math.floor((targetWallH - gridTop - 120) / Math.max(1, rows)))) : 94;
      const cardBottom = gridTop + rows * rowH + 18;
      const H = isWall ? Math.max(targetWallH, cardBottom + 96) : (cardBottom + 64);
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      const FONT = '"SakuraCustomFont", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, "Segoe UI", sans-serif';
      const font = (px, w) => (w || 500) + ' ' + px + 'px ' + FONT;

      g.fillStyle = tone.bg; g.fillRect(0, 0, W, H);
      if (opts.bgImgEl) {
        const iw = opts.bgImgEl.naturalWidth || opts.bgImgEl.width || 1;
        const ih = opts.bgImgEl.naturalHeight || opts.bgImgEl.height || 1;
        const sc = Math.max(W / iw, H / ih);
        const dw = iw * sc, dh = ih * sc;
        g.save();
        g.drawImage(opts.bgImgEl, (W - dw) / 2, (H - dh) / 2, dw, dh);
        const dimPct = Math.max(0, Math.min(85, Number(S.settings.bgDim != null ? S.settings.bgDim : 62))) / 100;
        g.fillStyle = night ? ('rgba(14,20,24,' + dimPct + ')') : ('rgba(255,255,255,' + dimPct + ')');
        g.fillRect(0, 0, W, H);
        g.restore();
      }

      const roundRect = (x, y, w, h, r) => {
        const rr = Math.max(0, Math.min(r, w / 2, h / 2));
        g.beginPath();
        g.moveTo(x + rr, y);
        g.arcTo(x + w, y, x + w, y + h, rr);
        g.arcTo(x + w, y + h, x, y + h, rr);
        g.arcTo(x, y + h, x, y, rr);
        g.arcTo(x, y, x + w, y, rr);
        g.closePath();
      };
      const ellipsize = (text, maxW) => {
        const s = String(text || '');
        if (g.measureText(s).width <= maxW) return s;
        const chars = Array.from(s);
        while (chars.length && g.measureText(chars.join('') + '…').width > maxW) chars.pop();
        return chars.join('') + '…';
      };
      /* 按宽度折行：中文按字折，英文按单词折；超出 maxLines 的最后一行加省略号 */
      const wrapLines = (text, maxW, maxLines) => {
        const s = String(text || '').replace(/\s+/g, ' ').trim();
        if (!s || maxLines < 1) return [];
        const tokens = s.match(/[A-Za-z0-9_\-+.#@%]+|\s+|[^\sA-Za-z0-9_\-+.#@%]/g) || [];
        const lines = [];
        let line = '';
        let truncated = false;
        for (let i = 0; i < tokens.length; i++) {
          const tk = tokens[i];
          if (/^\s+$/.test(tk)) {
            if (!line) continue;
            if (g.measureText(line + ' ').width > maxW) {
              lines.push(line.replace(/\s+$/, '')); line = '';
              if (lines.length >= maxLines) {
                truncated = tokens.slice(i + 1).some(t => !/^\s+$/.test(t));
                break;
              }
            } else {
              line += ' ';
            }
            continue;
          }
          if (g.measureText(tk).width > maxW) {
            for (const ch of Array.from(tk)) {
              if (line && g.measureText(line + ch).width > maxW) {
                lines.push(line.replace(/\s+$/, '')); line = '';
                if (lines.length >= maxLines) { truncated = true; break; }
              }
              line += ch;
            }
            if (truncated) break;
            continue;
          }
          if (line && g.measureText(line + tk).width > maxW) {
            lines.push(line.replace(/\s+$/, '')); line = '';
            if (lines.length >= maxLines) { truncated = true; break; }
          }
          line += tk;
        }
        if (line.trim()) {
          if (lines.length < maxLines) lines.push(line.replace(/\s+$/, ''));
          else truncated = true;
        }
        if (!lines.length) return [];
        if (truncated) {
          let last = lines[lines.length - 1];
          while (last && g.measureText(last + '…').width > maxW) last = Array.from(last).slice(0, -1).join('');
          lines[lines.length - 1] = last + '…';
        }
        return lines;
      };
      /* 纯中文课名折行后如果最后一行只剩一个字，按行数均分（如 3/3/3 而不是 4/4/1） */
      const wrapName = (text, maxW, maxLines) => {
        const lines = wrapLines(text, maxW, maxLines);
        if (lines.length < 2) return lines;
        const s = String(text || '').trim();
        if (/\s/.test(s)) return lines;
        const chars = Array.from(s);
        if (chars.some(ch => ch.codePointAt(0) < 0x2E80)) return lines;
        if (lines.join('') !== s) return lines;   /* 已被截断，保留省略号结果 */
        const per = Math.ceil(chars.length / lines.length);
        const cand = [];
        for (let i = 0; i < chars.length; i += per) cand.push(chars.slice(i, i + per).join(''));
        if (cand.length > maxLines || cand.some(ln => g.measureText(ln).width > maxW)) return lines;
        return cand;
      };

      /* ---- 头部：课表名 / 周次日期 / 右上角品牌 ---- */
      const now = new Date();
      const headY = cardTop - 72;
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      let titlePx = 40;
      const titleText = String(sem.name || tr('课程表'));
      const titleMaxW = W - pad * 2 - 200;
      g.font = font(titlePx, 700);
      while (titlePx > 24 && g.measureText(titleText).width > titleMaxW) {
        titlePx -= 2; g.font = font(titlePx, 700);
      }
      g.fillStyle = ink;
      g.fillText(ellipsize(titleText, titleMaxW), pad, headY);
      g.fillStyle = sub; g.font = font(22, 500);
      g.fillText(tr('第 ' + week + ' 周') + ' · ' + D.fmtMD(dates[days[0] - 1]) + ' — ' + D.fmtMD(dates[days[days.length - 1] - 1]), pad, headY + 42);
      g.textAlign = 'right';
      g.font = font(20, 500);
      g.fillText(tr('樱花课程表'), W - pad, headY);
      g.textAlign = 'left';

      /* ---- 圆角卡片：和 App 里的课表底板一致 ---- */
      g.save();
      g.shadowColor = night ? 'rgba(0,0,0,.42)' : 'rgba(58,37,48,.10)';
      g.shadowBlur = 34; g.shadowOffsetY = 10;
      roundRect(cardX, cardTop, cardW, cardBottom - cardTop, 30);
      g.fillStyle = tone.card; g.fill();
      g.restore();

      /* ---- 星期与日期 ---- */
      const todayKey = D.ymd(now);
      days.forEach((d, i) => {
        const cx = gridX + i * dayW + dayW / 2;
        const dt = dates[d - 1];
        const isToday = !!dt && D.ymd(dt) === todayKey;
        g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.fillStyle = isToday ? tone.accent : ink; g.font = font(20, 600);
        g.fillText(tr(D.WEEKDAYS[d - 1] || ''), cx, cardTop + 40);
        g.fillStyle = isToday ? tone.accent : sub; g.font = font(15, 500);
        g.fillText(D.fmtMD(dt), cx, cardTop + 64);
      });
      g.textAlign = 'left';

      /* ---- 节次时间列（数字 + 起止时间，不依赖语言） ---- */
      if (showRail) {
        g.textAlign = 'right'; g.textBaseline = 'alphabetic';
        g.fillStyle = sub; g.font = font(13, 500);
        g.fillText(tr('节次'), contentX + timeColW - 14, cardTop + 40);
        g.textAlign = 'left';
        for (let i = 0; i < rows; i++) {
          const sec = sections[offset + i];
          const y = gridTop + i * rowH;
          const railX = contentX + timeColW - 14;
          g.textAlign = 'right'; g.textBaseline = 'alphabetic';
          g.fillStyle = ink; g.font = font(18, 700);
          g.fillText(String(offset + i + 1), railX, y + 34);
          g.fillStyle = sub; g.font = font(13, 500);
          g.fillText(sec.start || '', railX, y + 55);
          g.fillText(sec.end || '', railX, y + 74);
        }
        g.textAlign = 'left';
      }

      /* ---- 很淡的网格线：只用来对齐节次和星期，不抢课程块 ---- */
      g.strokeStyle = inkA(0.055); g.lineWidth = 1.5;
      for (let r = 0; r <= rows; r++) {
        const y = gridTop + r * rowH;
        g.beginPath(); g.moveTo(gridX, y); g.lineTo(gridRight, y); g.stroke();
      }
      g.strokeStyle = inkA(0.038);
      for (let c = 0; c <= days.length; c++) {
        const x = gridX + c * dayW;
        g.beginPath(); g.moveTo(x, gridTop); g.lineTo(x, gridTop + rows * rowH); g.stroke();
      }

      /* ---- 课程块：柔和浅色填充（与界面同一套浓度/不透明度设置）+ 墨色文字 ---- */
      const fill = Math.max(8, Math.min(92, style.blockFill == null ? 55 : Number(style.blockFill)));
      const alpha = Math.max(0, Math.min(100, style.itemAlpha == null ? 88 : Number(style.itemAlpha))) / 100;
      const kTop = (fill / 100) * alpha, kLow = (fill * 0.75 / 100) * alpha, kRing = (fill * 0.76 / 100) * alpha;
      const namePx = 20, nameLH = 27, metaPx = 14, metaLH = 20, bPadX = 11, bPadY = 11, bGap = 5;

      occ.list.forEach(b => {
        if (alpha <= 0) return;
        const col = days.indexOf(b.day);
        if (col < 0) return;
        const a = Math.max(b.posStart, offset), z = Math.min(b.posEnd, offset + rows);
        if (z <= a) return;
        const x = gridX + col * dayW + 5;
        const y = gridTop + (a - offset) * rowH + 4;
        const w = dayW - 10;
        const h = (z - a) * rowH - 8;
        const raw = /^#[0-9a-fA-F]{6}$/.test(b.course.color || '') ? b.course.color : '#7A8B99';
        const paint = this.paintColor(raw, style);
        const cf = night ? mix(paint, '#E2EDEF', 0.64) : paint;
        const bgTop = mix(tone.card, cf, kTop), bgLow = mix(tone.card, cf, kLow), ring = mix(tone.card, cf, kRing);
        const grad = g.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, bgTop); grad.addColorStop(1, bgLow);
        roundRect(x, y, w, h, 16); g.fillStyle = grad; g.fill();
        roundRect(x + 1, y + 1, w - 2, h - 2, 15); g.lineWidth = 1.5; g.strokeStyle = ring; g.stroke();

        const customInk = !night && /^#[0-9a-fA-F]{6}$/.test(style.courseTextColor || '')
          ? style.courseTextColor : (!night && style.courseTextCompose ? contrastInk(paint) : '');
        const nameInk = customInk || ink;
        const metaInk = mix(tone.card, nameInk, 0.68);

        /* 地点 / 老师：与界面一致，按开关取舍 */
        const loc = b.location || b.course.location || '';
        const teacher = b.teacher || b.course.teacher || '';
        const parts = [];
        if (style.showLocation !== false && loc) parts.push((style.showRoomPrefix ? '@' : '') + loc);
        if (style.showTeacher !== false && teacher) parts.push(teacher);
        const metaText = parts.join(' · ');

        const innerW = w - bPadX * 2;
        const innerH = h - bPadY * 2;

        g.save();
        roundRect(x, y, w, h, 16); g.clip();
        g.globalAlpha = alpha;
        g.textBaseline = 'top'; g.textAlign = 'left';

        /* 先把底部的地点/老师量出来，再决定课名能占几行，避免两行课名和地点叠字 */
        let metaLines = [];
        if (metaText) {
          g.font = font(metaPx, 500);
          const metaMax = Math.max(0, Math.min(2, Math.floor((innerH - nameLH - bGap) / metaLH)));
          if (metaMax > 0) metaLines = wrapLines(metaText, innerW, metaMax);
        }
        const nameReserve = metaLines.length ? metaLines.length * metaLH + bGap : 0;
        const nameMax = Math.max(1, Math.min(3, Math.floor((innerH - nameReserve) / nameLH)));
        g.font = font(namePx, 600);
        g.fillStyle = nameInk;
        const nameLines = wrapName(String(b.course.name || ''), innerW, nameMax);
        nameLines.forEach((ln, i) => g.fillText(ln, x + bPadX, y + bPadY + i * nameLH));

        if (metaLines.length) {
          g.font = font(metaPx, 500);
          g.fillStyle = metaInk;
          const metaTop = y + h - bPadY - metaLines.length * metaLH;
          metaLines.forEach((ln, i) => g.fillText(ln, x + bPadX, metaTop + i * metaLH));
        }
        g.restore();
      });

      /* ---- 页脚 ---- */
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      g.fillStyle = faint; g.font = font(16, 500);
      g.fillText(tr('樱花课程表') + ' · ' + now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()), pad, H - 26);
      return cv;
    },

    shareWeekImage() {
      const sem = S.activeSchedule();
      const hasWeekend = S.coursesOf(sem.id).some(c => (c.sessions || []).some(s => Number(s.day) >= 6));
      this.state.exportImg = {
        mode: 'wallpaper',
        showTimeRail: true,
        showWeekend: hasWeekend,
        useBg: !!S.settings.bgImage,
        dataUrl: ''
      };
      this.state.modal = { type: 'export-image' };
      this.refreshExportImagePreview();
    },

    refreshExportImagePreview() {
      const ex = this.state.exportImg;
      if (!ex) return;
      const draw = bgImgEl => {
        try {
          const cv = this.renderWeekCanvas({
            mode: ex.mode,
            showTimeRail: ex.showTimeRail,
            showWeekend: ex.showWeekend,
            bgImgEl: bgImgEl || null
          });
          ex.dataUrl = cv.toDataURL('image/png');
        } catch (e) { ex.dataUrl = ''; }
        if (this.state.modal && this.state.modal.type === 'export-image') this.renderModal();
      };
      if (ex.useBg && S.settings.bgImage) {
        const im = new Image();
        im.onload = () => draw(im);
        im.onerror = () => draw(null);
        im.src = S.settings.bgImage;
      } else {
        draw(null);
      }
    },

    exportImageModal() {
      const ex = this.state.exportImg || { mode: 'wallpaper', showTimeRail: true, showWeekend: false, useBg: false, dataUrl: '' };
      const tab = (m, label) => '<button type="button" class="' + (ex.mode === m ? 'is-active' : '') + '" data-act="exp-img-mode" data-mode="' + m + '">' + i18nText(label) + '</button>';
      return this.overlayWrap(
        '<div class="modal import-prev-modal">' +
          '<div class="modal-head"><div><h2>' + i18nText('导出课表图 / 锁屏壁纸') + '</h2><p>' + i18nText('锁屏壁纸自动留出顶部时钟区，直接设为手机锁屏也不挡字') + '</p></div>' +
          '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button></div>' +
          '<div class="modal-body">' +
            '<div class="seg">' + tab('wallpaper', '锁屏壁纸 (9:19.5)') + tab('standard', '标准课表图') + '</div>' +
            '<div class="exp-img-opts">' +
              '<label><input type="checkbox" data-exp-opt="showTimeRail"' + (ex.showTimeRail ? ' checked' : '') + '> <span>' + i18nText('显示时间轴') + '</span></label>' +
              '<label><input type="checkbox" data-exp-opt="showWeekend"' + (ex.showWeekend ? ' checked' : '') + '> <span>' + i18nText('包含周末') + '</span></label>' +
              (S.settings.bgImage ? '<label><input type="checkbox" data-exp-opt="useBg"' + (ex.useBg ? ' checked' : '') + '> <span>' + i18nText('使用背景图') + '</span></label>' : '') +
            '</div>' +
            '<div class="exp-img-preview">' + (ex.dataUrl ? '<img src="' + ex.dataUrl + '" alt="preview">' : '<span>' + i18nText('正在生成预览…') + '</span>') + '</div>' +
          '</div>' +
          '<div class="modal-foot">' +
            '<button class="btn btn-ghost" data-act="close">' + i18nText('取消') + '</button>' +
            '<button class="btn btn-primary" data-act="export-image-save"' + (ex.dataUrl ? '' : ' disabled') + '>' + ICON.download + ' ' + i18nText('保存图片') + '</button>' +
          '</div>' +
        '</div>'
      );
    },

    saveExportImage() {
      const ex = this.state.exportImg;
      const dataUrl = ex && ex.dataUrl;
      if (!dataUrl) { this.toast('生成图片失败', true); return; }
      const filename = '樱花课程表-' + (ex.mode === 'wallpaper' ? '锁屏壁纸-' : '') + '第' + this.state.week + '周.png';
      const nat = window.SakuraNative;
      if (nat && nat.available && nat.saveImage) { nat.saveImage(filename, dataUrl); this.closeModal(); return; }
      try {
        const bin = atob(dataUrl.split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([arr], { type: 'image/png' }));
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        this.closeModal();
        this.toast('课表图片已保存');
      } catch (e) { this.toast('生成图片失败', true); }
    },

    /* 加载/应用本地自定义字体 (.ttf / .otf) */
    applyCustomFont() {
      try {
        const raw = localStorage.getItem(CUSTOM_FONT_KEY);
        if (!raw) { document.documentElement.style.removeProperty('--font-ui'); return; }
        if (typeof FontFace !== 'undefined' && document.fonts) {
          const ff = new FontFace('SakuraCustomFont', 'url(' + raw + ')');
          ff.load().then(loaded => {
            document.fonts.add(loaded);
            document.documentElement.style.setProperty('--font-ui', '"SakuraCustomFont", system-ui, -apple-system, sans-serif');
          }).catch(() => {});
        }
      } catch (e) { /* ignore */ }
    },

    setCustomFontFromFile(file) {
      if (!file) return;
      if (file.size > 6 * 1024 * 1024) { this.toast('字体文件过大（建议 6 MB 以内）', true); return; }
      const rd = new FileReader();
      rd.onload = () => {
        try {
          localStorage.setItem(CUSTOM_FONT_KEY, String(rd.result || ''));
          S.updateSettings({ customFontName: file.name });
          this.applyCustomFont();
          this.render(true);
          this.toast('已应用自定义字体：' + file.name);
        } catch (e) { this.toast('字体文件超出本地存储空间', true); }
      };
      rd.readAsDataURL(file);
    },

    /* 填网址时实时识别教务系统：局部更新协议胶囊高亮与提示，不整页重绘（避免输入框失焦） */
    applyEduDetect(rawUrl) {
      const Edu = global.SakuraEdu;
      if (!Edu) return;
      const proto = Edu.detectProtocol(String(rawUrl || '').trim());
      const btns = document.querySelectorAll('.edu-proto-btn');
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        const on = b.dataset.protocol === proto;
        b.classList.toggle('is-on', on);
        if (on) b.setAttribute('aria-pressed', 'true');
        else b.removeAttribute('aria-pressed');
      }
      const note = document.getElementById('edu-detect-note');
      if (note) {
        if (proto) {
          note.textContent = i18nText('已识别为') + '：' + i18nText(eduProtoLabel(proto));
          note.classList.add('is-ok');
          note.classList.remove('is-warn');
        } else {
          note.textContent = '';
          note.classList.remove('is-ok', 'is-warn');
        }
      }
      if (proto) this.state.transfer.eduProtocol = proto;
    },

    /* 教务系统导入：内嵌学校官方登录页 → 原生请求桥带 Cookie 读课表 → 预填到 imagePending 让用户确认 */
    async eduStartImport() {
      const t = this.state.transfer;
      const Edu = global.SakuraEdu;
      const nat = global.SakuraNative;
      const input = document.querySelector('[data-tr="eduUrl"]');
      const last = S.settings.eduLast || {};
      const rawUrl = String((input && input.value) || t.eduUrl || last.url || '').trim();
      if (!Edu || !nat || !nat.eduAvailable || !nat.eduAvailable()) {
        this.toast('教务系统导入目前只在安卓 App 里可用', true);
        return;
      }
      if (!rawUrl) { this.toast('先填教务系统地址', true); return; }
      const picked = t.eduProtocol || last.protocol || 'qz';
      const protocol = Edu.detectProtocol(rawUrl) || picked;
      const norm = Edu.normalizeEduUrl(protocol, rawUrl);
      if (!norm) { this.toast('教务系统地址格式不对，检查一下', true); return; }
      t.eduUrl = rawUrl;
      t.eduProtocol = protocol;
      t.imagePending = null;
      t.edu = { protocol: protocol, step: 'login', message: '' };
      this.render(true);
      const isHall = protocol !== 'qz' && protocol !== 'zf_new';
      /* 按规则优先匹配开源社区专属脚本（云端按需拉取，拉不到或执行失败自动走内置通用引擎兜底） */
      let adapterPath = t.eduAdapter || '';
      if (!adapterPath && global.SakuraSchools) {
        try {
          const host = new URL(norm.loginUrl).hostname.toLowerCase();
          const hit = global.SakuraSchools.hot().find(s => {
            if (!s.edu || !s.edu.adapter || !s.edu.url) return false;
            try { return new URL(s.edu.url).hostname.toLowerCase() === host; } catch (e) { return false; }
          });
          if (hit) adapterPath = hit.edu.adapter;
        } catch (e) { /* 忽略 URL 解析异常 */ }
      }
      let adapterScript = '';
      if (adapterPath && Edu.fetchShiguangAdapterScript) {
        try { adapterScript = (await Edu.fetchShiguangAdapterScript(adapterPath)) || ''; } catch (e) { adapterScript = ''; }
      }
      let loginRes = null;
      /* 所有协议都开启页面与接口抓取：专属脚本失败或未命中时自动回退通用引擎解析 */
      try { loginRes = await nat.eduLogin(norm.loginUrl, { capture: true, adapterScript: adapterScript }); } catch (e) { loginRes = null; }
      if (!loginRes || !loginRes.ok) {
        t.edu = { protocol: protocol, step: 'error', message: '已取消教务登录' };
        this.render(true);
        return;
      }
      const captured = (loginRes && loginRes.captured) || [];
      const html = (loginRes && loginRes.html) || '';
      const visualGrid = (loginRes && loginRes.visualGrid) || [];
      const shiguangData = (loginRes && loginRes.shiguang) || null;
      t.edu = { protocol: protocol, step: 'fetching', message: '', captured: captured, html: html };
      this.render(true);
      try {
        let result = null;
        if (shiguangData && Edu.parseShiguangResult) {
          try {
            const sgRes = Edu.parseShiguangResult(shiguangData, S.activeSchedule().totalWeeks || 20);
            if (sgRes && sgRes.courses && sgRes.courses.length) result = sgRes;
          } catch (e) { /* 专属脚本结果异常，静默回落通用引擎 */ }
        }
        if (result) {
          /* 已由开源专属脚本成功解析，跳过通用兜底 */
        } else if (isHall) {
          result = await Edu.fetchServiceHallTimetable({ captured: captured, html: html, visualGrid: visualGrid });
        } else {
          let primaryErr = null;
          try {
            result = await Edu.fetchTimetable(protocol, norm.base, req => nat.eduRequest(req));
          } catch (e) {
            primaryErr = e;
          }
          if ((!result || !result.courses || !result.courses.length) && (captured.length || html.length > 50)) {
            let rescued = null;
            if (protocol === 'qz' && html.length > 50) {
              const qp = Edu.parseQiangzhiTimetable(html);
              if (qp && qp.courses && qp.courses.length) {
                qp.meta = Object.assign({ protocol: 'qz', source: 'html' }, qp.meta || {});
                rescued = qp;
              }
            }
            if (!rescued) {
              try {
                const hp = await Edu.fetchServiceHallTimetable({ captured: captured, html: html, visualGrid: visualGrid });
                if (hp && hp.courses && hp.courses.length) rescued = hp;
              } catch (e2) { /* 忽略兜底失败，保留主错误 */ }
            }
            if (rescued) result = rescued;
            else if (primaryErr) throw primaryErr;
          } else if (primaryErr) {
            throw primaryErr;
          }
        }
        if (!result || !result.courses || !result.courses.length) {
          const warn = (result && result.warnings && result.warnings[0]) || '没读到课程，可能这学期没有课或教务系统页面改版了';
          t.edu = { protocol: protocol, step: 'error', message: warn, captured: captured, html: html };
          this.render(true);
          this.openImportFeedback(warn, { title: '教务导入未读到课表' });
          return;
        }
        S.updateSettings({ eduLast: { protocol: protocol, url: rawUrl } });
        t.edu = { protocol: protocol, step: 'done', message: '' };
        t.imagePending = {
          source: 'edu',
          protocol: protocol,
          courses: result.courses,
          sections: result.sections || null,
          term: result.term || null,
          warnings: result.warnings || [],
          sectionsChoice: result.sections && result.sections.length ? 'image' : 'current',
          meta: result.meta || {}
        };
        this.render(true);
        this.openImportPreview();
        const srcLabel = result.meta && result.meta.source === 'html'
          ? (result.meta.via === 'calendar' ? '课表页面' : '网页表格')
          : (result.meta && result.meta.sourceUrl ? '教务接口' : '');
        const srcNote = srcLabel ? '（来源：' + srcLabel + '）' : '';
        this.toast((result.sections && result.sections.length
          ? '读取到 ' + result.courses.length + ' 门课和逐节作息'
          : '读取到 ' + result.courses.length + ' 门课') + srcNote);
      } catch (e) {
        const msg = (e && e.message) || '读取课表失败';
        t.edu = { protocol: protocol, step: 'error', message: msg, captured: (t.edu && t.edu.captured) || [], html: (t.edu && t.edu.html) || '' };
        this.render(true);
        this.openImportFeedback(msg, { title: '教务导入失败' });
      }
    },

    /* ----------------------------- 顶栏 ----------------------------- */

    main(sem) {
      const v = this.state.view;
      let actions = '';
      if (v === 'week') {
        actions =
          '<button class="icon-btn" data-act="menu-export" aria-label="分享与导出">' + ICON.share + '</button>' +
          '<button class="icon-btn mobile-only" data-act="menu-schedules" aria-label="切换课表">' + ICON.list + '</button>' +
          (this.feat('themeToggle') ? '<button class="icon-btn" data-act="cycle-theme" aria-label="切换主题">' + ICON.palette + '</button>' : '') +
          (this.feat('addCourse') ? '<button class="icon-btn" data-act="menu-add" aria-label="添加课程">' + ICON.plus + '</button>' : '');
      } else if (v === 'today') {
        actions = '<button class="icon-btn mobile-only" data-act="menu-schedules" aria-label="切换课表">' + ICON.list + '</button>';
      }
      return '<div class="main">' +
        '<header class="topbar"><div id="topbar-slot">' + this.topbarLeft(sem) + '</div>' +
        '<div class="topbar-spacer"></div>' +
        '<div class="top-actions">' + actions + '</div></header>' +
        '<main class="view" id="view">' + this.viewBody(sem) + '</main>' +
        '</div>';
    },

    topbarLeft(sem) {
      const week = this.state.week;
      if (this.state.view === 'week') {
        const style = sem.style || {};
        const wf = Math.max(1, Math.min(sem.totalWeeks, Number(style.weekFrom) || 1));
        const wt = Math.max(wf, Math.min(sem.totalWeeks, Number(style.weekTo) || sem.totalWeeks));
        const realCur = currentWeek(sem);
        const cur = Math.max(wf, Math.min(wt, realCur));
        const df = Math.max(1, Math.min(7, Number(style.dayFrom) || 1));
        const dt = Math.max(df, Math.min(7, Number(style.dayTo) || 7));
        const dates = D.weekDates(sem, week);
        const showToday = week !== cur && realCur >= wf && realCur <= wt;
        return '<div class="weeknav' + (showToday ? ' has-today' : '') + '">' +
          '<button class="arrow" data-act="week-prev" aria-label="上一周"' + (week <= wf ? ' disabled' : '') + '>' + ICON.left + '</button>' +
          '<button class="weeknav-center" data-act="week-pick" title="选择周次"><b>第 ' + week + ' 周</b><i>' + fmtMMDD(dates[df - 1]) + ' – ' + fmtMMDD(dates[dt - 1]) + '</i></button>' +
          '<button class="arrow" data-act="week-next" aria-label="下一周"' + (week >= wt ? ' disabled' : '') + '>' + ICON.right + '</button>' +
          '</div>' +
          (showToday ? '<button class="btn btn-sm btn-ghost week-today is-compact" data-act="week-today" aria-label="回到本周" title="回到本周">今</button>' : '');
      }
      if (this.state.view === 'settings' && SETTINGS_PAGES[this.state.settingsPage]) {
        return '<div class="page-title is-sub">' +
          '<button class="icon-btn" data-act="settings-back" aria-label="返回">' + ICON.left + '</button>' +
          '<h1>' + SETTINGS_PAGES[this.state.settingsPage] + '</h1>' +
          '</div>';
      }
      const meta = {
        today: '',
        transfer: '',
        settings: esc(sem.name)
      }[this.state.view] || '';
      const title = { today: '今日', transfer: '导入导出', settings: '个人' }[this.state.view] || '';
      return '<div class="page-title"><h1>' + title + '</h1>' + (meta ? '<span>' + meta + '</span>' : '') + '</div>';
    },

    tabbar() {
      const items = [
        ['week', '课表', ICON.week],
        ['today', '今日', ICON.today],
        ['transfer', '导入', ICON.transfer],
        ['settings', '个人', ICON.user]
      ]
        .filter(([id]) => id === 'week' || id === 'settings' || this.feat(id))
        .map(([id, label, icon]) =>
          '<button class="tab' + (this.state.view === id ? ' is-active' : '') + '" data-act="nav" data-view="' + id + '">' +
          icon + '<span>' + label + '</span></button>'
        ).join('');
      return '<nav class="tabbar">' + items + '</nav>';
    },

    /* ----------------------------- 视图分发 ----------------------------- */

    viewBody(sem) {
      switch (this.state.view) {
        case 'today': return this.todayView(sem);
        case 'transfer': return this.transferView(sem);
        case 'settings': return this.settingsView(sem);
        default: return this.weekView(sem);
      }
    },

    /* ----------------------------- 周视图 ----------------------------- */

    weekView(sem) {
      const settings = S.settings;
      const style = sem.style || {};
      const feat = key => (settings.features ? settings.features[key] !== false : true);
      const courses = S.coursesOf(sem.id);
      const totalWeeks = Math.max(1, Number(sem.totalWeeks) || 18);
      const weekFrom = Math.max(1, Math.min(totalWeeks, Number(style.weekFrom) || 1));
      const weekTo = Math.max(weekFrom, Math.min(totalWeeks, Number(style.weekTo) || totalWeeks));
      const realCur = currentWeek(sem);
      const curWeek = Math.max(weekFrom, Math.min(weekTo, realCur));
      if (this.state.week < weekFrom || this.state.week > weekTo) this.state.week = curWeek;
      const week = this.state.week;
      const dates = D.weekDates(sem, week);
      const today = new Date();
      const isCurrent = week === realCur;
      const overrides = S.overridesOf(sem.id);
      const dim = style.showOtherWeek !== false;
      const occ = D.weekOccurrences(sem, courses, week, overrides, { includeAll: dim });
      const sections = sem.sections;
      const secFrom = Math.max(1, Math.min(sections.length, Number(style.sectionFrom) || 1));
      const secTo = Math.max(secFrom, Math.min(sections.length, Number(style.sectionTo) || sections.length));
      const offset = secFrom - 1;
      const visibleSections = sections.slice(offset, secTo);
      const rows = visibleSections.length;
      const phone = isPhone();
      /* 手机竖屏：顶栏/底栏/表头之外的高度均分给每一节，尽量让一整天不滚动就看完 */
      let rowH = Number(style.itemHeight) || 92;
      if (phone) {
        const vh = Number(global.innerHeight) || 800;
        const chrome = 64 + 76 + 24 + 46 + 6; /* 顶栏 + 底栏(含手势区) + 视图留白 + 表头 + 余量 */
        rowH = Math.max(40, Math.min(rowH, Math.floor((vh - chrome) / Math.max(1, rows))));
      }
      const dayFrom = Math.max(1, Math.min(7, Number(style.dayFrom) || 1));
      let dayTo = Math.max(dayFrom, Math.min(7, Number(style.dayTo) || 7));
      if (style.autoHideWeekend && dayFrom === 1 && dayTo === 7 && courses.length > 0) {
        const hasWeekend = courses.some(c => (c.sessions || []).some(s => Number(s.day) >= 6));
        if (!hasWeekend) dayTo = 5;
      }
      const days = D.reorderDays(dayFrom, dayTo, Number(style.weekStart) || 1);
      const night = this.effectiveTheme(settings.theme) === 'night' && style.darkCover !== false;

      const todayDow = D.weekdayOf(today);
      /* 渲染某一周的课程列 */
      const renderDayCols = (occW, conflictsW, isCurW) => {
        const bl = [];
        occW.list.forEach(b => {
          if (days.indexOf(b.day) < 0) return;
          const a = Math.max(b.posStart, offset);
          const z = Math.min(b.posEnd, offset + rows);
          if (z <= a) return;
          bl.push({ ...b, posStart: a, posEnd: z, viewTop: a - offset, viewSpan: z - a });
        });
        D.layoutOccurrences(bl);
        const cf = conflictsW || (feat('conflict') ? D.occurrenceConflicts(bl) : new Set());
        let cols = '';
        days.forEach(d => {
          const isTodayW = isCurW && d === todayDow;
          let slots = '';
          if (feat('addCourse') && feat('emptySlot')) {
            visibleSections.forEach((s, i) => {
              const no = offset + i + 1;
              slots += '<button class="slot" data-act="add-at" data-day="' + d + '" data-sec="' + no + '"' +
                ' title="' + D.WEEKDAYS[d - 1] + ' · ' + no + '" aria-label="add"><span>+</span></button>';
            });
          }
          const dayBlocks = bl.filter(b => b.day === d)
            .map(b => this.blockHTML(b, sem, cf, style, feat, night, phone, isTodayW, minsNow)).join('');
          cols += '<div class="day-col' + (d >= 6 ? ' is-weekend' : '') + (isTodayW ? ' is-today' : '') + '">' +
            slots + dayBlocks + '</div>';
        });
        return cols;
      };

      /* 当前周的数据（统计用） */
      const blocks = [];
      occ.list.forEach(b => {
        if (days.indexOf(b.day) < 0) return;
        const a = Math.max(b.posStart, offset);
        const z = Math.min(b.posEnd, offset + rows);
        if (z <= a) return;
        blocks.push({ ...b, posStart: a, posEnd: z, viewTop: a - offset, viewSpan: z - a });
      });
      D.layoutOccurrences(blocks);
      const inWeek = blocks.filter(b => !b.dim);
      const conflicts = feat('conflict') ? D.occurrenceConflicts(blocks) : new Set();
      const todayList = D.dayOccurrences(sem, courses, today, overrides).list;

      const dayEn = style.dayLabel === 'en';
      /* 表头：默认中文数字，外观里可切英文花体缩写；左侧时间栏保留；节日/调休加徽标 */
      const Hol = global.SakuraHolidays;
      let head = '<div class="head-gutter">节次</div>';
      days.forEach(d => {
        const isToday = isCurrent && d === todayDow;
        const hd = feat('holiday') && Hol ? Hol.holidayOf(dates[d - 1]) : null;
        const mk = feat('holiday') && Hol ? Hol.makeupOf(dates[d - 1]) : null;
        const tag = hd ? '<span class="hol-tag is-rest" title="' + hd + '放假">休</span>'
          : (mk ? '<span class="hol-tag is-work" title="' + mk + '">班</span>' : '');
        head += '<div class="head-cell' + (isToday ? ' is-today' : '') + (d >= 6 ? ' is-weekend' : '') + (hd ? ' is-holiday' : '') + '">' +
          '<span class="wd' + (dayEn ? ' is-en' : '') + '">' + (dayEn ? DAY_SHORT[d - 1] : '一二三四五六日'[d - 1]) + '</span>' +
          '<span class="dd">' + dates[d - 1].getDate() + '</span>' + tag + '</div>';
      });

      let rail = '';
      const minsNow = D.nowMinutes(today);
      visibleSections.forEach((s, i) => {
        const no = offset + i + 1;
        const isNow = isCurrent && todayDow >= dayFrom && todayDow <= dayTo &&
          minsNow >= (D.hmToMin(s.start) || 0) && minsNow < (D.hmToMin(s.end) || 0);
        rail += '<div class="time-cell' + (isNow ? ' is-now' : '') + '">' +
          '<b>' + no + '</b><span>' + s.start + '</span><i>' + s.end + '</i></div>';
      });

      /* 三个周的面板：上一周 / 当前周 / 下一周（日期栏与节次栏固定，仅课程块横向滑动） */
      const paneFor = (w, cls) => {
        if (w < weekFrom || w > weekTo) return '';
        const occW = D.weekOccurrences(sem, courses, w, overrides, { includeAll: dim });
        return '<div class="board-pane ' + cls + '" data-week="' + w + '">' +
          '<div class="days-wrap" style="--rows:' + rows + ';grid-template-columns:repeat(' + days.length + ',minmax(0,1fr))">' +
            renderDayCols(occW, null, w === realCur) +
          '</div></div>';
      };

      const weekSections = inWeek.reduce((n, b) => n + Math.max(1, b.session.end - b.session.start + 1), 0);
      const todaySections = todayList.reduce((n, x) => n + Math.max(1, x.session.end - x.session.start + 1), 0);
      const statConflict = feat('conflict') && conflicts.size
        ? '<span class="stat is-warn"><b>' + conflicts.size + '</b> 门冲突</span>'
        : (feat('conflict') && inWeek.length ? '<span class="stat">无冲突</span>' : '');

      const changeItems = [];
      if (feat('weekChanges')) {
        occ.cancelled.forEach(c => {
          if (days.indexOf(c.day) < 0) return;
          changeItems.push({
            type: 'cancel', day: c.day, startMin: c.startMin, course: c.course,
            text: '本次取消' + (c.override && c.override.note ? ' · ' + c.override.note : '')
          });
        });
        blocks.filter(b => b.moved).forEach(b => {
          changeItems.push({
            type: 'move', day: b.day, startMin: b.startMin, course: b.course,
            text: '改到 ' + b.start + ' · ' + (b.location || '地点未填')
          });
        });
        changeItems.sort((a, b) => a.day - b.day || a.startMin - b.startMin);
      }
      const changeStrip = changeItems.length
        ? '<div class="week-changes"><span class="wc-label">临时变动</span>' +
          changeItems.map(c =>
            '<button class="wc-item' + (c.type === 'cancel' ? ' is-cancel' : '') + '" data-act="open-detail" data-id="' + c.course.id + '">' +
            '<b>' + D.WEEKDAYS[c.day - 1] + ' · ' + esc(c.course.name) + '</b>' +
            '<span>' + esc(c.text) + '</span></button>'
          ).join('') + '</div>'
        : '';

      const statsHTML = '';

      const emptyHint = !courses.length
        ? '<div class="empty">' +
            '<svg viewBox="0 0 120 60" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round">' +
            '<path d="M8 34c14 0 14-9 28-9s14 9 28 9 14-9 28-9 14 9 28 9"/><path d="M8 46c14 0 14-9 28-9s14 9 28 9 14-9 28-9 14 9 28 9" opacity=".5"/></svg>' +
            '<b>这一张还是空的</b><span>3 步就能用起来：导入课表 → 确认时间 → 开启提醒。</span>' +
            '<div class="empty-steps">' +
              '<div class="estep"><em>1</em><span>导入课表</span></div>' +
              '<i class="estep-line"></i>' +
              '<div class="estep"><em>2</em><span>确认时间</span></div>' +
              '<i class="estep-line"></i>' +
              '<div class="estep"><em>3</em><span>开启提醒</span></div>' +
            '</div>' +
            '<div class="empty-actions">' +
            (feat('transfer') ? '<button class="btn btn-primary btn-lg" data-act="nav" data-view="transfer">' + ICON.upload + ' 导入课表</button>' : '') +
            (feat('addCourse') ? '<button class="btn btn-ghost" data-act="open-add">' + ICON.plus + ' 手动创建课程</button>' : '') +
            '</div>' +
          '</div>'
        : '';

      const px = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d) + 'px';
      const blockText = Number(style.itemTextSize) || 12.5;
      const headText = Number(style.headerTextSize) || 11;
      const fill = Math.max(8, Math.min(92, style.blockFill == null ? 55 : Number(style.blockFill)));
      const vars = [
        '--row-h:' + rowH + 'px',
        '--fill:' + fill + '%',
        '--fill-low:' + (fill * 0.75).toFixed(1) + '%',
        '--fill-ring:' + (fill * 0.76).toFixed(1) + '%',
        '--fill-ring2:' + (fill * 1.05).toFixed(1) + '%',
        '--fill-hatch:' + (fill * 0.29).toFixed(1) + '%',
        '--block-radius:' + px(style.radius, 9),
        '--block-alpha:' + ((style.itemAlpha == null ? 88 : Number(style.itemAlpha)) / 100),
        '--block-text:' + (phone ? Math.min(blockText, 10.5) : blockText) + 'px',
        '--head-text:' + (phone ? Math.min(headText, 9) : headText) + 'px',
        '--other-alpha:' + ((style.otherWeekAlpha == null ? 42 : Number(style.otherWeekAlpha)) / 100),
        '--line-col:' + (!night && style.strokeColor ? style.strokeColor : 'var(--line-2)'),
        '--grid-ink:' + (!night && style.textColor ? style.textColor : 'var(--ink-3)'),
        '--board-bg:' + (!night && style.background ? style.background : 'var(--surface)')
      ];
      /* 周视图背景图：压缩后的 data URL 存本机设置，按遮罩浓度淡化保证文字可读 */
      const bgPhoto = String(S.settings.bgImage || '');
      if (bgPhoto) {
        vars.push("--board-photo:url('" + bgPhoto + "')");
        vars.push('--photo-dim:' + (Number(S.settings.bgDim) || 0) + '%');
      }
      const varsStyle = vars.join(';');
      const cols = 'var(--gutter-w) repeat(' + days.length + ', minmax(0,1fr))';
      const boardCls = 'board no-grid' + (phone ? ' is-compact' : '') + (bgPhoto ? ' has-bg' : '');

      let holidayBanner = '';
      if (feat('holiday') && global.SakuraHolidays) {
        const Hh = global.SakuraHolidays;
        const weekNames = Hh.holidaysInWeek(dates);
        const upcoming = Hh.nextHoliday(today);
        if (weekNames.length) {
          const h = Hh.HOLIDAYS.find(x => weekNames.indexOf(x.name) >= 0);
          const range = h ? (h.from.slice(5) + ' — ' + h.to.slice(5)) : '';
          holidayBanner = '<div class="holiday-banner"><b>' + weekNames.join('、') + '</b><span>' + (range ? range + ' 放假' : '法定节假日') + '</span></div>';
        } else if (upcoming) {
          const daysTo = Math.round((new Date(upcoming.from + 'T00:00:00') - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
          if (daysTo >= 0 && daysTo <= 14) {
            holidayBanner = '<div class="holiday-banner is-soon"><b>即将 · ' + upcoming.name + '</b><span>' + upcoming.from.slice(5) + ' — ' + upcoming.to.slice(5) + ' 放假</span></div>';
          }
        }
      }

      return '<div class="week-page">' +
        '<div class="week-lead">' +
          '<div><p class="eyebrow">' + esc(sem.name) + ' · 第 ' + week + ' 周 / 共 ' + totalWeeks + ' 周</p>' +
          '<h1 class="page-h1">' + fmtMMDD(dates[days[0] - 1]) + ' <span>—</span> ' + fmtMMDD(dates[days[days.length - 1] - 1]) +
          '<em>' + (isCurrent ? '本周' : (week < realCur ? '回看' : '未来')) + '</em></h1></div>' +
          statsHTML +
        '</div>' +
        holidayBanner +
        changeStrip +
        emptyHint +
        '<div class="board-scroll" style="padding-bottom:' + (Number(style.blankArea) || 0) + 'px">' +
          '<div class="' + boardCls + '" style="' + varsStyle + '">' +
            '<div class="board-head" style="grid-template-columns:' + cols + '">' + head + '</div>' +
            '<div class="board-main">' +
              '<div class="time-rail">' + rail + '</div>' +
              '<div class="board-viewport">' +
                '<div class="board-track" style="transform:translateX(' + (week - 1 >= weekFrom ? '-100' : '0') + '%)">' + paneFor(week - 1, 'is-prev') + paneFor(week, 'is-current') + paneFor(week + 1, 'is-next') + '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        (isCurrent ? '' : '<p style="margin:16px 2px 0;font-size:11px;color:var(--ink-3)">' +
          (realCur >= weekFrom && realCur <= weekTo
            ? (week < realCur ? '这是已经过去的一周，可以翻回本周。' : '还没有到这一周，先看看也好。') +
              ' <button class="btn btn-sm btn-ghost" data-act="week-today">回到本周</button>'
            : '当前周不在你设置的显示范围内，去个人页把周次范围放宽。') +
          '</p>') +
        '</div>';
    },

    blockHTML(b, sem, conflicts, style, feat, night, phone, isTodayW, minsNow) {
      const span = Math.max(0.5, b.viewSpan || 0.5);
      const course = b.course;
      const color = safeColor(course.color);
      const paint = this.paintColor(color);
      const loc = b.location || course.location || '';
      const teacher = b.teacher || course.teacher || '';
      const parts = [];
      /* 手机窄列只放地点（没有地点时放老师），避免地点和老师挤成一行省略号 */
      if (phone) {
        if (style.showLocation !== false && loc) parts.push((style.showRoomPrefix ? '@' : '') + loc);
        else if (style.showTeacher !== false && teacher) parts.push(teacher);
      } else {
        if (style.showLocation !== false && loc) parts.push((style.showRoomPrefix ? '@' : '') + loc);
        if (style.showTeacher !== false && teacher) parts.push(teacher);
        if (style.showRemark !== false && course.note) parts.push(course.note);
      }
      const meta = parts.join(' · ');
      const timeText = style.showTime && b.start && b.end ? b.start + '–' + b.end : '';
      const isConflict = feat('conflict') && conflicts.has(course.id);
      const hasTodo = Array.isArray(course.tasks) && course.tasks.some(t => !t.done);
      const isNowBlock = !!(isTodayW && !b.dim && b.startMin != null && b.endMin != null && minsNow >= b.startMin && minsNow < b.endMin);
      const customInk = !night ? (style.courseTextCompose ? contrastInk(paint) : (style.courseTextColor || '')) : '';
      const stroke = !night ? (style.strokeCompose ? paint : (style.strokeColor || '')) : '';
      const cls = 'block' + (b.dim ? ' is-dim' : '') + (b.stopped ? ' is-stopped' : '') + (b.moved ? ' is-temp has-temp' : '') +
        (isNowBlock ? ' is-now' : '') +
        (style.centerH ? ' is-center-h' : '') + (style.centerV ? ' is-center-v' : '');
      const title = course.name + (loc ? ' · ' + loc : '') + (teacher ? ' · ' + teacher : '') +
        (b.moved ? '（临时调整 ' + b.start + '–' + b.end + '）' : '');
      return '<button class="' + cls + '" data-c="' + color + '" ' +
        'style="--c:' + paint + ';--lane:' + b.lane + ';--lanes:' + b.lanes + ';--top:' + b.viewTop + ';--span:' + span +
        (customInk ? ';--block-ink:' + customInk : '') + (stroke ? ';--stroke:' + stroke : '') + '" ' +
        'data-act="open-detail" data-id="' + course.id + '" data-session="' + b.session.id + '" ' +
        'title="' + esc(title) + '">' +
        (isConflict ? '<i class="warn-dot" title="冲突"></i>' : '') +
        (hasTodo ? '<i class="task-dot" title="有备忘与提醒"></i>' : '') +
        (b.moved ? '<i class="temp-tag">临时</i>' : '') +
        '<span class="block-name" data-no-i18n>' + esc(course.name) + '</span>' +
        (timeText ? '<span class="block-sub">' + timeText + '</span>' : '') +
        (meta ? '<span class="block-meta" data-no-i18n>' + esc(meta) + '</span>' : '') +
        '</button>';
    },

    /* ----------------------------- 今日 ----------------------------- */

    todayView(sem) {
      const now = new Date();
      const week = D.weekOf(sem, now);
      const courses = S.coursesOf(sem.id);
      const overrides = S.overridesOf(sem.id);
      const occ = D.dayOccurrences(sem, courses, now, overrides);
      const list = occ.list;
      const cancelled = occ.cancelled;
      const st = D.stateFromList(list, now, week, sem.totalWeeks);
      const mins = D.nowMinutes(now);
      const tomorrow = D.addDays(now, 1);
      const tomorrowList = D.dayOccurrences(sem, courses, tomorrow, overrides).list;
      const todaySections = list.reduce((n, x) => n + Math.max(1, x.session.end - x.session.start + 1), 0);
      const hl = this.state.todayHighlight;
      const todayKey = D.ymd(now);
      const hlActive = !!hl && (!hl.date || hl.date === todayKey);

      let card = '';
      if (st.kind === 'class') {
        card = '<div class="status-card is-live">' +
          '<div class="k"><i class="live-dot"></i>正在上</div>' +
          '<div class="t">' + st.minutesLeft + '<small> 分钟后下课</small></div>' +
          '<div class="n">' + esc(st.current.course.name) + '</div>' +
          '<div class="m">' + esc([st.current.location, st.current.end + ' 下课'].filter(Boolean).join(' · ')) + '</div>' +
          '<div class="progress"><i style="width:' + Math.round(st.progress * 100) + '%"></i></div>' +
          '</div>';
      } else if (st.kind === 'before') {
        card = '<div class="status-card">' +
          '<div class="k">下一节 · ' + st.next.start + '</div>' +
          '<div class="t">' + fmtGap(st.minutesToNext) + '<small> 后</small></div>' +
          '<div class="n">' + esc(st.next.course.name) + '</div>' +
          '<div class="m">' + esc([st.next.location, st.next.start + '–' + st.next.end].filter(Boolean).join(' · ')) + '</div>' +
          '</div>';
      } else if (st.kind === 'done') {
        card = '<div class="status-card">' +
          '<div class="k">今天收工</div>' +
          '<div class="t">' + st.list[st.list.length - 1].end + '</div>' +
          '<div class="n">' + (tomorrowList.length ? '明天 ' + tomorrowList.length + ' 段课' : '明天没有课') + '</div>' +
          '<div class="m">' + (tomorrowList.length ? '第一节 ' + tomorrowList[0].start + ' · ' + esc(tomorrowList[0].course.name) : '去散个步吧') + '</div>' +
          '</div>';
      } else {
        card = '<div class="status-card">' +
          '<div class="k">今天</div>' +
          '<div class="t">—</div>' +
          '<div class="n">' + (st.kind === 'weekend' ? '周末，没有课' : '今天没有课') + '</div>' +
          '<div class="m">' + (tomorrowList.length ? '明天 ' + tomorrowList.length + ' 段课' : '明天也是空的') + '</div>' +
          '</div>';
      }

      /* 今日节日信息：只用内置官方节假日表查当天（放假 / 补班），不显示未来 */
      const Hol = global.SakuraHolidays;
      let holidayText = '';
      if (Hol) {
        const h = Hol.holidayOf(now);
        const m = Hol.makeupOf(now);
        if (h) holidayText = h + ' 放假';
        else if (m) holidayText = m + ' 补班';
      }

      const allRows = list.map(item => ({ item, cancelled: false }))
        .concat(cancelled.map(item => ({ item, cancelled: true })))
        .sort((a, b) => (a.item.startMin || 0) - (b.item.startMin || 0));

      const rows = allRows.map(({ item, cancelled: isCancelled }) => {
        const hasTime = item.startMin != null && item.endMin != null;
        const isLive = !isCancelled && hasTime && mins >= item.startMin && mins < item.endMin;
        const isPast = isCancelled || (hasTime && mins >= item.endMin);
        const nextIdx = list.findIndex(x => x.startMin != null && mins < x.startMin);
        const isNext = !isCancelled && !isLive && !isPast && list.indexOf(item) === nextIdx;
        const isFlash = hlActive && !isCancelled && ((hl.sessionId && item.session.id === hl.sessionId) ||
          (!hl.sessionId && hl.courseId && item.course.id === hl.courseId));
        const cls = (isCancelled ? ' is-cancelled' : '') + (isLive ? ' is-live' : (isPast ? ' is-done' : '')) +
          (isFlash ? ' is-flash' : '');
        const chip = isCancelled ? '<span class="chip is-cancel">已取消</span>'
          : isLive ? '<span class="chip is-live">进行中</span>'
          : isPast ? '<span class="chip is-done">已结束</span>'
          : isNext ? '<span class="chip is-next">下一节</span>'
          : '<span class="chip">待上课</span>';
        /* 这一行整段在 data-no-i18n 里（避免翻译课程/地点），所以节次与「原定」先单独翻译 */
        const periodText = isCancelled ? i18nText('原定 ' + item.start + '–' + item.end)
          : (item.moved
            ? i18nText('原定 ' + ((D.sectionTime(sem.sections, item.session.start) || {}).start || '') + '–' +
              ((D.sectionTime(sem.sections, item.session.end) || {}).end || ''))
            : i18nText('第 ' + item.session.start + '–' + item.session.end + ' 节'));
        const where = [item.location || item.course.location, item.teacher || item.course.teacher, periodText].filter(Boolean).join(' · ');
        return '<button class="day-row' + cls + '" style="--c:' + this.paintColor(item.course.color) + '" data-act="open-detail" data-id="' + item.course.id + '" data-sid="' + esc(item.session.id) + '">' +
          '<div class="when"><b>' + item.start + '</b><span>' + (isCancelled ? '已取消' : item.end + ' 下课') + '</span></div>' +
          '<i class="rail"></i>' +
          '<div class="what"><b><span data-no-i18n>' + esc(item.course.name) + '</span>' +
            (item.moved ? ' <span class="tag-temp">临时</span>' : '') + '</b><span data-no-i18n>' + esc(where) + '</span></div>' + chip + '</button>';
      }).join('');

      const mini = tomorrowList.map(item =>
        '<button type="button" class="mini-card" style="--c:' + this.paintColor(item.course.color) + '" data-act="open-detail" data-id="' + item.course.id + '" data-sid="' + esc(item.session.id) + '">' +
        '<i></i><div><b data-no-i18n>' + esc(item.course.name) + '</b><br><span>' + item.start + ' · <span data-no-i18n>' + esc(item.location || '') + '</span></span></div></button>'
      ).join('');

      /* 即将到来的考试倒计时 */
      const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const upcomingExams = courses
        .filter(c => c.exam && c.exam.date && c.exam.date >= todayKey)
        .map(c => {
          const dt = D.parseYMD(c.exam.date);
          const daysLeft = dt ? Math.round((dt - todayMid) / 86400000) : 0;
          return { course: c, exam: c.exam, daysLeft };
        })
        .sort((a, b) => a.daysLeft - b.daysLeft || (a.exam.start || '').localeCompare(b.exam.start || ''));
      const examHTML = upcomingExams.length
        ? '<div class="section-head"><h2>考试倒计时</h2><span>' + upcomingExams.length + ' 场</span></div>' +
          '<div class="exam-strip">' + upcomingExams.map(x => {
            const badge = x.daysLeft === 0 ? '今天' : ('还有 ' + x.daysLeft + ' 天');
            const detail = [x.exam.date.slice(5), x.exam.start ? x.exam.start + (x.exam.end ? '–' + x.exam.end : '') : '', x.exam.room, x.exam.seat ? '座 ' + x.exam.seat : ''].filter(Boolean).join(' · ');
            return '<button type="button" class="exam-card' + (x.daysLeft <= 3 ? ' is-soon' : '') + '" style="--c:' + this.paintColor(x.course.color) + '" data-act="open-detail" data-id="' + x.course.id + '">' +
              '<span class="exam-badge">' + esc(badge) + '</span>' +
              '<div class="exam-info"><b data-no-i18n>' + esc(x.course.name) + '</b><span data-no-i18n>' + esc(detail) + '</span></div>' +
            '</button>';
          }).join('') + '</div>'
        : '';

      /* 备忘与提醒任务栏：合并独立随手记 + 绑定课程备忘（置顶 > 优先级 > 截止时间） */
      const allTodo = [];
      (Array.isArray(S.memos) ? S.memos : []).forEach(m => {
        allTodo.push({ kind: 'memo', item: m, course: null });
      });
      courses.forEach(c => {
        (c.tasks || []).forEach(t => {
          allTodo.push({ kind: 'task', item: t, course: c });
        });
      });
      const sortKey = x => {
        const it = x.item;
        const dueKey = (it.due || '9999-99-99') + ' ' + (it.dueTime || '99:99');
        return (it.pinned ? '0' : '1') + '|' + (2 - (Number(it.priority) || 0)) + '|' + dueKey;
      };
      const openTasks = allTodo.filter(x => !x.item.done).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      const doneTasks = allTodo.filter(x => x.item.done).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      const draftPri = Number(this.state.memoPri) || 0;
      const renderTodoRow = (x, isDone) => {
        const it = x.item;
        const isMemo = x.kind === 'memo';
        const actToggle = isMemo ? 'toggle-memo' : 'toggle-task';
        const actPin = isMemo ? 'pin-memo' : 'toggle-task-pin';
        const idAttr = isMemo
          ? 'data-id="' + esc(it.id) + '"'
          : 'data-id="' + esc(x.course.id) + '" data-tid="' + esc(it.id) + '"';
        const priDot = (!isDone && it.priority > 0) ? '<i class="tt-pri-dot is-p' + it.priority + '"></i>' : '';
        const metaParts = [];
        if (x.course) metaParts.push('<i class="tt-dot" style="--c:' + this.paintColor(x.course.color) + '"></i><span data-no-i18n>' + esc(x.course.name) + '</span>');
        else metaParts.push('<span>' + i18nText('随手记') + '</span>');
        if (it.due) metaParts.push(esc(it.due.slice(5)));
        if (it.dueTime) metaParts.push(esc(it.dueTime));
        return '<div class="tt-row' + (isDone ? ' is-done' : '') + '" data-todo-kind="' + (isMemo ? 'memo' : 'task') + '" ' + idAttr + '>' +
          '<button type="button" class="tt-check' + (isDone ? ' is-done' : '') + '" data-act="' + actToggle + '" ' + idAttr + ' aria-label="' + esc(isDone ? '恢复待办' : '完成待办') + '"></button>' +
          '<button type="button" class="tt-body" data-act="open-memo-detail" data-kind="' + (isMemo ? 'memo' : 'task') + '" ' + idAttr + '>' +
            '<b data-no-i18n>' + priDot + esc(it.text) + '</b>' +
            '<span>' + metaParts.join(' · ') + '</span>' +
          '</button>' +
          '<div class="tt-side-btns">' +
            '<button type="button" class="tt-mini-btn' + (it.pinned ? ' is-pin' : '') + '" data-act="' + actPin + '" ' + idAttr + ' aria-label="置顶" title="置顶">' + (it.pinned ? '★' : '☆') + '</button>' +
          '</div>' +
        '</div>';
      };
      const doneHtml = doneTasks.length
        ? '<details class="tt-done-details"><summary>已完成（' + doneTasks.length + '）</summary>' +
            '<div class="today-tasks">' + doneTasks.slice(0, 16).map(x => renderTodoRow(x, true)).join('') + '</div>' +
          '</details>'
        : '';
      const tasksHTML =
        '<div class="section-head"><h2>备忘与提醒</h2>' +
          '<button type="button" class="btn btn-sm btn-soft memo-add-btn" data-act="open-memo-edit">' + ICON.plus + ' 新建提醒</button>' +
        '</div>' +
        (openTasks.length
          ? '<div class="today-tasks">' + openTasks.slice(0, 16).map(x => renderTodoRow(x, false)).join('') + '</div>'
          : '<div class="memo-empty-hint">' + i18nText('暂无待办，点右上角「新建提醒」，长按条目可删除') + '</div>') +
        doneHtml;

      return '<div class="hero">' +
        '<div class="hero-left">' +
          '<div class="hero-top">' +
            '<div class="hero-date">' +
              '<span class="unit">' + cnWeekday(now) + ' · 第 ' + week + ' 周</span>' +
              '<span class="num">' + (now.getMonth() + 1) + '.' + now.getDate() + '</span>' +
            '</div>' +
            this.weatherHTML() +
          '</div>' +
          '<div class="hero-meta">' +
            '<span>' + (list.length ? '今天 ' + list.length + ' 门 · ' + todaySections + ' 节'
              : (cancelled.length ? '今天的课都取消了' : '今天没有课')) + '</span>' +
            (holidayText ? '<span class="sep">·</span><span class="hero-holiday">' + holidayText + '</span>' : '') +
            (cancelled.length ? '<span class="sep">·</span><span>' + cancelled.length + ' 节临时取消</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="hero-right">' +
          card +
        '</div>' +
      '</div>' +
      examHTML +
      '<div class="section-head"><h2>今日课表</h2><span>' + (list.length ? todaySections + ' 节' : (cancelled.length ? '已取消' : '空')) + '</span></div>' +
      (rows ? '<div class="day-list">' + rows + '</div>' :
        '<div class="empty"><b>今天没有课</b><span>空白也是课表的一部分。要不要提前看看这周？</span>' +
        '<button class="btn btn-sm" data-act="nav" data-view="week" style="margin-top:6px">去看周视图</button></div>') +
      tasksHTML +
      (this.feat('tomorrow') && tomorrowList.length ? '<div class="section-head"><h2>明日预告</h2><span>' + cnWeekday(tomorrow) + '</span></div><div class="mini-strip">' + mini + '</div>' : '');
    },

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

    /* 统一可编辑课程预览列表（图片 / 教务 / 文件 / CSV 共用） */
    renderPreviewListHtml(courses, sem, kind) {
      const analysis = this.analyzePreviewCourses(courses, sem.totalWeeks);
      const expanded = this.state.transfer.prevExpand || '';
      const flagText = f => f === 'conflict' ? i18nText('时间冲突') : (f === 'weeks' ? i18nText('周次待核对') : i18nText('缺教室'));
      const delAct = kind === 'csv' ? 'csv-del-course' : 'img-del-course';
      const rows = analysis.items.map(({ ci, course: c, flags }) => {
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
      }).join('');
      const flagNote = analysis.flagCount
        ? '<div class="tr-flag-hint">' + esc(i18nText('已把 ' + analysis.flagCount + ' 门待核对课程置顶（标黄），点时间可微调星期/节次/周次')) + '</div>'
        : '';
      return flagNote + (rows ? '<div class="ocr-preview-list">' + rows + '</div>' : '');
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
      const eduAdvOpen = !!(eduUrl || edu.step === 'error');
      const eduCard = '<section class="tool" data-feature-card="edu">' +
        '<div class="tool-head"><div class="tool-ico">' + ICON.week + '</div><div><h3>从教务系统导入</h3>' +
        '<p>在 App 里登录学校教务系统，直接读取课表、节次时间和开学日期；账号密码只填在学校官方页面里。</p></div></div>' +
        '<div class="edu-form">' +
          '<button type="button" class="btn btn-sm btn-primary school-pick-btn" data-act="open-schools">' + ICON.search + ' 选择学校（自动填地址）</button>' +
          '<details class="edu-adv"' + (eduAdvOpen ? ' open' : '') + '><summary>找不到学校？手动填网址与系统类型</summary>' +
            '<div class="edu-proto">' +
              EDU_PROTO_OPTIONS
                .map(p => '<button type="button" class="btn btn-sm edu-proto-btn' + (eduActiveProto === p[0] ? ' is-on' : '') + '" data-act="edu-protocol" data-protocol="' + p[0] + '" aria-pressed="' + (eduActiveProto === p[0] ? 'true' : 'false') + '">' + p[1] + '</button>').join('') +
            '</div>' +
            '<input class="input" data-tr="eduUrl" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(eduUrl) + '" placeholder="教务系统地址，例如 https://jw.jnu.edu.cn（服务大厅）或 https://jw.xxx.edu.cn/jwglxt/xtgl/login_slogin.html（正方）">' +
            (eduDetected
              ? '<div class="edu-detect-note is-ok" id="edu-detect-note">' + i18nText('已识别为') + '：' + i18nText(eduProtoLabel(eduDetected)) + '</div>'
              : '<div class="edu-detect-note" id="edu-detect-note"></div>') +
          '</details>' +
          '<div class="edu-actions">' +
            '<button class="btn btn-sm' + (eduUrl ? ' btn-primary' : '') + ' edu-login-btn" data-act="edu-login"' + (!eduOk || eduBusy ? ' disabled' : '') + '>' + ICON.upload + ' ' + (edu.step === 'fetching' ? '正在读取…' : '打开教务系统登录') + '</button>' +
            (edu.step === 'error' ? '<button class="btn btn-sm" data-act="edu-clear">清除登录状态</button>' : '') +
            (edu.step === 'error' && ((edu.captured && edu.captured.length) || (edu.html && edu.html.length)) ? '<button class="btn btn-sm" data-act="edu-debug-export">导出抓取数据</button>' : '') +
          '</div>' +
        '</div>' +
        (eduOk ? '' : '<div class="tool-hint">网页版受浏览器跨域限制，暂不支持直连；请用下面的文件 / 图片 / CSV 导入，或在安卓 App 里使用。</div>') +
        eduMsg +
        '<div class="tool-foot"><span class="tool-hint">登录成功后自动读取当前学期的课表和作息，确认后再写入课表。</span></div>' +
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
        '<button class="btn btn-sm btn-primary" data-act="import-share">导入这段码</button></div>' +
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
      const baseName = String(fileName || '').replace(/\.(pdf|docx?|xlsx?|xls|txt|text|md|csv|wakeup_schedule|ics)$/i, '').trim() || '导入课表';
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
      const draft = this.state.secDraft && this.state.secDraft.id === f.scheduleId ? this.state.secDraft.sections : null;
      let clamped = 0;
      if (draft && draft.length) clamped = this.applySections(f.scheduleId, draft).clamped;
      this.state.importFlow = null;
      this.state.secDraft = null;
      this.state.modal = null;
      this.renderModal();
      this.state.week = currentWeek(S.activeSchedule());
      this.render(true);
      this.toast(clamped ? '新课表已配置完成，' + clamped + ' 门课超出新节数，已夹到最后一节' : '新课表已配置完成', !!clamped);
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
        const presetsHtml = '<div class="flow-presets">' +
          (f.ownSections && f.ownSections.length
            ? '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="own">' + i18nText('已识别作息') + '</button>'
            : '') +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="p800">8:00 开课</button>' +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="p820">8:20 开课</button>' +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="p830">8:30 开课</button>' +
          '<button type="button" class="btn btn-sm" data-act="flow-preset" data-preset="default">默认 13 节</button>' +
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

      const paletteCards = PALETTE_PRESETS.map(p =>
        '<button type="button" class="palette-btn" data-act="apply-palette" data-palette="' + p.id + '">' +
        '<b>' + i18nText(p.name) + '</b><div class="palette-dots">' +
        p.colors.slice(0, 6).map(c => '<i style="background:' + c + '"></i>').join('') +
        '</div></button>'
      ).join('');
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
      const backupPanel =
        '<section class="panel"><div class="panel-head"><div><h2>完整备份与恢复</h2><p>JSON 备份包含所有课表、节次与外观设置；换设备时先导出，再在新设备恢复（恢复会覆盖本地数据）。</p></div></div>' +
        '<div class="backup-panel-body">' +
          '<button class="btn btn-primary backup-export-btn" data-act="export-json" data-feature-btn="backup">' + ICON.download + ' 导出完整备份</button>' +
          '<div class="drop backup-drop" data-act="pick-file" data-target="json"><b>选择备份文件恢复</b><span>.json，或者拖进来</span></div>' +
          '<div class="backup-meta-row"><span>当前版本 v1 · 仅本地存储</span><button class="btn btn-sm btn-danger" data-act="confirm-restore">恢复并覆盖</button></div>' +
        '</div>' +
        '<input type="file" accept=".json,application/json" data-file="json" hidden>' +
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
      const entries = [
        { group: '常用设置', page: 'term', hint: sem.name, kw: '学期 开学 日期 周数 课表 名称' },
        { group: '常用设置', page: 'timetable', hint: '一天 ' + sem.sections.length + ' 节', kw: '课程 时间 节次 上课 下课 作息' },
        { group: '常用设置', page: 'look', hint: curTheme, kw: '外观 显示 主题 颜色 配色 字体 背景 周末 范围 色盘' },
        { group: '常用设置', page: 'remind', hint: st.reminder ? '已开启' : '已关闭', badge: remindWarn ? '需开权限' : '', badgeWarn: remindWarn, kw: '提醒 权限 通知 闹钟 静音 勿扰 锁屏 日历 后台' },
        { group: '更多', page: 'features', hint: st.haptics ? '震动已开' : '', kw: '触感 震动 动态 反馈 开关 动画 自动下载 更新' },
        { group: '更多', page: 'lang', hint: st.timeFormat === '12' ? '12 小时' : '24 小时', kw: '语言 中文 英文 时间 格式 12 24' },
        { group: '更多', page: 'account', hint: syncReady && syncReady.signedIn ? syncReady.name : '未登录', kw: '账号 同步 登录 云端 密码 恢复码' },
        { group: '更多', page: 'ai', tag: '实验功能', hint: (global.SakuraAI && global.SakuraAI.configured()) ? '已配置' : '未配置', kw: 'ai 助手 大模型 api key deepseek' },
        { group: '更多', page: 'backup', hint: '', kw: '备份 恢复 json 导出 导入 换设备' },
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
          html += '<button class="set-item" data-act="settings-open" data-page="' + e.page + '">' +
            '<span class="set-label">' + SETTINGS_PAGES[e.page] + '</span>' +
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
      const r = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : { right: window.innerWidth - 12, bottom: 56 };
      const top = Math.min(window.innerHeight - 20, Math.round(r.bottom + 8));
      const right = Math.max(10, Math.round(window.innerWidth - r.right));
      menu.style.top = top + 'px';
      menu.style.right = right + 'px';
      mask.addEventListener('click', e => {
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
        this.saveVersionCache(arr);
        apply(arr, 0);
      }).catch(err => {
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
        case 'image-ai-guide': html = this.imageAIGuideModal(); break;
        case 'share-qr': html = this.shareQrModal(); break;
        case 'import-flow': html = this.importFlowModal(); break;
        case 'import-preview': html = this.importPreviewModal(); break;
        case 'import-feedback': html = this.importFeedbackModal(); break;
        case 'export-image': html = this.exportImageModal(); break;
        case 'compare': html = this.compareModal(); break;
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
        /* 原生：通知 / 精确闹钟 / 锁屏通知 / 日历必须开启，没开齐不允许关闭 */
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
        sheetEl.style.transition = '';
        sheetEl.style.transform = '';
        sheetOv.style.transition = '';
        sheetOv.style.opacity = '';
        sheetOv.classList.add('is-closing');
        this._sheetCloseTimer = setTimeout(finishClose, 240);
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
      const groups = notes.map(n =>
        '<div class="changelog-group">' +
        (multi ? '<div class="changelog-group-title">v' + esc(n.version) + '</div>' : '') +
        '<ul class="changelog-list">' + (n.items || []).map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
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

    /* 还没开齐的必须权限：通知 + 精确闹钟 + 锁屏通知 + 日历（网页版只有通知） */
    missingMandatory(ps) {
      ps = ps || this.permissionState();
      const miss = [];
      if (!ps.notifications) miss.push('notifications');
      if (ps.native && !ps.exact) miss.push('exact');
      if (ps.native && !ps.lockScreen) miss.push('lockscreen');
      if (ps.native && !ps.calendar) miss.push('calendar');
      return miss;
    },

    /* 启动自动检查：通知、精确闹钟、锁屏通知和日历必须开启，缺一个就弹强制引导（不能跳过）；
       网页版通知未开只给一次可跳过的引导 */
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

      /* 日历（原生才有） */
      if (nat) {
        const cAction = ps.calendar ? '' :
          '<button class="btn btn-sm' + (!audit ? ' btn-primary' : '') + '" data-act="native-calendar">' + (audit ? '去开启' : '开启') + '</button>';
        rows.push(permRow(ICON.week, '日历', '把课表写进系统日历，并带提前 10 分钟的日历提醒',
          ps.calendar ? '已授权' : '未授权', ps.calendar, cAction, !audit));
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
        : '<div class="modal-head"><div><b>开启必要权限</b><span>通知、精确闹钟、锁屏通知和日历必须开启，否则无法正常提醒和同步课表</span></div>' +
          (nat ? '' : '<button class="close" data-act="close" aria-label="关闭">' + ICON.x + '</button>') + '</div>';

      const anyMissing = !ps.notifications || (nat && (!ps.exact || !ps.lockScreen || !ps.calendar || !ps.installUnknown));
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
      if (ps.native && missing.length && !modal) {
        this._permAuto = false;
        this.state.modal = { type: 'permissions' };
        this.renderModal();
      }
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

    /* 提醒删除主题色微粒尘埃消散（单 canvas 312 颗，尺寸缩至四分之一）+ 慢速顺滑塌缩补位 */
    dissolveTodoRow(rowEl, afterMs) {
      if (!rowEl || !rowEl.getBoundingClientRect) { if (afterMs) afterMs(); return; }
      const r = rowEl.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const canvas = document.createElement('canvas');
      canvas.className = 'todo-particle-canvas';
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
      canvas.style.width = vw + 'px';
      canvas.style.height = vh + 'px';
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        /* 解析当前主题色 --accent，统一使用主题色并仅做明暗微调 */
        const rawHex = (getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#e15a95').trim();
        let br = 225, bg = 90, bb = 149;
        const mHex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(rawHex);
        if (mHex) {
          let h = mHex[1];
          if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
          br = parseInt(h.slice(0, 2), 16);
          bg = parseInt(h.slice(2, 4), 16);
          bb = parseInt(h.slice(4, 6), 16);
        }
        const count = 312;
        const particles = new Array(count);
        for (let i = 0; i < count; i++) {
          const tint = (Math.random() - 0.35) * 42;
          const cr = Math.max(0, Math.min(255, Math.round(br + tint)));
          const cg = Math.max(0, Math.min(255, Math.round(bg + tint)));
          const cb = Math.max(0, Math.min(255, Math.round(bb + tint)));
          particles[i] = {
            x: r.left + r.width * (0.02 + Math.random() * 0.96),
            y: r.top + r.height * (0.06 + Math.random() * 0.88),
            dx: (Math.random() - 0.5) * 140,
            dy: -18 - Math.random() * 72,
            rad: 0.4 + Math.random() * 0.55,
            delay: Math.random() * 240,
            dur: 1180 + Math.random() * 380,
            alpha: 0.55 + Math.random() * 0.4,
            rgb: cr + ',' + cg + ',' + cb
          };
        }
        document.body.appendChild(canvas);
        const t0 = performance.now();
        const total = 1800;
        const tick = now => {
          const elapsed = now - t0;
          ctx.clearRect(0, 0, vw, vh);
          for (let i = 0; i < count; i++) {
            const p = particles[i];
            const lt = elapsed - p.delay;
            if (lt < 0 || lt > p.dur) continue;
            const t = lt / p.dur;
            const ease = 1 - Math.pow(1 - t, 3);
            const x = p.x + p.dx * ease;
            const y = p.y + p.dy * ease + 12 * t * t;
            const a = p.alpha * (1 - t * t);
            const rad = Math.max(0.2, p.rad * (1 - t * 0.55));
            ctx.fillStyle = 'rgba(' + p.rgb + ',' + a.toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(x, y, rad, 0, Math.PI * 2);
            ctx.fill();
          }
          if (elapsed < total) requestAnimationFrame(tick);
          else canvas.remove();
        };
        requestAnimationFrame(tick);
      }
      const h = rowEl.offsetHeight;
      rowEl.style.height = h + 'px';
      rowEl.style.overflow = 'hidden';
      rowEl.style.transition = 'height .62s cubic-bezier(.22,1,.36,1), opacity .48s ease, margin .62s cubic-bezier(.22,1,.36,1), padding .62s cubic-bezier(.22,1,.36,1), transform .48s ease';
      requestAnimationFrame(() => {
        rowEl.style.opacity = '0';
        rowEl.style.transform = 'scale(.97)';
        rowEl.style.height = '0px';
        rowEl.style.marginTop = '0px';
        rowEl.style.marginBottom = '0px';
        rowEl.style.paddingTop = '0px';
        rowEl.style.paddingBottom = '0px';
        rowEl.style.borderTopWidth = '0px';
        rowEl.style.borderBottomWidth = '0px';
      });
      setTimeout(() => {
        const list = rowEl.parentElement;
        rowEl.remove();
        if (list && !list.querySelector('.tt-row') && !list.closest('.tt-done-details')) {
          const empty = document.createElement('div');
          empty.className = 'memo-empty-hint';
          empty.textContent = i18nText('暂无待办，点右上角「新建提醒」，长按条目可删除');
          list.replaceWith(empty);
        }
        if (typeof afterMs === 'function') afterMs();
      }, 660);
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
        for (let s = b.session.start; s <= b.session.end; s++) busyA.add(b.day + ':' + s);
      });
      occB.forEach(b => {
        if (b.dim || b.stopped) return;
        for (let s = b.session.start; s <= b.session.end; s++) busyB.add(b.day + ':' + s);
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

      /* ---- 全局滑动阻尼：手指拖动按 0.9 折算（参考微信等原生 1:1 跟手，保留轻微克制），松手后给一点克制过的惯性 ---- */
      (function scrollDamp() {
        const FACTOR = 0.9;
        const sc = document.scrollingElement || document.documentElement;
        const st = { on: false, x0: 0, y0: 0, top0: 0, lastY: 0, lastT: 0, v: 0, moved: false, raf: 0 };
        const innerScrollable = el => {
          for (let n = el; n && n !== document.body; n = n.parentElement) {
            const cs = getComputedStyle(n);
            if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 2) return true;
          }
          return false;
        };
        const stop = () => {
          if (st.raf) cancelAnimationFrame(st.raf);
          st.raf = 0;
        };
        /* 拖动期间必须是即时滚动，否则会被全局 smooth 缓冲掉 */
        const instant = on => { document.documentElement.style.scrollBehavior = on ? 'auto' : ''; };
        document.addEventListener('touchstart', e => {
          stop();
          st.on = false;
          if (e.touches.length !== 1) return;
          const t = e.target;
          if (t.closest('#hue-disc, input[type="range"], textarea, select, .modal-body')) return;
          if (innerScrollable(t)) return;
          st.on = true;
          st.moved = false;
          st.x0 = e.touches[0].clientX;
          st.y0 = st.lastY = e.touches[0].clientY;
          st.top0 = sc.scrollTop;
          st.lastT = Date.now();
          st.v = 0;
          instant(true);
        }, { passive: true });
        document.addEventListener('touchmove', e => {
          if (!st.on || e.touches.length !== 1) return;
          const y = e.touches[0].clientY;
          const raw = st.y0 - y;
          if (!st.moved) {
            if (Math.abs(e.touches[0].clientX - st.x0) > 6 && Math.abs(e.touches[0].clientX - st.x0) >= Math.abs(raw)) {
              st.on = false;
              instant(false);
              return;
            }
            if (Math.abs(raw) < 7) return;
            st.moved = true;
          }
          e.preventDefault();
          const now = Date.now();
          const dt = Math.max(1, now - st.lastT);
          st.v = (st.lastY - y) / dt;
          st.lastY = y;
          st.lastT = now;
          sc.scrollTop = st.top0 + raw * FACTOR;
        }, { passive: false });
        const release = () => {
          if (!st.on) return;
          st.on = false;
          if (!st.moved) { instant(false); return; }
          let v = Math.max(-1.1, Math.min(1.1, st.v)) * FACTOR * 16;
          const step = () => {
            v *= 0.925;
            if (Math.abs(v) < 0.5) { st.raf = 0; instant(false); return; }
            const before = sc.scrollTop;
            sc.scrollTop = before + v;
            if (sc.scrollTop === before) { st.raf = 0; instant(false); return; }
            st.raf = requestAnimationFrame(step);
          };
          st.raf = requestAnimationFrame(step);
        };
        document.addEventListener('touchend', release, { passive: true });
        document.addEventListener('touchcancel', release, { passive: true });
      })();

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
          s.dy = clamped;
          s.sheet.style.transform = 'translateY(' + clamped + 'px)';
          const fade = Math.max(0.25, 1 - clamped / 360);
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
          S.upsertCourse({ id: course.id, scheduleId: course.scheduleId, name: course.name, teacher: course.teacher, location: course.location, color: course.color, note: course.note, sessions: course.sessions });
          self.tapFeedback('success');
          self.render(true);
          self.toast('已改到 ' + D.WEEKDAYS[session.day - 1] + ' · 第 ' + session.start + '–' + session.end + ' 节');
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
          const up = ev => {
            const wasDragging = st.dragging;
            if (st.timer) { clearTimeout(st.timer); st.timer = null; }
            if (wasDragging && st.targetDay && st.targetSec) {
              apply(st.targetDay, st.targetSec);
              self._dragJustEnded = Date.now();
            }
            clear();
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', up);
            document.removeEventListener('pointercancel', up);
          };
          document.addEventListener('pointermove', move);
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
          self.state.transfer[t.dataset.tr] = t.value;
          if (t.dataset.tr === 'eduUrl') self.applyEduDetect(t.value);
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
      window.addEventListener('sakura:resume', () => {
        /* 回到前台时兜底复查一次系统深浅色（跟随系统时） */
        if (S.settings && S.settings.themeFollow) {
          const before = document.documentElement.getAttribute('data-theme');
          self.applyTheme(S.settings.theme);
          if (document.documentElement.getAttribute('data-theme') !== before) self.render(true);
        }
        self.tick();
        if (self.state.view === 'week') {
          self.state.week = currentWeek(S.activeSchedule());
          self.render();
        } else if (self.state.view === 'settings' || self.state.view === 'today' || self.state.view === 'clock') {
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
          this.render();
          window.scrollTo(0, 0);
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
          const month = Math.min(12, Math.max(1, get('month') || 9));
          const day = Math.min(31, Math.max(1, get('day') || 1));
          const year = get('year') || new Date().getFullYear();
          const startDate = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
          const patch = { startDate: startDate };
          const endToggle = $('[data-term-end-toggle]');
          if (endToggle && endToggle.checked) {
            const em = Math.min(12, Math.max(1, get('emonth') || 7));
            const ed = Math.min(31, Math.max(1, get('eday') || 1));
            const ey = get('eyear') || year;
            const endDate = ey + '-' + String(em).padStart(2, '0') + '-' + String(ed).padStart(2, '0');
            const sd = D.parseYMD(startDate), edd = D.parseYMD(endDate);
            if (sd && edd) {
              const w = Math.round(D.daysBetween(sd, edd) / 7);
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
            { label: '手动添加课程', icon: ICON.plus, act: 'add-course' },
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
          if (S.schedules.length >= 2) manageItems.push({ label: '双人空课对比', icon: ICON.list, act: 'open-compare' });
          this.openPopMenu(el, [{ items: schedItems }, { items: manageItems }]);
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
          S.updateStyle({ colorHue: null, colorFollow: 0 });
          this.render(true);
          this.toast('已套用「' + p.name + '」色盘');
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
          S.updateSettings({ theme: next });
          this.applyTheme(next);
          this.render(true);
          this.toast('换成「' + THEMES.find(t => t.id === next).name + '」');
          break;
        }
        case 'set-theme':
          S.updateSettings({ theme: el.dataset.theme });
          this.applyTheme(el.dataset.theme);
          this.render(true);
          break;
        case 'settings-open':
          if (this.state.view === 'settings') {
            this.state.settingsPage = el.dataset.page || null;
            /* 每次从列表进入课程时间都从当前课表重建草稿，避免显示上一次没保存的改动 */
            if (this.state.settingsPage === 'timetable') this.state.secDraft = null;
          }
          this.render();
          window.scrollTo(0, 0);
          break;
        case 'settings-back':
          if (this.state.importFlow && this.state.importFlow.returnFromTerm) { this.backToImportFlow(); break; }
          this.state.settingsPage = null;
          this.render();
          window.scrollTo(0, 0);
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
            S.deleteCourse(id);
            this.closeModal();
            this.render(true);
            this.toast('删掉了');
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
            if (isMemo) S.deleteMemo(id);
            else if (c) S.upsertCourse({ ...c, tasks: (c.tasks || []).filter(t => t.id !== tid) });
            const fromModal = !!(this.state.modal && this.state.modal.type === 'memo-detail');
            if (fromModal) this.closeModal();
            if (rowEl && !fromModal) {
              this.tapFeedback('click');
              this.dissolveTodoRow(rowEl);
              this.toast('已删除');
            } else if (rowEl && fromModal) {
              this.tapFeedback('click');
              setTimeout(() => this.dissolveTodoRow(rowEl), 120);
              this.toast('已删除');
            } else {
              this.render(true);
              this.toast('已删除');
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
          const commit = () => {
            S.toggleMemo(id, nextDone);
            this.render(true);
            if (nextDone) {
              this.toastUndo('已划掉「' + cur.text.slice(0, 12) + '」', () => {
                S.toggleMemo(id, false);
                this.render(true);
              });
            }
          };
          if (nextDone && row) {
            this.tapFeedback('success');
            row.classList.add('is-completing');
            setTimeout(commit, 220);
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
          /* 原地更新星星状态，不整页刷新 */
          if (el.classList) {
            el.classList.toggle('is-pin', nextPin);
            el.classList.toggle('is-accent', nextPin);
            el.textContent = nextPin ? '★' : '☆';
          }
          this.tapFeedback('tick');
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
          /* 原地更新星星状态，不整页刷新 */
          if (el.classList) {
            el.classList.toggle('is-pin', nextPin);
            el.classList.toggle('is-accent', nextPin);
            el.textContent = nextPin ? '★' : '☆';
          }
          this.tapFeedback('tick');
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
            const tasks = (cNow.tasks || []).map(t => t.id === tid ? { ...t, done: nextDone } : t);
            S.upsertCourse({ ...cNow, tasks });
            if (this.state.modal && this.state.modal.type === 'detail') {
              this.state.modal.openSec = 'tasks';
              this.render(true);
              this.renderModal();
            } else {
              this.render(true);
              if (nextDone) {
                this.toastUndo('已划掉「' + orig.text.slice(0, 12) + '」', () => {
                  const cUndo = S.course(el.dataset.id);
                  if (!cUndo) return;
                  S.upsertCourse({ ...cUndo, tasks: (cUndo.tasks || []).map(t => t.id === tid ? { ...t, done: false } : t) });
                  this.render(true);
                });
              }
            }
          };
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
          this.state.modal = { type: 'compare' };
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
            const schTitle = isEdu ? '教务导入课表' : (isFile ? (p.fileName || '导入课表') : '图片识别课表');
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
          if (p.term && p.term.start) {
            S.updateSchedule(sem.id, { startDate: p.term.start });
            if (p.term.end) {
              const sd = D.parseYMD(p.term.start);
              const ed = D.parseYMD(p.term.end);
              if (sd && ed) {
                const w = Math.round(D.daysBetween(sd, ed) / 7);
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
            if (u.prevScheduleId && S.schedule(u.prevScheduleId)) S.setActiveSchedule(u.prevScheduleId);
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
          this.toast('已导出本地脱敏样本（学号/Cookie 已自动抹除）');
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
            this.toast('已套用模板（共 ' + secs.length + ' 节）');
          }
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
          this.render();
          window.scrollTo(0, 0);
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
  };

  global.SakuraUI = UI;
})(window);
