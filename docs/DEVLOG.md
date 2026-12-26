# 制作历程 · Development log

> 这个仓库没有从第一天开始的 git 历史（当前快照是直接整理的工作树）。下面的时间线来自
> 文件修改时间、版本号、README/CHANGELOG、`.shots` 截图命名和源码内容。
> **有文件证据的写“证据”，根据文件名/顺序推断的写“推断”**；不把推断写成事实。
> 另一轮 AI 的对话内容我看不到，只能看到它留在磁盘上的这些痕迹。

---

## 0. 起点（2026-11-17）

目标不是做一个完整商业课表，而是「几个人自己用」的本地优先课表：

- 参考 `WakeUp课程表` 的开源课表模型与一份静态逆向规格书；
- 没有账号、广告、云端、支付、推送；
- 先做网页，再把提醒/日历/文件交给 Android 壳；
- 数据尽量可迁移：CSV、ICS、JSON、分享码。

第一版的几个核心抽象：

- `schedule 1—N course 1—N session`，`session` 带已展开的 `weeks`；
- `override` 用 `sessionId + date` 表示「只改这一次」；
- `occurrence` 把「某一天的一次课」算出来，周视图/今日/提醒/日历共用；
- `domain.js` 保持纯逻辑，可在 Node 里单测。

---

## 1. 网页版与 APK（2026-11-17 白天）

**证据**

- `tests/domain.test.js`、`tests/ui-smoke.js`、`tools/cdp.mjs` 都是这一阶段的产物。
- Android 壳最初是 6 个 Java 类：`MainActivity`、`TideBridge`、`AlarmScheduler`、
  `ReminderReceiver`、`BootReceiver`、`CalendarSync`。
- 没有 Gradle，构建链是 `aapt2 → javac → d8 → zip → zipalign → apksigner`。
- 踩过的坑：`aapt2 link -A assets` 在 Windows 上写出反斜杠资源路径，AssetManager
  认不出；改成构建后用 `zip` 单独加 assets。JS 桥的权限/`startActivity` 必须回 UI 线程。

**结果**

- 周视图、今日、时钟、课程/多时间段、冲突分道、CSV/ICS/JSON/分享码。
- 单次临时调课：`move` / `cancel`，周视图出现斜纹「临时」块。
- APK：精确闹钟、高优先级通知、写入本地「潮汐课表」日历、开机重排、文件导出。

---

## 2. v1.1：把原版设置搬回来（2026-11-17 晚）

**证据**

- `docs/REA-NOTES.md` 记录了 REA 6.8 CLI、apktool 3.0.2、JADX 1.5.1 的分析结果。
- 原 APK：`com.suda.yzune.wakeupschedule` 6.2.10，`CN=YZune`。
- `TableConfig` / `ScheduleStyleConfig` 的 30 个外观字段、103 条 `setting_*` 文案。

**变化**

- 每张课表独立的 `style`：高度、圆角、透明度、课程/表头字号、三种颜色、颜色叠加、
  居中、网格/虚线、显示时间/地点/教师/备注、@ 前缀、非本周透明度、详情时间条、
  下方留白、深色覆盖。
- 显示范围：`weekFrom/To`、`sectionFrom/To`、`dayFrom/To`；周视图会裁剪块并重新分道。
- 30+ 功能开关、中文/English、12/24 小时制。
- 下课提醒、通知常驻、振动、Android 通知 `head`/extras。
- 版本 `1.1.0`。

**没搬**

- 周日开头/任意周起始日、背景图片、桌面小组件、节假日调休、动态取色、防烧屏。

---

## 3. 第二轮迭代（2026-12-05 19:32 → 12-06 00:48）

> 这一段的工作树来自后续一轮迭代；以下按文件 mtime 与 `.shots` 命名还原。
> 具体对话/设计动机无法从仓库看到。

| 时间（CST） | 证据 | 推断/结果 |
|---|---|---|
| 12-05 19:32–19:36 | `m-home.png`、`m-320/360/412.png`、`m-clip.png` | 手机宽度适配、底部导航/横向滚动排查 |
| 12-05 20:04 | `assets/css/day-font.css` | 加入 Parisienne 花体星期标签（OFL 子集） |
| 12-05 22:57–22:58 | `vivid-62.png`、`final-vivid.png` | 色块浓度/鲜艳度调参 |
| 12-05 23:04–23:07 | `dim-check.png`、`future-dim.png` | 非本周课程淡化检查 |
| 12-05 23:27–23:33 | `assets/js/ai.js`、`ai-flow/config/fab/tag.png` | AI 助手：配置 → 对话 → 变更清单 → 应用/撤销 |
| 12-05 23:51–23:56 | `sakura-week.png`、`theme-cards.png`、`sakura-v2.png` | 樱花主题、主题卡片 |
| 12-06 00:11–00:17 | `boost-test.png`、`sakura-v3.png`、`vivid2.png` | 主色/跟随比例/饱和度继续调 |
| 12-06 00:24 | `domain.js`、`i18n.js`、`store.js` | 色盘/饱和度/色块浓度进入每张课表的 style；i18n 词条更新 |
| 12-06 00:26 | `ui.js` | 设置改成列表 + 二级页；AI 面板；色盘 UI |
| 12-06 00:44–00:48 | `dist/ios`、`dist/pwa`、`tools/raster.mjs`、`sw.js`、`index.html` | PWA 图标/启动图、iOS AppIcon 包、单文件/APK 重建 |
| 12-06 11:04–11:08 | `main.js`、`preload.js`、`package.json`、`build/icon.ico`、`release/` | Electron 桌面壳、安装包/portable 尝试（WIP） |

**版本**

- `1.5.3`，APK 显示名「樱花课程表」，包名仍是 `fun.tide.schedule`。
- 当前默认主题 `sakura`；UI 品牌「樱花课程表 / SAKURA SCHEDULE」。
- 设置页从长面板改为「搜索 + 分组列表 + 二级详情」。

**测试**

- 逻辑测试 34 项通过。
- UI 冒烟 29 项：原先的「取消后没有临时块」会在日期变化后误判，因为 `openOverride`
  选中的是未来某一次（12/10），而测试仍看第 11 周；已改为按 `slot.date` 的周渲染，
  并只检查目标 session。
- 没有 AI/Electron/PWA 的自动化测试。

---

## 4. 设计取舍

1. **WebView/Electron 壳而不是全原生**：网页、PWA、Android、桌面共用 HTML/CSS/JS；
   只有系统能力交给壳。代价是性能/系统集成天花板，以及 Electron 的 CORS/通知差异。
2. **localStorage 而不是 SQLite**：零后端、零依赖、单文件可带走；代价是没有事务、
   卸载即丢、跨设备靠备份。
3. **AI 只提案不自动落库**：`preview → confirm → apply/undo`，避免模型幻觉直接改数据。
4. **Key 只存本地**：不经过本项目服务器；但明文 `localStorage`、备份可能带出，
   属于已知安全缺口。
5. **debug 签名**：方便 sideload，不适合正式分发。
6. **单次 override 与 occurrence**：所有视图/提醒/日历共用一份计算结果，避免不一致。

---

## 5. 当前状态（v1.63.3，2026-12-26）

- 能跑：网页 / PWA / Android（WebView 壳 + 原生桥）/ Electron 桌面壳源码；逻辑测试、UI 冒烟与安卓原生纯逻辑测试（`npm run test:android`，需 JDK）全部通过（数量以 `npm test` / `npm run test:ui` 实际输出为准），`npm run build` 单文件构建通过。
- 已统一：品牌、包名 `cn.sakura.schedule`、存储键 `sakura.db.v1`、分享码 `SAKURA1-`；简中 / 繁中 / English 三语界面（含软件名与桌面图标名）；四套主题（暮砂 / 樱花 / 素雅 / 深色）。
- 能力清单、导入导出、提醒、同步、AI、离线 OCR 等现状与最新缺口以 [`HANDOFF.md`](HANDOFF.md) 为准（本节只留一句话状态，不再逐条罗列，避免再次过期）。
- 不完整：AI 助手（实验；网页端受 CORS 限制）、Electron（保存文件桥 + AI 透传桥，无自动更新 / 通知）、iOS（仅图标包）、正式 release 签名、纯网页版离线 OCR、账号同步需自部署 `server/`。
- 文档规则：活文档不写死测试数量，以实际输出为准；`node tools/check-docs.mjs` 在 CI 校验版本号一致性与残留硬编码（见 `BUILDING.md` §10）。

---

## 6. 如果要继续

优先顺序建议：

1. Android 真机持续验证（通知/日历/文件/AI 桥/应用内更新），补 release 签名；
2. iOS 是否做原生 App 的产品决策；
3. 再考虑周日开头、背景图、动态取色、桌面小组件恢复。

---

## 7. v1.6.0 → v1.18.4（2026-12-06 → 12-07）

> 以下内容来自 `CHANGELOG.md` 与提交记录（有据），非逐条记忆。

- 版本号推进到 `1.18.4`，Android 版本 `versionCode=64`。
- 已完成（相比 v1.6.0 快照）：节假日/调休、今日页天气、起始日设置、版本更新公告、桌面小组件、防烧屏、PWA/Electron 一键打包脚本、AI Key 从备份剥离、系统级上课提醒/灵动岛/原子岛（vivo superx）、时钟页入口隐藏（保留代码）。
- 测试基线提升到 68 项（domain 44 + AI 14 + 节假日 10），随后在 v1.19.0 提升到 103 项。
- 品牌：产品/UI/日历/构建产物统一为「樱花课程表」，且代码包名 `cn.sakura.schedule`、存储键 `sakura.db.v1`、分享码前缀 `SAKURA1-` 也已统一（历史名 Tide / 潮汐课表仅保留在文档与历史记录）。
- 仍待办：AI 硬化（桌面桥/网络错误测试）、真机验证、正式签名、iOS 原生 App、背景图/动态取色。
- 详细逐版本改动见 [`CHANGELOG.md`](CHANGELOG.md)。

---

## 8. v1.19.0 → v1.19.1（2026-12-08 → 12-09）

**证据（提交记录与 CHANGELOG）**

- 2026-12-08：三语支持（新增繁體中文）、消除中英混杂、软件名随语言切换（桌面图标名 + 启动页 + 元信息）。
- 2026-12-08：去掉精确闹钟权限与入口（`SCHEDULE_EXACT_ALARM`），权限引导只留通知；通知权限弹窗按实时状态判断，修复覆盖升级后不再弹的问题。
- 2026-12-08：默认 13 节课表；导入后周次立即刷新；应用内更新检测 + APK 下载安装（新增 `ApkProvider` 与 `REQUEST_INSTALL_PACKAGES`）；日期滚轮改造。
- 2026-12-08 → 12-09：PDF 导入按星期列重建文本（`pdfToColumnText`），修复课程号分割失败/解析 0 门课与节次映射错误；非本周淡化收窄为紧邻下周。
- 2026-12-07 → 12-08：AI Key 改系统密钥库/钥匙串（Android Keystore / 桌面 safeStorage / 网页会话级）；IndexedDB 为主 + localStorage 兜底 + 配额预警；内部标识 `Tide*` → `Sakura*`；Electron 三平台 CI 构建矩阵。
- v1.19.1（2026-12-09）：修复应用内更新下载完成后卡在「正在下载」的问题。
- v1.19.2（2026-12-09）：默认节次时间调整——下午第 5–9 节整体提前 30 分钟
  （第 5 节 13:30 开始、第 9 节 18:00 结束，第 10 节 19:00 不变）。
- v1.19.3（2026-12-09）：第 6 节调整为 14:30–15:15（14:30 开始），第 7–9 节不变。
- v1.20.0（2026-12-09）：新增节次预设版本迁移（`SECTIONS_REV` + `sectionsPreset`），
  已有课表在升级后自动跟随新默认节次，用户自定义过的节次不被覆盖；测试 103 → 109。
- v1.20.1（2026-12-09）：入场页按语言首帧直出（不再先闪简中）、修正三语排版与换行、
  顶部加白色渐变遮罩。
- v1.21.0（2026-12-09）：新增滚轮式「课程时间」设置（总节数 + 每节起止）与课程表图片识别；
  识别/导入自带作息时自动写入课表并让课程与时间对应；测试 109 → 117。
- v1.21.1（2026-12-09）：修复节数加太多导致时间倒序、减节数后课程越界、图片识别作息表
  覆盖不足仍被采用、默认周次固定 18、英文界面残留中文、未保存草稿残留；测试 117 → 120。
- v1.21.2（2026-12-10）：连堂课合并提醒——同一天同一门课的多段相邻节次只在第一节提醒
  一次、下课只在整段结束时提醒；新增 `D.mergeAdjacentSessions()`；测试 120 → 126。
- v1.22.0（2026-12-10）：新增可选的「账号与同步」。客户端 PBKDF2 派生 authKey/encKey，
  服务端只存 verifier 与 AES-GCM 密文；恢复码包裹 encKey 以便忘记密码时找回；
  新增 `server/`（Worker + D1）与 `sync.js`/`sync-crypto.js`；测试 126 → 159。

**测试与质量**

- `npm test` 从 68 提升到 **103 项**（新增 store 8、importer 10、i18n 7、secret 8；domain 44 → 46）。
- CI 最近 10 次运行全部成功；Release v1.19.1 含 APK 与 Win/macOS/Linux 三平台桌面包。

**本次文档校准（2026-12-09）**

- 发现文档数字互相矛盾：README 94 项、CONTRIBUTING 48 项、HANDOFF 68 项、ARCHITECTURE 44/90 项，实际 103。
- HANDOFF 快照停留在 v1.18.4，未记录 v1.19.0 的品牌统一、持久化与安全改造。
- 已在 `BUILDING.md` §10 与 `CONTRIBUTING.md` 将**文档同步升级为强制规则**，并把全部文档校准到 v1.19.1 / 103 项。

