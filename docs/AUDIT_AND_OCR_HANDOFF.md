# 樱花课程表（sakura-schedule）深度审计、离线图片识别半成品与跨平台接力手册

> **当前状态：批次 A / B / C 均已落地并随 v1.46.0 发布（`npm test` 315/315 + `npm run test:ui` 224/224 + `npm run build` / `build:pwa` 全绿），本文档转为归档参考。**
> - **原交接记录（历史）**：本地仓库路径曾为 `C:\Users\Administrator\.gemini\antigravity\scratch\sakura-schedule`（已合入 `main`）。
> - **批次 A（离线智能图片识别升级）**：已完成并合入（`assets/js/node-ocr.js`、`main.js`、`preload.js`、`assets/js/importer.js`、`android/.../SakuraBridge.java`、`assets/js/ui.js`、`assets/css/app.css`、`assets/js/i18n.js`），外加 Bug 4 与 Bug 9 中的 Electron 外链白名单。
> - **批次 B（其余审计 Bug）**：已全部修复（`store.js`、`main.js`、`domain.js`、`ui.js`、`ai.js`、`sw.js`、`serve.js`、`MainActivity.java`），详见 `CHANGELOG.md` 的 v1.46.0 条目与 `docs/DEVLOG.md` §51。
> - **批次 C（测试与文档）**：已补 domain / store / i18n 共 6 项测试（逻辑 309 → 315），并同步全部文档。

---

## 一、建议接力批次划分

1. **批次 A（离线图片识别全链路升级）**：`main.js` + `preload.js` + `assets/js/importer.js` + `android/.../SakuraBridge.java` + `assets/js/ui.js` + `assets/css/app.css` + `assets/js/i18n.js`。
2. **批次 B（全软件 10 项 Bug 修复与安全加固）**：`assets/js/store.js` + `assets/js/main.js` + `assets/js/domain.js` + `assets/js/ai.js` + `sw.js` + `serve.js` + `android/.../MainActivity.java`。
3. **批次 C（测试补齐、构建验证与文档同步）**：新增单测/UI 测试 → 跑通 `npm test` / `npm run test:ui` / `npm run build` / `npm run build:pwa` → 按 `BUILDING.md` §10 同步所有文档中的测试通过数（完结后可按需移除本交接文件或归档）。

---

## 二、不可违背的工程红线（见 `BUILDING.md`）

- **零运行时 npm 依赖、无打包器**：所有浏览器脚本通过 `window.SakuraXxx` IIFE 挂载；`domain.js` / `importer.js` / `store.js` 必须保持 Node `require()` 可直接加载（不强依赖 DOM）。
- **单文件构建约束**：`assets/js/node-ocr.js` 使用了 `node:fs` / `node:child_process`，**绝不能加进 `index.html` 的 `<script>` 标签**（否则 `node build.js` 内联进单文件 HTML 会在浏览器报错）；它只由 Electron `main.js` 和 Node 测试 `require`（`package.json` 的 `"build"."files"` 已包含 `"assets/**/*"`）。
- **多语言硬性门禁**：所有新增中文 UI 文案、Toast、警告字符串必须在 `assets/js/i18n.js` 的 `DICT`（或 `PATTERNS`）补齐英文翻译，否则 `tests/i18n.test.js` 会失败；用户动态课程内容需带 `data-no-i18n`。
- **兼容性契约**：不可破坏 `localStorage` 键 `sakura.db.v1`、分享码前缀 `SAKURA1-`、Android 包名 `cn.sakura.schedule`。
- **文档测试计数同步（`BUILDING.md` §10）**：若增删测试用例导致 `npm test`（当前 `305`）或 `npm run test:ui`（当前 `221`）通过数变化，必须同步更新 `README.md`、`README.en.md`、`CHANGELOG.md`、`CONTRIBUTING.md`、`docs/HANDOFF.md`、`docs/ARCHITECTURE.md` 中的数字。

---

## 三、已完成半成品：`assets/js/node-ocr.js`

