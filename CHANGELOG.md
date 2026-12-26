# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions use
[Semantic Versioning](https://semver.org/) loosely while the project is WIP.

## [1.63.3] - 2026-12-26

### Changed

- **任务栏筛选顺序与默认页（`ui.js` / `ui-actions.js`）**：筛选栏改为 `今天 / 本周 / 全部 / ★ 置顶`，「全部」移到「本周」后，默认进入 `今天`。
- **任务栏「今日」接入已过期与按需隐藏（`ui.js`）**：`today` 筛选包含 `due <= todayKey`，有未完成过期任务时在底部显示「已过期」分组，没有则不显示小标题。
- **课表表头置顶星星放大（`features.css` / `profile.css`）**：`.wh-star` 调大至 `17px`（`top: -9px; right: -4px`），角标调为 `11px × 11px` / `7px`，顶部留白增至 `9px`。

## [1.63.2] - 2026-12-26

### Fixed

- **前端交互与崩溃修复（`ui.js` / `ui-actions.js` / `ui-settings.js` / `ui-gestures.js` / `ui-ai.js`）**：
  - 导出 `copyText` 与 `currentWeek`，修复分享码生成/复制及多课表对比弹窗运行时报错；修复顶栏 `+` 菜单「手动添加课程」与撤销导入 `S.setActive` 报错。
  - 修复 `openPopMenu` 未阻止冒泡导致菜单项二次触发，并增加底边越界自动上翻与滚动上限；移除冲突的重复抽屉下拉监听器 `swipeDetailSheet`。
  - 修复 `viewCache` 在设置/任务栏/滑周后的脏 DOM 缓存；修复 `dissolveTodoRow` 与 `pin-memo` 在 `.tt-swipe-wrap` 下的 DOM 错位与露红；修复返回前台误弹不可关闭权限弹窗。
  - 修复多课表对比空选回弹、同表冲突双计、停课未过滤及临时调课节次；修复预设色盘 `paletteId` 丢失、导入预览修改不刷新、表头星星手机端上沿裁切与 `school-az-bubble` 被遮挡。
- **核心域、存储与同步（`domain.js` / `store.js` / `ai.js` / `sync.js` / `context.js`）**：
  - 修复 `weekOf` 夏令时偏移、`parseYMD` 非法日期进位、`parseWeeks` 混合周次奇偶误染、`layoutLanes` 共享边界节次未分道、`toICS`/`nowState` 忽略 `stoppedFrom` 与分享码丢课程级教室。
  - 修复 `cleanMemos`/`cleanTasks` 丢失 `doneAt`、`mergeRemote` 丢弃远端备忘、`copySchedule` 浅拷贝任务及 `normalize` 清洗恶意 ID/时间；修复 AI `override` 结束节次取起始时间与 `context.js` 分享码正则不匹配 `SAKURA1-`。
- **导入与教务抓取（`memo-importer.js` / `importer.js` / `edu.js`）**：
  - 修复 `memo-importer.js` 非 Unicode 字符类破坏 Emoji、ICS UTC `Z` 时区偏移与 `VALARM` 泄漏、Todoist JSON `due` 对象短路与 CSV 列映射错乱。
  - 修复 `importer.js` 过滤 WakeUp `00:00` 占位节次与支持 8 位色、解包樱花自身备份 JSON、智能导入解析 CSV 与 ICS `Z`/`BYDAY`/`UNTIL` 修正。
  - 修复 `edu.js` 将晚间第 11–17 节误拆为 1–7 节、多时段串格、双引擎教师分隔符重复与嵌套 `<table>` 截断。
- **Android 原生层与构建（`native.js` / `secret.js` / `webdav.js` / `sw.js` / `build.js` / `android/`）**：
  - 修复上课中途打开 App 取消 `|mute_off`（卡死勿扰）与 `|end` 闹钟，并将 `|end` 改为可滑掉通知；闹钟排序改按实际触发时间。
  - 新增 `SakuraBridge.webdavRequest` 绕开 WebView CORS；修复 `onShowFileChooser` 支持所有课表与备忘文件类型；修复冷启动桌面快捷方式竞态与 `new_memo` 入口。
  - 修复 Android 8+ 关闭通知震动无效（新增无震动渠道）、`CalendarSync` `SYNC_EVENTS=1` 与兼容非主日历、`AlarmScheduler` 后台串行同步、教务 WebView 生命周期清理与 `ApkProvider` 路径校验。

## [1.63.1] - 2026-12-26

### Changed

- **「切换课表」弹窗小标题分组（`ui-actions.js`）**：补充 `切换课表` / `管理与工具` 小标题，对齐导出弹窗视觉层次。
- **统一「共同空课对比」入口与命名（`ui-actions.js` / `ui-import.js`）**：统一使用 `共同空课对比` 并直达 `open-compare-multi` 多课表网格弹窗。
- **导入文件名课表自动美化（`ui-actions.js`）**：识别 `timeTableForStu*` / `schedule*` / 纯英文默认导出文件名时，自动命名为 `新课表 M-D`。
- **课表表头星星精修（`features.css`）**：星星外移搭在表格上边框（`top: -7px; right: -2px`），角标缩至 `9px × 9px` / `6.5px`。
- **任务栏「已过期」放底部（`ui.js`）**：不再置顶，统一放至列表最底部并按日期/时间/重要程度排序。

### Fixed

- **跨课表串星修复（`ui.js`）**：`collectAllTodos(sem)` 严格按 `scheduleId` 过滤当前课表，避免其他课表置顶任务出现在当前课表表头。

## [1.63.0] - 2026-12-25

### Changed

- **全局更名为「任务栏」与图标更新（`ui.js` / `features.css`）**：底栏、侧栏、标题统一改为「任务栏」并换用清单勾选图标 `ICON.task`。
- **任务栏按日重构（`ui.js` / `features.css`）**：筛选改为 `全部 / 今天 / 本周 / ★ 置顶`；移除快速输入框改为「新建任务」按钮；固定显示 `今天 / 明天 / 后天 / 大后天` + 日期小字，更远仅显示月日；置顶任务恒在当日最上、其余按时间排序；已完成收在对应日期小标题内的 `.tt-day-done`。
- **课表表头置顶星星（`ui.js` / `features.css`）**：移除时间格星星，改为显示在星期表头右上角，仅统计当天未完成的置顶任务并在星星右下角显示数量小字。
- **右滑与日期标签精修（`features.css` / `ui-gestures.js`）**：右滑仅保留无缝衔接的「删除」按钮（默认完全隐藏，彻底消除点击漏红与划掉透底）；去掉 `.tt-due-tag` 边框并独立点击反馈；标题后新增带颜色的 `普通 / 重要 / 紧急` 小字。

### Added

- **多格式任务/备忘/日历导入（`assets/js/memo-importer.js` / `ui-settings.js` / `ui-actions.js` / `index.html`）**：任务栏右上角新增导入按钮，支持 `.ics`、`.csv`、`.json`、`.md`、`.txt` 及粘贴手机备忘文本自动分流解析。

### Fixed

- **修复编辑任务日期按钮图标显示 `undefined`（`ui.js`）**：补齐 `ICON.calendar` 图标定义。

## [1.62.0] - 2026-12-25

### Added

- **独立「提醒」页与底栏重构（`ui.js` / `features.css` / `ui-actions.js` / `ui-gestures.js`）**：
  - 底栏重构为 `课表 | 今日 | 提醒 | 个人`，并在 `提醒` Tab 图标上显示过期与今日未完成角标。
  - 将「导入与导出 / 分享码」入口放在「个人 → 常用设置」顶部（并保留课表 `+` 菜单与空课表入口）。
  - 独立提醒页支持滑动药丸筛选（全部 / 今天 / 接下来 / 置顶）、回车快速添加、按时间轴分组、今日进度环、完成微光、明日待办预览、本周已完成统计（`store.js` 记录 `doneAt`）。
  - 新增单条左滑快捷操作（改明天 / 删除，防误触滚动/切页）、日期标签快捷改期菜单与分层触感反馈。
- **课表时间格星星聚合（`ui.js` / `features.css`）**：同一时间段最多显示 1 颗金色星星，多条合并显示数字角标。
- **Android 最高刷新率申请（`MainActivity.java`）**：启动时自动选择同分辨率最高刷新率显示模式（90/120Hz）。

### Changed

- **精简「今日」页（`ui.js`）**：今日页仅保留今日课程、倒计时、天气、考试倒计时与最多 3 条置顶/近期提醒预览，并提供「查看全部」跳至提醒页。

## [1.61.1] - 2026-12-25

### Fixed

- **285 所高校适配脚本全量审计加固（`edu.js`）**：
  - 补全缺失包裹键：`courses`、`courseInfo`、`Data`、`kcb`、`scheduleList`。
  - 补全缺失字段别名：`zcstr`、`building`、`classTime`、`weekStr`、`weeksStr`。
  - 修复 `fetchServiceHallTimetable()` 中 `parseServiceHallData(body) || parseAiSchedulePayload(body)` 因真值错误对象短路导致 `AISchedule` 格式未执行的问题。
  - 修复 `parseWeeksText()` 在混合周次（如 `1-4周,6-12周(双)`）时把末尾 `(双)` 误应用到已带 `周` 的前段的问题。

### Added

- **未来提醒「接下来」分组与相对标签（`ui.js` / `features.css`）**：今日页备忘与提醒新增 `已过期 / 今天 / 明天 / 后天 / N 天后` 标签，并将后天及更远的提醒归入默认展开的 `接下来（N）` 分组。
- **教务登录页动态步骤引导（`MainActivity.java` / `ui-actions.js`）**：按当前 URL 动态提示「第 1 步登录 → 第 2 步进入课表页 → 第 3 步点完成」；导出脱敏样本后给出可直接附带反馈的提示。

## [1.61.0] - 2026-12-25

### Fixed

- **Windows 桌面离线 OCR 与课表解析器兼容（`assets/js/importer.js` / `assets/js/node-ocr.js`）**：WinRT 中文 OCR 会把连字符「-」误识为汉字「一」（`第1一2节`、`1一16周`、`教A一101`），`ocrNormDigits` 与 `ocrClean` 现在仅在「数字或字母 + 一 + 数字」场景归一化为连字符，并放宽同列行距阈值以容忍 OCR 漏识教师行；真实截图实测 Windows OCR 与 Android ML Kit 均解析出 9 门课且无警告。另：macOS Vision 可用性改为验证框架可编译、`ocrAvailable()` 只缓存成功结果、Swift/PowerShell 输出改为取最后一行合法 JSON。
- **空课对比双入口互不遮蔽（`ui-actions.js` / `ui-settings.js` / `ui-gestures.js` / `ui-import.js`）**：拆分重复的 `case 'compare'` 与 `case 'open-compare'`，双人对比改用 `compare-pair` + `open-compare`，多课表对比保留 `compare` + `open-compare-multi`，并为双人对比下拉补 `data-cmp` change 处理与节次循环钳制。
- **WebDAV 云端恢复反馈（`ui-actions.js`）**：`setMsg` 改为每次按 id 重新获取 `#wd-status`，不再写入 `render()` 前的旧 DOM 节点，恢复成功或格式错误提示均可见。
- **PWA 离线缓存（`sw.js` / `tools/check-docs.mjs`）**：补入 `assets/js/webdav.js`，`check-docs.mjs` 新增「index.html 本地脚本/样式全部在 sw.js ASSETS 中」校验，防止再次遗漏。
- **Android 桌面快捷方式资源（`res/xml/shortcuts.xml` / `res/values/strings.xml`）**：v1.60.0 将中文直接写进 `shortcutShortLabel` / `shortcutLongLabel`，aapt2 要求资源引用导致 APK 构建失败；改为 `@string/shortcut_*` 并补齐字符串资源。

### Security

- **WebDAV 应用密码安全存储（`secret.js` / `webdav.js` / `main.js` / `preload.js` / `SakuraBridge.java` / `SecretStore.java`）**：由明文 `localStorage` 迁移到 Android Keystore（独立 `webdav` 槽）、Electron safeStorage（`sakura-webdav-key.bin`）与网页端 `sessionStorage`，旧明文读取后自动清除，不进入 JSON 备份；文件名增加 `../` 路径穿越拦截。

### Tests

- 逻辑 392 → 395（importer 44 → 45：WinRT 真实 OCR 回归；secret 8 → 10：WebDAV 独立槽）；UI 冒烟 263 → 270（两个对比入口、data-cmp 切换、WebDAV 恢复反馈、密码迁移与路径穿越）。

## [1.60.0] - 2026-12-25

### Added

- **WebDAV 多端同步（`assets/js/webdav.js` / `ui-settings.js` / `ui-actions.js` / `index.html`）**：支持坚果云、Alist、群晖等 WebDAV 网盘的连通测试（`PROPFIND`）、备份上传（`PUT`）与云端恢复（`GET`）；密码单独存放本机，不写入 JSON 备份文件，上传成功后自动刷新 `lastBackupAt`。
- **对比共同空课（`ui-settings.js` / `ui-import.js` / `ui-actions.js` / `import.css`）**：在「导入导出 → 分享与导出」新增「对比共同空课」入口，支持多选本地课表并按周切换查看 7 天 × N 节共同空闲网格。
- **链接分享码识别（`ui.js`）**：启动时识别 `#import=<code>` / `?import=<code>`，自动切到分享页并预填分享码等待确认。
- **Android 桌面快捷方式（`res/xml/shortcuts.xml` / `AndroidManifest.xml` / `MainActivity.java` / `ui.js`）**：长按图标可直达「今日课程」「新建提醒」「导入课表」。

## [1.59.5] - 2026-12-25

### Added

- **双引擎并行合并抓取（`ui.js` / `edu.js`）**：教务导入不再在 `shiguangData` 命中后跳过通用引擎，改为同时运行并按归一化课名（统一全半角括号与去掉 `[课程代码]` 前缀）+ 星期/节次/排序周次智能合并去重；`result.meta` 记录补齐门数并在提示中展示。
- **AISchedule 标准格式兼容（`edu.js`）**：新增 `parseAiSchedulePayload()`，支持数组与 `{ courseInfos }` 结构并正确拆分非连续节次，自动并入 `fetchServiceHallTimetable()`。
- **登录页实时抓包计数（`MainActivity.java`）**：教务登录覆盖层工具栏新增「已抓 N 条」实时计数角标（每 1.5s 刷新），捕获到接口后变绿提示。
- **考试记录识别提示（`edu.js`）**：新增 `parseExamCount()`，发现考试数据时写入提示并避免混入常规课表。

## [1.59.4] - 2026-12-25

### Fixed

- **教务抓包防漏课加固（`edu.js` / `MainActivity.java`）**：
  - `fetchServiceHallTimetable` 改为通过 `mergeServiceHallCourses()` 合并全部命中 JSON 响应与 HTML/FullCalendar 遗漏课程，不再只取单份最大响应。
  - 修复 `parseYPSJDD` 兼容分号/换行、省略「第」、单节写法，保留周次内部逗号（`2-8,10-16周(单)` / `3周,5周,7-9周`），并在 `parseServiceHallData` 中保留换行与 `<br>` 不再被 `htmlText()` 吞并。
  - 修复 `parseWeeksText` 尾部 `(单)`/`(双)` 统一作用于整段周次；`sjdd`/`sksj`/`timePlace` 优先尝试 `parseYPSJDD`；`parseScheduleText` 按 `|` 分段避免跨时段串号。
  - `MainActivity.java` 抓包钩子按 `url + length + head` 去重，上限提至 `200` 条，含课表关键词的 JSON 放宽至 `1.2 MB`。
  - 被跳过的缺字段课程现会在 `warnings` 中列出课程名。
- **恢复「导出抓取数据」入口（`ui.js` / `ui-import.js`）**：导入成功不再清空 `captured`/`html`，预览弹窗左下角与导入卡片外层均可直接导出。

## [1.59.3] - 2026-12-25

### Changed

- **按需权限改造（`ui.js` / `ui-settings.js` / `ui-actions.js`）**：冷启动取消开屏强制权限弹窗（0 权限直接进课表/导入）；将日历权限移出 `missingMandatory()` 改为按需开启；保留通知、精确闹钟与锁屏/悬浮通知为强制项（仅开启提醒时触发）。
- **四主视图常驻缓存（`ui.js`）**：纯切页时复用已挂载的 `.view` DOM 节点并局部更新顶栏/侧栏/底栏状态，消除重复 `innerHTML` 重建；数据变更时自动失效缓存防止脏数据。
- **Android 冷启动主题对齐（`MainActivity.java` / `SakuraBridge.java`）**：持久化 `last_bar_bg` 与 `last_light_icons`，首帧即同步窗口背景、WebView 底色与系统栏颜色。
- **教务处网址一键粘贴与规范化（`ui-import.js` / `ui-actions.js` / `ui-gestures.js` / `ui.js` / `import.css`）**：手动填地址栏新增「粘贴」按钮，自动去除空白/换行并补全 `https://` 前缀与协议识别。
- **本地备份轻提示（`ui-settings.js` / `polish.css`）**：超过 30 天未导出备份时，在「个人 → 备份与恢复」旁显示低调小圆点与「建议备份」提示，不弹窗打扰。

## [1.59.2] - 2026-12-25

### Changed

- **轻量毛玻璃回归（`components.css` / `base.css` / `views.css` / `features.css`）**：将 `blur(3px)` 提升至柔和的 `blur(5px)`（课程详情抽屉遮罩 `blur(4px)`），并在抽屉滑出关闭瞬间关闭 `backdrop-filter` 保持流畅。
- **提醒完成/删除零跳动补位（`ui-ai.js` / `ui-actions.js`）**：同步动画 `height: 0px` 与 `margin-bottom: -5px`（精准抵消 `.today-tasks` `gap: 5px`）并放缓至 `480ms`，消除收起末尾的小幅跳动。

## [1.59.1] - 2026-12-25

### Fixed

- **课程详情抽屉关闭闪烁与掉帧（`ui-settings.js` / `components.css`）**：关闭时不再清空 inline `transform`，改为从当前位置直接过渡至 `translateY(100%)`；抽屉遮罩取消实时模糊并启用 `will-change: transform`。
- **今日「已完成」栏常驻（`ui.js` / `ui-ai.js`）**：无已完成项时常驻显示 `已完成（0）`（展开提示 `还没有已完成的提醒`），消除新增或清空时的突兀跳变。

### Changed

- **手写笔尖涂抹划掉动画（`features.css` / `ui-actions.js`）**：将划掉线条调整为微倾 `2.5px` 柔和笔迹并放慢至 `420ms`，搭配纸片轻微压皱与 `340ms` 平滑收起。

## [1.59.0] - 2026-12-25

### Added

- **黄色星标置顶与课表提醒联动（`ui.js` / `ui-actions.js` / `features.css` / `polish.css`）**：提醒/任务星标统一为黄色 `#F5B301`，点击置顶后原地移至列表顶部；同时设有日期与时间的未完成提醒会在周视图对应日期与时间位置显示金色星星标记，点击直达今日页并打开该任务详情。

### Changed

- **精简教务导入卡片（`ui-import.js` / `ui-actions.js` / `import.css`）**：移除「找不到学校？…」「打开教务系统登录」与底部小字；保留「选择学校」+「手动填写教务处地址」按钮，点击后再展开教务系统选择、网址输入框与「进入网址」。
- **全面流畅度优化（`base.css` / `components.css` / `features.css` / `views.css` / `tokens.css` / `main.js` / `MainActivity.java`）**：毛玻璃模糊半径统一降至 `blur(3px)`，精简多层大扩散阴影，后台时暂停 `UI.tick()`，长列表启用 `content-visibility: auto`，Android WebView 显式开启 `LAYER_TYPE_HARDWARE`。

## [1.58.8] - 2026-12-25

### Fixed

- **周次解析增强（`domain.js`）**：支持 `1-8,10-16周(单)` / `1-4,6,8-10(双)` 尾部奇偶限定作用于整句、纯 `单周` / `双周`、`1-16周（全周）` 及英文 `odd` / `even`。
- **作息识别修复（`importer.js`）**：兼容全角冒号 `：`；跳过 `午休 / 午餐 / 午饭 / 晚餐 / 晚饭 / 休息 / 饭点` 等非上课时间段。
- **小爱课表脏数据校验（`edu.js`）**：`parseAiScheduleResult()` 在 clamp 之前丢弃非法 `day`（如 `0` / `NaN` / `>7`）。

## [1.58.7] - 2026-12-25

### Fixed

- **长按拖动课程块中断（`ui-gestures.js` / `polish.css`）**：`pointermove` 与新增的 `touchmove` 监听改为 `{ passive: false }`，拖拽期间启用 `touch-action: none`，防止移除人工滚动拦截后原生滚动抢占并触发 `pointercancel`；同时拖拽期间禁用课程块 `pointer-events`，让 `elementFromPoint` 精准命中目标格子。
- **拖拽保存丢失扩展字段（`ui-gestures.js`）**：`apply()` 改用 `S.upsertCourse({ ...course, sessions: course.sessions })`，保留考勤、考试、待办与 `stoppedFrom`。

## [1.58.6] - 2026-12-24

### Changed

- **纯净交叉淡入切肤（`ui.js` / `base.css`）**：移除 `clip-path: circle()` 裁切扩散与 `--vt-x / --vt-y / --vt-r` 变量计算，改为 `260ms cubic-bezier(.4, 0, .2, 1)` 柔和交叉淡入，状态栏延后同步不变。

## [1.58.5] - 2026-12-24

### Fixed

- **红米 / HyperOS 主题圆形揭示错位与首帧闪烁（`ui.js` / `base.css`）**：在 `startViewTransition` 之前注入 `--vt-x / --vt-y / --vt-r` 并由 CSS 直接驱动 `::view-transition-new(root)` `clip-path`（首帧即 `circle(0)`）；移除 `object-fit: cover` 避免快照拉伸错位；`AndroidSakura.setBars()` 延后至 `vt.finished` 后执行；时长调整为 `460ms`。

## [1.58.4] - 2026-12-24

### Fixed

- **纯黑 ↔ 暮砂切肤卡顿（`base.css` / `ui.js`）**：移除 `.wash` 全屏 `filter: blur(8px)` 与 `body::after` 的 SVG `feTurbulence` 噪点层，切肤期间挂上 `html.is-theme-switching` 暂停子元素 `transition`，不再抢占 GPU/CPU。
- **删除/划掉提醒后全屏卡一下（`ui-ai.js` / `ui-actions.js`）**：收起动画不再每帧动画 `padding` 与 `borderWidth`，仅过渡 `height` / `opacity` / `transform`，并在 `requestAnimationFrame` 内衔接刷新。

### Changed

- **导航栏滑页放缓（`base.css`）**：`viewSlideNext` / `viewSlidePrev` 放缓至 `380ms`、行程收敛至 `±14%`，减少急促卡顿感。

## [1.58.3] - 2026-12-24

### Fixed

- **删除已完成任务后空栏残留（`ui-ai.js`）**：删除 `.tt-done-details` 内条目后实时更新 `已完成（N）` 计数，归零时自动移除整个折叠栏。

### Changed

- **移除划掉任务底部弹幕（`ui-actions.js`）**：勾选完成备忘/任务不再弹出底部 `toastUndo` 提示条。
- **切肤扩散放缓三倍（`ui.js`）**：`switchThemeSmooth` 动画时长由 `560ms` 调整为 `1680ms`。

## [1.58.2] - 2026-12-24

### Fixed

- **切页斜向刷新错觉（`ui-actions.js`）**：底部导航切换时将 `window.scrollTo(0, 0)` 改为 `behavior: 'instant'`，彻底消除全局 `scroll-behavior: smooth` 与水平滑页叠加造成的斜向漂移。

### Changed

- **更顺滑的切肤过渡（`ui.js`）**：`switchThemeSmooth` 在非设置页跳过 `this.render(true)` 整页 DOM 重建，直接切换主题变量并播放 `560ms` 圆形揭示。
- **一笔划掉备忘动画（`features.css` / `ui-actions.js`）**：勾选完成时先以纯 GPU `transform: scaleX(0 → 1)`（`220ms`）从左向右划过标题并微弹勾选框，再顺滑收起行高（`260ms`）。
- **删除衔接优化（`ui-ai.js`）**：紧凑同步透明度与高度塌缩（`380ms` / `400ms` 移除），消除空档停顿，并给空列表提示加上淡入过渡。

## [1.58.1] - 2026-12-24

### Changed

- **真正圆形揭示切肤（`ui.js` / `base.css`）**：放弃会遮盖画面的纯色波纹，恢复 `document.startViewTransition` 实时扩散（老主题在外、新主题在内），缓速至 `680ms cubic-bezier(.25, .1, .25, 1)`，终止半径 `× 1.08` 并补齐 `::view-transition-group(root) { overflow: hidden }`，彻底消除右下角色块残留。
- **删课消散大幅减负（`ui-ai.js` / `ui-actions.js`）**：删除课程后延迟一帧再创建粒子画布，避开删数据/关弹窗/重建棋盘同一帧拥堵；每个目标使用独立紧贴小画布，总粒子封顶 `420`、`dpr ≤ 1.15`。
- **纯 GPU 滑页切页（`base.css`）**：`viewSlideNext` / `viewSlidePrev` 移除 `opacity` 混合，改用 `will-change: transform; backface-visibility: hidden;` + `translate3d(±18%, 0, 0)`（`240ms`）。

## [1.58.0] - 2026-12-24

### Fixed

- **切肤严重卡顿与右下角色块撕裂（`ui.js` / `base.css`）**：移除 `document.startViewTransition` 整屏双快照截屏与 `width/height` 布局动画，改为纯 GPU 合成层 `transform: scale()` + `opacity` 圆形波纹覆盖切肤，彻底零卡顿、零色块错误。
- **粒子消散严重卡顿（`ui-ai.js`）**：改为局部包围盒 `clearRect`（省 ~90% 清屏面积）、预分配 `Float32Array`/`Int32Array` 4 透明度桶零 GC 循环、`dpr` 封顶 `1.25`，控制在满帧细腻区间（`380–680` 颗）。
- **重新进入软件闪屏（`main.js` / `ui-gestures.js`）**：移除启动时的 `setSplashBars(true)` 纯白闪烁；`sakura:resume` 不再无条件全页重建，仅在周次/日期/主题真正变化时刷新。

### Added

- **渐进式导入预览（`ui-import.js` / `ui-actions.js` / `import.css`）**：顶部新增 7 列缩略周课表（标红冲突/标黄待核对），异常行置顶并默认折叠正常课程；同名课程支持「一键合并同名」，时间编辑展开提供 `全学期 / 单周 / 双周` 快捷按钮。
- **常用作息模板（`ui-import.js` / `ui-actions.js`）**：作息确认步骤新增「存为我的作息」与「我的作息」复用按钮（`localStorage`）。
- **导入撤销与非阻塞收尾卡（`ui-import.js` / `ui-actions.js` / `ui.js`）**：导入完成提供 `toastUndo` 一键删除回退，并在周视图底部显示轻量收尾卡（开启提醒 / 小组件 / 跳过）。

## [1.57.5] - 2026-12-24

### Changed

- **全局隐藏滚动条（`base.css` / `MainActivity.java`）**：所有滚动容器与 WebView 隐藏垂直/水平滚动条，避免滑动时右侧出现系统滑条。
- **恢复原生 1:1 滚动灵敏度（`ui-gestures.js`）**：移除人工 `FACTOR = 0.9` 与 `preventDefault` 拦截限速，交由系统原生滚动与物理惯性处理，手感接近微信。
- **底栏切页滑页动画（`base.css`）**：`viewSlideNext` / `viewSlidePrev` 改为 `translateX(±30%) → 0`、`opacity: .92 → 1`（`280ms`），衔接自然干脆。

## [1.57.4] - 2026-12-24

### Changed

- **极致细腻粉尘消散（`ui-ai.js`）**：抽离通用 `dissolveRects()`，改用 `Float32Array` + 10 透明度桶 + 按面积自适应 `2,800–6,200` 颗超微粉尘（`0.34–0.72px`），`dpr` 上限调至 `1.75` 保证手机流畅不卡顿。
- **删除课程同色消散（`ui-actions.js`）**：删除课程时采样周视图中可见的课程块并使用该课程自身颜色播完粉尘消散，同时调用 `settleWeekBoard()` 局部刷新棋盘。
- **底栏图标柔化（`profile.css` / `polish.css`）**：将底栏 `tabPop` 改为更舒缓的 `cubic-bezier(.16, 1, .3, 1)`（`340ms`）淡入微升。
- **预设色盘选中高亮（`ui-settings.js` / `ui-actions.js` / `polish.css`）**：记录 `style.paletteId`，当前色盘卡片显示主题色加粗边框、微光外环与「已选用」徽标。
- **课程块实色混底（`views.css`）**：改为不透明 `color-mix(in srgb, var(--c) var(--course-mix), var(--surface-solid))`，彻底杜绝与「今日」列底色重叠。

### Fixed

- **顶部菜单涟漪逃逸（`polish.css` / `ui.js`）**：补齐 `.pop-menu-item`、`.tt-row`、`.memo-pin-star` 的 `position: relative; overflow: hidden;`，并在 `spawnRipple()` 中拦截 `position: static` 容器。

## [1.57.3] - 2026-12-24

### Changed

- **底栏方向感知滑动（`ui.js` / `base.css`）**：按 Tab 顺序添加 `.is-dir-next` / `.is-dir-prev`，切换视图时左右轻微滑入（`14px`，`260ms`）。
- **主题扩散柔光环（`ui.js` / `base.css`）**：圆形揭示边缘叠一道极淡主题色柔光环，与 `clip-path` 动画同步扩散。
- **详情抽屉曲线同步与阻尼（`ui-gestures.js` / `components.css`）**：遮罩与抽屉开合统一 `260ms cubic-bezier(.22, 1, .36, 1)`，下拉超过 `76px` 后施加 `0.62` 系数柔和阻尼。
- **完成待办收起衔接（`ui-actions.js` / `features.css`）**：勾选完成时先播放打勾微弹、划掉与行高收起（`270ms`），再归入已完成折叠区。
- **居中弹窗统一进出场（`ui-settings.js` / `components.css`）**：进场 `scale(.97 → 1)`（`200ms`），关闭播放 `140ms` 淡出微缩动画。

## [1.57.2] - 2026-12-24

### Added

- **主题切换圆形扩散转场（`ui.js` / `ui-actions.js` / `base.css`）**：点击右上角切换主题或选择皮肤时，基于 `document.startViewTransition` 从按钮中心向外 `clip-path: circle()` 平滑扩散揭示新主题（`540ms`）；不支持或开启减少动效时自动直切。

### Changed

- **2,500 颗波浪式微粒尘埃（`ui-ai.js`）**：删除待办粒子增至 `2,500` 颗，增加从左到右微风波浪式先后起飞与速度差，采用 8 透明度桶批量 `fillRect` 绘制，流畅度与质感同步提升。
- **精简底部黑色 toast（`ui.js` / `ui-actions.js` / `ui-gestures.js`）**：`toast()` 仅保留 `warn=true` 的警告/错误提示，撤销类提示保留 `toastUndo()`，常规成功操作不再弹出黑色胶囊。
- **统一课程块边缘（`polish.css`）**：移除 `.week-page .board .block.is-now` 额外双层边框与光晕，拖拽课程落入当前时间段后边缘样式与其他课程保持完全一致。

### Fixed

- **根治同页操作闪白（`base.css` / `ui-gestures.js`）**：将 `viewIn` 淡入动画限定为 `.app.is-view-switch .view`，消除同页 `render(true)` 引发的整屏 `opacity: 0 → 1` 闪烁；拖动课程落位改为调用 `settleWeekBoard()` 局部刷新棋盘。

## [1.57.1] - 2026-12-24

### Fixed

- **设置页卡片圆角边框缺失（`profile.css`）**：将外框 `1px solid var(--line)` 从被裁切的 `.set-item` 统一移到 `.set-card`（`border-radius: 16px`），组内仅保留顶部分割线，四边圆角完全闭合。

### Changed

- **更细腻的纯主题色尘埃消散（`ui-ai.js`）**：删除粒子体积缩至约四分之一（边长 `0.44–0.96px`）、数量翻 4 倍（`312 → 1248` 颗），移除混色偏移并精确读取当前主题 `--accent` 的真实 RGB（兼容 `#hex` 与 `rgb()`），改用 `fillRect` + `globalAlpha` 保持流畅。

## [1.57.0] - 2026-12-24

### Added

- **安卓原生纯逻辑单元测试**：新增 `NativeLogic.java`，把 `SakuraBridge` 的 `parseContentRangeTotal` / `isZipMagic` / `sanitizeFilename` 与 `AlarmScheduler` 的 `code` 抽成不依赖 Android 框架的纯 JDK 方法；新增 `NativeLogicTest.java` 与跨平台运行器 `tools/android-test.mjs`（`npm run test:android`），并接入 CI 的 Android 构建 job。
- **公告双语数据完整性校验**：`i18n` 测试逐条检查更新公告 `zh` / `en` 条目等长、英文无中文且与中文不同。

### Changed

- **前端模块拆分（`ui.js` / `app.css`）**：`ui.js` 拆为核心 `ui.js` 与 `ui-import.js` / `ui-settings.js` / `ui-ai.js` / `ui-gestures.js` / `ui-actions.js`（统一挂到 `SakuraUI`，`index.html` 按序加载）；`app.css` 按章节拆为 `base.css`、`views.css`、`components.css`、`timetable.css`、`profile.css`、`features.css`、`import.css`、`polish.css` 八个文件（加载顺序即层叠顺序），`sw.js` 预缓存清单同步更新。
- **更新公告改为中英双语结构化**：新增 `assets/js/release-notes.js`（`SakuraReleaseNotes`，每条含 `version`、`date`、`zh`、`en`），`ui-settings.js` 按当前界面语言直接取用对应语言条目，不再依赖 `i18n.js` 的运行时文本匹配；`tools/release-notes.mjs` 改为读取 `zh.items`。
- **备忘与提醒按课表隔离**：`store.js` 的备忘新增 `scheduleId`，`memos` 只返回当前课表的备忘，切换课表即隔离；删除课表时同步清理该课表的备忘；旧数据与非法 `scheduleId` 自动归入当前课表。

### Fixed

- **删除待办未遵守「动态反馈」开关**：关闭动态反馈后，`dissolveTodoRow` 直接移除条目，不再创建粒子画布与高度塌缩动画。
- **版本检测启动竞态**：`checkVersion()` 增加请求序号守卫，过期的检测响应不再覆盖较新的结果。

### Tests

- `npm test`（含 `store` 备忘隔离与 `i18n` 公告双语校验）、`npm run test:ui`（含动态反馈删除待办与英文公告渲染）、`npm run test:android`、`npm run build` 全部通过。

## [1.56.24] - 2026-12-24

### Changed

- **列表与卡片排版节奏（`app.css`）**：收紧设置分组（`13px 15px`、`14px` 圆角、`1px` 分组细边）、今日待办（`gap: 5px`、`11px` 圆角）与导入导出卡片（`gap: 14px`、`padding: 16px 18px`）的内外间距，层次更紧凑有序。
- **减少抽屉重建闪烁（`ui.js`）**：课程详情抽屉内的 `toggle-absent`、`toggle-att-limit`、`att-step` 改为局部 DOM 更新，不再调用 `renderModal()` 重建整个抽屉。

### Tests

- 逻辑测试（含 `i18n` 1.56.24 公告英文断言）与 258 项 UI 冒烟全部通过。

## [1.56.23] - 2026-12-24

### Changed

- **实色化卡片与压实阴影（`tokens.css`）**：四套主题的 `--surface` / `--surface-2` 改为实色填充，普通卡片 `--shadow-sm` 置为 `none`，保留干净细边区分层次；弹窗/抽屉阴影改为中性低透明度投影。
- **无过冲阻尼按压（`app.css` / `ui.js`）**：将全局 `cubic-bezier(.34, 1.56, .64, 1)` 等过冲曲线统一改为 `cubic-bezier(.2, 0, 0, 1)`，按压缩放收敛至 `0.95–0.99`，滑动超过 `8px` 自动释放 `.is-pressed`。

### Fixed

- **今日页左右滑动待办卡片抽搐（`app.css` / `ui.js`）**：为 `.today-tasks` / `.tt-row` 增加 `touch-action: pan-y`，`.main` / `.view` 增加 `overflow-x: clip`，并修复 `scrollDamp()` 横滑让权时未重置 `scrollBehavior` 的问题。
- **底部导航重复点击仍有回弹（`app.css`）**：将 `.tab:active` / `.tab.is-pressed` 改为限定 `:not(.is-active)`，彻底消除 CSS 原生 `:active` 导致的当前页图标缩弹。

### Tests

- 逻辑测试（含 `i18n` 1.56.23 公告英文断言）与 258 项 UI 冒烟全部通过。

## [1.56.22] - 2026-12-24

### Fixed

- **时间滚轮初始空白彻底修复（`ui.js`）**：`initTermWheels()` 在容器隐藏（`scroll.clientHeight === 0`）时不再提前锁定 `__wheelInit`，展开后立即按 `scrollBehavior = 'auto'` 精确定位到当前本地时间，并修复滚动时 `#me-time-lbl` 查找作用域。
- **提醒条与置顶星标按压回弹（`app.css`）**：在 `.is-pressed` transform 规则中补齐 `.tt-row`（`scale(.975)`）与 `.memo-pin-star`（`scale(.86)`）。
- **底部导航重复点击无响应（`ui.js`）**：已在当前页面时重复点击对应 `.tab` 不再刷新页面、也不触发涟漪、按压回弹和震动。

### Changed

- **单画布微粒尘埃消散（`ui.js` / `app.css`）**：改为单个 `<canvas>` 绘制 **312 颗**（6 倍）微粒尘埃，尺寸缩至约四分之一，统一当前主题色（`--accent` 微调明暗），动画放缓至约 `1.55s`、列表塌缩补位放缓至 `0.62s`。

### Tests

- 逻辑测试（含 `i18n` 1.56.22 公告英文断言）与 258 项 UI 冒烟全部通过。

## [1.56.21] - 2026-12-24

### Changed

- **主题色粒子消散特效升级（`ui.js` / `app.css`）**：粒子数由 18 颗增至 **52 颗**，统一使用当前主题色系（`--accent` 明暗层次），粒子消散延至 `0.85s`、行高塌缩补位延至 `0.42s`，顺滑自然。
- **内置主题色迷你日历（`ui.js` / `app.css`）**：移除系统默认 `<input type="date">` 弹窗，改为内嵌主题色迷你日历（支持上下月切换、今天标圈、选中高亮与清除）。

### Fixed

- **时间滚轮初始空白 & 默认当前时间（`ui.js`）**：展开 `#me-time-wheel-box` 时延迟一帧调用 `initTermWheels` 修复初始空白，并将未设置时间时的默认初始值改为当前本地时间。

### Tests

- 逻辑测试（含 `i18n` 1.56.21 公告英文断言）与 258 项 UI 冒烟全部通过。

## [1.56.20] - 2026-12-24

### Changed

- **提醒编辑弹窗精修（`ui.js` / `app.css`）**：
  - 重要等级选中改为深色高对比背景（`普通` 主题色、`重要` 深琥珀、`紧急` 深红，配白字）。
  - 移除日期与时间快捷芯片；置顶复选框改为与列表一致的星星按钮（`☆ / ★`）。
  - 去除易触发安卓原生表盘弹窗的 `<input type="time">`，改为复用内置「时 / 分」滑动滚轮并实时回显当前时间。
  - 提醒条（`.tt-row`）同步接入与课程块相同的按压回弹与涟漪触感反馈。

### Fixed

- **删除确认 Bug 与粒子消散补位动画（`ui.js` / `app.css`）**：
  - 修复此前误传 `this.confirm()` 参数导致删除按钮显示 JS 源码的问题。
  - 删除确认改为类似顶栏的轻量浮动小菜单（不再全屏弹窗）。
  - 删除后播放 18 颗彩色粒子消散动画，并平滑塌缩行高使下方待办自动上移补位，不触发整页刷新。

### Tests

- 逻辑测试（含 `i18n` 1.56.20 公告英文断言）与 258 项 UI 冒烟全部通过。

## [1.56.19] - 2026-12-24

### Changed

- **备忘与提醒弹窗化 + 原地更新（`store.js` / `ui.js` / `app.css`）**：
  - 点击待办前圆圈才标记完成（含划掉动画与 3.6s 撤销 Toast）；点击条目本体弹出类似课程详情的底抽屉（无「临时调整」与关闭叉号，支持下拉关闭）。
  - 新建与编辑提醒改为独立弹窗（标题 / 详情内容 / 重要等级 / 置顶 / 快捷日期时间芯片：`今天/明天/后天` + `09:00/14:00/19:00/20:00/22:00`）。
  - 置顶星星与重要等级/日期时间切换全部改为原地更新 DOM，不再触发整页刷新。
  - 移除待办行右侧叉号，只保留星星；删除改为长按条目（520ms）弹出确认框（详情抽屉内也保留删除按钮）。

### Tests

- 逻辑测试（含 `i18n` 1.56.19 文案与公告英文断言）与 258 项 UI 冒烟全部通过。

## [1.56.18] - 2026-12-24

### Added

- **「今日」页独立任务栏（`store.js` / `ui.js` / `app.css` / `native.js`）**：
  - 新增 `memos` 独立随手记存储，与课程备忘合并展示在「今日 → 备忘与提醒」任务栏，支持直接快速添加、删改、置顶（`☆/★`）及三档优先级（`普通 / 重要 / 紧急`）。
  - 点击圆圈播放划掉淡出动画，沉到底部可折叠的 `已完成（N）` 列表，并弹出 3.6 秒可点击 `撤销` Toast。
  - 填写截止日期 + 具体时间后自动排入原生 `AlarmScheduler`（`memo|<id>`），到点弹出系统通知。

### Fixed

- **「选择学校」右侧 A–Z 字母索引条自适应高度（`app.css`）**：26 个字母均分容器高度，刚好完整显示不滚动不裁切。

### Tests

- 逻辑测试（含 `i18n` 1.56.18 文案与公告英文断言）与 258 项 UI 冒烟全部通过；本地真机测试 APK 已构建并验证。

## [1.56.17] - 2026-12-24

### Changed

- **选择学校体验优化（`ui.js` / `app.css`）**：
  - 进入「选择学校」不再自动聚焦 `#school-q`（不主动弹出软键盘）。
  - 移除列表内联字母分组头（`.school-az-head`），放宽右侧 A–Z 索引条宽度与间距。
  - 列表滚动时通过 `scroll` + `rAF` 同步高亮右侧当前首字母。
- **备份与恢复卡片排版重整（`ui.js` / `app.css`）**：
  - 将操作区包裹进 `.backup-panel-body`（独立内边距、整齐竖排），导出按钮铺满宽、选择文件区居中、版本提示与「恢复并覆盖」同行左右对齐。

### Tests

- 逻辑测试（含 `i18n` 1.56.17 公告断言）与 258 项 UI 冒烟全部通过。

## [1.56.16] - 2026-12-24

### Changed

- **选择学校去热门 + 字母索引快速滑动（`ui.js` / `app.css`）**：移除「热门学校」快捷栏，右侧 A–Z 索引栏支持手指按住快速滑动定位（桌面端可点击跳转）；说明文字追加「没找到？手动输入教务处地址」。

### Fixed

- **备份与恢复卡片错位（`ui.js`）**：修复卡片里选择文件的虚线框文字居中、与其它左对齐控件重叠错位的问题，改为左对齐。
- **全屏弹层留白（`app.css`）**：修复选择学校全屏时 overlay 边距未清除导致的四周留白。

### Tests

- 逻辑测试 379 → 380（i18n 59 → 60：1.56.16 公告英文）；UI 冒烟 258 项全通过。

## [1.56.15] - 2026-12-24

### Added

- **微信扫码登录防呆提示（`MainActivity.java`）**：教务登录轮询同时检测微信扫码 / 二维码登录入口，命中后顶部显示可关闭黄色提示条，引导改用账号密码登录（中英双语走 `Lang.java`）。
- **全屏 A–Z 选择学校（`ui.js` / `app.css`）**：`school-modal` 改为全屏，按 `py[0]` 分组排列并配备右侧 A–Z 索引跳转栏；搜索态按相关度置顶显示。
- **顶栏浮动下拉菜单（`ui.js` / `app.css`）**：导出 / 添加 / 切换课表按钮改为挂在按钮下方的圆角浮动下拉菜单，其中「导出」涵盖图片 / CSV·XLS·ICS / 分享码全部功能。
- **图片导入准确度提示（`ui.js` / `i18n.js`）**：仅图片导入在「核对识别结果」弹窗顶部显示「识别结果可能不准确，请手动核对调整」。

### Changed

- **移除主页面右上角「搜索课程」按钮（`ui.js`）**，其余顶栏按钮紧凑向右补位。
- **精简「外观与显示」（`ui.js`）**：删去「格子尺寸」与「颜色」两个区块，保留「配色」。
- **备份与恢复迁移（`ui.js` / `app.css`）**：导入/导出页收为「导入课表 / 分享与导出」两栏；完整备份/恢复迁至「个人」页独立选项，删除底部「数据备份」小卡片并与「数据」页去重。

### Tests

- 逻辑测试与 258 项 UI 冒烟全部通过（`i18n` 新增 1.56.15 文案与公告英文断言）。

## [1.56.14] - 2026-12-24

### Fixed

- **修复教务登录页误报「已检测到课表」（`MainActivity.java`）**：登录页（仍含密码输入框）即使页面骨架带课表 class、或已捕获到登录接口 JSON，也不再误触发右上角绿色提示；只有页面真正渲染出课表、或捕获的 JSON 含课表字段（`kcmc`/`skjs`/`skdd` 等）时才判定命中。

### Changed

- **开学日期卡片整合快捷周一（`ui.js` / `app.css`）**：上周一/本周一/下周一三个按钮收进「开学日期」卡片内、日期选择框下方，三键等宽排列。
- **底部按钮改为单行（`app.css`）**：「稍后设置」「直接完成」「下一步」排成一行，「下一步」放大占满右侧剩余空间，更醒目。

### Tests

- 逻辑测试 377 → 378（i18n 57 → 58：1.56.14 公告英文）；UI 冒烟 258 项全通过。

## [1.56.13] - 2026-12-24

### Added

- **账号同步冲突可合并（`store.js` / `sync.js` / `ui.js`）**：上传遇到「另一台设备改过云端」时弹出三选一——「合并后上传」（把云端有而本机没有的课表/课程/调课并入本机再上传，两边都保留）、「用本机覆盖云端」、「用云端覆盖本机」；服务端仍是无状态的乐观锁（`baseRev`），合并在端到端解密的客户端完成。

### Tests

- 逻辑测试 373 → 377（store 21 → 23：`mergeRemote` 并集合并；sync 14 → 15：`mergeUpload` 编排；i18n 56 → 57：1.56.13 公告英文）；UI 冒烟 258 项全通过。

## [1.56.12] - 2026-12-24

### Fixed

- **修复视觉网格脏数据误解析（`edu.js`）**：`parseVisualGrid` 把 day/start 合法性校验移到 clamp 之前，缺失星期/节次的脏数据不再被夹成「周一第 1 节」。
- **修复非连续节次误合并（`edu.js` / `importer.js`）**：`parseAiScheduleResult` 与 `parseThirdPartySchedule` 按节次连续性拆成多个时段，`[1, 3, 5]` 不再被误并成连续的第 1–5 节。

### Tests

- 逻辑测试 370 → 373（importer 43 → 44、edu 52 → 53 各补 1 项回归；i18n 55 → 56 补 1.56.12 公告英文）；UI 冒烟 258 项全通过。

## [1.56.11] - 2026-12-23

### Changed

- **爱发电按钮视觉升级（`ui.js` / `app.css`）**：
  - 将「去爱发电支持」按钮改为爱发电品牌紫色（`#946CE6`、白字与柔和紫阴影），并替换成参考爱发电图标绘制的专属线描图标 `ICON.afdian`。

### Tests

- 逻辑测试 369 → 370（i18n 54 → 55：1.56.11 公告英文）；UI 冒烟 258 项全通过。

## [1.56.10] - 2026-12-23

### Added

- **爱发电支持入口（`ui.js` / `app.css` / `README`）**：
  - 在「个人 → 支持作者」卡片里、「反馈问题」按钮上方新增 **「去爱发电支持（图穷匕见）」** 链接按钮。
  - 中英文 README 挂上爱发电主页与商品链接。

### Tests

- 逻辑测试 368 → 369（i18n 53 → 54：1.56.10 文案与公告英文）；UI 冒烟 258 项全通过。

## [1.56.9] - 2026-12-23

### Changed

- **单节时间调整默认顺延后续节次（`ui.js`）**：
  - 「同步顺延本时段后续节次」勾选框改为默认勾选；平移差值改为优先取结束时间变化（若结束时间未变再取开始时间变化），只改结束时间也能顺滑带动后续节次。

### Fixed

- **加固 FullCalendar `fc-title` 类名匹配（`edu.js`）**：
  - 改为严格按 `class` 空白/引号边界匹配 `fc-title`，避免误命中外层包装容器。

### Tests

- 逻辑测试 367 → 368（i18n 52 → 53：1.56.9 公告英文）；UI 冒烟 258 项全通过。

## [1.56.8] - 2026-12-23

### Changed

- **统一「备忘与提醒」命名（`ui.js` / `i18n.js`）**：
  - 将课程详情卡片里的「作业 / 实验备忘」、「今日」页对应标题「待办作业」以及课表块小圆点提示统一改为「备忘与提醒」。
- **移除「个人」页「回到顶部」按钮（`ui.js`）**：
  - 在 `settings` 视图下不再渲染 `.backtop` 悬浮按钮。

### Tests

- 逻辑测试 366 → 367（i18n 51 → 52：1.56.8 文案与公告英文）；UI 冒烟 258 项全通过。

## [1.56.7] - 2026-12-23

### Fixed

- **修复服务大厅 FullCalendar 课表漏抓课程与作息截断（`edu.js`）**：
  - 原正则 `\bfc-(?:time-grid-)?event\b` 会把 `-` 当成单词边界，误匹配外层 `<div class="fc-event-container">`，导致整列多门课被吞并成一个节点、只读出每天第一节课（上午 1–4 节），下午和晚上的课全部丢失、作息只剩 4 节。
  - 改为严格按 `class` 空白/引号边界匹配 `fc-event` / `fc-time-grid-event`，完整解析全天所有课程与作息时间。

### Tests

- 新增 `edu.test.js` 回归测试（`fc-event-container` 不得吞并同列多门课）；逻辑测试 364 → 366（edu 51 → 52 + i18n 50 → 51）；UI 冒烟 258 项全通过。

## [1.56.6] - 2026-12-23

### Fixed

- **导入导出页横向滑动手势修复（`ui.js` / `app.css`）**：
  - 在 `.tr-swipe-viewport` 与 `.tr-pane` 上补齐 `touch-action: pan-y` 与 `box-sizing: border-box`。
  - 在 `swipeTransfer()` 中增加横/纵方向锁（`d.locked`）、`setPointerCapture` 捕获指针、横向锁定时阻止 `touchmove` 垂直抖动，并在 WebView 触发 `pointercancel` 时若已拖动超 `35%` 宽则仍顺滑完成切换。

### Tests

- 逻辑测试 363 → 364（i18n 49 → 50：1.56.6 公告英文）；UI 冒烟 258 项全通过。

## [1.56.5] - 2026-12-23

### Changed

- **导入后作息时间确认改为常驻展开（`ui.js` / `app.css`）**：
  - 将「按时段快速生成时间表」由默认折叠的 `<details>` 改为直接展开的面板，第一时间显示「上午 / 下午 / 晚上」开始时间、节数与每节时长/小课间/大课间设置。
  - `deriveFlowGen()` 改为优先按相邻大空档（≥ 35 分钟，即午休/晚饭）切分三段，避免仅靠 `12:00 / 18:00` 硬切。

### Fixed

- **节次时间识别自动拆连堂并过滤噪声（`importer.js`）**：
  - `detectSectionTimes()` 过滤 `< 25` 或 `> 150` 分钟的异常时间段；若整体中位时长 ≥ 80 分钟（如截图把两节合并写成 `08:00–09:40`），自动按 10 分钟课间拆成两节单节。
- **教务作息反推防吞午休（`edu.js`）**：
  - `deriveSectionsFromSpans()` 默认时长由 `40` 改为 `45` 分钟；在午休/晚饭边界且当前节与下一节均无课程锚点时不再按 10 分钟硬推。

### Tests

- 逻辑测试 362 → 363（i18n 48 → 49：1.56.5 文案与公告英文）；UI 冒烟 258 项全通过。

## [1.56.4] - 2026-12-23

### Added

- **本地情境感知引擎（`assets/js/context.js`，默认全关、无 UI 开关）**：
  - 预埋纯本地剪贴板识别（分享码 / 教务网址 / 调课考试通知）与通知关键词解析（停课 / 调课 / 补课 / 换教室 / 考试，提取日期/时间/教室提示）。
  - 预留校园场景与上课专注提醒入口；所有开关固定为 `false`，当前不会读取或监听任何用户数据。
  - 已接入 `index.html`、`sw.js` 预缓存与单文件构建。

### Changed

- **导入向导默认下午 / 晚上上课时间回调（`ui.js`）**：
  - 将 `deriveFlowGen()` 与 `flow-preset`（8:00 / 8:20 / 8:30 开课预设）的下午默认开始时间从 `14:00` 回调为 `13:30`，晚上默认开始时间保持 `19:00`，与 `D.DEFAULT_SECTIONS` 及 `deriveSmartParams()` 一致。

### Tests

- 新增 `tests/context.test.js`（4 项）；逻辑测试 357 → 362（context 4 + i18n 47 → 48）；UI 冒烟 258 项全通过。

## [1.56.3] - 2026-12-23

### Changed

- **课程详情与抽屉交互精修（`ui.js` / `app.css`）**：
  - 将「提前一周 / 推后一周 / 此后停课」三个快捷按钮移入点击「只改这一次」进入的 `overrideModal` 弹窗；课程已无后续周次时也可进入使用整门课快捷调整。
  - 将缺勤计数紧跟课程名右侧并去掉外圈边框，改为可点击按钮；点击展开行内调节栏调整缺勤提醒上限（并修复调节上限时丢失 `marks` 的隐患）。
  - 去掉课程详情右上角关闭叉号按钮，新增遮罩淡出与抽屉顺滑下拉关闭动画（支持拖动把手/标题区跟手下拉关闭）。
  - 微调导入导出页顶部三段切换栏按钮内边距与行高，使文字视觉垂直居中。
- **忽略周六日开关（`store.js` / `ui.js`）**：
  - 将 `autoHideWeekend`（「忽略周六日」）默认改为 **关闭**，并移至「个人 → 外观与显示 → 显示星期」独立设置行，方便按需开启。

### Tests

- 逻辑测试 356 → 357（i18n 46 → 47：1.56.3 文案与公告英文）；UI 冒烟 254 → 258 项全通过。

## [1.56.2] - 2026-12-23

### Fixed

- **修复版本检测检查不出更新（`ui.js`）**：
  - 将易被 CDN 长期缓存为旧版本（如 `1.46.0`）的 `@main/package.json` 镜像标记为 `staleFallback`，不再提前触发 `grace` 倒计时中断 GitHub / `npmmirror` / `data.jsdelivr.com`；
  - 新增轻量 `/releases/latest` 优先源，将 `GRACE` 放宽至 3.5 秒、`OVERALL` 放宽至 7.5 秒；
  - `saveVersionCache()` 增加新旧校验，禁止用低版本覆盖本地已缓存的高版本。

### Tests

- 逻辑测试 355 → 356（i18n 45 → 46：1.56.2 公告英文）；UI 冒烟 254 项全通过。

## [1.56.1] - 2026-12-23

### Changed

- **精简课程详情卡片（`ui.js` / `app.css` / `store.js`）**：
  - 将底栏「提前一周 / 推后一周 / 此后停课」三个胶囊按钮并入「临时调整」区域，并移除其下方冗余说明文字；底栏仅保留编辑 / 复制 / 删除。
  - 课程名右侧展示累计缺勤徽标（`缺勤 X/Y`），课程信息卡片右下角新增「缺勤 / 已缺勤」一键切换按钮（`toggle-absent`），按周次记录标记，再点即可取消（`store.attendance.marks` 归一化保持往返一致）。
  - 移除独立「考试安排」与「请假 / 考勤计数」折叠行；若课程已设置考试安排，自动作为顶部课程信息最后一栏显示，未设置时不占位；保留「作业 / 实验备忘」。

### Tests

- 逻辑测试 354 → 355（i18n 44 → 45：1.56.1 公告与缺勤文案英文）；UI 冒烟 251 → 254（课程详情缺勤徽标/一键切换、内嵌考试行与并入临时调整的快捷栏）。

## [1.56.0] - 2026-12-23

### Added

- **导入导出页左右滑动切换 + 主题色滑块标签（`ui.js` / `app.css`）**：
  - 将「导入课表 / 分享与导出 / 备份与恢复」三页改为横向滑动轨道（`#tr-swipe-track`），支持左右滑动无缝切换（自动避开输入框/文本框以免误触），拖动过程中顶部 `.tr-tab-pill` 滑块跟随手指同步滑动。
  - 点击顶部标签时不再硬切整页，而是与顶部滑块一起平滑整体滑动切换；选中标签改用主题色实底（`var(--accent)`）配白字，层次分明清晰。

### Tests

- 逻辑测试 353 → 354（i18n 43 → 44：1.56.0 公告英文）；UI 冒烟 251 项全通过（更新导入导出三段滑动轨道与滑块同步断言）。

## [1.55.3] - 2026-12-23

### Changed

- **彻底移除底部导航栏毛玻璃（`app.css`）**：删除了手机端 `.tabbar` 早期样式里残留的 `backdrop-filter: blur(18px)` 与半透明背景，改为纯色实底 `var(--surface-solid, var(--bg))`。
- **课程块拖动精简为纯虚线落点框（`ui.js` / `app.css`）**：不再生成跟随手指的 `.block-ghost` 虚化块，拖动时只保留原块轻淡提示和目标位置完整跨度 `.drop-preview` 虚线框。

### Tests

- 逻辑测试 352 → 353（i18n 42 → 43：1.55.3 公告英文）；UI 冒烟 251 项全通过。

## [1.55.2] - 2026-12-23

### Fixed

- **课程块拖动抓手连续化（`ui.js`）**：按住课程块任意位置开始拖动时，记录精确抓取偏移（`grabX`/`grabY`），拖动全程手指与课程块相对位置不变、不再跳变；落点预览探测改用课程块自身的中心与首节高度中点，预览框与拖动块严格对齐。
- **点击触感动画修复（`ui.js` / `app.css`）**：新增即时 `.is-pressed` 类绕开 Android WebView 滚动容器内 `:active` 延迟或失效问题，补齐底部导航 `.tab` 与课程块 `.block` 的涟漪与 `overflow: hidden` 裁剪，并将 `.sakura-ripple` 透明度从几乎不可见的 `0.065` 微调至轻柔可见的 `0.13`（深色 `0.16`）。

### Changed

- **精简导入页（`ui.js`）**：移除重复的「从主流课程表软件导入」独立卡片，WakeUp / 拾光 / 小爱 / 超级 / 纯纯 / 嘎嘎课程表与 `.ics` 统一保留在「智能识别课程表」卡片内自动分流。

### Tests

- 逻辑测试 351 → 352（i18n 41 → 42：1.55.2 公告英文）；UI 冒烟 251 项全通过。

## [1.55.1] - 2026-12-23

### Changed

- **课程块长按拖动体验优化（`ui.js` / `app.css`）**：
  - 将拖动幽灵块（`.block-ghost`）挂载在原 `.board` 容器内并移除缩放，100% 继承原课程块的字号、颜色与圆角样式，不再出现文字放大变形；同时保持半透明虚化（`opacity: 0.58`）便于看清下方格子。
  - 将落点指示从单格小正方形升级为**完整跨度落点预览框（`.drop-preview`）**，按该课程实际占用的连续节数在目标列完整框出松手后的落位并标注「第 S–E 节」。

### Tests

- 逻辑测试 350 → 351（i18n 40 → 41：1.55.1 公告英文）；UI 冒烟 251 项全通过。

## [1.55.0] - 2026-12-23

### Added

- **主流课程表软件一键导入（`importer.js` / `ui.js`）**：
  - `importer.js` 新增 `parseThirdPartySchedule` 并扩展 `detectType` 支持 `.json`，直接适配 **WakeUp 课程表（`.wakeup_schedule`）**、**拾光课程表**、**小爱课程表（AISchedule）**、**超级 / 纯纯 / 嘎嘎课程表（`.json`）**、**通用日历（`.ics`）** 及樱花自身备份 JSON。
  - 导入页「导入课表」标签新增「从主流课程表软件导入」专属卡片，并同步接入智能识别分流。

### Changed

- **界面视觉细节回调（`app.css` / `ui.js`）**：
  - 底部导航栏恢复清爽实底（去除毛玻璃背景与选中选项周围的深色胶囊色块，保留 4 图标弹性点击动画）。
  - 课程块课程名字移除过重加粗，恢复原有柔和原色。
  - 个人（设置）页面顶部恢复设置搜索框（`#set-q`）与实时关键词过滤。

### Tests

- 逻辑测试 348 → 350（importer 42 → 43：拾光/小爱/超级·纯纯课表 JSON 解析；i18n 39 → 40：1.55.0 文案与公告英文）；UI 冒烟 250 → 251（个人页搜索框与主流课表导入卡片）。

## [1.54.0] - 2026-12-23

### Added

- **开源社区 287 所高校专属抓取脚本兼容引擎（`MainActivity.java` / `SakuraBridge.java` / `edu.js` / `native.js` / `ui.js`）**：
  - 按 MIT 协议兼容 **`ShiGuangSchedule/shiguang_warehouse`** 的 287 所高校专属教务抓取脚本，在 `assets/js/schools.js` 与 `rules/schools.json` 中为对应高校写入 `edu.adapter` 路径。
  - `edu.js` 新增 `fetchShiguangAdapterScript`（严格校验安全路径，按 jsDelivr / GitHub 多源云端按需拉取，不增加 APK 体积）与 `parseShiguangResult`（将脚本回传的课程、逐节作息与开学日期转为樱花标准格式）。
  - Android 教务 WebView 新增拾光桥接兼容层（`shiguangBridge` / `AndroidBridge` / `shiguangBridgePromise`，映射原生提示、单选学期、输入框与数据回传）。
- **双保险自动兜底机制**：
  - 专属脚本不存在、拉取超时、执行报错或返回空课表时，自动无缝回落至内置通用教务抓取引擎（强智 / 新正方 / URP / 青果 / 树维 / 金智 / FullCalendar / 视觉坐标 / 手动点选）；运行中也可再次点击顶部「改用通用抓取」手动切换兜底。

### Tests

- 逻辑测试 346 → 348（edu 50 → 51：`parseShiguangResult` 解析与 `fetchShiguangAdapterScript` 路径安全校验；i18n 38 → 39：1.54.0 公告英文）；UI 冒烟 250 项全通过。

## [1.53.0] - 2026-12-23

### Added

- **高校教务直连库扩充至 428 所（`assets/js/schools.js` / `rules/schools.json` / `tools/sync-schools.mjs`）**：
  - 新增可复用抓取与合并脚本 `tools/sync-schools.mjs`，整合开源社区高校适配仓库 **`ShiGuangSchedule/shiguang_warehouse`（MIT）** 与 **`ThaiCao/WakeupSchedule_Kotlin`（Apache-2.0）**。
  - 内置支持一键直连教务系统的高校从 **9 所** 大幅扩充至 **428 所**（总高校目录扩充至 1490 所，自动识别并映射新正方 / 强智 / URP / 青果 / 金智 / 超星 / 服务大厅协议），并同步生成云端热更新规则 `rules/schools.json`。
- **选校弹窗体验优化（`assets/js/ui.js`）**：
  - 「选择学校」弹窗在按省份筛选或关键词搜索时优先展示带直连教务地址的高校，并在顶部明确展示当前已收录的直连学校数量。

### Tests

- 逻辑测试 345 → 346（schools 校验直连高校数 ≥ 400 与 URL 全量合法性；i18n 37 → 38：1.53.0 选校文案与公告英文）；UI 冒烟 250 项全通过。

## [1.52.0] - 2026-12-23

### Added

- **全局线性马达分级触感（`SakuraBridge.java` / `ui.js` / `store.js`）**：
  - Android 原生桥新增 `hapticKind(kind, level)`，支持 `tick` / `click` / `heavy` / `success` / `error` 5 种语义触感波形（Android 10+ 优先走系统线性马达 `VibrationEffect.createPredefined`，成功与警告走双连波形，低版本自动降级）。
  - 课程块点击、长按拖拽起落、底部导航、开关切换、待办勾选、考试保存、考勤红线与表单校验均接入对应分级触感，按键震动默认开启并可在「触感与开关」随时调节或关闭。
- **全局按压回弹、极淡柔光涟漪与流畅微动效（`app.css` / `ui.js`）**：
  - 按钮、课程块、今日课表行、设置项、分段栏与待办项统一加入弹簧按压微缩回弹（`cubic-bezier(.34, 1.56, .64, 1)`）与极淡落指柔光涟漪（约 6.5% 透明度，克制不抢视觉）。
  - 新增开关果冻拉伸、待办勾选弹簧动画、表单漏填抖动提示、拖拽课程块浮起放大与目标格呼吸高亮、Toast 弹簧弹入；「触感与开关」新增「动态反馈」独立开关并自动尊重系统 `prefers-reduced-motion`。

### Fixed

- **自动静音闹钟取消与状态栏图标（`AlarmScheduler.java`）**：修复 `cancel()` 漏设 `ACTION_MUTE_START` / `ACTION_MUTE_END` 导致关闭自动静音或改课后旧静音闹钟删不掉的问题；同时将 `|mute_on` / `|mute_off` 排除出 `setAlarmClock`，避免手机状态栏误挂系统闹钟图标。
- **复制课程共享引用（`store.js`）**：修复 `duplicateCourse` 浅拷贝原课程 `exam` / `tasks` / `attendance` 与 `sessions.weeks` 导致复制出的新课共享原课考试与考勤数据的问题。
- **独立自动静音与考试时间解析（`native.js`）**：修复关闭课前弹窗提醒时单独开启「上课自动静音」无法排程的问题；考试提醒时间改用本地 `D.parseYMD` + 时分构造，避免单数字小时 ISO 解析异常。
- **双人空课对比默认课表回落（`ui.js`）**：修复删课表后 `compareModal` 可能把课表 A / B 同时回落为同一张课表的边界问题。

### Tests

- 逻辑测试 342 → 345（store 20 → 21：`duplicateCourse` 隔离 exam/tasks/attendance；native 19 → 20：关闭弹窗提醒时独立自动静音排程；i18n 36 → 37：1.52.0 文案与公告英文）；UI 冒烟 247 → 250（动态反馈开关、`html[data-motion="off"]` 与 `tapFeedback` 语义波形透传）。

## [1.51.0] - 2026-12-23

### Added

- **Android 4×2 桌面小组件重新启用（`AndroidManifest.xml`）**：重新启用 `WidgetProvider`（`android:enabled="true"`），桌面可添加 4×2 樱花课表小组件实时查看今日课程与下一节倒计时。
- **上课自动静音 / 下课自动恢复（`AndroidManifest.xml` / `SakuraBridge.java` / `AlarmScheduler.java` / `ReminderReceiver.java` / `store.js` / `native.js` / `ui.js`）**：申请 `ACCESS_NOTIFICATION_POLICY` 勿扰权限，在「提醒与权限」新增「上课自动静音」开关与「去授权」入口；开启后为未来 14 天课程自动排程 `|mute_on` / `|mute_off` 闹钟，到点切勿扰静音、下课自动恢复原状。
- **考试安排与考试倒计时（`store.js` / `native.js` / `ui.js`）**：课程详情新增「考试安排」折叠区（日期、起止时间、考场、座位号），今日页顶部展示即将到来的考试倒计时条（3 天内红标高亮），并在 Android 原生侧自动排程考前 60 分钟提醒闹钟。
- **课程轻量作业 / 实验备忘（`store.js` / `ui.js`）**：课程详情新增「作业 / 实验备忘」待办清单（支持截止日期、勾选完成与删除）；有未完成任务的课程在周视图课程块右上角显示 `.task-dot` 小圆点，今日页展示待办列表并支持直接勾选完成。
- **请假 / 考勤计数（`store.js` / `ui.js`）**：课程详情新增「请假 / 考勤计数」折叠区，支持一键增减请假次数、缺勤次数与缺勤红线，距离红线只剩 1 次或达到红线时自动高亮预警。
- **双人空课对比（`ui.js`）**：拥有两张及以上课表时，在「我的课表」底部新增「双人空课对比」入口，支持选择课表 A、课表 B 与周次，以周×节网格直观高亮双方共同空课时间段并统计共同空课总节数。

### Tests

- 逻辑测试 339 → 342（store 19 → 20：exam/tasks/attendance/autoMuteInClass 往返归一化；native 18 → 19：上课自动静音 `|mute_on`/`|mute_off` 与考前 60 分钟闹钟；i18n 35 → 36：1.51.0 文案与公告英文）；UI 冒烟 240 → 247（考试安排与倒计时、待办作业与 `.task-dot`、请假考勤红线预警、上课自动静音开关与双人空课对比弹窗）。

## [1.50.0] - 2026-12-23

### Added

- **教务浏览器防卡死与手动辅助（`MainActivity.java`）**：
  - 顶部新增实时加载进度条与 11 秒慢加载提示条（提醒确认校园网 / VPN，并提供一键切换 HTTP/HTTPS）。
  - 修复 `onCreateWindow` 新窗口跳转卡白屏（改用临时隐藏 WebView 接住目标地址再交主 WebView 加载）。
  - 放行微信 / 企业微信 / 钉钉 / 支付宝统一身份认证协议跳转；同域名 SSL 证书会话内记忆避免连弹；不对 `HTTP 401/403` 强行覆盖错误页；工具栏新增「清缓存重登」与「手动点选」页面课表区。
- **教务识别准确率深度强化与生态融合（`edu.js` / `importer.js` / `schools.js` / `rules/schools.json`）**：
  - 跨 `iframe` 抓包按同 URL 覆盖保留最新响应（防切学期混入旧缓存）；通用 JSON 嗅探扩展兼容 URP / 树维 / 青果 / 金智字段；新增 `getBoundingClientRect` 视觉坐标定位法（`parseVisualGrid`，专治 Vue/React 非 `<table>` 课表）与 JSON+DOM 交叉补全（`enrichCoursesFromDom`）。
  - 新增小爱课程表（AISchedule）输出兼容层（`parseAiScheduleResult`）、一键本地脱敏样本导出（`sanitizeEduDebugSample`，自动抹除学号/手机号/身份证/Cookie/Token）。
  - 新增 `.ics` 日历文件导入（`parseIcsSchedule`，支持 `RRULE` 单双周与重复次数）与学校规则云端热更新（`rules/schools.json` + `syncRemoteRules`，走 GitCode / jsDelivr 多源缓存）。
- **应用内更新后台下载与 Wi-Fi 自动预下载（`SakuraBridge.java` / `native.js` / `ui.js`）**：
  - 下载中支持「后台下载」收起弹窗不中断下载，通知栏实时展示静音进度条，下载完成后变为「新版本已下载完成 · 点击立即安装」直达系统安装器。
  - 新增 `isWifi()`、`checkCachedApk()` 与旧版本缓存自动清理；启动检测到新版本时自动复用同版本完整缓存，未缓存且连着 Wi-Fi 且开启「Wi-Fi 下自动下载更新」（默认开启，流量不偷跑）时自动后台静默预下载。

### Tests

- 逻辑测试 334 → 339（importer 41 → 42：ICS 解析；edu 48 → 50：URP/树维/视觉坐标/AISchedule/本地脱敏；schools 9 → 10：云端规则热更新；i18n 34 → 35：1.50.0 文案与公告英文）；UI 冒烟 237 → 240（后台下载按钮与 Wi-Fi 自动下载更新开关）。

## [1.49.0] - 2026-12-23

### Added

- **从 WakeUp 课程表一键迁移**：`importer.js` 新增 `parseWakeUpSchedule`（支持 WakeUp `.wakeup_schedule` 5 行 JSON 备份文件，自动还原课程、单双周、逐节作息与开学日期），并接入「智能识别课程表」自动分流。
- **锁屏壁纸式课表图导出**：升级课表图片导出为可配置弹窗（`export-image`），支持 **锁屏壁纸（9:19.5，自动留出顶部锁屏时钟区）** 与 **标准课表图**，可自由开关时间轴、周末与背景图并实时预览。
- **预设课程色盘 & 本地自定义字体**：外观页新增 **莫兰迪 / 糖果马卡龙 / 复古胶片 / 柔和粉彩** 4 套一键色盘，以及本地 `.ttf` / `.otf` 自定义字体导入（`FontFace` 持久化加载）。
- **周末无课自动隐藏周六日**：有课且周末无课时周视图自动切为 5 列（周一～周五加宽约 40%），可在「外观与显示」随时切换。

### Changed

- **全局 UI 细节与原生手感精修**：
  - 顶栏按页面做减法：仅周视图保留完整快捷按钮，「今日」页仅留切换课表，「导入」「个人」页右上角清空；非本周「回到本周」收紧为极简「今」小胶囊。
  - 周视图今日列头采用主题色圆角胶囊高亮，正在上的课使用柔和边框（`.is-now`）高亮，课名与教室拉开视觉主次；「今日」页手机端首屏收紧且「明日预告」支持点击直达课程详情。
  - 底部导航栏改为轻毛玻璃 + 淡色胶囊选中底 + 4 图标弹性微动效（`@keyframes tabPop`）；课程详情抽屉支持跟手下拉关闭；按钮与课程块增加轻按压回弹反馈。
- **设置页瘦身与冗余清理**：合并「外观与配色 + 显示范围」为「外观与显示」、合并「提醒 + 手机」为「提醒与权限」（缺权限时显示状态徽标）；大幅精简「触感与开关」并独立拎出按键震动；移除「个人」页顶部搜索框、周视图底部统计胶囊与已隐藏残留的「时钟」页（`clockView`）。

### Tests

- 逻辑测试 332 → 334（importer 40 → 41：WakeUp `.wakeup_schedule` 迁移解析；i18n 33 → 34：1.49.0 文案与公告英文）；UI 冒烟 230 → 237（顶栏减法、设置瘦身、色盘/字体、锁屏壁纸导出弹窗）。

## [1.48.0] - 2026-12-23

### Changed

- **导入导出页三段分类与精简**：顶部新增三段胶囊 Tab（`导入课表` / `分享与导出` / `备份与恢复`），移除顶部「N 门课 / M 个时间段」冗余统计胶囊；将独立「从 CSV 导入」大卡片合并进「智能识别课程表（文件 / 图片 / CSV）」卡片（保留「下 CSV 模板」与折叠「手动粘贴 CSV 文本」）。
- **导入反馈与识别预览统一弹窗化**：识别失败/警告（如未识别星期表头、解析失败）与识别成功后的可编辑课程预览统一改为弹窗展示，避免页面滚到下方卡片操作时漏看。
- **导入后 2 步配置向导重构**：
  - 第 1 步新增「现在是第几周」直接反算第 1 周周一（与开学日期双向联动）及大白话实时回显，移除冗余跳转入口；未带作息时间时隐藏「直接完成」防止误跳过。
  - 第 2 步合并原调整与逐节打勾步骤，提供常见作息一键模板（8:00 / 8:20 / 8:30 / 已识别作息）、按时段快速生成（含每 2 节大课间）、逐节修改「同步顺延本时段后续节次」开关，以及时间重叠/倒序/少于课表最大节次的实时红标校验。

### Removed

- **移除「全屏提醒」功能**：前后端及 Android 侧清理 `ReminderActivity`、`USE_FULL_SCREEN_INTENT`、`fullScreenIntent` 及相关开关/测试/网页覆盖层，保留高优先级通知横幅 +「5 分钟后再提醒」+「关闭提醒」。

### Fixed

- **修复「此后停课」4 处边界问题**：停课（虚化保留）不再混入「今日」页临时取消列表；在「今日」页操作「此后停课」改取今天所在周而非周视图停留周；单双周停课前一周不再残留淡化预告；整体平移周次（`shiftCourse`）同步平移 `stoppedFrom`。

### Tests

- 逻辑测试 333 → 332（store 18 → 19、i18n 32 → 33、native 21 → 18 清理已移除的全屏提醒用例）；UI 冒烟 241 → 230（同步更新导入三段 Tab / 弹窗化 / 2 步向导 / 移除全屏提醒断言）。

## [1.47.2] - 2026-12-23

### Added

- **课程详情新增「此后停课」**：点击底部「此后停课」可展开选择从当前周起停掉往后这节课的处理方式：
  - **虚化保留**：在周视图从本周起以虚化 + 删除线形式保留该课，同时从今日视图、上课提醒与日历导出中排除；随时可在课程详情一键「恢复上课」。
  - **直接删掉**：从本周起直接移除后续周次（若全部周次清空则删掉该课程）。

### Changed

- **编辑课程编排优化且不再自动弹出键盘**：打开编辑课程弹窗时不再自动聚焦课程名输入框（避免手机端一进来就被软键盘挡住半屏）；将实时预览移至顶部，教师与常用地点改为两列并排（`.is-compact-2`），时间段上移到主视野内，颜色与备注放在下方减少滚动。
- **课程详情底部快捷栏美化**：将原来悬浮在底部的纯文字「整体提前一周 / 推后一周」重排为三列胶囊快捷栏（`提前一周` / `推后一周` / `此后停课` 或 `恢复上课`），视觉层次更整洁、触控更顺手。

### Tests

- 逻辑测试 331 → 333（domain 80 → 81：`stoppedFrom` 停课虚化与提醒排除；i18n 31 → 32：1.47.2 文案与公告英文）；UI 冒烟 235 → 241（编辑课程不自动聚焦、胶囊快捷栏、此后停课虚化/恢复/删除）。

## [1.47.1] - 2026-12-23

### Changed

- **文件识别与图片识别彻底合并**：导入页将「智能识别课程表」与「识别课表图片」合并为单张「智能识别课程表（文件 / 图片）」卡片，统一支持文档、CSV 与图片截图自动分流，并保留「离线识别」按钮与未配 AI 引导提示。
- **上课通知可靠性与体验全面优化**：
  - `AlarmScheduler.java`：有精确闹钟权限时，真实上课提醒、全屏提醒与稍后提醒优先走系统级 `setAlarmClock`（穿透 Doze 深度休眠与国产 ROM 后台限制），异常回退 `setExactAndAllowWhileIdle` → `setAndAllowWhileIdle`。
  - `BootReceiver.java` & `AndroidManifest.xml`：新增监听 `ACTION_TIME_CHANGED`、`ACTION_TIMEZONE_CHANGED` 与 `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`，权限恢复或校时/跨时区后自动重排闹钟。
  - `ReminderReceiver.java`：按 `date|session` 派生稳定 `notifId`，同节课的提前提醒/常驻横幅/下课提醒平滑更新不堆叠；通知操作新增「5 分钟后再提醒（`ACTION_SNOOZE`）」。
  - `ReminderActivity.java`：全屏提醒页新增「5 分钟后再提醒」按钮、实时分钟跳动与 60 秒自动释放常亮/关闭全屏页（保留通知栏提醒），防止放包里一直亮屏耗电。
  - `assets/js/native.js`：修复提前 5 分钟提醒时重复排 `|island` 导致同一秒连弹两条通知（仅开启常驻通知且 `lead !== 5` 时排程）；每日早报改用 `D.mergeAdjacentSessions` 准确合并连堂课计数。

### Tests

- 逻辑测试 329 → 331（i18n 30 → 31、native 20 → 21：防重复 5 分钟提醒与早报连堂合并）；UI 冒烟 234 → 235（合并单卡断言）。

## [1.47.0] - 2026-12-23

### Added

- **全格式统一可编辑预览与异常标黄置顶**：PDF / Word / Excel / 文本 / CSV 与图片、教务导入统一复用可编辑预览列表（`renderPreviewListHtml`）；自动扫描时间冲突、缺教室、周次待核对课程并标黄置顶（`analyzePreviewCourses`），点击课程时间可展开内联微调星期、起止节次与周次。
- **导入配置向导减负**：预览页作息选择收拢为单行折叠摘要；向导第 1 步新增开学日期直选（`<input type="date">`）+「上周一 / 本周一 / 下周一」快捷按钮 + 非周一自动对齐提示，以及「直接完成」一键直达课表。
- **覆盖当前课表与一键撤销**：导入预览支持「写入新课表」或「覆盖当前课表」，写入后提供「撤销本次导入」横幅一键恢复。
- **入口简化与教务检测高亮**：教务卡片突出「选择学校」，将 7 个系统协议收进「找不到学校？手动填网址与系统类型」折叠区；智能识别选区支持自动分流文档、CSV 与课表截图；Android 教务登录 WebView 轮询检测页面课表/接口，命中后右上角按钮自动变绿提示「已检测到课表 · 点此导入」。

### Tests

- 逻辑测试 328 → 329（i18n 29 → 30：1.47.0 导入体验升级文案与公告英文）；UI 冒烟 227 → 234（统一预览标黄置顶、展开改时间、覆盖与撤销、向导直改日期/周一对齐/直接完成）。

## [1.46.2] - 2026-12-23

### Fixed

- **教务直连加固**：修复 Android `MainActivity.onReceivedSslError` 提前调用 `handler.cancel()` 导致点「继续访问」无效的问题；抓取 HTML 前先剥离 `<script>`/`<style>`/`<svg>` 并优先排列含课表特征的 iframe 避免 600KB 截断；强智 / 新正方接口失败时自动回退解析已加载页面或抓到的 JSON。
- **教务网页解析修复**：`edu.js` 的 `parseQiangzhiTimetable` 与 `parseServiceHallHtml` 新增 `parseTableGrid` 展开 `rowspan` / `colspan`，修复左侧「上午」合并列或跨节合并单元格导致的星期错位；`parseCellCourses` 首行不再被 `isRoom` 误判（修复《大学物理实验》等带「实验」字样课程被丢弃）；`parseServiceHallCalendar` 兼容 `<div class="fc-event">`（FullCalendar v4+）。
- **文件智能导入升级**：`.docx` 改用 `mammoth.convertToHtml` + `htmlTablesToRows` 直接识别 Word 网格表格课表；Excel 展开 `ws['!merges']` 合并单元格并遍历所有工作表；`parseGrid` 扫描前 12 行并支持 `星期天` / 单字表头 / 中文节次，修复 `mergeSame` 与去重漏掉周次的问题；`parseCellAll` 支持一格多课、单双周与单教师识别；PDF 教务网格兼容全角括号与单双周标注；`.txt`/`.csv` 支持 UTF-8 失败自动回退 GB18030/GBK 解码。

### Tests

- 逻辑测试 319 → 328（importer 36 → 40、edu 44 → 48、i18n 28 → 29）；UI 冒烟 227 项不变。

## [1.46.1] - 2026-12-23

### Added

- **应用内更新多源加速与断点续传**：安卓原生下载器（`SakuraBridge.downloadUpdateMulti`）支持按优先级依次尝试「GitCode 国内源 → 多条 GitHub 加速镜像 → GitHub 直连兜底」，写入 `.part` 临时文件并用 HTTP `Range` 断点续传；单源停滞或连续 10 秒平均速度低于 16 KB/s 时自动保留进度并切换下一线路；完成后校验长度与 ZIP/APK 文件头（`PK\x03\x04`）防脏包。
- **更新弹窗体验增强**：下载进度显示实时速度与当前线路，新增「取消下载」按钮；下载失败时显示提示并提供「浏览器下载」兜底按钮（`SakuraBridge.openExternalUrl` 校验 `http/https`）。
- **GitCode Release 自动同步**：新增 `tools/sync-gitcode.mjs` 并在 `.github/workflows/ci.yml` 的 `build-android` 接入 `Publish APK to GitCode Release`（未配置 `GITCODE_TOKEN` 时自动跳过，`continue-on-error: true` 不阻断主发布链路）。

### Tests

- 逻辑测试 315 → 319（i18n 27 → 28：1.46.1 更新下载与公告英文；native 17 → 20：多源下载桥、旧桥回退、取消与进度透传）；UI 冒烟 224 → 227（镜像列表顺序、速度/线路与取消按钮、失败后浏览器下载按钮）。

## [1.46.0] - 2026-12-22

### Added

- **桌面端（Electron）本机离线图片识别**：新增 `assets/js/node-ocr.js`（零依赖接入 Windows 系统内置 WinRT `Windows.Media.Ocr`、macOS Apple Vision、Linux Tesseract CLI）及 Electron IPC 桥 `window.electronOcr`，未配置 AI 时桌面端也可离线识别课表截图。
- **离线识图视觉卡片分割与版面解析增强（安卓 + 桌面双端共享）**：新增彩色课程卡片连通域检测 `detectOcrCells`（解决无边框跨节卡片顶底留白被腰斩及跨节节次误判）、单字/繁体/英文星期表头与缺列等距网格拟合 `fitOcrDayColumns`、跨列同行粘连 `els` 拆分、左侧栏竖排作息时间提取 `detectOcrSectionTimes`、中文连节（`第一二节` / `第九十节`）与同行 `地点 · 教师` 混排解析。
- **识图前端预处理、离线回退与交互式预览**：新增 Canvas 自适应放大、深色截图自动反相与高光锚定墨迹增强 `prepareOcrImage`；已配置纯文本 AI（如 `deepseek-chat`）识图失败时自动回退本机离线 OCR，并提供独立「离线识别」按钮；支持拖拽图片与 `Ctrl+V` 粘贴截图识别；写入新课表前可直接内联修改课名/教室或移除误识课程。

### Fixed

- 安卓 `SakuraBridge.ocrImage` 移至后台线程解码与宽高独立缩放（防止手机长截图横向被压窄模糊），并补充 ML Kit 词级坐标 `els` 回传与临时 `Bitmap` 释放。
- 修复将图片拖入「识别课表图片」虚线框时误走 JSON 备份导入导致报错的问题；加固 Electron 外链跳转协议校验（仅放行 `http/https`）。
- 修复「深色（night）」主题每次启动被误判为废弃主题重置回樱花的问题；`normalize()` 只接受 `dusk / sakura / light / night`。
- 修复网页端课前/下课提醒：改用 `D.dayOccurrences` + `mergeAdjacentSessions` 以套用单日调课与停课，下课提醒遵守 `endReminder` / `endLeadMinutes` 开关与提前量，通知文案走多语言，超过 400 条只清非今日记录避免当天重复提醒。
- 修复今日状态（`D.nowState` / `UI.tick`）与 ICS 日历导出忽略单日调课、停课的问题；周视图拖拽课程块的上限改为当前作息节次数而非写死的 20 节。
- 修复 AI 调课动作按 UTC 解析日期导致负时区星期算错、节次越界取值缺少保护的问题（改用 `D.parseYMD` / `D.sessionSpan`）。
- 修复 PWA 预缓存漏掉 `feedback.js` 与 `vendor/qrcode.js`、离线时静态资源被错误兜底为 `index.html` 的问题；本地静态服务器补上异常 URL 与目录穿越防护并补全 MIME；安卓 WebView 拦截资源路径穿越、二进制资源不再强塞 UTF-8，补全图片/字体 MIME 并默认按二进制返回。

### Tests

- 逻辑测试 309 → 315（domain 77 → 80：停课/调课后的今日状态与 ICS 调课停课导出；store 16 → 18：night 主题保持与非法主题回落；i18n 26 → 27：1.46.0 公告英文）；UI 冒烟 224 项不变。

## [1.45.9] - 2026-12-22

### Changed

- 版本检测元数据发布改用 npm 可信发布（OIDC），不再依赖长期 `NPM_TOKEN`，规避 npm 2027 年取消 2FA 绕过令牌直接发布的政策；npmmirror 同步更稳定。
- 安卓构建下载 ML Kit 依赖改为 6 个 Maven 镜像与退避重试，修复 Google Maven 404 / Maven Central 429 限流导致的 CI 失败。
- `publish-npm` 不再依赖 macOS 桌面构建（仅依赖安卓构建），避免 macOS runner 排队拥堵卡住国内版本检测源。

## [1.45.8] - 2026-12-22

### Added
- **版本检测新增国内源 npmmirror（npm 淘宝镜像）**：`package.json` 去掉 `private`，CI 在发布后把版本元数据 `npm publish` 到 npm（仓库配置 `NPM_TOKEN` secret 后生效，未配置时自动跳过）并触发 npmmirror 同步；客户端直接读 `registry.npmmirror.com/sakura-schedule/latest`。同时新增 jsDelivr 数据接口（`data.jsdelivr.com/v1/packages/gh/...`，按 tag 返回版本列表，不受 `@main` 分支缓存延迟影响）。
- **版本检测结果缓存**：每次检测成功把版本号、时间与更新说明存到本机；所有源都失败时不再只剩「网络不可用」，而是显示「已是最新版本（N 小时前检测）」或「发现新版本 vX（N 小时前检测）」，发现新版本仍可直接打开更新弹窗并下载。

### Changed
- **版本检测改为所有源并行竞速**：GitHub Releases（完整更新说明，返回即采用）、npmmirror、jsDelivr 数据接口、4 个 jsDelivr 文件镜像同时请求，谁先给出有效结果用谁；只有版本号的源返回后再等 1 秒看 GitHub 有没有更完整的结果，整体最坏 6 秒（v1.45.6 为 18 秒）。失败原因细分（网络不可用 / 检测超时 / 被限流）保留。

### Tests
- 逻辑测试 304 → 305（`i18n` 25 → 26：缓存提示句式与 1.45.8 公告英文）；UI 冒烟 217 → 221（所有源并行请求 / jsDelivr 数据接口取最高版本 / GitHub 完整数据优先 / 全部失败回退缓存 / 缓存发现新版本仍可打开更新弹窗）。

## [1.45.7] - 2026-12-22

### Added
- **安卓版离线图片识别（ML Kit 中文 OCR）**：安卓壳内置 ML Kit 中文文字识别（bundled 模型，不依赖 Google Play 服务、不联网、不需要 API Key）。没配置 AI 时选课表截图会直接在本机识别并解析出课程（课名 / 教师 / 地点 / 周次 / 节次），不再弹「必须先配置 AI」的引导；已配置 AI 的仍优先用 AI 识别。其他平台未配置 AI 时照旧弹出引导，第 ③ 条说明「离线图片识别：安卓版已支持，其他平台正在研发中」。
- **OCR 课表解析器 `parseOcrTimetable`**：按表头坐标定星期列、左侧节次列定行带（容错 OCR 把「1-2节」认成「1-25」「$7-85」这类噪声）、同列按纵向位置聚块、同格多门课按多个周次行拆分；周次支持 `1-16周`、丢了「周」的 `1-16`、单双周、全学期；没写周次的课程默认全学期并提示核对。

### Changed
- `compressImage` 优先用 `URL.createObjectURL`，加载失败（部分安卓 WebView 读不了 `blob:` 图片）时回退 `FileReader` 的 data URL；离线 OCR 用长边 2400、JPEG 质量 0.95，减少小字误识别。
- 图片识别预览在识别结果没有开学日期时不显示「学期开始：null」。

### Tests
- 逻辑测试 289 → 304（`importer` 23 → 32：安卓离线 OCR 文字行 + 坐标解析 9 项；`native` 12 → 17：`ocrAvailable` / `ocrImage` 结果、错误、坏数据、无桥；`i18n` 24 → 25：离线识别提示与公告英文）；UI 冒烟 209 → 217（安卓未配置 AI 直接本机识别并写入、其他平台仍弹引导且含「正在研发中」、已配置 AI 仍走 AI）。

## [1.45.6] - 2026-12-22

### Changed
- **版本检测不再干等**：GitHub API 连不上时依次尝试 jsDelivr 的国内可用镜像（`fastly.jsdelivr.net` → `gcore.jsdelivr.net` → `testingcf.jsdelivr.net` → `cdn.jsdelivr.net`），每个源单独限时（API 6 秒、镜像各 3 秒，最坏 18 秒，原来 15 + 12 = 27 秒）；前一个失败才试下一个。
- **版本检测失败会说原因**：不再只显示笼统的「版本检测不可用」，而是区分「网络不可用」（离线或各源都连不上）、「检测超时」（请求超时）和「被限流」（HTTP 403/429）。

### Tests
- 逻辑测试 288 → 289（`i18n` 23 → 24：版本检测提示与公告英文词条）；UI 冒烟 207 → 209（GitHub 失败后按顺序只试到 fastly 即成功；被限流 / 检测超时 / 网络不可用三种提示）。

## [1.45.5] - 2026-12-22

### Added
- **服务大厅「我的课表」周视图（FullCalendar）导入**：这类服务大厅（如广州中医药大学教学管理系统 `/new/student/xsgrkb/week.page`）的课表既不是 JSON 接口也不是网页表格，而是 FullCalendar 渲染的课程事件，明细（课程 / 星期 / 节次 / 上课周次 / 教学场地 / 授课教师）放在 `lay-tips` 属性的 `kb-tips` 表格里。新增 `parseServiceHallCalendar` 解析这些事件：课程名去掉 `[课程代码]` 前缀，教师 / 场地统一用顿号分隔，`不用场地` 视为没有地点，`lay-tips` 缺字段时退回可见的 `fc-title` 三行；轮换场地（如 `篮球场1 [4,6-16周]游泳池 [1-3周]`）同周次多间合并、不同周次拆成多节；考试事件跳过。
- **从课程时间反推逐节作息**：课表页没有作息表，按事件 `data-full` 的时间范围（如 `08:30 - 10:00`）推出逐节起止（如 08:30–21:20、14 节），导入后默认按学校作息排课。

### Changed
- 没带作息的导入（如服务大厅课表页沿用当前作息）若课程用到更多节次（如第 14 节），自动顺延补足末尾节次并放开显示范围，最后一节不再被裁掉；导入来源提示区分「课表页面 / 网页表格」。

### Tests
- 逻辑测试 284 → 288（`edu` 41 → 44：FullCalendar 解析出课名 / 老师 / 地点 / 周次 / 节次与轮换场地、逐节作息反推、编排回退；`i18n` 22 → 23：公告英文词条）；UI 冒烟 204 → 207（FullCalendar 导入出课表与地点、反推作息默认采用、写入新课表与地点）。

## [1.45.4] - 2026-12-22

### Fixed
- **教务导入后课程块不显示地点**：新版强智的课程格把「展示态」和「明细态」拆成两个 `div`（`kbcontent1` 只写课名 + 周次，`display:none` 的 `kbcontent` 才有老师 / 教室）。之前整块删掉隐藏层，地点和老师就一起丢了。现在解析时保留带 `kbcontent` 类的隐藏块，并按课程名把展示态与明细态合并成同一门课，老师 / 地点从明细里补齐；同名课程老师没解析出来时也会并入已有课程，不再出现「有地点 / 没地点」两份重复课。
- **括号三段节次**：课程格文字写成 `[05-06-07]节` 时按 5–7 节计（之前只取到 5–6 节），服务大厅表格的节次行判定也支持这种括号写法，不再被误当成教室。
- **中文节次标签「第十一十二节」**：之前被解析成 11–11（少一节），现在与「第十一二节」一样按 11–12 节计。
- **课程格里周次与节次分行**：`1-16(周)` 和 `[05-06-07]节` 写在两行时会拼起来一起解析，节次不再只取第一行。

### Tests
- 逻辑测试 282 → 284（`edu` 40 → 41：新版强智展示态 + 隐藏明细合并出老师与地点、`[05-06-07]节` 与「第十一十二节」解析；`i18n` 21 → 22：公告英文词条）；UI 冒烟 204 不变。

## [1.45.3] - 2026-12-22

### Changed
- **课程块虚化只针对明确单双周**：非本周课程不再一律淡化——只有周次明确为单周 / 双周（隔周）的课程，才会在另一周以淡化块显示（隔周的另一半）；普通周次课程（如 1–8 周、9–16 周、分散周次）非本周直接隐藏，不再留半透明块占位。单双周课程仍保留「紧邻下周还会上」的预览限制，课程结束后不再残留淡化块；调课 / 停课仍按本周显示、不淡化。
- 外观页开关改为「淡化显示单双周课程」，说明同步更新。

### Tests
- 逻辑测试 276 → 282（`domain` 72 → 77：`isOddEvenWeeks`、普通周次紧邻下周也不淡化、单/双周在另一周淡化、分散周次不再淡化；`i18n` 20 → 21：虚化策略文案）；UI 冒烟 200 → 204（单周课在双周淡化、普通周次课正常显示、已结束普通周次不残留淡化块、外观页开关文案）。

## [1.45.2] - 2026-12-21

### Fixed
- **教务导入整体下移**：强智课表左侧的中文节次标签（「第一二节 / 第三四节 / 第五节 / 第七八节 / 第九十节 / 第十一二节」）现在按真实节次解析，不再依赖表格行号兜底；表头/说明行也不会再计入行号，课程不再整体错位。
- **教务课程节次以文字为准**：课程格里写的节次（阿拉伯数字或中文，如「第5-7节」「第五至七节」「第七八节」）优先于排版行；同一门课占多行时按文字标注的节次计，修复「宏观经济学文字写 3 节、排版占 4 行」被按 4 节导入的问题。

### Tests
- 逻辑测试 274 → 276（`edu` 38 → 40：中文节次标签解析、强智中文行标签下表头不偏移与课程文字节次优先 2 项）；UI 冒烟 200 不变。

## [1.45.1] - 2026-12-21

### Changed
- **智能调整大课间改为自动推断**：不再需要手动开关大课间/填大课间时长。根据你填的每个时段起止时间、每节课时长和课间时长，自动判断该时段有没有大课间、该留多长时间（第 2 节后插入，长度为「课间时长 + 板块多出的时间」），并在预览里提示「自动识别大课间」。
- **导入节次以文字为准**：课程格里的节次优先取课表里写的信息（如「05-06(07)节」按第 5–7 节、共 3 节计），不再被课程块在排版上占了几行误导。

### Tests
- 逻辑测试 271 → 274（`importer` 21 → 23 增 `detectPeriodFromCell` 2 项、`i18n` 19 → 20 补自动推断文案）；UI 冒烟 201 → 200（智能调整大课间用例由「开关 + 时长」改为「自动推断」）。

## [1.45.0] - 2026-12-21

### Added
- **首屏上手更快**：空课表新增一行「3 步上手」引导（① 导入课表 ② 确认时间 ③ 开启提醒）和醒目的「导入课表」主按钮，新用户打开就知道从哪开始。
- **分享码升级为「完整克隆」**：`encodeShare`/`decodeShare` 现在连同节次时间、开学日期、总周数和课表外观一起打包；导入后直接可用、跳过命名 / 周数 / 智能调整 / 精确确认的整个配置流程，一人导入、全班粘贴即用。
- **分享码二维码**：分享卡片新增「二维码」按钮，把分享码生成二维码供对方扫码复制（vendor `qrcode-generator`，离线可用；码过长时提示改用复制粘贴）。
- **教务导入更好用**：选择学校新增「热门学校 · 可直接导入」快捷入口（已核实教务地址的学校置顶，一键直达）、搜索框自动聚焦；内嵌教务浏览器默认「电脑版」UA（老正方 / 强智系统常只认电脑浏览器），可一键切回手机版。
- **图片识别友好引导**：未配置 AI 时点图片识别不再硬拦，改为弹「去配置 AI 助手 / 改用文件导入」引导，降低小白门槛。

### Tests
- 逻辑测试 268 → 271（`domain` 70 → 72：分享码完整克隆往返 2 项；`i18n` 18 → 19）；UI 冒烟 191 → 201（空课表 3 步上手 / 导入大按钮、分享码克隆直接可用、热门学校、图片识别引导、二维码弹层各 2 项）。

## [1.44.1] - 2026-12-21

### Fixed
- **教务系统登录打不开 / 一直白屏**：内嵌浏览器加载学校网站时新增「加载失败」提示页（含「重新加载」和「用浏览器打开」兜底）、证书异常弹窗「继续访问」、顶部「电脑版」UA 切换与 `window.open` 新窗口支持，老教务系统不再卡在空白加载页。

## [1.44.0] - 2026-12-21

### Added
- **全屏提醒**：提醒与通知新增「全屏提醒测试」，点击 5 秒后弹出全屏「测试课程」并可一键「关闭提醒」（Android 走 `fullScreenIntent` + 新增 `ReminderActivity` 全屏页，锁屏/熄屏时点亮屏幕直接显示；网页版页面内全屏覆盖层）。真实上课提醒到点也按「全屏提醒」开关拉起全屏页；Android 14+ 提供「全屏通知」权限状态与「去开启」入口。
- **智能调整 · 大课间**：导入后的智能调整新增「大课间」开关与时长，开启后上午每两节课视为一节大课，相邻两节大课之间自动插入可配置的大课间（下午/晚上不变）。
- **课表列表删除**：我的课表每行末尾新增垃圾桶按钮，点击弹出确认删除弹窗，确认才删、取消不删；删除当前课表自动切到另一张。
- **开学日期说明**：选择开学日期处新增提醒，明确开学日期 = 开始上课那天（第 1 周周一），不是报到日/注册日。

### Fixed
- **教务 PDF 课表识别**：补齐 pdf.js 中文 CMap 字库（`assets/js/vendor/cmaps/`，单文件版内联）并对 `/Rotate 90` 横向页面做坐标归一化，新增「按星期列」解析器，支持一格多课、跨页拆分与左侧节次时间识别；广州大学等同类教务 PDF 可正确导入并带出节次时间（自带时间跳过智能调整）。打印时间不再被误判为开学日期。

### Tests
- 逻辑测试 257 → 268（domain 70、importer 21、i18n 18、native 12）；UI 冒烟 171 → 191。

## [1.43.6] - 2026-12-21

### Fixed
- **上课提醒收不到（测试通知能收到）**：
  - 去掉 `ReminderReceiver` 里 vivo 原子通知（`notification.superx.*`）extras。该能力需上架 vivo 商店并通过原子通知白名单准入（scene 由 vivo 分配），本应用未接入；之前硬塞 superx 字段（缺 `infos`、scene 未注册）在部分 OriginOS 版本上会被系统当成原子通知处理而不回落普通通知，导致「发送测试通知」能弹、走 `ReminderReceiver` 的上课提醒却看不到。现在提醒通知与测试通知走完全一致的标准通知路径。
  - 本地 Android 14 模拟器实测确认：v1.43.6 APK 的 5 秒测试提醒闹钟按时触发并正常弹出通知（`dumpsys alarm` 显示 `exactAllowReason=permission`，`dumpsys notification` 有通知记录）。
- **提醒与通知新增「闹钟排程」诊断**（原生）：显示「已排 N 条 · 下一条：MM-DD HH:MM · 课程名」（按下一条的提醒触发时间计算），没有待提醒课程时提示检查「开启提醒」、开学日期与周数；「重新同步」按钮立即重排并提示条数。`SakuraBridge.status()` 增加 `alarms`（原生已保存的闹钟条数）。
- **提醒与通知新增「后台运行」引导**（原生）：说明「收不到提醒？在系统设置里允许本应用「自启动」和「后台高耗电」，并在最近任务里锁定它」；「忽略电池优化」弹系统 `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` 确认框（弹不出退回应用信息页），「应用设置」打开应用信息页（自启动 / 耗电管理 / 权限都在里面）。`SakuraBridge` 新增 `requestIgnoreBattery()`、`openAppSettings()` 与 `status().batteryFree`，清单新增 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`。
- 补齐 v1.43.3 公告的英文翻译（英文界面更新日志不再夹杂中文）。

### Tests
- 逻辑测试 253 → 257（`tests/native.test.js` 6 → 9：后台运行桥 3 项；`tests/i18n.test.js` 15 → 16：闹钟排程诊断文案英文）；UI 冒烟 164 → 171（闹钟排程诊断有数据 / 空状态、重新同步提示、后台运行引导与两个原生入口）。

## [1.43.5] - 2026-12-20

### Changed
- **点课程改为底部卡片弹层**：课程详情从右侧全高抽屉（手机上等于全屏、留大片空白）改为内容贴合的底部卡片（参考底部抽屉布局）：
  - 遮罩下方底部弹出 `.detail-sheet`（宽 `min(480px, 100%)`、高度随内容自适应、`max-height 88dvh` 超出才滚动），顶部拖拽把手 + 圆角；不再全屏、不再留大段空白；
  - 卡片结构：课程色竖条 + 课程名标题 → 图标信息行（周次含星期 / 节次与起止时间（新显示上课时钟时间）/ 地点 / 教师，多时间段自动分组）→ 备注 → 冲突提示 → 临时调整（「只改这一次」与已调整列表）；
  - 底部固定操作区保留全部功能：大「编辑」按钮 + 复制 / 删除图标按钮（带 `aria-label` 与 tooltip）+ 「整体提前一周 / 推后一周」；删除仍走确认弹窗；
  - 全部沿用樱花设计令牌（`--surface` / `--surface-solid` / `--line` / `--accent-soft` / `--danger` 等），四套主题配色一致；`--c` 取课程颜色渲染色条；关闭按钮、点遮罩、Android 返回键行为不变。
  - 同步删除旧 `.drawer` / `.detail-hero` / `.kv` / `.detail-actions` 样式，新增 `.detail-sheet` / `.ds-*` 样式；`overlayWrap(inner, 'sheet')` 支持 `is-sheet` 定位。

### Tests
- 逻辑测试 253 项不变；UI 冒烟 159 → 164（新增课程详情底部卡片与保留操作测试；英文详情翻译断言改查 `.ds-meta`）。

## [1.43.4] - 2026-12-20

### Changed
- **锁屏通知改为必须权限**：系统没有查询应用「锁屏通知」开关的接口，采用「强制引导 + 完成后记录」的方式——`missingMandatory()` 加入 `lockscreen`（通知 → 精确闹钟 → 锁屏通知 → 日历），Android 未完成锁屏通知引导时启动弹出不可跳过的强制权限引导（无关闭按钮，安卓返回键也关不掉）。
  - 权限引导弹窗新增「锁屏通知」行（锁形图标、标「必须」、状态 已开启/未开启、`perm-request data-perm="lockscreen"`）；副标题改为「通知、精确闹钟、锁屏通知和日历必须开启……」；审计弹窗同样列出，缺精确闹钟 / 锁屏通知时隐藏「知道了」只留「一键开启」。
  - 点「一键开启 / 开启」跳到系统应用通知管理页并用系统 Toast 提示「在系统通知管理里勾选「锁屏通知」和「悬浮通知」」；从系统设置返回 App（`sakura:resume → afterPermissionChange`）即记为已完成（`settings.lockScreenGuided = true`，持久化），随后自动放行并续申请下一项必须权限。
  - 设置 → 提醒与通知「锁屏通知」行显示状态：未完成时为「未开启 + 去开启（主按钮）」+「必须到系统通知管理里勾选「锁屏通知」和「悬浮通知」，否则锁屏看不到提醒……」；完成后为「已开启 + 去设置（ghost，可复查）」。
  - 权限自检通过提示改为「通知、精确闹钟、锁屏通知和日历都已开启」。

### Tests
- 逻辑测试 253 项不变（i18n 15 项内补充锁屏必须权限文案断言）；UI 冒烟 152 → 159（缺锁屏通知强制引导 / 四项必须且不可关闭 / 一键开启跳系统通知管理并提示 / 返回后记为已完成自动放行 / 后续自动申请日历 / 提醒页已开启状态 / 复查入口）。

## [1.43.3] - 2026-12-20

### Added
- **锁屏通知引导**：设置 → 提醒与通知新增「锁屏通知」一行（Android），说明「锁屏看不到提醒？到系统通知管理里勾选「锁屏通知」和「悬浮通知」；想熄屏自动亮屏再开「亮屏提醒」」；点「去设置」直接跳到系统应用通知管理页（`ACTION_APP_NOTIFICATION_SETTINGS`），并用系统 Toast 提示要勾选「锁屏通知」和「悬浮通知」。
  - 锁屏是否显示由系统/ROM 的「锁屏通知」开关决定（App 已声明高优先级渠道 + `VISIBILITY_PUBLIC`），该引导帮助用户快速找到对应开关。

### Tests
- 逻辑测试 253 项不变（i18n 15 项内补充锁屏引导文案断言）；UI 冒烟 150 → 152（提醒页锁屏通知引导行、点击跳系统通知管理并提示勾选锁屏 / 悬浮通知）。

## [1.43.2] - 2026-12-20

### Changed
- **精确闹钟改为必须权限**：Android 12+ 未允许「闹钟和提醒」时，启动会弹出不可跳过的强制权限引导（与通知、日历并列，标「必须」），点「一键开启」直接跳到系统「闹钟和提醒」权限页；从系统设置允许后返回 App 自动复查放行，并继续申请其他缺失的必须权限。
  - 设置 → 提醒与通知 的「精确闹钟」行改为「未开启 + 去开启」（主按钮），说明改为「必须允许「闹钟和提醒」，否则无法准时提醒」。
  - 未允许时点「测试上课提醒」不再排测试闹钟，改为弹出强制引导并提示先允许；允许后测试提醒正常 5 秒后提醒。
  - 权限自检弹窗（含版本更新后的权限检查）新增「精确闹钟」行；权限自检提示与「都已开启」提示同步更新。
  - 原生 `AlarmScheduler` 仍保留无权限时降级为非精确的兜底，避免系统层面漏提醒；强制引导在应用层保证用户先允许精确闹钟。

### Tests
- 逻辑测试 253 项不变（i18n 15 项内补充精确闹钟强制引导文案断言）；UI 冒烟 143 → 150（缺精确闹钟强制引导、不可关闭、一键开启跳系统设置、返回自动放行、提醒页未开启状态与入口、未允许时测试提醒被拦截、允许后正常排上）。

## [1.43.1] - 2026-12-20

### Fixed
- **Android 14+ 收不到上课提醒（含测试上课提醒）**：Android 14 起 `setAlarmClock()` 同样需要 `SCHEDULE_EXACT_ALARM` 权限，而新安装默认拒绝该权限；`AlarmScheduler` 在无权限时降级调用 `setAlarmClock()` 会抛 `SecurityException`，又被 `sync()` 的 `catch (Exception ignored)` 整体吞掉，导致**整批闹钟一条都没排上**（直接弹通知的「测试通知」不受影响，所以能收到）。现改为：无精确闹钟权限时降级为不需要权限的 `setAndAllowWhileIdle()`（可能晚几分钟，但能响）；有权限时继续 `setExactAndAllowWhileIdle()` 精确到点；`sync()` 改为逐条 try/catch，单条失败不影响其余闹钟。

### Added
- **精确闹钟状态与开启入口**：设置 → 提醒与通知新增「精确闹钟」行（Android 12+），显示「可以精确响铃 / 受系统限制」，未开启时提供「去开启」按钮跳系统「闹钟和提醒」权限页；返回 App 后自动重新排程。`SakuraBridge.status()` 增加 `exact` 字段，新增 `openExactAlarmSettings()` 桥方法；测试提醒在精确闹钟未开启时会提示可能延迟。

### Tests
- 逻辑测试 251 → 253（`tests/native.test.js` 4 → 6：`status().exact` 透传、`openExactAlarmSettings` 透传）；i18n 15 项不变（补充精确闹钟文案断言）；UI 冒烟 139 → 143（精确闹钟状态 / 去开启入口 / 未开启时测试提醒仍排上并提示 / 已开启时显示可精确响铃）。

## [1.43.0] - 2026-12-20

### Added
- **测试上课提醒**：设置 → 提醒与通知新增「测试上课提醒」按钮——点一下临时生成一门 5 秒后开始的「测试课程」，到点按真实上课提醒的格式弹出「上课了 · 测试课程 · HH:MM · 测试提醒」通知；课程只存在内存里，**不写进课表**、不改动任何课表数据。
  - Android：作为一条临时闹钟注入 `alarmList()` 走真实闹钟链路（`AlarmScheduler` → `ReminderReceiver`），即使「开启提醒」关着也能单独验证；过期自动丢弃。
  - 网页 / PWA：由 `main.js` 5 秒计时后调用与真实提醒相同的 `sendNotification()`（未授权通知时退化为页内提示）。

### Tests
- 新增 `tests/native.test.js`（4 项）：测试闹钟 5 秒后到点、标题「测试课程」、lead 0、不写课表 / 不改设置、关闭提醒时仍能排上、过期后不再进入闹钟列表。
- 逻辑测试 246 → 251（13 个套件：新增 native 4 项，i18n 14 → 15）；UI 冒烟 135 → 139（测试按钮、5 秒事件、提醒格式与不写进课表）。

## [1.42.0] - 2026-12-20

### Added
- **导入一律新建课表 + 导入后配置流程**：CSV、智能识别（PDF / Word / Excel / 文本）、图片识别、教务系统、分享码——所有导入方式都新建一张课表，不再写入当前课表；导入完成后进入配置流程：
  1. **命名与周数**：为新课表命名、直接修改学期周数，并提供「修改周数和起始开学日」入口调用设置里的学期页（返回后回到流程）。
  2. **上课时间**：默认「智能调整」——先设置每节课时长和课间时长，再分别调整早上 / 下午 / 晚上三个板块的开始与结束时间，实时预览节次；「精细调整」保留原有逐节滚轮修改；确认智能调整后进入「精确调整」页，逐节确认每节课时间是否准确（可点「调整」修改，改完需重新确认，也可「全部准确」）。
  3. **自带时间跳过**：教务系统作息、图片识别出的作息、智能识别文件里带的节次时间视为「自带时间」，跳过智能调整，直接进入精确调整页。
- **`domain.js`**：新增 `smartSections()`——按每节时长 / 课间时长与三个板块起止时间排出节次表（纯函数，7 项单测）。
- **主题化进入加载页**：暮砂 / 樱花 / 素雅 / 深色四套主题各有一张对应色调的启动页（背景渐变、图标、标题、花瓣与顶部遮罩）；启动前按已存主题预判（跟随系统深色时用深色），状态栏颜色同步。

### Changed
- 导入页 CSV 预览按钮由「写入当前课表」改为「写入新课表」。
- 导入后不再弹出单独的「学期日期」滚轮，改为配置流程第 1 步展示开学日期并提供入口。
- 版本号 v1.42.0（versionCode 126）。

### Tests
- 逻辑测试 238 → 246：domain 59 → 66（`smartSections` 7 项）、i18n 13 → 14（配置流程文案英文）。
- UI 冒烟 108 → 135：CSV 导入新建课表不覆盖、配置流程命名 / 周数 / 学期入口往返、智能调整实时预览与确认、精确调整逐节确认 / 调整后重置 / 全部准确 / 完成、精细调整与智能调整同步、自带时间跳过智能调整、主题进入加载页。

## [1.41.1] - 2026-12-20

### Fixed
- **服务大厅课表 iframe 抓取盲区**：教务抓取桥此前只 hook 顶层 window，漏掉 iframe 内嵌课表页（如广州中医药大学 `new/student/xsgrkb/main.page`）的数据，导致服务大厅类学校课表导入失败。现改为递归 hook 所有同源 iframe 的 fetch/XHR（数据汇总到顶层），并在「完成登录」时递归读取每个 iframe 的页面 HTML。

### Changed
- 学校目录补广州中医药大学官网与教务地址（`servicehall` 协议）。

## [1.41.0] - 2026-12-20

### Added
- **智能识别支持横向周课表**：`importer.js` 新增 `parseWeekGrid()`，解析教务系统导出的「按周横向展开」xls 课表（行=大节、列=周内星期、单元格内多行文本含「周次-节次」编码如 `1-0102`）；星期用单字「一/二/三…」时也能识别，作为 `parseGrid` 失败后的兜底。

## [1.40.0] - 2026-12-20

### Added
- **智能识别扩充文件格式**：`importer.js` 的 `detectType` 新增 `.txt/.text/.md/.csv` → 文本解析（`bufToText` + `parseTimetableText`）；老版 `.doc` 单列为 `doc` 类型并在导入时给出友好提示（mammoth 不支持，请另存为 `.docx`）；智能识别 UI 提示与 `accept` 明确列出 `.pdf .docx .xlsx .xls .txt`。

## [1.39.0] - 2026-12-20

### Added
- **导出新增 XLS 格式**：`domain.js` 新增 `coursesToXLS()`，生成 Excel 2003 XML（SpreadsheetML）纯文本 `.xls`，Excel / WPS 直接打开、中文不乱码（含 XML 转义）；抽出 `coursesToRows()` 供 CSV 与 XLS 共用；导入导出页新增「导出 XLS」按钮，跟随 CSV 功能开关。

## [1.38.0] - 2026-12-20

### Added
- **学校目录扩充至全部本科院校**：`schools.js` 由 37 所扩至 1414 所（教育部《全国普通高等学校名单》全部 1412 所本科 + 2 所已核实教务地址的专科），每所含名称、省份、城市、拼音首字母；官网覆盖 580 所（软科主榜 + 211 + 已有核实），其余标记「官网待补充」；UI 对无官网学校显示待补充提示。

## [1.37.0] - 2026-12-20

### Added
- **教务系统自动识别**：填网址时实时识别教务系统类型并高亮对应协议、显示「已识别为…」提示（不再需要手动选协议）；选学校后同样自动判断。`detectProtocol` 补充强智课表路径 `xskb/` 与新正方 SSO 登录 `ddlogin`，修复 `sso/ddlogin` 被误判为服务大厅的问题。

## [1.36.7] - 2026-12-20

### Fixed
- **上课提醒改精确闹钟**：`AlarmScheduler.schedule` 由 `setAndAllowWhileIdle`（非精确，可能延迟几分钟）改为 `setExactAndAllowWhileIdle` 精确到点；声明 `SCHEDULE_EXACT_ALARM` 权限；Android 12+ 未授权精确闹钟时自动降级为 `setAlarmClock`（零权限、同样精确、最不容易被系统延迟）。

## [1.36.6] - 2026-12-20

### Changed
- **统一更新公告**：下载页（GitHub Release）与 App 内更新说明改为同一来源（`ui.js` 的 `RELEASE_NOTES`）；`release-notes.mjs` 不再从 CHANGELOG 拼装，改为直接提取 `RELEASE_NOTES`，避免两处文案不一致。

## [1.36.5] - 2026-12-20

### Changed
- **微调滑动灵敏度**：全局滚动阻尼 `FACTOR` 由 0.8 上调至 0.9，手指拖动跟手比例更接近微信等原生 App 的 1:1 跟手，惯性初速度同步等比增强。

## [1.36.4] - 2026-12-20

### Changed
- **恢复系统数据备份**：`android:allowBackup` 由 false 改回 true，课表数据可随系统自动备份到云端。

## [1.36.3] - 2026-12-20

### Security
- **导出文件名路径穿越**：`SakuraBridge.saveFile/saveImage` 的 filename 直接来自 JS（课表名），未过滤路径分隔符与 `..`，恶意课表名可致导出文件写到目录外。新增 `sanitizeFilename()` 清洗（去目录部分 / 非法字符 / `..`，限长 100），saveFile / saveImage 统一走清洗。
- **关闭系统备份**：`android:allowBackup` 由 true 改为 false，课表数据不再被系统自动备份到云端（契合「本地优先」定位）。

## [1.36.2] - 2026-12-19

### Fixed
- **安卓点「反馈问题」打不开问卷**：按钮用 `window.open`，而 Android WebView 壳 `setJavaScriptCanOpenWindowsAutomatically(false)` 禁用了它；改为 `<a target="_blank">` 模拟点击（`openLink()`），走 `shouldOverrideUrlLoading` 交给系统浏览器；「发现新版本跳下载页」的 `window.open` 一并替换。
- `FEEDBACK_URL` 不再拼 `version/platform/ua` query 参数（对腾讯问卷无意义，且可能干扰问卷页渲染），直接返回问卷链接。

## [1.36.1] - 2026-12-19

### Changed
- **反馈问卷上线**：`FEEDBACK_URL` 填入真实腾讯问卷链接，点「反馈问题」直达问卷填写。

## [1.36.0] - 2026-12-19

### Added
- **用户反馈**：设置页新增「反馈问题」按钮——一键复制诊断信息（版本 / 平台 / UA / 屏幕 / 存储 / 近期报错），并跳转腾讯问卷填写（无需登录）；`assets/js/feedback.js` 挂全局错误监听做环形缓冲（最近 20 条）。
- 回归测试：新增 `tests/feedback.test.js`（7 项，诊断信息 / 错误缓冲 / 问卷 URL / 复制）；逻辑测试合计 226 → 233。

## [1.35.3] - 2026-12-19

### Changed
- **更新公告精简**：`RELEASE_NOTES` 每个版本只保留一句话（只写更新了什么），英文词条同步精简；去掉逐条罗列的冗余细节。

## [1.35.2] - 2026-12-19

### Changed
- **触屏手感优化**：全部 `:hover` 视觉态（按钮、课程块、设置行、卡片、芯片等 41 处）收进 `@media (hover: hover)`，
  触屏上点完不再卡在「悬浮 / 高亮」态；可点控件加 `touch-action: manipulation`（快速连点不误触双击缩放）
  与 `user-select: none`（不长按选中文字）。
- 同一弹层内部重绘（加 / 删时间段、搜索过滤等）不再重放入场动画，避免「抖一下」（`#modal-root.is-same`）。
- 弹层高度改用 `dvh`，键盘弹起时底部按钮不会被软键盘盖住；弹层内滚动到顶 / 底不带动页面背景
  （`overscroll-behavior: contain`）。
- `prefers-reduced-motion` 下连入场、闪烁动画也一起关闭。

### Added
- 回归测试：`tests/ui-smoke.js` 106 → 108（同一弹层重绘标 `is-same`、不重放入场动画）；逻辑测试合计 226 不变。

## [1.35.1] - 2026-12-19

### Fixed
- **选完背景图不生效**：从系统照片选择器返回时 `sakura:resume` 会重绘 `#app`，把设置页里的 `<input type="file">`
  替换成新元素，选图结果的 `change` 落在被移除的旧元素上。改为选图 input 挂在 `body` 上（`ensureBgInput()`），
  重绘后仍在；真机 WebView 实测选图后背景图立即替换并持久化。
- **设了背景图后云同步报「备份太大」**：`exportJSON()` 含最大 700KB 的背景图 data URL，密文会超过服务端 256KB 上限。
  上传前经 `SakuraSync.cloudPayload()` 剔除 `settings.bgImage`（只在本机的显示设置）；下载 / 找回恢复后
  用本机原有背景图补回，账号页同步说明已同步更新。
- **切后台立即落盘**：`visibilitychange`（隐藏）与 `pagehide` 时立刻 `flush` 待写的 IndexedDB，
  缩小 250ms 合并窗口内被强杀时丢最后一次改动的窗口。

### Added
- 回归测试：`tests/sync.test.js` 13 → 14（云同步载荷剔除背景图）、`tests/ui-smoke.js` 105 → 106
  （选图 input 挂在 `body` 上，重绘 `#app` 后仍在）；逻辑测试合计 225 → 226。

## [1.35.0] - 2026-12-19

### Added
- **课表背景图**：外观与配色页新增「课表背景图」——选一张 JPG / PNG，前端用 canvas 压到 ≤1024px 的 JPEG
  （≤700KB）后存本机；「遮罩浓度」0–85 可实时拖，越高图片越淡、课表文字越清楚；可随时更换或移除。
  图片存于 `settings.bgImage`（`normalize()` 只接受图片 data URL 并限制长度），随 JSON 备份导出但不上传。
  周视图课表板以 `.board.has-bg` 用主题色渐变叠加照片，浅色 / 深色主题都保持可读。
- 新增测试：`tests/store.test.js` 15 → 16（背景图 data URL 校验与遮罩范围夹紧）、`tests/ui-smoke.js`
  100 → 105（外观页入口、选图压缩保存、课表板计算样式含背景图与遮罩、预览与移除）；逻辑测试合计 224 → 225。

## [1.34.4] - 2026-12-19

### Fixed
- **Android 系统返回键不再一按就退出应用**：改为先在网页层逐级返回——关闭弹层 → 退出设置二级页 →
  回到周视图，都没有可退的才退出；教务登录页内的返回键行为保持不变。
- **AI 助手在 Android 上恢复可用**：`ai.js` 调用原生桥时把 Java 桥方法摘出来单独调用，真机 WebView 会报
  `Java bridge method can't be invoked on a non-injected object`，导致测试连接、聊天、图片识别全部失败；
  改为带接收者调用（`AndroidSakura.aiRequest(...)`），并补回归测试。
- **课程编辑器添加时间段不再跳回顶部**：同一弹层内部重绘时保留滚动位置，不再重新聚焦课程名输入框弹出键盘
  （此前点「再加一个时间段」会滚回顶部并弹键盘）。
- **英文界面**：补齐缺失词条（「系统密钥库加密保存，不进备份」「1 节临时取消」）；修正 `1 periods` /
  `1 courses` / `1 wks` 等单复数；无效分享码、损坏备份等错误提示在英文下也完整翻译。
- **坏 CSV 解析出 0 门课**：不再显示「写入当前课表」按钮；即使被触发也只提示「没有可写入的课程」。
- **错误提示更友好**：无效分享码不再暴露浏览器 `atob` 异常，损坏的备份文件提示「文件不是有效的备份」。
- **Toast 位置**：移动端提示移到下方导航栏之上，不再遮挡标签文字。

### Added
- 回归测试：`tests/domain.test.js` 57 → 58、`tests/ai.test.js` 24 → 25、`tests/i18n.test.js` 11 → 12、
  `tests/ui-smoke.js` 94 → 100（返回键逐级返回、0 门课 CSV 不显示写入按钮）；逻辑测试合计 221 → 224。

## [1.34.3] - 2026-12-19

### Added
- **UI 冒烟测试纳入 CI**：新增 `ui-smoke` job，在 `windows-latest` 上用无头 Edge 跑 94 项界面交互断言，
  失败会让 CI 变红（与构建并行，不阻塞产物发布）。
- 新增跨平台入口 `tools/ui-test.mjs`（`npm run test:ui`）：自动起本地服务、跑无头浏览器、汇总通过/失败数
  并设置退出码；`tools/cdp.mjs` 自动查找 Edge / Chrome（可用 `SAKURA_BROWSER` 指定），求值抛错时非零退出。

## [1.34.2] - 2026-12-19

### Fixed
- **版本检测与更新更可靠**：版本检测增加 15 秒超时；GitHub API 不可达（部分国内网络）时自动改用
  jsDelivr 备用源判断最新版本；修正在 WebView 里点「发现新版本」走 `window.open` 无反应的问题
  ——改为直接打开应用内更新弹窗；手动检测发现新版本会直接弹更新框，且不受「暂不更新」影响。

## [1.34.1] - 2026-12-18

### Fixed
- **导入页界面更清楚**：读取结果卡片与下方「从教务系统导入」卡片之间留出间距，不再贴在一起；
  节次时间方案改为带单选圆点的选项行（未选也有边框，选中高亮）；
  教务系统协议改成胶囊按钮，「选择学校（自动填地址）」「算了」等按钮加上边框/底色，一眼看出哪里能点；
  读取到的课表与学期信息分主次两行展示。

## [1.34.0] - 2026-12-18

### Added
- **AI 请求层硬化**：网页 fetch / Android 原生桥 / 桌面桥统一超时（网页 60 秒、Android 桥 155 秒，
  覆盖原生侧 30 秒连接 + 120 秒读取后仍不回调的挂起情况）；网络错误、超时、HTTP 429 / 5xx
  自动重试 1 次；错误按原因分类提示（API Key 无效、接口地址不存在、请求过于频繁、
  模型服务不可用、请求超时、网络失败），4xx 不重试。
- **桌面端 AI 请求桥**：Electron 主进程新增 `ai-request` 透传，渲染进程通过
  `window.electronAi.request` 转发请求，绕开浏览器 CORS，桌面版 AI 助手可用。

### Changed
- 逻辑测试 211 → 221：`tests/ai.test.js` 14 → 24 项，新增网络错误 / 超时 / 重试 /
  错误分类 / 三端路由用例。

## [1.33.3] - 2026-12-18

### Changed
- **隔多版本更新时列出每个版本的更新内容**：更新公告不再只显示最新版本，而是从用户上次看到的
  版本起，把中间每个版本的更新都按版本分组列出（应用内检测到新版本、首次进入新版本两处都生效）。

## [1.33.2] - 2026-12-18

### Fixed
- **解析器容错增强**：JSON 字段值自动去 HTML 标签；新增通用「时间地点」自由文本解析（周次/星期/节次/地点顺序可变、单双周、多段周次）；字段名未知时对条目所有字符串值兜底解析；课程数组包裹键与字段别名扩充、判定放宽。
- **网页表格解析增强**：一格多门课无课程编号时按周次行拆分；星期表头支持无「星期/周」前缀的纯「一~日」写法。

## [1.33.1] - 2026-12-18

### Fixed
- **暨南大学等教务系统课表识别失败**：通用 JSON 解析器新增大小写不敏感字段匹配（`KCM`/`SKJS`/
  `JASMC`/`SKXQ`/`KSJC`/`JSJC`/`SKZC`）、周次位图解析（`"000000000000001"` → 第 15 周）、
  「已排时间地点」`YPSJDD` 多时段拆分；编排层在多次接口响应里取「课程最多」的完整数据，并跨
  响应提取学期开始日期（`XQKSRQ`）+ 总周数（`ZJXZC`/`ZZC`），自动带出开学日期与总周数。

## [1.33.0] - 2026-12-18

### Added
- **其余主流教务系统适配**：新增金智（eams）、URP、青果（kingo）、超星（chaoxing）协议识别与入口；
  这些系统与「服务大厅/CAS」一起走通用流程（内嵌登录 + 抓取 JSON 接口 / 网页表格）。
- **抓取成功率优化**：网页表格解析支持一格多课拆分（按课程编号切块）；教室号（如 A101）与
  课程编号（纯数字）区分更准；Android 在 `onPageStarted` 更早注入抓取钩子，减少早期请求漏抓。

### Changed
- **抓取结果反馈**：导入成功提示「读取到 N 门课 + 来源（网页表格/教务接口）」；失败时显示
  具体原因 + 抓到几个接口响应 / 页面 HTML 是否捕获，并保留「导出抓取数据」。

## [1.32.2] - 2026-12-18

### Added
- 服务大厅教务导入支持**直接读取网页渲染的课表表格**：登录 WebView 关闭时同时抓取页面
  HTML，若 JSON 接口没抓到课表，就用通用网格表解析器（星期表头 + 节次行 + 单元格课程）
  还原课表（针对暨南大学这类课表直接渲染成网页表格的情况）。「导出抓取数据」也带上页面 HTML。

## [1.32.1] - 2026-12-18

### Added
- 教务导入失败时新增「导出抓取数据」按钮：把抓取到的课表接口 JSON 存成文件，方便反馈排查
  （发之前可自行删掉姓名/学号等个人信息）。

## [1.32.0] - 2026-12-18

### Added
- **选择学校**：导入页新增「选择学校」入口，内置学校目录（41 所，含官网 + 已核实的教务系统
  地址/协议）。按校名、省份、拼音首字母搜索；选中后自动回填教务地址与协议，安卓端直接进入
  登录，只收录官网的学校点击后打开官网。数据为种子，可持续补充（`assets/js/schools.js`）。
- 新增 `assets/js/schools.js`（学校目录 + 查询）与 `tests/schools.test.js`。

## [1.31.0] - 2026-12-18

### Added
- **服务大厅 / CAS 教务导入**：新增「服务大厅/CAS」协议族，支持统一身份认证的学校
  （如暨南大学）。登录后由原生抓取桥注入 fetch/XHR 钩子，把「我的课表」等接口的 JSON
  响应收集回来，再用通用解析器（字段别名容错：课程名/教师/教室/星期/节次/周次多种写法）
  还原成课表。通用解析器也支持强智/正方之外的任意 JSON 结构。
- `assets/js/edu.js` 新增 `detectProtocol`（CAS/服务大厅识别）、`parseDayValue`、
  `parseServiceHallData`、`fetchServiceHallTimetable`；Android 原生 `eduOpenLogin` 加
  `capture` 参数、`MainActivity` 注入抓取脚本并回传 `onEduLoginDone(ok, captured)`。

### Changed
- `native.js` 的 `eduLogin` 现在返回 `{ ok, captured }`（原来是布尔值），服务大厅走
  `fetchServiceHallTimetable` 解析捕获数据，强智/新正方仍走原来的 `fetchTimetable`。

## [1.30.0] - 2026-12-18

### Added
- **从教务系统导入课表**：新增「从教务系统导入」入口，登录学校教务系统后一键读取
  课表、节次时间与开学日期，自动套用学校作息。首批支持强智、新正方两种主流教务系统；
  登录走学校官方页面，账号密码只提交给学校、不落盘、不上传第三方。桌面 / PWA 端暂无
  跨域直连能力，继续用「复制课表页粘贴导入」兜底。
- 新增 `assets/js/edu.js`：强智课表 HTML 解析、新正方课表 JSON / 校历 / 逐节作息解析，
  以及两套系统的请求编排与登录失效判断；新增 `tests/edu.test.js` 覆盖解析与编排。
- Android 原生新增内嵌教务登录 WebView 覆盖层 + 复用 Cookie 的请求桥（`eduLogin` /
  `eduRequest` / `eduClearCookies`），并放开教务域名的明文 HTTP 访问。

### Fixed
- **UI 验证把系统 Temp 撑爆**：`tools/cdp.mjs` 每次启动 Edge 都会新建一个
  `sakura-cdp-<时间戳>` 配置目录（上百 MB），结束只调了 `child.kill()`——Windows 上
  它仅终止父进程，渲染进程仍占着文件，目录于是永久留在 Temp 里。历史累计约 400 个、
  20 GB 以上。现在改为：启动时扫掉两小时前的遗留 profile（含改名前 `tide-cdp-*`），
  结束时用 `taskkill /T /F` 杀进程树并删除本次目录，`Ctrl+C` / 未捕获异常也走同一套清理；
  需要现场排查时可用 `KEEP_PROFILE=1` 保留。
- 新增 `tools/clean-temp.mjs`：清理历史遗留（默认只列清单，`--yes` 才删）。

## [1.29.4] - 2026-12-17

### Fixed
- 修复英文界面下课程详情、课程预览、周次摘要与动态提示仍显示中文的问题。
- 修复「格子不透明度」设为 0 时导出图片仍残留课程文字的问题。

（详情：详情弹窗 `.kv` 行内节次/周次/星期改用 `i18nText()` 预翻；`previewInner`/`draftSummary`/
`sessionCard` 的周次摘要、点选周次后的动态更新、`checkVersion()` 的检测中/发现新版本、AI 测试连接、
色盘「主色 H N°」、数据页「约 N KB」等动态写入文本统一走 `i18nText()`，并补齐句式（`1、2 周`、
`1–16 周 · 单周`、`1 个时间段` 单复数、`未设置周次`、`约 N KB`、`主色 H °`）。导出画布在
`itemAlpha=0` 时跳过课程块，文字按同一不透明度绘制，与界面一致。新增 i18n 单测与 2 条 UI 冒烟断言。）

## [1.29.3] - 2026-12-17

### Fixed
- 修复导出的课表图片课程颜色过艳、课程名与地点文字重叠错位。
- 修复手机窄屏顶栏「导出图片」按钮与周次切换重叠。

（详情：导出图片之前直接填课程原色实心块、课程名固定最多两行后地点仍画在固定 y 偏移处，两行课名
和地点叠在一起。现改为与界面同一套主题配色：主题底色 + 圆角卡片、色块浓度 `blockFill` ×
`itemAlpha` 混合出的柔和浅色、夜间按 `--cf` 提亮，并遵循主色/跟随/饱和度（`paintColor`）；
课名按块高度决定行数（纯中文均分避免末行单字），地点/老师贴底绘制并裁剪在圆角块内，不再重叠。
顶栏 ≤560px 时周切换可压缩、非本周时给 `.weeknav` 加 `has-today` 收起日期行，导出按钮等固定宽度，
320–430px 实测均不再重叠。新增 4 条 UI 冒烟断言（导出块柔色像素、导出按钮、has-today）。）

## [1.29.2] - 2026-12-17

### Fixed
- 修复「跟随系统深色」在手机 App 里不生效的问题。
- 修正英文界面今日页与搜索结果的节次翻译和单复数。

（详情：Android WebView 的 `prefers-color-scheme` 不跟系统切，导致「跟随系统深色」在 APK 里
始终无效。`SakuraBridge.status()` 新增 `night`（读 `Configuration.uiMode`）；`MainActivity`
`onConfigurationChanged` 通过 `sakuraNative.onConfigChanged()` 推给页面；`ui.js`
`effectiveTheme()` 优先用原生 `night`，并监听 `sakura:config` 实时换主题；`sakura:resume`
兜底重应用。另修英文界面：今日页课程行在 `data-no-i18n` 里的「第 N–M 节 / 原定」未翻译
（改为先用 `i18nText()` 翻好再拼）、搜索结果同样的节次文案、「Today 1 courses」/
「1 courses to remind」/「1 blocks」等单复数。模拟器 e2e 全量回归同步进行。）

## [1.29.1] - 2026-12-17

### Fixed
- 修复「一键开启」允许通知后，日历弹窗被系统取消的问题。

（详情：Android 14 实测，在通知授权回调里立刻调 `requestPermissions` 申请日历时，系统会把
第二次请求当成无效请求立即取消（`onRequestPermissionsResult` 返回空结果），原逻辑又把它当成
「永久拒绝」而跳到应用信息页。现在 JS 在上一项授权完成后等 700ms 再申请下一项；Java
`onPermissionResult` 对空结果（被取消）不再触发跳设置页的「永久拒绝」兜底，交给引导弹窗
刷新后重试。新增 e2e 验证：强制引导 → 一键开启 → 通知/日历系统弹窗依次正常弹出 →
自动放行；拒绝一次 → 跳对应系统设置页；更新后审计弹窗 → 安装未知应用跳转/返回刷新。）

## [1.29.0] - 2026-12-17

### Added
- 启动时自动检查通知和日历，没开齐会一直提示到开启为止。
- 每次版本更新后自动检查一遍全部权限（含安装未知应用）。

（详情：`SakuraBridge.status()` 新增 `notificationsEnabled`（系统通知总开关）、
`notificationsChannel`（提醒渠道是否被关）与 `installUnknown`（安装未知应用）；
`ui.js` 新增 `permissionState()` / `missingMandatory()` / `afterPermissionChange()`；
原生环境通知与日历设为必须：启动、回到前台、授权回调都会自动复查，缺一项就弹不可跳过的
引导（无跳过 / 关闭，Esc 与点遮罩也关不掉），「一键开启」按顺序申请，开齐自动放行；
每次版本更新后（`lastPermAuditVersion` 记新版本号）用审计弹窗把通知、日历、安装未知应用
检查一遍，只查一次；更新弹窗与设置页也会提示安装未知应用并给出跳转；设置页「手机与系统」
新增安装未知应用状态与「权限自检」入口；网页版保持可跳过的通知引导。UI 冒烟 +14 断言。）

## [1.28.0] - 2026-12-17

### Added
- 点提醒通知会直达今日页，并高亮对应的那门课。

### Fixed
- 修复常驻提醒自动消失时可能误开 App 的问题。

（详情：`alarmList()` 的课程提醒 / 常驻提醒 / 下课提醒带上 `date`、`session`、`course`，
`AlarmScheduler` 把它们传给 `ReminderReceiver`；通知点击意图带 `sakura_open=today` 与定位
字段，`MainActivity` 改为 `singleTop` 并新增 `onNewIntent`；`SakuraBridge` 新增
`handleOpenIntent()` / `consumeOpenRequest()`，冷启动先存请求、页面 `boot()` 时取走，热启动
直接 `evaluateJavascript` 调 `sakuraNative.onOpenToday(...)`；`ui.js` 新增
`openTodayFromNotification()`：切到今日页、给对应 `.day-row` 加 `is-flash` 高亮并滚到该行
（4.2 秒后自动消失），每日早报只跳今日页不高亮。顺带：每条通知用独立 `requestCode`，避免
`FLAG_UPDATE_CURRENT` 把旧通知的定位 extras 覆盖成最新一条；去掉指向 Activity 的
`setDeleteIntent`，常驻提醒到期/被划掉时不再误开 App。UI 冒烟 +4 断言。）

## [1.27.0] - 2026-12-17

### Added
- 新增每日早报：有课的日子早上推一条今日课程。
- 周视图可把课表分享成图片。
- 外观可跟随系统自动切深色。

### Fixed
- 修复中文界面部分提示被显示成英文的问题。

（详情：每日早报在 `alarmList()` 里为有课的日期加 `digest|日期` 条目（时间可选 06:30–10:00），
通知标题「今日 N 节课」+ 第一节课程/时间/地点；`SakuraBridge.saveImage()` 把分享图存到
`Pictures/樱花课程表`（Android 10+ 走 MediaStore），网页端用 `a[download]` 下载；分享图用
1080 宽 canvas 绘制（标题 / 周次日期 / 星期表头 / 节次时间列 / 网格 / 课程块 / 页脚）；
`effectiveTheme()` + `matchMedia('(prefers-color-scheme: dark)')` 监听实现跟随系统深色；
新增 `i18nText()/tr()` 按当前语言翻译（英文才查英文词表、繁体转繁、简体原样），修掉中文
界面下 toast、原生通知标题、更新进度提示被 `translate()` 误翻成英文的老问题。）

## [1.26.1] - 2026-12-17

### Fixed
- 修复今日页和时钟页的倒计时最多滞后 5 分钟的问题。
- 补齐倒计时相关文案的英文翻译。

（详情：`tick()` 的刷新签名原来用 `Math.floor(nowMinutes/5)` 做桶，今日页 / 时钟页的
「还剩 N 分钟 / N 分钟后下课 / 下一节 · 08:00」最多滞后 5 分钟才重绘；现在把当前节剩余分钟
与下一节开始前分钟放进签名，按分钟重绘。i18n 补「N 分钟后 / N 小时后 / N 小时 M 分后」及其
「位置 / 时间」组合、` 后`、`下一节`、`今天已过 N%`、`今天还剩 N 节` 等模式，并修正
「N 天前备份过」的英文单复数。）

## [1.26.0] - 2026-12-16

### Added
- 图片导入后可选节次时间：图片作息、几套预设或沿用当前课表。
- 都不合适就自定义，逐节改开始 / 结束时间。

（详情：`domain.js` 新增 `SECTION_PRESETS`（默认 13 节 / 12 节含晚自习 / 10 节白天为主）；
图片识别结果预览显示「选择上课节次时间」选项（按图片识别 / 三个预设 / 沿用当前课表 / 自定义…），
默认选中图片识别出的作息（没有则沿用当前课表）；「自定义时间…」打开逐节开始/结束时间的选择
弹窗并校验；`confirm-image` 按所选方案写入新表；补英文词条与句式；UI 冒烟 +7 断言。
另修：图片 / CSV 结果区把整句放进单一文本节点，英文翻译不再被 `<b>` 拆碎。）

## [1.25.0] - 2026-12-16

### Added
- 设置里可发送测试通知，确认提醒能不能正常弹出。
- 弹窗补上无障碍语义，读屏可识别为对话框。

（详情：`SakuraBridge.testNotification()` 立即发一条测试通知（无权限先 toast 提示，
走同一通知渠道，文案双语）；提醒面板在原生环境显示「发送测试通知」按钮；
`overlayWrap` 增加 `role="dialog" aria-modal="true"`。）

## [1.24.3] - 2026-12-16

### Fixed
- 已下载的更新关掉弹窗后，仍可从设置里重新打开安装。
- 点设置里的版本状态可重新检查更新。

（详情：`closeModal` 对「已下载」（`phase='downloaded'` 且有 `apkPath`）的更新保留
`state.update`；设置里点「发现新版本 vX」时，若本地已有同版本已下载安装包就重新打开
更新弹窗（显示「安装更新」），否则才跳 Release 页；`checkVersion` 在已下载时沿用原状态
不再重建；版本状态在「检测中 / 已是最新 / 检测不可用」时也可点击重新检查；
UI 冒烟 +6 项断言。）

## [1.24.2] - 2026-12-16

### Fixed
- 补齐英文界面遗漏的文案：新建课表、AI 助手、今日页提示与操作反馈。
- 修复导出备份再导入后多出一个空 apiKey 字段的问题。

（细节：i18n 补了新建课表弹窗、AI 助手弹窗、今日页「今天收工 / 回看 / 未来 / 明天 N 节」、
版本检测、清空/删除/恢复等确认弹窗、导入导出与分享码 toast 等 50+ 条词条与 16 条句式；
`exportJSON()` 不再为没有 `apiKey` 的 `settings.ai` 凭空写入空字段，`normalize()` 也不再补；
新增 i18n 与导出往返回归测试 3 项。）

## [1.24.1] - 2026-12-16

### Fixed
- **更新弹窗「更新内容」一条被拆成多条**：updateModal 原来按换行逐行切分，Release 正文的分节
  标题、粗体标记和硬换行续行都会变成独立条目（每条各自一个圆点）。现在 updateNoteItems()
  只认列表项、续行并回同一条、去掉粗体 / 行内代码 / 链接语法，跳过标题、分隔线和引用行；
  旧版 Release 正文也兼容。
- **tools/release-notes.mjs 输出格式**：改为一条更新一行（去掉分节标题、硬换行续行和粗体
  标记），GitHub 页面和 App 更新弹窗都是「一条一个点」；已用它重写 v1.24.0 的 Release 说明。

## [1.24.0] - 2026-12-16

### Changed
- 更新包下载完成后**直接拉起系统安装器**；更新弹窗仍推进到「已下载」，保留
  「暂不更新 / 安装更新」两个按钮，随时可以再点。
- 缺少「安装未知应用」权限时，`installApk` 会跳到系统授权页并提示「回来再点一次安装」；
  从授权页返回后弹窗仍停在「已下载」，点「安装更新」即可继续，不会卡在「正在下载」。

## [1.23.0] - 2026-12-15

### Added
- **更新下载进度条**：`downloadUpdate` 读取 `Content-Length`，下载循环按「120ms 且百分比变化」
  节流回调 `onUpdateProgress(downloaded, total)`；更新弹窗在下「下载中」显示进度条、
  百分比和已下载 / 总大小（如 `27% · 313 KB / 1.1 MB`）；总大小未知（chunked）时显示
  不确定进度动画 + 已下载大小。进度事件只改进度条 DOM，不重建弹窗。
- `fmtSize()` 工具（B / KB / MB）。

## [1.22.4] - 2026-12-15

### Changed
- 更新公告列表更紧凑：条目间距 12px→8px、行高 1.65→1.6、圆点 7px→6px。
- `RELEASE_NOTES` 条目改为短句：一条只说一件事、尽量一行，一条对应一个圆点
  （写法约定写进 `CONTRIBUTING.md`）。1.22.3 的四条也顺带改写为短句。

## [1.22.3] - 2026-12-15

### Fixed
- **日历权限没有「永久拒绝」兜底**：在 Android 14 上拒绝一次后，点「Allow calendar」只会静默
  失败、没有提示。权限回调里改为检查 `shouldShowRequestPermissionRationale`，被拒且系统
  不再弹窗时直接打开应用信息页（`ACTION_APPLICATION_DETAILS_SETTINGS`）。通知权限同样从
  「请求前查 asked 标记」改为回调判定，对从旧版本升级、已拒绝过的用户也能一次命中。
- **天气不显示**：定位接口 `ipapi.co` 返回 403 且无 CORS 头（logcat 有
  `blocked by CORS policy`）。改用 `ipwho.is`（带 `Access-Control-Allow-Origin: *`）。
- **首次权限引导的「跳过」不生效**：`_permSkipped` 只存内存，每次冷启动都会再弹。现在
  持久化 `permGuideSkipped`，跳过一次后不再自动弹（设置页里仍可手动申请）。
- **手机端提示行被隐藏**：设置页「收起灰色说明」的规则把「通知未授权 / 原生桥未连接」
  提示行的正文也隐藏了；加 `keep-hint` 例外。
- **英文界面残留**：补齐原生面板整页、提醒面板说明、课程时间页说明、「约 2 KB」、天气名称
  （晴/多云/阴/雾/毛毛雨/雨/雪/阵雨/阵雪/雷暴）、「更新到 vX.Y.Z」、日历权限 toast、
  日历同步结果与失败信息，以及 Java 侧 Toast（保存/安装/下载/设置跳转）和通知按钮「详情」。

### Added
- 原生侧语言同步：JS 在启动和切换语言时调用 `AndroidSakura.setLang()`，Java 的 Toast、
  通知渠道名与通知按钮跟随界面语言（新增 `Lang.java`）。

## [1.22.2] - 2026-12-15

### Fixed
- 补全英文词条，英文环境下以下位置此前会残留中文：
  - 设置列表的提醒状态「已开启 / 已关闭」与「已连接」；
  - 提醒面板与首次权限引导的提示（「请在系统弹窗里允许一下」、授权回调的两条 toast）；
  - 「手机与系统」整页（原生状态、通知权限、系统日历、按钮与说明文字）。
  无功能变化。

## [1.22.1] - 2026-12-15

### Fixed
- **提醒面板把通知状态判断错了**：原先读的是 Web 的 `Notification.permission`，在 Android
  WebView 里这个值恒为 `denied`，所以 App 里永远显示「通知被拒绝」，跟系统里的真实授权状态
  无关。现在 App 内改为读原生 `status().notifications`，未授权时给出「申请通知权限」和
  「系统设置」两个入口；网页/PWA 仍走浏览器通知。
- **系统不再弹授权框时点了没反应**：Android 13+ 如果此前拒绝过两次，或在系统里关掉了通知
  总开关，`requestPermissions` 会静默失败、不再弹窗。原生侧现在记录 `notif_asked` 并配合
  `shouldShowRequestPermissionRationale`：判定系统不会再弹时直接跳到本应用的通知设置页。
- **点了没弹窗也没提示**：提醒面板在未授权时新增一行说明；如果是 WebView 环境但原生桥没连上
  （`SakuraNative.available` 为 false），明确提示「原生桥未连接」，不再静默失败。
- `status()` 增加 `sdk` 与 `asked` 字段，便于排查设备上的权限状态。

### Changed
- `askNotify` 在已授权时直接提示「通知已经开着」，不再重复请求权限。
- 补全「系统设置」「通知未授权」「已授权通知」「通知被拒绝」等英文词条。

## [1.22.0] - 2026-12-10

### Added
- **账号与同步（端到端加密）**：新增「设置 → 账号与同步」。客户端用密码经
  PBKDF2-SHA256(10 万次) 派生两把钥匙——`authKey` 只把 SHA-256 摘要发给服务端做比对，
  `encKey` 用来 AES-GCM 加密整套课表并永不上传。服务端（Cloudflare Worker + D1）
  只保存摘要与密文，即使数据库泄露也解不开任何人的课表。
- **恢复码**：注册时生成 20 位 Crockford 码，并用它把 `encKey` 包裹（keyWrap）后存在服务端。
  忘记密码时用恢复码解出 `encKey` → 解开备份 → 换新密码重新加密，数据不丢。
- **云端备份接口**：`GET/PUT /v1/backup`，整份密文 + 自增版本号；上传带 `baseRev`，
  被别的设备改过时返回 409，App 提示「另一台设备改过云端备份」，避免静默覆盖。
- **账号生命周期**：注册、登录、退出、注销（注销会同时删除云端备份与会话）。
- 新增 `server/`（Worker 源码、`wrangler.toml`、`schema.sql`）、`assets/js/sync-crypto.js`
  （密钥派生与加解密，纯函数）、`assets/js/sync.js`（网络与本地状态）、
  `tools/dev-sync-server.js`（本地联调，用 Node 内置 SQLite 模拟 D1）。
- 测试：新增 `tests/sync.test.js`（13 项）与 `tests/sync-server.test.js`（20 项，
  在 Node 里跑真实 Worker 代码）；总数 126 → **159**。

### Changed
- CI 的 Node 版本从 20 升到 22（20 已 EOL，且 Worker 端到端测试需要 `node:sqlite`）。
- `sw.js` 的缓存版本号改为跟随版本发布（此前停在 1.19.1，网页版升级后可能一直吃旧缓存），
  并把 `sync-crypto.js` / `sync.js` 加入预缓存清单。

### Notes
- 服务端默认部署在 `*.workers.dev`：国内部分网络可能访问不稳定，需要绑自定义域名才稳。
- 账号是可选的：不登录时行为与之前完全一致，仍然零账号、零云端。

## [1.21.2] - 2026-12-10

### Changed
- **连堂课只提醒一次**：同一门课如果被录成多段相邻节次（例如第 1、2、3 节各一条，
  导入或分段录入时常见），提醒会把它们合并成一个「课段」，只在第一节开始时提醒一次，
  `下课提醒` 也只在整段结束时响，课间不会误报。上午、下午分开的两段仍各自提醒。
- 新增 `D.mergeAdjacentSessions()`：按「同一天 + 同一门课 + 间隔 ≤ 45 分钟」合并，
  保留首节开始时间作为提醒锚点、末节结束时间作为下课锚点，不改变周视图与日历。
- 测试：domain 51 → 57，总数 120 → **126**。

## [1.21.1] - 2026-12-09

### Fixed
- **节数加太多时时间倒序**：`D.resizeSections()` 在当天排不下时会给新节一个早于上一节
  结束的开始时间。改为「排不下就停」，宁可少几节也不产生重叠；UI 提示「时间排不下，
  最多 N 节」。
- **减少节数后课程越界**：保存节次时把超出新节数的课程时段夹回有效范围（复用
  `upsertCourse` 的节次钳制），并提示夹了几门，避免所有越界课程堆在最后一节。
- **图片识别作息表覆盖不足**：模型返回的 `sections` 只覆盖到第 N 节、但课程排到更后面时，
  原先会把课程硬钳到 N 节导致时间全错。现在弃用该作息表、回退默认节次，并写入 warning。
- **图片识别默认周次**：未给 `weeks` 时改用当前学期周数（原先固定 18 周），学期 20 周时
  不再少 2 周。
- **英文界面残留中文**：补全「课程时间」页、节数/时间滚轮、图片识别卡片与相关提示的
  英文词典与句式；滚轮里的「节数 / 时 / 分」误加了 `data-no-i18n`，已去掉。
- **未保存草稿残留**：从设置列表重新进入「课程时间」时重建草稿，不再显示上次未保存的改动。

### Changed
- 节数滚轮范围从 5–20 放宽到 1–20，少于 5 节的课表不会被强行改成 5 节。
- 测试：domain 50 → 51，importer 14 → 16，总数 117 → **120**。

## [1.21.0] - 2026-12-09

### Added
- **课程时间设置（滚轮）**：设置 → 课程时间，用滚轮调整一天总节数（5–20）和每节的
  起止时、分。改动先存草稿，点「保存并应用」才写入；新增 `D.resizeSections()` 负责
  按上一节时长 + 10 分钟课间顺延、减少时截断。保存时对「时间倒序」做软校验并提示。
- **课程表图片识别**：导入页新增「识别课表图片」，支持 JPG / PNG。图片在本地压到长边
  ≤1600 后交给用户配置的视觉模型（OpenAI 兼容 `image_url`），返回课程名、教师、教室、
  星期、节次、周次与学期起止；识别结果先预览、「写入新课表」才落库。
- **导入自带作息时自动对齐**：图片识别或 PDF / Word / Excel 解析到节次时间表时，会把
  这套时间写入新卡表的 `sections`（`sectionsPreset = 0`），课程按节次编号与时间对应。
- `importer.js` 新增 `parseTimetableJson` / `normalizeSections` / `visionPrompt`；
  `ai.js` 新增 `recognizeImage()`，请求支持关闭 `response_format` 以兼容视觉模型。
- 测试：domain 46 → 50，importer 10 → 14，总数 109 → **117**。

### Changed
- 「学期与课表」里的节次编辑改为跳转「课程时间」页，不再逐行用时间输入框。
- 手机端设置页的 `.row-label span` 会被隐藏，课程时间行改用 `.sec-time` 显示起止时间。

## [1.20.1] - 2026-12-09

### Fixed
- **入场页语言闪烁**：此前 `#splash .title` 在 HTML 里写死「樱花课程表」，等 `i18n.setLang()`
  执行后才替换成当前语言，非简体环境会先看到一瞬简体中文。现在标题初始为空，由
  `index.html` 内的同步脚本在首帧前按「已保存设置 → 系统语言」判定并写入，简体 / 繁體 /
  English 一次到位；判定规则与 `i18n.js` 的 `currentLang()` 保持一致。
- **入场页文字排版**：标题补 `line-height`、`max-width`、`text-align` 与换行控制，按语言
  区分字距与字体——繁体 `.34em`、英文 `.12em` 且改用衬线英文字体，窄屏（≤380px）再降字号，
  确保不溢出、不与图标/分隔线重叠。
- `#splash` 增加 `data-lang`，`i18n.setLang()` 同步更新，语言切换时样式跟随。

### Added
- 入场页顶部白色渐变遮罩（`#splash::after`，纯白 → 透明，最高 300px），位于文字层之下、
  背景与花瓣之上，与白色状态栏衔接更自然。

## [1.20.0] - 2026-12-09

### Added
- 默认节次预设的版本迁移：修改默认节次时间后，已存在的课表会在下次启动时**自动
  跟随**新预设，不再只影响新建课表。每张课表新增 `sectionsPreset` 标记——来自默认
  预设的会随 `SECTIONS_REV` 升级，用户手动改过节次的（`sectionsPreset = 0`）永不
  被覆盖；老数据通过与历史预设表比对判断是否「从未自定义」。
- 覆盖 12 节 / 13 节（v1.19.0–1.19.1）/ 13 节（v1.19.2）三版历史预设的迁移判断。
- `tests/store.test.js` 新增 6 项迁移回归测试（总数 103 → 109）。

### Changed
- `docs/BUILDING.md` 增加规则：改 `DEFAULT_SECTIONS` 必须同步 `SECTIONS_REV` +1，
  并把旧表加入 `LEGACY_SECTION_PRESETS`。

## [1.19.3] - 2026-12-09

### Changed
- 第 6 节课调整为 14:30 开始（14:30–15:15，仍 45 分钟）；第 5 节 13:30–14:15、
  第 7–9 节与第 10 节 19:00 均不变，第 9 节仍 18:00 结束。

## [1.19.2] - 2026-12-09

### Changed
- 默认节次时间调整：下午第 5–9 节整体提前 30 分钟——第 5 节 13:30 开始、第 9 节
  18:00 结束，第 10 节 19:00 保持不变。每节仍为 45 分钟，沿用原课间结构
  （10/15/10/10 分钟）。

## [1.19.1] - 2026-12-09

### Fixed
- 应用内更新：下载完成后界面卡在「正在下载」无法继续安装。改为下载完成推进到
  「已下载」并显示「安装更新」按钮，无「安装未知应用」权限时跳系统权限页后仍可
  回来再点安装。

## [1.19.0] - 2026-12-09

### Changed
- 三语支持：新增繁體中文（`zh-TW`），语言可选「自动 / 简体 / 繁体 / English」；
  自动模式按系统语言判定（简中→简体、繁中→繁体、其余→英文）。繁体用内置简繁
  字表逐字转换，用户自己写的课程名/教室不动。
- 消除中英混杂：浏览器实测后补齐 80+ 条漏网界面文案（设置页、AI 面板、权限弹窗等），
  英文模式下未翻译词条归零。
- 软件名三语跟随：Android 桌面图标名按系统语言取 `values-en` / `values-zh-rTW` 资源；
  页面标题、启动页、保存到主屏幕的名字随所选语言切换（樱花课程表 / 櫻花課程表 / Sakura Schedule）。
- 品牌统一：Android 包名 `fun.tide.schedule` → `cn.sakura.schedule`、WebView 资源
  域名 `tide.local` → `sakura.local`、本地存储键 `tide.db.v1` → `sakura.db.v1`、
  分享码前缀 `TIDE1-` → `SAKURA1-`、备份 `app` 字段 → `sakura-schedule`、系统日历
  账户 `tide.schedule` → `sakura.schedule`。历史名 Tide / 潮汐课表仅在文档与历史
  记录中保留。
- 内部标识统一：JS 全局 `TideDomain/TideStore/TideI18n/TideAI/TideImport/TideNative/
  TideHolidays/TideUI/tideNative` → `Sakura*`、Android 桥 `AndroidTide` →
  `AndroidSakura`、`TideBridge` → `SakuraBridge`、事件名 `tide:*` → `sakura:*`、
  字体名 `Tide Script` → `Sakura Script`、浏览器通知 tag 等一并去 tide。
- AI Key 安全存储：不再写 `localStorage`/备份。新增 `SakuraSecret` 三端路由——Android
  用系统密钥库（Keystore AES/GCM，`SecretStore.java`）、Electron 用 `safeStorage`、
  网页用 `sessionStorage`；旧版明文 Key 启动时一次性迁移到安全存储并清除。
- 持久化与配额预警：新增 IndexedDB 为主存储（大容量、异步耐久），`localStorage` 保留
  作同步启动缓存与兜底，`sakura.db.rev` 版本号协调两者、启动时自动恢复较新副本；新增
  数据占用估算与分级预警（接近 5MB 上限时 toast 提示导出备份），设置→数据页显示占用。
- Electron 多平台 CI：CI 新增三平台桌面壳构建矩阵（Windows portable / macOS dmg+zip /
  Linux AppImage+deb），并发布到 Release；`package.json` 增加 `build:desktop:{win,mac,linux}`
  与 `mac`/`linux` 打包配置。
- 13 节默认课表：默认节次改为 13 节（08:00 起 22:20 止），节次时间可在
  「个人 → 学期与课表 → 节次时间」增删改；智能导入会读取课表文件内部写的节次时间
  （不足 5 节则回退默认）。
- 导入后周次修正：设置开学日期后立即刷新当前周，不再停留在第 1 周。
- 应用内更新：启动自动检测 GitHub 最新 Release，非最新弹更新框（含更新内容），
  取消一次后本次版本不再推荐；APK 内可直接下载并调起系统安装器（新增 `ApkProvider`
  + `file_paths.xml` + `REQUEST_INSTALL_PACKAGES`），网页版跳发布页。
- 日期滚轮：学期日期选择由下拉框改为上下滑动滚轮，滚到中间即选中、松手自动吸附；
  修复「月/日/年」标签英文翻译（此前「日」被周日缩写覆盖）。
- 通知权限：改为按通知实时授权状态决定是否弹引导框，修复覆盖升级后「问过一次」导致
  系统通知弹窗不再弹出的问题；「跳过」仅本次会话不再弹。
- 取消精确闹钟：统一用非精确调度，移除 `SCHEDULE_EXACT_ALARM` 权限与「精确闹钟」入口，
  权限引导只留通知一项（日历仍可在设置页手动授权）。
- PDF 课表导入重写：按坐标「按星期列」重建文本（`pdfToColumnText`），`parseCell` 按行识别
  课程名/教师/周次/教室，兼容「课程号-课程名[班号]」卡片式单元格；修复此前 PDF 逐字拆分
  导致课程号分割失败、解析出 0 门课的问题。
- 课程块淡化收窄：非本周课的淡化窗口由「任意未来周」收窄为「紧邻下周」，分散周次课表
  （每周都不一样/几乎不一样）不再堆满半透明块。

### Known issues (as of v1.19.1)
- AI hardening: request/response error tests and a desktop main-process request
  bridge are not done; the web build remains CORS-limited.
- Android: real-device testing is ongoing (the build is in daily use); release
  signing still pending — APK is debug-signed.
- iOS: icon pack only, no Xcode project / native app.
- Docs had drifted on version and test counts; see `BUILDING.md` §10 for the
  mandatory documentation-sync rule adopted afterwards.

## [1.18.4] - 2026-12-07

### Changed
- 移除时钟页入口（底部导航与功能开关），保留代码，可通过 `HIDDEN_FEATURES` 恢复。

## [1.18.3] - 2026-12-07

### Added
- 接入 vivo 原子岛（原子通知）superx 字段，课程提醒可在 vivo 原子岛显示（需应用上架并申请 vivo 原子通知白名单准入）。

## [1.18.2] - 2026-12-07

### Added
- 上课前 5 分钟触发「原子岛/灵动岛」式常驻顶部横幅提醒，持续到下课自动消失，点击「详情」打开应用。

## [1.18.1] - 2026-12-07

### Fixed
- 上课提醒改为系统级横幅通知（应用关闭、锁屏、其他应用上方均可见），点击「详情」打开本应用；移除原先仅在应用内可见的胶囊提醒。

## [1.18.0] - 2026-12-07

### Added
- 上课前 5 分钟触发「灵动岛」顶部胶囊提醒，点击打开对应课程详情。
- 系统提醒默认提前 20 分钟（锁屏与通知栏）。
### Changed
- 今日页日期布局优化：星期与周数上移、删除标题栏重复信息、天气与日期同行并放大图标与文字。

## [1.17.2] - 2026-12-07

### Changed
- 底栏图标整体下移；导入箭头动效位移加大；人物图标动画更自然、修复穿模。
- 按键震动开关与强度移至「功能」区域，与其他开关一致。
### Fixed
- 修复提醒权限申请时序与授权结果反馈：授权后自动同步闹钟，成功/拒绝有明确提示。

## [1.17.1] - 2026-12-07

### Changed
- 今日页重新排版：移除「我的课表」标题与「第一节/最后一节」，改为展示今日节日与实时天气（右上角天气图标 + 名称）。

## [1.17.0] - 2026-12-07

### Added
- 首次启动集中申请通知、日历等必要权限，逐项说明用途，已授权不重复弹。
- 底部五个图标新增点击动画（时钟指针转一圈、太阳射线逐根出现、人物头部下落回弹、导入双箭头渐显、日历荧光笔扫过）。
- 按键震动支持低 / 中 / 高三档强度。

## [1.16.3] - 2026-12-07

### Fixed
- 设置页开关/滑杆切换不再整页刷新，只更新对应设置项，避免闪烁与状态丢失。

## [1.16.2] - 2026-12-07

### Changed
- 「今日」列高亮更柔和，底部圆角与课程块一致。
### Fixed
- 修复滑动/箭头切周后顶部周数不更新、箭头动画残留的问题。

## [1.16.1] - 2026-12-07

### Changed
- 应用内品牌标志统一为樱花图标，替换旧的海浪 logo（与 App / PWA / iOS 图标一致）。

## [1.16.0] - 2026-12-07

### Added
- 版本更新公告：新版本首次进入弹出本次更新说明，风格贴近主题。
- 起始日设置：课表第一列可任选周一到周日，之后按顺序循环。

### Changed
- 周视图滑动 / 箭头 / 键盘切周不再整页重建，动画与内容连续、无闪烁。
- 「今日」列高亮调深、覆盖约 70% 高度范围、过渡更平滑。

## [1.15.0] - 2026-12-07

### Changed
- 重做课程表左右滑周动效：改用统一的 Pointer Events（触摸 + 鼠标都跟手拖动），加入速度阈值与弹性回弹，修正释放方向；全程同一套 DOM 连续动画、动画结束后才重建表格；首/末周有边界阻尼；支持 Esc 中断。

### Added
- 鼠标拖动滑周、Esc 取消拖动、快速轻扫（速度触发）切换。

## [1.14.2] - 2026-12-07

### Fixed
- 修复「调课」导致课程在本不属于它的周里被淡化显示（甚至出现在平时从不出现的时段）的问题：临时改时间的课现在按「本周课程」显示、不再淡化；仅单双周 / 隔周等非本周课程保持淡化。

## [1.14.1] - 2026-12-07

### Fixed
- 修复课程时段越界（如「第 11–13 节」超出课表节数）导致今日 / 时钟页把晚间课误判为「已结束」「没有课」的问题：节次现在会自动钳制到有效范围，取不到时间的课程也能正常显示。

## [1.14.0] - 2026-12-07

### Added
- 调休 / 法定节假日：内置 2026 官方放假安排；识别到节假日时周视图显示醒目横幅与「休」徽标，调休上班日标「班」，时钟页同步提示。
- Android 桌面小组件：展示今日课程 / 下一节 / 节假日，颜色跟随四种主题（暮砂 / 樱花 / 素雅 / 深色）。
- 防烧屏：时钟页每 60 秒微移几个像素，避免 OLED 烧屏。
- PWA / Electron 一键打包脚本（`npm run build:pwa` / `build:desktop`）。
- 节假日 / 调休数据测试（10 项）。

### Changed
- 「回到本周」按钮图标由准星改为弯箭头（回退标志）。

## [1.13.2] - 2026-12-07

### Fixed
- JSON 备份自动剥离 AI API Key，避免分享备份时泄露密钥。
- Android WebView 加固：外部 http/https 链接改由系统浏览器打开，其它 scheme 一律拦截；禁止页面自动弹窗、禁止混合内容。

### Added
- AI 助手逻辑测试（意图解析 / 动作解析 / apply / undo / 无 Key 判定）。
- `tools/release.mjs` 一键发布脚本（版本同步 → 检查/测试/构建 → 提交推送 → 等 CI → 下载 APK）。

## [1.13.1] - 2026-12-06

### Changed
- 启动加载界面停留时间增加约 0.3 秒；背景粉色整体调淡。
- 开局画面显示期间顶部状态栏改用白色（与背景匹配），进入主界面后恢复为主题色。

## [1.13.0] - 2026-12-06

### Added
- 启动加载界面：粉色渐变 + 图标 + 应用名 + 飘落花瓣，首屏渲染完成后淡出。

### Changed
- 主题「全白」改名「素雅」，预览图改为米白色调。
- 补齐「素雅」「深色」主题卡片的预览缩略图（之前是空白）。

## [1.12.2] - 2026-12-06

### Fixed
- 从课程块上左右滑动现在也能正常切换周次（之前被长按拖动的判断误拦截）。

## [1.12.1] - 2026-12-06

### Changed
- 课程表滑动：日期栏与左侧节次栏固定不动，只有课程块横向滑动（露出相邻周）。
- 每次进入应用（resume）或切回课表页时，自动定位到当前周。

## [1.12.0] - 2026-12-06

### Added
- 智能导入（PDF/Word/Excel）现在自动新建一张课表，以文件名命名，再写入课程。

### Fixed
- 按键震动默认关闭的迁移：旧数据里 haptics=true 会一次性重置为 false。

## [1.11.2] - 2026-12-06

### Changed
- 课程表翻页改为「表头固定、内容左右滑动」，滑动时能看到相邻周次的课程。
- 长按拖动课程块时不再触发左右切周。
- 课程表空格子点击新增时不再有颜色变化反馈。
- 个人页设置项按下时颜色反馈更明显（淡主题色）。
- 版本检测：文案改为「发现新版本」，点击可直接跳到下载页。

## [1.11.1] - 2026-12-06

### Changed
- 按键震动默认改为关闭，需在「个人 → 提醒」里手动打开。

### Docs
- 新增 `BUILDING.md` 构建守则（版本号规则、构建/发布、代码规范、禁止提交）。
- README 同步真机测试进度，并更新智能导入（直接写入 + 识别学期日期）的说明。

## [1.11.0] - 2026-12-06

### Added
- 顶栏「+」改为弹出菜单：新建课程 / 导入课程 两个入口。
- 学期日期选择里，结束日期改为选填（开关切换），开始日期必填。

### Changed
- 顶栏「+」图标改为与旁边图标按钮一致的颜色。

## [1.10.0] - 2026-12-06

### Added
- 全白（light）与深色（night）两个新主题，可在外观里切换。
- 智能导入自动识别学期开始/结束日期；识别失败时弹出滚轮日期选择器
  （月/日滚轮 + 年份预填可改）。

### Changed
- 顶栏「添加课程」按钮由实心主题色改为更淡的 soft 样式，与其它按钮协调。
- 非本周页「回到本周」按钮改为图标+文字，窄屏折叠为圆形图标，避免与
  「我的课表」按钮重叠。

### Fixed
- 首次启动语言默认跟随系统（lang 默认 auto，未手动设置前按系统语言）。

## [1.9.0] - 2026-12-06

### Added
- Data backup reminder card on the settings page (shows last backup time and
  a one-tap export).
- CI now publishes the built APK to a GitHub Release automatically (tagged
  with the version).

### Fixed
- Committed a fixed debug keystore so every build shares the same signature
  and can be installed over previous builds.

## [1.8.0] - 2026-12-06

### Added
- Swipe left/right on the timetable to switch weeks, with a slide transition
  (board follows the finger, snaps to the next/prev week past a threshold).
- Long-press a course block to drag it and change its day/period; drop onto a
  slot to move it (duration is preserved).

## [1.7.0] - 2026-12-06

### Added
- Version check on the settings page: shows the current version and detects
  whether a newer release exists on GitHub.
- Empty-schedule page now has an "导入课程表" button that jumps straight to
  the import page.

### Changed
- Icon sakura pink brightened from #E07A93 to #F5A8C0 (brighter, fresher).
- Empty-schedule primary button renamed to "创建第一个课程"; fixed the
  oversized plus icon.
- Imported courses are now assigned vivid, non-repeating colors at random
  (replaced the muted palette with a high-recognition one).
- Smart import writes directly into the schedule (no confirm step); removed
  several redundant toasts.
- Empty-schedule week view scrolls normally on mobile again.

## [1.6.2] - 2026-12-06

### Added
- "支持作者" card at the bottom of the settings ("个人") page with a friendly
  message and a GitHub Star CTA.
- Back-to-top floating button (responds to both page scroll and board scroll).

### Changed
- Launcher icon: adaptive foreground sakura 58.8% → 50% and legacy 75% → ~54%,
  so petals no longer touch the icon edges; adaptive foregrounds generated for
  all five densities (was xxxhdpi only).
- Branding: user-facing names (system calendar, download folder, notification
  hint, AI self-name, artifact names, icon titles) unified from 潮汐课表 to
  樱花课程表; APK filename `tide-schedule.apk` → `sakura-schedule.apk`.
- PWA: maskable icon switched from the legacy wave to the sakura.
- Build: `android/build.sh` is now cross-platform; CI builds a debug APK on
  every push.

### Fixed
- APK version no longer hardcoded to 1.0.0 (now uses the manifest version).

## [1.6.1] - 2026-12-06

### Removed
- Removed the built-in demo timetable. First launch now starts with an empty
  "我的课表" schedule, so imported timetables no longer collide with sample
  courses. The "恢复示例数据" setting and demo-only UI (tag, tip bar) are gone.

### Changed
- UI smoke test no longer depends on demo data; it seeds its own course.

## [1.6.0] - 2026-12-06

### Added
- Smart timetable import from PDF / Word / Excel: local file parsing via
  pdf.js, mammoth and SheetJS, plus a self-describing-text parser and an Excel
  grid parser. Results are previewed before being written into the schedule.
- Vendored parser libraries under `assets/js/vendor/` with license texts in
  `LICENSES/` and entries in `THIRD_PARTY_NOTICES.md`.
- `importer.js` module (`TideImport`) and a `smart` feature toggle.

### Changed
- Transfer page gained a "智能识别课程表" card with file picker and drag-and-drop.
- `package.json` now lists the three parser libraries as runtime dependencies;
  web assets are no longer dependency-free (vendored copies are committed).

## [1.5.3] - 2026-12-06

### Added
- Sakura theme and “樱花课程表” product branding.
- Per-schedule primary hue palette with follow ratio, course saturation and
  block fill controls.
- Embedded Latin day-label font (Parisienne subset, OFL-1.1).
- Experimental AI assistant: OpenAI-compatible endpoint, model/key settings,
  natural-language timetable edits, preview → confirm → apply, undo.
- Android `aiRequest` bridge that sends the request from Java to avoid CORS.
- PWA and iOS icon/splash assets; Electron desktop shell with a save-file
  preload bridge.
- Haptics setting; settings list/search pages.
- Current screenshots in `docs/screenshots/`.

### Changed
- Settings became a searchable list with detail pages rather than a single long
  panel.
- UI smoke test for one-off overrides now selects the occurrence's actual week
  instead of assuming week 11, so it no longer fails as the demo date moves.

### Known issues
- Branding is inconsistent across UI, package name and build output names.
- AI key is plaintext in `localStorage` and may appear in JSON backups.
- AI has no automated tests; desktop AI lacks a bridge.
- PWA/Electron/iOS packaging is not one-command reproducible.
- No real-device APK run.

## [1.1.0] - 2026-11-17

### Added
- Per-schedule appearance aligned with `TableConfig` / `ScheduleStyleConfig`:
  height, radius, opacity, text/header sizes, text/course/line colors, color
  composition, alignment, grid, dotted lines, show time/location/teacher/remark,
  room prefix, other-week opacity, detail time bar, bottom space, dark override.
- Per-schedule display ranges: weeks, sections, weekdays.
- 30+ feature switches; English UI and 12/24-hour display.
- End-of-class reminder, persistent notification, vibration, Android `head`
  text and notification extras.
- REA / apktool / JADX reverse-engineering notes and evidence.

### Changed
- Week grid clips to the configured section/day ranges and re-lays out lanes.
- Demo override test made independent of the calendar date.

## [1.0.0] - 2026-11-17

### Added
- Vanilla web timetable: week/today/clock, courses, sessions, weeks, conflicts,
  occurrence layout, CSV/ICS/JSON/share code import-export.
- Single-file HTML build.
- Android WebView shell: local asset server, exact alarms, high-priority
  notifications, local calendar sync, boot rescheduling, file chooser/export.
- Manual `aapt2 → javac → d8 → zip → zipalign → apksigner` build.
- One-off temporary overrides (`move`/`cancel`) keyed by session + date.
- Domain and browser smoke tests.

[Unreleased]: https://github.com/Matchalove666/sakura-schedule/compare/v1.61.0...HEAD
[1.56.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.56.2
[1.56.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.56.1
[1.56.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.56.0
[1.55.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.55.3
[1.55.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.55.2
[1.55.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.55.1
[1.55.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.55.0
[1.54.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.54.0
[1.53.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.53.0
[1.52.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.52.0
[1.51.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.51.0
[1.50.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.50.0
[1.49.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.49.0
[1.48.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.48.0
[1.47.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.47.2
[1.47.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.47.1
[1.47.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.47.0
[1.46.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.46.2
[1.46.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.46.1
[1.46.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.46.0
[1.45.9]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.9
[1.45.8]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.8
[1.45.7]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.7
[1.45.6]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.6
[1.45.5]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.5
[1.45.4]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.4
[1.45.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.3
[1.45.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.2
[1.45.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.1
[1.45.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.45.0
[1.44.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.44.1
[1.44.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.44.0
[1.43.6]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.43.6
[1.43.5]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.43.5
[1.43.4]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.43.4
[1.43.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.43.3
[1.43.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.43.2
[1.43.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.43.1
[1.43.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.43.0
[1.42.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.42.0
[1.41.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.41.1
[1.41.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.41.0
[1.40.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.40.0
[1.39.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.39.0
[1.38.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.38.0
[1.37.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.37.0
[1.36.7]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.7
[1.36.6]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.6
[1.36.5]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.5
[1.36.4]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.4
[1.36.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.3
[1.36.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.2
[1.36.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.1
[1.36.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.36.0
[1.35.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.35.3
[1.35.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.35.2
[1.35.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.35.1
[1.35.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.35.0
[1.34.4]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.34.4
[1.34.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.34.3
[1.34.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.34.2
[1.34.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.34.1
[1.34.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.34.0
[1.33.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.33.3
[1.33.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.33.2
[1.33.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.33.1
[1.33.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.33.0
[1.32.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.32.2
[1.32.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.32.1
[1.32.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.32.0
[1.31.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.31.0
[1.30.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.30.0
[1.29.4]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.29.4
[1.29.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.29.3
[1.29.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.29.2
[1.29.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.29.1
[1.29.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.29.0
[1.28.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.28.0
[1.27.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.27.0
[1.26.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.26.1
[1.26.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.26.0
[1.25.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.25.0
[1.24.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.24.3
[1.24.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.24.2
[1.24.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.24.1
[1.24.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.24.0
[1.23.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.23.0
[1.22.4]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.22.4
[1.22.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.22.3
[1.22.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.22.2
[1.22.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.22.1
[1.22.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.22.0
[1.21.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.21.2
[1.21.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.21.1
[1.21.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.21.0
[1.20.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.20.1
[1.20.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.20.0
[1.19.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.19.3
[1.19.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.19.2
[1.19.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.19.1
[1.19.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.19.0
[1.18.4]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.18.4
[1.18.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.18.3
[1.18.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.18.2
[1.18.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.18.1
[1.18.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.18.0
[1.17.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.17.2
[1.17.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.17.1
[1.17.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.17.0
[1.16.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.16.3
[1.16.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.16.2
[1.16.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.16.1
[1.16.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.16.0
[1.15.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.15.0
[1.14.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.14.2
[1.14.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.14.1
[1.14.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.14.0
[1.13.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.13.2
[1.13.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.13.1
[1.13.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.13.0
[1.12.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.12.2
[1.12.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.12.1
[1.12.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.12.0
[1.11.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.11.2
[1.11.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.11.1
[1.11.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.11.0
[1.10.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.10.0
[1.9.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.9.0
[1.8.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.8.0
[1.7.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.7.0
[1.6.2]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.6.2
[1.6.1]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.6.1
[1.6.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.6.0
[1.5.3]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.5.3
[1.1.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.1.0
[1.0.0]: https://github.com/Matchalove666/sakura-schedule/releases/tag/v1.0.0
