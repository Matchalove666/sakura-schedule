package cn.sakura.schedule;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * 樱花课程表 · Android 壳
 * 用 WebView 承载离线页面；页面通过 https://sakura.local/ 读取 assets/www，
 * 这样 localStorage 有稳定 origin，也不依赖外网。
 */
public class MainActivity extends Activity {

    private WebView web;
    private SakuraBridge bridge;
    private ValueCallback<Uri[]> fileCallback;
    private static final int REQ_FILE = 4001;
    /* 教务系统登录覆盖层（学校官方登录页，登录后回到本地页面读取课表） */
    private FrameLayout root;
    private View eduOverlay;
    private WebView eduWeb;
    private boolean eduCapture = false;

    /**
     * 服务大厅型教务（CAS/统一身份认证）的课表藏在 SPA 接口里，没有固定地址。
     * 这段脚本在登录 WebView 里注入 fetch/XHR 钩子，把页面加载中出现的 JSON 响应
     * 收集进 window.__sakuraCapture，供关闭登录页时回传给页面做课表解析。
     */
    private static final String CAPTURE_JS =
        "(function(){" +
        "var top=window.top||window;" +
        "top.__sakuraCapture=top.__sakuraCapture||[];" +
        "function rec(u,b){" +
        "try{var s=(typeof b==='string')?b:JSON.stringify(b);" +
        "if(!s)return;var t=s.trim();" +
        "if(t.charAt(0)!=='{'&&t.charAt(0)!=='[')return;" +
        "var isKb=/kcmc|KCM|YPSJDD|ypsjdd|courseName|kbList|xskcb|SKZC/i.test(t);" +
        "if(t.length>(isKb?1200000:300000))return;" +
        "var sig=String(u||'')+'#'+t.length+'#'+t.slice(0,48);" +
        "for(var i=0;i<top.__sakuraCapture.length;i++){if(top.__sakuraCapture[i].sig===sig){top.__sakuraCapture.splice(i,1);break;}}" +
        "top.__sakuraCapture.push({url:u,body:t,sig:sig,ts:Date.now()});" +
        "if(top.__sakuraCapture.length>200)top.__sakuraCapture.shift();" +
        "}catch(e){}}" +
        "function hook(w){" +
        "try{" +
        "if(!w||w.__sakuraHooked)return;" +
        "w.__sakuraHooked=true;" +
        "var of=w.fetch;" +
        "if(of){w.fetch=function(){var a=arguments[0];" +
        "var u=(typeof a==='string')?a:((a&&a.url)?a.url:'');" +
        "var p=of.apply(this,arguments);" +
        "if(p&&typeof p.then==='function'){p.then(function(r){try{if(r&&r.clone){r.clone().text().then(function(x){rec(u,x);}).catch(function(){});}}catch(e){}}).catch(function(){});}" +
        "return p;};}" +
        "if(w.XMLHttpRequest){var oo=w.XMLHttpRequest.prototype.open;" +
        "var os=w.XMLHttpRequest.prototype.send;" +
        "w.XMLHttpRequest.prototype.open=function(m,u){this.__sk=u;return oo.apply(this,arguments);};" +
        "w.XMLHttpRequest.prototype.send=function(){var s=this;this.addEventListener('load',function(){try{rec(s.__sk,s.responseText);}catch(e){}});return os.apply(this,arguments);};}" +
        "scan(w);" +
        "}catch(e){}}" +
        "function scan(w){" +
        "try{for(var i=0;i<w.frames.length;i++){try{hook(w.frames[i]);}catch(e){}}}" +
        "catch(e){}}" +
        "hook(window);" +
        "if(window.top===window&&!window.__sakuraTimer){" +
        "window.__sakuraTimer=setInterval(function(){try{scan(window);}catch(e){}},600);" +
        "}" +
        "})();";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestMaxRefreshRate();
        Notifications.ensureChannel(this);
        int startBg = setupBars();