---

## 9. v1.34.0：AI 请求层硬化与桌面 AI 桥（2026-12-18）

**证据（提交记录、CHANGELOG、代码）**

- `assets/js/ai.js`：请求层重构为 `requestOnce` + `request` 重试包装；三端统一超时（网页 60s / Android 桥 155s），
  网络错误、超时、HTTP 429/5xx 自动重试 1 次（4xx 不重试），错误按原因分类（Key 无效、接口地址不存在、
  请求过于频繁、模型服务不可用、请求超时、网络失败）。
- `main.js` / `preload.js`：新增 `ai-request` 主进程透传（`window.electronAi.request`），桌面端 AI 绕开 CORS。
- `tests/ai.test.js`：14 → 24 项（新增网络错误、超时、重试、错误分类、桌面桥路由 10 项）。
- 文档同步：逻辑测试 211 → 221，README / README.en / CONTRIBUTING / ARCHITECTURE / HANDOFF / DEVLOG / USER_GUIDE / SECURITY 一并校准。

---

## 10. v1.34.1 → v1.34.2（2026-12-18 → 12-19）

- v1.34.1：导入页界面清晰化（结果卡与下方卡片留距、节次选项单选圆点、教务协议胶囊按钮、可点按钮可见边框）。
- v1.34.2：版本检测加 15s 超时 + jsDelivr 备用源（`api.github.com` 不可达时仍可检测）；点「发现新版本」直接打开
  应用内更新弹窗（WebView 里 `window.open` 外链不可用）；手动检测发现新版本直接弹窗；UI 冒烟 93 → 94。

---

## 11. v1.34.3（2026-12-19）

- **UI 冒烟纳入 CI**：`.github/workflows/ci.yml` 新增 `ui-smoke` job（`windows-latest` + 无头 Edge），运行 94 项界面交互断言；失败会让 CI 变红（与构建并行，不阻塞产物发布）。
- 新增 `tools/ui-test.mjs` 作为跨平台入口：自动起 `serve.js` → 调 `tools/cdp.mjs` 跑 `tests/ui-smoke.js` → 打印通过/失败数，有失败或求值抛错时非零退出；不再依赖 POSIX 的 `EXPR_FILE=...` 写法。
- `tools/cdp.mjs` 支持自动查找 Edge / Chrome（`SAKURA_BROWSER` 可覆盖），求值抛错时非零退出。
- 测试数不变（逻辑 221、UI 冒烟 94）；文档同步 6 处「不在 CI」表述，HANDOFF P1 移除「UI 测试纳入 CI」并记入已完成。

---

## 12. v1.34.4（2026-12-19）：模拟器深度核查与修复

用 `D:\android-build` 的 AVD（sakura，Android 14）装 v1.34.3 APK，用 adb 输入 + uiautomator + WebView CDP 走查：
更新公告 / 权限审计、四个标签页、设置各子页、加 / 改 / 删课程、单次调课、搜索、课表切换与新建、分享码生成与导入、
CSV 导入（好 / 坏）、JSON 备份与恢复（好 / 坏）、导出 CSV / ICS / 分享图片、日历同步（写入 8 周）、测试通知、
版本检测、教务登录覆盖层（真实暨大 CAS 页）与其中的返回键、主题切换、节次滚轮等。

发现并修复：
- 系统返回键在任意子页 / 弹层直接退出应用（`onBackPressed` 只看 `web.canGoBack()`，而 SPA 不写历史）。
  改为调用 `SakuraUI.androidBack()`：弹层 → 设置子页 → 周视图 → `exit`。
- **AI 在 Android 上完全不可用**（v1.34.0 引入）：`const bridge = AndroidSakura.aiRequest; bridge(...)` 脱离接收者调用，
  WebView 抛 `Java bridge method can't be invoked on a non-injected object`。改为 `global.AndroidSakura.aiRequest(...)`。
- 点「再加一个时间段」后弹层滚回顶部并自动弹键盘（`renderModal` 每次重绘都聚焦课程名 + 丢失滚动位置）。
- i18n：缺「系统密钥库加密保存，不进备份」「1 节临时取消」；英文单复数 `1 periods / 1 courses / 1 wks / 1 changes`。
- 坏 CSV（0 门课）仍显示「写入当前课表」按钮，点击提示「已写入 0 门课」。
- 无效分享码 / 坏 JSON 备份把 `atob`、`JSON.parse` 的英文异常原样弹给用户。
- 移动端 toast 固定在 28px，遮挡底部导航文字。

观察未改（设计取舍 / 低优先级）：连续「再加一个时间段」默认都是周一 1–2 节，容易自冲突；今日页顶部「周末，没有课」
与下方已取消课程并列；导出 CSV 同名时保存为「xxx (1).csv」但提示文字不带序号。

---

## 13. v1.35.0（2026-12-19）：课表背景图

- 设置项：`settings.bgImage`（压缩后的图片 data URL，≤700KB；`normalize()` 只接受 `data:image/(png|jpeg|webp);base64,…`）、
  `settings.bgDim`（遮罩浓度 0–85，默认 62）。
- 外观与配色页新增「课表背景图」分区：选图（`pick-bg` → canvas 缩到 ≤1024px JPEG）、预览、遮罩滑块（实时改 `--photo-dim`）、移除。
- 周视图课表板加 `.board.has-bg`，`--board-photo` / `--photo-dim` 内联变量 + `linear-gradient(color-mix(--board-bg dim), …)` 叠层；
  顺手把两处覆盖 `background` 简写的规则改成 `background-color`，否则 `background-image` 会被重置为 none。
- 测试：store 15 → 16（data URL 校验 + 遮罩夹紧）、UI 冒烟 100 → 105（入口、压缩保存、计算样式含背景图、预览/移除）；
  逻辑合计 224 → 225。
- 动态取色仍留在 HANDOFF P2。

---

## 14. v1.35.1（2026-12-19）：背景图选图 / 云同步修复

- 复机验证 v1.35.0 时发现两个 bug：
  1. 系统照片选择器选完图，背景图没变：`sakura:resume` 在返回时对设置页 `render(true)`，把设置页里的
     `<input type="file" id="bg-file">` 换掉，Chromium 把选图结果交给已被移除的旧元素 → `change` 不触发。
     修复：`ensureBgInput()` 把 input 挂在 `body`（不随 `#app` 重绘销毁）；实测真机 WebView 选图后立即生效（26619 → 16323 字节）并强杀重启后仍在。
  2. 设背景图后云同步必失败：上传 `exportJSON()`（含 ≤700KB 背景图）加密后超过服务端 256KB 上限 → 413「备份太大」。
     修复：`SakuraSync.cloudPayload()` 上传前删除 `settings.bgImage`；`download()` 与找回流程在 `importJSON` 后补回本机原有背景图；账号页同步说明同步更新。
- 另：切后台 / `pagehide` 立即 `Store.flush()` 落盘 IndexedDB，减小 250ms 合并窗口被强杀丢最后一次改动。
- 测试：sync 13 → 14、UI 冒烟 105 → 106（选图 input 挂在 body、重绘后仍在），逻辑 225 → 226。

---

## 15. v1.35.2（2026-12-19）：触屏手感优化

- 全部 `:hover` 视觉态（按钮 / 课程块 / 设置行 / 卡片 / 芯片等 41 处）收进 `@media (hover: hover)`：触屏上点完
  不再卡在「悬浮 / 高亮」态（`.drop` 的 `.is-over` 仍保留非悬停态）。
- 可点控件加 `touch-action: manipulation`（快速连点不误触双击缩放）+ `user-select: none`（不长按选中文字）；
  `html` 关闭 `-webkit-tap-highlight-color` 与 `-webkit-touch-callout`。
- 同一弹层内部重绘（`#modal-root.is-same`）不重放入场动画，避免「抖一下」；弹层高度改用 `dvh`（键盘弹起不遮底部按钮）；
  `.modal-body` 加 `overscroll-behavior: contain`；`prefers-reduced-motion` 连入场 / 闪烁动画一并关闭。
- 测试：UI 冒烟 106 → 108（同一弹层重绘标 `is-same`、不重放入场动画）；逻辑 226 不变。

---

## 16. v1.35.3（2026-12-19）：更新公告精简

- 用户反馈公告太冗长：`RELEASE_NOTES` 每个版本改为只保留一句话（只写更新了什么），47 个历史版本全部重写；
  英文词条同步更新（每条都有英文，`translate` 不再回退中文）。
- 内容型改动，无功能变化；逻辑 226、UI 冒烟 108 不变。

---

## 17. v1.36.0（2026-12-19）：用户反馈入口

- 设置页新增「反馈问题」按钮：一键复制诊断信息（版本 / 平台 / UA / 屏幕 / 存储 / 近期报错），跳转腾讯问卷填写（无需登录）。
- 新增 `assets/js/feedback.js`：挂全局错误监听（`error` / `unhandledrejection`）做 20 条环形缓冲；`FEEDBACK_URL` 留作问卷链接配置位。
- 测试：新增 `tests/feedback.test.js` 7 项，逻辑 226 → 233（12 个套件）。

---

## 18. v1.36.1（2026-12-19）：反馈问卷上线

- `FEEDBACK_URL` 填入真实腾讯问卷链接（`https://wj.qq.com/s2/29129922/m2wh/`），「反馈问题」直达问卷填写。
- 配置型改动，无功能逻辑变化；逻辑 233、UI 冒烟 108 不变。

---

## 19. v1.36.2（2026-12-19）：修复安卓反馈按钮打不开

- 「反馈问题」按钮原来用 `window.open`，Android WebView 壳 `setJavaScriptCanOpenWindowsAutomatically(false)` 禁用了它，点了没反应。改为 `<a target="_blank">` 模拟点击（`openLink()`），走 `shouldOverrideUrlLoading` 交给系统浏览器；「发现新版本跳下载页」的 `window.open` 一并替换。
- `feedbackUrl()` 不再拼 `version/platform/ua` query 参数（对腾讯问卷无意义且可能干扰渲染），直接返回问卷链接。
- 测试：`feedback.test.js` 的 feedbackUrl 断言改为「返回链接本身、不带参数」；逻辑 233、UI 冒烟 108 不变。

---

## 20. v1.36.3（2026-12-20）：发布前安全加固

- 自检发现 `SakuraBridge.saveFile/saveImage` 的 filename 直接来自 JS（课表名），未过滤路径分隔符与 `..`，恶意课表名（如 `../../x.csv`）可致导出文件路径穿越。新增 `sanitizeFilename()`（去目录部分 / 非法字符 / `..`，限长 100），saveFile / saveImage 统一清洗；模拟器实测 `../evil_selfcheck.txt` 落盘为 `evil_selfcheck.txt`。
- `android:allowBackup` true → false，课表数据不再被系统备份到云端。
- 自检其余项无问题：Electron 壳 contextIsolation / nodeIntegration 正确；教务内嵌 WebView 未暴露桥接口；XSS 防线 esc() 覆盖用户数据；store.normalize 数据校验健壮；exportJSON 剥离 apiKey；权限无过度申请。
- 逻辑 233、UI 冒烟 108 不变。

---

## 21. v1.36.4（2026-12-20）：恢复系统数据备份

- 应用户要求，`android:allowBackup` false → true 改回，课表数据可随系统自动备份到云端。
- 配置回滚，无功能逻辑变化；逻辑 233、UI 冒烟 108 不变。

---

## 22. v1.36.5（2026-12-20）：微调滑动灵敏度

- 全局滚动阻尼（`ui.js` 的 `scrollDamp`）`FACTOR` 由 0.8 上调至 0.9：手指拖动跟手比例从 80% 提到 90%，更贴近微信等原生 App 的 1:1 跟手，惯性初速度同步等比增强。
- 调研参考：Android 原生 `ViewConfiguration` 默认 `SCROLL_FRICTION=0.015`、`MINIMUM_FLING_VELOCITY=50 dips/s`、`MAXIMUM_FLING_VELOCITY=8000 dips/s`、减速率 ≈ 2.36；微信/QQ 等原生滚动即 1:1 跟手 + 系统 OverScroller 惯性。WebView 内核 fling 无公开 API，故通过自研阻尼系数逼近。
- 纯行为微调，逻辑 233、UI 冒烟 108 不变。

---

## 23. v1.36.6（2026-12-20）：统一下载页与 App 内更新公告

- 问题：下载页（GitHub Release，由 `release-notes.mjs` 从 CHANGELOG 拼装）与下载后 App 内公告（`ui.js` 的 `RELEASE_NOTES`）是两套文案，风格不一致。
- 修复：`release-notes.mjs` 改为直接提取 `RELEASE_NOTES`（单一来源），生成与 App 内完全一致的严谨简洁公告；公告统一采用「书面、专业、一句话」风格（如「微调界面滑动灵敏度」「恢复系统数据备份」），i18n 英文同步。
- 内容型改动，无功能变化；逻辑 233、UI 冒烟 108 不变。

---

## 24. v1.36.7（2026-12-20）：上课提醒改精确闹钟

- 问题：上课提醒用 `setAndAllowWhileIdle`（非精确闹钟），系统为省电会合并/错峰触发，通常晚几分钟，不踩点。
- 修复：`AlarmScheduler.schedule` 改为 `setExactAndAllowWhileIdle` 精确到点；声明 `SCHEDULE_EXACT_ALARM` 权限；Android 12+ 未授权精确闹钟权限（Android 14 默认拒绝）时自动降级为 `setAlarmClock`（零权限、同样精确、最不易被系统延迟），不退回非精确。
- Android 侧改动；逻辑 233、UI 冒烟 108 不变。

---

## 25. v1.37.0（2026-12-20）：教务系统自动识别

