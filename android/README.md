# Android 壳

这不是一个完整的原生课表 App，而是「樱花课程表」（历史名「潮汐课表」）的 Android 外壳：

- 用 `WebView` 承载 `app/src/main/assets/www` 里的同一套页面；
- 页面通过 `https://sakura.local/` 加载资源，由 `MainActivity.shouldInterceptRequest` 从 assets 返回，所以 `localStorage` 有稳定 origin，也不依赖外网；
- 网页做不到的几件事交给 Java：**闹钟调度（精确到点，无权限时自动降级非精确）**、**高优先级系统通知**、**写入系统日历**、**文件导入导出**、**AI 请求转发（绕 CORS）**、**应用内更新下载安装**、**AI Key 系统密钥库存储**、**离线图片文字识别（ML Kit 中文 OCR）**；
- 另外补了 WebView 的**文件选择器**、**通知文案**（三语由 JS 生成，Java 只负责发）。

整套代码 11 个类、约 1300 行，不依赖 AndroidX / Gradle（离线 OCR 用的 ML Kit AAR 由 `build.sh` 按 `mlkit-deps.txt` 直接下载，只取 `classes.jar` / `assets` / `jni`，不做资源与清单合并）。`NativeLogic` 是不依赖 Android 框架的纯 JDK 逻辑（Content-Range 解析 / ZIP 魔数 / 导出文件名清洗 / 闹钟 requestCode），可在仓库根目录用 `npm run test:android`（`node tools/android-test.mjs`）直接编译运行 `NativeLogicTest`，CI 的 Android job 也会执行。闹钟默认用 `setExactAndAllowWhileIdle` 精确到点；Android 12+ 的「闹钟和提醒」特殊访问权限是**必须权限**：未允许时启动会弹出不可跳过的强制引导去系统设置开启，开齐才放行；原生侧在无权限时仍保留 `setAndAllowWhileIdle` 非精确兜底（不会一条都排不上）。

---

## 装

`dist/樱花课程表.apk`（显示名「樱花课程表」）：

- `v1.61.0`（`versionCode=210`），`minSdk 24`，`targetSdk 34`，编译用 `platforms;android-35`；
- 内置 ML Kit 中文离线 OCR 模型与原生库（`arm64-v8a` / `armeabi-v7a`），不依赖 Google Play 服务；APK 体积约 13MB（上一版约 2.4MB）；
- debug 签名，适合自己/朋友安装；固定 keystore 保证可覆盖安装；
- 包名 `cn.sakura.schedule`；
- 桌面图标名随系统语言切换：樱花课程表 / 櫻花課程表 / Sakura Schedule。

首次打开：

1. 允许通知（Android 13+ 会弹系统对话框）；
2. 设置 → 手机 → **授权日历** → **同步未来 8 周**（日历权限需手动授权）；
3. 设置 → 提醒 确认开启；下课提醒、常驻、振动也在这里。

> Android 12+ 必须允许「闹钟和提醒」（`SCHEDULE_EXACT_ALARM`）才能到点即响：未允许时启动会强制引导去系统设置开启，开齐才放行；设置 → 提醒与通知 的「精确闹钟」一行可查看状态并一键去开启。原生侧在无权限时保留非精确调度（`setAndAllowWhileIdle`）兜底，不会一条都排不上。

---

## 权限

| 权限 | 用途 |
|---|---|
| `POST_NOTIFICATIONS` | 上课通知（Android 13+ 运行时授权） |
| `SCHEDULE_EXACT_ALARM` | 精确闹钟（Android 12+「闹钟和提醒」特殊访问权限；应用层强制引导开启，原生侧未允许时降级为非精确兜底） |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | 「后台运行 · 忽略电池优化」按钮弹系统确认框（国产 ROM 还需允许自启动 / 后台高耗电） |
| `USE_FULL_SCREEN_INTENT` | 全屏提醒（Android 14+「全屏通知」特殊访问权限；未允许时退化为普通横幅，设置 → 提醒与通知 可查看状态并去开启） |
| `RECEIVE_BOOT_COMPLETED` | 开机/更新后重排闹钟 |
| `WAKE_LOCK` / `VIBRATE` | 唤醒与震动 |
| `READ_CALENDAR` / `WRITE_CALENDAR` | 写入「樱花课程表」日历（单向） |
| `REQUEST_INSTALL_PACKAGES` | 应用内更新安装 APK |
| `INTERNET` | AI 请求与应用内版本检测 |

