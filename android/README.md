# Android 壳

这不是一个完整的原生课表 App，而是「樱花课程表」（历史名「潮汐课表」）的 Android 外壳：

- 用 `WebView` 承载 `app/src/main/assets/www` 里的同一套页面；
- 页面通过 `https://sakura.local/` 加载资源，由 `MainActivity.shouldInterceptRequest` 从 assets 返回，所以 `localStorage` 有稳定 origin，也不依赖外网；
- 网页做不到的几件事交给 Java：**精确闹钟**、**高优先级通知**、**写入系统日历**、**文件导入导出**；
- 另外补了 WebView 的**文件选择器**、**通知文案**（中英由 JS 生成，Java 只负责发）。

整套代码 7 个类、约 800 行，不依赖 AndroidX / Gradle。

---

## 装

`dist/樱花课程表.apk`（显示名「樱花课程表」）：

- `v1.19.0`，`minSdk 24`，`targetSdk 34`；
- debug 签名，适合自己/朋友安装；
- 包名 `cn.sakura.schedule`。

首次打开：

1. 允许通知（Android 13+ 会弹系统对话框）；
2. 设置 → 手机 → **去系统设置** 允许「闹钟和提醒」（Android 12+）；
3. 设置 → 手机 → **授权日历** → **同步未来 8 周**；
4. 设置 → 提醒 确认开启；下课提醒、常驻、振动也在这里。

> Android 14+ 对精确闹钟管得更严；不给权限时会退化成非精确闹钟（可能晚几分钟），提醒仍会到。

---

## 权限

| 权限 | 用途 |
|---|---|
| `POST_NOTIFICATIONS` | 上课通知 |
| `SCHEDULE_EXACT_ALARM` | 准点触发（Android 12+ 需在系统设置里允许） |
| `RECEIVE_BOOT_COMPLETED` | 开机后重排闹钟 |
| `WAKE_LOCK` / `VIBRATE` | 唤醒与震动 |
| `READ_CALENDAR` / `WRITE_CALENDAR` | 写入「樱花课程表」日历 |
| `INTERNET` | 仅用于 `https://sakura.local` 的本地资源拦截，不发外网请求 |

---

## 构建

需要：

- JDK 17
- Android SDK：`build-tools;34.0.0`、`platforms;android-35`（`android.jar`）
- `zip` 命令（Git Bash 自带）

```bash
cd android
bash build.sh
```

脚本走的是无 Gradle 的流水线：

```
aapt2 compile → aapt2 link → javac → d8 → zip(assets + classes.dex)
→ zipalign → apksigner → dist/樱花课程表.apk
```

如果 SDK 不在默认位置，覆盖环境变量：

```bash
ANDROID_SDK=/path/to/sdk JAVA_HOME=/path/to/jdk bash build.sh
```

默认 debug keystore 生成在 `android/debug.keystore`（不在 `build/` 里，重编不会换签名），密码都是 `android`。正式分发请换成自己的 keystore，并修改 `AndroidManifest.xml` 里的包名。

---

## 结构

```
android/app/src/main/
├─ AndroidManifest.xml
├─ java/cn/sakura/schedule/
│  ├─ MainActivity.java      WebView + 本地资源服务器 + 文件选择器
│  ├─ SakuraBridge.java        JS 桥：状态/权限/闹钟/日历/保存文件
│  ├─ AlarmScheduler.java    精确闹钟排程、取消、开机恢复
│  ├─ ReminderReceiver.java  发高优先级通知
│  ├─ BootReceiver.java      开机/更新后重排
│  ├─ CalendarSync.java      建本地日历、写事件、加 10 分钟提醒
│  ├─ SecretStore.java       AI Key 用系统密钥库（Keystore AES/GCM）加密存储
│  └─ Notifications.java     通知渠道
├─ res/                     主题、图标、通知小图标
└─ assets/www/              从项目根目录复制来的页面
```

---

## 桥接协议

Java 侧注册为 `AndroidSakura`，JS 侧包装成 `window.SakuraNative`（`assets/js/native.js`）。

| JS → Java | 作用 |
|---|---|
| `status()` | 返回通知/精确闹钟/日历权限状态 |
| `syncAlarms(json)` | 重排未来 60 天闹钟；空数组表示全部取消 |
| `syncCalendar(json)` | 写入未来 8 周日历事件 |
| `requestNotifications()` / `requestCalendar()` | 申请运行时权限 |
| `openExactAlarmSettings()` / `openNotificationSettings()` | 跳系统设置 |
| `openCalendarApp()` | 打开系统日历 |
| `aiRequest(id, url, body, auth)` | 后台发 AI POST，结果回 `SakuraAI.onResult`（绕 CORS） |
| `saveFile(name, mime, text)` | 写进 `下载/樱花课程表/` |
| `toast(msg)` | 原生 Toast |

| Java → JS | 作用 |
|---|---|
| `sakuraNative.onResume()` | 回到前台：重排闹钟、刷新状态 |
| `sakuraNative.onPermission(name, granted)` | 权限结果 |
| `sakuraNative.onCalendarResult(json)` | 日历写入结果 |
| `SakuraAI.onResult(id, payload)` | AI 请求结果回灌（`ai.js`） |

闹钟的 `at` 是提醒目标时间的 epoch 毫秒，`lead` 是提前分钟数；Java 负责 `at - lead * 60000` 并在到点时弹通知。下课提醒的 `at` 是「下课时间 + 延后分钟」，`lead: 0`；`head`、`vibrate`、`persistent` 也由 JS 传过来。

---

## 没做 / 注意

- 没有桌面小组件（Glance/RemoteViews 未实现），用「今日」「时钟」页替代。
- 日历只写不读，不会读你原有的日程；重新同步会替换「樱花课程表」日历里的课表事件。
- 提醒窗口 60 天；60 天内没打开 App，窗口外的课不会排。
- 构建机没有可用真机/加速模拟器，APK 只做了签名、清单、Dex、资源与桥接参数的静态校验；真机首次运行如果异常，看 `adb logcat -s AndroidRuntime`。
- 国产 ROM 可能限制后台精确闹钟；建议允许自启动、关闭电池优化。
