# 构建守则

本文档规范「樱花课程表 · Sakura Schedule」的构建与迭代流程，面向后续接手的人员和 AI 助手。任何改动都应在动手前读完本文档。

配套文档：架构见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)，交接说明见 [`docs/HANDOFF.md`](docs/HANDOFF.md)，制作历程见 [`docs/DEVLOG.md`](docs/DEVLOG.md)。

---

## 1. 项目定位

- 一个**本地优先**的大学课表：网页版 + PWA + Android WebView 壳，共用同一套 HTML/CSS/JS。
- **零后端、零账号、零广告、零云存储**。数据存在本机 `localStorage`，卸载即丢，换机靠 JSON 备份。
- 没有 npm 运行时依赖，没有 bundler。渲染是字符串拼 `innerHTML` + `data-act` 事件委托。

任何改动都要遵守上面四条，不要引入后端依赖或构建步骤，除非有不可回避的理由。

---

## 2. 版本号规则（务必遵守）

版本号采用语义化版本 `MAJOR.MINOR.PATCH`，当前 `MAJOR` 保持 `1`：

| 改动类型 | 规则 | 示例 |
| --- | --- | --- |
| 新增功能（用户可见的新能力） | `MINOR` +1，`PATCH` 归 0 | 1.11.0 → 1.12.0 |
| 纯修复 / 样式微调 | `PATCH` +1 | 1.11.0 → 1.11.1 |
| 破坏性重构 | `MAJOR` +1 | 1.x → 2.0.0 |

Android 的 `versionCode` 每次发版**递增 1**，与 `versionName` 一一对应（例如 1.11.0 对应 `versionCode=40`）。

改版本号时要同步更新以下位置，**一处都不能漏**：

1. `package.json` 的 `version`
2. `package-lock.json` 的 `version`（两处）
3. `android/app/src/main/AndroidManifest.xml` 的 `android:versionCode` 与 `android:versionName`
4. `assets/js/ui.js` 顶部的 `APP_VERSION` 常量
5. `CHANGELOG.md`（新增对应版本条目，含底部链接定义）
6. `README.md` / `README.en.md` 顶部「当前版本」
7. `docs/HANDOFF.md` 顶部快照版本行、`docs/DEVLOG.md` 的版本小节
8. `sw.js` 的 `VERSION` 常量（Service Worker 缓存名，漏了网页版会一直吃旧缓存）
9. `android/README.md` 的 `vX.Y.Z`（`versionCode=N`）行

以上任一处遗漏都视为版本同步未完成。`node tools/release.mjs` 会一次性改完这 9 处。详见第 10 节「文档同步（强制）」。

---

## 3. 标准迭代流程

每次改动按下面的顺序走，缺一不可：

1. **拉最新代码**：`git pull`，基于最新 `main` 开始。
2. **改代码**：聚焦单一目标，不要夹带无关改动。
3. **语法检查**：`for f in assets/js/*.js; do node --check "$f"; done`，全绿再继续。
4. **跑测试**：`npm test`（domain + AI 逻辑测试）与 `npm run build`（单文件 HTML 构建）。
5. **提交**：commit message 用 `type: 简述 (版本号)` 的格式，例如 `feat: add-menu for plus button (1.11.0)`。
6. **推送**：`git push origin main`，触发 CI。
7. **等 CI + 发布**：CI 会自动构建 APK 并发布/更新 GitHub Release（见第 4 节）。

如果改动涉及 UI，建议本地起 `node serve.js` 用浏览器截图确认一次，避免把明显走样推到 main。

---

## 4. 构建与发布

### 4.1 网页 / PWA

无构建步骤：

```bash
node serve.js   # 打开 http://127.0.0.1:5188
```

PWA 的 `manifest.webmanifest` + `sw.js` 直接可用，需要 HTTP 访问。

### 4.2 单文件 HTML

```bash
npm run build   # 或 node build.js → dist/樱花课程表.html
```

### 4.3 Android APK

需要 JDK 17、Android SDK `build-tools;34.0.0`、`platforms;android-35`、`zip`：

```bash
cd android
bash build.sh
# 输出 android/sakura-schedule.apk 与 android/dist/樱花课程表.apk
```

### 4.4 签名（重要）

`android/debug.keystore` **已固定提交到仓库**（密码是公开的 `android` / `android`）。所有构建（本地与 CI）都复用同一个签名，保证新版本可以直接覆盖安装，不会出现「签名冲突」报错。