- 需求：选学校或填网址后自动判断教务系统，不用手动选协议。
- 实现：`ui.js` 新增 `applyEduDetect`（填网址时实时 `detectProtocol` + 局部更新协议胶囊高亮与「已识别为…」提示，不整页重绘）；eduCard 初始渲染即按网址自动高亮协议；`EDU_PROTO_OPTIONS` 常量统一协议选项；`edu.js` 的 `detectProtocol` 补强智课表路径 `xskb/` 与新正方 SSO 登录 `ddlogin`（修复 `sso/ddlogin` 被误判为服务大厅）。
- 测试：`edu.test.js` 补 2 条断言、`i18n.test.js` 补「已识别为」断言；逻辑 233 不变。

---

## 26. v1.38.0（2026-12-20）：学校目录扩充至全部本科院校

- 需求：学校目录不全，要覆盖中国所有大学。
- 现实约束：全国普通高校约 2919 所（本科 1365/1412、专科 1554），教育部名单不含官网网址，公开数据集官网最多覆盖约 580 所。经与用户对齐，选定「全部本科院校」。
- 实现：脚本合并教育部名单（cn-universities，1412 所本科）+ 软科主榜 582 所官网 + 211 名单官网 + 已有 37 所（含 edu 教务地址），生成 1414 所（1412 本科 + 2 所已核实教务的专科）；`pinyin-pro` 生成拼音首字母 `py`；省份/城市清洗为简称；官网 580 所、其余 `website:''` 标记待补充。`ui.js` 的 `_schoolList` 与 `pick-school` 增加「官网待补充」分支与提示；i18n 补词条。
- 测试：`schools.test.js` 的官网校验改为「非空才校验 URL」；逻辑 233 不变。

---

## 27. v1.39.0（2026-12-20）：导出新增 XLS 格式

- 需求：导出格式增加常见类型（如 xls）。
- 实现：`domain.js` 抽出 `coursesToRows()`（表头 + 每时间段一行的二维数组，CSV 与 XLS 共用）；新增 `coursesToXLS()` 生成 Excel 2003 XML（SpreadsheetML）纯文本 `.xls`，含 XML 转义（`xmlEscape`），Excel / WPS 直接打开、中文不乱码；`coursesToCSV()` 改为复用 `coursesToRows()`。`ui.js` 导入导出页新增「导出 XLS」按钮（`export-xls`，MIME `application/vnd.ms-excel`），并在 `pruneTransfer` 里让 XLS 跟随 CSV 功能开关；i18n 补「导出 XLS」「XLS 导出了…」等词条。
- 测试：`domain.test.js` 增 XLS 转义断言、`i18n.test.js` 增导出文案断言；逻辑 233 → 235。

---

## 28. v1.40.0（2026-12-20）：智能识别扩充文件格式

- 需求：智能识别（导入）的文件格式补全常见类型（如 xls）。
- 实现：`importer.js` 的 `detectType` 新增 `.txt/.text/.md/.csv` → `text`（新增 `bufToText` 用 `TextDecoder` 读文本，走 `parseTimetableText` + `detectSectionTimes`）；`.doc` 单列为 `doc` 类型，导入时抛出友好中文提示（mammoth 不支持老版二进制，请另存 `.docx`）；`.xls` 本就由 SheetJS 支持，本次把提示补全。`ui.js` 智能识别卡片文案与 `accept` 明确列出 `.pdf .docx .xlsx .xls .txt`；i18n 同步更新相关词条。
- 测试：`importer.test.js` 增 `detectType` 扩展名映射断言；逻辑 235 → 236。

---

## 29. v1.41.0（2026-12-20）：智能识别支持横向周课表

- 需求：用户反馈教务导出的 `.xls`（按周横向展开）智能识别不出来。
- 实现：`importer.js` 新增 `parseWeekGrid()`——识别「星期」单字行确定列→星期，遍历「大节」行按单元格切分课程块（`hSplitBlocks` 以「课程名[类型]」为块首），`hWeekPeriod` 解析「周次-节次」编码（`1-0102`=第 1 周第 1、2 节），按同名+同星期+同节次合并周次；作为 xlsx 分支里 `parseGrid` 失败后的兜底。location 取「周次-节次」紧邻下一行并收紧特征词（`楼|室|场|馆|池|栋`），避免把线上课内容（U校园）误判为教室。
- 测试：`importer.test.js` 增横向周课表解析与回退断言；逻辑 236 → 238。真实验证：解析真实「大二上课表(1).xls」得 46 门课、字段齐全。

---

## 30. v1.41.1（2026-12-20）：修复服务大厅课表 iframe 抓取盲区

- 需求：用户反馈广州中医药大学（jw.gzucm.edu.cn，servicehall 协议）课表导入失败。
- 根因：课表页 `new/student/xsgrkb/main.page` 是 iframe 嵌套，抓取桥 CAPTURE_JS 只 hook 顶层 window、closeEduLogin 只读顶层 document，iframe 内课表 JSON 请求与表格全漏。
- 实现：`MainActivity.java` 的 CAPTURE_JS 改为递归 hook 所有同源 iframe（frames 遍历 + setInterval 600ms 扫描动态 iframe），数据统一写 top.__sakuraCapture（上限 60→150）；closeEduLogin 递归读取所有 iframe 的 document.outerHTML 合并。`schools.js` 补广州中医药大学官网 + 教务地址。
- 测试：Node 端到端模拟验证 iframe 递归 hook 与 HTML 递归读取通过；schools.test.js 9/9；本地 build.sh 构建通过（versionCode 125）。

---

## 31. v1.42.0（2026-12-20）：导入新建课表 + 配置流程、主题进入加载页

- 需求：① 无论通过何种方式导入课表都必须新建一张课表，避免覆盖现有课表；导入后进入配置流程——命名、改周数（提供入口调用已有的「修改周数和起始开学日」）、改上课时间（默认「智能调整」：每节时长 / 课间时长 + 早上 / 下午 / 晚上三板块起止时间；原逐节调整改名「精细调整」；智能调整确认后数据同步到精细调整，再进入「精确调整」页逐节确认；自带时间则跳过智能调整直接进入精确调整页）。② 每个颜色主题都有一张对应色调的进入加载页。
- 实现：
  - `domain.js` 新增 `smartSections({ duration, breakMin, blocks })`：每板块从开始时间按「一节时长 + 课间」往后排，最后一节不超过结束时间；返回 `{ ok, sections, counts, total, error }`，超过 20 节 / 排不出 / 非法时长返回错误。
  - `ui.js`：`confirm-csv` 改为新建课表（`CSV 导入课表`，沿用当前周数与节次）；`completeSmartImport()` 收拢文件选择与拖拽两处重复的智能导入代码；`confirm-image`（含教务/图片）与 `import-share` 导入后统一 `startImportFlow()`。
  - 配置流程弹层 `import-flow`：`basic`（命名 / 周数 / 入口跳设置 → 学期页，返回回到流程）→ `time`（智能调整 / 精细调整，共用 `state.secDraft` 草稿）→ `precise`（逐节确认准确、可单节滚轮调整、全部准确、完成后写回节次并夹回越界课程）。智能调整输入实时刷新预览；自带时间（教务作息 / 图片识别作息 / 文件内节次时间）`hasOwnTime=true` 跳过 `time` 直接到 `precise`。
  - 主题进入加载页：`index.html` 的 `#splash` 改为 CSS 变量 + `data-theme` 四套配色（暮砂 / 樱花 / 素雅 / 深色），内联脚本首帧前读取已存主题（跟随系统深色时用深色）并同步 `theme-color` / 状态栏顶色；`main.js` 的 `setSplashBars` 改用 `window.__sakuraSplash.top`。
  - i18n 新增配置流程与公告词条（英文）；`RELEASE_NOTES` 追加 1.42.0 一句话公告。
- 测试：逻辑 238 → 246（domain 59 → 66 增 `smartSections` 7 项；i18n 13 → 14 增配置流程文案）；UI 冒烟 108 → 135（CSV 新建不覆盖、配置流程命名 / 周数 / 学期入口往返、智能调整预览与确认、精确确认逐节 / 调整后重置 / 全部准确 / 完成、精细与智能同步、自带时间跳过、主题进入加载页）。版本 v1.42.0（versionCode 126）。

---

## 32. v1.43.0（2026-12-20）：测试上课提醒（临时「测试课程」）

- 需求：在通知设置里加一个测试按钮，点击后临时生成一门刚好 5 秒后就会通知上课的课程，叫「测试课程」，不添加到课表，仅做测试。
- 实现：
  - `ui.js` 提醒与通知页新增「测试上课提醒」行（`data-act="test-class-reminder"`）；Android 端先检查通知权限，调用 `SakuraNative.testClassReminder(5000)`；网页端派发 `sakura:test-reminder` 事件（`detail.delayMs = 5000`），未授权通知时提示会退化为页内提示。
  - `native.js`：模块级 `testAlarm`（只存在内存，不写 store / 不落盘），`alarmList()` 把它并入闹钟列表（即使「开启提醒」关闭也返回它，方便单独验证），由真实 `AlarmScheduler → ReminderReceiver` 链路在 5 秒后弹出「上课了 · 测试课程 · HH:MM · 测试提醒」；`testClassReminder(delayMs)` 立即 `bridge.syncAlarms(...)`；超过 30 秒 TTL 自动丢弃。
  - `main.js`：监听 `sakura:test-reminder`，`setTimeout` 到点调用与真实提醒相同的 `sendNotification()`。
  - i18n 增测试提醒文案与公告英文；`RELEASE_NOTES` 追加 1.43.0。
- 测试：新增 `tests/native.test.js` 4 项（Node 里模拟 `AndroidSakura` 桥）；逻辑 246 → 251（13 个套件，i18n 14 → 15）；UI 冒烟 135 → 139。版本 v1.43.0（versionCode 127）。

---

## 33. v1.43.1（2026-12-20）：修复 Android 14+ 上课提醒收不到 + 精确闹钟入口

- 反馈：真机上「测试通知」能收到，但「测试上课提醒」和正常上课提醒都收不到。
- 根因：Android 14 起 `setAlarmClock()` 同样需要 `SCHEDULE_EXACT_ALARM` 权限（新安装默认拒绝）；`AlarmScheduler.schedule()` 在 `canScheduleExactAlarms()` 为 false 时降级调用 `setAlarmClock()` 抛 `SecurityException`，被 `sync()` 外层 `catch (Exception ignored)` 吞掉并中止循环 → 整批闹钟一条都没排上（直接 `nm.notify` 的「测试通知」不走闹钟所以正常）。
- 修复：`AlarmScheduler` 无权限时降级为不需要权限的 `setAndAllowWhileIdle`（可能晚几分钟但能响），有权限继续 `setExactAndAllowWhileIdle` 精确到点；`sync()` 改为逐条 try/catch；新增 `exactAllowed()`。
- 引导：`SakuraBridge.status()` 增加 `exact`，新增 `openExactAlarmSettings()`（`ACTION_REQUEST_SCHEDULE_EXACT_ALARM`）；`native.js` 增 `openExactAlarmSettings()` 包装；`ui.js` 的 `permissionState()` 增 `exact`，设置 → 提醒与通知新增「精确闹钟」行（可以精确响铃 / 受系统限制 + 去开启），未开启时测试提醒提示可能延迟；返回 App 时 `onResume → syncAlarms()` 自动改回精确排程。
- 测试：`tests/native.test.js` 4 → 6（`status().exact`、`openExactAlarmSettings` 透传）；逻辑 251 → 253；UI 冒烟 139 → 143（精确闹钟状态 / 去开启入口 / 未开启时测试提醒仍排上并提示 / 已开启显示可精确响铃）。本地 `build.sh` 构建通过（versionCode 128）。版本 v1.43.1。

---

## 34. v1.43.2（2026-12-20）：精确闹钟改为必须权限

- 需求：精确闹钟强制需要，让用户允许（不再只是提示「可能延迟」）。
- 实现：
  - `ui.js`：`missingMandatory()` 加入 `exact`（通知 → 精确闹钟 → 日历），复用启动强制权限引导：缺精确闹钟时弹不可跳过的 `permissions` 弹窗（无关闭按钮、安卓返回键也关不掉），「一键开启」跳系统「闹钟和提醒」设置页，返回 App 后 `sakura:resume → afterPermissionChange()` 自动复查放行并续申请下一项。
  - `permissionsModal()` 新增「精确闹钟」行（`ICON.clock`、标「必须」、状态 已允许/未开启、`perm-request data-perm="exact"`），副标题改为「通知、精确闹钟和日历必须开启……」；审计弹窗同样列出，缺精确闹钟时隐藏「知道了」只留「一键开启」。
  - `requestPermission('exact')` 调 `openExactAlarmSettings()`；`requestAllPermissions()` 对 `exact` 单独分支（跳系统设置 + 提示「请在系统设置里打开「闹钟和提醒」」+ `_permAuto` 续申请）。
  - 设置 → 提醒与通知「精确闹钟」行：未开启显示「未开启」+ 主按钮「去开启」，说明改为「必须允许「闹钟和提醒」，否则无法准时提醒」。
  - `test-class-reminder`：精确闹钟未允许时不排测试闹钟，弹强制引导并提示「先允许「闹钟和提醒」，才能准时提醒」。
  - 原生 `AlarmScheduler` 的无权限降级兜底保留（系统层不漏提醒）；i18n 新增强制引导文案英文；`RELEASE_NOTES` 追加 1.43.2。
- 测试：逻辑 253 项不变（i18n 15 项内补充新文案断言）；UI 冒烟 143 → 150（缺精确闹钟强制引导 / 三项必须且无关闭 / 关不掉 / 一键开启跳系统设置 / 返回自动放行 / 提醒页未开启状态与入口 / 未允许时测试提醒被拦截 / 允许后正常排上 5 秒提醒）。版本 v1.43.2（versionCode 129）。