已在 `assets/js/node-ocr.js` 完成跨平台零依赖桌面端本机离线 OCR 驱动，并在 Windows 主机对仓库截图 `docs/screenshots/mobile.png` 与 `docs/screenshots/week.png` 完成真机识别实测：

- **Windows 10/11**：系统内置 WinRT `Windows.Media.Ocr`（按 `zh-Hans-CN → zh-CN → zh-Hans → zh-Hant-TW → UserProfileLanguages` 自动匹配；已处理 PowerShell 5.1 WinRT 泛型 `AsTask` 必须在加载 WinRT 类型后反射匹配的问题）。
- **macOS 10.15+**：`/usr/bin/swift` 调用系统内置 Apple Vision `VNRecognizeTextRequest`（`.accurate`，`["zh-Hans", "zh-Hant", "en-US"]`，自动换算左上角像素坐标）。
- **Linux**：调用本机 `tesseract --psm 6 tsv`（`chi_sim+eng` / `chi_tra+eng` / `eng`），按 TSV 词级框聚合为行。
- **`joinOcrElements(els)`**：根据相邻词块真实像素间距 `gap` 与字高 `refH` 比值智能拼接同格紧邻汉字（消除 WinRT 在每个汉字间插入的空格），跨列大间距保留空格并输出词级坐标 `els: [{ t, x, y, w, h }]`。
- **统一输出格式**：`{ ok: true, width, height, lines: [{ t, x, y, w, h, els: [{ t, x, y, w, h }] }] }`。

---

## 四、离线智能图片识别：7 大实测缺陷根因与完整改造方案

### 1. 桌面端离线能力缺失 → 接入 Electron IPC 桥
- **`main.js`**：引入 `const nodeOcr = require('./assets/js/node-ocr');`，注册 `ipcMain.handle('ocr-available', ...)` 与 `ipcMain.handle('ocr-image', (_, p) => nodeOcr.ocrImage(p && p.dataUrl))`。
- **`preload.js`**：暴露 `window.electronOcr = { available: () => ipcRenderer.invoke('ocr-available'), recognize: (dataUrl) => ipcRenderer.invoke('ocr-image', { dataUrl }) }`。
- **`assets/js/ui.js`**：在 `init()` 异步探测 `window.electronOcr.available()` 缓存至 `this.state.desktopOcr`，封装统一 `hasOfflineOcr()` 与 `runOfflineOcr(file)` 兼容 Android `SakuraNative` 与桌面 `electronOcr`。

### 2. AI 纯文本模型“陷阱”阻断离线 OCR（`assets/js/ui.js` L5709–5766 & L2505–2511）
- **根因**：默认 AI 模型为 `deepseek-chat`（纯文本，不支持图片）。用户配完 API Key 后 `AI.configured()` 为 `true`，选图会直接跳过离线 OCR、请求 `deepseek-chat` 报错且无任何回退。
- **改造**：
  1. 当 `AI.configured()` 与 `hasOfflineOcr()` 同时为真时：在识图卡片底部增加 `<button class="btn btn-sm" data-act="pick-image-offline">本机离线识别</button>`；默认走 `AI.recognizeImage()` 失败时在 `.catch()` 中**自动回退调用本机离线 OCR**。
  2. **测试兼容红线**：保持 `natOcr`（安卓）与纯 Web（`!natOcr && !desktopOcr`）原有提示文案一字不改（`tests/ui-smoke.js` 49b/49c/49d 与 `tests/i18n.test.js` L262–270 存在精确断言）；仅在 `desktopOcr` 为真时展示桌面端离线提示。