- **不要重新生成** `debug.keystore`，否则签名变了，用户无法覆盖安装。
- `.gitignore` 里通过 `!android/debug.keystore` 放行了这一个文件，其它 `*.jks` / `*.keystore` 仍然禁止提交。
- 正式对外分发时，换成自己的 release keystore；debug 签名只用于自用 / 朋友安装。

### 4.4 同步后端（可选，独立于前端构建）

前端是纯静态的，`server/` 不在 `npm run build` 里，也不会打进 APK——它只是给别人
"想把课表同步到云"时用的一个可选服务。

```bash
cd server
npx wrangler d1 create sakura-sync      # 把 database_id 填进 wrangler.toml
npx wrangler d1 execute sakura-sync --file=./schema.sql --remote
npx wrangler deploy
```

- 本地联调不用 wrangler：`node tools/dev-sync-server.js`（Node 22.5+，内存数据）。
- 改 `server/src/index.js` 后要跑 `npm test`，`tests/sync-server.test.js` 会加载真实 Worker
  代码做端到端验证（D1 用 `node:sqlite` 模拟）。
- 端到端加密的密钥全在客户端，**不要**为了"方便找回"把密码或 encKey 传到服务端。

### 4.5 CI 与自动发布

`.github/workflows/ci.yml` 在 `main` 分支 push 时自动执行：

1. `test`：语法检查 + 全部逻辑测试 + 单文件构建。
2. `build-android`：构建 APK，并调用 `gh release` 把 APK 发布到 GitHub Release。
3. `build-desktop` / `publish-desktop`：Windows / macOS / Linux 三平台桌面壳，产物同样发布到 Release。
4. `publish-npm`：把版本元数据（`package.json` / README / LICENSE）通过 **OIDC 可信发布**发布到 npm 并触发 npmmirror 同步；仅 `main` 分支，无需长期 `NPM_TOKEN`（job 需 `id-token: write`，Node 24 / npm CLI ≥ 11.5.1，npm 包设置中登记 GitHub Actions 受信任发布者 `Matchalove666 / sakura-schedule / ci.yml` 并允许直接发布）。客户端版本检测的国内源 `registry.npmmirror.com/sakura-schedule/latest` 就来自这里。

发布逻辑按版本号走：`tag = v{version}` 已存在就覆盖 APK 并刷新说明，不存在就新建 Release。所以**版本号不变时不重复建 Release，版本号递增时自动出新 Release**。

**Release 说明自动生成**：CI 调用 `node tools/release-notes.mjs` 从 `assets/js/release-notes.js`（`SakuraReleaseNotes` 当前版本的 `zh.items`）提取当前版本条目，写入 Release notes（并自动附上 debug 签名底注）。因此：

- `CHANGELOG.md` 与 `assets/js/release-notes.js` 都必须先写好当前版本的条目，否则 Release 会显示「本版本暂无详细说明」；新增公告必须同时写 `zh` / `en` 两种语言；
- 不要再往 CI 里写死 notes 文案——这曾导致 v1.19.1–v1.19.3 的 Release 页面只有一句「自动构建的 debug APK」，看起来像没更新；
- 只在本地验证时可直接运行 `node tools/release-notes.mjs 1.19.3` 查看输出。

### 4.6 一键发布脚本（可选）

`tools/release.mjs` 把「版本号同步 → 检查/测试/构建 → 提交推送 → 等 CI → 下载 APK」串成一条命令：

```bash
node tools/release.mjs patch "feat: xxx (1.13.2)"
```

CHANGELOG 的版本条目需在运行前手动写好；脚本会同步第 2 节列出的全部版本位置并自动 `git push` 触发 CI。

---

## 5. 代码规范

- **纯 vanilla JS**（ES2019 左右），不引入框架和打包器。
- `domain.js` 是纯逻辑（周次、冲突、occurrence、CSV/ICS/分享码），在 Node 里可直接测试；**不要**在 `ui.js` 里重复实现时间逻辑。
- `occurrence` 是周视图 / 今日 / 提醒 / 日历共用的最小单位，保持这一约定。
- `store.js` 管 `localStorage` 仓储；每张课表的外观与显示范围在 `schedule.style`，全局设置（语言、功能开关、AI 配置）在 `settings`。
- 用户输入的文字（课程名、教室、备注）要标 `data-no-i18n`，英文翻译不能动这些内容。
- 渲染用字符串 → `innerHTML`，交互用 `data-act` 事件委托，保持现有风格。
- 改动后跑一遍 `node --check` 全量语法检查再提交。