> `SCHEDULE_EXACT_ALARM` 已重新声明（v1.36.7）；Android 14+ 新安装默认拒绝，未允许时闹钟自动降级为非精确，不会丢失提醒。

---

## 构建

需要：

- JDK 17
- Android SDK：`build-tools;34.0.0`、`platforms;android-35`（`android.jar`）
- `zip` / `curl` / `unzip` 命令（Git Bash 自带）
- 首次构建会下载 `mlkit-deps.txt` 里的 ML Kit AAR/JAR（约 40MB，缓存到 `android/.mlkit-cache`，可用 `SAKURA_MLKIT_CACHE` 指定）。依次尝试 Google Maven、Maven Central、阿里云 Maven 等镜像，并对 429 限流做退避重试

```bash
cd android
bash build.sh
```

脚本走的是无 Gradle 的流水线：

```
下载/解包 ML Kit 依赖 → aapt2 compile → aapt2 link → javac（含 ML Kit classes）
→ d8（合并 App classes 与 ML Kit jar）→ zip(assets + 模型 assets + lib/<abi>/*.so + classes*.dex)
→ zipalign → apksigner → dist/樱花课程表.apk
```

原生库只带手机常见 ABI（默认 `arm64-v8a armeabi-v7a`）；本地模拟器测试可用 `SAKURA_ABIS="x86_64" bash build.sh` 只打 x86_64 包（体积更小）。

如果 SDK 不在默认位置，覆盖环境变量：

```bash
ANDROID_SDK=/path/to/sdk JAVA_HOME=/path/to/jdk bash build.sh
```

默认 debug keystore 生成在 `android/debug.keystore`（不在 `build/` 里，重编不会换签名），密码都是 `android`。正式分发请换成自己的 keystore，并修改 `AndroidManifest.xml` 里的包名。

---

## 结构

```
android/app/src/main/
├─ AndroidManifest.xml（含 ML Kit 初始化 provider / 组件发现 service）
├─ java/cn/sakura/schedule/
│  ├─ MainActivity.java      WebView + 本地资源服务器 + 文件选择器 + 教务登录页（错误页/证书放行/默认电脑版 UA/window.open）
│  ├─ SakuraBridge.java      JS 桥：状态/权限/闹钟/日历/文件/AI/更新/离线 OCR
│  ├─ AlarmScheduler.java    闹钟排程（精确 / 无权限降级非精确）、取消、开机恢复
│  ├─ ReminderReceiver.java  发高优先级通知（含 fullScreenIntent 全屏提醒与关闭 action）
│  ├─ ReminderActivity.java  全屏提醒页（锁屏/熄屏点亮屏幕，关闭提醒入口）
│  ├─ BootReceiver.java      开机/更新后重排
│  ├─ CalendarSync.java      建本地日历、写事件、加 10 分钟提醒
│  ├─ SecretStore.java       AI Key 用系统密钥库（Keystore AES/GCM）加密存储
│  ├─ Notifications.java     通知渠道
│  ├─ ApkProvider.java       应用内更新的 APK 文件共享（FileProvider）
│  ├─ WidgetProvider.java    桌面小组件（Manifest 中临时禁用）
│  └─ NativeLogic.java       纯 JDK 逻辑（Content-Range / ZIP 魔数 / 文件名清洗 / 闹钟 requestCode），供 SakuraBridge、AlarmScheduler 与单测共用
├─ res/                     主题、图标、通知小图标
└─ assets/www/              从项目根目录复制来的页面
android/app/src/test/java/cn/sakura/schedule/NativeLogicTest.java   纯 Java main 断言（node tools/android-test.mjs 编译运行）
android/mlkit-deps.txt      ML Kit 离线 OCR 依赖清单（group:artifact:version:ext）
```