        web = new WebView(this);
        web.setLayerType(android.view.View.LAYER_TYPE_HARDWARE, null);
        web.setBackgroundColor(startBg);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowContentAccess(false);
        s.setAllowFileAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null || !"sakura.local".equals(uri.getHost())) return null;
                String path = uri.getPath();
                if (path == null || path.length() == 0 || "/".equals(path)) path = "/index.html";
                /* 拦截目录穿越：只允许访问 assets/www 内的资源 */
                if (path.indexOf("..") >= 0 || path.indexOf('\\') >= 0 || path.indexOf('\0') >= 0) {
                    return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null,
                            new ByteArrayInputStream("Forbidden".getBytes()));
                }
                try {
                    InputStream in = getAssets().open("www" + path);
                    String m = mime(path);
                    /* 只有文本类资源才声明 UTF-8；图片/字体/PDF 等二进制资源不设编码，避免被当文本解码 */
                    boolean textual = m.startsWith("text/") || "image/svg+xml".equals(m)
                            || "application/json".equals(m) || "application/manifest+json".equals(m);
                    return new WebResourceResponse(m, textual ? "UTF-8" : null, 200, "OK", null, in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
                            new ByteArrayInputStream("Not found".getBytes()));
                }
            }

            /** 本地资源留在 WebView 内；外部 http/https 交给系统浏览器，其余 scheme 一律拦截 */
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                if ("sakura.local".equals(uri.getHost())) return false;
                String scheme = uri.getScheme();
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    try {
                        view.getContext().startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                return true;
            }
        });

        bridge = new SakuraBridge(this, web);
        web.addJavascriptInterface(bridge, "AndroidSakura");
        /* 点通知冷启动：先把「打开今日页」的请求存到桥里，页面启动后会来取 */
        bridge.handleOpenIntent(getIntent());
        dispatchShortcut(getIntent());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    String[] accepts = params != null ? params.getAcceptTypes() : null;
                    boolean imageOnly = false;
                    if (accepts != null && accepts.length > 0) {
                        boolean hasAny = false;
                        boolean allImg = true;
                        for (String a : accepts) {
                            if (a == null) continue;
                            String t = a.trim().toLowerCase(java.util.Locale.ROOT);
                            if (t.isEmpty()) continue;
                            hasAny = true;
                            if (!t.startsWith("image/") && !t.equals(".png") && !t.equals(".jpg")
                                    && !t.equals(".jpeg") && !t.equals(".webp") && !t.equals(".gif")) {
                                allImg = false;
                                break;
                            }
                        }
                        imageOnly = hasAny && allImg;
                    }
                    Intent intent = new Intent(imageOnly ? Intent.ACTION_GET_CONTENT : Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(imageOnly ? "image/*" : "*/*");
                    if (params != null && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    }
                    try {
                        startActivityForResult(intent, REQ_FILE);
                    } catch (Exception fallbackEx) {
                        Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                        fallback.addCategory(Intent.CATEGORY_OPENABLE);
                        fallback.setType(imageOnly ? "image/*" : "*/*");
                        startActivityForResult(fallback, REQ_FILE);
                    }
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        root = new FrameLayout(this);
        root.setBackgroundColor(startBg);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl("https://sakura.local/index.html");
        }
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    /**
     * 打开内嵌的教务系统登录页（覆盖在本地页面之上）。
     * 账号、验证码、统一身份认证都在学校自己的页面里完成；学校系统的 Cookie 留在 WebView 的
     * CookieManager 里，随后原生 eduRequest 会复用它去读课表，App 不接触也不保存密码。
     */
    void showEduLoginTab(final String url, final boolean capture) {
        showEduLoginTab(url, capture, null);
    }

    void showEduLoginTab(final String url, final boolean capture, final String adapterScript) {
        final boolean hasAdapter = adapterScript != null && adapterScript.trim().length() > 40;
        final boolean[] adapterRunning = { false };
        final java.util.concurrent.atomic.AtomicReferenceArray<String> sgBuf =
                new java.util.concurrent.atomic.AtomicReferenceArray<>(4); /* 0:courses, 1:timeSlots, 2:config, 3:combo */
        runOnUiThread(() -> {
            if (root == null) return;
            cleanupEduOverlay();
            eduCapture = capture;
            pendingShiguang = null;
            eduUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
            FrameLayout overlay = new FrameLayout(this);
            overlay.setBackgroundColor(Color.WHITE);
            LinearLayout box = new LinearLayout(this);
            box.setOrientation(LinearLayout.VERTICAL);
            LinearLayout bar = new LinearLayout(this);
            bar.setOrientation(LinearLayout.HORIZONTAL);
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.setBackgroundColor(Color.parseColor("#FFF7F2F5"));
            int pad = dp(10);
            bar.setPadding(pad, dp(6), pad, dp(6));
            TextView title = new TextView(this);
            title.setText(Lang.tr(this, "教务系统登录", "Timetable login"));
            title.setTextSize(16);
            title.setTextColor(Color.parseColor("#FF3A2530"));
            title.setSingleLine(true);
            bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            TextView cancel = new TextView(this);
            cancel.setText(Lang.tr(this, "取消", "Cancel"));
            cancel.setPadding(dp(10), dp(8), dp(10), dp(8));
            cancel.setTextColor(Color.parseColor("#FF7B5563"));
            cancel.setOnClickListener(v -> closeEduLogin(false));
            bar.addView(cancel);
            TextView done = new TextView(this);
            done.setText(Lang.tr(this, "完成登录，读取课表", "Logged in · Read"));
            done.setPadding(dp(12), dp(8), dp(12), dp(8));
            done.setTextColor(Color.WHITE);
            try { done.setBackgroundColor(Color.parseColor("#FFE15A95")); } catch (Throwable ignored) { }
            final boolean[] detected = { false };
            final Runnable[] probeLoop = new Runnable[1];
            final android.os.Handler probeHandler = new android.os.Handler(android.os.Looper.getMainLooper());
            eduProbeHandler = probeHandler;
            box.addView(bar, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            /* 第二行工具条：桌面版切换 + 用系统浏览器打开（针对老教务系统 / 证书异常的兜底） */
            LinearLayout tools = new LinearLayout(this);
            tools.setOrientation(LinearLayout.HORIZONTAL);
            tools.setGravity(Gravity.CENTER_VERTICAL);
            tools.setBackgroundColor(Color.parseColor("#FFFBF4F7"));
            tools.setPadding(pad, dp(2), pad, dp(4));

            /* 网页容器：WebView + 错误页（加载失败 / 证书异常时显示，不再一直白屏） */
            FrameLayout webWrap = new FrameLayout(this);
            final String[] curUrl = { url };
            /* 教务系统老页面（正方/强智）常只认电脑浏览器：默认电脑版 UA，必要时可切回手机版 */
            final boolean[] desktopMode = { true };
            final String DESKTOP_UA =
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

            WebView ew = new WebView(this);
            WebSettings es = ew.getSettings();
            es.setJavaScriptEnabled(true);
            es.setDomStorageEnabled(true);
            es.setDatabaseEnabled(true);
            es.setAllowContentAccess(false);
            es.setAllowFileAccess(false);
            es.setSupportZoom(true);
            es.setBuiltInZoomControls(true);
            es.setDisplayZoomControls(false);
            es.setLoadWithOverviewMode(true);
            es.setUseWideViewPort(true);
            es.setJavaScriptCanOpenWindowsAutomatically(true);
            es.setSupportMultipleWindows(true);
            es.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            if (desktopMode[0]) es.setUserAgentString(DESKTOP_UA);
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(ew, true);

            /* 开源社区教务脚本兼容层（ShiGuangSchedule/shiguang_warehouse, MIT）：仅在本次教务页存活，失败自动兜底 */
            if (hasAdapter) {
                ew.addJavascriptInterface(new Object() {
                    @android.webkit.JavascriptInterface
                    public void showToast(final String msg) {
                        runOnUiThread(() -> {
                            try {
                                android.widget.Toast.makeText(MainActivity.this, msg == null ? "" : msg, android.widget.Toast.LENGTH_SHORT).show();
                            } catch (Throwable ignored) { }
                        });
                    }
                    @android.webkit.JavascriptInterface
                    public void showAlert(final String cbId, final String titleText, final String content, final String confirmText) {
                        runOnUiThread(() -> {
                            try {
                                new android.app.AlertDialog.Builder(MainActivity.this)
                                        .setTitle(titleText == null || titleText.isEmpty() ? Lang.tr(MainActivity.this, "提示", "Notice") : titleText)
                                        .setMessage(content == null ? "" : content)
                                        .setPositiveButton(confirmText == null || confirmText.isEmpty() ? Lang.tr(MainActivity.this, "确定", "OK") : confirmText,
                                                (d, w) -> resolveSgCallback(ew, cbId, "true"))
                                        .setNegativeButton(Lang.tr(MainActivity.this, "取消", "Cancel"),
                                                (d, w) -> resolveSgCallback(ew, cbId, "false"))
                                        .setOnCancelListener(d -> resolveSgCallback(ew, cbId, "false"))
                                        .show();
                            } catch (Throwable e) {
                                resolveSgCallback(ew, cbId, "false");
                            }
                        });
                    }
                    @android.webkit.JavascriptInterface
                    public void showPrompt(final String cbId, final String titleText, final String tip, final String defaultVal) {
                        runOnUiThread(() -> {
                            try {
                                final android.widget.EditText et = new android.widget.EditText(MainActivity.this);
                                et.setText(defaultVal == null ? "" : defaultVal);
                                new android.app.AlertDialog.Builder(MainActivity.this)
                                        .setTitle(titleText == null ? "" : titleText)
                                        .setMessage(tip == null ? "" : tip)
                                        .setView(et)
                                        .setPositiveButton(Lang.tr(MainActivity.this, "确定", "OK"),
                                                (d, w) -> resolveSgCallback(ew, cbId, org.json.JSONObject.quote(String.valueOf(et.getText()))))
                                        .setNegativeButton(Lang.tr(MainActivity.this, "取消", "Cancel"),
                                                (d, w) -> resolveSgCallback(ew, cbId, "null"))
                                        .setOnCancelListener(d -> resolveSgCallback(ew, cbId, "null"))
                                        .show();
                            } catch (Throwable e) {
                                resolveSgCallback(ew, cbId, "null");
                            }
                        });
                    }
                    @android.webkit.JavascriptInterface
                    public void showSingleSelection(final String cbId, final String titleText, final String itemsJson, final int defIdx) {
                        runOnUiThread(() -> {
                            try {
                                org.json.JSONArray arr = new org.json.JSONArray(itemsJson == null ? "[]" : itemsJson);
                                final CharSequence[] items = new CharSequence[arr.length()];
                                for (int i = 0; i < arr.length(); i++) items[i] = arr.optString(i, "");
                                final int[] picked = { Math.max(0, Math.min(arr.length() - 1, defIdx)) };
                                new android.app.AlertDialog.Builder(MainActivity.this)
                                        .setTitle(titleText == null || titleText.isEmpty() ? Lang.tr(MainActivity.this, "请选择", "Select") : titleText)
                                        .setSingleChoiceItems(items, picked[0], (d, which) -> picked[0] = which)
                                        .setPositiveButton(Lang.tr(MainActivity.this, "确定", "OK"),
                                                (d, w) -> resolveSgCallback(ew, cbId, String.valueOf(picked[0])))
                                        .setNegativeButton(Lang.tr(MainActivity.this, "取消", "Cancel"),
                                                (d, w) -> resolveSgCallback(ew, cbId, "null"))
                                        .setOnCancelListener(d -> resolveSgCallback(ew, cbId, "null"))
                                        .show();
                            } catch (Throwable e) {
                                resolveSgCallback(ew, cbId, "null");
                            }
                        });
                    }
                    @android.webkit.JavascriptInterface
                    public void saveImportedCourses(final String json) { sgBuf.set(0, json); }
                    @android.webkit.JavascriptInterface
                    public void savePresetTimeSlots(final String json) { sgBuf.set(1, json); }
                    @android.webkit.JavascriptInterface
                    public void saveCourseConfig(final String json) { sgBuf.set(2, json); }
                    @android.webkit.JavascriptInterface
                    public void saveComboSchedule(final String json) { sgBuf.set(3, json); }
                    @android.webkit.JavascriptInterface
                    public void notifyTaskCompletion() {
                        runOnUiThread(() -> {
                            try {
                                org.json.JSONObject sg = new org.json.JSONObject();
                                if (sgBuf.get(0) != null) sg.put("courses", sgBuf.get(0));
                                if (sgBuf.get(1) != null) sg.put("timeSlots", sgBuf.get(1));
                                if (sgBuf.get(2) != null) sg.put("config", sgBuf.get(2));
                                if (sgBuf.get(3) != null) sg.put("combo", sgBuf.get(3));
                                pendingShiguang = sg;
                            } catch (Throwable ignored) { }
                            /* 走统一的 closeEduLogin(true)，同时带回 capture/html/visualGrid 以支持双引擎合并补缺 */
                            closeEduLogin(true);
                        });
                    }
                    @android.webkit.JavascriptInterface
                    public void notifyFailed(final String reason) {
                        runOnUiThread(() -> closeEduLogin(true));
                    }
                }, "SakuraSgHost");
            }

            done.setOnClickListener(v -> {
                if (hasAdapter && !adapterRunning[0]) {
                    adapterRunning[0] = true;
                    done.setText(Lang.tr(this, "改用通用抓取", "Fallback parse"));
                    final String shim =
                            "(function(){" +
                            "var cbs={},seq=0;" +
                            "window.__sakuraSgResolve=function(id,val){var f=cbs[id];delete cbs[id];if(f)f(val);};" +
                            "function mkP(fn){return new Promise(function(res){var id='sg'+(++seq);cbs[id]=res;try{fn(id);}catch(e){delete cbs[id];res(null);}});}" +
                            "var b={" +
                            "showToast:function(m){try{SakuraSgHost.showToast(String(m||''));}catch(e){}}," +
                            "notifyTaskCompletion:function(){try{SakuraSgHost.notifyTaskCompletion();}catch(e){}}" +
                            "};" +
                            "var bp={" +
                            "showAlert:function(t,c,ok){return mkP(function(id){SakuraSgHost.showAlert(id,String(t||''),String(c||''),String(ok||''));});}," +
                            "showPrompt:function(t,tip,def){return mkP(function(id){SakuraSgHost.showPrompt(id,String(t||''),String(tip||''),String(def||''));});}," +
                            "showSingleSelection:function(t,items,def){var s=typeof items==='string'?items:JSON.stringify(items||[]);return mkP(function(id){SakuraSgHost.showSingleSelection(id,String(t||''),s,Number(def)||0);});}," +
                            "saveImportedCourses:function(j){try{SakuraSgHost.saveImportedCourses(typeof j==='string'?j:JSON.stringify(j));}catch(e){}return Promise.resolve(true);}," +
                            "savePresetTimeSlots:function(j){try{SakuraSgHost.savePresetTimeSlots(typeof j==='string'?j:JSON.stringify(j));}catch(e){}return Promise.resolve(true);}," +
                            "saveCourseConfig:function(j){try{SakuraSgHost.saveCourseConfig(typeof j==='string'?j:JSON.stringify(j));}catch(e){}return Promise.resolve(true);}," +
                            "saveComboSchedule:function(j){try{SakuraSgHost.saveComboSchedule(typeof j==='string'?j:JSON.stringify(j));}catch(e){}return Promise.resolve(true);}" +
                            "};" +
                            "window.shiguangBridge=b;window.AndroidBridge=b;" +
                            "window.shiguangBridgePromise=bp;window.AndroidBridgePromise=bp;" +
                            "window.addEventListener('unhandledrejection',function(ev){try{SakuraSgHost.notifyFailed(String(ev&&ev.reason||''));}catch(e){}},{once:true});" +
                            "})();";
                    final String wrapped = shim + "\ntry{\n" + adapterScript + "\n}catch(__sgErr){try{SakuraSgHost.notifyFailed(String(__sgErr));}catch(e){}}";
                    ew.evaluateJavascript(wrapped, null);
                } else {
                    closeEduLogin(true);
                }
            });
            bar.addView(done);

            /* 错误页 */
            LinearLayout err = new LinearLayout(this);
            err.setOrientation(LinearLayout.VERTICAL);
            err.setGravity(Gravity.CENTER);
            err.setPadding(dp(28), dp(20), dp(28), dp(20));
            err.setBackgroundColor(Color.WHITE);
            TextView errText = new TextView(this);
            errText.setTextColor(Color.parseColor("#FF3A2530"));
            errText.setTextSize(15);
            errText.setGravity(Gravity.CENTER);
            errText.setLineSpacing(dp(4), 1f);
            err.addView(errText, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            TextView retry = new TextView(this);
            retry.setText(Lang.tr(this, "重新加载", "Reload"));
            retry.setTextColor(Color.WHITE);
            retry.setTextSize(15);
            retry.setGravity(Gravity.CENTER);
            retry.setPadding(dp(18), dp(11), dp(18), dp(11));
            try { retry.setBackgroundColor(Color.parseColor("#FFE15A95")); } catch (Throwable ignored) { }
            LinearLayout.LayoutParams rLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rLp.topMargin = dp(22);
            err.addView(retry, rLp);
            TextView errOpen = new TextView(this);
            errOpen.setText(Lang.tr(this, "用浏览器打开", "Open in browser"));
            errOpen.setTextColor(Color.parseColor("#FF7B5563"));
            errOpen.setTextSize(13);
            errOpen.setGravity(Gravity.CENTER);
            errOpen.setPadding(dp(14), dp(8), dp(14), dp(8));
            LinearLayout.LayoutParams eoLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            eoLp.topMargin = dp(6);
            err.addView(errOpen, eoLp);
            err.setVisibility(View.GONE);

            final Runnable showErr = () -> {
                err.setVisibility(View.VISIBLE);
                ew.setVisibility(View.GONE);
            };
            final Runnable showWeb = () -> {
                err.setVisibility(View.GONE);
                ew.setVisibility(View.VISIBLE);
            };
            final Runnable retryLoad = () -> {
                showWeb.run();
                String u = curUrl[0];
                if (u == null || u.length() == 0) u = url;
                ew.loadUrl(u);
            };
            retry.setOnClickListener(v -> retryLoad.run());
            errOpen.setOnClickListener(v -> openExternalUrl(curUrl[0]));

            TextView desktop = new TextView(this);
            desktop.setText(desktopMode[0]
                    ? Lang.tr(this, "手机版", "Mobile")
                    : Lang.tr(this, "电脑版", "Desktop"));
            desktop.setTextColor(Color.parseColor("#FF7B5563"));
            desktop.setTextSize(13);
            desktop.setPadding(dp(12), dp(8), dp(12), dp(8));
            desktop.setOnClickListener(v -> {
                desktopMode[0] = !desktopMode[0];
                es.setUserAgentString(desktopMode[0] ? DESKTOP_UA : null);
                eduUserAgent = es.getUserAgentString();
                desktop.setText(desktopMode[0]
                        ? Lang.tr(this, "手机版", "Mobile")
                        : Lang.tr(this, "电脑版", "Desktop"));
                retryLoad.run();
            });
            TextView openExt = new TextView(this);
            openExt.setText(Lang.tr(this, "用浏览器打开", "Open in browser"));
            openExt.setTextColor(Color.parseColor("#FF7B5563"));
            openExt.setTextSize(13);
            openExt.setPadding(dp(12), dp(8), dp(12), dp(8));
            openExt.setOnClickListener(v -> openExternalUrl(curUrl[0]));
            TextView clearCache = new TextView(this);
            clearCache.setText(Lang.tr(this, "清缓存重登", "Reset"));
            clearCache.setTextColor(Color.parseColor("#FF7B5563"));
            clearCache.setTextSize(13);
            clearCache.setPadding(dp(10), dp(8), dp(10), dp(8));
            clearCache.setOnClickListener(v -> {
                try {
                    CookieManager.getInstance().removeAllCookies(null);
                    CookieManager.getInstance().flush();
                    ew.clearCache(true);
                    ew.clearHistory();
                    ew.evaluateJavascript("try{(window.top||window).__sakuraCapture=[];}catch(e){}", null);
                } catch (Throwable ignored) { }
                curUrl[0] = url;
                retryLoad.run();
            });
            TextView manualPick = new TextView(this);
            manualPick.setText(Lang.tr(this, "手动点选", "Pick area"));
            manualPick.setTextColor(Color.parseColor("#FFE15A95"));
            manualPick.setTextSize(13);
            manualPick.setPadding(dp(10), dp(8), dp(10), dp(8));
            manualPick.setOnClickListener(v -> {
                String pickerJs =
                    "(function(){var top=window.top||window;top.__sakuraPicking=true;" +
                    "function bind(w){try{if(!w||!w.document||w.__sakuraPickBound)return;w.__sakuraPickBound=true;" +
                    "w.document.addEventListener('click',function(ev){if(!top.__sakuraPicking)return;" +
                    "ev.preventDefault();ev.stopPropagation();" +
                    "var el=ev.target;while(el&&el.parentElement&&el.tagName!=='TABLE'&&el.innerText&&el.innerText.length<40){el=el.parentElement;}" +
                    "if(el){el.style.outline='3px solid #E15A95';top.__sakuraManualHtml=el.outerHTML||'';top.__sakuraPicking=false;}" +
                    "},true);for(var i=0;i<w.frames.length;i++)bind(w.frames[i]);}catch(e){}}" +
                    "bind(window);})();";
                try { ew.evaluateJavascript(pickerJs, null); } catch (Throwable ignored) { }
                try {
                    android.widget.Toast.makeText(MainActivity.this,
                            Lang.tr(MainActivity.this, "请点一下页面中的课表区域，再点右上角导入", "Tap the timetable area on the page, then tap Import"),
                            android.widget.Toast.LENGTH_LONG).show();
                } catch (Throwable ignored) { }
            });
            tools.addView(desktop);
            tools.addView(clearCache);
            tools.addView(manualPick);
            tools.addView(openExt);
            TextView capBadge = new TextView(this);
            capBadge.setText(Lang.tr(this, "已抓 0 条", "0 captured"));
            capBadge.setTextColor(Color.parseColor("#FF7B5563"));
            capBadge.setTextSize(11);
            capBadge.setPadding(dp(8), dp(2), dp(8), dp(2));
            tools.addView(capBadge, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            box.addView(tools, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            /* 动态步骤引导条：按当前 URL 提示「登录 → 进入课表页 → 点右上角完成」 */
            final TextView eduStepHint = new TextView(this);
            eduStepHint.setText(Lang.tr(this, "第 1 步：输入学号密码登录学校账号", "Step 1: Sign in to your campus account"));
            eduStepHint.setTextColor(Color.parseColor("#FF5A3E4C"));
            eduStepHint.setTextSize(11);
            eduStepHint.setBackgroundColor(Color.parseColor("#FFF8EFF3"));
            eduStepHint.setPadding(pad, dp(4), pad, dp(4));
            box.addView(eduStepHint, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            final Runnable[] capTicker = new Runnable[1];
            capTicker[0] = () -> {
                if (eduOverlay == null || eduWeb != ew) return;
                String u = String.valueOf(eduWeb.getUrl() == null ? "" : eduWeb.getUrl()).toLowerCase(java.util.Locale.ROOT);
                if (u.contains("login") || u.contains("cas") || u.contains("authserver")) {
                    eduStepHint.setText(Lang.tr(MainActivity.this, "第 1 步：输入学号密码登录学校账号", "Step 1: Sign in to your campus account"));
                } else if (u.contains("wdkb") || u.contains("kcb") || u.contains("schedule") || u.contains("timetable") || u.contains("kb")) {
                    eduStepHint.setText(Lang.tr(MainActivity.this, "第 3 步：确认课表加载出来后，点右上角「完成登录，读取课表」", "Step 3: Once your timetable loads, tap Finish above"));
                } else if (!u.isEmpty()) {
                    eduStepHint.setText(Lang.tr(MainActivity.this, "第 2 步：登录成功后，请点进「我的课表」页面", "Step 2: Open your timetable page after signing in"));
                }
                eduWeb.evaluateJavascript("(window.__sakuraCapture&&window.__sakuraCapture.length)||0", val -> {
                    try {
                        int n = Integer.parseInt(String.valueOf(val).replace("\"", "").trim());
                        capBadge.setText(Lang.tr(MainActivity.this, "已抓 " + n + " 条", n + " captured"));
                        if (n > 0) capBadge.setTextColor(Color.parseColor("#FF15803D"));
                    } catch (Throwable ignored) { }
                });
                probeHandler.postDelayed(capTicker[0], 1500);
            };
            probeHandler.postDelayed(capTicker[0], 1500);

            /* 顶部实时加载进度条 */
            final android.widget.ProgressBar progressBar = new android.widget.ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            progressBar.setMax(100);
            progressBar.setProgress(0);
            progressBar.setVisibility(View.GONE);
            box.addView(progressBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));

            /* 慢加载提示条（超过 11 秒仍在低进度时提示检查校园网/VPN + 切 HTTP/HTTPS） */
            final LinearLayout slowBar = new LinearLayout(this);
            slowBar.setOrientation(LinearLayout.HORIZONTAL);
            slowBar.setGravity(Gravity.CENTER_VERTICAL);
            slowBar.setBackgroundColor(Color.parseColor("#FFFFF3CD"));
            slowBar.setPadding(pad, dp(6), pad, dp(6));
            TextView slowTxt = new TextView(this);
            slowTxt.setText(Lang.tr(this, "加载较慢，请确认已连校园网/VPN", "Slow loading — check campus Wi-Fi/VPN"));
            slowTxt.setTextColor(Color.parseColor("#FF7A5200"));
            slowTxt.setTextSize(12);
            slowBar.addView(slowTxt, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            TextView flipProto = new TextView(this);
            flipProto.setText(Lang.tr(this, "切 HTTP/HTTPS", "Flip HTTP(S)"));
            flipProto.setTextColor(Color.parseColor("#FFB45309"));
            flipProto.setTextSize(12);
            flipProto.setPadding(dp(8), dp(4), dp(8), dp(4));
            flipProto.setOnClickListener(v -> {
                String u = curUrl[0] == null ? url : curUrl[0];
                if (u.startsWith("https://")) u = "http://" + u.substring(8);
                else if (u.startsWith("http://")) u = "https://" + u.substring(7);
                curUrl[0] = u;
                slowBar.setVisibility(View.GONE);
                ew.loadUrl(u);
            });
            slowBar.addView(flipProto);
            slowBar.setVisibility(View.GONE);
            box.addView(slowBar, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            /* 微信扫码登录防呆提示条（内嵌 WebView 会话与微信隔离，扫码无法回传登录态） */
            final boolean[] qrDismissed = { false };
            final LinearLayout qrBar = new LinearLayout(this);
            qrBar.setOrientation(LinearLayout.HORIZONTAL);
            qrBar.setGravity(Gravity.CENTER_VERTICAL);
            qrBar.setBackgroundColor(Color.parseColor("#FFFFF3CD"));
            qrBar.setPadding(pad, dp(7), pad, dp(7));
            TextView qrTxt = new TextView(this);
            qrTxt.setText(Lang.tr(this,
                    "微信扫码登录无法在内嵌窗口生效，请改用账号密码登录",
                    "WeChat QR login cannot work in this window — please use password login"));
            qrTxt.setTextColor(Color.parseColor("#FF7A5200"));
            qrTxt.setTextSize(12);
            qrBar.addView(qrTxt, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            TextView qrClose = new TextView(this);
            qrClose.setText("✕");
            qrClose.setTextColor(Color.parseColor("#FF7A5200"));
            qrClose.setTextSize(14);
            qrClose.setPadding(dp(10), dp(2), dp(4), dp(2));
            qrClose.setOnClickListener(v -> {
                qrDismissed[0] = true;
                qrBar.setVisibility(View.GONE);
            });
            qrBar.addView(qrClose);
            qrBar.setVisibility(View.GONE);
            box.addView(qrBar, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            final java.util.HashSet<String> allowedSslHosts = new java.util.HashSet<>();
            final int[] lastProgress = { 0 };
            final Runnable slowTimer = () -> {
                if (eduWeb == ew && lastProgress[0] < 65 && err.getVisibility() != View.VISIBLE) {
                    slowBar.setVisibility(View.VISIBLE);
                }
            };

            ew.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    if (uri == null) return false;
                    String scheme = uri.getScheme();
                    if ("http".equals(scheme) || "https".equals(scheme)) {
                        curUrl[0] = uri.toString();
                        return false;
                    }
                    if ("weixin".equals(scheme) || "wxwork".equals(scheme) || "dingtalk".equals(scheme) || "alipays".equals(scheme)) {
                        openExternalUrl(uri.toString());
                        return true;
                    }
                    return true;
                }

                @Override
                @SuppressWarnings("deprecation")
                public boolean shouldOverrideUrlLoading(WebView view, String link) {
                    if (link != null && (link.startsWith("http://") || link.startsWith("https://"))) {
                        curUrl[0] = link;
                        return false;
                    }
                    if (link != null && (link.startsWith("weixin://") || link.startsWith("wxwork://") || link.startsWith("dingtalk://") || link.startsWith("alipays://"))) {
                        openExternalUrl(link);
                        return true;
                    }
                    return true;
                }

                @Override
                public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                    super.onPageStarted(view, url, favicon);
                    curUrl[0] = url;
                    showWeb.run();
                    slowBar.setVisibility(View.GONE);
                    lastProgress[0] = 5;
                    progressBar.setProgress(5);
                    progressBar.setVisibility(View.VISIBLE);
                    probeHandler.removeCallbacks(slowTimer);
                    probeHandler.postDelayed(slowTimer, 11000);
                    /* 尽量早注入钩子：课表数据可能在页面加载早期就请求，晚注入会漏掉 */
                    if (eduCapture) {
                        try { view.evaluateJavascript(CAPTURE_JS, null); } catch (Throwable ignored) { }
                    }
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    curUrl[0] = url;
                    showWeb.run();
                    lastProgress[0] = 100;
                    progressBar.setVisibility(View.GONE);
                    slowBar.setVisibility(View.GONE);
                    probeHandler.removeCallbacks(slowTimer);
                    if (eduCapture) {
                        view.evaluateJavascript(CAPTURE_JS, null);
                    }
                    if (!detected[0] && probeLoop[0] != null) {
                        probeHandler.postDelayed(probeLoop[0], 350);
                    }
                }

                @Override
                @SuppressWarnings("deprecation")
                public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                    errText.setText(Lang.tr(MainActivity.this, "网站加载失败，可能是网络或网站自身问题。", "The site failed to load — check the network or the site itself.") + "\n" + description);
                    showErr.run();
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    if (request.isForMainFrame()) {
                        errText.setText(Lang.tr(MainActivity.this, "网站加载失败，可能是网络或网站自身问题。", "The site failed to load — check the network or the site itself.") + "\n" + (error != null ? error.getDescription() : ""));
                        showErr.run();
                    }
                }

                @Override
                public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                    if (request.isForMainFrame() && response != null) {
                        int st = response.getStatusCode();
                        /* 401/403 常由统一身份认证页面触发 JS 重定向，不强行覆盖错误页 */
                        if (st >= 400 && st != 401 && st != 403) {
                            errText.setText(Lang.tr(MainActivity.this, "网站返回错误（HTTP ", "The site returned an error (HTTP ") + st + "）。");
                            showErr.run();
                        }
                    }
                }

                @Override
                public void onReceivedSslError(WebView view, final SslErrorHandler handler, android.net.http.SslError error) {
                    if (isFinishing() || isDestroyed() || eduWeb != ew) {
                        handler.cancel();
                        return;
                    }
                    String errUrl = error != null ? error.getUrl() : curUrl[0];
                    String host = "";
                    try {
                        if (errUrl != null) host = Uri.parse(errUrl).getHost();
                    } catch (Throwable ignored) { }
                    if (host != null && !host.isEmpty() && allowedSslHosts.contains(host)) {
                        handler.proceed();
                        return;
                    }
                    boolean isMainHost = true;
                    try {
                        String curHost = curUrl[0] != null ? Uri.parse(curUrl[0]).getHost() : "";
                        if (host != null && !host.isEmpty() && curHost != null && !curHost.isEmpty()) {
                            isMainHost = host.equalsIgnoreCase(curHost);
                        }
                    } catch (Throwable ignored) { }
                    final boolean mainFrameSsl = isMainHost;
                    final String fHost = host == null ? "" : host;
                    final boolean[] handled = { false };
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle(Lang.tr(MainActivity.this, "网站证书可能有问题", "Certificate warning"))
                            .setMessage(Lang.tr(MainActivity.this, "这个网站的证书可能未受信任（学校网站常见）。继续访问存在信息泄露风险，是否继续？", "This site's certificate may be untrusted (common for school sites). Continuing may expose your data. Continue?"))
                            .setCancelable(false)
                            .setNegativeButton(Lang.tr(MainActivity.this, "取消", "Cancel"), (d, w) -> {
                                if (!handled[0]) { handled[0] = true; handler.cancel(); }
                                if (mainFrameSsl) {
                                    errText.setText(Lang.tr(MainActivity.this, "网站证书校验失败，已停止加载。", "The certificate check failed; loading was stopped."));
                                    showErr.run();
                                }
                            })
                            .setPositiveButton(Lang.tr(MainActivity.this, "继续访问", "Continue"), (d, w) -> {
                                if (!fHost.isEmpty()) allowedSslHosts.add(fHost);
                                if (!handled[0]) { handled[0] = true; handler.proceed(); }
                                showWeb.run();
                            })
                            .setOnCancelListener(d -> {
                                if (!handled[0]) { handled[0] = true; handler.cancel(); }
                            })
                            .show();
                }
            });

            ew.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onProgressChanged(WebView view, int newProgress) {
                    lastProgress[0] = newProgress;
                    progressBar.setProgress(newProgress);
                    progressBar.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
                    if (newProgress >= 65) slowBar.setVisibility(View.GONE);
                }

                @Override
                public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                    /* 用临时隐藏 WebView 接住 window.open 目标地址再交主 WebView 加载，延迟 destroy 防崩溃与泄漏 */
                    if (resultMsg != null && resultMsg.obj instanceof WebView.WebViewTransport) {
                        final WebView tmp = new WebView(MainActivity.this);
                        final boolean[] destroyed = { false };
                        final Runnable destroyTmp = () -> {
                            if (destroyed[0]) return;
                            destroyed[0] = true;
                            try { tmp.stopLoading(); tmp.destroy(); } catch (Throwable ignored) { }
                        };
                        probeHandler.postDelayed(destroyTmp, 15000);
                        tmp.setWebViewClient(new WebViewClient() {
                            @Override
                            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                                Uri u = req != null ? req.getUrl() : null;
                                if (u != null && ("http".equals(u.getScheme()) || "https".equals(u.getScheme()))) {
                                    if (eduWeb == ew) ew.loadUrl(u.toString());
                                }
                                v.post(destroyTmp);
                                return true;
                            }
                            @Override
                            @SuppressWarnings("deprecation")
                            public boolean shouldOverrideUrlLoading(WebView v, String link) {
                                if (link != null && (link.startsWith("http://") || link.startsWith("https://"))) {
                                    if (eduWeb == ew) ew.loadUrl(link);
                                }
                                v.post(destroyTmp);
                                return true;
                            }
                        });
                        WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                        transport.setWebView(tmp);
                        resultMsg.sendToTarget();
                    }
                    return true;
                }
            });

            webWrap.addView(ew, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            webWrap.addView(err, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            box.addView(webWrap, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            overlay.addView(box, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            root.addView(overlay, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            eduOverlay = overlay;
            eduWeb = ew;
            /* 轮询检测页面是否已加载出课表或抓到课表接口，命中后把右上角按钮高亮变绿提示用户可一键导入；
               同时检测是否出现微信扫码 / 二维码登录区，命中后在顶部弹出可关闭的防呆提示条 */
            probeLoop[0] = () -> {
                if (detected[0] || eduWeb != ew || eduOverlay == null) return;
                try {
                    ew.evaluateJavascript(
                        "(function(){var t='0',q='0';try{" +
                        "var cap=(window.top&&window.top.__sakuraCapture)||window.__sakuraCapture;" +
                        "if(cap&&cap.length>0){var kw=/kcmc|courseName|coursename|skjs|skdd|cdmc|classroom|timetable|scheduleText|kbtable|kbcontent|课程名|任课教师|上课地点|课表|节次/i;" +
                        "for(var i=0;i<cap.length;i++){try{if(cap[i]&&kw.test(cap[i].body||'')){t='1';break;}}catch(e){}}}" +
                        "function ok(d){try{if(!d||!d.documentElement)return false;" +
                        "if(d.querySelector&&d.querySelector('input[type=password]'))return false;" +
                        "var h=d.documentElement.innerHTML||'';" +
                        "return /kbtable|kbcontent|fc-time-grid-event|fc-event/i.test(h);}catch(e){return false;}}" +
                        "if(t==='0'&&ok(document))t='1';" +
                        "if(t==='0'){for(var i=0;i<window.frames.length;i++){try{if(ok(window.frames[i].document)){t='1';break;}}catch(e){}}}" +
                        "if(t==='0'){function hasQr(d){try{if(!d||!d.body)return false;" +
                        "var vis=function(el){if(!el||!el.getBoundingClientRect)return false;var r=el.getBoundingClientRect();return r.width>16&&r.height>16;};" +
                        "var ifs=d.querySelectorAll?d.querySelectorAll('iframe[src*=\"open.weixin.qq.com\"],iframe[src*=\"qrconnect\"],iframe[src*=\"qrcode\"]'):[];" +
                        "for(var j=0;j<ifs.length;j++){if(vis(ifs[j]))return true;}" +
                        "var els=d.querySelectorAll?d.querySelectorAll('img[src*=\"qr\" i],img[alt*=\"扫码\"],img[alt*=\"二维码\"],canvas[id*=\"qr\" i],div[id*=\"qr\" i],div[class*=\"qr-login\" i],div[class*=\"qrlogin\" i],div[class*=\"qrcode\" i]'):[];" +
                        "for(var k=0;k<els.length;k++){if(vis(els[k]))return true;}" +
                        "var tx=(d.body.innerText||'');" +
                        "if(/(微信扫码|微信安全登录|扫码安全登录|请使用微信扫一扫|扫描二维码登录)/.test(tx))return true;" +
                        "return false;}catch(e){return false;}}" +
                        "if(hasQr(document))q='1';" +
                        "else{for(var i=0;i<window.frames.length;i++){try{if(hasQr(window.frames[i].document)){q='1';break;}}catch(e){}}}}" +
                        "}catch(e){}return t+'|'+q;})()",
                        val -> {
                            if (detected[0] || eduWeb != ew || eduOverlay == null) return;
                            String s = val == null ? "" : val.replace("\"", "");
                            if (s.startsWith("1")) {
                                detected[0] = true;
                                qrBar.setVisibility(View.GONE);
                                done.setText(Lang.tr(MainActivity.this, "已检测到课表 · 点此导入", "Timetable ready · Import"));
                                try { done.setBackgroundColor(Color.parseColor("#FF2EA44F")); } catch (Throwable ignored) { }
                            } else {
                                if (!qrDismissed[0] && s.endsWith("|1")) {
                                    qrBar.setVisibility(View.VISIBLE);
                                }
                                probeHandler.postDelayed(probeLoop[0], 1200);
                            }
                        });
                } catch (Throwable ignored) { }
            };
            probeHandler.postDelayed(probeLoop[0], 1500);
            ew.loadUrl(url);
        });
    }


    void closeEduLogin(final boolean ok) {
        runOnUiThread(() -> {
            if (overlayClosing) return;
            overlayClosing = true;
            final boolean needCapture = eduCapture;
            final WebView ew = eduWeb;
            final org.json.JSONObject sgObj = pendingShiguang;
            pendingShiguang = null;
            final boolean[] finished = { false };
            final Runnable[] timeoutGuard = new Runnable[1];
            final java.util.function.Consumer<String> doneOnce = payload -> {
                if (finished[0]) return;
                finished[0] = true;
                if (eduProbeHandler != null && timeoutGuard[0] != null) {
                    eduProbeHandler.removeCallbacks(timeoutGuard[0]);
                }
                String merged = payload;
                if (sgObj != null) {
                    try {
                        org.json.JSONObject obj = (payload != null && payload.trim().startsWith("{"))
                                ? new org.json.JSONObject(payload)
                                : new org.json.JSONObject();
                        if (!obj.has("capture")) obj.put("capture", new org.json.JSONArray());
                        if (!obj.has("html")) obj.put("html", "");
                        obj.put("shiguang", sgObj);
                        merged = obj.toString();
                    } catch (Throwable ignored) { }
                }
                finishEduLogin(ok, merged);
            };
            try {
                if (ew != null) CookieManager.getInstance().flush();
            } catch (Throwable ignored) { }
            if (needCapture && ew != null) {
                try {
                    timeoutGuard[0] = () -> doneOnce.accept("{\"capture\":[],\"html\":\"\"}");
                    if (eduProbeHandler != null) eduProbeHandler.postDelayed(timeoutGuard[0], 3500);
                    /* 抓取 JSON 接口响应 + 渲染后的页面 HTML（服务大厅课表常在 iframe 里，需递归取所有同源 iframe 的 HTML；
                       拼接前剥离 script/style/svg 并把含课表特征的 frame 排前面，避免超过 600KB 时被截断） */
                    ew.evaluateJavascript(
                        "(function(){var hi=[],lo=[];" +
                        "function slim(s){return String(s||'').replace(/<(script|style|svg)\\b[^>]*>[\\s\\S]*?<\\/\\1>/gi,'');}" +
                        "function pushDoc(dd){try{if(!dd||!dd.documentElement||!dd.documentElement.outerHTML)return;" +
                        "var s=slim(dd.documentElement.outerHTML);" +
                        "if(/kbtable|kbcontent|fc-event|fc-time-grid-event|星期一|周一/i.test(s))hi.push(s);else lo.push(s);}catch(e){}}" +
                        "pushDoc(document);" +
                        "function grab(w,d){if(d>8)return;" +
                        "try{for(var i=0;i<w.frames.length;i++){try{var f=w.frames[i];pushDoc(f.document);grab(f,d+1);" +
                        "}catch(e){}}}catch(e){}}" +
                        "try{grab(window,0);}catch(e){}" +
                        "var man=(window.top&&window.top.__sakuraManualHtml)||window.__sakuraManualHtml||'';" +
                        "if(man)hi.unshift(slim(man));" +
                        "var h=hi.concat(lo).join('\\n<!--sakura-iframe-->\\n');" +
                        "if(h.length>600000)h=h.slice(0,600000);" +
                        "var vg=[];" +
                        "function grabVisual(doc){try{if(!doc||!doc.querySelectorAll)return;" +
                        "var dRe=/^(?:星期|周|禮拜|礼拜)?([一二三四五六日天])$/;" +
                        "var dMap={'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'日':7,'天':7};" +
                        "var cols=[],rows=[];" +
                        "var all=doc.querySelectorAll('th,td,div,span,li');" +
                        "for(var i=0;i<all.length&&i<1200;i++){var el=all[i];if(el.children.length>2)continue;" +
                        "var tx=(el.innerText||'').trim();if(!tx||tx.length>12)continue;" +
                        "var r=el.getBoundingClientRect();if(r.width<18||r.height<12)continue;" +
                        "var dm=tx.match(dRe);if(dm&&cols.length<7){cols.push({day:dMap[dm[1]],cx:r.left+r.width/2,x1:r.left,x2:r.right,y:r.bottom});continue;}" +
                        "var pm=tx.match(/^第?(\\d{1,2})节?$/);if(pm&&Number(pm[1])<=16&&r.left<140){rows.push({sec:Number(pm[1]),y1:r.top,y2:r.bottom,cy:r.top+r.height/2});}}" +
                        "if(cols.length>=5&&rows.length>=4){" +
                        "var cards=doc.querySelectorAll('[class*=\"course\"],[class*=\"kb\"],[class*=\"event\"],[class*=\"schedule\"]');" +
                        "for(var j=0;j<cards.length&&j<200;j++){var ce=cards[j];var ct=(ce.innerText||'').trim();" +
                        "if(!ct||ct.length<3||ct.length>300)continue;var cr=ce.getBoundingClientRect();" +
                        "if(cr.width<20||cr.height<18)continue;" +
                        "var bestC=null,bd=1e9;for(var k=0;k<cols.length;k++){var dd=Math.abs((cr.left+cr.width/2)-cols[k].cx);if(dd<bd){bd=dd;bestC=cols[k];}}" +
                        "if(!bestC||bd>120)continue;" +
                        "var sMin=99,eMax=0;for(var k=0;k<rows.length;k++){if(rows[k].cy>=cr.top-8&&rows[k].cy<=cr.bottom+8){if(rows[k].sec<sMin)sMin=rows[k].sec;if(rows[k].sec>eMax)eMax=rows[k].sec;}}" +
                        "if(sMin<=eMax)vg.push({day:bestC.day,start:sMin,end:eMax,text:ct});}}}catch(e){}}" +
                        "grabVisual(document);try{for(var fi=0;fi<window.frames.length;fi++)grabVisual(window.frames[fi].document);}catch(e){}" +
                        "var c=(window.top&&window.top.__sakuraCapture)?window.top.__sakuraCapture:(window.__sakuraCapture||[]);" +
                        "return {capture:c,html:h,visualGrid:vg};})()",
                        value -> doneOnce.accept(value));
                    return;
                } catch (Throwable ignored) { }
            }
            doneOnce.accept("{\"capture\":[],\"html\":\"\"}");
        });
    }

    private void cleanupEduOverlay() {
        if (eduProbeHandler != null) {
            try { eduProbeHandler.removeCallbacksAndMessages(null); } catch (Throwable ignored) { }
            eduProbeHandler = null;
        }
        try {
            if (eduOverlay != null && root != null) root.removeView(eduOverlay);
        } catch (Throwable ignored) { }
        eduOverlay = null;
        WebView ew = eduWeb;
        eduWeb = null;
        if (ew != null) {
            try { ew.stopLoading(); } catch (Throwable ignored) { }
            try { ew.removeJavascriptInterface("SakuraSgHost"); } catch (Throwable ignored) { }
            try { ew.loadUrl("about:blank"); } catch (Throwable ignored) { }
            try { ew.destroy(); } catch (Throwable ignored) { }
        }
        eduCapture = false;
        overlayClosing = false;
        pendingShiguang = null;
    }

    private void finishEduLogin(final boolean ok, final String payloadJson) {
        cleanupEduOverlay();
        String p = (payloadJson == null || "null".equals(payloadJson)) ? "{\"capture\":[],\"html\":\"\"}" : payloadJson;
        if (web != null) {
            web.evaluateJavascript("window.sakuraNative && window.sakuraNative.onEduLoginDone(" + ok + ", " + p + ");", null);
        }
    }
    private boolean overlayClosing = false;
    private android.os.Handler eduProbeHandler = null;
    private org.json.JSONObject pendingShiguang = null;
    private volatile String eduUserAgent =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

    String getEduUserAgent() {
        return eduUserAgent;
    }

    private void resolveSgCallback(final WebView ew, final String cbId, final String jsLiteral) {
        if (ew == null || cbId == null) return;
        try {
            ew.evaluateJavascript("window.__sakuraSgResolve && window.__sakuraSgResolve(" +
                    org.json.JSONObject.quote(cbId) + ", " + jsLiteral + ");", null);
        } catch (Throwable ignored) { }
    }

    boolean isEduLoginOpen() {
        return eduOverlay != null;
    }

    /** 教务登录页兜底：把当前网址交给系统浏览器打开（内嵌浏览器打不开时可用） */
    private void openExternalUrl(String url) {
        if (url == null || url.length() == 0) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception ignored) {
            try {
                android.widget.Toast.makeText(this,
                        Lang.tr(this, "没有可用的浏览器", "No browser available"), android.widget.Toast.LENGTH_SHORT).show();
            } catch (Throwable ignored2) { }
        }
    }

    private void requestMaxRefreshRate() {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            android.view.Display display = getWindowManager().getDefaultDisplay();
            if (display == null) return;
            android.view.Display.Mode cur = display.getMode();
            android.view.Display.Mode best = cur;
            for (android.view.Display.Mode m : display.getSupportedModes()) {
                if (m.getPhysicalWidth() == cur.getPhysicalWidth()
                        && m.getPhysicalHeight() == cur.getPhysicalHeight()
                        && m.getRefreshRate() > best.getRefreshRate()) {
                    best = m;
                }
            }
            if (best != null && best.getModeId() != cur.getModeId()) {
                android.view.WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.preferredDisplayModeId = best.getModeId();
                getWindow().setAttributes(lp);
            }
        } catch (Throwable ignored) { }
    }

    private int setupBars() {
        android.content.SharedPreferences prefs = getSharedPreferences("sakura_prefs", MODE_PRIVATE);
        String savedBg = prefs.getString("last_bar_bg", "#FFFEF1F5");
        boolean lightIcons = prefs.getBoolean("last_light_icons", true);
        int bgColor;
        try { bgColor = Color.parseColor(savedBg); } catch (Exception e) { bgColor = Color.parseColor("#FFFEF1F5"); }
        Window w = getWindow();
        w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(bgColor));
        w.setStatusBarColor(bgColor);
        w.setNavigationBarColor(bgColor);
        int flags = lightIcons ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : 0;
        if (Build.VERSION.SDK_INT >= 26 && lightIcons) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        w.getDecorView().setSystemUiVisibility(flags);
        return bgColor;
    }

    private String mime(String path) {
        String p = path.toLowerCase(java.util.Locale.ROOT);
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".gif")) return "image/gif";
        if (p.endsWith(".bmp")) return "image/bmp";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".otf")) return "font/otf";
        if (p.endsWith(".pdf")) return "application/pdf";
        return "application/octet-stream";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        /* 已在运行时点通知（singleTop）：直接把请求推给页面 */
        if (bridge != null) bridge.handleOpenIntent(intent);
        dispatchShortcut(intent);
    }

    private void dispatchShortcut(Intent intent) {
        if (intent == null || bridge == null) return;
        bridge.handleShortcutIntent(intent);
    }

    @Override
    protected void onDestroy() {
        cleanupEduOverlay();
        super.onDestroy();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (web != null) web.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (bridge != null) bridge.onHostResume();
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (bridge != null) bridge.onConfigChanged();
    }

    private void finishByBack() {
        super.onBackPressed();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (isEduLoginOpen()) {
            if (eduWeb != null && eduWeb.canGoBack()) eduWeb.goBack();
            else closeEduLogin(false);
            return;
        }
        if (web == null) { finishByBack(); return; }
        /* 先问网页层：关弹层 / 退设置二级页 / 回周视图都算已处理；只有它回 exit 才真正退出 */
        web.evaluateJavascript("(window.SakuraUI&&SakuraUI.androidBack)?SakuraUI.androidBack():'exit'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String value) {
                if (value == null || !value.contains("handled")) finishByBack();
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (bridge != null) bridge.onPermissionResult(requestCode, grantResults);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            if (fileCallback == null) return;
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    result = new Uri[n];
                    for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }
}
