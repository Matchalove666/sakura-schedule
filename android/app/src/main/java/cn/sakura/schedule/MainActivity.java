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
            tools.addView(desktop);
            tools.addView(openExt);
            box.addView(tools, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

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
                    return true;
                }

                @Override
                @SuppressWarnings("deprecation")
                public boolean shouldOverrideUrlLoading(WebView view, String link) {
                    if (link != null && (link.startsWith("http://") || link.startsWith("https://"))) {
                        curUrl[0] = link;
                        return false;
                    }
                    return true;
                }

                @Override
                public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                    super.onPageStarted(view, url, favicon);
                    curUrl[0] = url;
                    showWeb.run();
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
                    if (request.isForMainFrame() && response != null && response.getStatusCode() >= 400) {
                        errText.setText(Lang.tr(MainActivity.this, "网站返回错误（HTTP ", "The site returned an error (HTTP ") + response.getStatusCode() + "）。");
                        showErr.run();
                    }
                }

                @Override
                public void onReceivedSslError(WebView view, final SslErrorHandler handler, android.net.http.SslError error) {
                    final boolean[] handled = { false };
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle(Lang.tr(MainActivity.this, "网站证书可能有问题", "Certificate warning"))
                            .setMessage(Lang.tr(MainActivity.this, "这个网站的证书可能未受信任（学校网站常见）。继续访问存在信息泄露风险，是否继续？", "This site's certificate may be untrusted (common for school sites). Continuing may expose your data. Continue?"))
                            .setCancelable(false)
                            .setNegativeButton(Lang.tr(MainActivity.this, "取消", "Cancel"), (d, w) -> {
                                if (!handled[0]) { handled[0] = true; handler.cancel(); }
                                errText.setText(Lang.tr(MainActivity.this, "网站证书校验失败，已停止加载。", "The certificate check failed; loading was stopped."));
                                showErr.run();
                            })
                            .setPositiveButton(Lang.tr(MainActivity.this, "继续访问", "Continue"), (d, w) -> {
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
                public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                    /* 教务系统老页面常用 window.open 开新窗口：直接在当前 WebView 里打开，避免被拦导致卡住 */
                    if (resultMsg != null && resultMsg.obj instanceof WebView.WebViewTransport) {
                        WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                        transport.setWebView(ew);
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
            /* 轮询检测页面是否已加载出课表或抓到课表接口，命中后把右上角按钮高亮变绿提示用户可一键导入 */
            probeLoop[0] = () -> {
                if (detected[0] || eduWeb != ew || eduOverlay == null) return;
                try {
                    ew.evaluateJavascript(
                        "(function(){try{" +
                        "var c=(window.top&&window.top.__sakuraCapture)||window.__sakuraCapture;" +
                        "if(c&&c.length>0)return '1';" +
                        "function hit(d){try{if(!d||!d.documentElement)return false;" +
                        "var h=d.documentElement.innerHTML||'';" +
                        "return /kbtable|kbcontent|fc-time-grid-event|fc-event/i.test(h);}catch(e){return false;}}" +
                        "if(hit(document))return '1';" +
                        "for(var i=0;i<window.frames.length;i++){try{if(hit(window.frames[i].document))return '1';}catch(e){}}" +
                        "}catch(e){}return '0';})()",
                        val -> {
                            if (detected[0] || eduWeb != ew || eduOverlay == null) return;
                            if (val != null && val.contains("1")) {
                                detected[0] = true;
                                done.setText(Lang.tr(MainActivity.this, "已检测到课表 · 点此导入", "Timetable ready · Import"));
                                try { done.setBackgroundColor(Color.parseColor("#FF2EA44F")); } catch (Throwable ignored) { }
                            } else {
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
            try {
                if (ew != null) CookieManager.getInstance().flush();
            } catch (Throwable ignored) { }
            if (needCapture && ew != null) {
                try {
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
                        "var h=hi.concat(lo).join('\\n<!--sakura-iframe-->\\n');" +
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
        if (eduProbeHandler != null) {
            try { eduProbeHandler.removeCallbacksAndMessages(null); } catch (Throwable ignored) { }
            eduProbeHandler = null;
        }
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
    private android.os.Handler eduProbeHandler = null;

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

    private void setupBars() {
        Window w = getWindow();
        w.setStatusBarColor(Color.WHITE);
        w.setNavigationBarColor(Color.WHITE);
        int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        w.getDecorView().setSystemUiVisibility(flags);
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
