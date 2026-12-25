# 樱花课程表 · 架构说明

这份文档给「要继续改它的人」看：数据怎么流、周次怎么算、格子怎么排、为什么这么分层，以及如果要搬到 Android 该怎么映射。

---

## 1. 分层与依赖方向

```
ui.js ──▶ store.js ──▶ IndexedDB（主）+ localStorage（同步缓存/兜底）
  │            │
  └──────────▶ domain.js（纯函数，无 DOM、无存储）
```

- `domain.js`：只接受数据、返回数据。可以在 Node 里直接 `require` 测试（`tests/domain.test.js`）。
- `store.js`：唯一知道存储（IndexedDB + localStorage）的模块；负责规范化、迁移、示例数据、备份、配额估算。
- `ui.js`：字符串模板渲染 + 事件委托；不计算日期、不读写存储。v1.57.0 起按功能拆为核心 `ui.js`（状态/渲染/侧栏/顶栏/周视图/今日，导出 `SakuraUI` / `SakuraUIKit`）与 `ui-import.js`（导入导出/配置流程/课程时间滚轮/账号同步）、`ui-settings.js`（设置页/弹层/权限自检/版本检测与公告）、`ui-ai.js`、`ui-gestures.js`（事件/手势/拖动/临时调整）、`ui-actions.js`（动作分发/配置与同步动作/定时），子文件以 `Object.assign(K.UI, {...})` 挂回同一命名空间；更新公告的双语数据独立在 `release-notes.js`（`SakuraReleaseNotes`），不再靠 `i18n.js` 文本匹配。
- `main.js`：启动顺序、定时器（时钟/提醒）、Service Worker。

为什么不用框架：交付物要能双击打开、零依赖、离线可用。前端按功能拆成多个无构建步骤的脚本（`index.html` 顺序加载），字符串模板 + 事件委托足够；样式在 `tokens.css` / `day-font.css` 之外按章节拆为 8 个 CSS 文件（`base` → `views` → `components` → `timetable` → `profile` → `features` → `import` → `polish`，加载顺序即层叠顺序）。

---

## 2. 数据模型

```js
db = {
  version: 1,
  activeScheduleId: 'sch-...',
  schedules: [{
    id, name, startDate: 'YYYY-MM-DD', totalWeeks: 18, weekOverride: 0,
    sections: [{ no, start: '08:00', end: '08:45' }],   // 1..n
    sectionsPreset,        // >0 = 跟随该版默认预设（D.SECTIONS_REV）；0 = 用户自定义过，不自动覆盖
    style: {
      itemHeight, itemAlpha, itemTextSize, headerTextSize, radius,
      textColor, courseTextColor, strokeColor,
      courseTextCompose, strokeCompose,
      showTime, showLocation, showTeacher, showRemark, showTimeBar,
      centerH, centerV, showGrid, dotted,
      showOtherWeek, otherWeekAlpha, showRoomPrefix,
      background, darkCover, blankArea,
      weekFrom, weekTo, sectionFrom, sectionTo, dayFrom, dayTo
    },
    isDemo?: true,
    createdAt, updatedAt
  }],
  courses: [{
    id, scheduleId, name, teacher, location, color, note,
    sessions: [{
      id, day: 1..7, start: 1..n, end: 1..n,
      weeks: [1, 2, 3, ...],                            // 已展开的整数数组
      location, teacher
    }]
  }],
  overrides: [{
    id, scheduleId, courseId, sessionId,
    date: 'YYYY-MM-DD',                                 // 只影响这一天
    kind: 'move' | 'cancel',
    start: '19:00', end: '20:40', location, note
  }],
  settings: {
    theme: 'mist|tide|dusk|night',
    lang: 'auto|zh|en', timeFormat: '24|12',
    reminder: false, leadMinutes: 10,
    endReminder: false, endLeadMinutes: 0,
    notifyPersistent: false, notifyVibrate: true,
    features: { today: true, clock: true, tempOverride: true, /* ...30+ */ },
    rowHeight: 92, showWeekend: true, dimOtherWeeks: true, // 旧字段，仅迁移
    onboarded?: true
  }
}
```

对应规格书 5.4 的 DDL：

| 规格书表 | 这里 |
|---|---|
| `schedule` | `schedules[]` |
| `course` | `courses[]` |
| `course_detail` | `course.sessions[]` |
| `time_section` | `schedule.sections[]` |
| `manual_event` | 未实现（明确不做） |
| —— | `overrides[]`：某个具体日期的临时调整（规格书没有，新增） |
| —— | `schedule.style`：每张课表的外观 + 显示范围（对齐原 APK `TableConfig`） |
| —— | `settings.features`：30 多项功能开关；`lang` / `timeFormat` 全局 |

`weeks` 在存储里始终是**展开后的整数数组**，文本表达式只在导入/编辑时出现。这样渲染和冲突判断都不需要反复解析字符串。

---

## 3. 领域算法

### 3.1 学期与周次

- 第 1 周从「开学日期所在周的周一」开始；开学日期填了周三也不会错位。
- `weekOf(date) = floor((mondayOf(date) − mondayOf(start)) / 7) + 1`。
- 界面上 `clamp(1..totalWeeks)`；早于开学显示第 1 周，晚于学期末尾显示最后一周。
- 周视图日期：`weekDates(week)` 返回该周一到周日的 7 个 `Date`。

### 3.2 周次表达式

支持：`1-16`、`1~16`、`1-16单`、`1-16,单周`、`2-8（双）`、`1,3,5,12`、`全学期`、`第1-16周`。

解析规则：

1. 去掉 `第 / 周 / 空白 / 各种括号`。
2. 按 `,，、;；/` 分段。
3. 只有奇偶限定、没有数字的段（如 `单周`）作为**整句的全局奇偶**。
4. 每段支持 `a-b` 范围与单个数字；奇偶过滤在展开时进行。
5. 最后去重、升序、裁剪到 `1..max`。

反向：`summarizeWeeks()` 输出「1–16 周」「1–15 周 · 单周」「1、2、4、7 周」。

### 3.3 冲突

两段课冲突的充要条件：

```
同一天 && 节次区间相交 && 周次集合相交
```

`a.start <= b.end && b.start <= a.end` 且 `weeks` 有交集。复杂度 O(n²)，几十门课无压力。

周视图顶部的「X 门冲突」只统计**当前周**的冲突：先把课程裁剪到本周，再跑一遍。

### 3.4 格子与车道

同一格里可能有两门课重叠。做法：

1. 按天分组，按 `start` 排序。
2. 用「区间分割」把互相重叠的块聚成簇；簇内贪心分配车道：一块能放进某条车道的条件是该车道最后一块的 `end < 当前.start`（注意是严格小于，因为节次是闭区间）。
3. 每块记录 `lane / lanes`，渲染时：

```css
left: calc(var(--lane) * 100% / var(--lanes) + 3px);
width: calc(100% / var(--lanes) - 6px);
```

4. 明确单双周的非本周块仍然参与车道计算（`includeAll: true`），否则打开「淡化显示单双周课程」时会突然挤在一起；普通周次课程非本周不参与渲染。

### 3.5 今日状态

`nowState(courses, sections, sem, now)` 返回五种状态之一：

| kind | 含义 | 用途 |
|---|---|---|
| `class` | 正在上 | 今日卡片进度条、时钟环 |
| `before` | 今天还有课，下一节在几点 | 倒计时 |
| `done` | 今天所有课已结束 | 「今天收工」 |
| `empty` | 工作日但没课 | 空状态 |
| `weekend` | 周末且没课 | 空状态 |

节次时间是「第 n 节的开始/结束」，一门跨节的课取首节开始、末节结束。

### 3.6 实时时间线

今天的列里有一条细线，位置按「节次序号 + 节内比例」映射：

- 在某节内：`(i + (now - start) / (end - start)) / n`
- 在课间：`(i + 1) / n`
- 全天之外：0 或 1

不用分钟数除以全天，否则课间的空白会把线推歪。

### 3.7 「某一天的发生」与临时调整

`session` 描述的是「哪几周、星期几、第几节」，还不是某一天的具体课。所有视图、闹钟、日历都先经过一层 **occurrence**：

```js
weekOccurrences(sem, courses, week, overrides, { includeAll })
// → { list: [occurrence...], cancelled: [...], dates }
```

一个 occurrence 包含：

```js
{
  course, session, date, dateStr, day,
  start: '19:00', end: '20:40',      // 可能是 override 改过的时间
  startMin, endMin,
  posStart, posEnd,                  // 节次坐标（0 = 第 1 节开始，n = 最后一节结束）
  location, teacher,
  moved: true, override                  // 是否本次临时改过
}
```

**临时调整的查找**：`overrides` 以 `sessionId + date` 为键。

- `kind: 'move'` → 用 override 的 `start / end / location`；`posStart/posEnd` 由 `timeToPos()` 把钟表时间映射成浮点节次坐标，所以 19:10–20:20 这种「不对齐节次」的时间也能画在格子上。
- `kind: 'cancel'` → 当天从 `list` 移入 `cancelled`；周视图顶部列一条「本次取消」。
- 没有 override → 用 session 的节次与 `section` 时间表。

`timeToPos(sections, minutes)`：

- 在某节内：`i + (minutes - start) / (end - start)`
- 课间：`i + 1`
- 全天之外：0 / n

车道布局 `layoutOccurrences` 用 `posStart/posEnd` 做区间分割；冲突检测 `occurrenceConflicts` 也用它，所以临时改时间造成的冲突会被发现。

**下游统一消费 occurrence**：

- 周视图 / 今日 / 时钟 / 侧栏；
- `native.js` 的 `alarmList()`（未来 60 天，最多 200 条）；
- `calendarList()`（未来 8 周）。

因此「界面上改了、提醒没改」这种不一致不会发生。

**显示范围**（`schedule.style`）：

- `weekFrom/weekTo`：翻周、选择器、`state.week` 都被限制在这一段；当前周不在范围内时不画今天。
- `sectionFrom/sectionTo`：只渲染这一段节次；块坐标减掉 `sectionFrom-1`，超出范围的块被裁掉，裁完重新做车道布局；当前时间线按「全局比例 → 可见段比例」换算。
- `dayFrom/dayTo`：列只渲染这一段星期；周末是否出现由范围决定，不再单独存 `showSat/showSun`。
- 范围只影响显示，不删课程、不改提醒；放宽范围就回来。

**每张课表的外观**：

- 渲染时把 `style` 写成 `.board` 上的 CSS 变量（`--row-h`、`--block-radius`、`--block-alpha`、`--block-text`、`--head-text`、`--other-alpha`、`--line-col`、`--grid-ink`、`--board-bg`）。
- 块级再写 `--block-ink` / `--stroke`（颜色叠加、课程色描边）。
- 深色主题且 `darkCover` 为真时，忽略自定义颜色，保证夜间可读。

---

## 4. 渲染与交互

- 整个应用是「状态 → HTML 字符串 → `innerHTML`」。重渲染前记录 `scrollY`，之后恢复。
- 所有交互走 `data-act` 事件委托，避免给成百上千个格子单独绑事件。
- 表单用「草稿对象」`state.draft`：输入时只更新草稿，不重渲染（否则丢焦点）；结构变化（加/删时间段）才重渲染弹层。
- 周次开关直接改草稿并切换按钮 class，不重渲染。
- 弹层两类：居中的 `modal` 与底部卡片弹层（`overlay.is-sheet` + `.detail-sheet`，课程详情用，内容贴合不占满全屏）；Esc / 点遮罩关闭。
- 设置页分 8 个分区（学期 / 外观 / 范围 / 提醒 / 功能 / 语言 / 数据 / 手机），`state.settingsTab` 记住当前分区；外观与范围直接改当前课表的 `style`。
- 功能开关在 `settings.features`，渲染前用 `feat(key)` 判断；导航、顶栏、侧栏、格子、统计、导入导出卡片都会按开关隐藏，数据不删。
- 简中 / 繁中 / English 切换是「先渲染中文，再后处理」：`i18n.js` 遍历文本节点与 `placeholder/title/aria-label`，用词典 + 句式替换（繁体由内置简繁字表逐字转换）；课程名、教室、备注这些用户内容带 `data-no-i18n`，不翻译。
- 12 小时制在 `applyI18n` 的文本节点阶段做，输入框仍存 24 小时；中英两种语言都生效。
- 键盘：`← →` 翻周、`T` 回本周、`Ctrl/⌘+K` 搜索、`Esc` 关弹层；`keyboard` 关闭后全部失效。

---

## 5. 存储与迁移

- 主存储 IndexedDB（`sakura-schedule` / `kv`，大容量、异步耐久）；localStorage 单键 `sakura.db.v1` 作为同步启动缓存与兜底；另存 `sakura.db.rev` 版本号用于两者协调恢复。整体 JSON。
- `normalize()` 在每次 `init()` 时跑一遍：补默认设置、裁剪周数、重排节次编号、修正非法星期/节次、保证至少一张课表；并按 `sectionsPreset` 迁移默认节次（见下）。
- **节次预设迁移**：`migrateSections()` 判断每张课表的节次是否仍等于某一版默认预设（`LEGACY_SECTION_PRESETS`），
  是则替换为当前 `DEFAULT_SECTIONS` 并把 `sectionsPreset` 升到 `SECTIONS_REV`；`sectionsPreset = 0` 表示用户
  手动改过，永不覆盖。老数据没有该字段，靠与历史预设表比对推断；对不上就按自定义处理（保守）。
- 版本升级时在 `normalize()` 里按 `version` 分支即可；所有读取都经过它，旧备份也能进。
- 写入失败（配额/隐私模式）只 `console.warn`，不阻塞 UI。

---

