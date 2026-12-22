# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions use
[Semantic Versioning](https://semver.org/) loosely while the project is WIP.

## [Unreleased]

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

[Unreleased]: https://github.com/Matchalove666/sakura-schedule/compare/v1.45.3...HEAD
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
