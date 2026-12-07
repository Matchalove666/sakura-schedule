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

## 5. 当前状态

- 能跑：网页/PWA/Android/Electron 源码；域测试和 UI 冒烟通过；PDF/Word/Excel 智能导入可用（示例 PDF 实测识别 12 门课）。
- 不完整：AI 助手（实验）、智能导入（自描述/网格格式，扫描件与非标排版识别不全）、Electron（仅保存桥）、
  PWA/iOS 打包（产物有，脚本不完整）、真机验证、正式签名、品牌统一、默认樱花配色。
- 详见 [`HANDOFF.md`](HANDOFF.md)。

---

## 6. 如果要继续

优先顺序建议：

1. 统一品牌/包名/构建产物命名；
2. 收敛默认樱花配色；
3. AI Key 从备份剥离 + 请求测试 + 桌面主进程桥；
4. PWA/Electron 一键构建；
5. 真机跑 APK，补 release 签名；
6. 再考虑周日开头、背景图、小组件、节假日。

---

## 7. v1.6.0 → v1.18.4（2026-12-06 → 12-07）

> 以下内容来自 `CHANGELOG.md` 与提交记录（有据），非逐条记忆。

- 版本号推进到 `1.18.4`，Android 版本 `versionCode=64`。
- 已完成（相比 v1.6.0 快照）：节假日/调休、今日页天气、起始日设置、版本更新公告、桌面小组件、防烧屏、PWA/Electron 一键打包脚本、AI Key 从备份剥离、系统级上课提醒/灵动岛/原子岛（vivo superx）、时钟页入口隐藏（保留代码）。
- 测试基线提升到 68 项（domain 44 + AI 14 + 节假日 10）。
- 品牌：产品/UI/日历/构建产物统一为「樱花课程表」，且代码包名 `cn.sakura.schedule`、存储键 `sakura.db.v1`、分享码前缀 `SAKURA1-` 也已统一（历史名 Tide / 潮汐课表仅保留在文档与历史记录）。
- 仍待办：默认樱花配色收敛、AI 硬化（桌面桥/网络错误测试）、真机验证、正式签名、iOS 原生 App、背景图/动态取色。
- 详细逐版本改动见 [`CHANGELOG.md`](CHANGELOG.md)。