## 6. 导入 / 导出

| 格式 | 读 | 写 | 备注 |
|---|---|---|---|
| CSV | ✅ | ✅ | 表头映射、引号转义、同课合并 |
| JSON 备份 | ✅ 覆盖 | ✅ | 含全部课表与设置 |
| ICS | ❌ | ✅ | 每个周次一个 VEVENT，浮点时间 |
| 分享码 | ✅ | ✅ | `SAKURA1-` + base64url(JSON) |
| HTML / Excel / 教务抓取 | ❌ | ❌ | 二期 |

CSV 解析是手写状态机（支持双引号转义与字段内逗号），因为一个正则很难正确处理跨行引号。

**导入后配置流程（v1.42.0）**：所有导入方式（教务系统、智能识别、图片、CSV、分享码）都走 `S.createSchedule` 新建课表，不写入当前课表；导入完成后调用 `UI.startImportFlow()` 进入配置流程（`state.importFlow` + `import-flow` 弹层）：`basic`（命名 / 周数 / 入口跳设置 → 学期页）→ `time`（智能调整 / 精细调整，共用 `state.secDraft` 草稿）→ `precise`（逐节确认）。智能调整的节次由 `D.smartSections()` 纯函数算出；导入结果自带作息时 `hasOwnTime=true`，跳过 `time` 直接进入 `precise`。JSON 备份仍走整份覆盖恢复（不是导入课表）。详见 10.11。

---

## 7. 测试

`npm test` 分 14 个套件（测试数量随每次提交变化，文档不写死，以实际运行输出为准）：

- `tests/domain.test.js`：覆盖周次表达式、开学对齐、冲突、车道、今日状态、**临时调整/节次坐标**、CSV 往返、分享码、ICS 转义、**XLS 导出与转义**、**智能调整节次（`smartSections`：时长/课间/三板块、20 节上限、非法输入）**、**非本周淡化仅限明确单双周（`isOddEvenWeeks`）**、**调课/停课后的今日状态与 ICS 导出**、**`stoppedFrom` 从指定周起停课（周视图虚化、提醒排除）**。
- `tests/ai.test.js`：JSON/意图/动作解析、apply/undo、无 Key 判定、**网络错误/超时/重试/错误分类**、三端请求路由（网页 fetch / Android 桥 / 桌面桥）。
- `tests/holidays.test.js`：节假日与调休识别。
- `tests/store.test.js`：IndexedDB/localStorage 协调恢复、配额失败兜底、**节次预设迁移**（12/13 节历史表、自定义保护、reset 回归）、**主题设置（night 保持、非法主题回落）**、**`shiftCourse` 同步平移 `stoppedFrom`**、**`exam`/`tasks`/`attendance`/`autoMuteInClass` 往返归一化**、**`duplicateCourse` 隔离复制**与**备忘按课表隔离（`scheduleId` 写入 / 切换课表过滤 / 旧数据迁移 / 删课表清理）**。
- `tests/importer.test.js`：自描述文本、网格表、13 节识别、PDF 坐标网格重建、按列重建文本、图片识别 JSON 解析、文件类型识别、横向周课表解析、**跨端离线 OCR 版面与视觉卡片解析（`parseOcrTimetable` / `detectOcrCells`：星期表头 / 单字·繁体·英文表头 / 缺列等距拟合 / 彩色课程卡片连通域防腰斩 / 跨列同行粘连 `els` 拆分 / 左侧竖排作息时间 / 中文连节 / 同行混排地点·教师 / 桌面端词距拼接）**、**PDF 全角括号与单双周、Word HTML 表格展开、Excel 一格多课/单教师/单双周、GB18030 解码回退**、**WakeUp `.wakeup_schedule`、`.ics` 日历与主流课表软件 JSON 统一导入（`parseThirdPartySchedule`）**。
- `tests/edu.test.js`：强智/新正方/CAS 服务大厅教务解析、字段别名容错、周次位图、多响应编排与登录失效判断、**新版强智展示态与隐藏明细合并（老师/地点）**、**服务大厅 FullCalendar 课表页解析（lay-tips 明细 / 轮换场地 / 逐节作息反推 / `<div class="fc-event">`）**、**表格 `rowspan`/`colspan` 展开与「实验」课程名防误判**、**URP/树维字段、视觉坐标定位、AISchedule 兼容层与本地脱敏样本**、**拾光开源脚本兼容层（`parseShiguangResult` / `fetchShiguangAdapterScript`）**。
- `tests/schools.test.js`：学校目录按校名/省份/拼音首字母查询、教务地址回填与**云端规则热更新（`applyRemoteRules`）**。
- `tests/i18n.test.js`：简中/繁中/英文词条、动态文案与系统语言检测、导出格式文案、**导入配置流程与主题进入页文案**、**测试上课提醒与精确闹钟 / 锁屏 / 闹钟排程诊断文案**、**课程块虚化策略文案**、**教务导入地点与节次文案**、**服务大厅课表页导入文案**、**版本检测提示与公告文案**、**离线图片识别（安卓 OCR）提示与公告文案**、**版本检测缓存提示与 1.45.8 公告英文**、**1.46.0 公告英文**、**1.46.1 更新下载与公告英文**、**1.46.2 教务与文件导入公告英文**、**1.47.0 导入体验升级文案与公告英文**、**1.47.1 通知优化与合并卡片公告英文**、**1.47.2 编辑课程与此后停课文案和公告英文**、**1.48.0 导入重构与 2 步向导文案和公告英文**、**1.49.0 UI 精修与壁纸导出公告英文**、**1.50.0 后台下载与教务强化公告英文**、**1.51.0 小组件/考试/作业/考勤/自动静音/双人空课公告英文**、**1.52.0 触感与动态反馈公告英文**、**1.53.0 高校教务直连库扩充公告英文**、**1.54.0 开源高校专属抓取脚本兼容公告英文**、**1.55.0 底栏回调与主流课表导入公告英文**、**1.55.1 课程块拖动体验优化公告英文**、**`RELEASE_NOTES` 双语结构化校验（`release-notes.js` 每条 `zh` / `en` items 等长、英文不含中文、最新条目版本与 `APP_VERSION` 一致）**。
- `tests/sync.test.js`：密钥派生确定性、AES-GCM 往返、AAD 与换密码后解不开、恢复码格式与容错、keyWrap 往返。
- `tests/sync-server.test.js`：在 Node 里跑真实 Worker（D1 用内置 SQLite 模拟）：注册/登录/取盐防枚举/上传/冲突/下载/恢复码重设/注销。
- `tests/secret.test.js`：Web(sessionStorage)/Android(Keystore) 后端路由。
- `tests/native.test.js`：在 Node 里模拟 `AndroidSakura` 桥，验证「测试上课提醒」临时闹钟（5 秒后到点、标题「测试课程」、`lead 0`、不写课表 / 不改设置、关闭提醒也能排上、过期后不再进入闹钟列表）、精确闹钟桥（`status().exact`、`openExactAlarmSettings`）、后台运行桥（`status().alarms` / `batteryFree`、`requestIgnoreBattery`、`openAppSettings`）、离线 OCR 桥（`ocrAvailable`、`ocrImage` 回传文字行、错误 reject、忽略未知 id / 坏 JSON、无桥拒绝）、**应用内更新多源下载桥（`downloadUpdateMulti` / 旧桥回退 / 取消 / 进度透传 `speed` 与 `source`）**、**防重复 5 分钟提醒 / 早报连堂合并**以及**上课自动静音 `|mute_on`/`|mute_off`（含独立开启）与考前 60 分钟提醒闹钟**。
- `tests/context.test.js`：本地情境感知预埋引擎——默认开关全关不擅自运行、剪贴板识别（分享码 / 教务网址）、通知解析（停课 / 调课 / 换教室 / 考试提示）与关闭状态下剪贴板检查恒返回 null。
- `tests/ui-smoke.js`：在真实 Edge 里跑：空格子预填、保存/编辑/调课/删除、周次边界、新建课表并复制、主题切换、坏 CSV 不写入、JSON 往返、分享码解码、**临时取消/恢复单次课**、**自定义星期/节次范围**、**功能开关回落**、**中英切换**、**12 小时制**、**导入新建课表与配置流程（命名 / 周数 / 学期入口往返 / 智能调整 / 精细调整同步 / 精确调整逐节确认 / 自带时间跳过）**、**四套主题进入加载页**、**测试上课提醒按钮与 5 秒提醒格式**、**精确闹钟强制引导（缺权限不可关闭 / 一键开启跳系统设置 / 返回自动放行 / 未允许时测试提醒被拦截）**、**锁屏通知强制引导（缺它不可关闭 / 跳系统通知管理 / 返回记为已完成自动放行 / 提醒页状态与复查）**、**课程详情底部卡片弹层（非全屏 / 信息与全部操作保留 / 图标按钮可读标签 / 可关闭）**、**闹钟排程诊断与后台运行引导（条数 + 下一条 / 空状态 / 重新同步 / 忽略电池优化与应用设置入口）**、**全屏提醒测试（网页覆盖层 + 关闭入口 / 原生全屏通知权限状态与去开启）**、**智能调整大课间自动推断（去开关 + 预览提示 + 确认）**、**课表列表删除（确认 / 取消）**、**开学日期开始上课那天说明**、**课程块虚化仅限单双周（单周课在双周淡化 / 普通周次正常显示 / 已结束不残留 / 外观页开关文案）**、**服务大厅 FullCalendar 课表页导入（课表与地点 / 反推作息默认采用 / 写入新课表与地点）**、**版本检测（所有源并行竞速 / npmmirror 与 jsDelivr 数据接口 / GitHub 完整数据优先 / 缓存回退 / 失败原因细分）**、**安卓离线图片识别（未配置 AI 走本机 OCR 并写入预览 / 卡片提示 / 其他平台引导含研发中说明 / 已配置 AI 仍优先 AI）**、**关闭动态反馈删除待办不建粒子画布 / 开启动态反馈仍生成粒子画布 / 英文界面更新公告显示内置英文条目**。CI 中在 windows-latest 的无头 Edge 上跑（`npm run test:ui`）。
- `tests/mock-bridge.js` + `tools/cdp.mjs`：在桌面浏览器里模拟 `AndroidSakura`，验证启动时自动排 60 天闹钟、日历参数、权限跳转。
- `tools/cdp.mjs`：无头浏览器 + CDP，支持表达式、截图、裁剪缩放、控制台异常收集。截图验收就是用它出的。
  自动查找 Edge / Chrome（可用 `SAKURA_BROWSER` 指定可执行文件）；求值抛错时非零退出。
- `tools/ui-test.mjs`：UI 冒烟统一入口（跨平台）：起 `serve.js` → 调 `cdp.mjs` 跑 `tests/ui-smoke.js` → 打印通过/失败数并设置退出码。
- `tools/android-test.mjs`（`npm run test:android`）：安卓原生纯逻辑测试运行器，自动查找 JDK（`JAVA_HOME` → `.android-build/jdk` → `PATH` → Linux `/usr/lib/jvm`），用 `javac -encoding UTF-8` 编译 `NativeLogic.java` + `NativeLogicTest.java`（纯 `main` + 自写断言，不依赖 Android 框架 / Gradle / JUnit）并运行，失败非零退出；CI 的 `build-android` job 在 JDK 17 之后执行。

文档不写死测试数量；版本号一致性与残留的硬编码计数由 `tools/check-docs.mjs` 在 CI 校验（见 `BUILDING.md` §10）。

```bash
npm test
npm run test:ui
npm run test:android
INJECT_FILE=tests/mock-bridge.js node tools/cdp.mjs "window.__nativeCalls"
```

---

## 8. Android 壳（已交付）

这不是 Compose 原生移植，而是一个极薄的 Java 壳 + WebView。

原因很实际：页面已经完成，而 WebView 壳能在一台没有 Android Studio 的机器上构建出来；壳负责网页做不到的事——闹钟调度（精确到点，无权限时自动降级非精确）、高优先级通知、系统日历、文件导入导出、AI 请求转发、应用内更新、AI Key 密钥库存储。整套 Java 代码 11 个类（约 1300 行），没有 Gradle 依赖；离线 OCR 的 ML Kit AAR 由 `build.sh` 按 `android/mlkit-deps.txt` 直接下载，只取 `classes.jar` / `assets` / `jni`（含少量 androidx 传递类），不做资源与清单合并。其中 `NativeLogic` 是不依赖 Android 的纯 JDK 逻辑，可直接在桌面用 `NativeLogicTest` 单测（`npm run test:android`）。

### 8.1 结构

| 文件 | 职责 |
|---|---|
| `MainActivity` | WebView、本地资源服务器、文件选择器、状态栏 |
| `SakuraBridge` | `@JavascriptInterface`：状态/权限/闹钟/日历/保存文件 |
| `AlarmScheduler` | 取消上一批、排新一批、开机恢复 |
| `ReminderReceiver` | 到点发通知 |
| `BootReceiver` | `BOOT_COMPLETED` / `MY_PACKAGE_REPLACED` 重排 |
| `CalendarSync` | 建本地日历、删旧事件、写新事件 + 10 分钟提醒 |
| `Notifications` | 高优先级通知渠道 |
| `NativeLogic` | 纯 JDK 逻辑：Content-Range 总长度解析、ZIP 魔数校验、导出文件名清洗、闹钟 requestCode；由 `SakuraBridge` / `AlarmScheduler` 委托调用，桌面侧 `NativeLogicTest` 直接编译运行 |

### 8.2 本地资源服务器

不直接用 `file://`（localStorage 的 origin 不稳定），而是：

```java
webView.loadUrl("https://sakura.local/index.html");
// WebViewClient.shouldInterceptRequest:
//   host == sakura.local → getAssets().open("www" + path) → WebResourceResponse
```