---

## 桥接协议

Java 侧注册为 `AndroidSakura`，JS 侧包装成 `window.SakuraNative`（`assets/js/native.js`）。

| JS → Java | 作用 |
|---|---|
| `status()` | 返回通知 / 精确闹钟 / 日历权限状态（含 `exact`、`sdk` 等） |
| `syncAlarms(json)` | 重排未来 60 天闹钟；空数组表示全部取消 |
| `syncCalendar(json)` | 写入未来 8 周日历事件 |
| `requestNotifications()` / `requestCalendar()` | 申请运行时权限 |
| `openNotificationSettings()` | 跳系统通知设置 |
| `openExactAlarmSettings()` | 跳系统「闹钟和提醒」特殊访问权限页（Android 12+） |
| `openCalendarApp()` | 打开系统日历 |
| `secretGet()` / `secretSet(v)` / `secretDelete()` | AI Key 密钥库读写 |
| `aiRequest(id, url, body, auth)` | 后台发 AI POST，结果回 `SakuraAI.onResult`（绕 CORS） |
| `saveFile(name, mime, text)` | 写进 `下载/樱花课程表/` |
| `downloadUpdate(url, filename)` | 下载新版本 APK 到下载目录 |
| `installApk(path)` | 调起系统安装器（需 `REQUEST_INSTALL_PACKAGES`） |
| `setWidgetData(json)` | 写入小组件数据（小组件当前禁用，保留接口） |
| `ocrAvailable()` | 是否支持离线 OCR（当前恒为 `true`；JS 侧据此在未配置 AI 时直接走本机识别） |
| `ocrImage(id, dataUrl)` | 用 ML Kit 中文识别器识别图片里的文字行与坐标，异步回 `sakuraNative.onOcrResult`，不联网 |
| `tap()` / `tapLevel(n)` | 按键震动反馈 |
| `toast(msg)` | 原生 Toast |

| Java → JS | 作用 |
|---|---|
| `sakuraNative.onResume()` | 回到前台：重排闹钟、刷新状态 |
| `sakuraNative.onPermission(name, granted)` | 权限结果 |
| `sakuraNative.onCalendarResult(json)` | 日历写入结果 |
| `SakuraAI.onResult(id, payload)` | AI 请求结果回灌（`ai.js`） |
| `sakuraNative.onOcrResult(json)` | 离线 OCR 结果：`{id, ok, width, height, lines:[{t,x,y,w,h}]}` 或 `{id, ok:false, error}`（`native.js`） |

闹钟的 `at` 是提醒目标时间的 epoch 毫秒，`lead` 是提前分钟数；Java 负责 `at - lead * 60000` 并在到点时弹通知。下课提醒的 `at` 是「下课时间 + 延后分钟」，`lead: 0`；`head`、`vibrate`、`persistent` 也由 JS 传过来。

---

## 没做 / 注意

- 桌面小组件代码保留但临时禁用（`WidgetProvider` 在 Manifest 中 `android:enabled="false"`）。
- 日历只写不读，不会读你原有的日程；重新同步会替换「樱花课程表」日历里的课表事件。
- 提醒窗口 60 天；60 天内没打开 App，窗口外的课不会排。
- Android 版本已在真机持续使用；若首次运行异常，看 `adb logcat -s AndroidRuntime`。
- 国产 ROM 可能限制后台闹钟；建议允许自启动、关闭电池优化。
- 应用内更新下载的是 GitHub Release 的 debug APK；安装前需授予「安装未知应用」权限。
- 离线图片识别只在安卓版提供：未配置 AI 时直接本机 ML Kit 识别（不联网、不需要 Key），已配置 AI 仍优先走 AI；其他平台未配置 AI 时仍弹配置引导（离线识别研发中）。
