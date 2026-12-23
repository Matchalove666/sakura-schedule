# Handoff · 给下一个 AI / 开发者

> 快照：**v1.48.0，2026-12-23**。这是一个 WIP，不是完整版。
> 先读 `README.md` 的「当前状态」，再按下面的顺序看。
> 本文档须与代码同步更新：见 `BUILDING.md` §10「文档同步（强制）」。

## 0. TL;DR

- 产品：**樱花课程表 / Sakura Schedule**；历史名 Tide Schedule / 潮汐课表。
- 形态：网页、PWA、Android WebView 壳、Electron 桌面壳（WIP）、iOS 图标包（没有原生 App）。
- 数据：本机存储（IndexedDB 为主、`localStorage` 兜底 + 配额预警），无账号/云/后端。
- 测试：`npm test` **332 项**（13 个套件：domain 81 + AI 25 + 节假日 10 + store 19 + importer 40 + edu 48 + schools 9 + i18n 33 + secret 8 + sync 14 + sync-server 20 + feedback 7 + native 18）；`npm run test:ui` 230 项（跨平台入口 `tools/ui-test.mjs`，自动起服务与无头浏览器；CI 的 `windows-latest` 也跑）。
- 当前最大缺口：纯网页版的图片识别仍依赖用户自备视觉模型（安卓已内置 ML Kit 中文离线 OCR，v1.45.7；桌面端已接入系统 OCR：Windows WinRT / macOS Vision / Linux Tesseract，见批次 A）、真机验证仍在进行、APK 仅 debug 签名、iOS 无原生 App、桌面小组件临时禁用。品牌命名已统一（v1.19.0），PWA/Electron 一键构建已加；AI 请求层已硬化并支持桌面桥（v1.34.0）。

## 1. 先读什么

1. `README.md` — 能力、运行、构建、边界。
2. `docs/DEVLOG.md` — 两轮迭代的时间线和设计取舍。
3. `docs/ARCHITECTURE.md` — 分层、occurrence、存储、Android 壳、线程规则。
4. `docs/REA-NOTES.md` — 原 APK 6.2.10 的字段/文案与采用/未采用清单。
5. 本文件 — 现状、优先级、不要碰的东西。

## 2. 源码地图

```text
index.html                 入口；scripts 顺序：domain → store → native → i18n → ai → ui → main
assets/js/domain.js        纯逻辑：周次、冲突、occurrence、CSV/ICS/分享码、智能调整节次（smartSections）
assets/js/store.js         IndexedDB + localStorage 仓储；每张课表的 style/范围；默认设置含 ai
assets/js/native.js        Android 桥：闹钟/日历/文件/测试上课提醒（临时闹钟）/离线 OCR；不包含 AI（AI 在 ai.js）
assets/js/feedback.js      反馈：诊断信息收集 + 错误日志环形缓冲 + 问卷链接
assets/js/i18n.js          中文/English 后处理；data-no-i18n 保护用户数据
assets/js/ai.js            AI 助手：配置、请求、解析、preview/apply/undo
assets/js/ui.js            渲染/事件/设置列表/AI 面板/导入后配置流程（命名、周数、智能/精细/精确调整）
assets/js/main.js          启动、Web 通知、原生同步
assets/css/tokens.css     设计 token/主题
assets/css/day-font.css    Parisienne 子集（OFL）
assets/css/app.css         组件与布局
main.js / preload.js       Electron 壳：窗口 + 保存文件桥
build.js                   单文件 HTML（dist/樱花课程表.html）
serve.js                   本地静态服务器（PWA/通知/UI 测试）
sw.js                      Service Worker
android/                   Java WebView 壳；build.sh 同步根目录 assets + 下载/合并 ML Kit（mlkit-deps.txt）
```

`android/app/src/main/assets/www` 是 `build.sh` 生成的，不提交。
`dist/`、`release/`、`node_modules/`、`.shots/`、`preview/` 都不提交。

## 3. 跑与测

```bash
# 网页
node serve.js                 # http://127.0.0.1:5188

# 逻辑（332 项：domain 81 + AI 25 + 节假日 10 + store 19 + importer 40 + edu 48 + schools 9 + i18n 33 + secret 8 + sync 14 + sync-server 20 + feedback 7 + native 18）
npm test

# UI（跨平台，自动起服务与无头浏览器；本机需 Edge / Chrome）
npm run test:ui               # 230
```

`npm test` 不需要 `npm install`。桌面壳需要：

```bash
npm ci
npm start
```

## 4. 构建

### 单文件网页

```bash
npm run build                 # dist/樱花课程表.html
```

### Android APK

需要 JDK 17、Android SDK build-tools 34.0.0、platform android-35、`zip` / `curl` / `unzip`。首次构建会按 `android/mlkit-deps.txt` 下载 ML Kit AAR/JAR（缓存到 `android/.mlkit-cache`，可用 `SAKURA_MLKIT_CACHE` 指定）；原生库默认带 `arm64-v8a armeabi-v7a`，模拟器测试可 `SAKURA_ABIS=x86_64 bash build.sh`。

```bash
cd android
bash build.sh
# android/sakura-schedule.apk
# dist/樱花课程表.apk
```

- `build.sh` 会从根目录同步 `index.html`、`assets`、`icons`、`manifest.webmanifest` 到
  `android/app/src/main/assets/www`。
- `android/debug.keystore` 是固定调试密钥（密码公开），已提交以让 CI 构建可复现、可覆盖安装；当前 APK 是 debug 签名，正式分发需换成自己的 keystore。
- 显示名「樱花课程表」，输出文件名已统一为 `sakura-schedule.apk` / `樱花课程表.apk`；包名已改为 `cn.sakura.schedule`。
- 离线 OCR：`AndroidManifest.xml` 里有 ML Kit 的 `MlKitInitProvider` / `MlKitComponentDiscoveryService`；`build.sh` 只取 AAR 的 `classes.jar` / `assets` / `jni`，javac 与 d8 一并合并（无 Gradle）。APK 体积约 13MB（v1.45.6 约 2.4MB），不依赖 Google Play 服务。

### Electron