这样 `localStorage` 有稳定的 `https://sakura.local` origin，页面里所有相对路径都照常工作，也不需要外网。

### 8.3 线程规则（踩过就会崩）

- JS 桥方法运行在 WebView 的私有线程：
  - `requestPermissions`、`startActivity` 必须 `activity.runOnUiThread(...)`；
  - `webView.evaluateJavascript` 必须 `webView.post(...)`；
  - `Toast` 必须回主线程。
- 闹钟与 SharedPreferences 是线程安全的，可以直接在桥线程调用。
- 日历写入放到后台 Thread，完成后 `web.post` 回 JS。
- 文件导出同样后台线程，Toast 回主线程。

### 8.4 闹钟数据

JS 每次保存课表都会生成未来 60 天的 `occurrence`，映射成：

```json
{ "id": "ses-...|2026-11-19", "at": 1794913200000, "lead": 10,
  "head": "还有 10 分钟上课",
  "title": "数据结构", "body": "19:00 · 机房 B-203 · 临时调整",
  "location": "机房 B-203", "vibrate": true, "persistent": false }
```

- 开启下课提醒时，同一节课再多一条 `id|end`：`at = 下课时间 + endLead*60000`，`lead: 0`，`head: 下课了`。
- Java 侧：
  - `trigger = at - lead * 60000`；
  - 有精确闹钟权限（Android 12+ 需在系统设置允许「闹钟和提醒」；低版本恒为允许）时用 `setExactAndAllowWhileIdle` 精确到点；
  - 没有权限时降级为 `setAndAllowWhileIdle`（非精确，可能晚几分钟，但不需要权限、能响）；
    **不要用 `setAlarmClock` 兜底**：Android 14 起它同样需要 `SCHEDULE_EXACT_ALARM`，无权限会抛 `SecurityException`（v1.43.1 修复的就是这个问题）；
  - 上一批按 `id` 取消，新的 JSON 写进 SharedPreferences；`sync()` 逐条 try/catch，单条失败不影响其余闹钟；
  - 开机 / 包更新后从 SharedPreferences 重排（已经过去的跳过）。

固定 request code 用 `id.hashCode()`；`PendingIntent` 匹配忽略 extras，所以取消可以只带 component。

### 8.5 通知

- 渠道 `tide_class`，`IMPORTANCE_HIGH`，震动、锁屏可见；
- Android 13+ 先检查 `POST_NOTIFICATIONS`；
- `Notification.CATEGORY_ALARM`、`PRIORITY_MAX`、`BigTextStyle`；
- `head` 由 JS 按当前语言生成（中文 / English），Java 只做兜底；
- `persistent` → `setOngoing(true)` + `setAutoCancel(false)`；`vibrate` → `setVibrate`（Android 8 以下还会设默认铃声/震动）；
- 点击回到 `MainActivity`。

### 8.6 日历

- 首次同步时找 `ACCOUNT_TYPE_LOCAL` + `NAME=樱花课程表` 的本地日历；没有就建一个，颜色 `#1D6573`；
- 建不出来时退回主日历，并给每条事件加 `[sakura]` 前缀；
- 同步前删除自己生成的事件：自有日历按 `CALENDAR_ID` 删；退回主日历时按 `DESCRIPTION LIKE '[sakura]%'` 删；
- 每条事件 `HAS_ALARM=1`，并插入 `Reminders` 10 分钟提醒；
- **单向**：只写不读，不碰用户原有日程。

### 8.7 文件

- 导出：`saveFile(name, mime, text)`
  - Android 10+：`MediaStore.Downloads` 写入 `下载/樱花课程表/`；
  - 24–28：App 专属外部下载目录。
- 导入：`WebChromeClient.onShowFileChooser` + `onActivityResult`，让 `<input type=file>` 能打开系统文件选择器。

### 8.8 无 Gradle 构建

```
aapt2 compile --dir res -o res.zip
aapt2 link --manifest ... --java gen ... res.zip
zip -r app-unsigned.apk assets          # 关键：用 zip 加 assets，保证正斜杠
javac --release 11 -classpath android.jar ...
d8 --lib android.jar --min-api 24 --output dex ...
zip -j app.apk classes.dex
zipalign -f 4
apksigner sign --ks debug.keystore
```

一个坑：Windows 上 `aapt2 link -A assets` 会把资源路径写成反斜杠（`assets/www\index.html`），Android AssetManager 只认正斜杠。所以 assets 用 `zip` 单独加，构建脚本里有一步 `zip -q -r ../app-unsigned.apk assets`。

### 8.9 如果以后要原生化

| 现在 | 原生方案 |
|---|---|
| `domain.js` | 纯 Kotlin 工具（WeekMath / WeekParser / Occurrence） |
| `store.js` | Room：`ScheduleEntity` / `CourseEntity` / `CourseDetailEntity` / `OverrideEntity` |
| `ui.js` 周视图 | Compose `BoxWithConstraints` + 绝对定位，按 `posStart/posEnd` 画 |
| 闹钟 | 现有 `AlarmScheduler` 可以原样保留 |
| 日历 | 现有 `CalendarSync` 可以原样保留 |
| 小组件 | `GlanceAppWidget` 读 Room |
| 分享码 | 同一套 `SAKURA1-` + Base64 |

迁移顺序：周视图与编辑 → 今日/时钟 → 闹钟与小组件 → 导入导出。现在这套壳的好处是数据和交互已经验证过，原生化时只需要替换 UI 层。

---

## 9. 已知取舍

- APK 使用 debug 签名，适合自己与朋友；正式分发要换 keystore 和包名。
- Android 版本已在真机持续使用；Android 12+ 需允许「闹钟和提醒」才能精确到点，未允许时自动降级为非精确（可能晚几分钟），系统日历/高优先级通知/应用内更新的真机表现仍需持续验证。
- 日历是单向写入；不读回系统日程。
- 提醒窗口 60 天；超过窗口且一直没打开 App，不会自动排新的。
- 网页版的通知只在页面开着时有效；这是浏览器的限制。
- 周日开头 / 任意周起始日没有实现，仍以周一为一周开始；背景只支持纯色，不支持图片。
- 节假日调休、动态取色已做；防烧屏（时钟页微移）已做但时钟页入口隐藏；桌面小组件代码保留但 Manifest 中 `android:enabled="false"` 临时禁用。
- 三语切换是渲染后替换：简中 / 繁中 / English，用户自己写的课程名/教室/备注不翻译；未覆盖的界面文案会保留中文，发现后补词典即可。
- 用「今日」页替代小组件；时钟页入口隐藏但代码保留（可从 `HIDDEN_FEATURES` 恢复）。
- 分享码不画二维码（避免引入编码库）；2 KB 的文本适合粘贴。
- 没有云同步；多人分享靠分享码/备份文件。
- 示例课表固定以 2026 秋季学期为背景，改开学日期即可变成自己的学期。

---

## 10. 2026-12 增量（AI / 樱花 / 桌面 / PWA）

这一节记录 v1.5.3 工作树新增的部分；上面的 1–9 节仍是 v1.1 的主干。

### 10.1 AI 助手（`assets/js/ai.js`）

```
用户输入
  → 组装 system prompt + 当前课表快照
  → POST {baseUrl}/chat/completions（OpenAI 兼容，JSON object）
  → 解析 {reply, actions[]}
  → UI 展示变更清单（preview）
  → 用户确认 → 应用到 SakuraStore
  → 可 undo（lastSnapshot）
```

- 配置在 `settings.ai`：`baseUrl`、`apiKey`、`model`；默认模型 `deepseek-chat`。
- Key 存系统密钥库/钥匙串（Android Keystore / 桌面 safeStorage / 网页会话级），不写 `localStorage`；请求时作为 `Authorization: Bearer` 发给用户配置的端点。
- Android：`AndroidSakura.aiRequest(id, url, body, auth)` 在 Java 后台线程发 POST，结果回
  `window.SakuraAI.onResult`；避免 WebView CORS。
- Electron：`window.electronAi.request` → 主进程 `ai-request` 转发 POST（`preload.js` 暴露），避免渲染进程 CORS。
- Web：`fetch` 直发；很多厂商 CORS 会拒绝，属于已知限制。
- 请求层（v1.34.0）：统一超时（网页 60 秒、Android 桥 155 秒）；网络错误/超时/429/5xx 自动重试 1 次，
  4xx 不重试；错误按原因分类提示。`tests/ai.test.js` 覆盖网络错误/超时/重试/错误分类与三端路由。
- 改动不自动落库；必须先 preview + confirm。

### 10.2 樱花外观

`schedule.style` 在 v1.1 字段上增加：

- `dayLabel`：`cn` / `en` 花体星期标签
- `colorHue`：主色色相（`null` = 不覆盖）
- `colorFollow`：0–100，课程色跟随主色的比例
- `colorSat`：课程饱和度（100 = 原色）
- `blockFill`：色块浓度

全局 `settings.themeBoost` 控制主题强度，`settings.haptics` 控制按键震动。
默认主题为 `sakura`。

周视图背景图：`settings.bgImage` 存压缩后的图片 data URL（`data:image/(png|jpeg|webp);base64,…`，≤ 700KB，
`normalize()` 拒绝其它形式与大字符串，随 JSON 备份导出但不离开本机），`settings.bgDim` 为遮罩浓度（0–85，默认 62）。
前端选图后经 canvas 缩到 ≤1024px JPEG（q 0.72，超 620KB 降 q 0.5）；渲染时把 `--board-photo` / `--photo-dim`
写到 `.board.has-bg` 上，CSS 以 `linear-gradient(color-mix(in srgb, var(--board-bg) var(--photo-dim), transparent), …)` 叠在照片上。

### 10.3 设置页

v1.1 的分区页在 v1.5 改成「搜索 + 分组列表 + 二级详情」：

- `个人` 页有设置搜索框，条目分「课表 / 外观 / 提醒与功能 / 其他」。
- `state.settingsPage` 记录当前二级页；`settingsPage=null` 是列表。
- 页面：`term`、`look`、`range`、`remind`、`features`、`lang`、`data`、`phone`、`ai`。
- 列表页有搜索索引 `KW`，按页面名/关键词过滤。

### 10.4 Electron 桌面壳

- `main.js`：`BrowserWindow` + `contextIsolation: true`、`nodeIntegration: false`；
  暴露 `save-file`、`ai-request`（AI 请求透传）、`sakura-keychain-*` 三类 IPC。
- `preload.js`：`contextBridge.exposeInMainWorld` 暴露 `electronSave`、`electronAi`、`sakuraKeychain`。
- `npm start` 开发运行；`npm run build:desktop:{win,mac,linux}` 用 electron-builder 打对应平台包（Windows portable / macOS dmg+zip / Linux AppImage+deb）。
- 有 AI 主进程桥（`ai-request`），桌面端 AI 不受渲染进程 CORS 限制；没有自动更新/通知原生集成。
- `release/` 是构建产物，不提交。

### 10.5 PWA / iOS

- PWA：根目录 `index.html` + `manifest.webmanifest` + `sw.js` + `icons/`；用 HTTP 打开
  后可安装。`dist/pwa` 是生成副本，不是源。
- iOS：只有 `dist/ios/AppIcon.appiconset`、启动图与源 SVG；没有 Xcode 工程/原生 App。

### 10.6 当前测试（v1.60.0）

- `npm test`：全部通过（14 个套件；数量以实际运行输出为准，文档不写死）。
- `npm run test:ui`：全部通过（跨平台入口 `tools/ui-test.mjs`，自动起服务与无头 Edge/Chrome；数量以实际输出为准）。
- `npm run test:android`：全部通过（`tools/android-test.mjs` 找出 JDK 后直接编译运行 `NativeLogicTest`；数量以实际输出为准；找不到 JDK 时非零退出）。
- CI 跑语法、逻辑测试、单文件构建、文档校验（`tools/check-docs.mjs`）、UI 冒烟（`windows-latest` + 无头 Edge）、Android 原生纯逻辑测试（`build-android` job，JDK 17）与 Android APK / Electron 三平台桌面壳构建，并发布到 Release 与 npm（`publish-npm` 版本元数据，OIDC 可信发布、无需长期令牌）；真机不在 CI。

### 10.7 当前已知缺口（v1.21.1）

- 品牌：产品、包名 `cn.sakura.schedule`、存储键 `sakura.db.v1`、分享码前缀 `SAKURA1-`、构建产物、日历名均已统一为「樱花课程表」（v1.19.0）。
- 持久化：IndexedDB 为主 + localStorage 兜底 + `sakura.db.rev` 协调恢复 + 配额预警。
- AI：Key 已改系统密钥库/钥匙串加密（网页仍会话级）；Android/桌面均有请求转发桥，网页受 CORS 限制；网络错误/超时/重试与错误分类已覆盖测试（v1.34.0）。
- 打包：iOS 没有 Xcode 工程；APK 仅 debug 签名；Android 已在真机使用但仍需持续验证。
- 功能：周日开头未做；小组件代码保留但临时禁用。
- 版本：应用内更新检测 + APK 下载安装（v1.19.0，v1.19.1 修复下载后卡住）；默认 13 节；PDF 导入改为按星期列重建文本。

### 10.8 课程时间（滚轮）与图片识别（v1.21.1）

**课程时间页**：`state.secDraft = { id, sections[] }` 是编辑草稿，进入「设置 → 课程时间」时从当前课表深拷贝；滚轮只改草稿，点「保存并应用」才 `updateSchedule({ sections, sectionsPreset: 0 })`。

