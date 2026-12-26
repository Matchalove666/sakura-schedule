/* ============================================================================
 * release-notes.js — 版本更新公告（中英双语数据）
 * 每条公告自带 zh / en 两套 title 与 items：英文界面直接读 en，
 * 不再经过 i18n 的运行时文本匹配。新增版本请同时写齐两种语言。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const RELEASE_NOTES = [
    {
      version: '1.63.3',
      date: '2026-12-26',
      zh: {
        title: '任务栏默认今日、筛选重排、已过期按需显示与表头星星放大',
        items: [
          '任务栏筛选顺序调整为「今天 / 本周 / 全部 / ★ 置顶」，并默认选中「今天」',
          '任务栏「今天」页接入「已过期」分组，且仅当存在未完成的过期任务时才显示「已过期」小标题',
          '调大课表表头置顶金星尺寸并同步微调角标与顶部留白，避免裁切'
        ]
      },
      en: {
        title: 'Taskboard defaults to Today, reordered filters, conditional Overdue & larger header stars',
        items: [
          'Reordered Taskboard filters to "Today / This Week / All / ★ Pinned" and defaulted to "Today".',
          'Added the Overdue section to the Taskboard Today view and hid the Overdue heading when there are no open overdue tasks.',
          'Enlarged timetable header pinned stars with adjusted badge sizing and top padding to prevent clipping.'
        ]
      }
    },
    {
      version: '1.63.2',
      date: '2026-12-26',
      zh: {
        title: '全栈深度 Bug 体检与全面修复（交互、导入、同步、安卓原生）',
        items: [
          '修复分享码生成/复制报错、顶栏「+」菜单手动加课无效、撤销导入报错、弹出菜单二次触发、任务栏删除与置顶 DOM 错位以及页面切换缓存脏数据问题',
          '修复备忘导入破坏普通 Emoji、Todoist JSON/CSV 解析错乱、ICS 时区偏移与 VALARM 备注泄漏，以及智能文件导入支持 CSV 与自身备份 JSON',
          '修复教务抓取把晚间第 11–17 单节误拆为 1–7 节、多时段串格、教师分隔符重复与嵌套表格截断；修复边界节次重叠未分道与混合周次奇偶误染',
          '安卓端新增原生 WebDAV 请求桥绕开 CORS、修复文件选择器无法选 .wakeup_schedule/.ics/.csv/.json/.md、修复上课中途打开 App 取消自动恢复勿扰、修复 Android 8+ 关闭通知震动无效、修复系统日历 SYNC_EVENTS 不可见及多项教务 WebView 生命周期问题'
        ]
      },
      en: {
        title: 'Full-stack bug audit & stability fixes across UI, importers, sync, and Android',
        items: [
          'Fixed share code copy crash, broken topbar "+" add-course button, undo-import crash, double-firing popovers, Taskboard delete/pin DOM glitches, and stale viewCache state.',
          'Fixed memo importer emoji corruption, Todoist JSON/CSV parsing, ICS UTC timezone conversion and VALARM note leaks, plus smart CSV & Sakura JSON backup import.',
          'Fixed campus edu parser splitting evening single sections (11-17), multi-session text bleeding, teacher separator duplicates, nested HTML tables, boundary-section lane overlap, and mixed-week parity.',
          'Added native Android WebDAV bridge to bypass CORS, fixed Android file picker for all schedule/memo formats, kept ongoing-class DND restore & end alarms alive on app resume, fixed Android 8+ no-vibration channel, CalendarSync visibility, and Edu WebView lifecycle leaks.'
        ]
      }
    },
    {
      version: '1.63.1',
      date: '2026-12-26',
      zh: {
        title: '切换课表弹窗分组、表头星星精修、过期任务置底与命名统一',
        items: [
          '「切换课表」弹窗新增「切换课表」「管理与工具」小标题分组，与导出弹窗视觉层次保持一致',
          '统一「共同空课对比」命名并合并至同一多课表对比网格弹窗；导入文件名课表时自动美化英文/默认导出名',
          '课表表头置顶金星外移至表格上边框外沿并缩小角标数字，修复切换课表时跨课表串星的问题',
          '任务栏「已过期」分组移至列表底部且不再置顶，组内按日期、时间与重要程度排序'
        ]
      },
      en: {
        title: 'Schedule menu headers, refined header stars, bottom overdue group & naming polish',
        items: [
          'Added "Switch Schedule" and "Manage & Tools" section headers to the schedule menu to match the export menu.',
          'Unified "Compare Free Slots" naming and entry into the shared multi-schedule modal; automatically prettified ugly default export filenames on import.',
          'Moved timetable header pinned stars cleanly onto the top border with a smaller count badge, and fixed cross-schedule star leaking.',
          'Moved the Overdue section to the bottom of Taskboard without pinning, sorted chronologically.'
        ]
      }
    },
    {
      version: '1.63.0',
      date: '2026-12-25',
      zh: {
        title: '全局升级为「任务栏」、多格式日历/备忘导入、表头置顶星星与多项体验修复',
        items: [
          '全局将「提醒」更名为「任务栏」并更换清单勾选图标；顶部筛选改为「全部 / 今天 / 本周 / 置顶」，移除快速输入框改为「新建任务」直达完整编辑弹窗',
          '任务栏按日固定展示「今天 / 明天 / 后天 / 大后天」并附日期小字，更远日期仅显示月日；置顶任务永远排在当日最上，其余按时间排序；已完成任务收在各自日期小标题内',
          '任务栏右上角新增导入按钮，支持自动识别 .ics（日历 VTODO/VEVENT）、.csv（滴答/Todoist/Notion/Excel）、.json 与 .md/.txt（Markdown/Obsidian Tasks/手机备忘录文本）',
          '修复划掉任务透出右滑底色、点击卡片右侧漏红及编辑日期按钮 ICON.calendar 显示 undefined 的问题；右滑仅保留无缝衔接的「删除」按钮，日期标签去掉边框并独立触感反馈，标题后新增对应颜色的重要程度小字',
          '课表星星移至顶部星期表头，按当天未完成置顶任务数量显示金星与右下角数字角标'
        ]
      },
      en: {
        title: 'Taskboard rename, universal calendar/memo import, header pinned stars & polish',
        items: [
          'Renamed Reminders to Taskboard globally with a new checklist icon; changed filters to All / Today / This Week / Pinned and replaced inline quick-add with a New Task button opening the full editor.',
          'Grouped Taskboard chronologically with Today / Tomorrow / Day After / In 3 Days subheadings plus date captions; pinned items always stay on top within their day, sorted by time, with completed items nested per day.',
          'Added an import button in the Taskboard header supporting .ics (calendar VTODO/VEVENT), .csv (TickTick/Todoist/Notion/Excel), .json, and .md/.txt (Markdown/Obsidian Tasks/notes).',
          'Fixed swipe-action bleed on tap/completion and the undefined date picker icon; simplified swipe reveal to a seamless Delete button, removed due-tag borders with isolated press feedback, and added colored priority labels beside titles.',
          'Moved golden reminder stars up to the timetable weekday header showing the count of unfinished pinned tasks for that day.'
        ]
      }
    },
    {
      version: '1.62.0',
      date: '2026-12-25',
      zh: {
        title: '独立提醒页上线：底栏重构、进度环正反馈、左滑快捷操作与高刷申请',
        items: [
          '底部导航重构为「课表 | 今日 | 提醒 | 个人」，新增独立「提醒」Tab 角标提示今日与已过期未完成数量；导入导出入口移至「个人」常用设置顶部、课表右上角 + 菜单与空课表大按钮',
          '全新独立「提醒」页采用时间轴清单布局：滑动药丸筛选（全部 / 今天 / 接下来 / 置顶）、快捷回车新增、已过期 / 今天 / 接下来 / 无日期 / 已完成分组',
          '完成正反馈升级：今日进度圆环与清空提示、明日待办轻预览、本周已完成累计统计、重要/置顶任务完成微光与星星弹跳动画',
          '手感细节升级：单条左滑露出「改明天 / 删除」（不误触滚动或切页）、点日期标签快捷改期、分层触感反馈',
          '课表时间格星星聚合显示（同时间段最多 1 颗星，多条显示数字角标）；Android 原生主动申请设备最高刷新率（90/120Hz）'
        ]
      },
      en: {
        title: 'Dedicated Reminders tab, progress ring feedback, swipe actions & high refresh rate',
        items: [
          'Reorganized bottom navigation to Timetable, Today, Reminders, and Profile with a live overdue/today badge on Reminders; moved Import & Export to the top of Profile, the Timetable + menu, and empty states.',
          'Added a timeline-based Reminders page with a sliding filter pill (All, Today, Upcoming, Pinned), inline quick-add bar, and clear chronological groups.',
          'Added positive completion feedback: Today progress ring, gentle all-done message with tomorrow preview, weekly completion summary, glow ring for key tasks, and star bounce animation.',
          'Added damped left-swipe actions (Move to Tomorrow / Delete) scoped to individual rows, quick due-date picker popover, and tiered haptic feedback.',
          'Aggregated timed reminder stars per timetable slot (max 1 star with count badge) and requested the highest supported display refresh rate (90/120Hz) on Android.'
        ]
      }
    },
    {
      version: '1.61.1',
      date: '2026-12-25',
      zh: {
        title: '285 所高校字段全量加固、未来提醒「接下来」分组与登录步骤引导',
        items: [
          '全量审计 285 所真实高校适配脚本，补全缺失包裹键（courses / courseInfo / Data / kcb / scheduleList）与字段别名（zcstr / building / classTime / weekStr / weeksStr）',
          '修复 AISchedule 标准格式被空错误对象短路未解析的问题，以及混合周次（如 1-4周,6-12周(双)）末尾单双周误伤前段的问题',
          '今日「备忘与提醒」新增相对时间标签（已过期 / 今天 / 明天 / 后天 / N 天后）与默认展开的「接下来（N）」分组，过几天的提醒一眼可见',
          'Android 教务登录页新增动态步骤引导条（登录 → 进入课表页 → 点完成），导出脱敏样本后提示可直接附带反馈'
        ]
      },
      en: {
        title: '285-school field audit fixes, upcoming reminders group & step-by-step login guide',
        items: [
          'Audited 285 real university adapters and added missing wrappers (courses, courseInfo, Data, kcb, scheduleList) and fields (zcstr, building, classTime, weekStr, weeksStr).',
          'Fixed AISchedule fallback short-circuiting and mixed week expressions (e.g. 1-4, 6-12 even) applying trailing parity to earlier ranges.',
          'Added relative due tags (Overdue / Today / Tomorrow / In N days) and an expanded Upcoming section in Today reminders.',
          'Added a live step-by-step URL hint bar inside the Android campus login overlay and clearer export feedback guidance.'
        ]
      }
    },
    {
      version: '1.61.0',
      date: '2026-12-25',
      zh: {
        title: '稳定性与安全修复：离线 OCR 双引擎兼容、空课对比与 WebDAV 加固',
        items: [
          '修复 Windows 桌面离线图片识别把连字符认成「一」导致节次、周次与教室解析错乱的问题，Windows OCR 与安卓 ML Kit 均能正确还原课表',
          '修复「双人空课对比」入口被重复定义遮蔽的问题，双人对比与多课表对比现可分别打开，并支持下拉切换课表与周次',
          'WebDAV 应用密码改为系统钥匙串 / 密钥库安全存储（网页端仅会话级），不再明文写入 localStorage；备份文件名拦截 ../ 路径穿越',
          '修复 PWA 离线缓存漏掉 WebDAV 脚本、云端恢复后状态提示不显示，以及桌面 OCR 可用性误判与异常提示'
        ]
      },
      en: {
        title: 'Stability & security fixes: offline OCR, free-slot compare & WebDAV hardening',
        items: [
          'Fixed Windows desktop offline OCR misreading hyphens as a Chinese numeral, which broke period, week and room parsing; both Windows OCR and Android ML Kit now restore timetables correctly.',
          'Fixed the two-person free-slot comparison entry being shadowed by duplicate cases; pair comparison and multi-schedule comparison now open separately, with working dropdowns.',
          'WebDAV passwords now use the system keychain / Keystore (sessionStorage on the web) instead of plaintext localStorage; backup filenames reject ../ path traversal.',
          'Fixed PWA offline cache missing webdav.js, missing status feedback after cloud restore, and desktop OCR availability / error handling.'
        ]
      }
    },
    {
      version: '1.60.0',
      date: '2026-12-25',
      zh: {
        title: '生态升级：WebDAV 多端同步、共同空课对比与桌面快捷方式',
        items: [
          '新增 WebDAV 多端同步（支持坚果云 / Alist / 群晖等），在「个人 → 备份与恢复」即可测试连接、上传备份与从云端恢复（密码仅存本机不进备份）',
          '新增「对比共同空课」弹窗：在「分享与导出」中叠加 2 张以上本地课表，一眼看清本周共同空闲、部分有课与满课分布',
          '新增 #import= / ?import= 链接分享码识别，打开分享链接自动跳转并预填分享码',
          'Android 新增桌面图标长按快捷方式：今日课程、新建提醒、导入课表一键直达'
        ]
      },
      en: {
        title: 'Ecosystem upgrade: WebDAV sync, free-slot comparison & app shortcuts',
        items: [
          'Added WebDAV multi-device sync (Jianguoyun / Alist / NAS) inside Settings → Backup & Restore with test, upload, and restore actions.',
          'Added "Compare free slots" modal in Share & Export to overlay multiple local schedules and highlight shared free periods.',
          'Added #import= / ?import= share link detection to prefill shared schedule codes automatically.',
          'Added Android launcher long-press shortcuts for Today, New Reminder, and Import Timetable.'
        ]
      }
    },
    {
      version: '1.59.5',
      date: '2026-12-25',
      zh: {
        title: '双引擎并行抓取合并、AISchedule 兼容与抓包实时计数',
        items: [
          '教务导入升级为双引擎并行合并：开源专属脚本与内置通用引擎同时运行，以专属脚本为主、通用引擎自动补缺去重，并提示补齐门数',
          '新增小爱课程表 AISchedule 标准解析格式兼容（自动拆分非连续节次），作为第三兜底合并源',
          'Android 教务登录页工具栏新增「已抓 N 条」实时计数提示，浏览课表加载完成即可放心读取',
          '抓包时自动识别并提示附带的考试安排记录，避免混入日常课表'
        ]
      },
      en: {
        title: 'Dual-engine timetable merge, AISchedule support & live capture badge',
        items: [
          'Upgraded campus import to run both community adapters and the built-in engine in parallel, merging missing courses with smart deduplication.',
          'Added AISchedule standard payload support with proper splitting of non-contiguous class sections.',
          'Added a live "N captured" badge on the Android campus login toolbar so you know when data is ready.',
          'Detected exam records inside captured responses and kept them out of regular class timetables.'
        ]
      }
    },
    {
      version: '1.59.4',
      date: '2026-12-25',
      zh: {
        title: '教务抓包防漏课全面加固与一键导出抓取数据回归',
        items: [
          '恢复并增强「导出抓取数据」按钮：成功导入后不再清空原始数据，在导入预览弹窗与导入卡片外层均可一键导出排查',
          '修复多接口/分页抓包互相覆盖与只取单响应的问题，合并全部命中的课表 JSON 与页面 HTML/日历遗漏课程',
          '修复已排时间地点（YPSJDD/sjdd）分号/换行被吞、逗号周次误切碎、尾部单双周遗漏及缺字段课程静默跳过等问题',
          'Android 抓包钩子按 URL+长度+摘要去重，含课表关键词的 JSON 大小上限提升至 1.2 MB'
        ]
      },
      en: {
        title: 'Hardened campus timetable capture & restored debug export',
        items: [
          'Restored and surfaced the "Export captured data" button in both the import preview modal and import card, keeping captured data even after partial success.',
          'Merged courses across multiple API responses, paginated same-URL calls, and HTML/FullCalendar fallbacks instead of keeping only one payload.',
          'Fixed YPSJDD/sjdd parsing for newlines/semicolons, comma-separated weeks, trailing odd/even parity, and added skipped course names to warnings.',
          'Updated Android capture hook deduplication and raised the timetable JSON limit to 1.2 MB.'
        ]
      }
    },
    {
      version: '1.59.3',
      date: '2026-12-25',
      zh: {
        title: '按需权限改造、四视图常驻缓存、冷启动主题对齐与多项体验补全',
        items: [
          '冷启动不再弹出强制权限墙；日历权限移出强制项改为按需申请，保留通知、精确闹钟与锁屏悬浮为开启提醒时的强制项',
          '新增四主视图常驻 DOM 缓存，纯切页复用已渲染节点并保留丝滑方向滑入，零重复重建',
          'Android 壳持久化上次主题色，冷启动首帧即对齐状态栏、导航栏与窗口底色，消除闪白/闪米色',
          '教务处手动输入栏新增一键「粘贴」按钮，自动清理换行空白并补全 https:// 与协议识别',
          '个人 → 备份与恢复新增 30 天未备份低调圆点轻提示，不打扰日常使用'
        ]
      },
      en: {
        title: 'Just-in-time permissions, cached views, themed cold start & UX polish',
        items: [
          'Removed mandatory permission wall on cold start; moved Calendar to optional just-in-time while keeping Notifications, Exact Alarm, and Lock Screen required when enabling reminders.',
          'Added persistent DOM caching across main views so tab switches reuse live nodes with smooth directional slide transitions.',
          'Persisted active theme background color in Android SharedPreferences so the first frame matches your theme with no flash.',
          'Added one-tap Paste button for manual academic portal URLs with whitespace cleanup and automatic https:// prefixing.',
          'Added a subtle 30-day backup reminder dot on Settings → Backup & Restore with zero popup interruption.'
        ]
      }
    },
    {
      version: '1.59.2',
      date: '2026-12-25',
      zh: {
        title: '恢复轻量毛玻璃质感与提醒收起零跳动补位动画',
        items: [
          '恢复弹窗、侧栏与抽屉的轻量毛玻璃效果（blur(4px–5px)），抽屉关闭滑出时自动关闭模糊以保持高帧率',
          '优化今日提醒完成与删除后的收起衔接：同步抵消列表 gap 间距并放缓至 480ms，下方条目丝滑依次补位无末尾跳动'
        ]
      },
      en: {
        title: 'Light frosted glass restored & zero-snap todo collapse',
        items: [
          'Restored soft frosted glass (blur(4px–5px)) across modals, sidebar, and detail sheet while pausing blur during sheet close.',
          'Synced row height and -5px gap collapse over 480ms so remaining reminders glide up smoothly with zero snap.'
        ]
      }
    },
    {
      version: '1.59.1',
      date: '2026-12-25',
      zh: {
        title: '修复课程详情抽屉回弹闪烁、笔尖涂抹划掉动画与常驻已完成栏',
        items: [
          '修复课程详情抽屉关闭回缩到最后突然弹出来又收回的闪烁问题，并去掉抽屉遮罩实时模糊以提升开关流畅度',
          '今日备忘/任务打勾动画改为更柔和缓慢的「手写笔尖涂抹划掉」（轻微倾斜加粗笔迹 + 纸片轻压，420ms）并平滑收起',
          '「已完成」折叠栏改为常驻显示（为空时显示 已完成（0）），消除首条完成或末条删除时的生硬跳变'
        ]
      },
      en: {
        title: 'Fixed detail sheet close flash, pen-scribble completion & persistent Completed section',
        items: [
          'Fixed the course detail sheet snapping open before closing and removed live backdrop blur on the sheet overlay for smoother drags.',
          'Slowed and softened todo completion with a hand-drawn angled brush strike-through and subtle card press.',
          'Made the Completed section permanently visible (showing Completed (0) when empty) to prevent layout jumps.'
        ]
      }
    },
    {
      version: '1.59.0',
      date: '2026-12-25',
      zh: {
        title: '黄色置顶星标与课表联动、精简教务卡片与全面流畅度优化',
        items: [
          '每日提醒/任务星标统一改为黄色，点击后自动在列表置顶',
          '定有日期和时间的提醒在课表对应日期与时段显示金色星星标记，点击直达今日页该任务详情',
          '精简「从教务系统导入」卡片为「选择学校」+「手动填写教务处地址」，点击后再展开系统类型、网址框与「进入网址」',
          '全局毛玻璃模糊半径降至 blur(3px)，精简弹窗大扩散阴影，保留磨砂质感同时显著降低 GPU 负载',
          'UI.tick() 仅在前台可见时运行；显式开启 Android WebView 硬件加速，长列表启用 content-visibility: auto 按需渲染'
        ]
      },
      en: {
        title: 'Yellow pin stars & timetable links, streamlined edu import & performance boost',
        items: [
          'Unified pinned reminder stars to gold-yellow and automatically moved newly pinned items to the top.',
          'Reminders with both date and time now show a golden star on the week grid that jumps straight to their detail sheet on Today.',
          'Streamlined the campus-system import card down to school picker + a single "Enter school URL manually" button.',
          'Lowered backdrop-filter blur to 3px and simplified large shadows to keep the frosted feel with lower GPU cost.',
          'Paused UI.tick() while backgrounded, forced hardware layer acceleration on Android WebView, and enabled content-visibility: auto on long lists.'
        ]
      }
    },
    {
      version: '1.58.8',
      date: '2026-12-25',
      zh: {
        title: '大数据课表导入压测与解析算法修复',
        items: [
          '修复周次表达式尾部带单/双周（如「1-8,10-16周(单)」）只作用于最后一段、以及纯「单周」「双周」「全周」「odd/even」识别为空的问题',
          '修复作息时间识别不支持全角冒号（08：00）以及将「午休 11:40-13:30」误算为一节课的问题',
          '修复小爱课程表导入时非法星期（day=0）被强制归入周一的问题'
        ]
      },
      en: {
        title: 'Large-scale timetable import stress-test & parser fixes',
        items: [
          'Fixed trailing odd/even parity only applying to the last week range, plus pure odd/even/all-week/English expressions returning empty.',
          'Fixed section-time detection for full-width colons (08：00) and skipped lunch/dinner break rows.',
          'Fixed AISchedule import clamping invalid day=0 to Monday instead of dropping it.'
        ]
      }
    },
    {
      version: '1.58.7',
      date: '2026-12-25',
      zh: {
        title: '修复长按拖动课程块被滚动中断与字段丢失问题',
        items: [
          '为拖拽过程补充 touch-action: none 与非被动 touchmove 拦截，防止原生滚动抢占触发 pointercancel',
          '拖拽期间让其他课程块穿透点击检测，确保虚线落位框精准吸附目标格子',
          '修复拖动后保存课程时丢失考勤、考试、待办与停课周次字段的隐患'
        ]
      },
      en: {
        title: 'Fixed course drag interruption & preserved course metadata on drop',
        items: [
          'Added touch-action: none and non-passive touchmove guard during drag so native scrolling no longer cancels the gesture.',
          'Disabled pointer-events on sibling blocks while dragging for accurate slot hit-testing.',
          'Preserved attendance, exam, task, and stoppedFrom fields when saving a dragged course.'
        ]
      }
    },
    {
      version: '1.58.6',
      date: '2026-12-24',
      zh: {
        title: '主题切换改为纯净交叉淡入（Cross-Fade）',
        items: [
          '移除圆形 clip-path 裁切扩散，改为 260ms 纯净柔光交叉淡入，自然耐看且全机型满帧不撕裂'
        ]
      },
      en: {
        title: 'Clean cross-fade theme transition',
        items: [
          'Replaced circular clip-path reveal with a clean 260ms cross-fade for smooth, artifact-free theme switches across all devices.'
        ]
      }
    },
    {
      version: '1.58.5',
      date: '2026-12-24',
      zh: {
        title: '修复红米/HyperOS 主题圆形揭示动画错位与首帧闪烁',
        items: [
          '改为纯 CSS 变量提前注入初始 clip-path: circle(0)，彻底消除转场第 1 帧闪出整屏新主题',
          '移除 ::view-transition 伪元素上的 object-fit: cover 与强制宽高，防止红米 WebView 快照错位撕裂',
          '原生状态栏/导航栏改色延后到转场结束后执行，并将扩散时长调回利落的 460ms'
        ]
      },
      en: {
        title: 'Fixed Redmi/HyperOS circular theme reveal glitches',
        items: [
          'Pre-set CSS clip-path variables before startViewTransition so frame 0 starts cleanly at circle(0).',
          'Removed object-fit: cover and forced dimensions on view-transition snapshots to prevent tearing on Redmi WebView.',
          'Deferred native status bar updates until transition finish and tuned duration to 460ms.'
        ]
      }
    },
    {
      version: '1.58.4',
      date: '2026-12-24',
      zh: {
        title: '移除高开销噪点模糊层、流畅收起提醒与放缓滑页节奏',
        items: [
          '移除全屏 SVG 噪点滤镜与背景 blur(8px)，切肤瞬间暂停子元素 transition，彻底解决纯黑与暮砂互切卡顿',
          '优化删除与划掉提醒收起动画（仅过渡高度与透明度，避免每帧重排边框与内边距），消除全屏卡顿',
          '放缓底部导航滑页节奏（240ms → 380ms，行程 ±14%），滑感更柔和流畅'
        ]
      },
      en: {
        title: 'Removed heavy noise/blur layers, lighter todo collapse & calmer tab slide',
        items: [
          'Removed full-screen SVG noise and background blur(8px), and paused child transitions during theme switches to eliminate dark/light lag.',
          'Simplified todo delete/complete collapse animations (height & opacity only) to prevent frame drops.',
          'Slowed bottom tab slide transition (240ms → 380ms, ±14% travel) for smoother motion.'
        ]
      }
    },
    {
      version: '1.58.3',
      date: '2026-12-24',
      zh: {
        title: '移除划掉底部弹幕、修复已完成删除计数与放缓切肤速度',
        items: [
          '划掉今日备忘/任务后不再弹出底部撤销弹幕，界面更清爽',
          '修复删除「已完成」栏内任务后计数不更新或空栏残留的问题（归零自动移除折叠栏）',
          '主页主题切换扩散速度放缓三倍（560ms → 1680ms）以提升视觉流畅度'
        ]
      },
      en: {
        title: 'Quiet todo completion, completed-list delete fix & slower theme reveal',
        items: [
          'Removed the bottom undo toast when checking off Today memos and tasks.',
          'Fixed the Completed section count and empty container remaining after deleting the last completed item.',
          'Slowed the circular theme reveal by 3× (560ms → 1680ms) for smoother visual flow.'
        ]
      }
    },
    {
      version: '1.58.2',
      date: '2026-12-24',
      zh: {
        title: '切肤跳过整页重建、修复斜向切页与一笔划掉备忘动画',
        items: [
          '主题切换在非设置页直接切换 CSS 变量，跳过 View Transition 帧内的整页重建，扩散动画更顺滑',
          '修复底部导航切页时因平滑回顶造成的「往左上/右上刷新」斜向错觉，改为纯水平切换',
          '今日备忘/待办勾选新增高帧率「一笔从左向右划掉」标题动画（纯 GPU scaleX）及紧凑收起衔接',
          '优化删除提醒后的塌缩补位衔接（缩短空档并增加空状态淡入）'
        ]
      },
      en: {
        title: 'Smoother theme reveal, pure horizontal tab slide & ink strike-through',
        items: [
          'Skipped redundant full DOM rebuilds inside theme view transitions outside Settings for smoother reveals.',
          'Fixed diagonal upper-left/right tab switch drift caused by smooth scroll-to-top.',
          'Added a GPU scaleX left-to-right strike-through stroke animation and smooth collapse when completing todos.',
          'Tightened reminder delete collapse timing with a soft fade-in for the empty state hint.'
        ]
      }
    },
    {
      version: '1.58.1',
      date: '2026-12-24',
      zh: {
        title: '真正圆形揭示切肤、删课分帧轻画布与纯 GPU 滑页优化',
        items: [
          '主题切换改回真正的圆形揭示（老主题在外、新主题在内实时扩散），放缓至 680ms 并放大终止半径，消除先遮盖再显示与右下角色块残留',
          '删除课程改为错开一帧启动独立紧贴小画布（清屏面积降 10–15 倍，总粒子封顶 420），显著提升删课流畅度',
          '底部导航切页滑动去掉 opacity 混合重绘，仅动画纯 GPU transform: translate3d(±18%)，降低 Android WebView 掉帧'
        ]
      },
      en: {
        title: 'True circular theme reveal, per-block mini canvas & GPU-only tab slide',
        items: [
          'Restored true circular reveal (old theme outside, new theme inside) slowed to 680ms with oversized radius to avoid corner artifacts.',
          'Deferred course-delete dust by one frame using per-block tight canvases (10–15× less clear area, 420 total particle cap).',
          'Removed opacity blending from bottom tab slides in favor of pure GPU translate3d(±18%) for smoother WebView frames.'
        ]
      }
    },
    {
      version: '1.58.0',
      date: '2026-12-24',
      zh: {
        title: '彻底解决切肤与粒子卡顿、消除启动闪屏及导入全流程优化',
        items: [
          '重构主题切换为纯 GPU 合成层圆形波纹（移除 startViewTransition 整屏截屏），彻底解决严重卡顿与右下角撕裂色块',
          '优化粉尘消散性能：改为局部包围盒清屏、4 透明度桶零分配数组、dpr 封顶 1.25（待办 420–520 / 课程块 540–680 颗），满帧细腻不卡顿',
          '修复每次重新进入软件时的闪屏问题（移除启动纯白状态栏闪烁，前台恢复仅在日期/周次变化时局部刷新）',
          '导入预览新增 7 列缩略周课表、异常行置顶并折叠正常课程，支持一键合并同名与全学期/单/双周快捷切换',
          '导入作息步骤支持保存与复用「我的作息」模板；导入完成后支持一键撤销新建课表，并给出非阻塞收尾卡（开启提醒 / 小组件 / 跳过）'
        ]
      },
      en: {
        title: 'Silky GPU theme wave, lag-free dust dissolve, resume flash fix & import polish',
        items: [
          'Replaced View Transition screenshots with a GPU-composited circular wave overlay to eliminate lag and bottom-right tearing.',
          'Optimized dust dissolve with dirty-rect clearing, 4-bucket zero-allocation arrays, and dpr capped at 1.25 for steady 60fps.',
          'Fixed app launch/resume flicker by removing the white status bar flash and skipping redundant full rebuilds on resume.',
          'Added a 7-column mini preview grid, collapsed normal rows behind flagged ones, one-tap duplicate merge, and quick week chips.',
          'Added reusable "My schedule" section template, undo toast after import, and a non-blocking finish card (reminders / widget / skip).'
        ]
      }
    },
    {
      version: '1.57.5',
      date: '2026-12-24',
      zh: {
        title: '隐藏全部滚动条、微信级原生 1:1 滚动与滑页切页动画',
        items: [
          '全局隐藏页面、弹窗与列表的右侧滚动条（含 Android WebView 原生滚动条）',
          '移除人工 JS 滑动限速拦截，恢复系统原生 1:1 跟手与物理抛掷惯性（参考微信滑动灵敏度）',
          '底部导航切换动画升级为更干脆的左右滑页衔接（translateX 30% 平滑滑入，保持高清晰度）'
        ]
      },
      en: {
        title: 'Hidden scrollbars, native 1:1 scrolling & crisp page-slide transitions',
        items: [
          'Hidden vertical and horizontal scrollbars globally across pages, modals, lists, and Android WebView.',
          'Removed artificial JS scroll damping so scrolling uses native 1:1 tracking and system momentum.',
          'Upgraded bottom tab transitions to a crisp horizontal page-slide glide.'
        ]
      }
    },
    {
      version: '1.57.4',
      date: '2026-12-24',
      zh: {
        title: '极致粉尘消散、课程同色消散、涟漪定位修复与实色课程块',
        items: [
          '粉尘消散升级为 TypedArray + 10 透明度分桶，按面积自适应 2,800–6,200 颗超微粉尘，更细腻且流畅',
          '删除课程新增与提醒相同的粉尘消散特效，颜色直接取对应课程块颜色，并局部刷新棋盘不闪屏',
          '修复选择课表菜单与提醒星标等点击时涟漪逃逸到顶部的问题（补齐定位与裁剪，并加防逃逸守卫）',
          '柔化底部导航栏图标切换动画曲线；预设课程色盘选中增加高亮边框与「已选用」徽标',
          '课程块改为 100% 实色混底，不再透出下方「今日」列底色条纹'
        ]
      },
      en: {
        title: 'Ultra-fine dust dissolve, course-colored burst, ripple fix & solid blocks',
        items: [
          'Upgraded dissolve engine to TypedArray + 10-bucket alpha batching (2,800–6,200 ultra-fine particles scaled by area).',
          'Added matching course-colored dust dissolve on course deletion with flicker-free board refresh.',
          'Fixed ripples escaping to top ancestors on popup menu items, todo rows, and pin stars.',
          'Softened bottom navigation icon easing and added clear border + "Selected" badge for active course palettes.',
          'Switched course blocks to solid opaque tints so the Today column stripe no longer bleeds through.'
        ]
      }
    },
    {
      version: '1.57.3',
      date: '2026-12-24',
      zh: {
        title: '全局动效细节升级：方向感知切页、抽屉阻尼与统一弹窗进出场',
        items: [
          '底部导航切换增加方向感知轻微滑入（按 Tab 左右顺序决定滑入方向）',
          '主题圆形扩散转场边缘叠加极细柔光环，衔接更自然',
          '课程详情抽屉统一遮罩与位移曲线，下拉超过关闭阈值增加柔和阻尼',
          '今日页完成待办时增加打勾、划掉与行高收起衔接动画',
          '所有居中弹窗统一使用无过冲阻尼进出场动画（含 140ms 关闭淡出）'
        ]
      },
      en: {
        title: 'Motion polish: directional tab transitions, sheet damping & unified modals',
        items: [
          'Added subtle directional slide transitions when switching between bottom navigation tabs.',
          'Added a faint glowing ring along the circular theme reveal edge for a smoother handoff.',
          'Unified course detail sheet and backdrop easing with gentle drag damping past the dismiss threshold.',
          'Added checkmark pop, strikethrough, and row-collapse transition when completing Today todos.',
          'Unified centered modals with no-overshoot enter/exit animations including a 140ms fade-out on close.'
        ]
      }
    },
    {
      version: '1.57.2',
      date: '2026-12-24',
      zh: {
        title: '主题切换圆形扩散转场、根治同页闪白与波浪微粒消散',
        items: [
          '点击右上角切换主题时新增从按钮中心向外圆形扩散的流畅转场动画（基于 View Transition API，老内核与减少动效自动直切）',
          '根治同页刷新的整屏闪白：viewIn 淡入动画仅在真正切换页面时播放；拖动课程落位改为局部更新棋盘',
          '删除提醒粒子消散升级为 2,500 颗纯主题色波浪式微粒尘埃（8 透明度分桶批量绘制，更细腻更流畅）',
          '精简底部黑色轻提示，仅保留报错/警告与带「撤销」按钮的提示；去掉周视图正在上课的额外双层边框高亮'
        ]
      },
      en: {
        title: 'Circular theme reveal, flicker fix & wave dust dissolve',
        items: [
          'Added a smooth circular reveal transition radiating from the theme toggle button (View Transition API with graceful fallback).',
          'Eliminated same-page full-screen flicker by scoping viewIn animation to actual view switches and settling dragged courses in-place.',
          'Upgraded reminder delete dissolve to 2,500 pure accent-colored wave dust particles with 8-bucket alpha batching.',
          'Silenced routine bottom dark toasts (keeping warnings and undo actions) and removed the extra double border on in-session week blocks.'
        ]
      }
    },
    {
      version: '1.57.1',
      date: '2026-12-24',
      zh: {
        title: '补齐设置卡片圆角边框与更细腻的纯主题色尘埃粒子',
        items: [
          '修复设置页卡片外层圆角缺失灰色边框的问题，将外边框统一移到卡片容器并收紧圆角',
          '提醒删除消散粒子体积再缩至四分之一、数量翻 4 倍（1248 颗），精确解析并统一使用纯主题色绘制'
        ]
      },
      en: {
        title: 'Complete settings card corner borders & finer accent-only dust particles',
        items: [
          'Fixed missing gray borders on the outer rounded corners of Settings cards by moving the border onto the card container.',
          'Reduced delete dissolve particle area to one-quarter and quadrupled count to 1,248 using the exact resolved theme accent color.'
        ]
      }
    },
    {
      version: '1.57.0',
      date: '2026-12-24',
      zh: {
        title: '模块拆分、备忘按课表隔离与安卓逻辑测试',
        items: [
          '拆分前端与样式模块：ui.js 按功能拆分为 ui.js / ui-import.js / ui-settings.js / ui-ai.js / ui-gestures.js / ui-actions.js，app.css 拆分为 8 个样式文件，版本公告独立为 release-notes.js（单文件版与功能不变）',
          '备忘与提醒改为按课表隔离：切换课表后只显示当前课表的待办，删除课表时一并清理其待办；旧数据自动归入当前课表',
          '版本更新公告改为中英双语数据：英文界面直接读取内置英文公告，不再依赖运行时翻译匹配',
          '修复关闭「动态反馈」或系统开启「减少动态效果」后删除待办仍播放粒子消散动画的问题',
          '新增安卓原生纯逻辑（Content-Range 解析、ZIP 魔数校验、文件名清洗、闹钟请求码）自动化测试并接入 CI'
        ]
      },
      en: {
        title: 'Modular split, per-timetable memos & Android logic tests',
        items: [
          'Split the frontend and styles into modules: ui.js is now split into ui.js / ui-import.js / ui-settings.js / ui-ai.js / ui-gestures.js / ui-actions.js, app.css into 8 stylesheets, and release notes live in release-notes.js (single-file build and behavior unchanged)',
          'Memos & reminders are now scoped per timetable: switching timetables only shows that timetable\'s to-dos, deleting a timetable removes its to-dos, and legacy data is migrated to the current timetable',
          'Release notes are now bilingual data: the English UI reads built-in English notes directly instead of runtime translation matching',
          'Fixed todo delete particles still playing when "Motion effects" is off or the system prefers reduced motion',
          'Added automated tests for pure Android native logic (Content-Range parsing, ZIP magic check, filename sanitizing, alarm request codes) wired into CI'
        ]
      }
    },
    {
      version: '1.56.24',
      date: '2026-12-24',
      zh: {
        title: '列表排版节奏优化与课程详情局部无闪更新',
        items: [
          '收紧设置、今日待办与导入导出卡片的内外边距节奏，设置分组补齐清晰细边框与紧凑圆角',
          '课程详情中的一键缺勤、展开缺勤上限与调整上限改为局部 DOM 更新，不再重建整个抽屉'
        ]
      },
      en: {
        title: 'Tighter card rhythm & flicker-free attendance updates',
        items: [
          'Tightened padding and spacing rhythm across Settings, Today todos, and Transfer cards with crisp grouped hairlines.',
          'Updated attendance toggling and limit controls inside the course detail sheet in-place without rebuilding the modal.'
        ]
      }
    },
    {
      version: '1.56.23',
      date: '2026-12-24',
      zh: {
        title: '实色稳重质感、阻尼按压与滑动/底栏修复',
        items: [
          '卡片表面改为高不透明实色并去掉普通卡片的冷色悬浮阴影，改用清晰细边区分层次',
          '全局按压与切换动画由 Q 弹过冲改为无过冲阻尼曲线，并收敛按压缩放幅度',
          '修复今日页面左右滑动待办卡片时页面抽搐的问题（增加 pan-y 锁轴与横向裁剪）',
          '彻底修复底部导航栏重复点击当前页时 CSS :active 仍触发回弹的问题'
        ]
      },
      en: {
        title: 'Solid surfaces, damped motion & swipe/tab fixes',
        items: [
          'Switched card surfaces to solid fills and removed cold floating shadows in favor of crisp hairlines.',
          'Replaced bouncy overshoot easing with grounded no-overshoot damping and subtler press scales.',
          'Fixed horizontal jitter when swiping across todo cards on the Today view with pan-y locking and overflow clipping.',
          'Fixed active bottom tab still bouncing via CSS :active when tapped repeatedly.'
        ]
      }
    },
    {
      version: '1.56.22',
      date: '2026-12-24',
      zh: {
        title: '修复时间滚轮空白、细腻尘埃消散与提醒按压回弹',
        items: [
          '修复展开提醒时间滚轮时因隐藏态提前锁定导致空白的问题，默认定位到当前时间',
          '删除粒子消散改为单画布微粒尘埃（312 颗、尺寸缩至四分之一、动画放缓至 1.55 秒），保持主题色且更流畅',
          '补齐提醒条与置顶星标的按压弹簧回弹效果',
          '底部导航栏重复点击当前页时不再刷新页面，也不触发涟漪、回弹和震动'
        ]
      },
      en: {
        title: 'Time wheel fix, fine dust dissolve & reminder press-spring',
        items: [
          'Fixed time wheel staying blank when initialized while hidden; now snaps cleanly to the current time on open.',
          'Switched delete dissolve to a single-canvas 312-particle fine dust burst (1/4 size, slower 1.55s curve) in the theme accent color.',
          'Added spring press-scale feedback to reminder rows and pin star buttons.',
          'Re-tapping the active bottom navigation tab is now a complete no-op with no refresh, ripple, scale, or haptic.'
        ]
      }
    },
    {
      version: '1.56.21',
      date: '2026-12-24',
      zh: {
        title: '主题色粒子消散、修复滚轮初显与主题色日历',
        items: [
          '删除粒子消散增加到 52 颗并统一使用当前主题色，适当延长并优化消散与补位动画曲线',
          '修复新建提醒展开时间滚轮时初始空白的问题，并将默认初始时间设为当前时间',
          '日期选择改为内置主题色迷你日历（支持切月、今天标圈、清除），不再弹出系统默认日历'
        ]
      },
      en: {
        title: 'Accent-colored particles, wheel init fix & themed mini calendar',
        items: [
          'Increased dissolve particles to 52 in the current theme accent with a longer, smoother easing curve.',
          'Fixed blank initial frame when opening the time wheel and defaulted it to the current local time.',
          'Replaced the native date picker with a built-in themed mini calendar (month navigation, today ring, clear).'
        ]
      }
    },
    {
      version: '1.56.20',
      date: '2026-12-24',
      zh: {
        title: '提醒编辑去表盘改滚轮、深色等级高亮与粒子消散删除',
        items: [
          '重要等级选中改为深色高对比样式（普通主题色 / 重要深琥珀 / 紧急深红），不再用浅色',
          '移除日期与时间快捷选项；置顶改为星星按钮；提醒条同步接入与课程块相同的按压回弹与涟漪触感',
          '去掉系统时钟表盘弹窗，改用更顺手的内置「时 / 分」滚轮选择时间',
          '修复长按删除确认按钮文字异常；删除确认改为轻量浮动小菜单，并新增粒子消散与列表平滑补位动画（不刷新全屏）'
        ]
      },
      en: {
        title: 'Dark priority highlight, wheel time picker & particle-dissolve delete',
        items: [
          'Priority buttons now highlight with dark high-contrast fills (accent / amber / red).',
          'Removed quick date/time chips; switched pin toggle to a star icon and matched reminder rows to course press/ripple haptics.',
          'Replaced the native clock dial with a built-in Hour / Minute scroll wheel.',
          'Fixed the delete-confirm button label bug, switched to a compact floating popover, and added particle-dissolve + smooth slide-up reflow on delete.'
        ]
      }
    },
    {
      version: '1.56.19',
      date: '2026-12-24',
      zh: {
        title: '备忘详情与编辑弹窗化，取消无谓整页刷新并支持长按删除',
        items: [
          '只有点击待办前的圆圈才标记完成，点击本体打开类似课程详情的底抽屉（无临时调整按钮）',
          '新建与编辑提醒改为独立弹窗（标题/内容/重要等级/快捷日期时间/置顶），移除右侧叉号改为长按条目删除',
          '优化置顶与等级切换交互：原地更新状态不再触发整页刷新'
        ]
      },
      en: {
        title: 'Memo detail sheet & edit modal, in-place state toggles & long-press delete',
        items: [
          'Only tapping the checkbox completes an item; tapping the body opens a clean bottom-sheet detail view.',
          'Added a dedicated New/Edit Reminder modal with quick date & time chips; removed the row delete button in favor of long-press delete.',
          'Pin and priority controls now update DOM state in place without full-page re-renders.'
        ]
      }
    },
    {
      version: '1.56.18',
      date: '2026-12-24',
      zh: {
        title: '今日页升级独立任务栏，选校字母条自适应显示',
        items: [
          '「今日」页升级「备忘与提醒」独立任务栏：支持随手记与课程备忘统一管理，可直接快速添加、置顶及设置普通/重要/紧急优先级',
          '支持点击划掉动画、底部「已完成」折叠栏与 3.6 秒一键撤销提示',
          '备忘填写日期与具体时间后自动接入安卓系统闹钟，到点弹出通知提醒',
          '「选择学校」右侧 A–Z 字母索引条改为自适应容器高度，刚好完整显示不滚动不裁切'
        ]
      },
      en: {
        title: 'Today view gets standalone task bar & A–Z index bar auto-fits screen',
        items: [
          'Upgraded Today "Memos & reminders" into a unified task bar combining quick memos and course tasks with pin and priority levels.',
          'Added strikethrough completion animation, collapsible Completed section, and 3.6s Undo toast.',
          'Memos and tasks with a due date and time now schedule real Android system notification alarms.',
          'The right-side A–Z index bar in School Picker now scales to fit all 26 letters without scrolling or clipping.'
        ]
      }
    },
    {
      version: '1.56.17',
      date: '2026-12-24',
      zh: {
        title: '优化选校交互与备份卡片排版',
        items: [
          '进入「选择学校」不再自动弹出软键盘；移除列表中的分组字母头，放宽右侧字母索引间距',
          '滑动学校列表时，右侧字母索引高亮同步跟随当前首字母',
          '重新编排「备份与恢复」卡片内边距、说明与按钮布局，视觉更整齐'
        ]
      },
      en: {
        title: 'Polished school picker scroll tracking & Backup card layout',
        items: [
          'Stopped auto-focusing the search box on opening School Picker; removed inline letter headers and widened A–Z index spacing.',
          'The right-side A–Z index highlight now follows the current group as you scroll.',
          'Re-laid out the Backup & Restore card with proper padding, centered dropzone, and aligned restore action.'
        ]
      }
    },
    {
      version: '1.56.16',
      date: '2026-12-24',
      zh: {
        title: '选择学校去热门与索引滑动，备份卡片对齐',
        items: [
          '「选择学校」移除热门学校栏，右侧字母索引支持按住快速滑动定位；没找到学校可直接手动输入教务处地址',
          '修复「备份与恢复」卡片选择文件的虚线框与文字重叠错位',
          '修复选择学校全屏弹层四周留白'
        ]
      },
      en: {
        title: 'School picker drops popular bar & adds index slide, backup card aligned',
        items: [
          'Removed the popular-schools bar from the school picker; the right-side index now supports press-and-slide, and you can enter the system URL manually if your school is missing.',
          'Fixed the dashed file-picker box overlapping its text in the Backup & Restore card.',
          'Fixed the extra margin around the fullscreen school picker overlay.'
        ]
      }
    },
    {
      version: '1.56.15',
      date: '2026-12-24',
      zh: {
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
      en: {
        title: 'WeChat QR warning, fullscreen school picker, top-bar dropdown menus & Backup moved to Profile',
        items: [
          'Added a dismissible yellow banner on Android edu login pages when WeChat QR login is detected, guiding users to password login.',
          'Made the school picker fullscreen with A–Z pinyin grouping, right-side index bar, and relevance-first search results.',
          'Removed top-right Search button and turned Export, Add, and Schedule Switcher into floating dropdown menus.',
          'Trimmed Appearance & Display by removing Grid Size and Custom Colors panels (keeping Palette).',
          'Moved Backup & Restore from Transfer to a dedicated Profile entry, removed the bottom backup card, and deduplicated the Data panel.',
          'Added an accuracy reminder banner for image-imported schedules inside the review modal.'
        ]
      }
    },
    {
      version: '1.56.14',
      date: '2026-12-24',
      zh: {
        title: '修复教务登录页误报，向导布局更顺手',
        items: [
          '修复教务登录页还没登录就误提示「已检测到课表」，只有真正抓到课表或课表接口才提示',
          '开学日期卡片整合上周一/本周一/下周一快捷按钮，底部按钮单行且「下一步」更醒目'
        ]
      },
      en: {
        title: 'Fixed false timetable detection on the login page and streamlined the setup wizard layout',
        items: [
          'Fixed the green "timetable ready" hint appearing before sign-in — it now only shows when the page or API actually contains a timetable.',
          'Moved the Last/This/Next Monday shortcuts into the start-date card, and put the footer buttons on one row with a larger, right-aligned "Next".'
        ]
      }
    },
    {
      version: '1.56.13',
      date: '2026-12-24',
      zh: {
        title: '账号同步冲突可合并上传',
        items: [
          '上传遇到「另一台设备改过云端」时，新增「合并后上传」：云端与本机的新增都会保留，不用再二选一覆盖丢数据',
          '冲突弹窗还提供「用本机覆盖云端」「用云端覆盖本机」，按需选择'
        ]
      },
      en: {
        title: 'Account sync conflicts can now be merged on upload',
        items: [
          'When upload hits "another device changed the cloud", the new "merge then upload" keeps additions from both sides instead of overwriting one.',
          'The conflict dialog also offers "overwrite cloud with this device" and "overwrite this device with cloud".'
        ]
      }
    },
    {
      version: '1.56.12',
      date: '2026-12-24',
      zh: {
        title: '修复视觉网格脏数据与非连续节次误合并',
        items: [
          '修复坐标定位解析在缺失节次信息时把脏数据误解析成周一第 1 节的问题',
          '修复小爱/第三方课表把不连续节次（第 1、3、5 节）误合并成连续大块的问题'
        ]
      },
      en: {
        title: 'Fixed visual-grid dirty data and non-contiguous period merging',
        items: [
          'Fixed coordinate-based parsing misreading entries with missing period info as Monday period 1.',
          'Fixed AISchedule / third-party imports merging non-contiguous periods (e.g. 1, 3, 5) into one continuous block.'
        ]
      }
    },
    {
      version: '1.56.11',
      date: '2026-12-23',
      zh: {
        title: '爱发电按钮换为品牌紫色与专属图标',
        items: [
          '「去爱发电支持」按钮改为爱发电品牌紫色，并配上与 GitHub 按钮对齐的专属线描图标'
        ]
      },
      en: {
        title: 'Styled Afdian button in brand purple with custom icon',
        items: [
          'Updated the Afdian support button to brand purple (#946CE6) with a matching line icon.'
        ]
      }
    },
    {
      version: '1.56.10',
      date: '2026-12-23',
      zh: {
        title: '「支持作者」新增爱发电入口',
        items: [
          '「支持作者」卡片中新增「去爱发电支持（图穷匕见）」按钮，位于「反馈问题」上方',
          'GitHub README 挂上爱发电主页与商品链接'
        ]
      },
      en: {
        title: 'Added Afdian support link in Support section',
        items: [
          'Added an Afdian support button right above Feedback in the Support card.',
          'Linked Afdian creator homepage and support item in the GitHub README.'
        ]
      }
    },
    {
      version: '1.56.9',
      date: '2026-12-23',
      zh: {
        title: '单节调时间默认顺延后续节次，并加固 FullCalendar 标题匹配',
        items: [
          '单节时间调整弹窗里的「同步顺延本时段后续节次」改为默认勾选，且只改结束时间也会自动带动本时段后续节次顺延',
          '加固 FullCalendar fc-title 类名边界匹配，避免被外层包装容器误匹配'
        ]
      },
      en: {
        title: 'Default ripple-shift for subsequent periods & hardened FullCalendar title selector',
        items: [
          '"Shift following periods in this block" is now checked by default and also reacts to end-time-only edits.',
          'Hardened FullCalendar fc-title class-boundary matching so outer wrapper divs cannot hijack titles.'
        ]
      }
    },
    {
      version: '1.56.8',
      date: '2026-12-23',
      zh: {
        title: '完成计划表：备忘与提醒统一命名，移除个人页回到顶部按钮',
        items: [
          '课程详情卡片里的「作业 / 实验备忘」及「今日」页对应标题统一改为「备忘与提醒」',
          '移除「个人」页面里的「回到顶部」悬浮按钮，页面更清爽'
        ]
      },
      en: {
        title: 'Unified "Memos & reminders" label & removed back-to-top button on Profile',
        items: [
          'Renamed "Homework / Lab Memos" and the Today tasks section to "Memos & reminders".',
          'Removed the floating back-to-top button from the Profile/Settings page.'
        ]
      }
    },
    {
      version: '1.56.7',
      date: '2026-12-23',
      zh: {
        title: '修复服务大厅 FullCalendar 课表只抓到每天第一节课的问题',
        items: [
          '修复 FullCalendar 事件匹配正则：不再误匹配外层 fc-event-container 容器，完整导入全天上午 / 下午 / 晚上所有课程与作息时间'
        ]
      },
      en: {
        title: 'Fixed FullCalendar parser only importing the first class of each day',
        items: [
          'Fixed FullCalendar event selector so it no longer swallows outer fc-event-container wrappers, importing all morning, afternoon & evening courses and period times.'
        ]
      }
    },
    {
      version: '1.56.6',
      date: '2026-12-23',
      zh: {
        title: '修复导入导出页从「备份与恢复」往回滑动手势易中断问题',
        items: [
          '修复导入导出页横向滑动手势：补齐视口与面板 touch-action: pan-y、方向锁、pointer capture 及手势取消兜底，从「备份与恢复」拖回「分享与导出」更顺滑'
        ]
      },
      en: {
        title: 'Fixed interrupted swipe gesture from Backup back to Share & Export',
        items: [
          'Hardened Transfer horizontal swipe with touch-action: pan-y on viewport/panes, axis locking, pointer capture, and cancel fallback.'
        ]
      }
    },
    {
      version: '1.56.5',
      date: '2026-12-23',
      zh: {
        title: '作息时间确认直接摊开，识别自动拆连堂且不再误吞午休',
        items: [
          '导入向导「确认上课时间」直接展开「上午 / 下午 / 晚上」开始时间、节数与时长设置，不再藏在折叠面板里',
          '改进节次时间识别：过滤异常时长噪声，遇到合并写的连堂时间（如 08:00–09:40）自动按 10 分钟课间拆成两节单节',
          '修复教务作息反推：默认单节时长改为 45 分钟，无锚点跨越午休/晚饭时不再硬推吃掉休息时间，时段切分优先按大空档判断'
        ]
      },
      en: {
        title: 'Expanded period-time setup, auto-split double blocks & fixed lunch-break gap detection',
        items: [
          'Expanded Morning / Afternoon / Evening start times, counts and durations directly in the post-import confirmation step.',
          'Improved period detection: filters invalid duration noise and splits merged double-period ranges (e.g. 08:00–09:40) into single periods.',
          'Fixed inferred school schedules: 45-min default duration, stops guessing across unanchored lunch/dinner breaks, and splits segments by large gaps.'
        ]
      }
    },
    {
      version: '1.56.4',
      date: '2026-12-23',
      zh: {
        title: '预埋本地情境感知引擎，回调导入向导下午/晚上默认上课时间',
        items: [
          '新增纯本地情境感知模块（剪贴板识别分享码/教务网址、通知关键词解析调课/停课/换教室/考试），默认全部关闭且暂不开放开关',
          '统一导入向导「按时段快速生成」与开课预设的下午/晚上默认开始时间为 13:30 / 19:00，与默认作息保持一致'
        ]
      },
      en: {
        title: 'Added dormant local context engine & aligned import afternoon/evening defaults',
        items: [
          'Added on-device context parser (clipboard share codes / school URLs and schedule-change notice keywords), all disabled by default with no UI switches yet.',
          'Aligned import wizard quick-generator and presets to default afternoon/evening starts of 13:30 / 19:00.'
        ]
      }
    },
    {
      version: '1.56.3',
      date: '2026-12-23',
      zh: {
        title: '细节打磨：课程抽屉顺滑下拉、缺勤上限可调与忽略周六日开关',
        items: [
          '课程详情更清爽：去掉右上角关闭叉号；缺勤计数紧跟课程名且去掉外圈，点击即可调整缺勤提醒上限',
          '快捷调整归位：「提前一周 / 推后一周 / 此后停课」移入「只改这一次」弹层，课程已过往周次也可使用',
          '顺滑抽屉动画与顶栏居中：课程详情新增跟手下拉与关闭动画；导入导出页顶栏选项文字微调垂直居中',
          '新增「忽略周六日」设置开关（默认关闭），可在「个人 → 外观与显示 → 显示星期」按需开启'
        ]
      },
      en: {
        title: 'UI polish: smooth sheet swipe-down, editable absence limit & hide-weekends toggle',
        items: [
          'Cleaner course details: removed top-right close button; borderless absence count sits beside the title and opens limit adjustment on tap.',
          'Moved Shift/Stop buttons into the single-occurrence modal; available even when no upcoming weeks remain.',
          'Added smooth drag-down and slide-out animation for the detail sheet, and optically centered Transfer tab labels.',
          'Added "Hide weekends" toggle in Settings (off by default) under Appearance & Display → Visible days.'
        ]
      }
    },
    {
      version: '1.56.2',
      date: '2026-12-23',
      zh: {
        title: '修复版本检测被过期镜像截断导致检查不出更新',
        items: [
          '修复版本检测竞速漏洞：过期 CDN 镜像（@main/package.json）不再提前中断 GitHub / npmmirror / jsDelivr 数据接口，新增轻量 /releases/latest 优先源',
          '防止旧版本污染缓存：本地版本缓存只在新版本号不低于已缓存版本时才更新'
        ]
      },
      en: {
        title: 'Fixed update check returning stale cached versions',
        items: [
          'Fixed update-check race: stale CDN mirrors (@main/package.json) can no longer short-circuit GitHub / npmmirror / jsDelivr data APIs; added lightweight /releases/latest source.',
          'Prevented cache downgrades: local version cache only updates when the fetched version is newer or equal.'
        ]
      }
    },
    {
      version: '1.56.1',
      date: '2026-12-23',
      zh: {
        title: '精简课程详情卡片：融合快捷调整、一键标记缺勤与考试信息内置',
        items: [
          '课程详情更清爽：「提前一周 / 推后一周 / 此后停课」并入「临时调整」区并移除说明废话；底栏仅保留编辑 / 复制 / 删除',
          '一键缺勤标记：课程名右侧显示累计缺勤数，课程信息卡片右下角新增「缺勤 / 已缺勤」切换按钮，再点即可取消',
          '考试信息融入顶部课程栏：有考试安排时自动作为课程信息最后一栏显示，未设置时不再占位，保留「作业 / 实验备忘」'
        ]
      },
      en: {
        title: 'Streamlined course details: merged quick actions, one-tap absent toggle & inline exam row',
        items: [
          'Cleaner details: moved Shift/Stop pills into Temporary Changes and removed filler text; footer keeps Edit/Copy/Delete.',
          'One-tap absent toggle: cumulative absence badge next to the title with a toggle pill at the bottom-right of the info card.',
          'Inline exam row: shown as the last line of the info card only when set; keeps Homework & Lab Tasks collapsible.'
        ]
      }
    },
    {
      version: '1.56.0',
      date: '2026-12-23',
      zh: {
        title: '导入导出页支持左右滑动切换与主题色滑块标签',
        items: [
          '导入导出三页支持左右滑动无缝切换：顶部「导入课表 / 分享与导出 / 备份与恢复」滑块跟随手指同步移动',
          '点击顶部标签改为整体平滑滑动切换，选中态改用主题色实底白字，层次清晰一眼可辨'
        ]
      },
      en: {
        title: 'Swipeable import/export tabs with theme-colored sliding pill',
        items: [
          'Swipe horizontally between Import, Share & Export, and Backup & Restore while the top tab indicator follows your finger.',
          'Tapping a top tab smoothly slides the entire view, with a crisp theme-colored active pill and white label.'
        ]
      }
    },
    {
      version: '1.55.3',
      date: '2026-12-23',
      zh: {
        title: '彻底移除底栏毛玻璃，拖动课程块精简为纯虚线落点框',
        items: [
          '彻底移除底部导航栏毛玻璃背景（backdrop-filter），改为纯色实底',
          '拖动课程块取消跟随的虚化课程块，只保留原位置轻淡提示与目标位置完整跨度虚线框'
        ]
      },
      en: {
        title: 'Solid tabbar & clean dashed drop-preview dragging',
        items: [
          'Removed frosted glass blur from the bottom navigation bar for a crisp solid background.',
          'Removed the floating drag ghost block, leaving only the subtle original dim and full-span dashed landing preview.'
        ]
      }
    },
    {
      version: '1.55.2',
      date: '2026-12-23',
      zh: {
        title: '拖动跟手连续化、修复触感动画失效与精简导入卡片',
        items: [
          '拖动课程块保持抓手连续：按住课程块任意位置拖动都不会跳变到顶部或中心，目标落点预览也与课程块本身对齐',
          '修复点击触感动画：新增即时按压态（.is-pressed）解决安卓 WebView 内 :active 延迟/失效，补齐底栏与课程块涟漪并调到轻柔可见的透明度',
          '精简导入页：移除重复的「从主流课程表软件导入」独立卡片，统一保留在「智能识别课程表」卡片内自动分流'
        ]
      },
      en: {
        title: 'Continuous drag offset, fixed touch animations & removed duplicate import card',
        items: [
          'Continuous drag anchor: grabs the exact spot you touch with zero jump and aligns the drop preview to the block itself.',
          'Fixed touch animations: added instant .is-pressed feedback for Android WebView, included tabbar & blocks, and tuned ripple opacity to be softly visible.',
          'Simplified import view: removed the duplicate app-import card and kept all app formats inside Smart Import.'
        ]
      }
    },
    {
      version: '1.55.1',
      date: '2026-12-23',
      zh: {
        title: '优化课程块拖动体验：保持原样虚化 + 完整跨度落点预览',
        items: [
          '拖动课程块保持原样：拖动时课程块不再放大变形、字体与颜色和原块完全一致，并保持半透明虚化便于看清下方格子',
          '完整跨度落点预览：拖动连堂课（如 2 节 / 3 节）时，目标位置直接按整块课程的实际节数高亮展示，松手后的落位一目了然'
        ]
      },
      en: {
        title: 'Improved drag-and-drop: original styling, translucent ghost & full-span drop preview',
        items: [
          'Consistent drag ghost: keeps exact size, font, and colors with a translucent fade instead of scaling up.',
          'Full-span drop preview: highlights the full multi-period height of the dragged course so the landing spot is crystal clear.'
        ]
      }
    },
    {
      version: '1.55.0',
      date: '2026-12-23',
      zh: {
        title: '底栏与课名视觉回归清爽、个人页恢复搜索、新增主流课表软件导入',
        items: [
          '界面细节回调：底部导航恢复清爽实底（去除毛玻璃与选项周围深色块）、课程块课程名字恢复柔和原色、个人页顶部恢复设置搜索框',
          '主流课程表软件一键导入：导入页新增主流课表直导适配，直接识别 WakeUp（.wakeup_schedule）、拾光课程表、小爱课程表、超级 / 纯纯 / 嘎嘎课程表（.json）与通用日历（.ics）'
        ]
      },
      en: {
        title: 'Restored clean tabbar & course title weight, settings search, and mainstream timetable imports',
        items: [
          'UI polish: restored solid tabbar without blur or active pills, softer course title weight, and the Settings search bar.',
          'Import from mainstream timetable apps: directly supports WakeUp (.wakeup_schedule), ShiGuang, AISchedule, Super/Pure/Gaga Timetable (.json), and .ics calendars.'
        ]
      }
    },
    {
      version: '1.54.0',
      date: '2026-12-23',
      zh: {
        title: '教务导入接入 287 所高校开源专属抓取脚本 + 通用引擎自动兜底',
        items: [
          '开源高校专属抓取引擎：按 MIT 协议兼容 shiguang_warehouse 287 所高校专属抓取脚本（云端按需拉取、不增 APK 体积），可自动选学期并同步抓回课表、逐节作息与开学日期',
          '双保险自动兜底：无专属脚本、脚本拉取失败或执行异常时，自动无缝回落至内置通用教务解析引擎（强智/新正方/URP/青果/树维/金智/视觉坐标/手动点选）'
        ]
      },
      en: {
        title: 'Integrated 287 open-source university edu adapters with automatic fallback',
        items: [
          'Open-source university adapters: compatible with 287 MIT-licensed shiguang_warehouse scripts fetched on demand (zero APK bloat), capturing courses, period times, and term start dates.',
          'Automatic fallback: seamlessly falls back to the built-in universal parser whenever no adapter exists or an adapter fails.'
        ]
      }
    },
    {
      version: '1.53.0',
      date: '2026-12-23',
      zh: {
        title: '高校教务直连库扩充至 428 所，选校优先展示直连学校',
        items: [
          '高校教务网址大幅扩充：整合开源社区高校适配库（shiguang_warehouse / WakeupSchedule），内置直连教务高校从 9 所暴增至 428 所（同步更新云端热更新规则 rules/schools.json）',
          '选校体验优化：「选择学校」弹窗按省份或搜索浏览时优先展示支持教务直连的高校，并显示当前已收录的直连学校数量'
        ]
      },
      en: {
        title: 'Expanded built-in edu URLs to 428 universities with direct-import sorting',
        items: [
          'Massively expanded university edu URLs from 9 to 428 by integrating open-source community repositories (shiguang_warehouse / WakeupSchedule), synced to rules/schools.json.',
          'Improved school picker: prioritizes universities with direct edu login URLs when filtering by province or searching, and shows the total direct-import count.'
        ]
      }
    },
    {
      version: '1.52.0',
      date: '2026-12-23',
      zh: {
        title: '全局线性马达触感、微动效反馈与稳定性修复',
        items: [
          '线性马达分级触感：支持轻触 / 确认 / 重击 / 成功双震 / 警告震动 5 种波形，课程块点击、拖拽、开关与待办勾选都有细腻手感',
          '全局按压回弹与极淡柔光涟漪：按钮、卡片、课程块与开关新增弹簧按压回弹、果冻拉伸与极克制的落指柔光反馈，支持在「触感与开关」一键关闭',
          '修复稳定性问题：修复关闭自动静音或改课后旧静音闹钟未取消、复制课程共享考试/作业/考勤数据、未开弹窗提醒时自动静音不生效及考试时间解析边界'
        ]
      },
      en: {
        title: 'Linear-motor haptics, subtle motion feedback & stability fixes',
        items: [
          'Semantic linear-motor haptics: 5 distinct patterns (tick, click, heavy, success, error) across blocks, drag-and-drop, switches, and tasks.',
          'Subtle spring press-in, switch stretch, and whisper-soft touch ripples across controls — toggleable under Haptics & Switches.',
          'Stability fixes: fixed stale auto-mute alarms not cancelling, duplicated courses sharing exam/task/attendance data, auto-mute requiring class alerts, and exam time parsing edge cases.'
        ]
      }
    },
    {
      version: '1.51.0',
      date: '2026-12-23',
      zh: {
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
      en: {
        title: 'Home widget, exam countdown, homework tasks, attendance & free-slot comparison',
        items: [
          'Home screen widget: re-enabled Android 4×2 widget showing today\'s classes and next-class countdown.',
          'Auto-mute in class: enable in Reminders & Permissions to switch to Do Not Disturb during class and restore after (Android).',
          'Exam schedule & countdown: save exam date, time, room, and seat in course details; Today view shows countdowns with 1-hour pre-exam alerts.',
          'Homework / lab tasks: add per-course checklists with a badge dot on week blocks and quick check-off in Today view.',
          'Attendance counter: track leaves and absences per course with automatic red-line warnings.',
          'Free-slot comparison: compare any two timetables for the same week from My Timetables to highlight mutually free periods.'
        ]
      }
    },
    {
      version: '1.50.0',
      date: '2026-12-23',
      zh: {
        items: [
          '教务浏览器防卡死与手动辅助：新增顶部实时加载进度条、11 秒慢加载校园网/VPN 提示与 HTTP/HTTPS 一键切换、修复 window.open 新窗口白屏、放行微信/企微/钉钉认证跳转、同域 SSL 记忆、清缓存重登，并支持「手动点选」页面课表区。',
          '教务识别与生态全面强化：支持 URP / 树维 / 青果 / 金智协议字段、视觉坐标定位法（Vue/React 现代课表）、JSON+DOM 交叉补全、AISchedule 兼容层、.ics 日历导入、一键本地脱敏样本与学校规则云端热更新。',
          '应用内更新支持后台下载与自动预下载：下载中可点「后台下载」退回课表并在通知栏查看进度/下完一键安装；Wi-Fi 下可自动静默预下载并复用同版本缓存安装包（设置可开关）。'
        ]
      },
      en: {
        items: [
          'Hardened edu WebView: added top progress bar, 11s slow-load campus/VPN hint & HTTP/HTTPS flip, fixed window.open blank screen, allowed WeChat/WeCom/DingTalk SSO redirects, per-host SSL memory, cache reset, and manual area picking.',
          'Upgraded edu recognition & ecosystem: added URP/Shuwei/Qingguo/Jinzhi field aliases, visual bounding-rect grid parser, JSON+DOM cross-enrichment, AISchedule compatibility, .ics calendar import, local sample sanitizer, and remote school rules hot-update.',
          'Added background APK downloads with notification progress & one-tap install, Wi-Fi silent pre-downloading (toggleable in Settings), and automatic reuse of cached APKs.'
        ]
      }
    },
    {
      version: '1.49.0',
      date: '2026-12-23',
      zh: {
        items: [
          '界面与原生手感全面精修：顶栏按页面做减法、周视图今日列头胶囊与正在上课柔和边框、周末无课自动 5 列铺满、底部导航轻毛玻璃与 4 图标弹性点击动画、课程详情抽屉支持跟手下拉关闭。',
          '设置页大幅瘦身：合并「外观与显示」「提醒与权限」，精简冗余功能开关与设置搜索框，移除周视图底部统计胶囊与残留时钟页，新增提醒权限状态徽标。',
          '支持从 WakeUp 课程表一键迁移（.wakeup_schedule），课表图升级为锁屏壁纸导出（自动避开顶部锁屏时间区），外观页新增莫兰迪等 4 套预设色盘与本地自定义字体（.ttf/.otf）。'
        ]
      },
      en: {
        items: [
          'Major UI & tactile polish: decluttered per-page topbar, today pill header & soft border for live classes, auto 5-day weekday view, frosted tabbar with springy icon animations, and swipe-down course detail sheet.',
          'Streamlined Settings: merged Appearance & Display and Reminders & Permissions, trimmed redundant toggles & search box, removed week stats bar and legacy clock view, and added permission status badges.',
          'Added one-tap WakeUp (.wakeup_schedule) migration, upgraded image export with lockscreen wallpaper layout (reserving top clock area), and added 4 color palettes plus local custom font (.ttf/.otf) support.'
        ]
      }
    },
    {
      version: '1.48.0',
      date: '2026-12-23',
      zh: {
        items: [
          '导入导出全面重构：顶部三段标签清晰分类「导入课表 / 分享与导出 / 备份与恢复」，移除顶部冗余统计胶囊，CSV 合并进智能识别卡片。',
          '识别反馈与预览确认统一弹窗化，无论滚动到哪都不会漏看；导入后设置精简为 2 步，支持「现在是第几周」直接反算开学日、常见作息一键模板、大课间生成、逐节修改顺延后续节次与重叠红标校验。',
          '移除全屏提醒功能（保留高优先级横幅通知与 5 分钟稍后提醒），并修复「此后停课」在今日页、单双周预告和整体平移中的 4 处边界问题。'
        ]
      },
      en: {
        items: [
          'Refactored Import/Export with 3 clear tabs (Import / Share & Export / Backup & Restore), removed redundant header counters, and merged CSV into Smart Recognition.',
          'Import feedback and course preview now open as modals; simplified post-import setup to 2 steps with current-week reverse calculation, timetable presets, long-break generation, period cascading edits, and overlap validation.',
          'Removed full-screen reminders (keeping high-priority heads-up notifications & 5-min snooze) and fixed 4 edge-case bugs in "Stop ahead" across Today view, odd/even dimming, and week shifting.'
        ]
      }
    },
    {
      version: '1.47.2',
      date: '2026-12-23',
      zh: {
        items: [
          '编辑课程体验优化：打开时不再自动弹键盘遮挡内容，重新编排为顶部预览 + 教师/地点并排 + 时间段前置，编辑更顺手。',
          '课程详情新增「此后停课」：从当前周起停掉后续课程，支持「虚化保留」（可随时恢复）或「直接删掉」；底部快捷栏升级为整齐胶囊按钮。'
        ]
      },
      en: {
        items: [
          'Improved course editor: no longer auto-opens the keyboard on entry, with top preview, side-by-side teacher/room fields, and time slots moved up.',
          'Course details gained "Stop ahead" to drop classes from the current week onward (either dimmed and restorable or deleted), plus a cleaner bottom quick-action bar.'
        ]
      }
    },
    {
      version: '1.47.1',
      date: '2026-12-23',
      zh: {
        items: [
          '上课通知更稳更准：有精确闹钟权限时优先走系统级闹钟通道（穿透深度休眠），权限恢复或校时/跨时区后自动重排。',
          '通知栏与全屏提醒新增「5 分钟后再提醒」，同节课通知自动合并防堆叠，全屏页 60 秒自动熄屏防耗电；修复提前 5 分钟连弹两条重复通知与早报连堂计数。',
          '导入页将文件识别与图片识别彻底合并为单张「智能识别课程表（文件 / 图片）」卡片。'
        ]
      },
      en: {
        items: [
          'More reliable class reminders: uses system alarm-clock scheduling when exact alarms are allowed (cutting through Doze) and automatically reschedules after permission, time or timezone changes.',
          'Added a "Snooze 5 min" button to notifications and full-screen alerts, merged notifications per class to prevent stacking, added a 60s screen timeout, and fixed duplicate 5-min alerts and daily digest counts.',
          'Merged file import and image import on the import page into a single "Smart timetable import (Files / Images)" card.'
        ]
      }
    },
    {
      version: '1.47.0',
      date: '2026-12-23',
      zh: {
        items: [
          '导入体验全面升级：PDF / Word / Excel / CSV / 图片 / 教务统一可编辑预览，自动标黄置顶时间冲突与待核对课程，支持点开微调星期、节次和周次。',
          '配置更省步：导入向导支持直接改开学日期（含快捷周一与非周一提醒）和「直接完成」，预览支持「覆盖当前课表」与撤销本次导入。',
          '教务登录页检测到课表后自动高亮提示一键导入，协议选项收进高级折叠，文件选区支持自动分流图片与文档。'
        ]
      },
      en: {
        items: [
          'Upgraded import experience: unified editable preview for PDF, Word, Excel, CSV, images and edu-system imports, pinning conflicts and items to check at the top with inline weekday/period/week editing.',
          'Fewer setup steps: edit term start date directly in the wizard (with Monday shortcuts and alignment hint) or tap "Finish now"; preview now supports replacing the current timetable and one-tap undo.',
          'The edu login view highlights the import button as soon as a timetable is detected, collapses protocol options into advanced settings, and auto-routes files and screenshots in one dropzone.'
        ]
      }
    },
    {
      version: '1.46.2',
      date: '2026-12-23',
      zh: {
        items: [
          '教务直连更稳：修复学校证书警告点「继续访问」无效、合并单元格导致星期错位、「实验」课程被误判成教室等问题，接口异常时自动回退解析页面。',
          '文件导入升级：支持 Word（.docx）表格课表、Excel 合并单元格与一格多课、单双周与单教师识别，以及 GBK 编码文本/CSV 自动解码。'
        ]
      },
      en: {
        items: [
          'More reliable edu-system import: fixed certificate warnings ignoring "Continue", merged cells shifting weekdays, and lab courses being mistaken for rooms; falls back to parsing the loaded page if API paths differ.',
          'Upgraded file import: now supports Word (.docx) table timetables, Excel merged cells and multi-course cells, odd/even weeks and single-teacher parsing, plus automatic GBK decoding for text/CSV.'
        ]
      }
    },
    {
      version: '1.46.1',
      date: '2026-12-23',
      zh: {
        items: [
          '应用内更新新增多源加速（GitCode 国内源 + 多条镜像 + GitHub 兜底）与断点续传，慢速或断连自动切换线路，下载更稳更快。',
          '更新弹窗支持查看下载速度与当前线路、随时取消下载，失败时可一键改用浏览器下载。'
        ]
      },
      en: {
        items: [
          'In-app updates now use multi-source acceleration (GitCode mirror + GitHub mirrors + direct fallback) with resumable downloads, switching mirrors automatically on slow or dropped connections.',
          'The update dialog now shows download speed and active source, supports cancelling anytime, and offers one-tap browser download if a download fails.'
        ]
      }
    },
    {
      version: '1.46.0',
      date: '2026-12-22',
      zh: {
        items: [
          '桌面版新增本机离线图片识别：不用配置 AI 也能识别课表截图（Windows / macOS / Linux 调用系统自带 OCR，不联网、不需要 Key）。',
          '图片识别更准：支持单字/英文星期表头、彩色跨节卡片与竖排节次时间，识别后可先改课名教室再写入新课表。',
          '修复深色主题刷新后被重置回樱花、单日调课/停课在今日状态与日历导出中不生效、网页端下课提醒忽略开关等问题。'
        ]
      },
      en: {
        items: [
          'Desktop now supports on-device offline image recognition: recognise timetable screenshots without configuring AI (uses the built-in system OCR on Windows / macOS / Linux — no network, no key).',
          'More accurate image recognition: single-character/English weekday headers, coloured multi-period cards and vertical period times are supported; you can edit course names and rooms before writing to a new timetable.',
          'Fixed the Dark theme resetting to Sakura after reload, single-day reschedules/cancellations not applying to today\'s status or calendar export, and the web end-of-class reminder ignoring its switch.'
        ]
      }
    },
    {
      version: '1.45.9',
      date: '2026-12-22',
      zh: {
        items: [
          '版本检测元数据发布改用 npm 可信发布（OIDC），不再依赖长期令牌，npmmirror 同步更稳定。'
        ]
      },
      en: {
        items: [
          'Update-check metadata now uses npm Trusted Publishing (OIDC) instead of long-lived tokens, making npmmirror sync more reliable.'
        ]
      }
    },
    {
      version: '1.45.8',
      date: '2026-12-22',
      zh: {
        items: [
          '版本检测再提速：新增 npm 淘宝镜像（npmmirror）、jsDelivr 数据接口等国内源，所有源同时请求、谁先返回有效结果用谁，最坏 6 秒出结果。',
          '所有源都失败时显示上次成功检测的版本与时间（发现新版本仍可直接更新），不再只剩一句「网络不可用」。'
        ]
      },
      en: {
        items: [
          'Faster update checks: added domestic sources such as the npm Taobao mirror (npmmirror) and the jsDelivr data API; all sources are queried in parallel and the first valid result wins, taking at most 6 seconds.',
          'When every source fails, the last successful check (version and time) is shown instead of just “Network unavailable”, and a newer version can still be updated directly.'
        ]
      }
    },
    {
      version: '1.45.7',
      date: '2026-12-22',
      zh: {
        items: [
          '安卓版新增离线图片识别：没配置 AI 也能直接识别课表截图（本机 ML Kit 中文 OCR，不联网、不需要 Key）；已配置 AI 的仍优先用 AI。',
          '其他平台未配置 AI 时仍按原引导配置；离线图片识别正在研发中。'
        ]
      },
      en: {
        items: [
          'Android now supports offline image recognition: you can recognise timetable screenshots without configuring AI (on-device ML Kit Chinese OCR — no network, no key); if AI is configured it is still used first.',
          'Other platforms keep the existing AI setup guide when AI is unconfigured; offline image recognition is in development for them.'
        ]
      }
    },
    {
      version: '1.45.6',
      date: '2026-12-22',
      zh: {
        items: [
          '版本检测更稳：GitHub 接口连不上时依次尝试 jsDelivr 的国内镜像（fastly / gcore / testingcf / cdn），每个源单独限时，不再干等半分钟。',
          '版本检测失败会说明原因：网络不可用、检测超时或被限流，不再只显示笼统的「版本检测不可用」。'
        ]
      },
      en: {
        items: [
          'More reliable update checks: when the GitHub API is unreachable, jsDelivr mirrors (fastly / gcore / testingcf / cdn) are tried in turn with a per-source timeout, so it no longer hangs for half a minute.',
          'Failed update checks now explain why: network unavailable, check timed out or rate limited, instead of a vague “Update check unavailable”.'
        ]
      }
    },
    {
      version: '1.45.5',
      date: '2026-12-22',
      zh: {
        items: [
          '服务大厅教务导入支持「我的课表」周视图页面：课名、老师、教室、周次、节次都能识别，导入后课程块正常显示地点。',
          '服务大厅课表页会从课程时间反推出学校的逐节作息（如 08:30–21:20、14 节），导入后直接按学校作息排课。'
        ]
      },
      en: {
        items: [
          'Service-hall imports now support the “My timetable” week view: course names, teachers, rooms, weeks and periods are all recognised, so imported blocks show rooms again.',
          'Timetable pages in the service hall now infer the school\'s period times from class times (e.g. 08:30–21:20, 14 periods), so imported schedules use the school\'s own times.'
        ]
      }
    },
    {
      version: '1.45.4',
      date: '2026-12-22',
      zh: {
        items: [
          '教务导入不再丢地点：课程格里分开展示的课名/周次和老师/教室明细会合并解析，导入后课程块重新显示教室。',
          '课程格里的节次写法更全：像「[05-06-07]节」按 5–7 节计，「第十一十二节」按 11–12 节计。'
        ]
      },
      en: {
        items: [
          'Edu imports no longer lose rooms: the course name/weeks and the teacher/room details shown separately in a course cell are now merged, so imported blocks show the classroom again.',
          'More period formats in course cells: bracketed labels like "[05-06-07]" now count as periods 5–7, and Chinese numeral ranges like 11–12 are recognized correctly.'
        ]
      }
    },
    {
      version: '1.45.3',
      date: '2026-12-22',
      zh: {
        items: [
          '课程块虚化更清爽：只有明确单双周的课程会在非本周淡化显示（隔周的另一半），普通周次课程非本周直接隐藏。'
        ]
      },
      en: {
        items: [
          'Cleaner dimming: only classes with explicit odd/even weeks fade in other weeks (the other half of the alternation); regular week-range classes are hidden when not in the current week.'
        ]
      }
    },
    {
      version: '1.45.2',
      date: '2026-12-21',
      zh: {
        items: [
          '教务导入不再整体下移：识别课表左侧的「第一二节 / 第七八节 / 第九十节」等中文节次标签，按真实节次对齐，不再靠表格行号猜。',
          '课程格里写的节次优先：同一门课占多行时，按课表文字标注的节次计（如「第五至七节」按 3 节），不再被排版占几行误导。'
        ]
      },
      en: {
        items: [
          'Edu imports no longer shift down: Chinese period labels on the left of the timetable (e.g. "first–second", "seventh–eighth", "ninth–tenth") are mapped to their real periods instead of being guessed from table row numbers.',
          'Periods written inside a course cell take priority: when one course spans multiple rows, the periods stated in the timetable are used (e.g. "periods 5–7" counts as 3 periods) instead of the number of rows it occupies.'
        ]
      }
    },
    {
      version: '1.45.1',
      date: '2026-12-21',
      zh: {
        items: [
          '智能调整不再需要手动开关大课间：根据你填的每个时段起止时间、每节课时长和课间时长，自动判断有没有大课间、该留多长时间。',
          '导入识别更准：课程格里的节次以课表里写的信息为准（如「05-06(07)节」按 5–7 节计），不再被排版占几行误导。'
        ]
      },
      en: {
        items: [
          'Smart setup no longer needs a long-break switch: it infers whether and how long a long break should be from the start/end time of each block plus the class and break lengths you enter.',
          'More accurate import: a course cell\'s periods now follow what the timetable actually says (e.g. "05-06(07)" counts as periods 5–7) instead of how many rows the block spans.'
        ]
      }
    },
    {
      version: '1.45.0',
      date: '2026-12-21',
      zh: {
        items: [
          '上手更快：空课表一键「导入课表」，新增 3 步上手引导；分享码升级为「完整克隆」，节次时间、开学日期、周数和外观一并带走，扫码或粘贴即可导入，不用再配置。',
          '导入更好用：选择学校新增「热门学校 · 可直接导入」快捷入口、搜索自动聚焦，教务登录默认电脑版；图片识别未配置 AI 时改为友好引导，不再硬拦。'
        ]
      },
      en: {
        items: [
          'Faster onboarding: an empty timetable now has a one-tap “Import timetable” button and a 3-step guide; share codes became a “full clone” that carries period times, start date, weeks and appearance, so scanning or pasting imports everything without further setup.',
          'Better imports: the school picker gained a “Popular schools · import directly” shortcut with auto-focused search and desktop mode by default; image recognition now guides you to set up AI instead of blocking when unconfigured.'
        ]
      }
    },
    {
      version: '1.44.1',
      date: '2026-12-21',
      zh: {
        items: [
          '教务系统登录加固：内嵌浏览器打不开学校网站时显示「重新加载 / 用浏览器打开」，证书异常可「继续访问」，新增「电脑版」切换与 window.open 新窗口支持，老教务系统不再一直白屏。'
        ]
      },
      en: {
        items: [
          'School-system login hardening: when the built-in browser can\'t open a school site you now get “Reload / Open in browser”, certificate warnings offer “Continue”, and there\'s a “Desktop” toggle plus window.open support so older systems no longer hang on a blank page.'
        ]
      }
    },
    {
      version: '1.44.0',
      date: '2026-12-21',
      zh: {
        items: [
          '全屏提醒上线：提醒与通知新增「全屏提醒测试」，5 秒后弹出全屏「测试课程」并可直接关闭；真实上课提醒到点也会拉起全屏提醒页。',
          '导入后的智能调整新增大课间开关：上午每两节课视为一节大课，相邻两节大课之间自动插入可配置的大课间。',
          '我的课表每行末尾新增删除按钮，确认后才会删除对应课表。',
          '修复部分教务 PDF 课表识别（缺少中文字体映射、横向旋转页面）；同类课表可正确导入并带出节次时间。',
          '「选择开学日期」处新增说明：开学日期填开始上课那天，不是报到日。'
        ]
      },
      en: {
        items: [
          'Full-screen reminders arrive: Reminders & notifications now has “Test full-screen reminder”, which shows a dismissible full-screen “Test course” after 5 seconds; real class reminders also open the full-screen page.',
          'Smart time setup after import gained a long-break switch: every two morning periods count as one block, with a configurable long break inserted between adjacent blocks.',
          'Each row in My timetables now has a delete button at the end; the timetable is removed only after you confirm.',
          'Fixed importing some school-system PDF timetables (missing Chinese font maps and rotated landscape pages); such timetables now import with their period times.',
          'The start-date picker now explains that the start date is the first day of class, not the registration day.'
        ]
      }
    },
    {
      version: '1.43.6',
      date: '2026-12-21',
      zh: {
        items: [
          '修复上课提醒收不到：去掉未获 vivo 准入的原子通知字段，通知改走与「测试通知」一致的标准通道；提醒设置新增「闹钟排程」诊断与「后台运行」引导。'
        ]
      },
      en: {
        items: [
          'Fixed class reminders not arriving: removed the vivo atomic-notification extras we are not approved for, so reminders now use the same standard notification path as “Send test notification”; reminder settings gained a “Scheduled alarms” diagnostic and a “Background running” guide.'
        ]
      }
    },
    {
      version: '1.43.5',
      date: '2026-12-20',
      zh: {
        items: [
          '点课程改为底部卡片弹层：内容贴合不占满全屏，周次 / 节次时间 / 地点 / 教师与全部操作按钮都保留。'
        ]
      },
      en: {
        items: [
          'Tapping a course now opens a bottom card sheet that hugs its content instead of filling the screen, keeping weeks, period times, room, teacher and all action buttons.'
        ]
      }
    },
    {
      version: '1.43.4',
      date: '2026-12-20',
      zh: {
        items: [
          '锁屏通知也改为必须权限：启动强制引导里新增「锁屏通知」，按提示到系统通知管理勾选「锁屏通知」和「悬浮通知」后才能继续。'
        ]
      },
      en: {
        items: [
          'Lock-screen notifications are now required too: the mandatory startup guide adds “Lock-screen notifications” and takes you to system notification settings to enable “Lock-screen notifications” and “Heads-up notifications” before you can continue.'
        ]
      }
    },
    {
      version: '1.43.3',
      date: '2026-12-20',
      zh: {
        items: [
          '设置 → 提醒与通知新增「锁屏通知」引导：一键跳到系统通知管理，按提示勾选「锁屏通知」和「悬浮通知」。'
        ]
      },
      en: {
        items: [
          'Settings → Reminders & notifications now has a “Lock-screen notifications” guide: one tap opens the system notification manager, where you enable “Lock-screen notifications” and “Heads-up notifications”.'
        ]
      }
    },
    {
      version: '1.43.2',
      date: '2026-12-20',
      zh: {
        items: [
          '精确闹钟改为必须开启：启动和提醒设置里都会强制引导去系统里允许「闹钟和提醒」，开齐后才能继续。'
        ]
      },
      en: {
        items: [
          'Exact alarms are now required: startup and reminder settings guide you to allow “Alarms & reminders” in system settings before you can continue.'
        ]
      }
    },
    {
      version: '1.43.1',
      date: '2026-12-20',
      zh: {
        items: [
          '修好 Android 14 及以上收不到上课提醒的问题（没有精确闹钟权限时自动改用可用的提醒方式），并在提醒设置里显示「精确闹钟」状态与开启入口。'
        ]
      },
      en: {
        items: [
          'Fixed class reminders not arriving on Android 14+ (now falls back to an allowed reminder method when exact-alarm access is off), and added an "Exact alarms" status with a shortcut in reminder settings.'
        ]
      }
    },
    {
      version: '1.43.0',
      date: '2026-12-20',
      zh: {
        items: [
          '设置 → 提醒与通知新增「测试上课提醒」：点一下 5 秒后弹出「测试课程」的上课通知，不写进课表。'
        ]
      },
      en: {
        items: [
          'Settings → Reminders & notifications now has "Test class reminder": tap it and a "Test course" class notification fires 5 seconds later — not saved to the timetable.'
        ]
      }
    },
    {
      version: '1.42.0',
      date: '2026-12-20',
      zh: {
        items: [
          '导入课表一律新建课表并进入配置流程（命名、周数、智能调整或精细调整上课时间）；每个主题都有了配套的进入加载页。'
        ]
      },
      en: {
        items: [
          'Imports now always create a new timetable and open a setup flow (name, weeks, smart or fine class-time setup); every theme has its own launch screen.'
        ]
      }
    },
    {
      version: '1.41.1',
      date: '2026-12-20',
      zh: {
        items: [
          '修复服务大厅课表导入：内嵌课表页的学校（如广州中医药大学）也能导入了。'
        ]
      },
      en: {
        items: [
          'Fixed service-hall timetable import: schools with embedded timetable pages (e.g. Guangzhou University of Chinese Medicine) now import correctly.'
        ]
      }
    },
    {
      version: '1.41.0',
      date: '2026-12-20',
      zh: {
        items: [
          '智能识别新增横向周课表解析，教务导出的 xls 也能识别。'
        ]
      },
      en: {
        items: [
          'Smart import now parses horizontal week timetables exported by school systems (.xls).'
        ]
      }
    },
    {
      version: '1.40.0',
      date: '2026-12-20',
      zh: {
        items: [
          '智能识别新增文本格式：支持 .pdf .docx .xlsx .xls .txt。'
        ]
      },
      en: {
        items: [
          'Smart import now supports text files: .pdf .docx .xlsx .xls .txt.'
        ]
      }
    },
    {
      version: '1.39.0',
      date: '2026-12-20',
      zh: {
        items: [
          '导出新增 XLS 格式：Excel / WPS 直接打开，中文不乱码。'
        ]
      },
      en: {
        items: [
          'Added XLS export: opens directly in Excel / WPS with correct Chinese text.'
        ]
      }
    },
    {
      version: '1.38.0',
      date: '2026-12-20',
      zh: {
        items: [
          '学校目录扩充至全部本科院校（1400 余所），官网与教务地址持续补充。'
        ]
      },
      en: {
        items: [
          'The school directory now covers all undergraduate institutions (1400+); websites and system URLs keep being added.'
        ]
      }
    },
    {
      version: '1.37.0',
      date: '2026-12-20',
      zh: {
        items: [
          '教务系统自动识别：选学校或填网址后自动判断教务系统类型。'
        ]
      },
      en: {
        items: [
          'Auto-detects the school system: pick a school or enter a URL and the system type is recognised automatically.'
        ]
      }
    },
    {
      version: '1.36.7',
      date: '2026-12-20',
      zh: {
        items: [
          '上课提醒改为精确闹钟：到点即响，不再延迟几分钟。'
        ]
      },
      en: {
        items: [
          'Class reminders now use exact alarms: they fire on time instead of a few minutes late.'
        ]
      }
    },
    {
      version: '1.36.6',
      date: '2026-12-20',
      zh: {
        items: [
          '统一更新公告：下载页面与 App 内更新说明保持一致。'
        ]
      },
      en: {
        items: [
          'Unified update notes: the download page and in-app notes now match.'
        ]
      }
    },
    {
      version: '1.36.5',
      date: '2026-12-20',
      zh: {
        items: [
          '微调界面滑动灵敏度：手指拖动跟手比例上调，更接近原生手感。'
        ]
      },
      en: {
        items: [
          'Slightly increased scroll sensitivity: drag tracking now feels closer to native.'
        ]
      }
    },
    {
      version: '1.36.4',
      date: '2026-12-20',
      zh: {
        items: [
          '恢复系统数据备份：课表数据可随系统自动备份到云端。'
        ]
      },
      en: {
        items: [
          'Re-enabled system data backup: schedule data can be backed up to the cloud automatically.'
        ]
      }
    },
    {
      version: '1.36.3',
      date: '2026-12-20',
      zh: {
        items: [
          '发布前安全加固：修复导出文件名路径穿越，关闭系统备份。'
        ]
      },
      en: {
        items: [
          'Pre-release security hardening: fixed a path-traversal issue in export filenames and disabled system backup.'
        ]
      }
    },
    {
      version: '1.36.2',
      date: '2026-12-19',
      zh: {
        items: [
          '修复安卓上点「反馈问题」打不开问卷的问题。'
        ]
      },
      en: {
        items: [
          'Fixed the "Report an issue" button not opening the form on Android.'
        ]
      }
    },
    {
      version: '1.36.1',
      date: '2026-12-19',
      zh: {
        items: [
          '反馈问卷已上线：点「反馈问题」直达问卷填写。'
        ]
      },
      en: {
        items: [
          'The feedback form is live: tap "Report an issue" to fill it in.'
        ]
      }
    },
    {
      version: '1.36.0',
      date: '2026-12-19',
      zh: {
        items: [
          '新增「反馈问题」入口：一键复制诊断信息，跳转问卷填写（无需登录）。'
        ]
      },
      en: {
        items: [
          'Added a "Report an issue" button: copy diagnostics and open the form (no login needed).'
        ]
      }
    },
    {
      version: '1.35.3',
      date: '2026-12-19',
      zh: {
        items: [
          '更新公告更精简了：每个版本只留一句更新说明。'
        ]
      },
      en: {
        items: [
          'The update notes are more concise: one line per version.'
        ]
      }
    },
    {
      version: '1.35.2',
      date: '2026-12-19',
      zh: {
        items: [
          '点按更跟手：按钮、课程块点完不再卡“悬浮”高亮，快速连点也不会误触放大。'
        ]
      },
      en: {
        items: [
          'Taps feel more responsive: buttons and course blocks no longer stick in a hover highlight, and rapid taps no longer zoom the page.'
        ]
      }
    },
    {
      version: '1.35.1',
      date: '2026-12-19',
      zh: {
        items: [
          '修好了选完背景图不生效、以及设背景图后云同步报“备份太大”的问题。'
        ]
      },
      en: {
        items: [
          'Fixed background images not applying after being picked, and cloud sync failing with "backup too large" when one is set.'
        ]
      }
    },
    {
      version: '1.35.0',
      date: '2026-12-19',
      zh: {
        items: [
          '课表能换背景图了，还能拖遮罩浓度让文字更清楚。'
        ]
      },
      en: {
        items: [
          'You can now set a timetable background photo and drag the dim slider to keep text readable.'
        ]
      }
    },
    {
      version: '1.34.4',
      date: '2026-12-19',
      zh: {
        items: [
          '修好了安卓返回键一按就退出、AI 连接失败、加时间段跳回顶部等问题，并补齐英文界面。'
        ]
      },
      en: {
        items: [
          'Fixed the Android back button exiting instantly, AI connection failures, and the add-slot jump; completed the English UI.'
        ]
      }
    },
    {
      version: '1.34.3',
      date: '2026-12-19',
      zh: {
        items: [
          '界面和功能都没变，把 94 项界面自动检查接进了持续集成。'
        ]
      },
      en: {
        items: [
          'No UI or feature changes — added the 94-check UI smoke suite to CI.'
        ]
      }
    },
    {
      version: '1.34.2',
      date: '2026-12-19',
      zh: {
        items: [
          '版本检测更稳：网络慢会自动超时，接口连不上会用备用源。'
        ]
      },
      en: {
        items: [
          'Version check is more reliable: it times out gracefully and falls back to a mirror when GitHub is unreachable.'
        ]
      }
    },
    {
      version: '1.34.1',
      date: '2026-12-18',
      zh: {
        items: [
          '导入页更好认：选项带单选圆点，能点的地方更明显。'
        ]
      },
      en: {
        items: [
          'The import page is clearer: options now have radio dots and tappable controls stand out.'
        ]
      }
    },
    {
      version: '1.34.0',
      date: '2026-12-18',
      zh: {
        items: [
          'AI 请求更稳，桌面版 AI 助手也能直接用了。'
        ]
      },
      en: {
        items: [
          'AI requests are more robust, and the AI assistant now works on desktop.'
        ]
      }
    },
    {
      version: '1.33.3',
      date: '2026-12-18',
      zh: {
        items: [
          '隔多个版本没更新时，公告会把每个版本的更新都列出来。'
        ]
      },
      en: {
        items: [
          'When you skip several versions, the changelog lists every version update.'
        ]
      }
    },
    {
      version: '1.33.2',
      date: '2026-12-18',
      zh: {
        items: [
          '课表识别更稳，一格多门课、各种格式都能正确解析。'
        ]
      },
      en: {
        items: [
          'Timetable recognition is more robust, handling multiple courses per cell and mixed formats.'
        ]
      }
    },
    {
      version: '1.33.1',
      date: '2026-12-18',
      zh: {
        items: [
          '修好暨南大学等教务系统识别失败，导入后自动带出开学日期和周数。'
        ]
      },
      en: {
        items: [
          'Fixed recognition for JNU and similar systems; import now fills the start date and week count.'
        ]
      }
    },
    {
      version: '1.33.0',
      date: '2026-12-18',
      zh: {
        items: [
          '教务导入新增金智、URP、青果、超星等系统，成功率更高。'
        ]
      },
      en: {
        items: [
          'School-system import now supports more vendors with higher success rates.'
        ]
      }
    },
    {
      version: '1.32.2',
      date: '2026-12-18',
      zh: {
        items: [
          '教务导入支持直接读取网页里的课表表格（如暨南大学）。'
        ]
      },
      en: {
        items: [
          'School-system import can now read timetable tables straight from web pages.'
        ]
      }
    },
    {
      version: '1.32.1',
      date: '2026-12-18',
      zh: {
        items: [
          '教务导入失败时新增「导出抓取数据」，方便反馈排查。'
        ]
      },
      en: {
        items: [
          'Added an "export captured data" button when import fails, to help troubleshooting.'
        ]
      }
    },
    {
      version: '1.32.0',
      date: '2026-12-18',
      zh: {
        items: [
          '新增「选择学校」：一键选中并自动填好地址和协议。'
        ]
      },
      en: {
        items: [
          'Added "Pick a school": one tap fills the system URL and protocol.'
        ]
      }
    },
    {
      version: '1.31.0',
      date: '2026-12-18',
      zh: {
        items: [
          '新增「服务大厅/CAS」教务导入，登录后自动抓取课表。'
        ]
      },
      en: {
        items: [
          'Added Service Hall / CAS import; sign in and your timetable is fetched automatically.'
        ]
      }
    },
    {
      version: '1.30.0',
      date: '2026-12-18',
      zh: {
        items: [
          '新增「从教务系统导入」，首批支持强智、新正方。'
        ]
      },
      en: {
        items: [
          'Added school-system import, starting with Qiangzhi and New Zhengfang.'
        ]
      }
    },
    {
      version: '1.29.4',
      date: '2026-12-17',
      zh: {
        items: [
          '修好英文界面部分仍显示中文、以及课表图残留文字的问题。'
        ]
      },
      en: {
        items: [
          'Fixed remaining Chinese text in the English UI and residual text in exported images.'
        ]
      }
    },
    {
      version: '1.29.3',
      date: '2026-12-17',
      zh: {
        items: [
          '修好导出课表图颜色与错位、手机窄屏按钮重叠的问题。'
        ]
      },
      en: {
        items: [
          'Fixed exported timetable image colors and overlap, and overlapping top-bar buttons on narrow screens.'
        ]
      }
    },
    {
      version: '1.29.2',
      date: '2026-12-17',
      zh: {
        items: [
          '修好「跟随系统深色」在手机上不生效、英文节次单复数的问题。'
        ]
      },
      en: {
        items: [
          'Fixed follow-system dark mode on Android and English period plurals.'
        ]
      }
    },
    {
      version: '1.29.1',
      date: '2026-12-17',
      zh: {
        items: [
          '修好「一键开启」后日历弹窗被系统取消的问题。'
        ]
      },
      en: {
        items: [
          'Fixed the calendar dialog being cancelled after enabling all.'
        ]
      }
    },
    {
      version: '1.29.0',
      date: '2026-12-17',
      zh: {
        items: [
          '启动时自动检查通知和日历，更新后自动复查全部权限。'
        ]
      },
      en: {
        items: [
          'Startup now checks notifications and calendar, and re-checks all permissions after updates.'
        ]
      }
    },
    {
      version: '1.28.0',
      date: '2026-12-17',
      zh: {
        items: [
          '点提醒通知直达今日页并高亮对应课程。'
        ]
      },
      en: {
        items: [
          'Tapping a reminder opens Today and highlights the course.'
        ]
      }
    },
    {
      version: '1.27.0',
      date: '2026-12-17',
      zh: {
        items: [
          '新增每日早报、课表分享成图、跟随系统深色。'
        ]
      },
      en: {
        items: [
          'Added the daily digest, share-as-image, and follow-system dark mode.'
        ]
      }
    },
    {
      version: '1.26.1',
      date: '2026-12-17',
      zh: {
        items: [
          '修好今日页和时钟页倒计时滞后、补齐英文翻译。'
        ]
      },
      en: {
        items: [
          'Fixed countdown lag on Today and Clock, and completed the English translations.'
        ]
      }
    },
    {
      version: '1.26.0',
      date: '2026-12-16',
      zh: {
        items: [
          '图片导入后可选节次时间，也能自定义。'
        ]
      },
      en: {
        items: [
          'After image import you can pick the period times, or define your own.'
        ]
      }
    },
    {
      version: '1.25.0',
      date: '2026-12-16',
      zh: {
        items: [
          '设置里可发测试通知，弹窗补上无障碍语义。'
        ]
      },
      en: {
        items: [
          'You can send a test notification, and dialogs now have accessibility labels.'
        ]
      }
    },
    {
      version: '1.24.3',
      date: '2026-12-16',
      zh: {
        items: [
          '已下载的更新关掉后仍可从设置里重新打开安装。'
        ]
      },
      en: {
        items: [
          'A downloaded update can still be reopened from settings after closing it.'
        ]
      }
    },
    {
      version: '1.24.2',
      date: '2026-12-16',
      zh: {
        items: [
          '补齐英文界面遗漏文案，修好备份导入多出空字段的问题。'
        ]
      },
      en: {
        items: [
          'Completed missing English strings and fixed an empty field after restoring backups.'
        ]
      }
    },
    {
      version: '1.24.1',
      date: '2026-12-16',
      zh: {
        items: [
          '修好更新弹窗「更新内容」一条更新被拆成多条的问题。'
        ]
      },
      en: {
        items: [
          'Fixed the update dialog splitting one changelog item into many bullets.'
        ]
      }
    },
    {
      version: '1.24.0',
      date: '2026-12-16',
      zh: {
        items: [
          '下载完更新直接跳到安装。'
        ]
      },
      en: {
        items: [
          'After downloading, updates jump straight to install.'
        ]
      }
    },
    {
      version: '1.23.0',
      date: '2026-12-15',
      zh: {
        items: [
          '下载更新时显示进度条和已下载大小。'
        ]
      },
      en: {
        items: [
          'Download progress now shows a progress bar with size.'
        ]
      }
    },
    {
      version: '1.22.4',
      date: '2026-12-15',
      zh: {
        items: [
          '公告列表更紧凑，每条前一个圆点。'
        ]
      },
      en: {
        items: [
          'A more compact changelog, one bullet per item.'
        ]
      }
    },
    {
      version: '1.22.3',
      date: '2026-12-15',
      zh: {
        items: [
          '日历权限被永久拒绝时自动跳到系统设置，天气定位也修好了。'
        ]
      },
      en: {
        items: [
          'Calendar permission now jumps to system settings when denied, and weather location is fixed.'
        ]
      }
    },
    {
      version: '1.22.2',
      date: '2026-12-15',
      zh: {
        items: [
          '补齐英文界面的权限提示文案。'
        ]
      },
      en: {
        items: [
          'Completed the English permission strings.'
        ]
      }
    },
    {
      version: '1.22.1',
      date: '2026-12-15',
      zh: {
        items: [
          '修好通知权限显示错误、以及点了没反应的问题。'
        ]
      },
      en: {
        items: [
          'Fixed notification permission showing the wrong state and dead taps.'
        ]
      }
    },
    {
      version: '1.22.0',
      date: '2026-12-10',
      zh: {
        items: [
          '新增「账号与同步」：课表加密备份到自己的服务器，换机可取回。'
        ]
      },
      en: {
        items: [
          'Added account & sync: encrypted backup to your own server, restorable on a new phone.'
        ]
      }
    },
    {
      version: '1.21.2',
      date: '2026-12-10',
      zh: {
        items: [
          '连堂课只在第一节提醒一次，下课也只响一次。'
        ]
      },
      en: {
        items: [
          'Back-to-back classes now remind once at the start and once at the end.'
        ]
      }
    },
    {
      version: '1.21.1',
      date: '2026-12-09',
      zh: {
        items: [
          '修好课程时间重叠或倒序，节数超出自动夹到最后一节。'
        ]
      },
      en: {
        items: [
          'Fixed overlapping or reversed times, and overflow periods clamp to the last slot.'
        ]
      }
    },
    {
      version: '1.21.0',
      date: '2026-12-09',
      zh: {
        items: [
          '新增「课程时间」滚轮设置和课程表图片识别。'
        ]
      },
      en: {
        items: [
          'Added the period-time wheel settings and timetable image recognition.'
        ]
      }
    },
    {
      version: '1.20.1',
      date: '2026-12-09',
      zh: {
        items: [
          '入场页按语言直接显示，文字排版不再拥挤溢出。'
        ]
      },
      en: {
        items: [
          'The splash screen now shows your language directly, with a cleaner layout.'
        ]
      }
    },
    {
      version: '1.20.0',
      date: '2026-12-09',
      zh: {
        items: [
          '默认节次时间升级后自动应用，改过的课表原样保留。'
        ]
      },
      en: {
        items: [
          'Default period times now apply automatically on upgrade, keeping your custom edits.'
        ]
      }
    },
    {
      version: '1.19.3',
      date: '2026-12-09',
      zh: {
        items: [
          '第 6 节课调整为 14:30 开始。'
        ]
      },
      en: {
        items: [
          'Period 6 now starts at 14:30.'
        ]
      }
    },
    {
      version: '1.19.2',
      date: '2026-12-09',
      zh: {
        items: [
          '下午第 5–9 节整体提前 30 分钟。'
        ]
      },
      en: {
        items: [
          'Afternoon periods 5-9 moved 30 minutes earlier.'
        ]
      }
    },
    {
      version: '1.19.1',
      date: '2026-12-09',
      zh: {
        items: [
          '修好应用内更新下载完卡住、无法继续安装的问题。'
        ]
      },
      en: {
        items: [
          'Fixed in-app update getting stuck downloading and unable to install.'
        ]
      }
    },
    {
      version: '1.19.0',
      date: '2026-12-09',
      zh: {
        items: [
          '修好 PDF 课表导入识别，新增 13 节默认课表和应用内更新。'
        ]
      },
      en: {
        items: [
          'Fixed PDF timetable import, added the 13-period default and in-app updates.'
        ]
      }
    },
    {
      version: '1.18.4',
      date: '2026-12-07',
      zh: {
        items: [
          '移除时钟页入口，界面更简洁。'
        ]
      },
      en: {
        items: [
          'Removed the clock tab for a cleaner UI.'
        ]
      }
    },
  ];

  global.SakuraReleaseNotes = RELEASE_NOTES;
  if (typeof module !== 'undefined' && module.exports) module.exports = RELEASE_NOTES;
})(typeof window !== 'undefined' ? window : globalThis);