---

## 35. v1.43.3（2026-12-20）：锁屏通知引导

- 反馈：锁屏界面看不到上课通知。排查结论：App 已声明高优先级渠道 + 锁屏可见 PUBLIC，锁屏显不显示由系统/ROM 的「锁屏通知」开关决定，App 无法绕过。
- 实现：设置 → 提醒与通知（原生）在「精确闹钟」行后新增「锁屏通知」行：说明「锁屏看不到提醒？到系统通知管理里勾选「锁屏通知」和「悬浮通知」；想熄屏自动亮屏再开「亮屏提醒」」，按钮「去设置」走新 action `native-lockscreen-guide`：`SakuraNative.openNotificationSettings()` 跳系统应用通知管理页 + `SakuraNative.toast()` 提示勾选锁屏 / 悬浮通知。
- i18n 新增锁屏引导文案英文；`RELEASE_NOTES` 追加 1.43.3；USER_GUIDE 故障排查新增「锁屏看不到提醒」。
- 测试：逻辑 253 项不变（i18n 15 项内补充文案断言）；UI 冒烟 150 → 152（提醒页引导行、点击跳系统通知管理并提示勾选）。版本 v1.43.3（versionCode 130）。

---

## 36. v1.43.4（2026-12-20）：锁屏通知改为必须权限

- 需求：锁屏通知也强制要求用户允许。
- 难点：Android 没有查询「应用锁屏通知开关」的接口，无法像通知/精确闹钟/日历那样真实检测。
- 实现：`settings.lockScreenGuided` 持久化标记 + 强制引导：
  - `permissionState()` 增 `lockScreen`；`missingMandatory()` 加入 `lockscreen`（通知 → 精确闹钟 → 锁屏通知 → 日历），缺它时启动强制弹窗不可关闭；
  - `permissionsModal()` 新增「锁屏通知」行（`ICON.lock`、必须、`perm-request data-perm="lockscreen"`）；副标题、审计弹窗（缺精确闹钟/锁屏通知隐藏「知道了」）、`anyMissing`、`requestAllPermissions()` 审计分支同步；
  - `requestPermission('lockscreen')`：`_lockPending = true` + `openNotificationSettings()` + `SakuraNative.toast('在系统通知管理里勾选「锁屏通知」和「悬浮通知」')`；设置页 `native-lockscreen-guide` 复用；
  - `afterPermissionChange()` 开头消费 `_lockPending`：写 `lockScreenGuided = true`（若在设置页则重绘），随后照常自动放行/续申请下一项；
  - 提醒设置页「锁屏通知」行改状态式：未开启 + 主按钮「去开启」/ 已开启 + ghost「去设置」；`check-permissions` 提示改为「通知、精确闹钟、锁屏通知和日历都已开启」。
  - i18n、USER_GUIDE 权限表与排查、`RELEASE_NOTES` 1.43.4 同步。
- 测试：逻辑 253 项不变（i18n 15 项内补断言）；UI 冒烟 152 → 159（缺锁屏通知强制引导 / 四项必须 / 关不掉 / 一键开启跳系统通知管理并提示 / 返回后记为已完成并自动放行 / 通知→锁屏→日历顺序续申请 / 提醒页已开启状态与复查入口）。版本 v1.43.4（versionCode 131）。

---

## 37. v1.43.5（2026-12-20）：课程详情改为底部卡片弹层

- 反馈：点课程后参考底部抽屉布局——内容贴合、不要全屏加大段空白，功能与美术风格不变。
- 实现：`detailModal()` 由右侧全高 `.drawer` 改为 `.detail-sheet` 底部卡片（`overlay is-sheet`，宽 `min(480px, 100%)`、高随内容、`max-height 88dvh` 超出滚动）；把手 + 关闭；卡片内：课程色条 + 课程名 → 图标信息行（`.ds-sess` 按时间段分组：星期·周次 / 第 x–y 节 + 起止时间（新增显示 `D.sessionSpan` 上下课时间）/ 地点 / 教师）→ 备注 → 冲突提示 → 临时调整；底部固定 `.ds-foot`：大「编辑」+ 复制 / 删除图标按钮（`aria-label`、`title`）+「整体提前一周 / 推后一周」。功能开关与 `del-course` 确认流程不变。
- CSS：移除旧 drawer/detail 样式，新增 `.detail-sheet` / `.ds-*`（沿用主题变量，四套主题一致）；`overlayWrap` 支持 `'sheet'`；新增 `ICON.pin`；`prefers-reduced-motion` 与 `is-same` 规则加入 `.detail-sheet`。
- 测试：逻辑 253 项不变（i18n 内补公告断言）；UI 冒烟 159 → 164（英文详情翻译断言改查 `.ds-meta`；新增底部卡片非全屏 / 信息与操作保留 / 图标按钮可读标签 / 可关闭 5 项）。版本 v1.43.5（versionCode 132）。

---

## 38. v1.43.6（2026-12-21）：上课提醒仍收不到修复 + 闹钟排程诊断 + 后台运行引导