- 节数：`D.resizeSections(sections, count)` 增减——增加按上一节时长 + 10 分钟课间顺延，减少从末尾截断；范围 1–20 节，当天排不下时停在能排下的节数。
- 每节：弹层内 4 个滚轮（开始时/分、结束时/分），复用日期滚轮的 `initTermWheels()`（44px 项高、居中吸附、`data-value` 回读）；确认时校验 `end > start`。
- 保存时对「开始时间早于上一节」做软校验：只提示，不阻止（允许用户自由排布）。
- 手机端 `.settings-detail .row-label span` 会被隐藏，所以起止时间用 `em.sec-time` 而不是 `span`。

**图片识别管道**：

```
<input type=file accept=image/*>
  → ui.compressImage(file)：canvas 缩到长边 ≤1600、铺白底、JPEG 0.82
  → SakuraAI.recognizeImage(dataURL)
      → POST /chat/completions（messages 含 image_url，data:image/jpeg;base64,…）
      → 关闭 response_format（视觉模型不一定支持）
      → SakuraImport.parseTimetableJson(content)
  → state.transfer.imagePending → 预览 → 「写入新课表」
  → createSchedule + updateSchedule({ sections, sectionsPreset: 0 }) + addCourses
```

- `parseTimetableJson` 负责兜底：容忍 markdown 包裹、`day` 钳到 1–7、`start/end` 钳到有效节次、`weeks` 交给 `D.parseWeeks`；节次时间不足 2 条视为没给。
- 图片与文件（PDF/Word/Excel）解析到节次时间时，都会写入新卡表的 `sections`，课程按节次编号对应时间；这与 `sectionsPreset` 机制兼容——导入后的课表视为「自定义作息」，升级默认表不会覆盖它。
- 视觉能力取决于用户配置的模型；不支持图片的模型会在解析阶段抛错，UI 提示换用视觉模型。

### 10.9 连堂课合并提醒（v1.21.2）

同一门课如果被录成多段相邻节次（第 1、2、3 节各一条 session，导入与分段录入时常见），
每条 occurrence 会各排一个闹钟，一天连弹三遍。提醒前统一过一遍 `D.mergeAdjacentSessions()`：

- 分组键：`dateStr + course.id`；组内按 `startMin` 排序。
- 合并条件：下一段 `startMin <= 当前段 endMin + 45 分钟`。45 分钟大于任何课间、小于上下午间隔，
  所以「1–2 节 + 3–4 节」并成一段，「上午一门 + 下午同一门」仍是两段。
- 合并结果沿用首段的 `start`（提醒锚点）与 `session.id`，把 `end`/`endMin` 延到末段，
  另记 `mergedCount`、`lastSession`。
- 两个入口都走它：`native.js` 的 `alarmList()`（Android 闹钟）与 `main.js` 的 `checkReminder()`（网页通知）。
- 只影响提醒；周视图、今日视图、系统日历的写入仍按原 occurrence，不做合并。

### 10.10 账号与同步（v1.22.0，可选）

**为什么派生在客户端**：Workers 免费版单请求 10 ms CPU，服务端跑 PBKDF2 会超时。把派生放到
客户端后顺手得到端到端加密。实现见 `assets/js/sync-crypto.js`（纯函数）与 `sync.js`（网络）。

```
密码 ──PBKDF2-SHA256(100k, salt)──▶ 64B
                                     ├─ authKey(32) ──SHA-256──▶ verifier ──▶ 服务端
                                     └─ encKey (32)  ───────────▶ 只留本机

备份 = AES-GCM(encKey, exportJSON, AAD=name)
恢复码(20 位 Crockford) ──SHA-256──▶ recoveryKey ──AES-GCM──▶ keyWrap(encKey) ──▶ 服务端
```

- 服务端（`server/src/index.js`，Worker + D1）只做：哈希比对、令牌、限流、存密文。
  它既没有密码也没有 `encKey`，数据库泄露也解不开课表。
- 表结构：`users(name, verifier, salt, recovery, key_wrap)`、`sessions(token, name, expires_at)`、
  `backups(name, rev, blob)`、`attempts(key, n, reset_at)`。
- 冲突：整份密文 + 自增 `rev`。上传带 `baseRev`，与云端不一致返回 409，UI 提示
  「另一台设备改过云端备份」，由用户决定覆盖或下载，不做行级合并。
- 恢复：先 `POST /auth/recover` 只读取 `keyWrap` 与密文（不改状态），客户端解出 `encKey`、
  解开备份、用新密码重新派生并重加密，再 `POST /auth/recover/commit` 一次提交。
- 本地状态：`localStorage['sakura.sync.v1']` 存 endpoint / name / token / salt / encKey(B64) /
  rev / 时间戳。缓存 `encKey` 与现有威胁模型一致（课表明文本就存在本地），换来的体验是不必
  每次同步都输密码。
- 隐私：只存用户名与上述哈希/密文，不存邮箱、手机号、设备号，IP 只用于内存限流不落库；
  「注销并删除云端数据」会一次删掉备份、会话与凭据。
- 可选性：未登录时不发任何请求，`sync.js` 只在用户点按钮时才 `fetch`。
- 云端载荷：`SakuraSync.cloudPayload()` 上传前剔除 `settings.bgImage`（只在本机的背景图，最大 700KB；带上会让密文超过服务端 256KB 上限）。下载 / 找回后保留本机原有背景图。


### 10.11 导入新建课表与配置流程、主题进入加载页（v1.42.0）

- **导入一律新建**：`confirm-csv` / 智能识别（`completeSmartImport`）/ `confirm-image` / `import-share` 都先 `S.createSchedule(...)` 再 `addCourses`，不再写当前课表；JSON 备份恢复保持整份覆盖。
- **配置流程**：`UI.startImportFlow({ scheduleId, hasOwnTime, termMissing })` 写入 `state.importFlow`，弹层 `import-flow`（`importFlowModal()`）三步：
  - `basic`：课表名称、学期周数（写回 `S.updateSchedule`），「修改周数和起始开学日」按钮走 `flow-open-term` 跳到设置 → 学期页，`settings-back` / 系统返回键经 `backToImportFlow()` 回到流程；
  - `time`：`timeMode` 为 `smart`（默认）或 `fine`。智能调整参数 `smart = { duration, breakMin, blocks: [{ start, end } × 3] }`，由 `deriveSmartParams()` 从当前节次推导初始值；`D.smartSections(smart)` 计算 `{ ok, sections, counts, total, error }` 并实时预览；确认后把结果写入 `state.secDraft.sections`（精细调整与精确调整共用同一份草稿，天然同步）。精细调整复用原滚轮弹层（`open-section-time` / `open-section-count` 带 `fromFlow`，关闭 / 确认回到流程）；
  - `precise`：逐节「确认准确」（`confirmed[]`），可用滚轮「调整」单节（改过的节重新变未确认），「全部准确」一键确认，全部确认后「完成」才可用；`finishImportFlow()` 经 `applySections()` 写回节次（`sectionsPreset: 0`）并夹回越界课程。
- **自带时间跳过**：教务作息、图片识别作息、智能识别文件里的 `sections` → `hasOwnTime=true`，`basic` 下一步直接到 `precise`。
- **主题进入加载页**：`index.html` 的 `#splash` 用 CSS 变量按 `data-theme` 切换四套主题配色（暮砂 / 樱花 / 素雅 / 深色）；内联脚本在首帧前读 `localStorage['sakura.db.v1']` 的 `settings.theme`（`themeFollow` 且系统深色时用 `night`），设置 `<html data-theme>`、`#splash[data-theme]`、`theme-color` 与 `window.__sakuraSplash = { theme, top }`；`main.js` 的 `setSplashBars(true)` 用该顶色设置状态栏，主界面渲染后 `applyTheme()` 接管。

### 10.12 测试上课提醒（v1.43.0）

- 入口：设置 → 提醒与通知页的「测试上课提醒」按钮（`data-act="test-class-reminder"`，网页与 Android 都显示）。
- 行为：点击后临时生成一门 5 秒后开始的「测试课程」，到点按真实上课提醒的格式弹通知，**不写进课表**、不改动 store / settings。
- Android：`native.js` 用模块级 `testAlarm` 保存这条临时闹钟（`id: test|…`、`at = now + 5000`、`lead: 0`、`head: 上课了`、`title: 测试课程`、`body: HH:MM · 测试提醒`），`alarmList()` 把它并入列表（即使「开启提醒」关闭也会返回它），再经 `bridge.syncAlarms()` 走真实的 `AlarmScheduler → ReminderReceiver` 链路；超过 `TEST_ALARM_TTL`（30 秒）后自动从列表丢弃。
- 网页 / PWA：`ui.js` 派发 `sakura:test-reminder` 事件（`detail.delayMs`），`main.js` 计时结束后调用与真实提醒相同的 `sendNotification()`（未授权通知时退化为页内 toast）。
- 权限：Android 端 `permissionState().notifications` 未开启时只提示「先点申请通知权限」不排闹钟；网页端未授权时提示会改为页内提示。

### 10.13 Android 14+ 上课提醒收不到（v1.43.1 修复）

- 现象：Android 14+ 真机上「测试通知」（原生直接 `nm.notify`）能收到，但「测试上课提醒」与正常上课提醒都收不到。
- 根因：Android 14 起 `setAlarmClock()` 同样需要 `SCHEDULE_EXACT_ALARM` 权限（新安装默认拒绝）；`AlarmScheduler.schedule()` 在 `canScheduleExactAlarms()` 为 false 时降级调用 `setAlarmClock()` 会抛 `SecurityException`，而 `sync()` 外层 `catch (Exception ignored)` 把异常吞掉并中止整个循环 → **一条闹钟都没排上**。
- 修复：`AlarmScheduler.schedule()` 在 `exactAllowed()` 为 true 时用 `setExactAndAllowWhileIdle`，否则降级为不需要权限的 `setAndAllowWhileIdle`（可能晚几分钟但能响）；`sync()` 改为逐条 try/catch，单条失败不影响其余闹钟。
- 引导：`SakuraBridge.status()` 增加 `exact` 字段；新增 `openExactAlarmSettings()` 桥（`Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM` + package URI）；`ui.js` 的 `permissionState()` 增加 `exact`，设置 → 提醒与通知新增「精确闹钟」行（可以精确响铃 / 受系统限制 + 去开启）；用户去系统设置允许「闹钟和提醒」后返回 App，`onResume → sakuraNative.onResume() → syncAlarms()` 自动改回精确排程；精确闹钟未开启时点测试提醒会提示可能延迟。
- 后续（v1.43.2）：精确闹钟改为**必须权限**，见 §10.14。

### 10.14 精确闹钟改为必须权限（v1.43.2）

- 需求：精确闹钟强制需要，让用户允许（Android 12+「闹钟和提醒」特殊访问权限）。
- `missingMandatory(ps)` 加入 `exact`（`if (ps.native && !ps.exact) miss.push('exact')`，排在通知之后、日历之前），复用既有强制权限引导链路：
  - 启动 `showPermissions()`：原生缺任一必须权限 → 弹出 `permissions` 弹窗；`closeModal()` 在 `missingMandatory` 非空时直接 return，没有关闭按钮、安卓返回键也关不掉；
  - `permissionsModal()` 新增「精确闹钟」行（`ICON.clock`，说明「到点准时弹出上课提醒；Android 12 起需在系统设置允许「闹钟和提醒」」，状态 已允许 / 未开启，按钮 `data-act="perm-request" data-perm="exact"`）；弹窗副标题改为「通知、精确闹钟和日历必须开启……」；审计弹窗同样列出该行；
  - `requestPermission('exact')` → `SakuraNative.openExactAlarmSettings()`；`requestAllPermissions()` 遇到 `exact` 先跳系统设置并 `_permAuto = true`，用户允许后返回 App 触发 `sakura:resume → afterPermissionChange()` 自动复查，开齐自动放行，未开齐则续申请下一项；审计模式「一键开启」也先处理 `exact`；
  - 设置 → 提醒与通知「精确闹钟」行：未开启显示「未开启」+ 主按钮「去开启」，说明「必须允许「闹钟和提醒」，否则无法准时提醒」；
  - `test-class-reminder`：`ps.exact === false` 时不排测试闹钟，改弹强制引导并提示「先允许「闹钟和提醒」，才能准时提醒」；
  - `check-permissions` 通过提示改为「通知、精确闹钟和日历都已开启」（网页版仍为「通知已开启」）。
- 原生 `AlarmScheduler` 保留无权限时降级 `setAndAllowWhileIdle` 的兜底（系统层不漏提醒），应用层强制引导保证用户先允许。

### 10.15 锁屏通知引导（v1.43.3）

- 背景：锁屏是否展示通知由系统/ROM 的「锁屏通知」开关决定（App 已声明 `IMPORTANCE_HIGH` 渠道 + `lockscreenVisibility PUBLIC` + `Notification.visibility PUBLIC`），App 无法绕过，只能在应用内引导用户去系统里打开。
- 实现：设置 → 提醒与通知（原生）在「精确闹钟」行后新增「锁屏通知」行：说明「锁屏看不到提醒？到系统通知管理里勾选「锁屏通知」和「悬浮通知」；想熄屏自动亮屏再开「亮屏提醒」」，按钮 `data-act="native-lockscreen-guide"`（文案「去设置」）。
- action `native-lockscreen-guide`：调用 `SakuraNative.openNotificationSettings()`（`ACTION_APP_NOTIFICATION_SETTINGS` + 包名，落到系统「应用通知管理 → 樱花课程表」页），并用系统 Toast 提示「在系统通知管理里勾选「锁屏通知」和「悬浮通知」」（走 `SakuraNative.toast`，覆盖在系统设置页之上）。
- 后续（v1.43.4）：锁屏通知改为**必须权限**，见 §10.16。