```bash
npm ci
npm start
npm run build:desktop:win    # Windows portable
npm run build:desktop:mac    # macOS dmg / zip
npm run build:desktop:linux  # Linux AppImage / deb
```

当前 `main.js` 提供保存文件桥、AI 请求透传桥（`ai-request`）、系统钥匙串（safeStorage）与本机离线 OCR 桥（`ocr-available` / `ocr-image`）。

### PWA

根目录 `index.html` + `manifest.webmanifest` + `sw.js` + `icons/` 用 HTTP 打开即可。
`dist/pwa` 是之前生成的打包副本，不是唯一源；没有一键 PWA 构建脚本。

### iOS

`dist/ios`、`icons/design`、`tools/_sakura*.svg` 是图标/启动图；**没有 Xcode 工程**。
不要把它当成可安装 iOS App。

## 5. AI 助手（实验）

入口：设置 → 其他 → AI 助手。

- 服务地址：OpenAI 兼容接口；默认 DeepSeek。
- 模型默认 `deepseek-chat`。
- Key 存系统密钥库/钥匙串（Android Keystore / 桌面 safeStorage / 网页会话级），不写
  `localStorage` 与备份；Android 通过 `AndroidSakura.aiRequest` 从 Java 发请求绕 CORS，
  桌面通过 `window.electronAi` 由主进程 `ai-request` 转发，网页用 `fetch`。
- 流程：输入 → system prompt + 课表快照 → 严格 JSON → 变更清单 → 用户确认 → store；
  支持撤销。
- 已有逻辑测试 25 项（JSON 解析、动作解析、apply/undo、无 Key 判定、网络错误/超时/重试/错误分类、三端路由）；
  模型输出必须按「提案」看待。
- **已知安全缺口**：
  - 网页端 Key 仅为会话级存储（浏览器本身不提供系统钥匙串）；
  - 网页端请求仍受浏览器 CORS 限制（浏览器约束，非应用问题）。

## 6. 当前已知问题 / 优先级

### P1（接手先处理）

1. Android 真机持续验证：通知、日历、文件、AI 桥、应用内更新下载安装；补 `adb logcat` 记录。Android 12+ 必须允许「闹钟和提醒」才能到点即响：启动会弹出不可跳过的强制权限引导，开齐才放行；未允许时测试上课提醒也会先引导去允许（原生 `AlarmScheduler` 仍保留非精确兜底）。已在 AVD 模拟器上全流程走查一轮并修掉发现的问题（v1.34.4，见 DEVLOG §12），真机仍要持续验证。
2. APK release 签名与版本流程；当前只有 debug keystore。
3. iOS 原生 App：目前只有图标包与启动图，无 Xcode 工程。

### P2

