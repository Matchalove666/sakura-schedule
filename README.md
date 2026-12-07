# 樱花课程表 · Sakura Schedule

> 把一周，过成樱花。
>
> 一个本地优先的大学课表：周视图、今日、时钟、单次临时调课、系统提醒、系统日历、CSV / ICS / 分享码导入导出。
> 无账号、无广告、无云端。

[![CI](https://github.com/Matchalove666/sakura-schedule/actions/workflows/ci.yml/badge.svg)](https://github.com/Matchalove666/sakura-schedule/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](package.json)
[![Status: WIP](https://img.shields.io/badge/status-WIP-f59e0b.svg)](#当前状态)

> [!WARNING]
> **这是一份 WIP 快照，不是完整版。** 当前版本 `1.18.4`，外观、AI 助手、PDF/Word/Excel 智能导入、PWA / 桌面 / Android 打包都还在迭代。
> 如果准备继续开发，先读 [`docs/HANDOFF.md`](docs/HANDOFF.md)；完整来龙去脉在 [`docs/DEVLOG.md`](docs/DEVLOG.md)。

**中文** · [English](README.en.md)

---

## 当前状态

- **能用的**：网页版、PWA、Android WebView 壳、单次临时调课、提醒/日历、导入导出、每张课表独立外观与范围、中英切换、四套主题（暮砂 / 樱花 / 全白 / 深色）。
- **实验中的**：AI 助手（自然语言改课表）、PDF/Word/Excel 智能导入、主色色盘、Electron 桌面壳、iOS 图标包。
- **在手机上测**：Android 版已在真机持续使用；APK 做了签名、清单、Dex、资源与桥接参数校验，签名固定，可直接覆盖安装。
- **命名**：产品叫「樱花课程表」；代码包名 `cn.sakura.schedule`、存储键 `sakura.db.v1`、分享码前缀 `SAKURA1-` 等标识已全部统一为樱花体系（历史名 Tide / 潮汐课表仅存于文档记录）。

参考 `WakeUp课程表` 的开源课表模型（Apache-2.0），以及 REA / apktool / JADX 对原 APK 6.2.10 的静态分析；没有复制原 APK 的代码、资源、字体或图标。逆向记录见 [`docs/REA-NOTES.md`](docs/REA-NOTES.md)。

---

## 一眼看过去

- **周视图**：周一至周日 × 12 节；一门课可跨多节，冲突自动分道并标红点；非本周课程淡化；今天有实时时间线。
- **今日 / 时钟**：当前课、下一节倒计时、今日进度环、明日预告。
- **课程**：同一门课可多时间段，周次支持 `1-16`、单周、双周、离散周。
- **只改这一次**：临时停课、换教室、推迟上课，只影响选中的那一天；周视图、今日、提醒、日历都会跟着变。
- **多课表**：不同学期各建一张，可复制、重命名、删除；每张课表有独立外观与显示范围。
- **自定义范围**：周次、节次、星期都可以只显示其中一段；也可以只留工作日。
- **外观**：多套主题（含樱花），每张课表独立的格子高度、圆角、透明度、课程字号、表头字号、文字/课程/线条颜色、颜色叠加、居中、网格/虚线、显示时间/地点/教师/备注、@ 前缀、非本周透明度、详情时间条、下方留白、深色覆盖；还有主色色盘、跟随比例、课程饱和度、色块浓度、花体星期标签。
- **功能开关**：30 多项功能都能单独关掉，入口消失但数据不删。
- **语言**：设置 → 语言，中文 / English / 跟随浏览器；12/24 小时制。
- **AI 助手（实验）**：接自己的 OpenAI 兼容接口，用自然语言改课表；改动先列清单，确认后写入，可撤销。
- **迁入迁出**：CSV、ICS、JSON 完整备份、`SAKURA1-` 分享码、PDF/Word/Excel 智能识别。
- **智能识别课程表**：直接上传 PDF / Word / Excel 课表，自动认出课程、教师、教室、星期、节次、周次，并识别学期开始/结束日期。
- **四个形态**：
  - 网页：双击 `index.html` 或 `node serve.js`。
  - PWA：`manifest.webmanifest` + `sw.js`，用 HTTP 打开后可安装。
  - APK：WebView 壳 + 原生桥；精确闹钟、高优先级通知、下课提醒、写入系统日历、开机重排。
  - 桌面：Electron 壳（WIP）；只有保存文件桥，AI 请求在桌面端可能受 CORS 限制。

---

## 截图

当前工作树的截图（不是设计稿）：

![周视图](docs/screenshots/week.png)

![设置](docs/screenshots/settings.png)

![AI 助手](docs/screenshots/ai.png)

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="手机周视图" width="280">
</p>

> 默认樱花配色目前偏艳，属于待调状态；见 HANDOFF 的「下一步」。

---

## 快速开始

### 网页 / PWA

不需要 `npm install`，没有构建步骤。

```bash
git clone https://github.com/Matchalove666/sakura-schedule.git
cd sakura-schedule
node serve.js
# http://127.0.0.1:5188
```

也可以直接双击 `index.html`。PWA 安装、通知、Service Worker 需要 HTTP，所以用 `serve.js` 或任意静态服务器打开根目录。

### Android APK

需要 JDK 17、Android SDK `build-tools;34.0.0` 与 `platforms;android-35`，以及 `zip`。

```bash
cd android
bash build.sh
# 输出：android/sakura-schedule.apk、dist/樱花课程表.apk
```

- 构建脚本会从仓库根目录同步 `index.html` / `assets` / `icons` 到 `android/app/src/main/assets/www`；这个目录是生成的，不提交。
- `android/debug.keystore` 是固定调试密钥（密码公开），已提交以让 CI 构建可复现、可覆盖安装；**正式分发请换成自己的 keystore，不要使用该调试密钥**。
- 当前 APK 显示名「樱花课程表」，包名 `cn.sakura.schedule`。

### 桌面（Electron，WIP）

```bash
npm ci
npm start                    # 开发运行
npm run build:desktop:win    # Windows portable
npm run build:desktop:mac    # macOS dmg / zip
npm run build:desktop:linux  # Linux AppImage / deb
```

CI 会在三平台（Windows/macOS/Linux）自动构建桌面壳并发布到 Release。

`main.js` / `preload.js` 只提供了「另存为」桥；AI 请求没有走 Electron 主进程，网页端 CORS 会拦住一部分接口。

### iOS

仓库里只有图标/启动图生成物与源 SVG；**没有 Xcode 工程，也没有原生 iOS App**。`dist/ios` 是图标包，别把它当成可安装的 iOS 应用。

---

## AI 助手（实验功能）

设置 → 其他 → **AI 助手**，填：

- 服务地址：任意 OpenAI 兼容接口（默认 DeepSeek）
- API Key
- 模型名（默认 `deepseek-chat`）

配好后周视图右下角出现 AI 按钮。支持「把数据结构改到周三第 3–4 节」「删掉电影美学」「把所有课改成 16 周」这类指令，也能贴一段文字生成整张课表。每次改动会先给出变更清单，确认后才写 store，写错可以撤销。

**请先读这几条：**

- Key 不进 `localStorage` / 备份：Android 用系统密钥库（Keystore）加密、桌面用系统钥匙串（safeStorage）、网页存会话级存储；仍建议单独申请、限额。
- JSON 备份会自动剥离 API Key，不再随备份导出。
- 网页版受浏览器 CORS 限制；Android 壳通过 `AndroidSakura.aiRequest` 透传 HTTP；桌面壳没有 AI 桥。
- 这是实验功能；模型输出不保证正确，确认清单再落库（已覆盖 JSON 解析、动作解析、apply/undo 的逻辑测试）。

---

## 智能导入（PDF / Word / Excel）

导入页 → **智能识别课程表**，上传 `.pdf` / `.docx` / `.xlsx`（也兼容 `.doc` / `.xls`）。文件在本地解析，不上传：

- PDF 用 pdf.js、Word 用 mammoth、Excel 用 SheetJS 提取文字；
- 再按「课程号-课程名[班号] 教师 周次,星期X,第N-M节,教室」这类自描述格式解析，并处理 PDF 换行拆字、跨行去重、多时段归并、周次范围；
- Excel 若是「行=节次、列=星期」的网格表，另有网格解析兜底；
- 识别后直接写入课表，并尝试识别学期开始/结束日期；识别不到开始日期时弹出滚轮选择，结束日期可不填。

识别准确度取决于文件排版；扫描件（纯图片无文字层）或特殊格式可能识别不全。

---

## 测试

```bash
npm test                                        # 纯逻辑：68 项（domain 44 + AI 14 + 节假日 10）
npm run build                                   # 单文件 HTML
```

真浏览器交互（Windows + Edge，需要先 `node serve.js`）：

```bash
npm run test:ui                                 # 29 项
```

`tools/cdp.mjs` 还支持注入 `tests/mock-bridge.js`，在桌面浏览器里模拟 Android 原生桥：

```bash
INJECT_FILE=tests/mock-bridge.js node tools/cdp.mjs "window.__nativeCalls"
```

CI（GitHub Actions）跑逻辑测试、语法检查和单文件构建，并构建 Android APK、Electron 三平台桌面壳（Windows/macOS/Linux），自动发布到 GitHub Release；UI 冒烟与真机不在 CI 里，原因见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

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
│  ├─ css/                    tokens / day-font / app
│  └─ js/
│     ├─ domain.js            周次/冲突/occurrence/CSV/ICS/分享码
│     ├─ store.js             localStorage 仓储 + 每张课表的外观/范围
│     ├─ secret.js            AI Key 等敏感信息的安全存储（三端路由）
│     ├─ native.js            Android 桥（闹钟/日历/文件）
│     ├─ i18n.js              中文 / English
│     ├─ ai.js                AI 助手（实验）
│     ├─ importer.js          PDF/Word/Excel 智能导入
│     ├─ ui.js                渲染 + 交互 + 设置
│     ├─ main.js              启动/提醒/原生同步
│     └─ vendor/              pdf.js / mammoth / SheetJS（本地化）
├─ android/                   Java WebView 壳（无 Gradle，aapt2 直接构建）
├─ build/                     Electron 图标
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ DEVLOG.md               制作历程
│  ├─ HANDOFF.md              给下一个 AI/开发者的交接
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

`dist/`、`release/`、`node_modules/`、`.shots/`、`android/build/`、`android/app/src/main/assets/www/` 都是生成物，已在 `.gitignore` 中排除。

---

## 制作历程与设计取舍

- [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md)：面向使用者的安装、升级、备份恢复、权限与故障排查说明。
- [`BUILDING.md`](BUILDING.md)：构建与迭代守则，含版本号规则、构建/发布流程、代码规范、禁止提交，后续改动必读。
- [`docs/DEVLOG.md`](docs/DEVLOG.md)：从 2026-11-17 的网页版、手工 APK 工具链、单次调课、REA 逆向设置，到 2026-12 的樱花主题、AI 助手、PWA/桌面壳/图标包。
- [`docs/HANDOFF.md`](docs/HANDOFF.md)：当前状态、已知缺口、下一步、发布流程、禁止提交的东西。
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：分层、occurrence、存储、Android 壳、线程规则。
- [`docs/REA-NOTES.md`](docs/REA-NOTES.md)：原 APK 6.2.10 的设置字段、资源文案、采用/未采用清单。

几个关键取舍：

- **WebView 壳而不是原生 Compose**：网页、PWA、Android、桌面共用一套 HTML/CSS/JS；只有闹钟、日历、文件、AI 透传交给原生。
- **本地存储（IndexedDB 为主、localStorage 兜底）**：零后端、零依赖，换机靠 JSON 备份；数据接近存储上限时会提示导出，代价仍是卸载即丢。
- **AI 只做「提案」不做自动落库**：所有改动先预览、再确认，保留撤销。
- **单次调整用 override 表**：`sessionId + date` 覆盖某一天，周视图、今日、提醒、日历共用同一份 occurrence。
- **debug 签名**：当前只适合自用/朋友安装，正式分发要换 keystore。

---

## 已知缺口

- 已在 Android 真机上使用，但原生桥（精确闹钟、系统日历写入、高优先级通知）的真机表现仍需持续验证。
- 默认樱花配色偏艳，主色色盘与饱和度还在调。
- AI 助手已有逻辑测试；Key 已改系统密钥库/钥匙串加密（桌面端仍无 AI 桥）。
- iOS 打包产物没有统一构建脚本；iOS 只有图标包。
- PDF/Word/Excel 智能导入按「自描述 + 网格」格式解析；扫描件（无文字层）、非标排版可能识别不全，需用 AI 助手兜底。
- 背景图片、动态取色没有做。
- 日历单向写入；提醒窗口 60 天；国产 ROM 后台限制。
- 设置页/文档在快速迭代中，个别说明可能落后于代码。

---

## License

本仓库自己的代码使用 [MIT](LICENSE)。

第三方：

- Parisienne 字体子集：SIL OFL 1.1，见 [`LICENSES/Parisienne-OFL.txt`](LICENSES/Parisienne-OFL.txt)。
- pdf.js（Apache-2.0）、mammoth.js（BSD-2-Clause）、SheetJS（Apache-2.0）：随 `assets/js/vendor/` 分发，供智能导入解析文件，许可证见 [`LICENSES/`](LICENSES/)。
- WakeUp课程表（`YZune/WakeupSchedule_Kotlin`，Apache-2.0）：只参考数据模型与产品概念，没有复制代码/资源。
- REA / apktool / JADX 只用于本地静态分析，不随仓库分发。
- 细节见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