### 10.16 锁屏通知改为必须权限（v1.43.4）

- 需求：锁屏通知也强制要求用户开启。系统没有查询「应用是否允许锁屏通知」的 API，因此采用「强制引导 + 返回后记完成」方案：
  - `settings.lockScreenGuided`（布尔，持久化在 settings，`updateSettings` 合并保留；导出/导入备份随之保留）记录用户已按引导去过系统通知管理页；
  - `permissionState()` 新增 `lockScreen: S.settings.lockScreenGuided === true`（网页版恒 true）；
  - `missingMandatory()` 加入 `lockscreen`（顺序：通知 → 精确闹钟 → 锁屏通知 → 日历），复用强制引导链路：缺锁屏通知时启动弹 `permissions` 弹窗，`closeModal()` 不允许关闭；
  - `permissionsModal()` 新增「锁屏通知」行（`ICON.lock`，说明「锁屏时也能看到上课提醒；到系统通知管理里勾选「锁屏通知」和「悬浮通知」」，状态 已开启/未开启，`perm-request data-perm="lockscreen"`）；副标题改为「通知、精确闹钟、锁屏通知和日历必须开启……」；审计弹窗同样列出，缺精确闹钟或锁屏通知时隐藏「知道了」只留「一键开启」；
  - `requestPermission('lockscreen')`：置 `_lockPending = true`，调 `SakuraNative.openNotificationSettings()`（`ACTION_APP_NOTIFICATION_SETTINGS`）并用 `SakuraNative.toast()` 提示「在系统通知管理里勾选「锁屏通知」和「悬浮通知」」；设置页的 `native-lockscreen-guide` action 也走这里；
  - `requestAllPermissions()` 遇 `lockscreen` 设 `_permAuto = true` 跳系统设置；用户返回 App 触发 `sakura:resume → afterPermissionChange()`：若 `_lockPending` 则写 `lockScreenGuided = true` 并刷新设置页，随后自动放行 / 续申请下一项必须权限；
  - 设置 → 提醒与通知「锁屏通知」行：未完成显示「未开启 + 去开启（主按钮）」与说明；完成后显示「已开启 + 去设置（ghost，可复查）」；
  - `check-permissions` 通过提示改为「通知、精确闹钟、锁屏通知和日历都已开启」。
- 说明：该标记只代表用户已按引导去过系统通知管理页，不校验是否真的勾选（系统不提供接口）；清除应用数据或重装后会重新引导一次。

### 10.17 课程详情改为底部卡片弹层（v1.43.5）

- 需求：点课程后的弹窗参考底部抽屉卡片布局——内容贴合、不占满全屏、不留大段空白；保留全部功能与原有美术风格。
- 实现：
  - `overlayWrap(inner, variant)`：`variant === 'sheet'` 输出 `overlay is-sheet`（`place-items: end center; padding: 0`），旧 `is-drawer` 不再使用。
  - `detailModal(id)` 重写：不再渲染 `.drawer` / `.detail-hero` 全高抽屉，改为 `<aside class="detail-sheet" style="--c:课程色">`：顶部把手 `.ds-handle` + 关闭 `.ds-close` → `.ds-scroll` 内一张 `.ds-card`（标题 `.ds-title` 左侧课程色条 `.ds-bar` + 课程名；`.ds-meta` 按时间段分组 `.ds-sess`，每行 `.ds-row` = 图标（日历 / 时钟 / 定位 / 人物）+ 值：`星期 · 周次总结`、`第 x–y 节` + `D.sessionSpan` 的上/下课时间、地点、教师（缺省显示「没有填写教师与地点」）；备注 `.detail-note`；冲突提示；临时调整 `.ovr-block` 含「只改这一次」与已调整列表）→ 底部 `.ds-foot`：大 `.ds-edit`（编辑）+ `.ds-icon-btn`（复制一门 / 删除这门课，带 `aria-label`、`title`）+ 次行 `.ds-foot-row.is-shift`（整体提前一周 / 推后一周）。`conflict` / `tempOverride` / `editCourse` 功能开关行为不变；`del-course` 仍走确认弹窗。
  - CSS：移除 `.overlay.is-drawer` / `.drawer` / `.detail-hero` / `.detail-kicker` / `.detail-body` / `.kv` / `.detail-actions` 及对应移动端/媒体规则；新增 `.overlay.is-sheet`、`.detail-sheet`（`width: min(480px, 100%)`；`max-height: min(88vh, 780px)` 再 `min(88dvh, 780px)`；底部安全区；`sheetUp` 入场动画）、`.ds-*` 全部用主题变量（`--surface` / `--surface-solid` / `--line` / `--accent-soft` / `--danger` / `--ink-3` 等），四套主题一致；`.detail-sheet` 加入 `prefers-reduced-motion` 与 `is-same` 的 `animation: none` 规则。
  - `ICON.pin` 新增定位图标；`i18n` 补充 1.43.5 公告英文。

### 10.18 上课提醒仍收不到：去 vivo superx 字段 + 排程诊断 + 后台运行引导（v1.43.6）

- 现象：测试通知能收到，上课提醒（含 5 秒测试提醒）在真机仍收不到；AOSP Android 14 模拟器实测正常（`dumpsys alarm` 有 `cn.sakura.schedule/.ReminderReceiver`，`exactAllowReason=permission`，通知记录 `vis=PUBLIC`）。
- 修复一：`ReminderReceiver` 删除 vivo 原子通知 `notification.superx.*` extras。该能力需上架 vivo 商店并通过原子通知白名单准入（scene 由 vivo 分配），本应用未接入；之前硬塞 superx（缺 `infos`、scene 未注册）在部分 OriginOS 版本上会被系统当原子通知处理而不回落普通通知 → 「测试通知」能弹、走 Receiver 的提醒看不到。现通知与 `testNotification()` 走同一标准路径（同渠道、同 category/priority）。
- 修复二（诊断）：`SakuraBridge.status()` 增加 `alarms`（`AlarmScheduler.saved` JSON 条数）与 `batteryFree`（`PowerManager.isIgnoringBatteryOptimizations`）；提醒页新增「闹钟排程」行：`alarmList()` 条数 + 下一条提醒触发时间（`at - lead*60000`，`MM-DD HH:MM · 课程名`），无数据时提示检查「开启提醒」/开学日期/周数；「重新同步」action `native-resync-alarms` 调 `syncAlarms()` 并 toast 条数。
- 修复三（后台运行引导）：提醒页新增「后台运行」行——说明允许「自启动」「后台高耗电」并在最近任务锁定；「忽略电池优化」action `native-battery-ignore` → `SakuraBridge.requestIgnoreBattery()`（`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` + package URI，清单声明 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`，失败退回应用信息页）；「应用设置」action `native-app-details` → `openAppSettings()`（`ACTION_APPLICATION_DETAILS_SETTINGS`）。
- 补齐 v1.43.3 公告英文（`i18n.js`）。

### 10.19 全屏提醒 / 大课间 / 课表删除 / 教务 PDF 识别 / 开学日期说明（v1.44.0）

- **全屏提醒**：
  - Android：清单新增 `USE_FULL_SCREEN_INTENT` 与 `ReminderActivity`（`ReminderTheme` 深色无标题栏；`setShowWhenLocked(true)` + `setTurnScreenOn(true)` + `FLAG_KEEP_SCREEN_ON`，程序化布局：抬头 / 大时钟 / 课程名 / 说明 + 「关闭提醒」「打开樱花课程表」按钮；`onBackPressed` 也走关闭）。`AlarmScheduler.schedule()` 增加 `full` 参数透传到 `ReminderReceiver`；`full=true` 时 `setFullScreenIntent(fullPi, true)` 且 `setContentIntent` 也指向全屏页（解锁时点横幅进入全屏页），通知增加「关闭提醒」action（广播 `ACTION_CLOSE` → `nm.cancel` + `ReminderActivity.dismissIfShowing()`）与「打开课表」action。`SakuraBridge.status()` 增 `fullScreen`（Android 14+ `NotificationManager.canUseFullScreenIntent()`），新增 `openFullScreenSettings()`（`ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT`）。
  - JS：`native.js` `alarmList()` 给真实上课提醒（提前/准点那条，不含下课/早报/5 分钟重复条）加 `full`（受 `settings.fullScreenReminder` 开关，默认开）；新增 `testFullScreenReminder()`（`id: testfs|…`、`full: true`）与 `openFullScreenSettings()`；`ui.js` `permissionState()` 增 `fullScreen`，提醒页新增「全屏提醒」行（开关 + 状态 + 去开启）与「全屏提醒测试」行（`test-fullscreen-reminder` action：原生走桥、网页派发 `sakura:fullscreen-test`）。`main.js` 监听该事件，5 秒后 `showFullScreenReminder()` 挂载页面内 `.fsr` 覆盖层（`.fsr-close` 关闭、Esc 关闭）。
- **大课间**：`domain.js` `smartSections()` 增 `bigBreak: { enabled, minutes }`——仅作用于第 0 个板块（上午），两节连排成一节大课（中间用普通课间），两节大课之间插入大课间；`ui.js` `deriveSmartParams()` 默认 `{ enabled:false, minutes:20 }`，智能调整步骤新增「大课间」开关 + 「大课间时长」输入（`data-flow="bigbreak"` / `bigbreak-min`，开关走 change 重绘、时长走 input 实时预览）。
- **课表删除**：`scheduleModal()` 每行改为 `.sheet-item`（容器）+ `.sheet-main`（切换）+ `.sheet-del`（垃圾桶，`ask-del-schedule`）；新增 `scheduleDeleteModal()`（`confirm-del-schedule`）与 `cancel-del-schedule` / `confirm-del-schedule` action（确认才删、取消回到列表；删除激活课表自动切到另一张并提示）。
- **教务 PDF 识别**：`assets/js/vendor/cmaps/` 加入 pdf.js 全部 CMap（`cMapUrl` + `cMapPacked` + 自定义 `SakuraCMapReaderFactory`，单文件版由 `build.js` 内联 `PDFJS_CMAP_DATA`）；`extractPdf()` 用 viewport 变换归一化 `/Rotate 90` 坐标；新增 `pdfDayColumns` / `pdfDayColumnText` / `parseEduPdfColumn` / `parsePdfCourseColumns` / `detectPdfSectionTimes`，按「星期列」拼接文本、按 `(N-M节)周次` 切块并解析场地/教师，支持一格多课与跨页拆分；`importFile` PDF 分支优先走新解析器，节次时间用 `detectPdfSectionTimes`；`detectTermDates()` 跳过打印/导出/生成时间。无文字时抛出「PDF 里没有可提取的文字…」。
- **开学日期说明**：`termDateModal()` 增 `term-date-notice`（开学日期=开始上课那天）、`termPanel` / `scheduleNewModal`（`.field-hint`）/ 导入流程 basic 步 hint 都补充「开始上课那天，不是报到日」。

- 版本 v1.44.0（versionCode 134）；逻辑 257 → 268（domain 70、importer 21、i18n 18、native 12）、UI 冒烟 171 → 191。

### 10.20 教务系统登录加固（v1.44.1）

- 现象：部分学校教务网站在 App 内嵌浏览器里「一进去一直卡在加载界面、打不开」。
- 原因：旧 `MainActivity.showEduLoginTab` 的 `eduWeb` 没有错误处理——证书自签名/过期、加载失败、`window.open` 新窗口被拦时，WebView 只会一直空白/转圈，无提示无兜底。
- 修复（`MainActivity.java`）：
  - 网页容器改为 `FrameLayout`（WebView + 错误页），新增第二行工具条（「电脑版」UA 切换 + 「用浏览器打开」）。
  - `WebViewClient` 增 `onReceivedError`（主框架）/ `onReceivedHttpError`（主框架 ≥400）→ 显示错误页（「重新加载」/「用浏览器打开」）；`onReceivedSslError` → `AlertDialog`「继续访问」(`handler.proceed()`) / 取消（显示错误页）。
  - `WebSettings.setSupportMultipleWindows(true)` + `onCreateWindow` 复用当前 `ew` 的 `WebViewTransport`，`window.open` 不再被静默丢弃。
  - 「电脑版」切换 `setUserAgentString(桌面 UA)` 后重载；`openExternalUrl()` 用 `ACTION_VIEW` 交给系统浏览器。
- 版本 v1.44.1（versionCode 135）；仅 Android Java 改动，逻辑 / UI 测试数不变。

### 10.21 首屏上手 + 分享码完整克隆 + 二维码 + 热门学校 + 图片识别引导（v1.45.0）

- **首屏上手**：`week` 视图空课表 `emptyHint` 改为「3 步上手」引导（`<div class="empty-steps">`：① 导入课表 ② 确认时间 ③ 开启提醒）+ 主按钮「导入课表」（`data-act="nav" data-view="transfer"` 的 `.btn-lg .btn-primary`）与次按钮「手动创建课程」；新增 `.btn-lg` / `.empty-steps` / `.estep` / `.estep-line` 样式。
- **分享码完整克隆**：`domain.encodeShare` payload 增 `st`（节次 `[start,end]` 数组）与 `stl`（课表 `style` 外观）；`decodeShare` 校验并返回 `sections` / `style`（旧码无这两个字段时 `sections=null`、`style=null`，向后兼容）。`ui.js` `import-share` 导入后 `S.updateSchedule({ sections, sectionsPreset: 0 })` 与 `{ style }`，直接进周视图、**跳过 `startImportFlow`** 配置流程，toast「已导入「名称」，共 N 门课」。
- **分享码二维码**：vendor `qrcode-generator@1.4.4`（`assets/js/vendor/qrcode.js`，MIT，UMD，全局 `window.qrcode`，`build.js` 自动内联）；分享卡片新增「二维码」按钮（`data-act="gen-qr"`，未生成先 `encodeShare`）；`shareQrModal()` 用 `qrcode(0,'M').addData(text).make()` + `createSvgTag({ cellSize:4, margin:4, scalable:true })` 渲染，码过长（`addData` 抛异常）降级为提示复制粘贴。
- **教务导入**：`schools.js` 新增 `hot()`（`edu && edu.url` 的学校）；`schoolModal` 在搜索为空且未选省份时置顶渲染「热门学校 · 可直接导入」快捷 chips（`pick-school`）；`renderModal` 对 `school` 类型自动聚焦 `#school-q`；`MainActivity` 教务内嵌 WebView 的 `desktopMode` 默认 `true` 并初始 `setUserAgentString(DESKTOP_UA)`，工具条初始文案「手机版」。
- **图片识别引导**：未配置 AI 时点「选图片识别」改为打开 `image-ai-guide` 弹窗（`imageAIGuideModal()`：① 去配置 AI 助手 → `image-ai-config` 跳设置 → AI；② 改用文件导入提示），不再硬拦 toast。
- 版本 v1.45.0（versionCode 136）；逻辑 268 → 271（domain 72、i18n 19）、UI 冒烟 191 → 201。