4. 动态取色（「背景图片」已在 v1.35.0 完成）。
5. **桌面小组件（待做）**：恢复并完善 `WidgetProvider`（目前代码保留、Manifest 中 `android:enabled="false"` 临时禁用），提供 4×2 桌面小组件，直接展示今日课表 / 下一节课、教室与倒计时。
6. **文档同步**：已列为强制规则（`BUILDING.md` §10 / `CONTRIBUTING.md`）；本次已把全部文档校准到 v1.48.0、332 项逻辑测试与 230 项 UI 冒烟。
7. **图片识别**：安卓版未配置 AI 时走本机 ML Kit 中文离线 OCR；桌面端（Electron）通过 `assets/js/node-ocr.js` + `window.electronOcr` 调用系统 OCR（Windows `Windows.Media.Ocr` / macOS Apple Vision / Linux Tesseract），同样不联网、不需要 Key；已配置 AI 仍优先走 `SakuraAI.recognizeImage()`，纯文本模型识别失败会自动回退离线 OCR，也可手动点「离线识别」。纯网页版未配置 AI 时仍弹 `image-ai-guide`（离线识别研发中），识别准确率取决于图片质量，必要时回退 PDF/Excel 或手动录入。
8. **账号同步**：`server/` 需要自己 `wrangler deploy`；默认 `*.workers.dev` 国内部分网络不稳，长期用建议绑自定义域名。同步是整份覆盖 + 版本号冲突提示，没有行级合并；云端备份不含本机背景图（`cloudPayload` 剔除，恢复后保留本机那张）。端到端加密下，密码与恢复码同时丢失则云端数据无法恢复。
9. **英文公告**：`RELEASE_NOTES` 以中文书写，英文界面靠 `i18n.js` 词条翻译（公告条目、更新弹窗正文都是按文本匹配）；新增公告 / CHANGELOG 条目时必须同时补英文词条，否则英文界面会显示中文。
10. **应用内更新后台下载与自动预下载（待做）**：更新下载中支持「后台下载」收起弹窗 + 通知栏进度条/下载完成点击直达安装器；Wi-Fi 下检测到新版本可自动静默预下载并校验（设置页提供「Wi-Fi 下自动下载更新」开关，默认开启，流量环境不自动下）；自动复用已下载完整的同版本 APK 缓存，切新版本时清理旧 `.apk` / `.part` 缓存。
15. **全局 UI 细节优化（待做）**：① **顶栏按页面做减法**：只在「课表」周视图保留完整快捷按钮，「今日」页仅保留必要入口，「导入」「个人」页右上角清空；② **周视图定位与排版**：今天那一列的星期/日期用主题色圆角胶囊高亮、正在上的课使用**柔和边框**高亮、课名与教室拉开视觉主次；③ **「今日」页首屏收紧**：手机端压缩顶部日期与天气为紧凑一行让首屏直接露出今日课程，「明天预告」卡片支持点击查看详情；④ **「个人」页状态提示与分组**：为「关于与更新」（有新版本）、「上课提醒」（缺权限）加醒目状态胶囊/红点，并区分高频/低频项分组间距。（暂不做弹窗底部抽屉化。）
16. **考试安排与考试倒计时（待做）**：支持给课程挂载考试日期、起止时间、考场与座位号；在「今日」页展示考试倒计时卡片，并接入精确闹钟考前提醒。
17. **双人空课对比（待做）**：基于现有多课表/分享码能力，支持选择两张课表进行本地空课比对，在周视图中高亮双方同时没课的时间段，方便约饭、自习与社团排班。
18. **课程轻量作业 / 实验备忘（待做）**：在课程详情内挂载极简待办（含截止日期），对应课程块右上角显示轻提示点，并在「今日」页支持顺手勾选完成。
19. **上课自动静音 / 下课自动恢复（待做，Android）**：可选开启，借助系统免打扰权限在到点上课时自动切静音/震动、下课后恢复原音量。
20. **请假 / 考勤小计数（待做）**：在课程详情内轻量记录请假与缺勤次数（支持设定上限阈值提醒，防触及取消考试资格红线）。
23. **原生手感与极简界面精修（待做）**：① **课程详情抽屉跟手下拉关闭**（`.detail-sheet` 顶部横条下滑超阈值/快滑收起，不足自动回弹）；② **Android 侧滑返回拦截**（核查并确保 `MainActivity` 接通 `handleBack`，开着弹窗或设置子页时优先关弹窗/退上级，不直接退桌面）；③ **轻按压回弹反馈**（课程块、胶囊按钮加 `scale(0.97)` 轻压微动效）；④ **周末无课自动隐藏周六日**（智能 5 列模式，周一～周五列宽增加约 40%，带开关可随时展开 7 列）；⑤ **底部导航栏轻盈化 + 图标点击动效优化**（去硬分割线改为轻毛玻璃 + 淡色胶囊选中底，给底部 4 个图标加上流畅的弹性缩放/微弹跳过渡动画，消除生硬硬切）；⑥ **顶栏「今」胶囊替代宽按钮**（非本周时用极简「今」小胶囊回本周，避免顶栏抖动）。
24. **精简冗余设计与设置瘦身（待做）**：① **设置二级页合并瘦身**：合并「外观与配色 + 显示范围」为「外观与显示」，合并「提醒 + 手机」为「提醒与权限」（含日历同步），「数据」页去重只保留存储空间与清空数据；② **「功能开关」瘦身**：去掉过度细碎的 20+ 开关（保留 AI 助手、冲突提示、过渡动画等少数有意义项），将「按键震动」独立拎出；③ **移除「个人」页顶部「搜索设置」输入框**；④ **移除周视图底部「N 节课 · M 门」统计胶囊**；⑤ **清理已隐藏残留的「时钟」页（`clockView`）代码与样式**，同步更新 `ui-smoke.js`。
25. **从 WakeUp 课程表一键迁移（待做）**：支持导入 WakeUp 导出的 `.wakeup_schedule` 文件及分享口令，自动解析作息时间、学期周数、课程与时间段并无痛迁移到本应用。
26. **个性化与锁屏壁纸式课表图导出（待做）**：① 升级课表图片导出（替换现有简单截图导出），支持生成适配手机屏幕比例的高清课表图 / 锁屏壁纸（自动留出顶部锁屏时间区，可选是否带时间轴、周末与背景图）；② 支持导入本地 `.ttf`/`.otf` 自定义字体，并新增莫兰迪 / 糖果 / 复古等多套预设课程色盘。（暂不做「本周已上课自动变淡」。）
27. **教务「手动辅助导入」兜底（待做）**：在教务登录内嵌 WebView 中增加手动辅助模式，全自动识别失败时支持用户手动点选页面中的课表区域或切换 iframe 抓取，提高冷门/改版教务的导入成功率。
28. **教务识别准确率深度强化（待做）**：① **跨 `iframe` 注入 XHR/Fetch 抓包钩子 + 切学期去旧缓存**（递归监听子 `iframe` 请求，按最后一次有效课表响应优先，防止旧学期课表混入）；② **按响应体特征通用 JSON 嗅探**（覆盖 URP / 树维 / 青果 / 自研教务，识别含课名+星期+节次/周次特征数组并顺手抓作息时间接口）；③ **`getBoundingClientRect` 坐标定位法**（针对非 `<table>` 的 Vue/React/`div` 绝对定位课表，按表头 x 与左侧节次 y 坐标精准算出星期与起止节次）；④ **JSON + DOM 交叉补全**（按星期+节次+课名合并补齐缺失的教室、教师或周次）；⑤ **AI 兜底解析清洗后的课表区**（本地规则 0 命中或高异常且已配 AI 时启用）；⑥ **一键本地脱敏上报样本**（纯本地抹除学号/姓名/Cookie，仅导出课表区 HTML 骨架或 JSON 结构便于快速补齐新学校规则）。
29. **教务浏览器防卡死与加载体验优化（待做，`MainActivity.java`）**：① **顶部实时加载进度条 + 10–12 秒慢加载提示条**（提醒确认校园网/VPN，并提供快捷「切换 HTTP/HTTPS」「切换手机/电脑版」「清缓存重登」「改用截图导入」）；② **修复 `onCreateWindow` 新窗口跳转卡白屏**（改用临时隐藏 WebView 接住目标 URL 后交主 WebView 加载并销毁）；③ **支持常见认证协议跳转**（允许微信 `weixin://` / 企业微信 `wxwork://` / 钉钉 `dingtalk://` 等统一身份认证拉起）；④ **同域名 SSL 证书会话内记忆 + 不对 HTTP 401/403 强行覆盖错误页**（防连弹证书弹窗与挡住正常登录重定向）；⑤ **工具栏新增「清缓存重登」**（一键清掉脏 Cookie 与缓存，解决循环重定向）。
30. **教务生态融合与云端规则热更新（待做，支持联网辅助）**：产品定位不以纯离线为卖点，允许联网辅助能力——① **补齐主流冷门教务协议**：在 `edu.js` 原生内置 URP / 树维 / 青果 / 金智解析器；② **`.ics` 日历文件导入**：在 `importer.js` 支持解析 `VEVENT` / `RRULE` 并自动并入「智能识别课程表」分流，通吃 GitHub 各类 F12 导出脚本；③ **AISchedule 格式兼容层（沙箱隔离）**：兼容小爱课程表标准输出结构，脚本仅在教务侧受控运行不接触主存储/原生桥；④ **学校规则云端热更新**：维护 `rules/` 学校规则库，App 联网时通过 GitCode / jsDelivr 多源自动拉取最新规则并本地缓存，新增学校或修复教务改版无需重发 APK。

