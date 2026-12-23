package cn.sakura.schedule;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.lang.ref.WeakReference;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 全屏提醒页：由高优先级通知的 fullScreenIntent 拉起（锁屏 / 熄屏时点亮屏幕并直接显示）。
 * 页面提供「关闭提醒」入口：取消通知并结束页面；也可以打开课表。
 */
public class ReminderActivity extends Activity {
    private static WeakReference<ReminderActivity> CURRENT = new WeakReference<>(null);
    private int notifId = 0;
    private final android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());
    private TextView clockView = null;
    private final Runnable clockTick = new Runnable() {
        @Override
        public void run() {
            if (clockView != null) {
                clockView.setText(new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date()));
            }
            handler.postDelayed(this, 15000L);
        }
    };
    /* 60 秒无人操作自动释放常亮并关闭全屏页（保留通知栏提醒），防止放包里一直亮屏耗电 */
    private final Runnable autoTimeout = () -> {
        try { getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); } catch (Throwable ignored) { }
        if (!isFinishing()) finish();
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        CURRENT = new WeakReference<>(this);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        render(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        render(intent);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void render(Intent intent) {
        Intent it = intent == null ? new Intent() : intent;
        notifId = it.getIntExtra("notifId", 0);
        String head = it.getStringExtra("head");
        String course = it.getStringExtra("course");
        String body = it.getStringExtra("body");
        if (head == null || head.length() == 0) head = Lang.tr(this, "上课提醒", "Class reminder");
        if (course == null || course.length() == 0) course = Lang.tr(this, "上课", "Class");

        FrameLayout root = new FrameLayout(this);
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{
                Color.parseColor("#2A1622"), Color.parseColor("#4A2137"), Color.parseColor("#7A3354")
        }));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(28), dp(52), dp(28), dp(34));
        root.addView(col, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        TextView kicker = new TextView(this);
        kicker.setText(Lang.tr(this, "樱花课程表 · 全屏提醒", "Sakura Schedule · Reminder"));
        kicker.setTextColor(Color.parseColor("#FFB3D1"));
        kicker.setTextSize(12);
        kicker.setLetterSpacing(0.12f);
        kicker.setGravity(Gravity.CENTER);
        col.addView(kicker);

        TextView clock = new TextView(this);
        clock.setText(new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date()));
        clock.setTextColor(Color.WHITE);
        clock.setTextSize(68);
        clock.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        clock.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams clkLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clkLp.topMargin = dp(16);
        col.addView(clock, clkLp);
        clockView = clock;
        handler.removeCallbacks(clockTick);
        handler.removeCallbacks(autoTimeout);
        handler.postDelayed(clockTick, 15000L);
        handler.postDelayed(autoTimeout, 60000L);

        TextView headView = new TextView(this);
        headView.setText(head);
        headView.setTextColor(Color.parseColor("#FFC4DB"));
        headView.setTextSize(20);
        headView.setTypeface(Typeface.DEFAULT_BOLD);
        headView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams hLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hLp.topMargin = dp(14);
        col.addView(headView, hLp);

        TextView courseView = new TextView(this);
        courseView.setText(course);
        courseView.setTextColor(Color.WHITE);
        courseView.setTextSize(30);
        courseView.setTypeface(Typeface.DEFAULT_BOLD);
        courseView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams cLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        cLp.topMargin = dp(8);
        col.addView(courseView, cLp);

        TextView bodyView = new TextView(this);
        bodyView.setText(body == null ? "" : body);
        bodyView.setTextColor(Color.parseColor("#F4D7E3"));
        bodyView.setTextSize(15);
        bodyView.setGravity(Gravity.CENTER);
        bodyView.setLineSpacing(dp(3), 1f);
        LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bLp.topMargin = dp(10);
        col.addView(bodyView, bLp);

        /* 中间留白，把按钮压到底部 */
        col.addView(new View(this), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        TextView close = new TextView(this);
        close.setText(Lang.tr(this, "关闭提醒", "Dismiss"));
        close.setTextColor(Color.WHITE);
        close.setTextSize(17);
        close.setTypeface(Typeface.DEFAULT_BOLD);
        close.setGravity(Gravity.CENTER);
        GradientDrawable closeBg = new GradientDrawable();
        closeBg.setColor(Color.parseColor("#E15A95"));
        closeBg.setCornerRadius(dp(28));
        close.setBackground(closeBg);
        close.setClickable(true);
        close.setFocusable(true);
        close.setOnClickListener(v -> dismiss());
        LinearLayout.LayoutParams closeLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(54));
        closeLp.topMargin = dp(18);
        col.addView(close, closeLp);

        TextView snooze = new TextView(this);
        snooze.setText(Lang.tr(this, "5 分钟后再提醒", "Snooze 5 minutes"));
        snooze.setTextColor(Color.parseColor("#FFF7FA"));
        snooze.setTextSize(15);
        snooze.setGravity(Gravity.CENTER);
        GradientDrawable snoozeBg = new GradientDrawable();
        snoozeBg.setColor(Color.parseColor("#33FFFFFF"));
        snoozeBg.setCornerRadius(dp(24));
        snooze.setBackground(snoozeBg);
        snooze.setClickable(true);
        snooze.setFocusable(true);
        snooze.setOnClickListener(v -> snoozeFiveMin(it));
        LinearLayout.LayoutParams snoozeLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46));
        snoozeLp.topMargin = dp(10);
        col.addView(snooze, snoozeLp);

        TextView open = new TextView(this);
        open.setText(Lang.tr(this, "打开樱花课程表", "Open Sakura Schedule"));
        open.setTextColor(Color.parseColor("#FFE6EF"));
        open.setTextSize(14);
        open.setGravity(Gravity.CENTER);
        GradientDrawable openBg = new GradientDrawable();
        openBg.setColor(Color.parseColor("#22FFFFFF"));
        openBg.setCornerRadius(dp(24));
        openBg.setStroke(Math.max(1, dp(1)), Color.parseColor("#55FFFFFF"));
        open.setBackground(openBg);
        open.setClickable(true);
        open.setFocusable(true);
        open.setOnClickListener(v -> openApp());
        LinearLayout.LayoutParams openLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46));
        openLp.topMargin = dp(10);
        col.addView(open, openLp);

        setContentView(root);
    }

    private void cancelNotification() {
        try {
            if (notifId != 0) {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(notifId);
            }
        } catch (Throwable ignored) { }
    }

    private void dismiss() {
        cancelNotification();
        finish();
    }

    private void snoozeFiveMin(Intent it) {
        cancelNotification();
        long trigger = System.currentTimeMillis() + 5 * 60000L;
        AlarmScheduler.scheduleSnooze(
                this,
                it.getStringExtra("id"),
                trigger,
                Lang.tr(this, "稍后提醒 · 上课了", "Snoozed · Class time"),
                it.getStringExtra("course"),
                it.getStringExtra("body"),
                it.getBooleanExtra("vibrate", true),
                it.getBooleanExtra("full", true),
                it.getStringExtra("date"),
                it.getStringExtra("session"),
                it.getStringExtra("courseId")
        );
        try {
            android.widget.Toast.makeText(this,
                    Lang.tr(this, "已设为 5 分钟后再提醒", "Snoozed for 5 minutes"),
                    android.widget.Toast.LENGTH_SHORT).show();
        } catch (Throwable ignored) { }
        finish();
    }

    private void openApp() {
        cancelNotification();
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            i.putExtra("sakura_open", "today");
            startActivity(i);
        } catch (Throwable ignored) { }
        finish();
    }

    @Override
    public void onBackPressed() {
        dismiss();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(clockTick);
        handler.removeCallbacks(autoTimeout);
        if (CURRENT.get() == this) CURRENT = new WeakReference<>(null);
        super.onDestroy();
    }

    /** 通知上的「关闭提醒」按钮会广播到 ReminderReceiver，再把正在显示的全屏页一并关掉 */
    static void dismissIfShowing() {
        final ReminderActivity a = CURRENT.get();
        if (a != null && !a.isFinishing()) {
            a.runOnUiThread(() -> {
                try { a.finish(); } catch (Throwable ignored) { }
            });
        }
    }
}