### 10.22 大课间自动推断 + 导入节次以文字为准（v1.45.1）

- **大课间自动推断**：`domain.smartSections` 去掉 `bigBreak` 手动开关——对每个板块算出「最多能排下的节数 N」（全按普通课间），再算 `extra = 板块跨度 −（N×每节时长 +（N−1）×课间时长）`；`extra > 0 且 N ≥ 3` 时，在第 2 节后插入大课间（长度 = 课间时长 + extra），返回 `bigBreaks: [{ after, minutes }]`；`extra = 0`（正好排满）则不插入。`ui.deriveSmartParams` 不再返回 `bigBreak`；智能调整步骤移除「大课间」开关与「大课间时长」输入（`data-flow="bigbreak"/"bigbreak-min"` 及其 input/change 分支一并删除），`flowSmartPreviewHtml` 在预览里显示「自动识别大课间：第 N 节后 · X 分钟」。
- **导入节次以文字为准**：`importer.detectPeriodFromCell(text)` 识别单元格自带的节次（`05-06(07)节`→5~7、`第N-M节`/`N-M节`、`第N节`），`parseCell` 用它覆盖按行位置推断的 `start`/`end`——课程块在排版上占几行不再决定节数，以课表里写的信息为准。
- 版本 v1.45.1（versionCode 137）；逻辑 271 → 274（importer 23、i18n 20）、UI 冒烟 201 → 200。

### 10.23 教务中文节次标签 + 课程文字节次优先（v1.45.2）

- **中文节次行标签**：`parseSectionSpec` 新增中文数字解析，支持「第一二节 / 第三四节 / 第五节 / 第七八节 / 第九十节 / 第十一二节 / 第五至七节」等写法；其中「九十」按 9–10、「十一二」按 11–12 处理，不再依赖表格行号兜底。
- **课程文字节次优先**：`parseQzTimeText` 与 `qzBlockCourse` 支持从课程格文字提取阿拉伯数字或中文节次（如「第5-7节」「第五至七节」「第七八节」），解析出的节次覆盖排版行标签；服务大厅 `parseCellCourses` 同步支持中文节次。
- **表头不偏移**：`parseQiangzhiTimetable` 的表头检测不再受单元格内部 `kbcontent` 类影响，表头/说明行也不计入 fallback 行号，修复教务导入后课程整体下移。
- 版本 v1.45.2（versionCode 138）；逻辑 274 → 276（edu 38 → 40），UI 冒烟 200 不变。

### 10.24 课程块虚化仅限明确单双周（v1.45.3）

- **判断**：`domain.isOddEvenWeeks(weeks)` —— 周次去重排序后至少 2 个、全部同奇偶、相邻差均为 2（`1,3,5…` 或 `2,4,6…`）才算「明确单双周」；`[1,2,3,4]`、`[1,4,7,10]`、单周 `[5]` 都返回 false。
- **渲染数据**：`weekOccurrences` 对非本周的 session 先要求 `isOddEvenWeeks(weeks)` 且 `weeks` 含 `week + 1`，否则直接跳过；满足时保留并 `dim: true`。调课（`move`）与停课（`cancel`）仍按本周处理、不淡化。`weekBlocks` 同步改为非本周只保留单双周课程。
- **外观页**：开关文案「显示非本周课程 / 仅下周还会上的才淡化显示，其余隐藏」改为「淡化显示单双周课程 / 只有明确单双周的课程会在非本周淡化显示，其余课程直接隐藏」；`i18n` 同步替换中英词条。
- 版本 v1.45.3（versionCode 139）；逻辑 276 → 282（domain 72 → 77、i18n 20 → 21），UI 冒烟 200 → 204（单周课在双周淡化 / 普通周次正常显示 / 已结束不残留 / 外观页开关文案）。

### 10.25 教务导入保留隐藏明细：老师 / 地点不再丢（v1.45.4）

- **现象**：教务导入（强智）后课程块只剩课名，地点和老师都不显示。
- **根因**：新版强智每个课程格有两个 `div`：展示态 `div.kbcontent1` 只有课名 + 周次；`style="display:none"` 的 `div.kbcontent` 才带 `<font title="老师">` / `<font title="教室">` 明细。旧解析在表级和格级都调用 `removeHiddenBlocks()` 把隐藏块整块删掉，明细就一起没了。
- **改动**：
  - `removeHiddenBlocks(html, { keepKb })`：表级清理保留 class 含 `kbcontent` 的隐藏块（其它悬停提示层照旧删除）。
  - `qzCellBlocks(cellHtml)` 改为返回 `[{ html, hidden }]`，同格多课仍按连续短横线拆分。
  - 新增 `mergeCellCourses(list)`：同格内按课程名（去标点归一）合并展示态与明细态，老师 / 地点取非空值；带显式节次文字（`ownSec`）的块覆盖按行号推断的节次。
  - `qzBlockCourse` 返回 `ownSec`；周次行与节次行分两行时拼起来一起解析（如 `1-16(周)` + `[05-06-07]节`）；补充 `上课教室 / 场地 / 任课老师` 等 title 别名。
  - `parseSectionSpec` 支持括号三段写法 `[05-06-07]节` → 5–7（先剥方括号，再取连字符链首尾数字）；`parseQzTimeText` 增加 `[05-06-07]节` 分支。
  - `parseCnSectionSpec` 改为顺序扫描中文数字：`第十一十二节` 之前被解析成 11–11，现在正确得 11–12；`第十一二节` 的个位数跟随十位（11、2 → 12）仍为 11–12。
  - `parseCellCourses` 的 `isPeriod` 支持括号写法，避免 `[05-06-07]节` 被当成教室。
  - `parseQiangzhiTimetable` 的 `addSession` 在老师为空时并入同名课程，避免「有地点 / 没地点」两份重复课。
- 版本 v1.45.4（versionCode 140）；逻辑 282 → 284（edu 40 → 41、i18n 21 → 22），UI 冒烟 204 不变。

### 10.26 服务大厅课表页（FullCalendar 周视图）导入（v1.45.5）

- **现象**：服务大厅（如广州中医药大学教学管理系统的 `/new/student/xsgrkb/week.page`）的「我的课表」导入直接失败；上一版针对强智课程格的改动对这类系统无效。
- **根因**：这类服务大厅的课表既不是 JSON 接口也不是网页表格，而是 FullCalendar 渲染的事件：每个 `<a class="fc-time-grid-event" lay-tips="<table class=kb-tips>…">` 的 `lay-tips` 属性里是一张明细表（课程 / 星期 / 节次 / 上课周次 / 教学场地 / 授课教师），可见的 `fc-title` 只有课名 / 教师[周次][学时] / 教室三行。旧解析只找 `<table>` 课表，抓不到这些事件；页面里也没有逐节作息表。
- **改动**：
  - 新增 `parseServiceHallCalendar(html)`：从 FullCalendar 事件解析课程。`fcTipsFields()` 解 `lay-tips` 明细表（`&quot;` 实体还原、`<th>/<td>` 成对取值），缺字段时 `fcTitleLines()` 退回可见标题三行；课程名去掉 `[课程代码]` 前缀，教师/场地统一用顿号分隔，`不用场地` 视为无地点。
  - `parseHallRooms(raw)`：场地字段支持轮换标注 `篮球场1 [4,6-16周]游泳池 [1-3周]` / `基础楼形态二311 [4,6周]基础楼形态二313 [4,6周]` —— 同周次多间合并、不同周次拆成多节，每节带自己的周次与地点。
  - `deriveSectionsFromSpans(spans)`：从事件 `data-full` 时间范围反推逐节作息（单节事件定起止、跨节事件定首尾，其余按偏低中位数的课间/时长补齐），推不出返回 null；`parseServiceHallHtml` 先试日历解析，再退回网页表格。
  - `confirm-image`：没带作息时若导入课程用到更多节次，用 `D.resizeSections` 顺延补足，并在原显示范围覆盖全节时放开 `style.sectionTo`；`eduStartImport` 的来源提示区分「课表页面 / 网页表格」。
- 版本 v1.45.5（versionCode 141）；逻辑 284 → 288（edu 41 → 44：FullCalendar 解析、逐节作息反推、编排；i18n 22 → 23：公告英文），UI 冒烟 204 → 207（FullCalendar 导入出课表与地点、反推作息默认采用、写入新课表与地点）。

### 10.27 版本检测：国内镜像轮流试 + 失败原因细分（v1.45.6）

- **现象**：设置页版本号旁常显示「版本检测不可用」；旧实现是 GitHub API（15 秒）+ jsDelivr 主站（12 秒）依次试，两个源在国内都可能连不上，且最坏要干等 27 秒，失败也不说原因。
- **改动**（`assets/js/ui.js`）：
  - `fetchReleases()` 改为：GitHub API（6 秒）失败后，依次试 jsDelivr 的国内可用镜像 `fastly.jsdelivr.net` → `gcore.jsdelivr.net` → `testingcf.jsdelivr.net` → `cdn.jsdelivr.net`（各 3 秒，前一个失败才试下一个），最坏 18 秒。
  - 失败时抛出带 `kind` 的错误：`net`（网络不可用）/ `timeout`（检测超时，含 AbortError）/ `rate`（403/429 被限流）；`checkVersion` 按 kind 显示「网络不可用 / 检测超时 / 被限流」，不再统一显示「版本检测不可用」；离线（`navigator.onLine === false`）直接归为网络不可用。
- 版本 v1.45.6（versionCode 142）；逻辑 288 → 289（i18n 23 → 24：版本检测提示与公告英文），UI 冒烟 207 → 209（镜像回退顺序 / 失败原因细分）。

### 10.28 安卓离线图片识别（ML Kit 中文 OCR，v1.45.7）

- **目标**：图片识别原来必须配置 AI 视觉模型，安卓用户没配 Key 就用不了。本版在安卓壳内置 ML Kit 中文离线 OCR：**未配置 AI 时直接本机识别**（不联网、不需要 Key），**已配置 AI 仍优先用 AI**；网页 / 桌面等其他平台照旧（未配置 AI 时仍弹配置引导，引导中说明离线识别其他平台正在研发中）。
- **Android 接入（无 Gradle）**：
  - 新增 `android/mlkit-deps.txt`（46 项 `group:artifact:version:ext`，`com.google.mlkit:text-recognition-chinese:16.0.1` 及传递依赖）。
  - `android/build.sh` 按清单从 `dl.google.com/dl/android/maven2`（失败回退 Maven Central）下载到 `SAKURA_MLKIT_CACHE`（默认 `android/.mlkit-cache`）；AAR 整包解压后只取 `classes.jar`、`assets/`（中文模型 `mlkit-google-ocr-models/...`）与 `jni/`（`libmlkit_google_ocr_pipeline.so`）。javac classpath 并入 ML Kit classes（Windows 用 `cygpath -w` + `;`），d8 合并 App classes 与全部 ML Kit jar（`classes*.dex`）。
  - 原生库按 `SAKURA_ABIS` 裁剪（默认 `arm64-v8a armeabi-v7a`；本地模拟器测试用 `SAKURA_ABIS=x86_64`），APK 体积约 13MB（v1.45.6 约 2.4MB）；不依赖 Google Play 服务（bundled 模型）。
  - `AndroidManifest.xml` 手写 ML Kit 需要的组件：`MlKitInitProvider`（authorities `cn.sakura.schedule.mlkitinitprovider`，`initOrder=99`）、`MlKitComponentDiscoveryService`（`CommonComponentRegistrar` / `TextRegistrar` 两个 meta-data）与 `com.google.android.gms.version=12451000`。
- **桥接**（`SakuraBridge.java` + `native.js`）：
  - `ocrAvailable()` 恒为 `true`；`ocrImage(id, dataUrl)` 在 UI 线程解码 Base64 图片（长边 > 2400 先缩放），用 `ChineseTextRecognizerOptions` 识别，把 `{id, ok, width, height, lines:[{t,x,y,w,h}]}` 经 `evaluateJavascript` 回灌 `window.sakuraNative.onOcrResult`（失败回 `{id, ok:false, error}`）。
  - `native.js`：`ocrAvailable()` 判断桥是否有 `ocrImage`；`ocrImage(dataUrl)` 返回 Promise（40 秒超时「识别超时，请重试」），`onOcrResult` 解析 JSON 并按 id resolve / reject。
