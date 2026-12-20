package cn.sakura.schedule;

import android.app.Activity;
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
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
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
        "if(t.length>300000)return;" +
        "for(var i=0;i<top.__sakuraCapture.length;i++){if(top.__sakuraCapture[i].url===u&&top.__sakuraCapture[i].body===t)return;}" +
        "top.__sakuraCapture.push({url:u,body:t});" +
        "if(top.__sakuraCapture.length>150)top.__sakuraCapture.shift();" +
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
        Notifications.ensureChannel(this);
        setupBars();

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#FFF4F1E9"));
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
                try {
                    InputStream in = getAssets().open("www" + path);
                    return new WebResourceResponse(mime(path), "UTF-8", 200, "OK", null, in);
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
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        if (savedInstanceState == null) {
            web.loadUrl("https://sakura.local/index.html");
        } else {
            web.restoreState(savedInstanceState);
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
        runOnUiThread(() -> {
            if (root == null) return;
            if (eduOverlay != null) {
                root.removeView(eduOverlay);
                eduOverlay = null;
                eduWeb = null;
            }
            eduCapture = capture;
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
            done.setOnClickListener(v -> closeEduLogin(true));
            bar.addView(done);
            box.addView(bar, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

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
            es.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(ew, true);
            ew.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    if (uri == null) return false;
                    String scheme = uri.getScheme();
                    return !("http".equals(scheme) || "https".equals(scheme));
                }

                @Override
                @SuppressWarnings("deprecation")
                public boolean shouldOverrideUrlLoading(WebView view, String link) {
                    return link == null || !(link.startsWith("http://") || link.startsWith("https://"));
                }

                @Override
                public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                    super.onPageStarted(view, url, favicon);
                    /* 尽量早注入钩子：课表数据可能在页面加载早期就请求，晚注入会漏掉 */
                    if (eduCapture) {
                        try { view.evaluateJavascript(CAPTURE_JS, null); } catch (Throwable ignored) { }
                    }
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    if (eduCapture) {
                        view.evaluateJavascript(CAPTURE_JS, null);
                    }
                }
            });
            ew.setWebChromeClient(new WebChromeClient());
            box.addView(ew, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            overlay.addView(box, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            root.addView(overlay, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            eduOverlay = overlay;
            eduWeb = ew;
            ew.loadUrl(url);
        });
    }

    void closeEduLogin(final boolean ok) {
        runOnUiThread(() -> {
            if (overlayClosing) return;
            overlayClosing = true;
            final boolean needCapture = eduCapture;
            final WebView ew = eduWeb;
            try {
                if (ew != null) CookieManager.getInstance().flush();
            } catch (Throwable ignored) { }
            if (needCapture && ew != null) {
                try {
                    /* 抓取 JSON 接口响应 + 渲染后的页面 HTML（服务大厅课表常在 iframe 里，需递归取所有同源 iframe 的 HTML） */
                    ew.evaluateJavascript(
                        "(function(){var parts=[];" +
                        "try{if(document.documentElement&&document.documentElement.outerHTML)parts.push(document.documentElement.outerHTML);}catch(e){}" +
                        "function grab(w,d){if(d>8)return;" +
                        "try{for(var i=0;i<w.frames.length;i++){try{var f=w.frames[i];var dd=f.document;" +
                        "if(dd&&dd.documentElement&&dd.documentElement.outerHTML){parts.push(dd.documentElement.outerHTML);grab(f,d+1);}" +
                        "}catch(e){}}}catch(e){}}" +
                        "try{grab(window,0);}catch(e){}" +
                        "var h=parts.join('\\n<!--sakura-iframe-->\\n');" +
                        "if(h.length>600000)h=h.slice(0,600000);" +
                        "var c=(window.top&&window.top.__sakuraCapture)?window.top.__sakuraCapture:(window.__sakuraCapture||[]);" +
                        "return {capture:c,html:h};})()",
                        value -> finishEduLogin(ok, value));
                    return;
                } catch (Throwable ignored) { }
            }
            finishEduLogin(ok, "{\"capture\":[],\"html\":\"\"}");
        });
    }

    private void finishEduLogin(final boolean ok, final String payloadJson) {
        try {
            if (eduOverlay != null && root != null) root.removeView(eduOverlay);
        } catch (Throwable ignored) { }
        eduOverlay = null;
        eduWeb = null;
        eduCapture = false;
        overlayClosing = false;
        String p = (payloadJson == null || "null".equals(payloadJson)) ? "{\"capture\":[],\"html\":\"\"}" : payloadJson;
        if (web != null) {
            web.evaluateJavascript("window.sakuraNative && window.sakuraNative.onEduLoginDone(" + ok + ", " + p + ");", null);
        }
    }
    private boolean overlayClosing = false;

    boolean isEduLoginOpen() {
        return eduOverlay != null;
    }

    private void setupBars() {
        Window w = getWindow();
        w.setStatusBarColor(Color.WHITE);
        w.setNavigationBarColor(Color.WHITE);
        int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        w.getDecorView().setSystemUiVisibility(flags);
    }

    private String mime(String path) {
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".json") || path.endsWith(".webmanifest")) return "application/json";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "text/html";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        /* 已在运行时点通知（singleTop）：直接把请求推给页面 */
        if (bridge != null) bridge.handleOpenIntent(intent);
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