### 3. 单字/繁体/英文星期表头漏检 + 细笔画缺列线性插值（`assets/js/importer.js` L1026–1236）
- **实测根因**：樱花课程表自身截图及 WakeUp/小爱等主流课表均采用单字表头 `一 二 三 四 五 六 日`（或 `Mon..Sun`、`週一..日`、`禮拜一..日`），旧正则 `(?:[星呈是]期|周)\s*([一二三四五六日天1-7])` 完全漏检；且浅色底截图中 `一 二 三` 横画极细可能部分漏认，只认出 `四 五 日` 与下一行日期 `25..31`。
- **改造**：
  1. `ocrDayTokens` 兼容 `星期/周/週/礼拜/禮拜 + 一..日/1..7` 与英文 `Mon..Sun`（有 `line.els` 时直接取词框中心 `cx`）。
  2. 增加单字星期表头行检测（顶部同一水平带出现 ≥2 个递增的单字星期锚点）。
  3. 增加**等距网格线性拟合 `fitOcrDayColumns`**：由已识别的 ≥2 个 `(day, cx)` 锚点计算中位列距 `step = median((cx_j - cx_i) / (day_j - day_i))`，用 `cx(d) = cx0 + (d - d0) * step` 无条件插值内部缺列；对左右边界外推列（`1..minDay-1`、`maxDay+1..7`），若落在 `(leftRail, width)` 内且该列下方有课程文字或表头下方有连续日期数字，自动外推补齐。

### 4. 无边框彩色课程卡片“腰斩”与跨节长度误判（`assets/js/importer.js` L1270–1346）
- **实测根因**：无边框跨 2 节彩色卡片中，课名顶对齐（如 `y=285`）、教室底对齐（如 `y=420`），中间留白 `119px > medH * 0.9`，被旧逻辑拆成两个残块且节次被判为 `1–1` 而非 `1–2`。
- **改造**：
  1. 在 `importer.js` 新增并导出纯函数 `detectOcrCells(rgba, width, height)`：采样背景主色，提取与背景色差显著的彩色/有框课程卡片连通域外接矩形 `cells: [{ x, y, w, h }]`。
  2. `parseOcrTimetable` 接收 `ocr.cells`：落入同一 `cell` 的文字行强制归为同一课程块，并用 `cell.y .. cell.y + cell.h` 与左侧节次 `bands` 的重叠比例（`> 38%`）精确计算跨节范围 `start..end`。

### 5. Canvas 智能图像预处理 `prepareOcrImage`（`assets/js/ui.js`）
- **实测教训**：不可用普通线性对比度拉伸（会把亮度 `>0.85` 的浅灰文字截断为纯白抹掉 `一 二 三`）。
- **步骤**：① 先在原色彩像素上跑 `detectOcrCells` 提取卡片框；② 宽度 `< 1800px` 时双三次插值放大到 `2000～2200px`（高度上限 `4400px`，同步缩放 `cells` 坐标）；③ 若中位亮度 `< 95`（深色模式截图）先自动反相为白底黑字；④ 以高光背景白点 `bg` 为锚点做幂次墨迹加深 `Math.pow(lum / bg, 1.65)`（不截断高光），转高质图送入离线 OCR。

### 6. 跨列同行粘连、左侧竖排时间、中文连节与混排单元格（`assets/js/importer.js`）
- **`splitOcrLineByCols`**：利用 `line.els` 词级坐标（或空格比例切分）把跨越多列的同一行文字按列切开。
- **`detectOcrSectionTimes`**：解析左侧栏竖排堆叠的 `1` + `08:00` + `08:45` 提取完整每节起止时间。
- **`ocrPeriodOf`**：修复 `"第一二节"` 被 `ocrCnNum` 算成第 `12` 节的 Bug（应解析为 `1–2` 节），兼容 `"第十一二节"` → `11–12`、繁体 `節` 及 `O→0` / `l,I→1`。
- **`parseOcrCell`**：支持 `"教 A-302 · 张明"` 按 `· / • / ｜ / /` 拆分地点与教师，兼容 `1-1O周`、`1-16同`、`[1-16]`。