- **版面解析**（`importer.js` 的 `parseOcrTimetable(ocr, totalWeeks)`）：
  - 输入 ML Kit 的文字行与像素坐标。`ocrClean` 去掉行首尾竖线 / 货币符号 / 尾斜杠等噪声；`ocrNoise` 过滤日期、时间与界面按钮文字（不误杀 `1-16` 这类丢了「周」的周次）。
  - 表头：支持一行多个「星期X」或同一高度的多个单日标签，容错「星」被认成「呈 / 是」；用表头中心 x 与中位间距定星期列。
  - 节次：左侧节次标签用宽松 `ocrPeriodOf`（`第1-2节` 被认成 `1-25` / `$7-85` / `9-105` 时按末位 5/6/8/9 还原成 1-2 / 7-8 / 9-10）；没有节次列时按块中心 y 聚行顺序映射成 1-2、3-4… 并提示核对。
  - 行带归属用课程块顶部（文字顶对齐）定位，块底覆盖下一行 > 45% 才视为跨节；同格拆出的多门课共用原格顶部（`cellTop`），不会因第二门课靠下而错行。
  - 同列文字按 y 间距聚成课程块；块内出现多个周次行时再拆成多门课。`parseOcrCell` 以周次行为界拆 head / tail：周次支持 `1-16周`、`1-16周(单)`、`1-16`（丢「周」）、`1-16F`（「周」被认成 F）、`单周` / `双周`、全学期（缺失时默认全学期并标 `_inferredWeeks`）；head 里多行课名拼回（最后一行像人名 2-4 汉字时当教师）、`课程名@教室`、末尾房间号（`教A-101` / `A101` / 含楼室场馆等特征词）先摘为地点；tail 里像人名的优先当教师，其余当地点；`detectPeriodFromCell` 仍可覆盖块内写的节次。
  - 返回 `{courses, sections, term, warnings}`；没有识别到开学日期时 `term` 为 `null`（避免预览显示「学期开始：null」），警告文案覆盖「文字太少 / 没识别到星期表头 / 没识别到左侧节次列 / 有 N 个课程块没认出 / 有 N 门课没写周次」。
- **UI**（`ui.js`）：`data-file="image"` 分支未配置 AI 且 `nat.ocrAvailable()` 时，`compressImage(file, 2400, 0.95)` → `nat.ocrImage` → `parseOcrTimetable` 写入 `state.transfer.imagePending`（不弹 `image-ai-guide`）；图片卡片提示「未配置 AI 也能用：安卓版会用本机离线识别（不联网）」；其他平台仍弹 `image-ai-guide`，新增第 ③ 条说明安卓已支持、其他平台正在研发中。`compressImage` 增加 FileReader 回退：部分安卓 WebView 加载不了 `blob:` 图片时改读 `data:` URL。
- **验证**：本机用 `SAKURA_ABIS=x86_64` 构建并在 Android 14 模拟器实测（ML Kit 识别出 52 行文字、9 门课含教师 / 地点 / 周次 / 单双周，写入课表正常）；模拟器不随 CI 运行。
- 版本 v1.45.7（versionCode 143）；逻辑 289 → 304（importer 23 → 32、native 12 → 17、i18n 24 → 25），UI 冒烟 209 → 217。

### 10.29 版本检测多源并行 + npmmirror 国内源 + 结果缓存（v1.45.8）

- **背景**：v1.45.6 的源全部押在 GitHub 与 jsDelivr（同一家 CDN）上，国内仍可能全部失败；串行轮询最坏 18 秒；全失败时只显示「网络不可用」，看不到上次已知的版本。
- **国内源 npmmirror**：`package.json` 去掉 `private` 并加 `files`（只发布 `README.md` / `README.en.md` / `LICENSE` 等元数据，不上传源码与资源）；CI 新增 `publish-npm` 任务（`needs: [publish-desktop]`，仅 `main` 分支）：读取 `secrets.NPM_TOKEN`，未配置时打印提示并跳过；已发布过的版本用 `npm view` 判断后跳过（可重跑）；发布后 `PUT https://registry.npmmirror.com/-/package/sakura-schedule/syncs` 触发同步（失败不影响发布）。
- **并行竞速**（`assets/js/ui.js` 的 `fetchReleases()`）：7 个源同时请求，每个源独立 `AbortController` 限时（GitHub 6 秒，其余 4 秒），整体 6 秒上限：
  - `api.github.com/.../releases?per_page=30`：完整数据（tag / body / assets），**返回即采用**；
  - `registry.npmmirror.com/sakura-schedule/latest?t=...`：只读 `version`；
  - `data.jsdelivr.com/v1/packages/gh/Matchalove666/sakura-schedule`：按 tag 的版本列表，取最高版本（比 `@main/package.json` 的 12 小时分支缓存更新）；
  - `fastly / gcore / testingcf / cdn.jsdelivr.net/gh/...@main/package.json`：只读 `version`。
  - 只有版本号的源先返回时，记录最高版本并等 1 秒（`GRACE`）：期间 GitHub 返回完整数据就改用 GitHub 的；否则用最高版本。所有源都结束且无结果时按 `kind` 报「网络不可用 / 检测超时 / 被限流」。
- **结果缓存**：`saveVersionCache()` 在每次检测成功时把 `{version, at, body}` 写入 `localStorage['sakura.version.cache.v1']`（body 截 4000 字）；`checkVersion()` 在全部源失败时用 `readVersionCache()` 回退：`versionAgo()` 生成「刚刚 / N 分钟前 / N 小时前 / N 天前」，显示「已是最新版本（N 小时前检测）」或「发现新版本 vX（N 小时前检测）」（带 `is-new`，仍可点开更新弹窗，下载地址按固定产物名拼 GitHub Release）；没有缓存才显示失败原因。
- **i18n**：`已是最新版本（刚刚检测）` 走词典，`发现新版本 vX（刚刚检测）` 与带 `N 分钟/小时/天前检测` 的四种组合走 PATTERNS（`agoEn()` 转 `min ago / h ago / day(s) ago`）；`RELEASE_NOTES` 追加 1.45.8 两条英文。
- 版本 v1.45.8（versionCode 144）；逻辑 304 → 305（i18n 25 → 26），UI 冒烟 217 → 221。

### 10.30 npm 可信发布（OIDC）与安卓依赖镜像加固（v1.45.9）

- **背景**：npm 自 2026 年 8 月起限制 2FA 绕过令牌的管理权限，并计划于 2027 年初取消其直接发布能力；长期 `NPM_TOKEN` 不再是稳妥方案。同时 GitHub Actions 构建安卓 APK 时 Google Maven 偶发 404、Maven Central 共享出口 IP 偶发 429 限流。
- **OIDC 可信发布**（`.github/workflows/ci.yml` 的 `publish-npm`）：加 `permissions: id-token: write`、Node 升到 24（npm CLI ≥ 11.5.1）、移除 `registry-url` 与 `NODE_AUTH_TOKEN`，直接 `npm publish --access public`（仍以 `npm view` 做幂等检查；发布后轮询等待 npm 官方源可见再触发 npmmirror 同步，避免同步到旧版）；`needs` 由 `[publish-desktop]` 调整为 `[build-android]`，避免 macOS runner 排队拥堵连带卡住国内版本检测源（npm 包仅 22KB 版本元数据）。npm 包设置中需登记 GitHub Actions 受信任发布者：`Matchalove666` / `sakura-schedule` / `ci.yml`，环境变量留空，Allowed actions 勾选 `Allow npm publish`（否则默认只允许 stage publish，会变成分阶段待审）。新配置须在 2 天内完成一次真实发布验证，否则过期；验证通过后删除 GitHub 的 `NPM_TOKEN` secret，并可在包 Publishing access 设为「禁止 token 发布」。另：针对 GitHub macOS arm64 runner 排队满 15 分钟被平台取消（0 步骤、无日志），`build-desktop` 矩阵改用 Intel 池 `macos-15-intel` 并设 `timeout-minutes: 25`（实测 30 秒内分配 runner，`--mac --x64 --arm64` 仍同时产出 x64/arm64 安装包），`publish-desktop` 允许 macOS 缺失时先发 Win/Linux 资产（`--clobber` 支持重跑补齐），`publish-npm` 与 macOS 解耦。
- **安卓依赖下载加固**（`android/build.sh`）：`mlkit-deps.txt` 的 AAR/JAR 依次尝试 6 个镜像（dl.google.com、maven.google.com、repo1.maven.org、repo.maven.apache.org、maven.aliyun.com/repository/google、central），每镜像最多 3 次退避重试（3/6/9 秒），404 直接换源、失败打印 URL 与 HTTP 码。
- **发布链路观察**：npm 新包首次发布后会短暂出现 `0.0.0-stage` 占位版本（`stub: true`），属异步处理延迟而非待审；待 `dist-tags.latest` 变为正式版本后再触发 npmmirror 同步即可。
- 版本 v1.45.9（versionCode 145）；测试计数不变（逻辑 305、UI 冒烟 221）。

### 10.31 桌面端离线识图全链路 + 审计缺陷修复（v1.46.0）

- **桌面端离线 OCR**：`assets/js/node-ocr.js` 提供跨平台零依赖驱动（Windows WinRT `Windows.Media.Ocr`、macOS Apple Vision、Linux Tesseract CLI），Electron `main.js` 注册 `ocr-available` / `ocr-image` IPC，`preload.js` 暴露 `window.electronOcr`；`ui.js` 的 `hasOfflineOcr()` / `runOfflineOcr()` 统一安卓与桌面两端。
- **离线识图版面增强（`importer.js`）**：`detectOcrCells` 彩色课程卡片连通域、`fitOcrDayColumns` 等距网格补列、单字/繁体/英文星期表头、`splitOcrLineByCols` 跨列拆分、`detectOcrSectionTimes` 竖排作息时间、中文连节（`第一二节` → 1–2）与同行 `地点 · 教师` 拆分；`prepareOcrImage` 自适应放大 + 深色截图反相 + 高光锚定墨迹增强。
- **交互**：AI 识图失败自动回退离线 OCR、独立「离线识别」按钮、拖拽与 `Ctrl+V` 粘贴识别、写入前内联修改/剔除课程；安卓 `SakuraBridge.ocrImage` 后台线程解码、宽高独立缩放并回传词级坐标 `els`。
- **缺陷修复**：`store.normalize` 保留 `night` 主题；`main.js` 的 `checkReminder` 改用 `D.dayOccurrences` + 合并连堂、尊重 `endReminder` / `endLeadMinutes`、走 i18n、只清非今日记录；`D.nowState` / `UI.tick` 与 `D.toICS` 支持 `overrides`；`dragBlock` 节次上限改用当前作息长度；`ai.js` override 改用 `D.parseYMD` / `D.sessionSpan`；`sw.js` 补缓存 `feedback.js`、`vendor/qrcode.js` 且仅导航请求兜底 `index.html`；`serve.js` 与安卓 `MainActivity` 增加目录穿越拦截、MIME 补全与二进制资源不设 UTF-8；Electron 外链仅放行 `http/https`。
- 版本 v1.46.0（versionCode 146）；逻辑 309 → 315（domain 77 → 80、store 16 → 18、i18n 26 → 27），UI 冒烟 224 不变；文档同步 README / README.en / CONTRIBUTING / BUILDING / ARCHITECTURE（§7、§10.6、§10.31）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

### 10.32 应用内更新多源加速、断点续传与 GitCode 同步（v1.46.1）

- **背景**：接入离线 OCR 后 APK 增至约 13 MB，而应用内更新仅直连单一 GitHub Release 地址，国内网络频繁断连且无断点续传与超时切源。
- **前端与桥（`ui.js` / `native.js`）**：`buildApkMirrors(tag, directUrl)` 依次生成「GitCode 国内源 → gh-proxy / ghfast / ghproxy.net → GitHub 直连」；`native.js` 新增 `downloadUpdateMulti`、`cancelUpdateDownload`、`openExternalUrl`（兼容旧桥），`onUpdateProgress` 透传 `speed` / `source`；更新弹窗展示下载速度、当前线路与「取消下载」，失败后提供「浏览器下载」兜底。
- **安卓原生下载器（`SakuraBridge.java`）**：重写为 `.part` 临时文件 + HTTP `Range` 断点续传，每源最多 2 次尝试，建连 10 秒 / 读超时 15 秒，连续 10 秒均速 `< 16 KB/s` 自动保留进度切源；手写最多 6 跳重定向（支持跨协议）；校验 `Content-Type`（拒 `text/html`）、长度与 ZIP 魔数 `PK\x03\x04` 后重命名；`openExternalUrl` 校验 `http/https`。
- **CI 同步**：新增 `tools/sync-gitcode.mjs` 并在 `ci.yml` 的 `build-android` 接入 `Publish APK to GitCode Release`（未配置 `GITCODE_TOKEN` 时自动跳过，`continue-on-error: true`）。
- 版本 v1.46.1（versionCode 147）；逻辑 315 → 319（i18n 27 → 28、native 17 → 20），UI 冒烟 224 → 227。

### 10.33 教务直连与文件智能导入全面加固（v1.46.2）

- **教务直连（`MainActivity.java` / `edu.js` / `ui.js`）**：修复 `onReceivedSslError` 提前 cancel 导致点「继续访问」无效；抓取 HTML 先剥离 `<script>`/`<style>`/`<svg>` 并优先排列含课表特征的 iframe；所有教务协议均开启抓取，强智/新正方接口异常时回退解析已打开页面或抓到的 JSON；`parseTableGrid` 展开 `rowspan`/`colspan` 解决左侧合并列与跨节合并单元格错位；`parseCellCourses` 防止「实验」课程名被误判为教室；`parseServiceHallCalendar` 兼容 `<div class="fc-event">`。
- **文件智能导入（`importer.js`）**：`.docx` 接入 `mammoth.convertToHtml` + `htmlTablesToRows` 识别表格课表；Excel 展开 `ws['!merges']` 并遍历全部工作表；`parseGrid` 扫描前 12 行、支持 `星期天`/单字表头/中文节次，合并去重比对周次；`parseCellAll` 支持一格多课、单双周与单教师；PDF 教务列兼容全角括号与单双周；`bufToText` UTF-8 失败自动回退 GB18030。
- 版本 v1.46.2（versionCode 148）；逻辑 319 → 328（importer 36 → 40、edu 44 → 48、i18n 28 → 29），UI 冒烟 227 不变。

