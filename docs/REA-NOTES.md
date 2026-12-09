# 原 APK 逆向记录（REA / apktool / JADX）

> 目标：`base.apk(1).1` 的副本 `apk-analysis/base.apk`
> SHA-256：`8a2bb7c866615e724738588a12087097612a7efbfd6b1fcd9a3871265312a95d`
> 包名：`com.suda.yzune.wakeupschedule` · 版本 `6.2.10 (490)`
> 签名：`CN=YZune` · SHA-256 `547726fcaae0f52311bd9696c8d1714419ef66b64766a69c5818fc89b767efed`
> SDK：min 24 / target 35 · 应用名 `WakeUp课程表`

---

## 1. 怎么跑的

REA MCP 进程在当前 DSH 沙箱里过不了 Windows 原生自检：

```
REA Windows native self-test failed:
Create private object relative to its admitted parent failed
[%TEMP%\rea-native-probe-...] (Win32 5)
```

于是改用本机已安装的 **REA 6.8.0 CLI**，并把 `TEMP/TMP` 指到工作区、把 `REA_APKTOOL_COMMAND` 指到 apktool 3.0.2：

```bash
# 资源 / 清单（REA 的 apktool provider）
rea decode-android-resources base.apk --locale zh-rCN --format json
# evidence: ev_4df7d4354a6de4527f9fadc8bc5dd3c64c72fe18ae42af2751cd8fd55d1d03c1

rea inspect-apktool-client --format json
# evidence: ev_48a75e073d7bff25205d6313db885559aad15a26a5664cd766d017bda40dbfc2
```

- apktool 3.0.2：解码 `AndroidManifest.xml`、`resources.arsc`、字符串表；
- `aapt2 dump resources`：把混淆的资源名还原成 `setting_*` 与默认中文值；
- JADX 1.5.1：反编译 `TableConfig`、`ScheduleStyleConfig`、`MainStyleFragment` 等设置类，确认字段与默认值；
- 全部只读，没有运行原 APK，没有联网请求。

> REA 的 `inspect_android_package` 需要 `jadx-headless-mcp`，这台机器没装；因此 Java 源码用 JADX CLI 读，资源与清单仍走 REA。

---

## 2. 原 APK 的课表外观字段

`com.suda.yzune.wakeupschedule.bean.TableConfig`（每张课表一份 SharedPreferences）：

| 字段 | 含义 | 默认 |
|---|---|---|
| `tableName` | 课表名 | `未命名` |
| `startDate` | 开学日期 | `2026-3-2` |
| `maxWeek` | 总周数 | `20` |
| `nodes` | 一天节数 | `20` |
| `sundayFirst` | 周日开头 | `false` |
| `background` | 背景（图片/纯色） | `""` |
| `textColor` | 界面文字颜色 | 黑 |
| `courseTextColor` | 课程文字颜色 | 白 |
| `strokeColor` | 线条颜色 | 半透明白 |
| `itemHeight` | 格子高度 | `64` |
| `radius` | 格子圆角 | `4` |
| `itemAlpha` | 格子不透明度 | `80` |
| `itemTextSize` | 课程字号 | `12` |
| `headerTextSize` | 表头字号 | `11` |
| `itemCenterHorizontal` | 文字水平居中 | `true` |
| `itemCenterVertical` | 文字竖直居中 | `true` |
| `showTime` | 格子内显示时间 | `false` |
| `showTeacher` | 显示教师 | `false` |
| `showLocation` | 显示地点 | `true` |
| `showRemark` | 显示备注 | `true` |
| `showTimeBar` | 详情时间条 | `true` |
| `showSat` / `showSun` | 显示周六 / 周日 | `true` |
| `showOtherWeekCourse` | 显示非本周课程 | `true` |
| `otherWeekCourseAlpha` | 非本周透明度 | `50` |
| `showRoomPrefix` | 地点前加 `@` | `true` |
| `useDottedLine` | 虚线网格 | `false` |
| `showGrid` | 显示网格 | `false` |
| `strokeColorCompose` / `textColorCompose` | 颜色叠加课程色 | `false` |

`ScheduleStyleConfig` 里还有 `headerTextSize`、`itemAlpha` 等同一组 getter，键名就是上面这些；`MainStyleFragment` 通过 `R.string.setting_*` 绑定滑杆与开关。

---

## 3. 原 APK 的设置文案（资源表）

`aapt2 dump resources` 拿到 103 条 `setting_*`，和外观直接相关的：

