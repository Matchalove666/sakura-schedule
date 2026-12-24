# 樱花课程表 · Sakura Schedule

> 一款本地优先的大学课程表应用。周视图、今日视图、单次调课、系统提醒、系统日历同步，以及 CSV / ICS / 分享码导入导出。数据仅存于设备本地，不依赖账号、广告或云端服务。

[![CI](https://github.com/Matchalove666/sakura-schedule/actions/workflows/ci.yml/badge.svg)](https://github.com/Matchalove666/sakura-schedule/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](package.json)
[![Status: WIP](https://img.shields.io/badge/status-WIP-f59e0b.svg)](#当前状态)

> [!WARNING]
> 本仓库为开发中的快照，非稳定发布。当前版本 `1.58.4`，外观、AI 助手、PDF/Word/Excel 智能导入、PWA / 桌面 / Android 打包仍在迭代。
> 继续开发前建议先阅读 [`docs/HANDOFF.md`](docs/HANDOFF.md)；完整开发记录见 [`docs/DEVLOG.md`](docs/DEVLOG.md)。

**中文** · [English](README.en.md)

---

## 下载安装

**安卓手机（最常用）**：点下面直接下载 APK，安装时允许「安装未知应用」即可。

> [下载最新版 APK](https://github.com/Matchalove666/sakura-schedule/releases/latest/download/sakura-schedule.apk)

- 历史版本与桌面版（Windows / macOS / Linux）见 [Releases](https://github.com/Matchalove666/sakura-schedule/releases)。
- 安装步骤：① 用手机浏览器打开上面的链接下载；② 打开下载的 APK，按系统提示允许「来自此来源的应用」；③ 桌面出现「樱花课程表」图标即完成。

> 本项目已入驻 [**爱发电**](https://afdian.com/a/matcha666love)（[支持入口](https://afdian.com/item/aaa2e41afee411f1ba9152540083324c)），欢迎关注与支持后续迭代（持续免费、无广告、本地优先）。

---

## 当前状态

- **已可用**：网页版、PWA、Android WebView 壳、单次临时调课、提醒与日历、导入导出、导入后新建课表与配置流程（命名 / 周数 / 智能调整 / 精细调整 / 精确确认）、每张课表独立的外观与显示范围、简体中文 / 繁体中文 / English 三语界面（含软件名与桌面图标名）、四套主题（暮砂 / 樱花 / 素雅 / 深色，各配一张对应色调的进入加载页）、IndexedDB 持久化与配额预警、应用内版本更新检测与 APK 下载安装。
- **实验中**：AI 助手（自然语言修改课表）、PDF/Word/Excel 智能导入、主色色盘、Electron 桌面壳、iOS 图标包。
- **真机使用**：Android 版本已在真机持续使用；APK 经过签名、清单、Dex、资源与桥接参数校验，签名固定，可覆盖安装。
- **命名**：产品名为「樱花课程表」；代码包名 `cn.sakura.schedule`、存储键 `sakura.db.v1`、分享码前缀 `SAKURA1-` 等标识已统一（历史名 Tide / 潮汐课表仅见于文档记录）。

数据模型参考 `WakeUp课程表`（Apache-2.0），以及 REA / apktool / JADX 对原 APK 6.2.10 的静态分析；未复制原 APK 的代码、资源、字体或图标。逆向记录见 [`docs/REA-NOTES.md`](docs/REA-NOTES.md)。

---

## 功能特性

- **周视图**：周一至周日 × 默认 13 节（节次时间可增删改）；单门课程可跨多个节次，冲突自动分列并以红点标注；只有明确单双周的课程会在非本周淡化显示；当日显示实时时间线。
- **今日视图**：当前课程、下一节倒计时、当日进度、明日预告。
- **课程建模**：单门课程可配置多个时间段；周次支持 `1-16`、单周、双周及离散周。
- **单次调课**：针对某一具体日期临时停课、更换教室或调整时间，仅影响该日期；周视图、今日视图、提醒与日历同步更新。
- **多课表**：按学期分别建表，支持复制、重命名与删除；每张课表拥有独立的外观与显示范围。
- **显示范围**：周次、节次、星期均可限定区间；可仅保留工作日。
- **外观**：多套主题；每张课表可独立配置格子高度、圆角、透明度、课程字号、表头字号、文字 / 课程 / 线条颜色、颜色叠加、居中对齐、网格与虚线、显示时间 / 地点 / 教师 / 备注、`@` 前缀、非本周透明度、详情时间条、底部留白、深色覆盖；另提供主色色盘、跟随比例、课程饱和度、色块浓度与花体星期标签。
- **主题进入加载页**：暮砂 / 樱花 / 素雅 / 深色四套主题各有一张对应色调的启动页，启动时按已存主题（跟随系统深色时用深色）预判，状态栏颜色同步。
- **课表背景图**：给周视图垫一张图片，自动压缩后只存本机；遮罩浓度可调，保证课表文字清晰。
- **课程时间**：设置 → 课程时间，用滚轮调整一天几节（1–20）和每节的起止时间；保存后立即应用到课表、提醒与日历。
- **导入后配置流程**：无论从教务系统、智能识别、图片、CSV 还是分享码导入，都**新建一张课表**（不覆盖现有课表），随后进入配置流程：① 为新课表命名；② 修改学期周数，并可点「修改周数和起始开学日」进入设置里的学期页；③ 设置上课时间——默认「智能调整」（先设每节课时长与课间时长，再分别调整早上 / 下午 / 晚上三个板块的开始与结束时间，实时预览节次；大课间由板块起止时间与每节 / 课间时长**自动推断**，无需手动设置），也可切到「精细调整」逐节修改；确认后进入「精确调整」页逐节确认每节课时间是否准确。导入结果自带作息时间时跳过智能调整，直接进入精确调整页。
- **教务系统导入**：在 App 内嵌浏览器里登录学校教务系统直接读取课表（支持强智、新正方、服务大厅 / CAS 等）。选择学校为全屏 A–Z 列表，右侧字母索引条可按住快速滑动定位，搜索按相关度置顶显示，没找到可手动输入教务处地址；内嵌浏览器默认「电脑版」（老正方 / 强智常只认电脑浏览器，可一键切回手机版），打不开时提供「重新加载 / 用浏览器打开」、证书异常「继续访问」与 `window.open` 新窗口支持，老教务系统不再一直白屏。
- **分享码完整克隆 + 二维码**：分享码把整张课表（含节次时间、开学日期、周数和外观）压成一段文字或二维码，发给同学扫码 / 粘贴即可导入——导入后直接可用，无需再配置；一人导入、全班复用。
- **首屏上手引导**：空课表显示一行「3 步上手」引导（导入课表 → 确认时间 → 开启提醒）和醒目的「导入课表」主按钮，新用户一眼知道从哪开始。
- **上课提醒**：按课表提前提醒；同一门课连着上多节（连堂）只在第一节开始时提醒一次，下课提醒在整段结束时响。Android 12+ 必须允许「闹钟和提醒」（启动时会弹出不可跳过的强制引导，开齐才能继续），否则无法准时提醒；设置 → 提醒与通知可查看「精确闹钟」状态并去开启。锁屏通知同样是必须权限：强制引导会带你去系统通知管理勾选「锁屏通知」和「悬浮通知」（熄屏想自动亮屏再开「亮屏提醒」），完成后才能继续；同一页的「锁屏通知」行也可随时去系统设置复查。真实上课提醒到点还可按「全屏提醒」开关点亮屏幕并弹出全屏提醒页（Android 14+ 需允许「全屏通知」）。
- **测试上课提醒**：设置 → 提醒与通知里的「测试上课提醒」按钮，点一下临时生成一门 5 秒后开始的「测试课程」，到点按真实提醒格式弹出上课通知，不写进课表，方便验证通知链路（精确闹钟未允许时会先引导去允许）。
- **全屏提醒测试**：设置 → 提醒与通知里的「全屏提醒测试」按钮，点一下 5 秒后弹出全屏「测试课程」提醒（锁屏 / 熄屏时点亮屏幕直接显示，可点「关闭提醒」结束），不写进课表。
- **我的课表删除**：个人页「课表管理」里每张课表末尾有删除按钮，确认后才删除，取消不删。
- **功能开关**：三十余项功能可单独关闭，关闭后入口隐藏而数据保留。
- **语言**：简体中文 / 繁體中文 / English，支持跟随系统语言；软件名与 Android 桌面图标名同步切换；12 / 24 小时制。
- **AI 助手（实验）**：接入自有的 OpenAI 兼容接口，以自然语言修改课表；改动先展示变更清单，确认后写入，支持撤销。
- **数据导入导出**：CSV、ICS、JSON 完整备份、`SAKURA1-` 分享码，以及 PDF/Word/Excel/图片智能识别。
- **账号与同步（可选）**：注册后把课表加密备份到自己的服务器，换手机登录即可取回；服务端只存密文，另发一串恢复码用于忘记密码时找回。不登录则与之前完全一致。
- **智能识别**：上传 PDF / Word / Excel 课表或课程表截图，自动提取课程、教师、教室、星期、节次、周次与上课时间，并识别学期起止日期。
- **离线图片识别（安卓 / 桌面端）**：安卓版内置 ML Kit 中文离线 OCR，桌面端（Windows / macOS / Linux）调用系统自带 OCR（`Windows.Media.Ocr` / Apple Vision / Tesseract）——**未配置 AI 也能直接识别课表截图**（本机运行、不联网、不需要 Key）；已配置 AI 时仍优先用 AI，纯文本模型识别失败会自动回退本机离线 OCR，也可手动点「离线识别」。纯网页版未配置 AI 时仍按原引导配置，离线识别正在研发中。
- **作息自动对齐**：识别结果里带节次时间时，会把那套作息写入课表，课程与上课时间一一对应。
- **问题反馈**：设置页一键「反馈问题」，自动复制诊断信息（版本、平台、屏幕、存储、近期报错）并跳转问卷填写，无需登录。
- **运行形态**：
  - 网页：直接打开 `index.html`，或 `node serve.js`。
  - PWA：`manifest.webmanifest` + `sw.js`，通过 HTTP 访问后可安装。
  - APK：WebView 壳 + 原生桥，提供精确闹钟调度（Android 12+ 必须允许「闹钟和提醒」，未允许时启动强制引导；系统层保留非精确兜底）、高优先级系统横幅提醒、下课提醒、系统日历写入、开机重排与应用内更新下载安装。
  - 桌面：Electron 壳（WIP）；提供保存文件桥与 AI 请求透传（主进程转发，绕开浏览器 CORS）。

---

## 截图

以下为当前工作树的截图，非设计稿：

![周视图](docs/screenshots/week.png)

![设置](docs/screenshots/settings.png)

![AI 助手](docs/screenshots/ai.png)

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="手机周视图" width="280">
</p>

---

## 快速开始

### 网页 / PWA

无需 `npm install`，无构建步骤。

```bash
git clone https://github.com/Matchalove666/sakura-schedule.git
cd sakura-schedule
node serve.js
# http://127.0.0.1:5188
```

也可直接打开 `index.html`。PWA 安装、通知与 Service Worker 依赖 HTTP，故需通过 `serve.js` 或任意静态服务器访问根目录。

### Android APK

依赖 JDK 17、Android SDK `build-tools;34.0.0` 与 `platforms;android-35`，以及 `zip`。

```bash
cd android
bash build.sh
# 输出：android/sakura-schedule.apk、dist/樱花课程表.apk
```

- 构建脚本将仓库根目录的 `index.html` / `assets` / `icons` 同步至 `android/app/src/main/assets/www`；该目录为生成物，不提交。
- `android/debug.keystore` 为固定调试密钥（密码公开），提交以保持 CI 构建可复现、可覆盖安装；**正式分发须更换为自己的 keystore，勿使用该调试密钥**。
- APK 显示名随系统语言切换（樱花课程表 / 櫻花課程表 / Sakura Schedule），包名 `cn.sakura.schedule`。

### 桌面（Electron，WIP）

```bash
npm ci
npm start                    # 开发运行
npm run build:desktop:win    # Windows portable
npm run build:desktop:mac    # macOS dmg / zip
npm run build:desktop:linux  # Linux AppImage / deb
```

CI 在 Windows / macOS / Linux 三平台自动构建桌面壳并发布至 Release。

`main.js` / `preload.js` 提供「另存为」桥与 AI 请求转发桥（主进程 `ai-request`）；桌面端 AI 请求不再受浏览器 CORS 限制。

### iOS

仓库仅含图标与启动图生成物及源 SVG；**无 Xcode 工程，亦无原生 iOS 应用**。`dist/ios` 为图标包，并非可安装的 iOS 应用。

---

## AI 助手（实验功能）

设置 → 其他 → **AI 助手**，配置：

- 服务地址：任意 OpenAI 兼容接口（默认 DeepSeek）
- API Key
- 模型名（默认 `deepseek-chat`）

配置完成后，周视图右下角出现 AI 按钮。支持「把数据结构改到周三第 3–4 节」「删掉电影美学」「把所有课改成 16 周」等指令，也可粘贴文本生成整张课表。每次改动先展示变更清单，确认后写入，支持撤销。

**使用前须知：**

- Key 不写入 `localStorage` 或备份文件：Android 采用系统密钥库（Keystore）加密，桌面采用系统钥匙串（safeStorage），网页采用会话级存储；仍建议使用独立、限额的 Key。
- JSON 备份默认剥离 API Key，不随备份导出。
- 网页版受浏览器 CORS 限制；Android 壳通过 `AndroidSakura.aiRequest`、桌面壳通过 `window.electronAi` 转发 HTTP；请求超时/网络错误/429/5xx 自动重试 1 次，错误按原因提示。
- 该功能为实验性质，模型输出不保证正确；确认清单后再落库（JSON 解析、动作解析、apply/undo 均已覆盖逻辑测试）。

---

## 智能导入（PDF / Word / Excel）

导入页 → **智能识别课程表**，上传 `.pdf` / `.docx` / `.xlsx`（兼容 `.doc` / `.xls`）。文件在本地解析，不上传：

- PDF 采用 pdf.js、Word 采用 mammoth、Excel 采用 SheetJS 提取文本；
- 按「课程号-课程名[班号] 教师 周次,星期X,第N-M节,教室」等自描述格式解析，并处理 PDF 换行拆字、跨行去重、多时段归并与周次范围；
- Excel 若为「行=节次、列=星期」的网格表，另有网格解析作为兜底；
- 识别后写入课表，并尝试识别学期起止日期；无法识别开始日期时弹出滚轮选择，结束日期可留空。

识别准确度取决于文件排版；扫描件（无文字层）或非标准排版可能识别不全。

---

## 测试

```bash
npm test                                        # 逻辑测试（domain / AI / 节假日 / store / importer / edu / schools / i18n
                                                # / secret / sync / sync-server / feedback / native / context）
npm run test:android                            # 安卓原生纯逻辑测试（需 JDK 17；CI 的 Android job 也会跑）
npm run build                                   # 单文件 HTML
```

测试数量每个版本都会变化，文档不写死具体数字，以 `npm test` / `npm run test:ui` 的实际输出为准（CI 的 `tools/check-docs.mjs` 会拦截写死的数字）。

真实浏览器交互测试（跨平台，本机有 Edge 或 Chrome 即可；会自动起本地服务与无头浏览器）：

```bash
npm run test:ui                                 # UI 冒烟（真实浏览器）
```

`tools/cdp.mjs` 支持注入 `tests/mock-bridge.js`，在桌面浏览器中模拟 Android 原生桥：

```bash
INJECT_FILE=tests/mock-bridge.js node tools/cdp.mjs "window.__nativeCalls"
```

CI（GitHub Actions）执行逻辑测试、语法检查、单文件构建、文档校验（`tools/check-docs.mjs`）、UI 冒烟（`windows-latest` + 无头 Edge）与安卓原生纯逻辑测试（`build-android` job），并构建 Android APK 与 Electron 三平台桌面壳（Windows/macOS/Linux），自动发布至 GitHub Release，同时把版本号发布到 npm（供 npmmirror 国内镜像版本检测，使用 npm 可信发布 OIDC，无需长期令牌）；真机测试不在 CI。

---

## 项目结构

```text
sakura-schedule/
├─ index.html                 网页入口
├─ manifest.webmanifest       PWA 清单
├─ sw.js                      Service Worker
├─ build.js                   单文件 HTML 构建
├─ serve.js                   本地静态服务器
├─ main.js / preload.js       Electron 桌面壳（WIP）
├─ assets/
│  ├─ css/                    tokens / day-font / 按章节拆分的布局与组件样式（base → views → components → timetable → profile → features → import → polish）
│  └─ js/
│     ├─ domain.js            周次/冲突/occurrence/CSV/ICS/分享码
│     ├─ store.js             本地仓储 + 每张课表的外观/范围
│     ├─ secret.js            敏感信息的安全存储（三端路由）
│     ├─ native.js            Android 桥（闹钟/日历/文件/离线 OCR）
│     ├─ i18n.js              简体 / 繁体 / English
│     ├─ ai.js                AI 助手（实验）
│     ├─ importer.js          PDF/Word/Excel/图片 智能导入
│     ├─ sync-crypto.js       同步用的密钥派生与加解密（纯函数）
│     ├─ sync.js              账号与同步（网络 + 本地状态）
│     ├─ release-notes.js     中英双语更新公告数据
│     ├─ ui.js                核心：渲染 + 状态 + 周视图/今日
│     ├─ ui-import.js         导入导出 / 配置流程 / 课程时间 / 账号同步
│     ├─ ui-settings.js       设置页 / 弹层 / 权限自检 / 版本检测与公告
│     ├─ ui-ai.js             AI 面板
│     ├─ ui-gestures.js       手势 / 拖动 / 事件绑定 / 临时调整
│     ├─ ui-actions.js        动作分发 / 配置与同步动作 / 定时
│     ├─ main.js              启动/提醒/原生同步
│     └─ vendor/              pdf.js / mammoth / SheetJS（本地化）
├─ server/                    同步后端（Cloudflare Worker + D1，可选）
├─ android/                   Java WebView 壳（无 Gradle，aapt2 直接构建）
├─ build/                     Electron 图标
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ DEVLOG.md               开发记录
│  ├─ HANDOFF.md              交接说明
│  ├─ REA-NOTES.md            原 APK 逆向记录
│  └─ screenshots/            当前截图
├─ icons/                     图标/启动图源文件
├─ tests/                     逻辑测试 + UI 冒烟 + 原生桥 mock
├─ tools/                     截图/栅格化工具
├─ LICENSES/                  OFL 等第三方许可证
├─ CONTRIBUTING.md
├─ SECURITY.md
├─ CHANGELOG.md
└─ THIRD_PARTY_NOTICES.md
```

`dist/`、`release/`、`node_modules/`、`.shots/`、`android/build/`、`android/app/src/main/assets/www/` 均为生成物，已由 `.gitignore` 排除。

---

## 开发记录与设计取舍

- [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md)：面向使用者的安装、升级、备份恢复、权限与故障排查说明。
- [`BUILDING.md`](BUILDING.md)：构建与迭代规范，含版本号规则、构建/发布流程、代码规范与禁止提交项。
- [`docs/DEVLOG.md`](docs/DEVLOG.md)：自 2026-11-17 的网页版、手工 APK 工具链、单次调课、REA 逆向设置，至 2026-12 的樱花主题、AI 助手、PWA/桌面壳/图标包。
- [`docs/HANDOFF.md`](docs/HANDOFF.md)：当前状态、已知缺口、下一步、发布流程与禁止提交项。
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：分层、occurrence、存储、Android 壳与线程规则。
- [`BUILDING.md`](BUILDING.md) §10 / [`CONTRIBUTING.md`](CONTRIBUTING.md)：**文档同步为强制规则**——改动影响功能、版本、测试数或运行形态时，必须在同一次提交里更新所有相关文档，含本文件的中英两版。
- [`docs/REA-NOTES.md`](docs/REA-NOTES.md)：原 APK 6.2.10 的设置字段、资源文案与采用/未采用清单。

关键取舍：

- **WebView 壳而非原生 Compose**：网页、PWA、Android、桌面共用一套 HTML/CSS/JS；仅闹钟、日历、文件与 AI 转发交由原生实现。
- **本地存储（IndexedDB 为主、localStorage 兜底）**：零后端、零依赖，换机依赖 JSON 备份；数据接近存储上限时提示导出，代价是卸载即丢失。
- **AI 仅作「提案」**：所有改动先预览、再确认，保留撤销。
- **单次调整采用 override 表**：以 `sessionId + date` 覆盖具体日期，周视图、今日、提醒、日历共用同一份 occurrence。
- **debug 签名**：当前仅适合自用或小范围分发，正式分发须更换 keystore。

---

## 已知缺口

- Android 版本已在真机使用，但原生桥（系统日历写入、高优先级通知）的真机表现仍需持续验证；Android 12+ 需在系统设置允许「闹钟和提醒」才能精确到点，未允许时自动降级为非精确（可能晚几分钟）。
- AI 助手已覆盖逻辑测试（含网络错误/超时/重试与错误分类）；Key 由系统密钥库/钥匙串加密；Android 与桌面壳均有请求转发桥，网页端仍受 CORS 限制。
- iOS 打包产物无统一构建脚本；iOS 仅提供图标包，无 Xcode 工程。
- 桌面小组件代码保留但已临时禁用（Manifest 中 `android:enabled="false"`）。
- PDF/Word/Excel 智能导入按「自描述 + 网格」格式解析；扫描件（无文字层）、非标准排版可能识别不全，需以 AI 助手兜底。
- 日历为单向写入；提醒窗口为 60 天；受国产 ROM 后台限制。
- 账号同步需要自己部署 `server/`（`wrangler deploy`）；默认 `*.workers.dev` 域名在国内部分网络访问不稳，要长期使用建议绑自定义域名。
- 同步是「整份覆盖 + 版本号」：两台设备同时改会提示冲突，需要手动选一边，没有行级合并。
- 端到端加密的代价是密码忘了只能用恢复码；恢复码也丢了，云端数据无法恢复（服务端没有钥匙）。
- 文档同步现已为强制规则（见 `BUILDING.md` §10），如发现仍有过时描述请提 Issue。

---

## License

本仓库自身的代码采用 [MIT](LICENSE)。

第三方：

- Parisienne 字体子集：SIL OFL 1.1，见 [`LICENSES/Parisienne-OFL.txt`](LICENSES/Parisienne-OFL.txt)。
- pdf.js（Apache-2.0）、mammoth.js（BSD-2-Clause）、SheetJS（Apache-2.0）：随 `assets/js/vendor/` 分发，供智能导入解析文件，许可证见 [`LICENSES/`](LICENSES/)。
- WakeUp课程表（`YZune/WakeupSchedule_Kotlin`，Apache-2.0）：仅参考数据模型与产品概念，未复制代码或资源。
- REA / apktool / JADX 仅用于本地静态分析，不随仓库分发。
- 详见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。
