# Android 真机必验清单

> 背景：CI 只跑「Node 里 mock 的 `AndroidSakura` 桥」和「无头 Edge 冒烟」，从不在真机运行。以下桥能力目前只有“模拟通过”，须在真机至少验一次，尤其涉及系统权限、闹钟、原生下载与教务 Cookie 的部分。
>
> 每条格式：**验证点** → 操作 → 预期结果 → 对应桥方法（`assets/js/native.js`）。

## P0 · 上课提醒链路（核心，最容易翻车）

1. **通知权限申请**：首次开启「上课提醒」时是否弹系统通知授权框；拒绝后再开是否引导到设置。→ `requestNotifications` / `openNotificationSettings` / `onPermission`
2. **测试上课提醒**：设置页点「测试上课提醒」，5 秒后弹通知，标题「测试课程」，内容含时间；不写进课表。→ `testClassReminder` → `syncAlarms`
3. **真实上课提醒**：设一门前置 10 分钟，到点弹「还有 10 分钟上课」，标题为课程名，正文含节次时间 + 地点。→ `syncAlarms`（`lead`）
4. **连堂合并**：同一门课录成连续多节，应只在第一节弹提醒、整段结束才提醒下课，中间不重复弹。→ `mergeAdjacentSessions` 后的 `alarmList`
5. **下课提醒**：开启「下课提醒」后，到下课时间弹「下课了」。→ `alarmList`（`|end`）
6. **每日早报**：开启后，按设定时间弹「今日 N 节课 · 首节 …」。→ `alarmList`（`digest`）
7. **考试提醒**：课程设置考试，考前 60 分钟弹「考试提醒 · 还有 60 分钟开考」。→ `alarmList`（`exam`）
8. **上课自动静音**：开启后，上课前系统进入勿扰、下课后恢复（需勿扰权限）。→ `alarmList`（`|mute_on` / `|mute_off`）+ `openDndSettings`
9. **常驻 5 分钟横幅**：开启「常驻通知」且前置量 ≠ 5 分钟时，临近 5 分钟弹「还有 5 分钟上课」。→ `alarmList`（`|island`）

## P0 · 精确闹钟（Android 12+ 特殊权限）

- 未授权时进提醒页是否强制引导；一键跳系统「闹钟和提醒」；返回后自动放行；未允许时「测试提醒」是否被拦截。→ `openExactAlarmSettings` + `status().exact`

## P1 · 系统日历（8 周课表）

- 首次写日历是否弹权限；授权后是否写入未来 8 周课程；单日调课/停课是否在日历中正确体现（停课不写入、调课用调整后时间地点）；「打开日历」是否跳系统日历。→ `syncCalendar` / `requestCalendar` / `onCalendarResult` / `openCalendarApp`

## P1 · 离线 OCR（ML Kit 中文）

- 未配置 AI 时，导入课表截图是否走本机 OCR 并回填预览；识别失败是否明确报错；已配置 AI 是否仍优先 AI。→ `ocrImage` / `ocrAvailable` / `onOcrResult`

## P1 · 应用内更新（多源下载 + 安装）

- 检测到新版时是否走 `downloadUpdateMulti`（多镜像列表）；进度是否透传 `speed` 与 `source`；断网/切源是否续传；取消是否生效；下载完是否弹安装、缺「安装未知应用」权限是否引导；WiFi 状态判断是否正确。→ `downloadUpdate` / `downloadUpdateMulti` / `isWifi` / `checkCachedApk` / `cancelUpdateDownload` / `installApk` / `openInstallSettings`

## P1 · 教务系统导入（内嵌登录 + 原生请求）

- 真实学校能否登录（带 Cookie）；是否能用适配脚本抓取；「完成登录，读取课表」是否回传 HTML/视觉网格；失败时「导出抓取数据」是否可用；退出登录是否清 Cookie。→ `eduOpenLogin` / `eduOpenLoginWithAdapter` / `eduRequest` / `eduClearCookies` / `onEduLoginDone` / `onEduResult`

## P1 · 后台存活（闹钟不丢）

- 加「忽略电池优化」白名单后，锁屏 / 清后台 / 重启后闹钟是否仍按点触发；进入/恢复前台时 `onResume` 是否重新同步闹钟。→ `requestIgnoreBattery` / `openAppSettings` / `onResume` → `syncAlarms`

## P2 · 外部打开（分享码 / 教务网址）

- 从外部链接或扫码打开 App 时，能否识别 `SAKURA:…` 分享码与教务网址并引导对应流程；非白名单协议是否被拦截。→ `consumeOpenRequest` / `openExternalUrl`

## P2 · 文件导出（保存到下载目录）

- 导出 ICS / CSV / XLS / 完整 JSON 备份、课表图 / 锁屏壁纸，是否保存到「下载 / 樱花课程表 /」且文件名正确。→ `saveFile` / `saveImage`

## P3 · 桌面小组件（当前 `WIDGET_ENABLED=false`，恢复后再验）

- 恢复开关后，今日摘要（正在上课 / 下一节 / 无课）、主题色、点击跳转是否正确。→ `setWidgetData` / `syncWidget`

---

## 一次最小真机冒烟（约 30 分钟，P0 五连）

1. 测试上课提醒（5 秒通知）
2. 设 10 分钟前置的真实课程，等一次真实提醒
3. 精确闹钟权限引导 + 允许后再测一次
4. 写系统日历，打开日历核对 8 周课表
5. 导入一张中文课表截图，验证离线 OCR

这五条全绿，就覆盖了“mock 测不到”的核心链路。