### 已完成（供对照）

- 品牌统一（v1.19.0）：UI/标题、系统日历名、下载目录、通知提示、构建产物、图标 title、代码包名 `cn.sakura.schedule`、存储键 `sakura.db.v1`、分享码前缀 `SAKURA1-` 均已统一。
- AI Key（v1.19.0）：导出 JSON 自动剥离 `settings.ai.apiKey`；Android Keystore / 桌面 safeStorage / 网页会话级存储。
- 持久化（v1.19.0）：IndexedDB 为主 + localStorage 兜底 + 配额预警。
- PWA/Electron 一键构建、三平台 CI 桌面壳构建并发布 Release。
- 13 节默认课表、应用内更新、日期滚轮、PDF 导入按星期列重建文本。
- AI 硬化（v1.34.0）：请求层超时（网页 60s / Android 桥 155s）、瞬时失败重试 1 次、错误分类提示；Electron 主进程 `ai-request` 透传桥；`tests/ai.test.js` 14 → 24 项。
- UI 冒烟进 CI（v1.34.3）：`npm run test:ui` 改为跨平台入口 `tools/ui-test.mjs`（自动起服务、找 Edge/Chrome、失败非零退出）；CI 新增 `ui-smoke` job，在 `windows-latest` + 无头 Edge 上跑 94 项。
- 背景图与同步修复（v1.35.1）：选图 input 移到 `body`（从系统相册返回时 `sakura:resume` 重绘 `#app` 不再丢 `change`）；云同步载荷剔除 `settings.bgImage`（修复设背景图后上传 413「备份太大」），下载 / 找回保留本机背景图；切后台 / 页面隐藏时立即 flush IndexedDB；逻辑 225 → 226、UI 冒烟 105 → 106，同步 13 → 14。
- 触屏手感（v1.35.2）：`:hover` 视觉态全部收进 `@media (hover: hover)`（触屏不卡悬浮）、可点控件禁双击缩放与长按选字、同弹层重绘不重放入场动画、弹层 `dvh` 适配软键盘；UI 冒烟 106 → 108。
- 课表背景图（v1.35.0）：外观页选图（canvas 压到 ≤1024px JPEG、≤700KB，存 `settings.bgImage`，只在本机、随备份导出），遮罩浓度 0–85 实时预览；周视图课表板 `.board.has-bg` 叠照片；`store.normalize` 校验 data URL；逻辑 224 → 225、UI 冒烟 100 → 105。
- 模拟器深测与修复（v1.34.4）：在 AVD（Android 14）上走查全部页面 / 导入导出 / 教务登录 / 更新，修复系统返回键直接退出、Android 上 AI 桥调不通（non-injected object）、加时间段跳顶弹键盘、i18n 缺词与单复数、坏 CSV 写入按钮、错误提示漏英文异常、toast 遮挡底栏；逻辑测试 221 → 224，UI 冒烟 94 → 100。
- 导入新建课表与配置流程（v1.42.0）：所有导入方式（CSV / 智能识别 / 图片 / 教务 / 分享码）都新建课表、不覆盖现有课表；导入后进入配置流程——命名与周数（含「修改周数和起始开学日」入口跳设置 → 学期页）、上课时间（默认「智能调整」按每节 / 课间时长与早 / 下午 / 晚三个板块起止时间排节次，可切「精细调整」逐节修改）、确认后进入「精确调整」页逐节确认（调整后需重新确认）；自带作息时间的导入跳过智能调整直接进入精确调整页；四套主题各配一张对应色调的进入加载页；逻辑 238 → 246、UI 冒烟 108 → 135。
- 测试上课提醒（v1.43.0）：设置 → 提醒与通知新增「测试上课提醒」按钮，点击后临时生成一门 5 秒后开始的「测试课程」并弹出上课提醒（不写进课表）；Android 走真实闹钟链路（`native.js` 的临时 `testAlarm` 注入 `alarmList()`，关闭提醒时也能验证），网页端 5 秒计时后调用 `sendNotification()`；新增 `tests/native.test.js` 4 项，逻辑 246 → 251、UI 冒烟 135 → 139。
- Android 14+ 提醒修复与精确闹钟入口（v1.43.1）：Android 14 起 `setAlarmClock()` 也要 `SCHEDULE_EXACT_ALARM`（默认拒绝），旧降级分支抛 `SecurityException` 被 `sync()` 整体吞掉导致一条闹钟都没排上；改为无权限时降级 `setAndAllowWhileIdle`、逐条 try/catch；`status()` 增 `exact`、新增 `openExactAlarmSettings()`；设置 → 提醒与通知新增「精确闹钟」状态行与「去开启」按钮；逻辑 251 → 253、UI 冒烟 139 → 143。
- 精确闹钟改为必须权限（v1.43.2）：`missingMandatory()` 加入 `exact`，Android 12+ 未允许「闹钟和提醒」时启动弹不可跳过的强制权限引导（与通知、日历并列标「必须」，无关闭按钮），「一键开启」跳系统「闹钟和提醒」页，返回后 `sakura:resume → afterPermissionChange()` 自动复查放行并续申请其余必须权限；权限引导弹窗与审计弹窗新增「精确闹钟」行；设置 → 提醒与通知的「精确闹钟」行改为「未开启 + 去开启（主按钮）」；未允许时点「测试上课提醒」不再排闹钟而是弹强制引导并提示先允许；原生降级兜底保留；逻辑 253 项不变（i18n 补充文案断言）、UI 冒烟 143 → 150。
- 锁屏通知引导（v1.43.3）：设置 → 提醒与通知新增「锁屏通知」行（原生）——说明「锁屏看不到提醒？到系统通知管理里勾选「锁屏通知」和「悬浮通知」；想熄屏自动亮屏再开「亮屏提醒」」，「去设置」走新 action `native-lockscreen-guide`：`openNotificationSettings()` 跳系统应用通知管理页 + 系统 Toast 提示勾选锁屏 / 悬浮通知；逻辑 253 项不变（i18n 补充文案断言）、UI 冒烟 150 → 152。
- 锁屏通知改为必须权限（v1.43.4）：系统无查询锁屏开关的接口，用 `settings.lockScreenGuided` 持久化标记 + 强制引导——`missingMandatory()` 加入 `lockscreen`（通知 → 精确闹钟 → 锁屏通知 → 日历），缺它时启动强制弹窗不可关闭；弹窗新增「锁屏通知」行（`ICON.lock`、必须、`perm-request data-perm="lockscreen"`）；点开启跳系统应用通知管理 + Toast 提示勾选锁屏 / 悬浮通知，返回 App（`sakura:resume → afterPermissionChange` 消费 `_lockPending`）记为已完成并自动放行、续申请下一项；提醒页「锁屏通知」行改状态式（未开启+去开启主按钮 / 已开启+去设置 ghost）；逻辑 253 项不变、UI 冒烟 152 → 159。
- 课程详情底部卡片弹层（v1.43.5）：`detailModal()` 从右侧全高 `.drawer` 改为 `.detail-sheet` 底部卡片（`overlay is-sheet`，宽 `min(480px, 100%)`、高随内容、`max-height 88dvh`），把手 + 关闭 + 卡片（课程色条标题 / `.ds-sess` 图标信息行：星期·周次、第 x–y 节 + 上下课时间、地点、教师 / 备注 / 冲突提示 / 临时调整）+ 固定底栏（大编辑 + 复制 / 删除图标按钮 + 提前 / 推后一周），全部功能保留；移除旧 drawer/detail 样式，新增 `.detail-sheet` / `.ds-*`，新增 `ICON.pin`；逻辑 253 项不变、UI 冒烟 159 → 164。
- 上课提醒仍收不到修复 + 排程诊断 + 后台运行引导（v1.43.6）：去掉 `ReminderReceiver` 里未获 vivo 准入的 `notification.superx.*` extras（避免被 OriginOS 当原子通知吞掉、不回落普通通知），提醒通知与「测试通知」走同一标准路径；`status()` 增 `alarms`（原生已存闹钟条数）/`batteryFree`，新增 `requestIgnoreBattery()` / `openAppSettings()` 与清单 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`；提醒页新增「闹钟排程」行（已排 N 条 · 下一条 MM-DD HH:MM · 课程名 + 重新同步）与「后台运行」行（自启动 / 后台高耗电说明 + 忽略电池优化 / 应用设置）；补齐 1.43.3 公告英文；本地 Android 14 模拟器实测 5 秒测试提醒正常触发弹通知；逻辑 253 → 257（native 6 → 9、i18n 15 → 16）、UI 冒烟 164 → 171。
- 全屏提醒 + 大课间 + 课表删除 + 教务 PDF 识别修复 + 开学日期说明（v1.44.0）：提醒与通知新增「全屏提醒测试」（5 秒后弹出全屏「测试课程」并可关闭；真实上课提醒到点按「全屏提醒」开关拉起全屏页）——Android 加 `USE_FULL_SCREEN_INTENT` + `ReminderActivity`（锁屏/熄屏点亮屏幕、程序化全屏页 + 关闭提醒）、`AlarmScheduler` 透传 `full`、`ReminderReceiver` 的 `setFullScreenIntent` + `ACTION_CLOSE`、`SakuraBridge.status().fullScreen` 与 `openFullScreenSettings()`，网页版 `main.js` 挂载 `.fsr` 覆盖层；智能调整 `smartSections()` 增 `bigBreak`（上午两节为大课、大课间插入）与 UI 开关/时长；我的课表每行 `.sheet-del` 删除（确认弹窗）；`assets/js/vendor/cmaps/` 补齐 pdfjs 全套 CMap（单文件版内联）+ 旋转坐标归一化 + 按星期列解析器，修复 iText 教务网格 PDF（未内嵌字体 + `/Rotate 90` + 一格多课 + 跨页）识别并带出节次时间，`detectTermDates` 跳过打印时间；开学日期处新增「开始上课那天」说明；逻辑 257 → 268（domain 70、importer 21、i18n 18、native 12）、UI 冒烟 171 → 191。
- 教务系统登录加固（v1.44.1）：`MainActivity.showEduLoginTab` 的教务内嵌 WebView 增加「加载失败」错误页（「重新加载」+「用浏览器打开」）、`onReceivedSslError` 弹窗「继续访问」、顶部「电脑版 / 手机版」UA 切换、`setSupportMultipleWindows(true)` + `onCreateWindow` 复用当前 WebView 支持 `window.open` 新窗口；新增 `openExternalUrl()` 交给系统浏览器兜底。逻辑 / UI 测试数不变，版本 v1.44.1（versionCode 135）。
- 首屏上手 + 分享码完整克隆 + 二维码 + 热门学校 + 图片识别引导（v1.45.0）：空课表加「3 步上手」引导与「导入课表」主按钮（`.btn-lg`）；`encodeShare`/`decodeShare` 增 `st`（节次时间）/`stl`（外观），`import-share` 导入后应用并跳过配置流程直接可用；vendor `qrcode-generator` 加分享码「二维码」（过长降级复制）；`schools.hot()` + 学校弹窗「热门学校 · 可直接导入」、搜索自动聚焦、教务浏览器默认电脑版 UA；未配置 AI 时图片识别改为 `image-ai-guide` 友好引导；逻辑 268 → 271（domain 72、i18n 19）、UI 冒烟 191 → 201。版本 v1.45.0（versionCode 136）。
- 大课间自动推断 + 导入节次以文字为准（v1.45.1）：`smartSections` 去掉 `bigBreak` 手动开关，改按板块起止 + 每节/课间时长自动推断大课间（`extra>0 且 N≥3` 时第 2 节后插入，长度 = 课间 + extra），返回 `bigBreaks`；`deriveSmartParams` 与智能调整 UI 移除大课间开关/时长，预览显示「自动识别大课间」；`importer` 新增 `detectPeriodFromCell`（识别 `05-06(07)节`→5~7、`N-M节`、`第N节`），`parseCell` 以课表文字写的节次为准，覆盖按行推断；逻辑 271 → 274（importer 23、i18n 20）、UI 冒烟 201 → 200。版本 v1.45.1（versionCode 137）。
- 教务中文节次标签 + 课程文字节次优先（v1.45.2）：`edu.parseSectionSpec` 新增中文数字节次解析（`第一二节`→1–2、`第七八节`→7–8、`第九十节`→9–10、`第十一二节`→11–12、`第五至七节`→5–7）；`parseQzTimeText` 与 `qzBlockCourse` 支持从课程格文字提取中文/阿拉伯数字节次并优先于排版行；`parseQiangzhiTimetable` 表头/说明行不再计入 fallback 行号，修复整体下移；服务大厅 `parseCellCourses` 同步支持中文节次。逻辑 274 → 276（edu 38 → 40），UI 冒烟 200 不变。版本 v1.45.2（versionCode 138）。
- 课程块虚化仅限单双周（v1.45.3）：`domain.isOddEvenWeeks(weeks)` 判断周次是否全部同奇偶且步长 2；`weekOccurrences` 与 `weekBlocks` 中非本周课程仅单双周保留并淡化（仍受「紧邻下周还会上」限制），普通周次 / 分散周次课程非本周直接隐藏；调课 / 停课仍按本周显示不淡化。外观页开关改为「淡化显示单双周课程」并更新说明与 i18n。逻辑 276 → 282（domain 72 → 77、i18n 20 → 21），UI 冒烟 200 → 204（单周课在双周淡化 / 普通周次正常显示 / 已结束普通周次不残留 / 外观页开关文案）。版本 v1.45.3（versionCode 139）。
- 教务导入保留隐藏明细（v1.45.4）：新版强智课程格的展示态 `kbcontent1`（课名+周次）与 `display:none` 的明细 `kbcontent`（老师/教室）不再被 `removeHiddenBlocks` 整块删掉，`qzCellBlocks` 返回 `{html,hidden}`，`mergeCellCourses` 按课程名合并补齐老师/地点；`parseSectionSpec` / `parseQzTimeText` / `parseCellCourses.isPeriod` 支持 `[05-06-07]节` → 5–7 节；修复 `第十一十二节` 被解析成 11–11；周次行与节次行分行时拼接解析；`addSession` 老师为空时并入同名课程。逻辑 282 → 284（edu 40 → 41、i18n 21 → 22），UI 冒烟 204 不变。版本 v1.45.4（versionCode 140）。
- 服务大厅课表页（FullCalendar 周视图）导入（v1.45.5）：服务大厅「我的课表」页面不是 JSON 接口也不是网页表格，而是 FullCalendar 事件（`lay-tips` 属性里带课程 / 星期 / 节次 / 上课周次 / 教学场地 / 授课教师明细表，`fc-title` 三行只有课名 / 教师[周次][学时] / 教室）。新增 `parseServiceHallCalendar(html)` 解析这些事件（`fcTipsFields` 解 lay-tips、`fcTitleLines` 兜底、课程名去 `[课程代码]`、教师/场地顿号分隔、`不用场地` 视为空）；`parseHallRooms` 处理轮换场地 `篮球场1 [4,6-16周]游泳池 [1-3周]`（同周次多间合并、不同周次拆节）；`deriveSectionsFromSpans` 从事件 `data-full` 反推逐节作息（偏低中位数补齐，推不出返回 null）；`parseServiceHallHtml` 先试日历解析再退回网页表格；`confirm-image` 没带作息时按课程最大节次用 `D.resizeSections` 补足并放开 `style.sectionTo`；来源提示区分「课表页面 / 网页表格」。逻辑 284 → 288（edu 41 → 44、i18n 22 → 23），UI 冒烟 204 → 207。版本 v1.45.5（versionCode 141）。
- 版本检测国内镜像与失败原因细分（v1.45.6）：`fetchReleases()` 改为 GitHub API（6 秒）失败后依次试 jsDelivr 国内镜像 `fastly.jsdelivr.net` → `gcore.jsdelivr.net` → `testingcf.jsdelivr.net` → `cdn.jsdelivr.net`（各 3 秒，最坏 18 秒，原 27 秒）；全部失败时抛出带 `kind` 的错误（`net` / `timeout` / `rate`，403/429 视为限流，AbortError 视为超时），`checkVersion` 显示「网络不可用 / 检测超时 / 被限流」替代笼统的「版本检测不可用」。逻辑 288 → 289（i18n 23 → 24），UI 冒烟 207 → 209。版本 v1.45.6（versionCode 142）。
- 安卓离线图片识别（v1.45.7）：安卓壳接入 ML Kit 中文离线 OCR（`android/mlkit-deps.txt` + `build.sh` 下载/合并 AAR，Manifest 手写 ML Kit provider/service；`SakuraBridge.ocrAvailable()` / `ocrImage(id, dataUrl)` → `sakuraNative.onOcrResult`）；`native.js` 增加 `ocrAvailable` / `ocrImage`（40 秒超时）；`importer.js` 新增 `parseOcrTimetable(ocr, totalWeeks)` 按表头坐标定星期列、左侧节次定行带（容错「1-25」这类把节认成 5 的标签）、同列按 y 聚块并按多个周次行拆同格多课、`parseOcrCell` 解析课名/教师/地点/周次（丢了「周」、单双周、无周次默认全学期并提示）；`ui.js` 未配置 AI 且 `nat.ocrAvailable()` 时直接本机识别（不弹必须 AI 引导），已配置 AI 仍优先 AI，其他平台仍弹 `image-ai-guide`（第 ③ 条说明安卓已支持、其他平台研发中）；`compressImage` 增加 FileReader 回退修复部分 WebView 读不了 `blob:` 图片。在 Android 14 模拟器实测识别 9 门课并成功写入课表。逻辑 289 → 304（importer 23 → 32、native 12 → 17、i18n 24 → 25），UI 冒烟 209 → 217。版本 v1.45.7（versionCode 143）。
- 版本检测多源并行 + npmmirror 国内源 + 结果缓存（v1.45.8）：`package.json` 去掉 `private` 并加 `files`（只发元数据），CI 新增 `publish-npm`（`needs: [publish-desktop]`，仅 main；有 `secrets.NPM_TOKEN` 时 `npm publish` 并触发 npmmirror 同步，已发布版本跳过，未配置则跳过）；`ui.js` 的 `fetchReleases()` 改为 7 个源并行竞速（GitHub Releases 完整数据返回即采用；npmmirror `/latest`；data.jsdelivr.com 版本列表取最高；jsDelivr 四个文件镜像；各自限时、整体 6 秒，只有版本号的源返回后等 1 秒看 GitHub 是否更完整）；`checkVersion()` 成功写入 `localStorage['sakura.version.cache.v1']`，全部源失败时回退显示「已是最新版本 / 发现新版本 vX（N 分钟/小时/天前检测）」（发现新版本仍可打开更新弹窗）；i18n 补缓存提示句式与公告英文。逻辑 304 → 305（i18n 25 → 26），UI 冒烟 217 → 221。版本 v1.45.8（versionCode 144）。
- npm 可信发布（OIDC）与安卓依赖镜像加固（v1.45.9）：`publish-npm` 加 `id-token: write`、Node 24、去掉 `registry-url` / `NODE_AUTH_TOKEN`，改用 OIDC 直接 `npm publish`（无需长期 `NPM_TOKEN`，规避 npm 2027 年取消 2FA 绕过令牌直接发布）；npm 包需登记 GitHub Actions 受信任发布者并勾选 `Allow npm publish`（否则默认仅 stage publish），2 天内完成一次真实发布验证后删除 `NPM_TOKEN`。`android/build.sh` 的 ML Kit 依赖下载改为 6 镜像 + 3/6/9 秒退避重试，解决 Google Maven 404 / Maven Central 429 导致的 CI 安卓构建失败。版本 v1.45.9（versionCode 145）；测试计数不变（逻辑 305、UI 冒烟 221）。
- 桌面端离线图片识别 + 审计缺陷修复（v1.46.0）：新增 `assets/js/node-ocr.js`（Windows WinRT / macOS Vision / Linux Tesseract 本机 OCR）与 Electron IPC 桥 `window.electronOcr`，`importer.js` 增强离线 OCR 版面解析（`detectOcrCells` 彩色卡片连通域、`fitOcrDayColumns` 等距补列、单字/繁体/英文星期表头、`splitOcrLineByCols`、`detectOcrSectionTimes`、中文连节与同行混排拆分）；`ui.js` 增加 Canvas 预处理 `prepareOcrImage`、AI 失败自动回退离线 OCR、独立「离线识别」按钮、拖拽/粘贴图片与识别结果内联编辑；`SakuraBridge.ocrImage` 移到后台线程并宽高独立缩放、回传 `els`。同时修复：night 深色主题被重置、`checkReminder` 四重缺陷（overrides / 下课开关与提前量 / i18n / 只清非今日记录）、`nowState` 与 ICS 导出忽略单日调课停课、拖拽图片落入 JSON 解析分支、`dragBlock` 节次上限写死 20、AI override 日期按 UTC 解析与越界节次、Service Worker 漏缓存与离线兜底、`serve.js` 目录穿越/MIME、`MainActivity` 路径穿越/二进制编码/MIME、Electron 外链协议白名单。逻辑 309 → 315（domain 80、store 18、i18n 27），UI 冒烟 224 不变。版本 v1.46.0（versionCode 146）。
- 应用内更新多源加速、断点续传与 GitCode 同步（v1.46.1）：`ui.js` 新增 `buildApkMirrors`（GitCode 国内源 → gh-proxy / ghfast / ghproxy.net → GitHub 直连），更新弹窗显示速度与线路、支持取消与失败后「浏览器下载」；`native.js` 新增 `downloadUpdateMulti` / `cancelUpdateDownload` / `openExternalUrl`（兼容旧桥）及进度 `speed`/`source` 透传；`SakuraBridge.java` 重写下载器支持 `.part` + `Range` 断点续传、低速（<16 KB/s）自动切源、手写重定向、`PK\x03\x04` 校验与 `cancelUpdateDownload`；新增 `tools/sync-gitcode.mjs` 接入 CI `Publish APK to GitCode Release`（未配 `GITCODE_TOKEN` 自动跳过）。逻辑 315 → 319（i18n 28、native 20），UI 冒烟 224 → 227。版本 v1.46.1（versionCode 147）。
- 教务直连与文件智能导入全面加固（v1.46.2）：修复 `MainActivity.onReceivedSslError` 提前 cancel 导致点「继续访问」无效、抓取 HTML 先剥离 script/style/svg 并优先保留课表 iframe、强智/新正方接口异常时自动回退页面解析；`edu.js` 新增 `parseTableGrid` 展开 `rowspan`/`colspan`、`parseCellCourses` 防止「实验」课名被误判成教室、`parseServiceHallCalendar` 兼容 `<div class="fc-event">`；`importer.js` 支持 `.docx` 表格课表（`mammoth.convertToHtml` + `htmlTablesToRows`）、Excel 合并单元格与多工作表、`parseCellAll` 一格多课/单双周/单教师、`parseGrid` 合并去重比对周次、PDF 全角括号与单双周、`bufToText` GB18030 回退。逻辑 319 → 328（importer 40、edu 48、i18n 29），UI 冒烟 227 不变。版本 v1.46.2（versionCode 148）。
- 导入全流程交互体验升级（v1.47.0）：PDF/Word/Excel/CSV/图片/教务统一可编辑预览（`renderPreviewListHtml`）+ 冲突/缺教室/周次待核对标黄置顶（`analyzePreviewCourses`）+ 点击展开微调星期/节次/周次；预览支持「覆盖当前课表」与「撤销本次导入」；向导第 1 步支持直改开学日期、快捷周一、非周一对齐与「直接完成」；教务卡片突出「选择学校」并折叠协议高级区，文件选区自动分流图片与 CSV；Android 教务 WebView 检测到课表后右上角按钮自动变绿提示。逻辑 328 → 329（i18n 30），UI 冒烟 227 → 234。版本 v1.47.0（versionCode 149）。
- 文件/图片卡片彻底合并 + 上课通知全面优化（v1.47.1）：导入页合并为单张「智能识别课程表（文件 / 图片）」卡片；`AlarmScheduler` 有精确权限时优先走系统级 `setAlarmClock` 穿透 Doze，`BootReceiver` 补全时间/时区/精确权限广播监听；`ReminderReceiver` 稳定 `notifId` 防通知栏堆叠并新增「5 分钟后再提醒」；`ReminderActivity` 新增「5 分钟后再提醒」、实时时钟跳动与 60 秒自动超时防亮屏耗电；`native.js` 修复 `lead=5` 连弹重复通知与早报连堂计数。逻辑 329 → 331（i18n 31、native 21），UI 冒烟 234 → 235。版本 v1.47.1（versionCode 150）。
- 编辑课程编排与不自动弹键盘 + 课程详情「此后停课」与胶囊快捷栏（v1.47.2）：打开编辑课程弹窗不再自动聚焦 `#form-name`；预览置顶、教师与地点双列并排（`.is-compact-2`）、时间段上移、颜色与备注下置；`domain.js` 与 `store.js` 增 `session.stoppedFrom` 支持，课程详情新增「此后停课」（`虚化保留` 带删除线且排除提醒/今日/日历、支持一键 `恢复上课`，或 `直接删掉` 移除当前周起后续周次），并将底部小字行重做为三列胶囊快捷栏（`提前一周` / `推后一周` / `此后停课`）。逻辑 331 → 333（domain 81、i18n 32），UI 冒烟 235 → 241。版本 v1.47.2（versionCode 151）。
- 导入导出三段分类与弹窗化 + 2 步精确向导 + 移除全屏提醒 + 停课 4 处 Bug 修复（v1.48.0）：修复 `stoppedFrom` 混入今日临时取消、今日页停课误用周视图周次、单双周停课前一周残留淡化块、`shiftCourse` 未平移 `stoppedFrom`；彻底移除前后端与 Android `ReminderActivity` 全屏提醒功能；导入导出页改为三段 Tab（导入课表 / 分享与导出 / 备份与恢复）并移除顶部统计胶囊，CSV 合并进智能识别卡片，导入反馈与预览确认统一弹窗化；导入后向导精简为 2 步（第 1 步「现在是第几周」反算开学日与大白话回显，第 2 步一键作息模板 / 按时段大课间生成 / 逐节修改顺延后续节次 / 重叠与少节红标校验）。逻辑 333 → 332（store 19、i18n 33、native 18），UI 冒烟 241 → 230。版本 v1.48.0（versionCode 152）。