---

## 6. 主题、图标与配色

- 主题定义在 `assets/css/tokens.css`，通过 `html[data-theme="..."]` 切换一组 CSS 变量；新增主题要同步改 `assets/js/ui.js` 里的 `THEMES`、`THEME_BOOST`、`META_COLOR` 三处。
- 图标源文件在 `icons/` 与 `icons/design/sakura/`；樱花品牌粉是 `#F5A8C0`。改图标源后要重新栅格化 `android/.../mipmap-*` 与 PWA 图标。
- **金融 / 涨跌类可视化遵循中文习惯：涨用红色、跌用绿色**（与欧美相反）。货币默认用 `¥`。

---

## 7. 数据与兼容

- 存储键 `sakura.db.v1`、分享码前缀 `SAKURA1-`、包名 `cn.sakura.schedule` 是数据/应用身份标识，改动会破坏数据兼容或需要卸载重装，**不要随意改**。
- JSON 备份会包含设置，可能连带导出 AI Key；提醒用户分享备份前先清掉 Key。
- 导入导出的格式（CSV、ICS、JSON、`SAKURA1-` 分享码）在 `domain.js`，改动要保证旧格式仍能读。
- **默认节次表 `DEFAULT_SECTIONS` 与 `SECTIONS_REV` 必须成对修改**（`domain.js`）：改了默认节次时间，
  `SECTIONS_REV` 要 +1，并把被替换的旧表加入 `LEGACY_SECTION_PRESETS`。这样已有课表会在下次
  启动时自动跟随新预设（`sectionsPreset > 0`），而用户手动改过节次的课表（`sectionsPreset = 0`）
  不会被覆盖。只改 `DEFAULT_SECTIONS` 而不升 `SECTIONS_REV`，老用户升级后会看不到任何变化。
  改动后补 `tests/store.test.js` 的迁移用例。

---

## 8. 禁止提交

- API Key、token、`.env`、以及可能含 AI Key 的备份 JSON。
- `*.jks`、`*.keystore`（`android/debug.keystore` 是唯一例外）。
- `dist/`、`release/`、`node_modules/`、`android/build/`、`android/app/src/main/assets/www/`、`.shots/` 等生成物。
- 原 WakeUp APK 或反编译得到的代码 / 资源。

---

## 9. 测试

```bash
npm test          # domain + AI 逻辑测试
npm run build     # 单文件 HTML 构建
```

UI 冒烟需要本机有 Edge 或 Chrome（Windows / macOS / Linux 均可，找不到时用 `SAKURA_BROWSER` 指定可执行文件）。
`npm run test:ui` 会自动起本地服务并调用 `tools/cdp.mjs`；`tools/cdp.mjs` 每次会建一个浏览器配置目录，
结束时自动删；两小时前的遗留会在下次启动时扫掉。历史遗留用 `node tools/clean-temp.mjs --yes` 清。

```bash
npm run test:ui            # 交互冒烟（自动起服务；有失败则非零退出）
npm run test:android       # 安卓原生纯逻辑测试（自动找 JDK；无 JDK 非零退出；CI Android job 也跑）
node tools/clean-temp.mjs  # 查看/清理 UI 验证留下的浏览器临时目录（默认只列清单）
```

Android 原生纯逻辑测试只需要 JDK（无 Android SDK / Gradle 依赖），由 `tools/android-test.mjs` 依次从 `JAVA_HOME`、`.android-build/jdk/*`、`PATH`、Linux `/usr/lib/jvm/*` 查找 `javac`/`java`，`-encoding UTF-8` 编译 `NativeLogic.java` 与 `NativeLogicTest.java` 并运行。

CI 跑语法检查、逻辑测试、单文件构建、UI 冒烟（`windows-latest` + 无头 Edge）、安卓原生纯逻辑测试（`build-android` job）与 Android APK / Electron 三平台桌面壳构建，并发布到 Release（以及把版本元数据通过 OIDC 可信发布到 npm，供 npmmirror 国内镜像版本检测，无需长期令牌）；真机不在 CI。

---

## 10. 文档同步（强制）