- 反馈：上课提醒还是没有，但「发送测试通知」能收到。
- 排查：在本地 Android 14 模拟器（sdk 34，x86_64）安装 v1.43.5 APK 实测——授权后点「5 秒后提醒」，`dumpsys alarm` 可见 `cn.sakura.schedule/.ReminderReceiver` 精确闹钟（`exactAllowReason=permission`），到点 `dumpsys notification` 有通知记录（`vis=PUBLIC`、`importance=4`），说明 AOSP 链路正常，问题在真机环境。
- 修复：
  - `ReminderReceiver.java` 去掉 vivo 原子通知 `notification.superx.*` extras（未上架 vivo、未获白名单；缺 `infos` / scene 未注册时部分 OriginOS 会当原子通知处理且不回落普通通知，正是「测试通知能弹、上课提醒看不到」的差异点），提醒通知与 `testNotification()` 走同一标准路径；清理无用 `Bundle` 导入与过时注释。
  - `SakuraBridge.status()` 增 `alarms`（原生已保存闹钟条数）与 `batteryFree`；新增 `@JavascriptInterface requestIgnoreBattery()`、`openAppSettings()`；清单加 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`；`native.js` 加同名包装。
  - `ui.js` 提醒页新增「闹钟排程」行（`已排 N 条 · 下一条：MM-DD HH:MM · 课程名`，空状态提示；「重新同步」按钮 → `native-resync-alarms`）与「后台运行」行（自启动 / 后台高耗电说明；「忽略电池优化」→ `native-battery-ignore`，「应用设置」→ `native-app-details`）。
  - i18n 补新文案与 `已排 N 条` / `已重新同步 N 条闹钟` 句式，并补上 v1.43.3 公告的英文；`RELEASE_NOTES` 追加 1.43.6。
- 测试：`tests/native.test.js` 6 → 9（后台运行桥 3 项）；`tests/i18n.test.js` 15 → 16；逻辑 253 → 257；UI 冒烟 164 → 171（诊断有数据 / 空状态、重新同步提示、后台运行引导与两个原生入口）。本地 `build.sh` 构建通过并在模拟器复测 5 秒提醒正常。版本 v1.43.6（versionCode 133）。

---

## 39. v1.44.0（2026-12-21）：全屏提醒 + 大课间 + 课表删除 + 教务 PDF 识别修复 + 开学日期说明

- 需求：① 通知模块新增「全屏提醒测试」按钮，5 秒后触发全屏提醒并可关闭；② 智能调整新增大课间（上午每两节为一节大课、两节大课之间插入大课间，可配置）；③ 课表列表每行加删除（确认才删）；④ 修复 `杨陈昊(2026-2027-2)课表.pdf` 识别失败并确保同类课表可导入；⑤ 选择开学日期处说明「开学日期=开始上课那天」。
- 排查（④）：该 PDF 是 iText 生成的教务网格课表——字体为未内嵌 STSong-Light + `UniGB-UCS2-H`（pdf.js 需要额外 CMap 才能还原字形，否则 `getTextContent` 返回空），且页面 `/Rotate 90` 横向（坐标需归一化），一格可含多门课、表格跨页把课程拆到两页。旧导入器既没带 CMap、也没处理旋转，故识别为空。
- 实现：
  - 全屏提醒：见 ARCHITECTURE 10.19。Android 加 `USE_FULL_SCREEN_INTENT`、`ReminderActivity`（全屏页 + 关闭提醒）、`AlarmScheduler` 透传 `full`、`ReminderReceiver` 的 `setFullScreenIntent` + `ACTION_CLOSE` 关闭 action、`SakuraBridge.status().fullScreen` 与 `openFullScreenSettings()`；JS 侧 `testFullScreenReminder()` / `openFullScreenSettings()` / 提醒页两行；网页版 `main.js` 挂载 `.fsr` 覆盖层。
  - 大课间：`smartSections()` 增 `bigBreak`，仅作用于上午；智能调整 UI 加开关 + 时长。
  - 课表删除：`.sheet-item` 拆为 `.sheet-main` + `.sheet-del`，新增确认弹窗与 action。
  - PDF 识别：`assets/js/vendor/cmaps/`（169 个文件，pdfjs 3.11.174 全套 CMap）+ 自定义 `SakuraCMapReaderFactory`（单文件版 `build.js` 内联 `PDFJS_CMAP_DATA`）；`extractPdf` 用 viewport 归一化旋转坐标；新增按星期列解析器与节次时间识别；`detectTermDates` 跳过打印时间。实测样例 PDF 解析出 14 门课、11 节节次时间、学期日期为空（进入配置流程让用户补开学日期）。
  - 开学日期说明：`term-date-notice` + 各入口 hint。
- 测试：逻辑 257 → 268（domain 70：`smartSections` 大课间 4 项；importer 21：教务 PDF 网格 2 项；i18n 18；native 12：全屏提醒 3 项）；UI 冒烟 171 → 191（大课间 / 课表删除 / 全屏提醒网页+原生 / 开学日期说明）。版本 v1.44.0（versionCode 134）。

---

## 40. v1.44.1（2026-12-21）：教务系统登录加固（打不开 / 白屏兜底）

- 反馈：朋友登不上教务处网站，一进去一直卡在加载界面、网站打不开。
- 排查：教务登录是在 App 内嵌 WebView（`MainActivity.showEduLoginTab`）里打开学校官网。旧实现没有 `onReceivedError` / `onReceivedSslError` / `onCreateWindow`，遇到证书异常、加载失败或 `window.open` 新窗口时会一直白屏/转圈，用户没有任何提示或兜底。
- 修复：内嵌教务浏览器新增——① 加载失败错误页（「重新加载」+「用浏览器打开」，`onReceivedError` / `onReceivedHttpError` 主框架错误时显示）；② `onReceivedSslError` 弹窗让用户「继续访问」或取消（学校自签名证书常见）；③ 顶部「电脑版 / 手机版」UA 切换（老教务系统常需桌面 UA）；④ `setSupportMultipleWindows(true)` + `onCreateWindow` 复用当前 WebView，支持 `window.open` 新窗口不再被拦；⑤ 新增 `openExternalUrl()` 交给系统浏览器兜底。
- 版本 v1.44.1（versionCode 135）；逻辑 / UI 测试数不变（仅 Android Java 侧改动）。

---

## 41. v1.45.0（2026-12-21）：首屏上手 + 分享码完整克隆 + 二维码 + 热门学校 + 图片识别引导

- 需求（用户）：让别人用起来「没难度、便捷快速导入投入使用」——做了首屏「3 步上手」引导、导入大按钮、分享码完整克隆、教务导入热门学校/搜索/电脑版、图片识别去 AI Key 门槛、分享码二维码。
- 实现：
  - 首屏：空课表 `emptyHint` 加「3 步上手」（导入课表 → 确认时间 → 开启提醒）+ 醒目「导入课表」主按钮（`.btn-lg`），次按钮改「手动创建课程」。
  - 分享码完整克隆：`encodeShare`/`decodeShare` 增 `st`（节次时间）与 `stl`（课表外观），`import-share` 导入后应用节次/外观并**跳过配置流程**直接可用；旧码无 `st`/`stl` 仍可解码。
  - 二维码：vendor `qrcode-generator`，分享卡片加「二维码」按钮，`shareQrModal` 生成 SVG，过长降级提示复制。
  - 教务导入：`schools.hot()`（已核实教务地址）+ 学校弹窗「热门学校 · 可直接导入」快捷入口、搜索自动聚焦；内嵌教务浏览器默认电脑版 UA。
  - 图片识别：未配置 AI 时点图片改为 `image-ai-guide` 友好引导（去配置 / 改用文件导入），不再硬拦。
- 测试：逻辑 268 → 271（domain 72：分享码克隆往返 2 项；i18n 19）；UI 冒烟 191 → 201（空课表 3 步上手 / 导入大按钮、分享码克隆直接可用、热门学校、图片识别引导、二维码弹层各 2 项）。版本 v1.45.0（versionCode 136）。

---

## 42. v1.45.1（2026-12-21）：大课间自动推断 + 导入节次以文字为准

- 需求：① 用户不用自主选择大课间——由填的每个时段起止时间 + 每节课时长 + 课间时长自动推断是否有大课间、该留多长；② 类似「宏观经济学」这种课程，课表里写的是三节课（如 05-06(07)节 = 5~7 节）但排版上占了四节课高度，导入应以课表里写的信息为准。
- 实现：
  - `domain.smartSections`：去掉 `bigBreak` 开关，改为自动推断——`n = floor((span+brk)/(duration+brk))`、`extra = span−(n·duration+(n−1)·brk)`；`extra>0 且 n≥3` 时第 2 节后插大课间（= brk+extra），返回 `bigBreaks`；`deriveSmartParams` 去掉 `bigBreak`；智能调整 UI 移除大课间开关/时长输入；预览显示「自动识别大课间：第 N 节后 · X 分钟」。
  - `importer`：新增 `detectPeriodFromCell`（识别 `05-06(07)节`/`第N-M节`/`N-M节`/`第N节`），`parseCell` 用它覆盖按行推断的节次——以课表文字为准。
- 测试：逻辑 271 → 274（domain 大课间用例改写为自动推断（4 项）、importer 21 → 23 增 `detectPeriodFromCell` 2 项、i18n 19 → 20 补「自动识别大课间」与句式「第 N 节后 · X 分钟」）；UI 冒烟 201 → 200（智能调整大课间用例由「开关+时长」改「自动推断」）。版本 v1.45.1（versionCode 137）。

---

## 43. v1.45.2（2026-12-21）：教务中文节次标签 + 课程文字节次优先

- 反馈：教务系统导入后课程整体下移；「宏观经济学」课表文字写的是三节课，但排版占四行，导入仍按排版占行计。上一轮只修了图片/文本导入的 `importer.js`，没有覆盖教务导入路径。
- 根因：`edu.parseSectionSpec` 只识别阿拉伯数字，对「第一二节 / 第七八节 / 第九十节」等中文行标签全部返回空，只能靠 `dataRowIdx × 2 − 1` 兜底；表头一旦没被识别就会整体偏移。课程格里的中文节次也不在 `parseQzTimeText` 的提取范围内。
- 修复：
  - 新增中文数字节次解析：`第一二节`→1–2、`第三四节`→3–4、`第五节`→5、`第七八节`→7–8、`第九十节`→9–10、`第十一二节`→11–12、`第五至七节`→5–7。
  - `parseQzTimeText` / `qzBlockCourse` 支持从课程格文字提取中文或阿拉伯数字节次，并优先于排版行标签；服务大厅 `parseCellCourses` 同步支持中文节次。
  - 强智表头检测不再受单元格内部 `kbcontent` 类影响，表头/说明行不计入 fallback 行号。
- 测试：逻辑 274 → 276（edu 38 → 40：中文节次标签解析、强智中文行标签下表头不偏移与课程文字节次优先 2 项）；UI 冒烟 200 不变。版本 v1.45.2（versionCode 138）。

---

## 44. v1.45.3（2026-12-22）：课程块虚化仅限明确单双周

- 需求：调整课程块虚化策略，只有明确单双周的课程才虚化。
- 原行为：`weekOccurrences` 里非本周课程只要「下周还会上」（`weeks` 含 `week + 1`）就保留为淡化块，普通周次课程（前半学期 / 后半学期 / 分散周次）翻到相邻周时也会留下半透明占位块。
- 改动：
  - `domain.isOddEvenWeeks(weeks)`：周次去重排序后至少 2 个、全部同奇偶、相邻差为 2 才判为「明确单双周」（`[1,3,5…]` / `[2,4,6…]`）。
  - `weekOccurrences` 非本周分支先判 `isOddEvenWeeks(weeks)`，普通周次课程直接跳过；单双周课程仍保留「紧邻下周还会上」的窗口，避免课程结束后残留淡化块；调课 / 停课豁免不变。
  - `weekBlocks` 同步：非本周只保留单双周课程（淡化）。
  - 外观页开关改为「淡化显示单双周课程 / 只有明确单双周的课程会在非本周淡化显示，其余课程直接隐藏」，`i18n` 同步中英词条。
- 测试：逻辑 276 → 282（domain 72 → 77：`isOddEvenWeeks`、普通周次紧邻下周不淡化、单周在双周淡化、双周在单周淡化、分散周次不再淡化；i18n 20 → 21：虚化策略文案与公告）；UI 冒烟 200 → 204（单周课在双周淡化 / 普通周次正常显示 / 已结束不残留 / 外观页开关文案）。版本 v1.45.3（versionCode 139）。

---

## 45. v1.45.4（2026-12-22）：教务导入保留隐藏明细（地点 / 老师不再丢）

- 需求：教务导入后课程块不显示地点了，之前还能正常显示。
- 排查：渲染链路（`blockHTML` / `renderWeekCanvas` / `store.makeCourse`）未改动，问题在解析。新版强智课程格把展示态 `div.kbcontent1`（只有课名 + 周次）和明细态 `div.kbcontent`（`display:none`，含 `title="老师"` / `title="教室"`）分开，`removeHiddenBlocks()` 在表级与格级都把隐藏块删掉，明细丢失 → `location` / `teacher` 为空。
- 改动：
  - `removeHiddenBlocks(html, { keepKb })` 保留 `kbcontent` 隐藏块；`qzCellBlocks` 返回 `{ html, hidden }`。
  - `mergeCellCourses()` 同格按课程名合并展示态与明细态，补齐老师 / 地点；显式节次文字优先（`ownSec`）。
  - `parseSectionSpec` / `parseQzTimeText` / `parseCellCourses.isPeriod` 支持 `[05-06-07]节` 括号三段写法（5–7 节）；`parseCnSectionSpec` 修复 `第十一十二节` 被解析成 11–11 的问题（现为 11–12）。
  - 周次行与节次行分两行时拼接解析；`addSession` 老师为空时并入同名课程。
- 测试：逻辑 282 → 284（edu 40 → 41：新版强智展示态 + 隐藏明细合并出老师与地点、`[05-06-07]节` 与 `第十一十二节` 解析；i18n 21 → 22：公告英文词条）；UI 冒烟 204 不变。版本 v1.45.4（versionCode 140）。

---

## 46. v1.45.5（2026-12-22）：服务大厅「我的课表」FullCalendar 周视图导入

- 需求：用户反馈「并不是强智教务！而是服务大厅，而且你改了之后原来能识别出来的现在直接失败」，并附上抓取数据（app 1.45.4，protocol servicehall，7 个接口响应 + 5 个 iframe 的 HTML）。
- 排查：抓取数据来自广州中医药大学教学管理系统（`jw.gzucm.edu.cn`，服务大厅 `/new/student/xsgrkb/week.page`）。课表既不是 JSON 接口（captured 里只有 getMenu/curMonthXnxq 等无关响应）也不是网页表格，而是 FullCalendar 渲染的 52 个课程事件：`<a class="fc-time-grid-event" lay-tips="<table class=kb-tips>…">`，`lay-tips` 里是课程/星期/节次/上课周次/教学场地/授课教师明细表，可见 `fc-title` 只有课名 / 教师[周次][学时] / 教室三行；页面里也没有逐节作息表。旧解析只认 JSON 与 `<table>` 课表，所以这类页面直接失败（上一版改的强智 `kbcontent` 隐藏明细对服务大厅无效）。
- 改动（`assets/js/edu.js`）：
  - 新增 `fcTipsFields()`（解 `lay-tips` 明细表的 `<th>/<td>` 对，`&quot;` 实体还原）、`fcTitleLines()`（可见标题三行）、`parseHallRooms()`（场地字段；`篮球场1 [4,6-16周]游泳池 [1-3周]` 按周次标注拆分，同周次多间合并；`不用场地` 视为无地点）。
  - 新增 `parseServiceHallCalendar(html)`：按课程名合并同一门课（教师/地点记在每节上），课程名去掉 `[课程代码]`，教师/场地用顿号分隔；没有 `lay-tips` 字段时退回 `fc-title`；跳过「考试」类型事件。
  - 新增 `parseClockRange()` / `deriveSectionsFromSpans()`：从事件 `data-full` 时间范围反推逐节作息（单节事件定起止、跨节事件定首尾、其余按偏低中位数的课间/时长补齐；推不出返回 null）。
  - `parseServiceHallHtml` 先试 `parseServiceHallCalendar`，再退回网页表格；API 导出 `parseServiceHallCalendar`。
- 改动（`assets/js/ui.js`）：`confirm-image` 在没带作息时按课程最大节次用 `D.resizeSections` 顺延补足节次，并在原显示范围覆盖全节时放开 `style.sectionTo`；`eduStartImport` 来源提示区分「课表页面 / 网页表格」。
- 验证：真实抓取数据导入 13 门课、全部带地点（教学楼B501 / 基础楼形态二311 等），反推 14 节作息（08:30–21:20），第 13 周 46 个课程块全部带地点，毛概 12–14 节完整保留。
- 测试：逻辑 284 → 288（edu 41 → 44：FullCalendar 解析出课名/老师/地点/周次/节次与轮换场地、逐节作息反推、编排回退；i18n 22 → 23：公告英文）；UI 冒烟 204 → 207（FullCalendar 导入出课表与地点、反推作息默认采用、写入新课表与地点）。版本 v1.45.5（versionCode 141）。

---

## 47. v1.45.6（2026-12-22）：版本检测国内镜像轮流试 + 失败原因细分

- 需求：用户反馈设置页版本号旁显示「版本检测不可用」，要求加 jsDelivr 国内可用镜像（`fastly.jsdelivr.net` / `gcore.jsdelivr.net` / `testingcf.jsdelivr.net`）轮流试、缩短单源超时避免干等 27 秒，并把提示细分成「网络不可用 / 检测超时 / 被限流」。
- 改动（`assets/js/ui.js`）：
  - `fetchReleases()`：GitHub API 超时 15s → 6s；失败后依次试 4 个 jsDelivr 镜像（fastly → gcore → testingcf → cdn），每个 3s，前一个失败才试下一个；最坏 6 + 3×4 = 18s（原 27s）。
  - 每个源单独计时：超时（含 AbortError）→ `timeout`，HTTP 403/429 → `rate`，其余网络/解析/空结果 → `net`；全部失败时按「离线或全为 net → 网络不可用；含 timeout → 检测超时；含 rate → 被限流」抛出带 `kind` 的错误。
  - `checkVersion` 的 catch 按 `kind` 显示「网络不可用 / 检测超时 / 被限流」，不再统一显示「版本检测不可用」。
- 公告与 i18n：`RELEASE_NOTES` 追加 1.45.6 两条；`i18n.js` 补「网络不可用 / 检测超时 / 被限流」与两条公告英文。
- 测试：逻辑 288 → 289（i18n 23 → 24：版本检测提示与公告英文）；UI 冒烟 207 → 209（GitHub 失败后只试到 fastly 即成功且请求顺序正确；被限流 / 检测超时 / 网络不可用三种提示）。版本 v1.45.6（versionCode 142）。

---

## 48. v1.45.7（2026-12-22）：安卓离线图片识别（ML Kit 中文 OCR）

- 需求：之前图片识别必须配置 AI（网页端还受 CORS 限制）。用户选择「安卓原生 OCR」方案：安卓壳内置离线 OCR，配置了 AI 直接用 AI，没配置就直接本机识别、不再提示必须 AI；其他平台暂时照旧，并在引导里显示「离线图片识别正在研发中」。
- 安卓壳（`android/`）：
  - 依赖：`mlkit-deps.txt` 列出 `com.google.mlkit:text-recognition-chinese:16.0.1` 及 45 个传递依赖；`build.sh` 首次按清单从 Google Maven 下载 AAR（缓存 `SAKURA_MLKIT_CACHE`，默认 `android/.mlkit-cache`，`.gitignore` 已忽略），解包取 `classes.jar` 参与 `javac` / `d8`，模型 `assets/` 与 `lib/<abi>/*.so`（`libmlkit_google_ocr_pipeline.so`）打进 APK；`SAKURA_ABIS` 默认 `arm64-v8a armeabi-v7a`，测试时可用 `SAKURA_ABIS="x86_64"`。
  - `AndroidManifest.xml`：手写 `MlKitInitProvider`（authorities `cn.sakura.schedule.mlkitinitprovider`，initOrder 99）、`MlKitComponentDiscoveryService`（`CommonComponentRegistrar` / `TextRegistrar`）与 `com.google.android.gms.version=12451000`，不依赖 Google Play 服务（bundled 模型）。
  - `SakuraBridge.java`：`ocrAvailable()` 恒 `true`；`ocrImage(id, dataUrl)` 在 UI 线程 Base64 解码（长边 > 2400 缩放）→ `InputImage.fromBitmap` → `ChineseTextRecognizerOptions` 识别，成功把 `{id, ok, width, height, lines:[{t,x,y,w,h}]}` 用 `evaluateJavascript` 回调 `window.sakuraNative.onOcrResult`，失败回调错误信息。
- 前端：
  - `native.js`：新增 `ocrAvailable()`、`ocrImage(dataUrl)`（Promise，40 秒超时，`onOcrResult` 解析 / 错误 reject）。
  - `importer.js`：新增并导出 `parseOcrTimetable(ocr, totalWeeks)`——表头「星期X」定星期列，左侧节次列定行带（`ocrPeriodOf` 宽松模式容错「1-25」「$7-85」「9-105」这类把节认成 5/6/8/9 的噪声），同列按 y 聚块，`cellTop` + 顶部探测归属行带避免多行块被判跨节，同格多门课按多个周次行拆分；`parseOcrCell` 解析课名 / 教师 / 地点 / 周次（`1-16周`、丢了「周」的 `1-16`、单双周、全学期、无周次默认全学期并给 `_inferredWeeks` 提示），`ocrIsLoc` 识别「教A-101」这类房间号，长课名断行拼回；`term` 没识别到开学日期时返回 `null`。
  - `ui.js`：图片卡片提示按状态区分（已配置 AI 无提示 / 未配置但有原生 OCR 提示「安卓版会用本机离线识别，不联网」/ 其他平台引导配置）；`data-file="image"` 分支未配置 AI 且有原生 OCR 时 `compressImage(file, 2400, 0.95)` → `nat.ocrImage` → `parseOcrTimetable` 直接进预览，否则弹 `image-ai-guide`；已配置 AI 仍走 `AI.recognizeImage`；`imageAIGuideModal` 第 ③ 条改为「离线图片识别（不用配置 AI）／安卓版已支持本机离线识别，其他平台正在研发中」；`compressImage` 改为 `URL.createObjectURL` + `img.onerror` 回退 `FileReader` data URL（修复部分安卓 WebView 读不了 `blob:` 图片报「图片读不出来」）；预览 `img.term.start` 才显示开学日期。
  - `i18n.js`：补离线识别提示、引导第 ③ 条、1.45.7 公告英文与两条 OCR 提示的 PATTERNS。
- 验证（Android 14 模拟器，x86_64 测试包）：WebView 调试直调 `SakuraNative.ocrImage` 识别测试截图得到 52 行文字；经真实选图（系统 Photo Picker）跑通本机 OCR → 预览 9 门课 → 写入新课表 → 配置流程 → 周视图 9 门课全部正确（含地点、单双周、节次）；期间按真实 OCR 数据（`/tmp/ocrtest/ocr.json`）回归修正解析器，JPEG 质量 0.9 会把「1-16周」认错，改 0.95 后正常。
- 测试：逻辑 289 → 304（importer 23 → 32：离线 OCR 9 项；native 12 → 17：`ocrAvailable` / `ocrImage` 5 项；i18n 24 → 25：提示与公告英文）；UI 冒烟 209 → 217（安卓未配置 AI 直接本机识别、其他平台仍弹引导且含「正在研发中」、已配置 AI 仍走 AI）。版本 v1.45.7（versionCode 143），APK 因内置模型与原生库增大到约 13MB（v1.45.6 约 2.4MB，默认含 arm64-v8a + armeabi-v7a 两个 ABI）。

---

## 49. v1.45.8（2026-12-22）：版本检测多源并行 + npmmirror 国内源 + 结果缓存

- 需求：用户问「有没有什么方法能保证版本检测的有效性，比如换一个国内平台」，讨论后选择零成本的 npmmirror 方案（npm 发布 + 淘宝镜像）+ 客户端三项改动（并行竞速 / 上次结果缓存 / jsDelivr 数据接口）。
- CI 与发布（`package.json`、`.github/workflows/ci.yml`）：`package.json` 去掉 `private`、加 `files`（只发布元数据：README / README.en / LICENSE）；新增 `publish-npm` 任务（`needs: [publish-desktop]`，仅 main）：有 `secrets.NPM_TOKEN` 时 `npm publish --access public`（已发布版本跳过），随后 `PUT registry.npmmirror.com/-/package/sakura-schedule/syncs` 触发同步；未配置 token 时打印提示并跳过，不影响 CI。
- 客户端（`assets/js/ui.js`）：
  - `fetchReleases()` 重写为并行竞速：GitHub Releases（完整数据，返回即采用）、npmmirror `/sakura-schedule/latest`、data.jsdelivr.com 版本列表（取最高版本）、jsDelivr 四个文件镜像；每个源独立 AbortController 限时（GitHub 6s，其余 4s），整体 6s 上限；只有版本号的源先返回时等 1 秒（GRACE）看 GitHub 是否返回完整数据；全失败按 kind 抛 net / timeout / rate。
  - 新增 `readVersionCache()` / `saveVersionCache()` / `versionAgo()`：成功检测写入 `localStorage['sakura.version.cache.v1']`（`{version, at, body}`）；`checkVersion()` 失败时回退缓存显示「已是最新版本（N 小时前检测）」或「发现新版本 vX（N 小时前检测）」，发现新版本仍设 `is-new` / `dataset` 并可打开更新弹窗（`notes` 用缓存 body 解析，下载链接按固定产物名拼 GitHub Release）。
- i18n：DICT 加「已是最新版本（刚刚检测）」；PATTERNS 加「发现新版本 vX（刚刚检测）/ 已是最新版本（刚刚检测）/ N 分钟|小时|天前检测」四种句式（`agoEn()`）；补 1.45.8 两条公告英文。
- 测试：逻辑 304 → 305（i18n 25 → 26：缓存提示句式与公告英文）；UI 冒烟 217 → 221（19b 所有源并行请求且 npmmirror 可用、19d jsDelivr 数据接口取最高版本、19e GitHub 完整数据优先于先返回的版本号源、19f 失败回退缓存已是最新、19g 缓存发现新版本仍提示并可打开更新弹窗；19c 失败细分前清缓存）。
- 版本 v1.45.8（versionCode 144）；文档同步 README / README.en / CONTRIBUTING / BUILDING / USER_GUIDE / ARCHITECTURE（§7、§10.6、§10.29）/ HANDOFF / DEVLOG / CHANGELOG。注意：需要在 GitHub 仓库 Secrets 配置 `NPM_TOKEN` 后 npmmirror 源才会生效（npm 账号的 Automation 或 Granular publish token）；未配置时版本检测仍走 GitHub / jsDelivr 源。

## 50. npm 可信发布（OIDC）与安卓依赖镜像加固（v1.45.9，2026-12-22）

- 现象：用户配置 Granular + Bypass 2FA 的 `NPM_TOKEN` 后首次 CI 仍报 `E403`（需要 2FA 或带 bypass 2fa 的 granular token），换 token 后安卓构建又因 Google Maven 404 / Maven Central 429 限流失败，连带 `publish-npm` 被跳过；加固后 CI 全绿并发布 `sakura-schedule@1.45.8`，npm 官方源短暂出现 `0.0.0-stage` 占位版本（异步处理延迟，并非 staged 待审核），稍后 `latest` 自动转正为 1.45.8，手动触发 npmmirror 同步后生效。
- 需求：结合 npm 的 2FA 收紧公告（2026 年 8 月限制令牌管理操作、2027 年初取消 2FA 绕过令牌直接发布），用户选择现在迁移到 npm Trusted Publishing（OIDC），彻底免掉长期令牌。
- 改动：`.github/workflows/ci.yml` 的 `publish-npm` 加 `permissions: id-token: write`、Node 升 24（npm CLI ≥ 11.5.1）、移除 `registry-url` 与 `NODE_AUTH_TOKEN`，改 `npm publish --access public`（保留 `npm view` 幂等检查与 npmmirror 同步）；`android/build.sh` 下载 `mlkit-deps.txt` 改为 6 镜像 + 每镜像 3 次退避重试（3/6/9 秒），404 直接换源并打印失败 URL / HTTP 码；`android/README.md` 同步说明。
- npm 端配置：包 → Settings → Trusted Publishing → GitHub Actions，填 `Matchalove666` / `sakura-schedule` / `ci.yml`、Environment 留空、Allowed actions 勾选 `Allow npm publish`（否则默认仅 stage publish）；配置后 2 天内需一次真实发布验证，验证通过后删除 GitHub `NPM_TOKEN` secret。
- CI 实测发现 `macos-latest` runner 连续两轮排队 15 分钟被 GitHub 取消，`publish-npm`（原 `needs: [publish-desktop]`）被连带跳过；遂将 `publish-npm` 的 `needs` 改为 `[build-android]`，只发 22KB 版本元数据，不再被 macOS 拥堵卡住。OIDC 发布验证通过（run `51018945486` → npmjs / npmmirror `/latest?t=...` 均为 1.45.9），随后删除 GitHub `NPM_TOKEN` secret；并给同步前加「等 npm 官方源可见」轮询，避免 npm 异步处理延迟导致同步到旧版。
- macOS runner 拥堵加固：`build-desktop` 矩阵设 `timeout-minutes: 25`，并将浮动标签 `macos-latest` 固定为 `macos-15`（实测仍与 arm64 池共享容量、再次 15 分钟排队取消），最终改用 Intel 池 **`macos-15-intel`**（30 秒内分配到 runner，`electron-builder --mac --x64 --arm64` 仍同时打 x64 + arm64 dmg/zip）；`publish-desktop` 的 `if` 改为 `always()` 且允许 `needs.build-desktop.result != 'skipped'`，macOS 偶发排队取消时仍先发 Win/Linux 资产（日志给 warning），重跑后 `--clobber` 补齐。run `51020350908` 重跑成功、run `51037019285` 全绿（约 4 分 30 秒），Release v1.45.9 8 个资产齐全（桌面 7 + APK）。
- 版本 v1.45.9（versionCode 145）；测试计数不变（逻辑 305、UI 冒烟 221）；文档同步 README / README.en / CONTRIBUTING / BUILDING / ARCHITECTURE（§7、§10.6、§10.30）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 51. 桌面端离线识图全链路与审计缺陷修复（v1.46.0，2026-12-22）

- 背景：交接包带来离线智能图片识别半成品（批次 A）与全软件审计的 10 项缺陷（批次 B），本次在 main 上完成合入、验证与收尾，并按语义化版本发布 1.46.0。
- 批次 A（离线识图）：`assets/js/node-ocr.js` 零依赖桌面 OCR（Windows WinRT / macOS Vision / Linux Tesseract）接入 Electron IPC `window.electronOcr`；`importer.js` 新增 `detectOcrCells` 彩色卡片连通域、`fitOcrDayColumns` 等距补列、单字/繁体/英文星期表头、`splitOcrLineByCols`、`detectOcrSectionTimes`、中文连节与同行混排拆分；`ui.js` 增加 `prepareOcrImage`（自适应放大/深色反相/墨迹增强）、AI 失败自动回退离线 OCR、独立「离线识别」按钮、拖拽与粘贴识别、写入前内联编辑；安卓 `SakuraBridge.ocrImage` 后台线程解码与宽高独立缩放并回传 `els`。
- 批次 B（审计修复）：`store.js` 保留 `night` 主题并在 `normalize` 校验主题枚举；`main.js` 的 `checkReminder` 改用 `D.dayOccurrences` + `D.mergeAdjacentSessions`，尊重 `endReminder` / `endLeadMinutes`，文案走 i18n，超 400 条只清非今日记录；`domain.js` 的 `nowState` 与 `toICS` 支持 `overrides` 且 `ui.js` 传入；`ui.js` 的 `dragBlock` 节次上限改用当前作息长度、`export-ics` 传 `overrides`；`ai.js` override 改用 `D.parseYMD` 与 `D.sessionSpan`；`sw.js` 预缓存补 `feedback.js`、`vendor/qrcode.js`，离线兜底只对 `navigate` 返回 `index.html`；`serve.js` 捕获 `decodeURIComponent` 异常、`path.relative` 目录穿越校验、补全 MIME；`MainActivity` 拦截 `..`/反斜杠、二进制资源不设 UTF-8、补全 MIME 且默认 `application/octet-stream`；Electron 外链仅放行 `http/https` 并拦 `will-navigate`。
- 测试：逻辑 309 → 315（domain 77 → 80：停课/调课后的今日状态、ICS 调课停课导出；store 16 → 18：night 主题保持与非法主题回落；i18n 26 → 27：1.46.0 公告英文）；UI 冒烟 224 不变；`npm run build` 与 `npm run build:pwa` 通过。
- 版本 v1.46.0（versionCode 146）；文档同步 README / README.en / CONTRIBUTING / BUILDING / ARCHITECTURE（§7、§10.6、§10.31）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 52. 应用内更新多源加速、断点续传与 GitCode 同步（v1.46.1，2026-12-23）

- 背景：v1.45.7 接入离线 OCR 后 APK 增至约 13 MB；版本检测虽已接入 npmmirror / jsDelivr 多源并行，但应用内 APK 下载仍死磕单一 GitHub Release 地址，国内网络频繁断连、无断点续传、读超时 120 秒假死且无脏包校验。
- 改动：
  - `assets/js/ui.js`：新增 `buildApkMirrors(tag, directUrl)`（GitCode 国内源 → gh-proxy / ghfast / ghproxy.net → GitHub 直连兜底）；更新弹窗进度展示实时速度与当前线路，新增「取消下载」按钮，下载失败后显示「浏览器下载」兜底按钮。
  - `assets/js/native.js`：`downloadUpdate` 优先调 `downloadUpdateMulti`（兼容旧桥），新增 `cancelUpdateDownload`、`openExternalUrl`，`onUpdateProgress` 透传 `speed` / `source`。
  - `android/app/src/main/java/cn/sakura/schedule/SakuraBridge.java`：重写为 `.part` + HTTP `Range` 断点续传下载器，每源 2 次尝试，建连 10s / 读超时 15s，连续 10s 均速 `< 16 KB/s` 自动保留进度切源；手写最多 6 跳重定向；校验 `Content-Type`（拒 HTML）、长度与 `PK\x03\x04` 魔数后重命名；新增 `cancelUpdateDownload` 与 `openExternalUrl`（校验 `http/https`）。
  - `tools/sync-gitcode.mjs` 与 `.github/workflows/ci.yml`：CI `build-android` 发布 GitHub Release 后同步推送代码/tag 并上传 APK 到 GitCode Release（未配 `GITCODE_TOKEN` 自动跳过，`continue-on-error: true`）。
- 测试：逻辑 315 → 319（i18n 27 → 28、native 17 → 20），UI 冒烟 224 → 227，`npm run build` 生成 5554 KB 单文件 HTML 通过。
- 版本 v1.46.1（versionCode 147）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.32）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 53. 教务直连与文件智能导入全面加固（v1.46.2，2026-12-23）

- 教务直连：`MainActivity.onReceivedSslError` 修复提前 `cancel()` 导致点「继续访问」无效；抓取 HTML 先剥离 `<script>`/`<style>`/`<svg>` 并把含课表特征的 iframe 排前面防 600KB 截断；`ui.js` 对强智/新正方也开启抓取，接口异常时自动回退解析页面或抓到的 JSON；`edu.js` 新增 `parseTableGrid` 展开 `rowspan`/`colspan`、`parseCellCourses` 首行不再被 `isRoom` 误判（修复《大学物理实验》丢课）、`parseServiceHallCalendar` 兼容 `<div class="fc-event">`（FullCalendar v4+）。
- 文件导入：`importer.js` 新增 `htmlTablesToRows` 配合 `mammoth.convertToHtml` 识别 `.docx` 表格课表；Excel 展开 `ws['!merges']` 并遍历全部工作表；`parseGrid` 扫描前 12 行并支持 `星期天`/单字表头/中文节次，合并去重带上 `weeks`；`parseCellAll` 支持一格多课、单双周与单教师；PDF 教务列兼容全角括号与单双周；`bufToText` 自动回退 GB18030/GBK。
- 测试：逻辑 319 → 328（importer 36 → 40、edu 44 → 48、i18n 28 → 29），UI 冒烟 227 不变，`npm run build`（5570 KB）通过。
- 版本 v1.46.2（versionCode 148）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.33）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 54. 导入全流程交互体验升级（v1.47.0，2026-12-23）

- 改动：
  - `assets/js/ui.js` & `assets/css/app.css`：新增 `analyzePreviewCourses`（检测时间冲突/缺教室/周次待核对并标黄置顶）与 `renderPreviewListHtml`（统一覆盖 PDF/Word/Excel/TXT/CSV/图片/教务，支持点开内联微调星期/节次/周次）；预览作息选择收拢为折叠摘要；支持「覆盖当前课表」与「撤销本次导入」；向导第 1 步新增开学日期直选、快捷周一、非周一对齐提示与「直接完成」；教务卡片突出「选择学校」并折叠协议高级区，文件选区支持自动分流图片与 CSV。
  - `android/app/src/main/java/cn/sakura/schedule/MainActivity.java`：教务 WebView 增加轻量化课表检测轮询，检测到课表或接口响应后右上角按钮变绿并显示「已检测到课表 · 点此导入」。
- 测试：逻辑 328 → 329（i18n 29 → 30），UI 冒烟 227 → 234，`npm run build`（5589 KB）通过。
- 版本 v1.47.0（versionCode 149）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.34）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 55. 文件/图片卡片彻底合并与上课通知全面优化（v1.47.1，2026-12-23）

- 合并卡片：`assets/js/ui.js` 将文件识别与图片识别合并为单张「智能识别课程表（文件 / 图片）」卡片，减少导入页冗余。
- 上课通知：`AlarmScheduler` 有精确权限时优先走系统级 `setAlarmClock` 穿透 Doze 并新增 `scheduleSnooze`；`BootReceiver` 与 `AndroidManifest.xml` 补全时间、时区、精确闹钟权限恢复广播；`ReminderReceiver` 复用 `date|session` 稳定 `notifId` 防堆叠并加「5 分钟后再提醒」；`ReminderActivity` 加「5 分钟后再提醒」、实时时钟与 60 秒自动超时释放常亮；`native.js` 修复 `lead=5` 重复弹两条提醒与早报连堂计数。
- 测试：逻辑 329 → 331（i18n 30 → 31、native 20 → 21），UI 冒烟 234 → 235，`npm run build`（5590 KB）通过。
- 版本 v1.47.1（versionCode 150）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.35）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 56. 编辑课程编排优化与课程详情「此后停课」（v1.47.2，2026-12-23）

- 编辑课程：`assets/js/ui.js` 与 `assets/css/app.css` 移除编辑课程弹窗打开时的自动聚焦（不主动弹软键盘），将预览置顶、教师与地点双列并排（`.is-compact-2`）、时间段上移，减少滚动。
- 此后停课与快捷栏：`assets/js/domain.js` 与 `assets/js/store.js` 增加 `session.stoppedFrom`（含 `normalize` 持久化与 JSON 往返）；课程详情底部小字行改为三列胶囊快捷栏（`提前一周` / `推后一周` / `此后停课` / `恢复上课`），支持「虚化保留」（周视图虚化+删除线，排除提醒/今日/日历，可一键恢复）与「直接删掉」（移除当前周起后续周次）。
- 测试：逻辑 331 → 333（domain 80 → 81、i18n 31 → 32），UI 冒烟 235 → 241，`npm run build` 通过。
- 版本 v1.47.2（versionCode 151）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.36）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 57. 导入重构、2 步向导、移除全屏提醒与停课边界修复（v1.48.0，2026-12-23）

- Bug 修复（`#21`）：`domain.js` 停课不再混入今日 `cancelled` 且过滤单双周停课前一周淡化；`store.js` `shiftCourse` 同步平移 `stoppedFrom`；`ui.js` 今日页停课固定取 `currentWeek(sem)`。
- 移除全屏提醒（`#22`）：删除 `ReminderActivity.java`、`USE_FULL_SCREEN_INTENT`、`fullScreenIntent`、`main.js` 网页全屏覆盖层及设置页开关/测试入口。
- 导入重构与 2 步向导（`#11`–`#14`）：导入导出页改为三段 Tab 并移除顶部统计胶囊，CSV 合并进智能识别卡片，导入反馈与预览确认统一弹窗化；导入后向导精简为 2 步，支持「现在是第几周」反算开学日、常见作息一键模板、按时段大课间生成、逐节修改顺延后续节次与重叠/少节红标校验。
- 测试：逻辑 333 → 332（store 18 → 19、i18n 32 → 33、native 21 → 18），UI 冒烟 241 → 230，`npm run build` 通过。
- 版本 v1.48.0（versionCode 152）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.37）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 58. 全局 UI 手感精修、设置瘦身、WakeUp 迁移与锁屏壁纸导出（v1.49.0，2026-12-23）

- UI 与手感（`#15`、`#23`）：顶栏按页面做减法；周视图今日列头胶囊高亮、正在上课柔和边框、周末无课自动 5 列、极简「今」胶囊；「今日」页手机端首屏收紧且明日预告可点；底部导航轻毛玻璃 + 淡色胶囊底 + 4 图标弹性微动效；课程详情抽屉跟手下拉关闭。
- 精简冗余（`#24`）：合并「外观与显示」「提醒与权限」（增缺权限徽标），精简功能开关并独立按键震动，移除搜索设置框、周视图底部统计胶囊与残留 `clockView`。
- WakeUp 迁移与个性化（`#25`、`#26`）：`importer.js` 新增 `parseWakeUpSchedule`（`.wakeup_schedule`）；升级 `export-image` 锁屏壁纸导出弹窗、4 套预设色盘与本地 `.ttf/.otf` 自定义字体。
- 测试：逻辑 332 → 334（importer 40 → 41、i18n 33 → 34），UI 冒烟 230 → 237，`npm run build` 通过。
- 版本 v1.49.0（versionCode 153）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.38）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 59. 教务防卡死与识别强化、ICS/规则热更新及后台更新下载（v1.50.0，2026-12-23）

- 教务浏览器防卡死与手动辅助（`#27`、`#29`）：`MainActivity.java` 增顶部进度条、11 秒慢加载提示与 HTTP/HTTPS 一键切换、临时隐藏 WebView 修 `onCreateWindow` 白屏、放行微信/企微/钉钉认证协议、同域 SSL 记忆、401/403 不盖错误页、清缓存重登与「手动点选」课表区。
- 教务识别与生态融合（`#28`、`#30`）：`edu.js` 扩展 URP/树维/青果/金智字段、新增 `parseVisualGrid` 坐标定位、`enrichCoursesFromDom` 交叉补全、`parseAiScheduleResult` 兼容层与 `sanitizeEduDebugSample` 本地脱敏；`importer.js` 增 `.ics` 导入；`schools.js` + `rules/schools.json` 增学校规则云端热更新。
- 后台下载与自动预下载（`#10`）：`SakuraBridge.java` 增 `isWifi`、`checkCachedApk`、旧缓存清理与更新下载通知栏进度/下完直达安装；`ui.js` 增「后台下载」与「Wi-Fi 下自动下载更新」开关。
- 测试：逻辑 334 → 339（importer 42、edu 50、schools 10、i18n 35），UI 冒烟 237 → 240，`npm run build` 通过。
- 版本 v1.50.0（versionCode 154）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.39）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 60. 桌面小组件、上课自动静音、考试倒计时、作业备忘、请假计数与双人空课对比（v1.51.0，2026-12-23）

- 桌面小组件与上课自动静音（`#5`、`#19`）：`AndroidManifest.xml` 重新启用 4×2 `WidgetProvider` 并申请 `ACCESS_NOTIFICATION_POLICY`；`SakuraBridge.java` 新增 `status().dnd` 与 `openDndSettings()`；`AlarmScheduler.java` / `ReminderReceiver.java` 新增 `ACTION_MUTE_START` / `ACTION_MUTE_END` 上课自动静音与下课恢复；`native.js` 为未来 14 天课程自动排程 `|mute_on` / `|mute_off`。
- 考试倒计时、作业备忘与请假计数（`#16`、`#18`、`#20`）：`store.js` 新增课程 `exam` / `tasks` / `attendance` 字段归一化（保证 JSON 往返一致）；`native.js` 新增考前 60 分钟提醒闹钟；`ui.js` 在课程详情新增三个轻量折叠区，今日页展示考试倒计时条与待办作业勾选列表，周视图课程块在有未完成任务时显示 `.task-dot`。
- 双人空课对比（`#17`）：「我的课表」拥有两张及以上课表时提供「双人空课对比」入口，支持选择课表 A / B 与周次并高亮共同空课时间段。
- 测试：逻辑 339 → 342（store 20、native 19、i18n 36），UI 冒烟 240 → 247，`npm run build` 通过。
- 版本 v1.51.0（versionCode 155）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.40）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 61. 全局线性马达触感、微动效反馈与稳定性修复（v1.52.0，2026-12-23）

- 线性马达分级触感：`SakuraBridge.java` 新增 `hapticKind(kind, level)` 支持 `tick`/`click`/`heavy`/`success`/`error`（Android 10+ 优先 `VibrationEffect.createPredefined`）；`ui.js` 升级 `tapFeedback()` 并将课程块、拖拽、开关、待办与校验全面接入。
- 全局按压回弹与极淡柔光微动效：`app.css` + `ui.js` 新增全局弹簧按压微缩、极淡落指柔光涟漪（6.5% 透明度）、开关果冻拉伸、待办勾选弹簧、表单缺项抖动、拖拽浮起放大与 Toast 弹入；`store.js` 新增 `motionEffects` 开关并自动尊重 `prefers-reduced-motion`。
- 稳定性审计修复：修复 `AlarmScheduler.cancel()` 漏设 `ACTION_MUTE_START`/`ACTION_MUTE_END` 及静音误走 `setAlarmClock`、`duplicateCourse` 浅拷贝共享考试/作业/考勤、`native.js` 独立自动静音与考试时间本地构造、`compareModal` 课表回落。
- 测试：逻辑 342 → 345（store 21、native 20、i18n 37），UI 冒烟 247 → 250，`npm run build` 通过。
- 版本 v1.52.0（versionCode 156）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.41）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 62. 高校教务直连库扩充至 428 所（v1.53.0，2026-12-23）

- 开源社区教务库整合：新增 `tools/sync-schools.mjs`，整合 `ShiGuangSchedule/shiguang_warehouse`（MIT，287 所）与 `ThaiCao/WakeupSchedule_Kotlin`（Apache-2.0，179 所），去重合并后内置支持一键直连教务的高校从 9 所扩充至 **428 所**（总高校目录 1490 所），同步写入 `assets/js/schools.js` 与 `rules/schools.json`。
- 选校体验优化：`ui.js` 的选校弹窗按省份/搜索浏览时优先排序直连教务高校，并展示当前收录的直连学校总数。
- 测试：逻辑 345 → 346（i18n 38，schools 校验 ≥ 400 所直连与 URL 全量合法），UI 冒烟 250，`npm run build` 通过。
- 版本 v1.53.0（versionCode 157）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.42）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 63. 开源 287 所高校专属抓取脚本兼容引擎与通用兜底（v1.54.0，2026-12-23）

- 开源专属脚本接入：`tools/sync-schools.mjs` 为 287 所来自 `ShiGuangSchedule/shiguang_warehouse`（MIT）的高校写入 `edu.adapter` 路径；`edu.js` 新增 `fetchShiguangAdapterScript`（路径校验 + jsDelivr/GitHub 多源按需拉取）与 `parseShiguangResult`。
- Android 教务 WebView 兼容层与双保险兜底：`SakuraBridge.java` 新增 `eduOpenLoginWithAdapter`，`MainActivity.java` 在教务登录页注入 `shiguangBridge` / `AndroidBridge` / `shiguangBridgePromise` 兼容层并映射原生弹窗/单选学期/输入/回传；拉取失败、执行报错或返回空课表时自动无缝回落内置通用教务抓取引擎，运行中亦可点「改用通用抓取」手动兜底。
- 测试：逻辑 346 → 348（edu 51、i18n 39），UI 冒烟 250，`npm run build` 通过。
- 版本 v1.54.0（versionCode 158）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.43）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 64. 界面细节回调与主流课程表软件统一导入（v1.55.0，2026-12-23）

- 界面细节回调：底部导航栏去除毛玻璃背景与选中选项周围深色色块，恢复原本清爽实底（保留 4 图标弹性动画）；课程块课名移除 `font-weight: 650` 恢复原本柔和字重与色感；个人页顶部恢复 `#set-q` 设置搜索框与实时关键词过滤。
- 主流课程表软件导入：`importer.js` 新增 `parseThirdPartySchedule` 并支持 `.json` 分流，直接适配 WakeUp（`.wakeup_schedule`）、拾光课程表、小爱课程表（AISchedule）、超级/纯纯/嘎嘎课程表（`.json`）与 `.ics` 日历；导入页新增「从主流课程表软件导入」专属卡片。
- 测试：逻辑 348 → 350（importer 43、i18n 40），UI 冒烟 250 → 251，`npm run build` 通过。
- 版本 v1.55.0（versionCode 159）；文档同步 README / README.en / CONTRIBUTING / ARCHITECTURE（§7、§10.6、§10.44）/ HANDOFF / DEVLOG / CHANGELOG / android/README。

## 65. 课程块拖动体验优化（v1.55.1，2026-12-23）

- 拖动幽灵块：改挂在原 `.board` 内以 100% 继承原课程块的字号与样式，去掉放大缩放并保持半透明虚化。
- 完整跨度落点预览：拖动时在目标 `.day-col` 内按课程实际节数跨度渲染完整 `.drop-preview` 虚线框并标注起止节次。
- 测试：逻辑 350 → 351（i18n 41），UI 冒烟 251，`npm run build` 通过；版本 v1.55.1（versionCode 160）。

## 66. 拖动抓手连续化、触感动画修复与精简导入卡片（v1.55.2，2026-12-23）

- 拖动跟手连续：记录 `pointerdown` 精确抓取偏移 `grabX`/`grabY`，全程无跳变，落点探测改用被拖动课程块自身的中心与首节高度中点。
- 触感动画修复：增加 JS 即时 `.is-pressed` 按压态规避 Android WebView `:active` 延迟/失效，补齐 `.tab` 与 `.block` 涟漪并调至轻柔可见（`0.13` / 深色 `0.16`）。
- 精简导入页：移除重复的独立主流课表卡片，统一保留在「智能识别课程表」卡片内自动分流。
- 测试：逻辑 351 → 352（i18n 42），UI 冒烟 251，`npm run build` 通过；版本 v1.55.2（versionCode 161）。

## 67. 彻底移除底栏毛玻璃与纯虚线框拖动（v1.55.3，2026-12-23）

- 移除手机端 `.tabbar` 早期残留的 `backdrop-filter: blur(18px)` 与半透明背景，改为纯色实底。
- 拖动课程块去掉跟随的 `.block-ghost` 虚化块，只留原块轻淡提示和目标位置完整跨度 `.drop-preview` 虚线框。
- 测试：逻辑 352 → 353（i18n 43），UI 冒烟 251，`npm run build` 通过；版本 v1.55.3（versionCode 162）。

## 68. 导入导出页左右滑动切换与主题色滑块标签（v1.56.0，2026-12-23）

- 导入导出页改为三页横向滑动轨道（`#tr-swipe-track`），支持左右手势无缝切换，拖动时顶部滑块 `.tr-tab-pill` 同步跟随手指滑动（自动避开输入框）。
- 点击顶部三段标签改为整体平滑滑动切换；选中态改用主题色实底（`var(--accent)`）配白字。
- 测试：逻辑 353 → 354（i18n 44），UI 冒烟 251，`npm run build` 通过；版本 v1.56.0（versionCode 163）。

## 69. 精简课程详情卡片：融合快捷调整、一键缺勤与考试内置（v1.56.1，2026-12-23）

- 「提前一周 / 推后一周 / 此后停课」并入「临时调整」并去掉下方说明文字，底栏仅留编辑 / 复制 / 删除。
- 课程名右侧显示累计缺勤徽标，课程信息卡右下角新增「缺勤 / 已缺勤」切换按钮（再点取消），`store.attendance.marks` 归一化保持往返一致。
- 移除独立考试与考勤折叠行，有考试信息时自动显示在顶部课程信息最后一栏，未设置不占位，保留「作业 / 实验备忘」。
- 测试：逻辑 354 → 355（i18n 45），UI 冒烟 251 → 254，`npm run build` 通过；版本 v1.56.1（versionCode 164）。

## 70. 修复版本检测被过期 CDN 镜像截断（v1.56.11，2026-12-23）

- 过期 `@main/package.json` 镜像（实测被 CDN 缓存在 `1.46.0`）标为 `staleFallback`，不再触发 `grace` 提前中断 GitHub / `npmmirror` / `data.jsdelivr.com`。
- 新增轻量 `/releases/latest` 优先源，`GRACE` 放宽至 3.5s、`OVERALL` 放宽至 7.5s；`saveVersionCache()` 不再用旧版本覆盖高版本缓存。
- 测试：逻辑 355 → 356（i18n 55），UI 冒烟 254，`npm run build` 通过；版本 v1.56.11（versionCode 174）。

## 71. 修复视觉网格脏数据与非连续节次误合并（v1.56.12，2026-12-24）

- `edu.js` `parseVisualGrid` 把 day/start 合法性校验移到 clamp 之前：缺失星期/节次的脏数据不再被夹成「周一第 1 节」，直接丢弃。
- `edu.js` `parseAiScheduleResult` 与 `importer.js` `parseThirdPartySchedule` 按节次连续性拆成多个时段，`[1, 3, 5]` 不再被误并成连续的第 1–5 节。
- 补回归测试：edu 52 → 53、importer 43 → 44；i18n 55 → 56（1.56.12 公告英文）。
- 测试：逻辑 370 → 373，UI 冒烟 258，`npm run build` 通过；版本 v1.56.12（versionCode 175）。

## 72. 账号同步冲突可合并上传（v1.56.13，2026-12-24）

- `store.js` 新增 `mergeRemote`：把远端备份「并集」合并进本地——只补本地没有的课表/课程/调课，本地已有的保持不动（本地优先），settings 与当前选中课表不受影响。
- `sync.js` 新增 `mergeUpload`：拉云端明文 → `mergeRemote` 合并 → 用云端最新 `rev` 上传，冲突时两边新增都保住；服务端仍是无状态乐观锁（`baseRev`）。
- `ui.js` 上传冲突弹三选一：合并后上传 / 用本机覆盖云端 / 用云端覆盖本机，替换原来的「只能覆盖或报错」。
- 确认导出侧已具备：ICS（`D.toICS`）、CSV/XLS、完整 JSON 备份导出按钮均在「分享与导出」页，无需新增。
- 测试：逻辑 373 → 377（store 23、sync 15、i18n 57），UI 冒烟 258，`npm run build` 通过；版本 v1.56.13（versionCode 176）。

## 73. 修复教务登录页误报 + 向导两处 UI 调整（v1.56.14，2026-12-24）

- `MainActivity.java`：教务检测轮询不再把「任意 JSON」当课表——捕获的 JSON 需含课表字段（kcmc/skjs/skdd/cdmc/classroom/timetable 等）才命中；页面命中条件加「不含密码输入框」，登录页骨架带课表 class 不再误触发绿色提示。
- `ui.js` / `app.css`：开学日期卡片整合上周一/本周一/下周一三个快捷按钮（等宽排列在日期输入框下方）。
- `app.css`：新课表设置底部三按钮改单行，「下一步」flex:1 放大置右，更醒目。
- 测试：逻辑 377 → 378（i18n 57 → 58），UI 冒烟 258，javac 编译通过，`npm run build` 通过；版本 v1.56.14（versionCode 177）。

## 74. 微信扫码防呆、全屏选校、顶栏下拉菜单、外观精简、备份迁移与图片提示（v1.56.15，2026-12-24）

- `MainActivity.java`：教务登录检测到微信扫码/二维码入口时顶部弹出可关闭黄色提示条，引导改用账号密码登录。
- `ui.js` / `app.css`：选择学校改全屏并按 `py[0]` A–Z 分组，右侧字母索引跳转，搜索按相关度置顶；顶栏导出/添加/切换课表改浮动下拉菜单；删「搜索课程」按钮；精简外观（删格子尺寸与颜色）；备份与恢复迁至个人页独立入口；图片导入加准确度提示。
- 测试：逻辑 378 → 379（i18n 58 → 59），UI 冒烟 258，`npm run build` 通过；版本 v1.56.15（versionCode 178）。

## 75. 选择学校去热门与索引滑动 + 备份卡片对齐（v1.56.16，2026-12-24）

- `ui.js` / `app.css`：移除「热门学校」快捷栏，右侧 A–Z 索引栏支持按住快速滑动定位（桌面端点击跳转），说明文字追加「没找到？手动输入教务处地址」。
- `ui.js`：修复「备份与恢复」卡片选择文件虚线框文字居中与左对齐控件重叠错位，改左对齐；`app.css` 修复全屏弹层 overlay 边距未清除的四周留白。
- 测试：逻辑 379 → 380（i18n 59 → 60），UI 冒烟 258，`npm run build` 通过；版本 v1.56.16（versionCode 179）。

## 76. 模块拆分、备忘按课表隔离与安卓原生逻辑测试（v1.57.0，2026-12-24）

- 备忘与提醒按课表隔离：`store.js` 的 `cleanMemos` 增加 `scheduleId` 校验（旧数据/非法值归当前课表）；`get memos()` 只返回当前课表备忘（今日页与 `native.js` 闹钟排程自动生效）；`addMemo` 写入 `scheduleId`；`deleteSchedule` 清理该课表备忘；`store` 套件补 3 项隔离测试。
- 待办删除动画接入「动态反馈」开关：`ui.js` 的 `dissolveTodoRow` 在 `motionOn()` 为假时直接移除条目，不创建粒子画布；开启动态反馈时保持原粒子消散。
- 更新公告中英双语结构化：新增 `assets/js/release-notes.js`（`SakuraReleaseNotes`，每条 `{version,date,zh:{title?,items},en:{title?,items}}`，共 125 条，历史条目由 `I18n.translate()` 预生成英文并人工去掉含中文举例的 4 条）；`ui-settings.js` 的 `changelogModal()` 按当前语言直接取对应语言条目（兼容旧 `items` 结构）；`tools/release-notes.mjs` 改读 `zh.items`；`i18n` 测试新增逐条双语结构校验。
- 前端模块拆分：`ui.js`（原约 1 万行）拆为 `ui.js` 核心（状态/渲染/侧栏/顶栏/周视图/今日 + `SakuraUI` / `SakuraUIKit` 导出）与 `ui-import.js`（导入导出/配置流程/课程时间滚轮/账号同步）、`ui-settings.js`（设置页/弹层/权限自检/版本检测与公告）、`ui-ai.js`、`ui-gestures.js`（事件/手势/拖动/临时调整）、`ui-actions.js`（动作分发/配置与同步动作/定时），子文件用 `Object.assign(K.UI, {...})` 挂回同一命名空间；`app.css`（原约 5200 行）按章节拆为 `base.css`、`views.css`、`components.css`、`timetable.css`、`profile.css`、`features.css`、`import.css`、`polish.css`（`index.html` 加载顺序即层叠顺序，内容与拆分前一致）；`index.html` 脚本与样式引用、`sw.js` 预缓存清单同步更新；`checkVersion()` 增加请求序号守卫修复启动时版本检测竞态。
- 安卓原生纯逻辑单测：新增 `NativeLogic.java`（`parseContentRangeTotal` / `isZipMagic` / `sanitizeFilename` / `alarmRequestCode`，不依赖 Android 框架），`SakuraBridge` 与 `AlarmScheduler` 对应方法改为委托调用；新增 `NativeLogicTest.java`（纯 `main` + 自写断言，23 项）与 `tools/android-test.mjs`（自动查找 JAVA_HOME / `.android-build/jdk` / PATH 的 `javac`、`java`，`-encoding UTF-8` 编译运行，失败非零退出）；`package.json` 新增 `test:android` 脚本，CI `build-android` job 在 JDK 17 之后增加运行步骤。
- 实测：`npm test`、`npm run test:ui`（含新增 3 项：关闭动态反馈删除待办不建粒子画布、开启动态反馈仍生成粒子画布、英文公告显示内置英文条目）、`npm run test:android`（23 通过）、`npm run build` 全部通过；版本 v1.57.0（versionCode 188）。

## 51. 全量体检后的七项修复（v1.61.0，2026-12-25）

- 现象：对 v1.60.0 做只读全量体检（392 项逻辑 / 263 项 UI 冒烟 / 文档校验 / 无头 Edge 模拟 100+ 步）发现 7 项问题，全部修复并补回归测试。
- P0：Windows WinRT 中文 OCR 把连字符识别为汉字「一」，导致 `parseOcrTimetable` 节次列失效、周次/教室错乱（标准截图解析出 11 门错课）。`ocrNormDigits` 归一「数字/字母 + 一 + 数字」、`ocrClean` 接入归一化、同列聚块阈值放宽到 2.4 倍行高以容忍漏识教师行；真实 Windows OCR 与 Android ML Kit 样本均恢复为 9 门课、warnings 为空。
- P1：拆分 `ui-settings.js` 重复 `case 'compare'` 与 `ui-actions.js` 重复 `case 'open-compare'`（双人对比 `compare-pair` / `open-compare`，多课表对比 `compare` / `open-compare-multi`），补 `data-cmp` change 处理与节次钳制；`sw.js` 补 `webdav.js` 且 `check-docs.mjs` 加资源覆盖校验；WebDAV `setMsg` 动态取 `#wd-status`，恢复后提示不再丢失。
- P2：WebDAV 密码走 `SakuraSecret.getWebdav/setWebdav`（Android Keystore 独立槽 / Electron safeStorage 独立文件 / Web sessionStorage），旧明文迁移后清除；`joinFileUrl` 拦截 `../`；`node-ocr.js` 的 macOS Vision 编译探测、成功才缓存、输出取最后一行合法 JSON。
- 另修复 v1.60.0 遗留的安卓构建失败：`res/xml/shortcuts.xml` 直接写中文标签值导致 aapt2 报 `incompatible with attribute shortcutLongLabel (attr) reference`，改为 `@string/shortcut_*` 并在 `res/values/strings.xml` 补齐资源；本机 `bash android/build.sh` 构建成功（versionCode 210 / versionName 1.61.0）。
- 测试：逻辑 392 → 395（importer 44 → 45、secret 8 → 10），UI 冒烟 263 → 270；`node tools/check-docs.mjs` 通过；README / README.en / HANDOFF / ARCHITECTURE / BUILDING / CHANGELOG / release-notes 同步。版本 v1.61.0（versionCode 210）。
