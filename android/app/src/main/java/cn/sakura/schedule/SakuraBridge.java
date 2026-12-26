package cn.sakura.schedule;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Rect;
import android.util.Base64;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.Window;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.net.HttpURLConnection;
import java.net.URL;
import android.widget.Toast;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** 页面与原生之间的桥：状态、权限、闹钟、日历 */
public class SakuraBridge {

    private final Activity activity;
    private final WebView web;
    private static final int REQ_NOTIFICATION = 3001;
    private static final int REQ_CALENDAR = 3002;
    /* 点通知打开「今日」页 & 桌面快捷方式：冷启动先存着，页面启动后取走 */
    private String pendingOpen = null;
    private String pendingShortcut = null;
    private boolean pageReady = false;
    private volatile int updateDownloadSeq = 0;
    private volatile boolean updateCancelled = false;
    private final java.util.concurrent.ExecutorService alarmExecutor =
            java.util.concurrent.Executors.newSingleThreadExecutor();

    SakuraBridge(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    @JavascriptInterface
    public void setLang(String lang) {
        activity.getSharedPreferences(AlarmScheduler.PREFS, Context.MODE_PRIVATE)
                .edit().putString("ui_lang", lang == null ? "" : lang).apply();
    }

    @JavascriptInterface
    public String status() {
        boolean notifications = true;
        if (Build.VERSION.SDK_INT >= 33) {
            notifications = activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        boolean calendar = activity.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED
                && activity.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED;
        /* 运行时权限给了不代表能弹出：还要看系统通知总开关和「上课提醒」渠道有没有被关 */
        boolean notificationsEnabled = true;
        boolean notificationsChannel = true;
        android.app.NotificationManager nm =
                (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try { notificationsEnabled = nm.areNotificationsEnabled(); } catch (Exception ignored) { }
            if (Build.VERSION.SDK_INT >= 26) {
                try {
                    android.app.NotificationChannel ch = nm.getNotificationChannel(Notifications.CHANNEL);
                    /* 渠道还没建出来不算被关；建好但被调成「关闭」才算 */
                    notificationsChannel = ch == null
                            || ch.getImportance() != android.app.NotificationManager.IMPORTANCE_NONE;
                } catch (Exception ignored) { }
            }
        }
        /* 安装未知应用（特殊访问权限）：应用内更新下载后安装要用 */
        boolean installUnknown = true;
        if (Build.VERSION.SDK_INT >= 26) {
            try { installUnknown = activity.getPackageManager().canRequestPackageInstalls(); } catch (Exception ignored) { }
        }
        try {
            JSONObject o = new JSONObject();
            o.put("native", true);
            o.put("notifications", notifications);
            o.put("notificationsEnabled", notificationsEnabled);
            o.put("notificationsChannel", notificationsChannel);
            /* 精确闹钟（Android 12+ 的「闹钟和提醒」特殊访问权限）：没开时提醒会自动降级为非精确，可能晚几分钟 */
            o.put("exact", AlarmScheduler.exactAllowed(activity));
            /* 原生侧已保存的闹钟条数（用于设置页「闹钟排程」诊断：JS 生成 N 条 vs 原生收到几条） */
            int alarmCount = 0;
            try { alarmCount = new JSONArray(AlarmScheduler.saved(activity)).length(); } catch (Exception ignored) { }
            o.put("alarms", alarmCount);
            /* 是否已忽略电池优化（后台运行引导用；国产 ROM 还另有「自启动 / 后台高耗电」开关） */
            boolean batteryFree = false;
            try {
                android.os.PowerManager pm = (android.os.PowerManager) activity.getSystemService(Context.POWER_SERVICE);
                batteryFree = pm != null && pm.isIgnoringBatteryOptimizations(activity.getPackageName());
            } catch (Exception ignored) { }
            o.put("batteryFree", batteryFree);
            boolean dnd = false;
            try { dnd = nm != null && nm.isNotificationPolicyAccessGranted(); } catch (Exception ignored) { }
            o.put("dnd", dnd);
            o.put("calendar", calendar);
            o.put("installUnknown", installUnknown);
            o.put("sdk", Build.VERSION.SDK_INT);
            /* 系统深浅色：WebView 的 prefers-color-scheme 在部分版本不跟系统切，原生读 uiMode 最可靠 */
            o.put("night", (activity.getResources().getConfiguration().uiMode
                    & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                    == android.content.res.Configuration.UI_MODE_NIGHT_YES);
            boolean asked = false;
            if (Build.VERSION.SDK_INT >= 33) {
                SharedPreferences sp = activity.getSharedPreferences(AlarmScheduler.PREFS, Context.MODE_PRIVATE);
                asked = sp.getBoolean("notif_asked", false);
            }
            o.put("asked", asked);
            return o.toString();
        } catch (Exception e) {
            return "{\"native\":true}";
        }
    }

    @JavascriptInterface
    public String secretGet() {
        return SecretStore.get(activity);
    }

    @JavascriptInterface
    public boolean secretSet(String value) {
        return SecretStore.set(activity, value);
    }

    @JavascriptInterface
    public void secretDelete() {
        SecretStore.delete(activity);
    }

    @JavascriptInterface
    public String webdavSecretGet() {
        return SecretStore.getSlot(activity, "webdav");
    }

    @JavascriptInterface
    public boolean webdavSecretSet(String value) {
        return SecretStore.setSlot(activity, "webdav", value);
    }

    @JavascriptInterface
    public void requestNotifications() {
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 33 &&
                    activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                activity.getSharedPreferences(AlarmScheduler.PREFS, Context.MODE_PRIVATE)
                        .edit().putBoolean("notif_asked", true).apply();
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFICATION);
            } else {
                /* 权限有了，但通知总开关或提醒渠道被系统关掉：直接去通知设置页，并回报未开启 */
                boolean ok = true;
                try {
                    android.app.NotificationManager nm =
                            (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        if (!nm.areNotificationsEnabled()) ok = false;
                        if (Build.VERSION.SDK_INT >= 26) {
                            android.app.NotificationChannel ch = nm.getNotificationChannel(Notifications.CHANNEL);
                            if (ch != null && ch.getImportance() == android.app.NotificationManager.IMPORTANCE_NONE) ok = false;
                        }
                    }
                } catch (Exception ignored) { }
                if (ok) {
                    callback("notification", true);
                } else {
                    callback("notification", false);
                    openNotificationSettings();
                }
            }
        });
    }

    /** 设置页的「发送测试通知」：立刻弹一条系统通知，让用户确认权限/渠道正常 */
    @JavascriptInterface
    public void testNotification() {
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 33 &&
                    activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                toast(Lang.tr(activity, "还没有通知权限，先点「申请通知权限」", "No notification permission yet — tap \"Allow notifications\" first"));
                return;
            }
            Notifications.ensureChannel(activity);
            try {
                android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26
                        ? new android.app.Notification.Builder(activity, Notifications.CHANNEL)
                        : new android.app.Notification.Builder(activity);
                b.setSmallIcon(R.drawable.ic_stat_sakura)
                        .setContentTitle(Lang.tr(activity, "测试通知", "Test notification"))
                        .setContentText(Lang.tr(activity, "看到这条说明到点提醒能正常弹出", "If you see this, reminders will show up on time"))
                        .setAutoCancel(true)
                        .setCategory(android.app.Notification.CATEGORY_ALARM)
                        .setPriority(android.app.Notification.PRIORITY_MAX);
                android.app.NotificationManager nm =
                        (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(20261216, b.build());
                toast(Lang.tr(activity, "已发送测试通知", "Test notification sent"));
            } catch (Exception e) {
                toast(Lang.tr(activity, "发送失败：", "Failed to send: ")
                        + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
            }
        });
    }

    /** 设置页「精确闹钟 · 去开启」：跳到系统的「闹钟和提醒」特殊访问权限页（Android 12+） */
    @JavascriptInterface
    public void openExactAlarmSettings() {
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT < 31) {
                toast(Lang.tr(activity, "这个系统不需要单独开精确闹钟", "This Android version doesn't need exact-alarm access"));
                return;
            }
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                i.setData(Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(i);
            } catch (Exception e) {
                toast(Lang.tr(activity, "找不到系统设置，手动在「应用信息 → 闹钟和提醒」里打开",
                        "Settings screen not found — enable \"Alarms & reminders\" in App info manually"));
            }
        });
    }

    /** 跳转到系统「勿扰权限」设置页（上课自动静音 / 下课恢复用） */
    @JavascriptInterface
    public void openDndSettings() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                activity.startActivity(i);
            } catch (Exception e) {
                openAppDetails();
            }
        });
    }

    @JavascriptInterface
    public void requestCalendar() {
        activity.runOnUiThread(() -> {
            if (activity.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED
                    && activity.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED) {
                callback("calendar", true);
                return;
            }
            activity.requestPermissions(new String[]{
                    Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR
            }, REQ_CALENDAR);
        });
    }

    private void openAppDetails() {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            i.setData(Uri.parse("package:" + activity.getPackageName()));
            activity.startActivity(i);
        } catch (Exception e) {
            toast(Lang.tr(activity, "去系统设置 → 应用 → 樱花课程表 → 权限", "Open Settings → Apps → Sakura Schedule → Permissions"));
        }
    }

    /** 设置页「后台运行 · 应用设置」：打开本应用的应用信息页（自启动 / 耗电管理 / 权限都在里面） */
    @JavascriptInterface
    public void openAppSettings() {
        activity.runOnUiThread(this::openAppDetails);
    }

    /** 设置页「后台运行 · 忽略电池优化」：弹系统「忽略电池优化」确认框；弹不出来就退回应用信息页 */
    @JavascriptInterface
    public void requestIgnoreBattery() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                i.setData(Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(i);
            } catch (Exception e) {
                openAppDetails();
            }
        });
    }

    @JavascriptInterface
    public void syncAlarms(final String json) {
        alarmExecutor.execute(() -> AlarmScheduler.sync(activity, json));
    }

    @JavascriptInterface
    public void syncCalendar(String json) {
        CalendarSync.sync(activity, json, result -> web.post(() ->
                web.evaluateJavascript(
                        "window.sakuraNative&&sakuraNative.onCalendarResult(" + JSONObject.quote(result) + ")",
                        null)));
    }

    /** 打开本应用的「安装未知应用」授权页（应用内更新安装需要） */
    @JavascriptInterface
    public void openInstallSettings() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                i.setData(Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(i);
            } catch (Exception e) {
                openAppDetails();
            }
        });
    }

    @JavascriptInterface
    public void openCalendarApp() {
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Intent.ACTION_MAIN);
                i.addCategory(Intent.CATEGORY_APP_CALENDAR);
                i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception e) {
                toast(Lang.tr(activity, "这台机器上没有日历应用", "No calendar app on this device"));
            }
        });
    }

    @JavascriptInterface
    public void openNotificationSettings() {
        activity.runOnUiThread(() -> {
            try {
                Intent i;
                if (Build.VERSION.SDK_INT >= 26) {
                    i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    i.putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName());
                } else {
                    i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    i.setData(Uri.parse("package:" + activity.getPackageName()));
                }
                activity.startActivity(i);
            } catch (Exception e) {
                toast(Lang.tr(activity, "去系统设置 → 应用 → 樱花课程表 → 通知", "Open Settings → Apps → Sakura Schedule → Notifications"));
            }
        });
    }

    /** 主题切换时同步状态栏 / 导航栏底色，lightIcons=true 表示用深色图标 */
    @JavascriptInterface
    public void setBars(final String bg, final boolean lightIcons) {
        try {
            activity.getSharedPreferences("sakura_prefs", android.content.Context.MODE_PRIVATE)
                    .edit()
                    .putString("last_bar_bg", bg)
                    .putBoolean("last_light_icons", lightIcons)
                    .apply();
        } catch (Exception ignored) { }
        activity.runOnUiThread(() -> {
            try {
                Window w = activity.getWindow();
                int c = Color.parseColor(bg);
                w.setStatusBarColor(c);
                w.setNavigationBarColor(c);
                int flags = lightIcons ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : 0;
                if (Build.VERSION.SDK_INT >= 26 && lightIcons) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
                w.getDecorView().setSystemUiVisibility(flags);
            } catch (Exception ignored) {
            }
        });
    }

    /** 按键的轻微震动反馈 */
    @JavascriptInterface
    public void tap() {
        tapLevel(2);
    }

    /** 分档震动：1 轻 / 2 中 / 3 强 */
    @JavascriptInterface
    public void tapLevel(int level) {
        hapticKind(level >= 3 ? "heavy" : (level <= 1 ? "tick" : "click"), level);
    }

    /** 语义化线性马达触感：tick / click / heavy / success / error，配合用户强度档位 (1-3) */
    @JavascriptInterface
    public void hapticKind(final String kind, final int level) {
        final String k = kind == null ? "click" : kind;
        final int lv = Math.max(1, Math.min(3, level));
        activity.runOnUiThread(() -> {
            try {
                Vibrator v = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                if ("success".equals(k)) {
                    if (Build.VERSION.SDK_INT >= 26) {
                        int a1 = lv >= 3 ? 110 : lv == 2 ? 75 : 45;
                        int a2 = lv >= 3 ? 190 : lv == 2 ? 140 : 85;
                        v.vibrate(VibrationEffect.createWaveform(new long[]{0, 9, 44, 15}, new int[]{0, a1, 0, a2}, -1));
                    } else {
                        v.vibrate(new long[]{0, 9, 44, 15}, -1);
                    }
                    return;
                }
                if ("error".equals(k)) {
                    if (Build.VERSION.SDK_INT >= 26) {
                        int a1 = lv >= 3 ? 195 : lv == 2 ? 145 : 95;
                        int a2 = lv >= 3 ? 160 : lv == 2 ? 115 : 75;
                        v.vibrate(VibrationEffect.createWaveform(new long[]{0, 16, 38, 20}, new int[]{0, a1, 0, a2}, -1));
                    } else {
                        v.vibrate(new long[]{0, 16, 38, 20}, -1);
                    }
                    return;
                }
                /* Android 10+ 优先使用系统线性马达预置波形，中档及以上手感更清脆 */
                if (Build.VERSION.SDK_INT >= 29 && lv >= 2) {
                    int eff = "tick".equals(k) ? VibrationEffect.EFFECT_TICK
                            : ("heavy".equals(k) ? VibrationEffect.EFFECT_HEAVY_CLICK : VibrationEffect.EFFECT_CLICK);
                    v.vibrate(VibrationEffect.createPredefined(eff));
                    return;
                }
                long baseMs = "tick".equals(k) ? 6 : ("heavy".equals(k) ? 15 : 10);
                int baseAmp = "tick".equals(k) ? 45 : ("heavy".equals(k) ? 165 : 95);
                if (lv == 1) { baseMs = Math.max(5, baseMs - 2); baseAmp = Math.max(28, baseAmp * 55 / 100); }
                else if (lv >= 3) { baseMs += 2; baseAmp = Math.min(220, baseAmp * 125 / 100); }
                if (Build.VERSION.SDK_INT >= 26) {
                    v.vibrate(VibrationEffect.createOneShot(baseMs, baseAmp));
                } else {
                    v.vibrate(baseMs);
                }
            } catch (Throwable ignored) {
            }
        });
    }

    /* ------------------------- 教务系统导入（WebView 官方登录页 + Cookie 请求桥） ------------------------- */

    /** 打开内嵌教务登录页；关闭后页面会收到 window.sakuraNative.onEduLoginDone(ok, captured) */
    @JavascriptInterface
    public void eduOpenLogin(final String url, final boolean capture) {
        eduOpenLoginWithAdapter(url, capture, "");
    }

    /** 打开内嵌教务登录页并附带可选开源社区专属抓取脚本（失败或未命中时自动回退通用抓取） */
    @JavascriptInterface
    public void eduOpenLoginWithAdapter(final String url, final boolean capture, final String adapterScript) {
        if (url == null) return;
        final String u = url.trim();
        if (!(u.startsWith("http://") || u.startsWith("https://"))) return;
        activity.runOnUiThread(() -> {
            if (activity instanceof MainActivity) {
                ((MainActivity) activity).showEduLoginTab(u, capture, adapterScript);
            }
        });
    }

    /** 清空 WebView Cookie（退出教务登录） */
    @JavascriptInterface
    public void eduClearCookies() {
        try {
            android.webkit.CookieManager cm = android.webkit.CookieManager.getInstance();
            cm.removeAllCookies(null);
            cm.flush();
        } catch (Throwable ignored) {
        }
    }

    /**
     * 带着 WebView 里的 Cookie 发教务请求（GET/POST），支持重定向、GBK/UTF-8 自动解码。
     * 结果回灌 window.sakuraNative.onEduResult(json)：{id,status,body,url,contentType,error}
     */
    @JavascriptInterface
    public void eduRequest(final String id, final String method, final String url, final String headersJson, final String body) {
        new Thread(() -> {
            String err = null;
            int status = 0;
            String text = "";
            String finalUrl = url == null ? "" : url;
            String ctype = "";
            try {
                if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) {
                    throw new Exception("bad url");
                }
                java.net.URL current = new java.net.URL(url);
                String curMethod = (method == null || method.trim().isEmpty()) ? "GET" : method.trim().toUpperCase();
                String curBody = body == null ? "" : body;
                org.json.JSONObject hdr = null;
                if (headersJson != null && headersJson.trim().startsWith("{")) {
                    try { hdr = new org.json.JSONObject(headersJson); } catch (Throwable ignored) { }
                }
                String ua = (activity instanceof MainActivity)
                        ? ((MainActivity) activity).getEduUserAgent()
                        : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
                for (int hop = 0; hop < 6; hop++) {
                    HttpURLConnection c = null;
                    try {
                        c = (HttpURLConnection) current.openConnection();
                        c.setInstanceFollowRedirects(false);
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(30000);
                        c.setRequestMethod(curMethod);
                        c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");
                        if (ua != null && ua.length() > 0) c.setRequestProperty("User-Agent", ua);
                        if (hdr != null) {
                            java.util.Iterator<String> keys = hdr.keys();
                            while (keys.hasNext()) {
                                String k = keys.next();
                                String v = hdr.optString(k, null);
                                if (k != null && v != null && !"Cookie".equalsIgnoreCase(k) && !"Host".equalsIgnoreCase(k)) {
                                    c.setRequestProperty(k, v);
                                }
                            }
                        }
                        String cookie = android.webkit.CookieManager.getInstance().getCookie(current.toString());
                        if (cookie != null && cookie.length() > 0) c.setRequestProperty("Cookie", cookie);
                        if (("POST".equals(curMethod) || "PUT".equals(curMethod)) && curBody != null) {
                            c.setDoOutput(true);
                            byte[] outBytes = curBody.getBytes(StandardCharsets.UTF_8);
                            c.setFixedLengthStreamingMode(outBytes.length);
                            try (OutputStream os = c.getOutputStream()) {
                                os.write(outBytes);
                                os.flush();
                            }
                        }
                        int code = c.getResponseCode();
                        java.util.Map<String, java.util.List<String>> hs = c.getHeaderFields();
                        if (hs != null) {
                            for (java.util.Map.Entry<String, java.util.List<String>> e : hs.entrySet()) {
                                if (e.getKey() != null && "Set-Cookie".equalsIgnoreCase(e.getKey()) && e.getValue() != null) {
                                    for (String sc : e.getValue()) {
                                        try {
                                            android.webkit.CookieManager.getInstance().setCookie(current.toString(), sc);
                                        } catch (Throwable ignored) { }
                                    }
                                }
                            }
                        }
                        boolean redirect = code == 301 || code == 302 || code == 303 || code == 307 || code == 308;
                        String loc = c.getHeaderField("Location");
                        if (redirect && loc != null && loc.length() > 0 && hop < 5) {
                            java.net.URL next = new java.net.URL(current, loc);
                            if (code != 307 && code != 308) { curMethod = "GET"; curBody = ""; }
                            current = next;
                            continue;
                        }
                        status = code;
                        finalUrl = current.toString();
                        ctype = c.getContentType() == null ? "" : c.getContentType();
                        try (InputStream is = (code >= 400) ? c.getErrorStream() : c.getInputStream()) {
                            ByteArrayOutputStream bos = new ByteArrayOutputStream();
                            byte[] buf = new byte[8192];
                            int n;
                            int total = 0;
                            while (is != null && (n = is.read(buf)) != -1) {
                                total += n;
                                if (total > 6 * 1024 * 1024) break;
                                bos.write(buf, 0, n);
                            }
                            text = decodeEduBody(bos.toByteArray(), ctype);
                        }
                        break;
                    } finally {
                        if (c != null) { try { c.disconnect(); } catch (Throwable ignored) { } }
                    }
                }
                try { android.webkit.CookieManager.getInstance().flush(); } catch (Throwable ignored) { }
            } catch (Throwable e) {
                err = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            }
            notifyEduResult(id, status, text, finalUrl, ctype, err);
        }).start();
    }

    private static String decodeEduBody(byte[] bytes, String contentType) {
        if (bytes == null) return "";
        String cs = "";
        if (contentType != null) {
            try {
                java.util.regex.Matcher m = java.util.regex.Pattern
                        .compile("charset\\s*=\\s*([\\w\\-]+)", java.util.regex.Pattern.CASE_INSENSITIVE)
                        .matcher(contentType);
                if (m.find()) cs = m.group(1);
            } catch (Throwable ignored) { }
        }
        if (cs.isEmpty()) {
            try {
                java.nio.charset.CharsetDecoder dec = StandardCharsets.UTF_8.newDecoder();
                dec.onMalformedInput(java.nio.charset.CodingErrorAction.REPORT);
                dec.onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT);
                return dec.decode(java.nio.ByteBuffer.wrap(bytes)).toString();
            } catch (Throwable e) {
                cs = "GBK";
            }
        }
        try {
            return new String(bytes, java.nio.charset.Charset.forName(cs));
        } catch (Throwable e) {
            try { return new String(bytes, "GBK"); }
            catch (Throwable e2) { return new String(bytes, StandardCharsets.UTF_8); }
        }
    }

    private void notifyEduResult(final String id, int status, String body, String url, String contentType, String error) {
        try {
            JSONObject o = new JSONObject();
            o.put("id", id == null ? "" : id);
            o.put("status", status);
            o.put("body", body == null ? "" : body);
            o.put("url", url == null ? "" : url);
            o.put("contentType", contentType == null ? "" : contentType);
            if (error != null) o.put("error", error);
            final String json = o.toString();
            activity.runOnUiThread(() -> {
                if (web != null) {
                    web.evaluateJavascript("window.sakuraNative && window.sakuraNative.onEduResult(" + JSONObject.quote(json) + ");", null);
                }
            });
        } catch (Throwable ignored) { }
    }

    /** 透传 WebDAV 请求（绕开 WebView CORS，支持 PROPFIND→OPTIONS 回退、PUT、GET），回灌 SakuraWebDAV.onNativeResult */
    @JavascriptInterface
    public void webdavRequest(final String id, final String method, final String url, final String headersJson, final String body) {
        new Thread(() -> {
            boolean ok = false;
            int status = 0;
            String respBody = "";
            String err = "";
            HttpURLConnection c = null;
            try {
                if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) {
                    throw new Exception("bad url");
                }
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(25000);
                c.setInstanceFollowRedirects(true);
                String m = (method == null || method.trim().isEmpty()) ? "GET" : method.trim().toUpperCase(java.util.Locale.ROOT);
                try {
                    c.setRequestMethod(m);
                } catch (java.net.ProtocolException pe) {
                    /* Android HttpURLConnection 不接受 WebDAV 的 PROPFIND，回退到标准 OPTIONS 探测目录与鉴权 */
                    c.setRequestMethod("PROPFIND".equals(m) ? "OPTIONS" : "GET");
                }
                if (headersJson != null && headersJson.trim().startsWith("{")) {
                    org.json.JSONObject hdr = new org.json.JSONObject(headersJson);
                    java.util.Iterator<String> keys = hdr.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = hdr.optString(k, null);
                        if (k != null && v != null && !"Host".equalsIgnoreCase(k)) {
                            c.setRequestProperty(k, v);
                        }
                    }
                }
                if ("PUT".equals(m) || "POST".equals(m)) {
                    c.setDoOutput(true);
                    byte[] outBytes = (body == null ? "" : body).getBytes(StandardCharsets.UTF_8);
                    c.setFixedLengthStreamingMode(outBytes.length);
                    try (OutputStream os = c.getOutputStream()) {
                        os.write(outBytes);
                        os.flush();
                    }
                }
                status = c.getResponseCode();
                ok = status >= 200 && status < 300;
                try (InputStream is = (status >= 400) ? c.getErrorStream() : c.getInputStream()) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n, total = 0;
                    while (is != null && (n = is.read(buf)) != -1) {
                        total += n;
                        if (total > 8 * 1024 * 1024) break;
                        bos.write(buf, 0, n);
                    }
                    respBody = new String(bos.toByteArray(), StandardCharsets.UTF_8);
                }
            } catch (Throwable e) {
                err = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            } finally {
                if (c != null) { try { c.disconnect(); } catch (Throwable ignored) { } }
            }
            final boolean fOk = ok;
            final int fStatus = status;
            final String fBody = respBody;
            final String fErr = err;
            activity.runOnUiThread(() -> {
                if (web != null) {
                    web.evaluateJavascript(
                            "window.SakuraWebDAV&&window.SakuraWebDAV.onNativeResult(" +
                                    JSONObject.quote(id == null ? "" : id) + "," +
                                    fOk + "," + fStatus + "," +
                                    JSONObject.quote(fBody) + "," +
                                    JSONObject.quote(fErr) + ");", null);
                }
            });
        }).start();
    }

    /** 透传 AI 聊天请求：后台线程发 POST，结果回灌给 window.SakuraAI.onResult(id, json) */
    @JavascriptInterface
    public void aiRequest(final String id, final String url, final String body, final String authHeader) {
        new Thread(() -> {
            String result;
            HttpURLConnection c = null;
            try {
                if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) {
                    throw new Exception("bad url");
                }
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setRequestMethod("POST");
                c.setConnectTimeout(30000);
                c.setReadTimeout(120000);
                c.setRequestProperty("Content-Type", "application/json");
                if (authHeader != null && authHeader.length() > 0) c.setRequestProperty("Authorization", authHeader);
                c.setDoOutput(true);
                byte[] payload = (body == null ? "" : body).getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = c.getOutputStream()) {
                    os.write(payload);
                    os.flush();
                }
                int code = c.getResponseCode();
                String raw;
                try (InputStream is = (code >= 400) ? c.getErrorStream() : c.getInputStream()) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n, total = 0;
                    while (is != null && (n = is.read(buf)) != -1) {
                        total += n;
                        if (total > 8 * 1024 * 1024) break;
                        bos.write(buf, 0, n);
                    }
                    raw = new String(bos.toByteArray(), StandardCharsets.UTF_8);
                }
                result = "{\"ok\":true,\"status\":" + code + ",\"body\":" + JSONObject.quote(raw) + "}";
            } catch (Throwable e) {
                result = "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
            } finally {
                if (c != null) { try { c.disconnect(); } catch (Throwable ignored) { } }
            }
            final String r = result;
            activity.runOnUiThread(() -> {
                if (web != null) {
                    web.evaluateJavascript("window.SakuraAI&&window.SakuraAI.onResult(" + JSONObject.quote(id) + "," + r + ");", null);
                }
            });
        }).start();
    }

    /* ---------------- 离线 OCR（ML Kit 中文文字识别，本地运行、不联网） ---------------- */

    /** 是否支持离线图片文字识别（JS 侧据此在未配置 AI 时直接走本地 OCR） */
    @JavascriptInterface
    public boolean ocrAvailable() {
        return true;
    }

    /** 识别图片里的文字行与词级坐标：后台线程解码缩放，结果回灌 window.sakuraNative.onOcrResult(json)，不经过网络 */
    @JavascriptInterface
    public void ocrImage(final String id, final String dataUrl) {
        new Thread(() -> {
            Bitmap decoded = null;
            Bitmap work = null;
            try {
                decoded = decodeOcrDataUrl(dataUrl);
                if (decoded == null) { notifyOcrError(id, "图片读不出来"); return; }
                int bw = decoded.getWidth(), bh = decoded.getHeight();
                /* 独立限制宽与高，避免手机长截图（如 1080x3600）被按最长边压窄导致小字模糊；低清截图适度放大 */
                float sc = 1f;
                if (bw < 1400 && bh < 2800) {
                    sc = Math.min(1800f / Math.max(1, bw), 3600f / Math.max(1, bh));
                }
                if (bw * sc > 2200f) sc = 2200f / Math.max(1, bw);
                if (bh * sc > 4800f) sc = Math.min(sc, 4800f / Math.max(1, bh));
                if (Math.abs(sc - 1f) > 0.04f) {
                    Bitmap scaled = Bitmap.createScaledBitmap(decoded,
                            Math.max(1, Math.round(bw * sc)), Math.max(1, Math.round(bh * sc)), true);
                    if (scaled != null && scaled != decoded) {
                        decoded.recycle();
                        decoded = null;
                        work = scaled;
                    } else {
                        work = decoded;
                    }
                } else {
                    work = decoded;
                }
                final Bitmap bitmap = work;
                final int outW = bitmap.getWidth(), outH = bitmap.getHeight();
                InputImage image = InputImage.fromBitmap(bitmap, 0);
                final TextRecognizer recognizer = TextRecognition.getClient(
                        new ChineseTextRecognizerOptions.Builder().build());
                recognizer.process(image)
                        .addOnSuccessListener(text -> {
                            try { notifyOcrResult(id, text, outW, outH); }
                            finally {
                                try { recognizer.close(); } catch (Throwable ignored) { }
                                try { bitmap.recycle(); } catch (Throwable ignored) { }
                            }
                        })
                        .addOnFailureListener(e -> {
                            try { recognizer.close(); } catch (Throwable ignored) { }
                            try { bitmap.recycle(); } catch (Throwable ignored) { }
                            notifyOcrError(id, e == null || e.getMessage() == null
                                    ? "识别失败" : String.valueOf(e.getMessage()));
                        });
            } catch (Throwable e) {
                if (work != null) { try { work.recycle(); } catch (Throwable ignored) { } }
                else if (decoded != null) { try { decoded.recycle(); } catch (Throwable ignored) { } }
                notifyOcrError(id, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
            }
        }, "sakura-ocr").start();
    }

    private static Bitmap decodeOcrDataUrl(String dataUrl) {
        if (dataUrl == null) return null;
        String s = dataUrl.trim();
        int comma = s.indexOf(',');
        if (comma >= 0) s = s.substring(comma + 1);
        try {
            byte[] bytes = Base64.decode(s, Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (Throwable e) {
            return null;
        }
    }

    private void notifyOcrResult(final String id, Text text, int width, int height) {
        try {
            JSONObject out = new JSONObject();
            out.put("id", id == null ? "" : id);
            out.put("ok", true);
            out.put("width", width);
            out.put("height", height);
            JSONArray arr = new JSONArray();
            if (text != null) {
                for (Text.TextBlock block : text.getTextBlocks()) {
                    for (Text.Line line : block.getLines()) {
                        String t = line.getText();
                        if (t == null || t.trim().isEmpty()) continue;
                        Rect r = line.getBoundingBox();
                        if (r == null) continue;
                        JSONObject o = new JSONObject();
                        o.put("t", t.trim());
                        o.put("x", r.left);
                        o.put("y", r.top);
                        o.put("w", Math.max(1, r.width()));
                        o.put("h", Math.max(1, r.height()));
                        JSONArray els = new JSONArray();
                        for (Text.Element el : line.getElements()) {
                            String et = el.getText();
                            Rect er = el.getBoundingBox();
                            if (et == null || et.trim().isEmpty() || er == null) continue;
                            JSONObject eo = new JSONObject();
                            eo.put("t", et.trim());
                            eo.put("x", er.left);
                            eo.put("y", er.top);
                            eo.put("w", Math.max(1, er.width()));
                            eo.put("h", Math.max(1, er.height()));
                            els.put(eo);
                        }
                        if (els.length() > 0) o.put("els", els);
                        arr.put(o);
                    }
                }
            }
            out.put("lines", arr);
            final String json = out.toString();
            activity.runOnUiThread(() -> {
                if (web != null) {
                    web.evaluateJavascript("window.sakuraNative && window.sakuraNative.onOcrResult(" + JSONObject.quote(json) + ");", null);
                }
            });
        } catch (Throwable e) {
            notifyOcrError(id, "识别结果解析失败");
        }
    }

    private void notifyOcrError(final String id, String message) {
        try {
            JSONObject out = new JSONObject();
            out.put("id", id == null ? "" : id);
            out.put("ok", false);
            out.put("error", message == null ? "识别失败" : message);
            final String json = out.toString();
            activity.runOnUiThread(() -> {
                if (web != null) {
                    web.evaluateJavascript("window.sakuraNative && window.sakuraNative.onOcrResult(" + JSONObject.quote(json) + ");", null);
                }
            });
        } catch (Throwable ignored) { }
    }

    @JavascriptInterface
    public void toast(String msg) {
        activity.runOnUiThread(() -> Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show());
    }

    /** 更新桌面小组件数据：JS 传入今日课表 JSON，刷新所有小组件实例 */
    @JavascriptInterface
    public void setWidgetData(String json) {
        activity.runOnUiThread(() -> {
            try {
                activity.getSharedPreferences("sakura_widget", Context.MODE_PRIVATE)
                        .edit().putString("data", json == null ? "{}" : json).apply();
                WidgetProvider.updateAll(activity);
            } catch (Throwable ignored) {
            }
        });
    }

    /** 浏览器里是 a[download]；到了 WebView 里改由原生写进下载目录 */
    @JavascriptInterface
    public void saveFile(String filename, String mime, String text) {
        final String safeName = sanitizeFilename(filename);
        new Thread(() -> {
            try {
                String where;
                byte[] bytes = (text == null ? "" : text).getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime == null || mime.length() == 0 ? "text/plain" : mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/樱花课程表");
                    Uri uri = activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) throw new Exception(Lang.tr(activity, "系统没有返回文件位置", "The system returned no file location"));
                    try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new Exception(Lang.tr(activity, "无法写入", "Cannot write"));
                        out.write(bytes);
                    } catch (Exception writeErr) {
                        try { activity.getContentResolver().delete(uri, null, null); } catch (Throwable ignored) { }
                        throw writeErr;
                    }
                    where = Lang.tr(activity, "已保存到「下载 / 樱花课程表 / " + safeName + "」", "Saved to Downloads / 樱花课程表 / " + safeName);
                } else {
                    File dir = new File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "樱花课程表");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception(Lang.tr(activity, "无法创建目录", "Cannot create folder"));
                    File file = new File(dir, safeName);
                    try (FileOutputStream out = new FileOutputStream(file)) {
                        out.write(bytes);
                    }
                    where = Lang.tr(activity, "已保存到 ", "Saved to ") + file.getAbsolutePath();
                }
                final String message = where;
                activity.runOnUiThread(() -> Toast.makeText(activity, message, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                activity.runOnUiThread(() -> Toast.makeText(activity,
                        Lang.tr(activity, "保存失败：", "Save failed: ") + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()),
                        Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    /** 保存分享用的课表图片（data URL base64）到系统图库 */
    @JavascriptInterface
    public void saveImage(String filename, String dataUrl) {
        final String safeName = sanitizeFilename(filename);
        new Thread(() -> {
            try {
                int comma = dataUrl == null ? -1 : dataUrl.indexOf(',');
                if (comma < 0) throw new Exception(Lang.tr(activity, "图片数据不对", "Bad image data"));
                String headMeta = dataUrl.substring(0, comma).toLowerCase(java.util.Locale.ROOT);
                String imgMime = headMeta.contains("image/jpeg") || headMeta.contains("image/jpg") ? "image/jpeg"
                        : headMeta.contains("image/webp") ? "image/webp" : "image/png";
                byte[] bytes = android.util.Base64.decode(dataUrl.substring(comma + 1), android.util.Base64.DEFAULT);
                String where;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                    cv.put(MediaStore.Images.Media.MIME_TYPE, imgMime);
                    cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/樱花课程表");
                    Uri uri = activity.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) throw new Exception(Lang.tr(activity, "系统没有返回文件位置", "The system returned no file location"));
                    try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new Exception(Lang.tr(activity, "无法写入", "Cannot write"));
                        out.write(bytes);
                    } catch (Exception writeErr) {
                        try { activity.getContentResolver().delete(uri, null, null); } catch (Throwable ignored) { }
                        throw writeErr;
                    }
                    where = Lang.tr(activity, "已保存到「图库 / 樱花课程表 / " + safeName + "」", "Saved to Pictures / 樱花课程表 / " + safeName);
                } else {
                    File dir = new File(activity.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "樱花课程表");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception(Lang.tr(activity, "无法创建目录", "Cannot create folder"));
                    File file = new File(dir, safeName);
                    try (FileOutputStream out = new FileOutputStream(file)) {
                        out.write(bytes);
                    }
                    where = Lang.tr(activity, "已保存到 ", "Saved to ") + file.getAbsolutePath();
                }
                final String message = where;
                activity.runOnUiThread(() -> Toast.makeText(activity, message, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                activity.runOnUiThread(() -> Toast.makeText(activity,
                        Lang.tr(activity, "保存失败：", "Save failed: ") + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()),
                        Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    /** 用系统浏览器打开 http/https 外链（用于下载失败时跳转浏览器下载） */
    @JavascriptInterface
    public void openExternalUrl(String url) {
        if (url == null) return;
        String u = url.trim();
        if (!u.startsWith("http://") && !u.startsWith("https://")) return;
        activity.runOnUiThread(() -> {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(u));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(i);
            } catch (Exception e) {
                toast(Lang.tr(activity, "没有可用的浏览器", "No browser available"));
            }
        });
    }

    /** 当前是否处于 Wi-Fi 网络（用于 Wi-Fi 下自动静默预下载更新） */
    @JavascriptInterface
    public boolean isWifi() {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) activity.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            if (Build.VERSION.SDK_INT >= 23) {
                android.net.Network nw = cm.getActiveNetwork();
                if (nw == null) return false;
                android.net.NetworkCapabilities caps = cm.getNetworkCapabilities(nw);
                return caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI);
            }
            @SuppressWarnings("deprecation")
            android.net.NetworkInfo ni = cm.getActiveNetworkInfo();
            @SuppressWarnings("deprecation")
            boolean ok = ni != null && ni.isConnected() && ni.getType() == android.net.ConnectivityManager.TYPE_WIFI;
            return ok;
        } catch (Throwable e) {
            return false;
        }
    }

    /** 检查同版本完整 APK 是否已缓存，命中则返回绝对路径直接秒装 */
    @JavascriptInterface
    public String checkCachedApk(String filename) {
        try {
            String safeName = sanitizeFilename(filename);
            if (!safeName.toLowerCase(java.util.Locale.ROOT).endsWith(".apk")) safeName = safeName + ".apk";
            File f = new File(new File(activity.getCacheDir(), "apk"), safeName);
            if (f.exists() && f.length() > 102400 && isZipFile(f)) return f.getAbsolutePath();
        } catch (Throwable ignored) { }
        return "";
    }

    /** 取消当前进行中的更新下载 */
    @JavascriptInterface
    public void cancelUpdateDownload() {
        updateCancelled = true;
        updateDownloadSeq++;
        cancelUpdateNotification();
    }

    /** 兼容旧单源调用：委托给多源断点续传下载器 */
    @JavascriptInterface
    public void downloadUpdate(String url, String filename) {
        try {
            JSONArray arr = new JSONArray();
            JSONObject o = new JSONObject();
            o.put("name", "GitHub");
            o.put("url", url == null ? "" : url);
            arr.put(o);
            downloadUpdateMulti(arr.toString(), filename);
        } catch (Exception e) {
            final String msg = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            web.post(() -> web.evaluateJavascript(
                    "window.sakuraNative&&sakuraNative.onUpdateDownloadFailed(" + JSONObject.quote(msg) + ")", null));
        }
    }

    /** 多源加速 + 断点续传 + 文件校验下载更新 APK */
    @JavascriptInterface
    public void downloadUpdateMulti(String sourcesJson, String filename) {
        final int seq = ++updateDownloadSeq;
        updateCancelled = false;
        new Thread(() -> {
            String lastErr = Lang.tr(activity, "所有下载源均不可用", "All download sources failed");
            try {
                String safeName = sanitizeFilename(filename);
                if (!safeName.toLowerCase(java.util.Locale.ROOT).endsWith(".apk")) safeName = safeName + ".apk";
                File dir = new File(activity.getCacheDir(), "apk");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception(Lang.tr(activity, "无法创建缓存目录", "Cannot create cache folder"));
                /* 清理其他旧版本 APK / .part 缓存，避免长期占用空间 */
                File[] oldFiles = dir.listFiles();
                if (oldFiles != null) {
                    for (File of : oldFiles) {
                        String n = of.getName();
                        if (!n.equals(safeName) && !n.equals(safeName + ".part")) {
                            //noinspection ResultOfMethodCallIgnored
                            of.delete();
                        }
                    }
                }
                File partFile = new File(dir, safeName + ".part");
                File finalFile = new File(dir, safeName);
                /* 若本版本完整 APK 已在本地缓存，直接复用秒装 */
                if (finalFile.exists() && finalFile.length() > 102400 && isZipFile(finalFile)) {
                    final String cachedPath = finalFile.getAbsolutePath();
                    notifyUpdateDone(finalFile, safeName);
                    web.post(() -> web.evaluateJavascript(
                            "window.sakuraNative&&sakuraNative.onUpdateDownloaded(" + JSONObject.quote(cachedPath) + ")", null));
                    return;
                }

                JSONArray sources = new JSONArray(sourcesJson == null ? "[]" : sourcesJson);
                if (sources.length() == 0) throw new Exception(Lang.tr(activity, "没有可用的下载源", "No download sources available"));

                for (int srcIdx = 0; srcIdx < sources.length(); srcIdx++) {
                    if (updateCancelled || seq != updateDownloadSeq) return;
                    JSONObject src = sources.optJSONObject(srcIdx);
                    if (src == null) continue;
                    String srcName = src.optString("name", "");
                    String srcUrl = src.optString("url", "").trim();
                    if (!srcUrl.startsWith("http://") && !srcUrl.startsWith("https://")) continue;

                    boolean hasMoreSources = srcIdx < sources.length() - 1;
                    for (int attempt = 0; attempt < 2; attempt++) {
                        if (updateCancelled || seq != updateDownloadSeq) return;
                        HttpURLConnection conn = null;
                        InputStream in = null;
                        FileOutputStream out = null;
                        boolean switchSource = false;
                        try {
                            if (partFile.exists() && partFile.length() > 0 && !isZipFile(partFile)) {
                                //noinspection ResultOfMethodCallIgnored
                                partFile.delete();
                            }
                            long existing = partFile.exists() ? partFile.length() : 0;
                            postUpdateProgress(seq, existing, -1, 0, srcName);

                            conn = openWithRedirects(srcUrl, existing);
                            int code = conn.getResponseCode();
                            long total = -1;
                            boolean append = false;
                            if (code == HttpURLConnection.HTTP_PARTIAL) {
                                String ct = conn.getContentType();
                                if (ct != null && ct.toLowerCase(java.util.Locale.ROOT).contains("text/html")) {
                                    throw new Exception(Lang.tr(activity, "镜像返回了网页", "Mirror returned an HTML page"));
                                }
                                append = true;
                                total = parseContentRangeTotal(conn.getHeaderField("Content-Range"));
                                long cl = conn.getContentLengthLong();
                                if (total <= 0 && cl > 0) total = existing + cl;
                            } else if (code == HttpURLConnection.HTTP_OK) {
                                String ct = conn.getContentType();
                                if (ct != null && ct.toLowerCase(java.util.Locale.ROOT).contains("text/html")) {
                                    throw new Exception(Lang.tr(activity, "镜像返回了网页", "Mirror returned an HTML page"));
                                }
                                existing = 0;
                                total = conn.getContentLengthLong();
                                append = false;
                            } else if (code == 416) {
                                // Range 越界：清掉临时文件再重试一次
                                //noinspection ResultOfMethodCallIgnored
                                partFile.delete();
                                lastErr = "HTTP 416";
                                continue;
                            } else {
                                throw new Exception("HTTP " + code);
                            }

                            in = conn.getInputStream();
                            out = new FileOutputStream(partFile, append);
                            byte[] buf = new byte[32768];
                            int n;
                            long done = existing;
                            long srcBytes = 0;
                            long srcFirstByteAt = 0;
                            long winBytes = 0;
                            long winStart = System.currentTimeMillis();
                            long lastPost = 0;
                            long speedBps = 0;
                            boolean verifiedHead = append && existing >= 4;
                            byte[] headBuf = new byte[4];
                            int headLen = 0;

                            while ((n = in.read(buf)) != -1) {
                                if (n == 0) continue;
                                if (updateCancelled || seq != updateDownloadSeq) return;
                                if (!verifiedHead) {
                                    int take = Math.min(4 - headLen, n);
                                    System.arraycopy(buf, 0, headBuf, headLen, take);
                                    headLen += take;
                                    if (headLen == 4) {
                                        if (!isZipMagic(headBuf)) {
                                            out.close();
                                            out = null;
                                            //noinspection ResultOfMethodCallIgnored
                                            partFile.delete();
                                            throw new Exception(Lang.tr(activity, "安装包校验失败", "Package header check failed"));
                                        }
                                        verifiedHead = true;
                                    }
                                }
                                out.write(buf, 0, n);
                                done += n;
                                srcBytes += n;
                                winBytes += n;
                                long now = System.currentTimeMillis();
                                if (srcFirstByteAt == 0) srcFirstByteAt = now;

                                if (now - winStart >= 500) {
                                    long dt = now - winStart;
                                    speedBps = dt > 0 ? (winBytes * 1000L / dt) : 0;
                                    winBytes = 0;
                                    winStart = now;
                                }
                                if (now - lastPost >= 250) {
                                    lastPost = now;
                                    postUpdateProgress(seq, done, total, speedBps, srcName);
                                }
                                if (hasMoreSources && srcFirstByteAt > 0 && (now - srcFirstByteAt) >= 10000) {
                                    long avgSpeed = srcBytes * 1000L / Math.max(1L, now - srcFirstByteAt);
                                    if (avgSpeed < 16L * 1024L) {
                                        lastErr = Lang.tr(activity, "下载速度过慢，已切换线路", "Download too slow, switching mirror");
                                        switchSource = true;
                                        break;
                                    }
                                }
                            }
                            out.flush();
                            out.close();
                            out = null;
                            in.close();
                            in = null;
                            conn.disconnect();
                            conn = null;

                            if (switchSource) break;

                            if (total > 0 && done != total) {
                                throw new Exception(Lang.tr(activity, "文件未下完整", "Incomplete download"));
                            }
                            if (!isZipFile(partFile)) {
                                //noinspection ResultOfMethodCallIgnored
                                partFile.delete();
                                throw new Exception(Lang.tr(activity, "安装包校验失败", "Package header check failed"));
                            }
                            if (finalFile.exists()) {
                                //noinspection ResultOfMethodCallIgnored
                                finalFile.delete();
                            }
                            if (!partFile.renameTo(finalFile)) {
                                copyFile(partFile, finalFile);
                                //noinspection ResultOfMethodCallIgnored
                                partFile.delete();
                            }
                            if (updateCancelled || seq != updateDownloadSeq) return;
                            final String path = finalFile.getAbsolutePath();
                            notifyUpdateDone(finalFile, safeName);
                            web.post(() -> web.evaluateJavascript(
                                    "window.sakuraNative&&sakuraNative.onUpdateDownloaded(" + JSONObject.quote(path) + ")", null));
                            return;
                        } catch (Exception e) {
                            lastErr = (srcName.isEmpty() ? "" : srcName + ": ")
                                    + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
                        } finally {
                            try { if (out != null) out.close(); } catch (Exception ignored) { }
                            try { if (in != null) in.close(); } catch (Exception ignored) { }
                            try { if (conn != null) conn.disconnect(); } catch (Exception ignored) { }
                        }
                    }
                }
            } catch (Exception e) {
                lastErr = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            }
            if (updateCancelled || seq != updateDownloadSeq) return;
            cancelUpdateNotification();
            final String msg = lastErr;
            web.post(() -> web.evaluateJavascript(
                    "window.sakuraNative&&sakuraNative.onUpdateDownloadFailed(" + JSONObject.quote(msg) + ")", null));
        }).start();
    }

    private static final int UPDATE_NOTIF_ID = 94872;
    private static final String UPDATE_CHANNEL = "sakura_update";
    private long lastUpdateNotifMs = 0L;

    private void ensureUpdateChannel(android.app.NotificationManager nm) {
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            android.app.NotificationChannel ch = new android.app.NotificationChannel(
                    UPDATE_CHANNEL, Lang.tr(activity, "应用更新下载", "App Update Download"),
                    android.app.NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }
    }

    private void cancelUpdateNotification() {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(UPDATE_NOTIF_ID);
        } catch (Throwable ignored) { }
    }

    private void notifyUpdateProgress(long done, long total, long speedBps) {
        long now = System.currentTimeMillis();
        if (now - lastUpdateNotifMs < 900L) return;
        lastUpdateNotifMs = now;
        try {
            if (Build.VERSION.SDK_INT >= 33 &&
                    activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
            android.app.NotificationManager nm = (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            ensureUpdateChannel(nm);
            int pct = (total > 0) ? (int) Math.min(100, (done * 100L) / total) : 0;
            String txt = (total > 0 ? (pct + "%") : ((done / 1024) + " KB"))
                    + (speedBps > 0 ? (" · " + (speedBps >= 1048576 ? String.format(java.util.Locale.US, "%.1f MB/s", speedBps / 1048576.0) : ((speedBps / 1024) + " KB/s"))) : "");
            android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new android.app.Notification.Builder(activity, UPDATE_CHANNEL)
                    : new android.app.Notification.Builder(activity);
            b.setSmallIcon(R.drawable.ic_stat_sakura)
                    .setContentTitle(Lang.tr(activity, "正在下载樱花课程表更新", "Downloading Sakura update"))
                    .setContentText(txt)
                    .setOngoing(true)
                    .setOnlyAlertOnce(true)
                    .setProgress(100, pct, total <= 0);
            nm.notify(UPDATE_NOTIF_ID, b.build());
        } catch (Throwable ignored) { }
    }

    private void notifyUpdateDone(File apkFile, String safeName) {
        try {
            if (Build.VERSION.SDK_INT >= 33 &&
                    activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
            android.app.NotificationManager nm = (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            ensureUpdateChannel(nm);
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(ApkProvider.uriFor(activity, apkFile), "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            android.app.PendingIntent pi = android.app.PendingIntent.getActivity(
                    activity, UPDATE_NOTIF_ID, install,
                    android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
            android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new android.app.Notification.Builder(activity, UPDATE_CHANNEL)
                    : new android.app.Notification.Builder(activity);
            b.setSmallIcon(R.drawable.ic_stat_sakura)
                    .setContentTitle(Lang.tr(activity, "新版本已下载完成", "Update ready to install"))
                    .setContentText(Lang.tr(activity, "点击立即安装 ", "Tap to install ") + safeName)
                    .setAutoCancel(true)
                    .setOngoing(false)
                    .setContentIntent(pi);
            nm.notify(UPDATE_NOTIF_ID, b.build());
        } catch (Throwable ignored) { }
    }

    private void postUpdateProgress(int seq, long done, long total, long speedBps, String sourceName) {
        if (updateCancelled || seq != updateDownloadSeq) return;
        notifyUpdateProgress(done, total, speedBps);
        web.post(() -> web.evaluateJavascript(
                "window.sakuraNative&&sakuraNative.onUpdateProgress(" + done + "," + total + "," + speedBps + "," + JSONObject.quote(sourceName == null ? "" : sourceName) + ")",
                null));
    }

    private static HttpURLConnection openWithRedirects(String urlStr, long rangeStart) throws Exception {
        String current = urlStr;
        for (int hop = 0; hop < 6; hop++) {
            URL u = new URL(current);
            String proto = u.getProtocol();
            if (!"http".equalsIgnoreCase(proto) && !"https".equalsIgnoreCase(proto)) {
                throw new Exception("Unsupported protocol: " + proto);
            }
            HttpURLConnection conn = (HttpURLConnection) u.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", "SakuraSchedule-Android");
            conn.setRequestProperty("Accept", "*/*");
            conn.setRequestProperty("Accept-Encoding", "identity");
            if (rangeStart > 0) conn.setRequestProperty("Range", "bytes=" + rangeStart + "-");
            conn.connect();
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.trim().isEmpty()) throw new Exception("Redirect missing Location");
                current = new URL(u, loc.trim()).toString();
                continue;
            }
            return conn;
        }
        throw new Exception("Too many redirects");
    }

    private static long parseContentRangeTotal(String header) {
        return NativeLogic.parseContentRangeTotal(header);
    }

    private static boolean isZipMagic(byte[] b) {
        return NativeLogic.isZipMagic(b);
    }

    private static boolean isZipFile(File f) {
        if (f == null || !f.exists() || f.length() < 4) return false;
        java.io.FileInputStream fis = null;
        try {
            fis = new java.io.FileInputStream(f);
            byte[] b = new byte[4];
            int n = fis.read(b);
            return n == 4 && isZipMagic(b);
        } catch (Exception e) {
            return false;
        } finally {
            try { if (fis != null) fis.close(); } catch (Exception ignored) { }
        }
    }

    private static void copyFile(File src, File dst) throws Exception {
        java.io.FileInputStream in = null;
        FileOutputStream out = null;
        try {
            in = new java.io.FileInputStream(src);
            out = new FileOutputStream(dst, false);
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.flush();
        } finally {
            try { if (out != null) out.close(); } catch (Exception ignored) { }
            try { if (in != null) in.close(); } catch (Exception ignored) { }
        }
    }

    /** 用系统安装器安装已下载的 APK */
    @JavascriptInterface
    public void installApk(String path) {
        activity.runOnUiThread(() -> {
            try {
                File file = new File(path);
                if (!file.exists()) { toast(Lang.tr(activity, "安装包还没下好", "The install file is not downloaded yet")); return; }
                if (Build.VERSION.SDK_INT >= 26) {
                    if (!activity.getPackageManager().canRequestPackageInstalls()) {
                        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                        i.setData(Uri.parse("package:" + activity.getPackageName()));
                        activity.startActivity(i);
                        toast(Lang.tr(activity, "请在系统里允许「安装未知应用」，回来再点一次安装", "Allow \"Install unknown apps\" in settings, then tap install again"));
                        return;
                    }
                }
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(ApkProvider.uriFor(activity, file), "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (Exception e) {
                toast(Lang.tr(activity, "无法安装：", "Cannot install: ") + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
            }
        });
    }

    /** 通知点击 → 打开「今日」页：页面就绪就直接推给 JS，否则等页面启动后自己来取 */
    void handleOpenIntent(Intent intent) {
        if (intent == null) return;
        if (!"today".equals(intent.getStringExtra("sakura_open"))) return;
        JSONObject o = new JSONObject();
        try {
            o.put("date", safeStr(intent.getStringExtra("sakura_date")));
            o.put("session", safeStr(intent.getStringExtra("sakura_session")));
            o.put("course", safeStr(intent.getStringExtra("sakura_course")));
            o.put("alarm", safeStr(intent.getStringExtra("sakura_alarm")));
        } catch (Exception ignored) { }
        /* 消费掉标记，避免 Activity 重建时重复触发 */
        intent.removeExtra("sakura_open");
        String payload = null;
        synchronized (this) {
            pendingOpen = o.toString();
            if (pageReady) {
                payload = pendingOpen;
                pendingOpen = null;
            }
        }
        if (payload != null) {
            final String p = payload;
            web.post(() -> web.evaluateJavascript(
                    "window.sakuraNative&&sakuraNative.onOpenToday(" + JSONObject.quote(p) + ")", null));
        }
    }

    /** JS 启动完成后调用：标记页面已就绪，并取走冷启动时留下的打开请求（没有则返回空串） */
    @JavascriptInterface
    public String consumeOpenRequest() {
        String payload;
        synchronized (this) {
            pageReady = true;
            payload = pendingOpen;
            pendingOpen = null;
        }
        return payload == null ? "" : payload;
    }

    /** 处理桌面快捷方式 Intent：冷启动先缓存，温启动页面已就绪则立即派发，并消费 extra */
    void handleShortcutIntent(Intent intent) {
        if (intent == null) return;
        String sc = intent.getStringExtra("sakura_shortcut");
        if (sc == null || sc.trim().isEmpty()) return;
        intent.removeExtra("sakura_shortcut");
        final String safe = sc.replaceAll("[^a-z_]", "");
        if (safe.isEmpty()) return;
        String immediate = null;
        synchronized (this) {
            if (pageReady) {
                immediate = safe;
            } else {
                pendingShortcut = safe;
            }
        }
        if (immediate != null) {
            final String act = immediate;
            web.post(() -> web.evaluateJavascript(
                    "window.sakuraShortcut&&window.sakuraShortcut(" + JSONObject.quote(act) + ");", null));
        }
    }

    /** JS 启动后调用：取走冷启动缓存的桌面快捷方式动作 */
    @JavascriptInterface
    public String consumeShortcut() {
        String act;
        synchronized (this) {
            pageReady = true;
            act = pendingShortcut;
            pendingShortcut = null;
        }
        return act == null ? "" : act;
    }

    private static String safeStr(String s) {
        return s == null ? "" : s;
    }

    /** 文件名清洗：去掉路径分隔与非法字符，防路径穿越（filename 来自 JS，不可信）；纯逻辑在 NativeLogic 便于单测 */
    private static String sanitizeFilename(String name) {
        return NativeLogic.sanitizeFilename(name);
    }

    void onHostResume() {
        web.post(() -> web.evaluateJavascript("window.sakuraNative&&sakuraNative.onResume()", null));
    }

    /** 系统深浅色 / 配置变化：通知页面重新应用主题（Activity 声明了 uiMode 配置变化，不会重建） */
    void onConfigChanged() {
        web.post(() -> web.evaluateJavascript("window.sakuraNative&&sakuraNative.onConfigChanged()", null));
    }

    void onPermissionResult(int requestCode, int[] results) {
        boolean granted = results.length > 0;
        for (int r : results) {
            if (r != PackageManager.PERMISSION_GRANTED) granted = false;
        }
        /* 空结果 = 请求被系统取消（例如上一个授权弹窗还没完全结束就紧跟着发起下一次），
           不能当成「永久拒绝」去跳系统设置页，否则会误跳到应用信息页 */
        boolean cancelled = results.length == 0;
        if (requestCode == REQ_NOTIFICATION) {
            callback("notification", granted);
            /* 被拒且系统不会再弹授权框（拒绝过两次 / 关了通知总开关）：这里 requestPermissions
               是静默失败的，直接打开通知设置页，别让用户点了没反应 */
            if (!cancelled && !granted
                    && !activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                openNotificationSettings();
            }
        } else if (requestCode == REQ_CALENDAR) {
            callback("calendar", granted);
            if (!cancelled && !granted
                    && !activity.shouldShowRequestPermissionRationale(Manifest.permission.READ_CALENDAR)
                    && !activity.shouldShowRequestPermissionRationale(Manifest.permission.WRITE_CALENDAR)) {
                openAppDetails();
            }
        }
    }

    private void callback(String name, boolean granted) {
        web.post(() -> web.evaluateJavascript(
                "window.sakuraNative&&sakuraNative.onPermission(" + JSONObject.quote(name) + "," + granted + ")",
                null));
    }
}