**规则：任何一次代码改动，只要影响了功能、状态、版本号、测试数量、构建方式或运行形态，必须在同一次提交里同步更新所有相关文档，尤其是 `README.md` 与 `README.en.md`。不允许把文档更新推迟到「以后再说」。**

为什么是强制的：本仓库曾经出现 README 写 94 项测试、CONTRIBUTING 写 48、HANDOFF 写 68、ARCHITECTURE 写 44/90，而实际是 103 项；HANDOFF 快照停留在 v1.18.4，而代码已是 v1.19.1。接手者会按过期文档做出错误决策，这类 drift 比代码 bug 更隐蔽。

### 10.1 单一事实来源

文档里的数字与状态必须来自实际代码或实际运行结果，不得抄写上一版文档：

- **版本号**：`package.json` 的 `version`（Android 看 `AndroidManifest.xml` 的 `versionName` / `versionCode`）。
- **测试数量**：**活文档里不写具体数字**（测试数每个版本都会变，写死必漂）。统一写「全部通过，数量以 `npm test` / `npm run test:ui` 实际输出为准」。历史档案（`CHANGELOG.md`、`docs/DEVLOG.md` 的历史条目、`docs/HANDOFF.md` 的「已完成（供对照）」、`docs/ARCHITECTURE.md` §10.8 之后的逐版本记录）里的旧数字保留不回改。
- **功能状态**：以源码为准（`store.js` 的 `FEATURES` / `HIDDEN_FEATURES`、`ui.js` 的 `THEMES`、原生桥方法清单、`AndroidManifest.xml` 的权限与 `android:enabled`）。
- **运行形态**：可用 / 实验 / 未实现三档，以是否能构建、是否有源码、是否真机验证为准。

### 10.2 同步清单

| 触发的改动 | 必须同步的文档 |
|---|---|
| 任何用户可见功能或行为变化 | `README.md`、`README.en.md`、`CHANGELOG.md`、`docs/USER_GUIDE.md` |
| 架构、数据模型、分层、存储变化 | `docs/ARCHITECTURE.md`、`docs/HANDOFF.md` |
| 版本升级 | 第 2 节列出的全部位置（已含两份 README / HANDOFF / DEVLOG / `sw.js` / android README） |
| 测试套件增删或改名 | 只更新套件名称与覆盖说明（不写数字）：`README.md`、`README.en.md`、`CONTRIBUTING.md`、`docs/HANDOFF.md`、`docs/ARCHITECTURE.md`；测试数量本身不再写进任何活文档 |
| Android 权限 / 桥接 / 原生类变化 | `android/README.md`、`docs/ARCHITECTURE.md`、`README.md`、`README.en.md` |
| 安全实现变化（Key 存储、签名、Electron 桥） | `SECURITY.md`、`docs/HANDOFF.md`、`README.md`、`README.en.md` |
| 第三方依赖变化 | `THIRD_PARTY_NOTICES.md`、`LICENSES/`、`README.md`、`README.en.md` |
| 逆向结论或采用 / 未采用清单变化 | `docs/REA-NOTES.md`、`docs/ARCHITECTURE.md` |
| 构建 / 发布流程变化 | 本文档、`CONTRIBUTING.md`、`docs/HANDOFF.md` |

`docs/REA-NOTES.md` 是历史分析记录，事实部分（APK 哈希、字段表、复现命令）不改；只有「采用 / 没采用」随功能变化更新。

### 10.3 提交前自检

1. 跑 `node tools/check-docs.mjs`（CI 的 `test` job 也跑，不通过直接挂）：校验全部版本号标记一致、index.html 本地资源全部在 sw.js ASSETS 中，并拦截活文档（`README.md`、`README.en.md`、`CONTRIBUTING.md`、`docs/USER_GUIDE.md`、`docs/HANDOFF.md` 的「已完成」之前、`docs/ARCHITECTURE.md` §10.8 之前、`docs/DEVLOG.md` §5「当前状态」）里写死的测试数量。
2. `README.md` 与 `README.en.md` 的状态、数字、功能清单逐条对照，中英必须一致；活文档里只写「以实际输出为准」，不写具体测试数量。
3. `CHANGELOG.md` 有对应版本条目，底部链接定义指向该版本。
4. 截图放在 `docs/screenshots/`，不要夹带真实课程数据（演示课表是虚构的）。