## 7. 不要提交 / 不要做

- 不提交 API Key、`.env`、导出的备份、`*.jks` 等正式签名材料；`android/debug.keystore` 为固定调试密钥（密码公开），可提交。
- 不提交原 WakeUp APK、反编译代码/资源、`.rea-tmp`、`.android-build`。
- 不把 `dist/`、`release/`、`node_modules/`、`.shots/`、`preview/` 加进 git。
- 不在没有确认清单的情况下让 AI 自动改 store；保持 preview/confirm。
- 不把 debug APK 当正式发行版；不声称已在真机验证。

## 8. 发布清单

1. 更新 `package.json` / `android/AndroidManifest.xml` / `CHANGELOG.md` 版本。
2. `npm test`、`npm run build`。
3. `cd android && bash build.sh`，检查 APK 签名/资源/桥接参数。
4. 更新 `docs/screenshots/`（当前截图已改为暮砂主题；若有新 UI 变化需重截）。
5. 提交；打 tag `vX.Y.Z`；GitHub Release 上传 APK/单文件 HTML（如需要）。
6. Release notes 由 CI 从 `CHANGELOG.md` 自动生成（`tools/release-notes.mjs`），所以**发布前必须先写好 CHANGELOG 条目**；底注会自动说明 debug 签名与覆盖安装。
7. 版本号发布到 npm 由 CI 的 `publish-npm` 通过 **OIDC 可信发布**自动完成（只发 `package.json` / README / LICENSE 元数据，无需长期 token）：在 npmjs.com 的 `sakura-schedule` → Settings → Trusted Publishing 登记 GitHub Actions（Organization `Matchalove666`、Repository `sakura-schedule`、Workflow `ci.yml`、Environment 留空、Allowed actions 勾选 `Allow npm publish`）；CI 中该 job 有 `id-token: write` 与 Node 24。配置后 2 天内须完成一次真实发布验证。发布后 CI 触发 npmmirror 同步，客户端版本检测即可用 `registry.npmmirror.com/sakura-schedule/latest`。