- `setting_item_height` 课程格子高度
- `setting_item_radius` 格子圆角半径
- `setting_item_alpha` 课程格子不透明度
- `setting_course_text_size` 课程显示文字大小
- `setting_header_text_size` 表头文字大小
- `setting_header_color` 界面文字颜色
- `setting_course_text_color` 课程文字颜色
- `setting_stroke_color` 线条颜色
- `setting_course_text_color_compose` 课程文字颜色叠加格子颜色
- `setting_stroke_color_compose` 线条颜色叠加格子颜色
- `setting_show_grid` 显示网格辅助线
- `setting_stroke_dotted_line` 虚线
- `setting_item_show_time` 在格子内显示上课时间
- `setting_item_show_location` 在格子内显示上课地点
- `setting_item_show_teacher` 在格子内显示授课老师
- `setting_item_show_remark` 在格子内显示备注
- `setting_item_center_horizontal` 格子文字水平居中
- `setting_item_center_vertical` 格子文字竖直居中
- `setting_show_sat` / `setting_show_sun` 显示周六 / 周日
- `setting_show_other_week` 显示非本周课程
- `setting_other_week_course_alpha` 非本周课程不透明比
- `setting_show_room_prefix` 上课地点前显示 @
- `setting_background` 课程表背景
- `setting_blank_area` 课表下方增加留白区域
- `setting_nodes` 一天课程节数
- `setting_weeks` / `setting_current_week` / `setting_term_start_date` / `setting_week_start_day`
- `setting_notify_turn_on` / `setting_notify_time` / `setting_notify_end_turn_on` / `setting_notify_end_before` / `setting_notify_on_going` / `setting_clear_vibrate`
- `setting_holiday_adjust` 节假日
- `setting_modify_schedule_by_date` / `setting_shift_from_date` / `setting_shift_to_date` 日期之间调课
- `setting_schedule_config_default` 将此课表配置用作默认配置
- `setting_dark_mode_cover` / `setting_dynamic_colors` / `setting_prevent_burn_in` / `setting_screen_aod` 等显示项

完整的 103 条在 `.rea-tmp/resources-strings.txt`（工作区临时目录）。

---

## 4. 这个版本采用 / 没采用

**采用（并做成设置项）**

- 每张课表独立外观：高度、圆角、透明度、字号、表头字号、文字色、课程色、线条色、颜色叠加、居中、网格、虚线、显示时间/地点/教师/备注、@ 前缀、非本周透明度、详情时间条、下方留白、深色覆盖。
- 每张课表独立显示范围：周次 `weekFrom..weekTo`、节次 `sectionFrom..sectionTo`、星期 `dayFrom..dayTo`（周一到周日任意区间，覆盖原来的 `showSat/showSun`）。
- 学期：名称、开学日期、总周数、当前周手动指定、节次增删改。
- 全局：四主题、中/英、24/12 小时制、30 多项功能开关、上课/下课提醒、提前分钟、通知常驻、振动。
- 原来的 `showSat/showSun` 被更自由的范围选择替代；`nodes` 就是节次数；`maxWeek` 就是总周数。

**没采用**

- `sundayFirst` / 任意周起始日：会连带改 `weekOf` 与所有日期换算，这一版仍以周一为一周开始。
- 背景图片（只做了纯色背景；没有做图片裁切与本地存储）。
- 动态取色、AOD、内置浏览器、账号/云同步、会员/广告/支付/推送。
- 原 APK 的 `setting_schedule_config_default`（把一张课表的配置设为新建默认）没有做。

**后来补做（v1.14.0 起）**

- 节假日 / 调休表（2026 官方放假安排）、防烧屏（时钟页微移）已做。
- 桌面小组件代码已写（`WidgetProvider`），但 Manifest 中 `android:enabled="false"` 临时禁用。
- AI 助手、PDF/Word/Excel 智能导入、应用内更新为原 APK 没有的新增能力。

---

## 5. 和原 APK 的差异

- 原 APK 是 Kotlin + Compose；这里是 WebView 壳 + 同一套网页，外观/数据/提醒逻辑用 JS，系统闹钟/日历/文件用 Java。
- 原 APK 的外观设置存在 SharedPreferences；这里存在 localStorage 的 `schedule.style`，并且**复制课表会连外观一起复制**。
- 原 APK 的部分设置（更新检查、启动页、WebView 缓存、VIP 皮肤）属于商业化或平台功能，没有搬。
- 这里额外做了：单次临时调课、功能总开关、简中/繁中/English 三语切换、12 小时制、周次/节次/星期范围、下课提醒。
- 本文件记录历史逆向事实；采用/未采用清单随功能变化更新，其余事实（哈希、字段表、复现命令）保持不变。

---

## 6. 复现命令

```bash
# 需要 JDK 21（REA 自带）、apktool 3.0.2、JADX 1.5.1
export REA_APKTOOL_COMMAND=/abs/path/apktool.bat
rea decode-android-resources base.apk --locale zh-rCN --format json > decoded.json
aapt2 dump resources base.apk > resources.txt
jadx -r -d out --single-class com.suda.yzune.wakeupschedule.bean.TableConfig base.apk
jadx -r -d out --single-class com.suda.yzune.wakeupschedule.bean.ScheduleStyleConfig base.apk
```

反编译产物只用于确认字段与默认值，没有复制原 APK 的代码、资源、字体或图标。