### 7. Android `SakuraBridge.ocrImage` 异步化 + 导入前交互式预览与粘贴图片
- **`android/app/src/main/java/cn/sakura/schedule/SakuraBridge.java` L619–700**：Base64 解码与缩放移出 `runOnUiThread` 到后台线程；改 `maxSide = 2400` 为宽高独立限制（宽上限 `2200`、高上限 `4800`，小图适度放大，避免长截图横向被压扁），及时 `recycle` 临时 Bitmap，并在 `notifyOcrResult` 中输出 `line.getElements()` 为 `els`。
- **`assets/js/ui.js` L2411–2435**：在 `.transfer-result` 展示识别出的课程列表（支持写入前单门删除/快速改名改节次改教室），并在 `transfer` 视图监听 `paste` 事件支持 `Ctrl+V` 直接粘贴截图识别。

---

## 五、全软件审计：10 项真实 Bug 清单

1. **`assets/js/store.js` L483 & L277**：`db.settings.theme === 'night'` 在每次 `S.init()` 时被误判为废弃主题重置回 `'sakura'`（导致「深色」主题刷新即丢）；保留 `'dark'/'auto'/'oled' → 'sakura'`，仅移除 `'night'`，并在 `normalize()` 校验 `['dusk','sakura','light','night']`。
2. **`assets/js/main.js` L120–155**：Web/PWA/Electron 端 `checkReminder` 四重 Bug：① 调 `sessionsOnDate` 忽略单日调课/停课 `overrides`（应改用 `D.dayOccurrences` + `D.mergeAdjacentSessions`）；② 未检查 `S.settings.endReminder` 与 `endLeadMinutes` 无条件弹“下课了”；③ 通知未走 `SakuraI18n`；④ `notified.size > 400` 直接 `clear()` 导致当日重复提醒（应只清理非今日 key）。
3. **`assets/js/ui.js` L7364 & `assets/js/domain.js` L598–603**：`UI.tick()` 调用 `D.nowState` 未传 `overrides`，导致今日有调课/停课时倒计时签名不准。
4. **`assets/js/ui.js` L5853–5878**：拖拽图片到 `data-target="image"` 落入 `else` 分支当作 JSON 备份解析报错 `“备份读不出来：文件不是有效的备份”`。
5. **`assets/js/domain.js` L1007–1036 & `assets/js/ui.js` L6972**：`D.toICS` 导出日历忽略单日调课/停课 `overrides`（增加可选第 4 参数 `overrides` 并在 `export-ics` 传入 `S.overridesOf(sem.id)`）。
6. **`assets/js/ui.js` L5396–5402**：周视图长按拖拽课程块 `dragBlock` 节次上限硬编码 `20` 而非 `sem.sections.length`，拖到底部会压缩跨节长度并弹出越界节次提示。
7. **`assets/js/ai.js` L362 & L375–376**：AI `override` 动作使用 `new Date(date)` 按 UTC 解析 `YYYY-MM-DD` 在负时区算错星期（应改用 `D.parseYMD(date)`），且 `sem.sections[s.start - 1].start` 未做越界保护（应改用 `D.sessionSpan(sem.sections, s)`）。
8. **`sw.js` L7–37 & L68–70**：PWA 预缓存列表 `ASSETS` 漏掉 `./assets/js/feedback.js` 和 `./assets/js/vendor/qrcode.js`；且静态资源请求失败也兜底返回 `./index.html`（应仅在 `req.mode === 'navigate'` 时返回 `./index.html`）。
9. **`main.js` L30, `serve.js` L20–26, `MainActivity.java` L117 & L529**：Electron `shell.openExternal` 缺 `^https?:/i` 协议校验与 `will-navigate` 拦截；`serve.js` 缺 `decodeURIComponent` 异常捕获、`path.relative` 目录穿越防护及 `.bcmap/.jpg/.webp/.woff2` MIME；Android `MainActivity` 缺 `..` 拦截且对二进制资源硬塞 `"UTF-8"` 编码与 `text/html`。
10. **`assets/js/i18n.js` & `assets/js/holidays.js`**：`i18n.js` 缺 `v1.45.9` 更新日志英文翻译；`holidays.js` 仅收录 2026 年节假日（注意 `tests/holidays.test.js` L27 断言 `2026-12-07` 后返回 `null`，未同步改单测前勿直接塞 2027 数据）。