### 10.34 导入全流程交互体验升级（v1.47.0）

- **统一预览与核对（`ui.js` / `app.css`）**：`analyzePreviewCourses` 检测时间冲突、缺教室、周次待核对课程并标黄置顶；`renderPreviewListHtml` 为图片、教务、文件（PDF/Word/Excel/TXT）与 CSV 提供统一可编辑预览与内联星期/节次/周次编辑面板。
- **减负与容错**：预览作息选择收拢为折叠摘要，支持「覆盖当前课表」与「撤销本次导入」；向导第 1 步内置开学日期直选、快捷周一、非周一自动对齐提示与「直接完成」。
- **入口简化与教务高亮**：教务卡片突出「选择学校」并折叠协议高级区，文件选区支持自动分流图片与 CSV；Android `MainActivity` 在教务 WebView 内轮询检测课表/接口，命中后右上角按钮变绿提示「已检测到课表 · 点此导入」。
- 版本 v1.47.0（versionCode 149）；逻辑 328 → 329（i18n 29 → 30），UI 冒烟 227 → 234。

### 10.35 文件/图片卡片彻底合并与上课通知全面优化（v1.47.1）

- **导入页合并**：合并「智能识别课程表」与「识别课表图片」为单张「智能识别课程表（文件 / 图片）」卡片，保留离线识别按钮与 AI 引导提示。
- **上课通知（Android + JS）**：`AlarmScheduler` 优先走 `setAlarmClock` 穿透 Doze、`scheduleSnooze` 支持 5 分钟稍后提醒；`BootReceiver` 增监 `TIME_SET`/`TIMEZONE_CHANGED`/`SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`；`ReminderReceiver` 按 `date|session` 稳定 `notifId` 防堆叠并增「5 分钟后再提醒」；`ReminderActivity` 增「5 分钟后再提醒」、实时时钟与 60 秒自动超时；`native.js` 修复 `lead=5` 重复排 `|island` 与早报连堂合并。
- 版本 v1.47.1（versionCode 150）；逻辑 329 → 331（i18n 30 → 31、native 20 → 21），UI 冒烟 234 → 235。

### 10.36 编辑课程编排与课程详情「此后停课」（v1.47.2）

- **编辑课程优化**：`renderModal` 打开编辑课程弹窗时不再自动聚焦 `#form-name`（防止移动端一进入即弹出软键盘遮挡页面）；`courseModal` 调整为「顶部实时预览 → 课程名 → 教师/常用地点双列并排 → 时间段 → 颜色 → 备注」的紧凑编排。
- **课程详情「此后停课」与快捷栏**：`domain.weekOccurrences` 与 `store.js` 新增 `session.stoppedFrom` 字段；课程详情底部原文字行升级为三列胶囊快捷栏（`提前一周` / `推后一周` / `此后停课` 或 `恢复上课`），点击「此后停课」可选择「虚化保留」（从当前周起周视图虚化带删除线、排除提醒/今日/日历、支持一键恢复）或「直接删掉」（移除当前周起后续周次）。
- 版本 v1.47.2（versionCode 151）；逻辑 331 → 333（domain 80 → 81、i18n 31 → 32），UI 冒烟 235 → 241。

### 10.37 导入重构、2 步向导、移除全屏提醒与停课边界修复（v1.48.0）

- **导入导出页重构**：顶部三段 Tab（`导入课表 / 分享与导出 / 备份与恢复`）并移除课数/时间段统计胶囊，CSV 合并进智能识别单卡（含模板按钮与折叠粘贴区）；识别报错与课程预览统一弹窗化（`import-feedback` / `import-preview`）。
- **2 步导入后向导**：第 1 步新增「现在是第几周」反算第 1 周周一与实时回显，移除冗余跳转；第 2 步提供常见作息模板、按时段大课间生成、逐节修改「同步顺延本时段后续节次」开关与重叠/少节红标校验。
- **精简与修复**：彻底移除前后端与 Android `ReminderActivity` 全屏提醒功能；修复 `stoppedFrom` 混入今日页临时取消、今日页停课周次偏差、单双周停课前一周淡化残留、`shiftCourse` 未同步平移 `stoppedFrom`。
- 版本 v1.48.0（versionCode 152）；逻辑 333 → 332（store 19、i18n 33、native 18），UI 冒烟 241 → 230。

### 10.38 全局 UI 手感精修、设置瘦身、WakeUp 迁移与锁屏壁纸导出（v1.49.0）

- **全局 UI 与原生手感**：顶栏按页面做减法；周视图今日列头胶囊高亮、正在上课柔和边框（`.is-now`）、周末无课自动 5 列（`autoHideWeekend`）；底部导航轻毛玻璃 + 淡色胶囊底 + 4 图标弹性微动效；课程详情抽屉跟手下拉关闭；明日预告可点击直达详情；顶栏极简「今」胶囊。
- **设置瘦身与冗余清理**：合并「外观与显示」「提醒与权限」（缺权限显示徽标），精简「触感与开关」，移除搜索设置框、周视图底部统计胶囊与残留 `clockView`。
- **WakeUp 迁移与个性化**：`importer.js` 支持 `.wakeup_schedule` 迁移解析；升级 `export-image` 锁屏壁纸（9:19.5 自动留时钟区）导出弹窗、4 套预设课程色盘与本地 `.ttf/.otf` 自定义字体。
- 版本 v1.49.0（versionCode 153）；逻辑 332 → 334（importer 41、i18n 34），UI 冒烟 230 → 237。

### 10.39 教务防卡死与识别强化、ICS/规则热更新及后台更新下载（v1.50.0）

- **教务防卡死与手动辅助（`MainActivity.java`）**：新增顶部进度条、11 秒慢加载校园网/VPN 提示与 HTTP/HTTPS 切换、临时隐藏 WebView 修复 `onCreateWindow` 白屏、放行微信/企微/钉钉认证协议、同域 SSL 记忆、不对 401/403 覆盖错误页、清缓存重登与「手动点选」课表区。
- **教务识别与生态融合（`edu.js` / `importer.js` / `schools.js` / `rules/schools.json`）**：跨 `iframe` 最新响应覆盖、URP/树维/青果/金智字段、视觉坐标定位（`parseVisualGrid`）、JSON+DOM 交叉补全、AISchedule 兼容层、本地脱敏样本导出、`.ics` 日历导入与学校规则云端热更新。
- **后台更新与自动预下载（`SakuraBridge.java` / `native.js` / `ui.js`）**：支持「后台下载」+ 通知栏进度条/下载完成一键安装、本地同版本 APK 缓存复用与旧包清理、Wi-Fi 自动静默预下载（设置可开关）。
- 版本 v1.50.0（versionCode 154）；逻辑 334 → 339（importer 42、edu 50、schools 10、i18n 35），UI 冒烟 237 → 240。

### 10.40 桌面小组件、上课自动静音、考试倒计时、作业备忘、请假计数与双人空课对比（v1.51.0）

- **Android 4×2 桌面小组件与上课自动静音**：`AndroidManifest.xml` 重新启用 `WidgetProvider` 并增加 `ACCESS_NOTIFICATION_POLICY`；`SakuraBridge` 暴露 `status().dnd` 与 `openDndSettings()`；`AlarmScheduler` / `ReminderReceiver` 支持 `|mute_on`/`|mute_off` 勿扰静音与恢复。
- **考试安排 / 作业备忘 / 请假考勤**：`store.js` 扩展课程 `exam`、`tasks`、`attendance` 字段与归一化；`native.js` 增加考前 60 分钟闹钟；`ui.js` 在课程详情新增三折叠扩展区、周视图课程块右上角 `.task-dot`、今日页考试倒计时与待办勾选清单。
- **双人空课对比**：`ui.js` 在「我的课表」底部增加「双人空课对比」入口及 `compareModal`，支持双表同周空课网格高亮与节数统计。
- 版本 v1.51.0（versionCode 155）；逻辑 339 → 342（store 20、native 19、i18n 36），UI 冒烟 240 → 247。

### 10.41 全局线性马达触感、微动效反馈与稳定性修复（v1.52.0）

- **线性马达分级触感**：`SakuraBridge.java` 新增 `hapticKind(kind, level)` 支持 `tick`/`click`/`heavy`/`success`/`error` 五档语义波形；`ui.js` 全面接入课程块、导航、开关、拖拽、待办勾选、考试保存与表单校验触感。
- **按压回弹与极淡柔光涟漪**：`app.css` + `ui.js` 新增全局弹簧按压微缩、约 6.5% 透明度落指柔光涟漪、开关果冻拉伸、待办勾选弹簧、表单缺项抖动、拖拽浮起与 Toast 弹簧入场，并提供「动态反馈」独立开关。
- **稳定性审计修复**：修复 `AlarmScheduler.cancel()` 漏设静音 Action、`|mute_on`/`|mute_off` 误走 `setAlarmClock`、`store.duplicateCourse` 浅拷贝共享考试/作业/考勤、关闭弹窗提醒时自动静音不生效及考试时间本地解析边界。
- 版本 v1.52.0（versionCode 156）；逻辑 342 → 345（store 21、native 20、i18n 37），UI 冒烟 247 → 250。

### 10.42 高校教务直连库扩充至 428 所（v1.53.0）

- **开源社区教务库聚合**：新增 `tools/sync-schools.mjs`，从 `ShiGuangSchedule/shiguang_warehouse`（MIT）与 `ThaiCao/WakeupSchedule_Kotlin`（Apache-2.0）抓取、清洗去重并自动识别协议类型，将内置直连教务高校从 9 所扩充至 **428 所**（总目录 1490 所），同步写入 `assets/js/schools.js` 与 `rules/schools.json`。
- **选校弹窗优化**：`ui.js` 按省份或搜索浏览时优先展示带直连教务地址的高校，并在顶部显示已收录直连学校数。
- 版本 v1.53.0（versionCode 157）；逻辑 345 → 346（i18n 38），UI 冒烟 250。

### 10.43 开源 287 所高校专属抓取脚本兼容引擎与通用兜底（v1.54.0）

- **MIT 协议兼容与按需拉取**：在 `schools.js` / `rules/schools.json` 中为 287 所高校写入 `edu.adapter` 路径；`edu.js` 新增 `fetchShiguangAdapterScript`（多源镜像 + 路径安全校验）与 `parseShiguangResult`（统一转为樱花课程/作息/开学日结构）。
- **Android 教务 WebView 兼容层与自动兜底**：`MainActivity.java` 注入 `shiguangBridge` / `AndroidBridge` / `shiguangBridgePromise` 桥接（映射原生 AlertDialog / 单选学期 / 输入框 / 数据回传），并在脚本拉取失败、执行异常或点击「改用通用抓取」时自动无缝回退至内置通用教务抓取引擎。
- 版本 v1.54.0（versionCode 158）；逻辑 346 → 348（edu 51、i18n 39），UI 冒烟 250。

### 10.44 界面细节回调与主流课程表软件统一导入（v1.55.0）

- **界面回调**：底部导航栏恢复清爽实底（去除毛玻璃与选中选项胶囊色块，保留 4 图标弹性动画）；课程块课名移除过重加粗恢复原状；个人页顶部恢复设置搜索框（`#set-q`）与关键词过滤。
- **主流课表软件导入**：`importer.js` 新增 `parseThirdPartySchedule`，自动识别 WakeUp（`.wakeup_schedule`）、拾光课程表、小爱课程表、超级/纯纯/嘎嘎课程表（`.json`）与通用日历（`.ics`）；导入页新增「从主流课程表软件导入」专属卡片。
- 版本 v1.55.0（versionCode 159）；逻辑 348 → 350（importer 43、i18n 40），UI 冒烟 250 → 251。

### 10.45 全量体检修复：OCR 双引擎兼容、空课对比入口与 WebDAV 加固（v1.61.0）

- **离线 OCR 双引擎**：`importer.js` 的 `ocrNormDigits` / `ocrClean` 归一化 WinRT 把连字符认成「一」的误识，同列聚块阈值放宽至 2.4 倍行高；`node-ocr.js` 的 macOS 可用性检测验证 Vision 可编译、`ocrAvailable()` 只缓存成功、输出解析取最后一行合法 JSON。
- **对比弹窗去重**：`compare-pair`（双人空课对比 `compareModal`）与 `compare`（多课表对比 `compareSchedulesModal`）分流，`open-compare` 与 `open-compare-multi` 对应两个入口，补 `data-cmp` change 处理。
- **WebDAV 安全与反馈**：密码经 `SakuraSecret.getWebdav/setWebdav` 走 Keystore / safeStorage / sessionStorage 独立槽并迁移清除旧明文；文件名防 `../` 路径穿越；`setMsg` 动态取状态节点；`sw.js` 补 `webdav.js` 且 `tools/check-docs.mjs` 校验离线资源清单完整性。
- **Android 快捷方式资源**：`shortcuts.xml` 的 `shortcutShortLabel` / `shortcutLongLabel` 必须是 `@string/...` 资源引用，不能直接写中文字面量（aapt2 会报 incompatible with attribute reference）。