## 9. 当前测试基线

- `npm test` → **332 通过**（domain 81 + AI 25 + 节假日 10 + store 19 + importer 40 + edu 48 + schools 9 + i18n 33 + secret 8 + sync 14 + sync-server 20 + feedback 7 + native 18）。
- `npm run test:ui` → 230 通过（自动起 serve.js + 无头 Edge/Chrome，也可用 `SAKURA_BROWSER` 指定浏览器）。
- CI 跑语法、逻辑测试、单文件构建、UI 冒烟（`windows-latest` + 无头 Edge）、Android APK 构建 + Electron 三平台桌面壳构建，并发布到 Release 与 npm（`publish-npm` 版本元数据，OIDC 可信发布、无需长期令牌）；不含真机。
- 修改测试数量时必须按新规则同步全部文档（见 `BUILDING.md` §10.2）。

## 10. 需要产品决策的问题

- 最终产品名：樱花课程表 / Sakura Schedule（已定，历史名 Tide Schedule 不再使用）。
- 包名 / bundle id：已统一为 `cn.sakura.schedule`（Android 与 Electron 一致）。
- AI 是否作为正式功能？是否补桌面请求桥与代理/自定义 headers？（未决，当前为实验功能）
- 是否公开发布 APK？是否换 release keystore？（未决，当前 debug 签名只适合朋友安装）
- iOS 是否要做原生 App，还是维持图标包？（未决）
