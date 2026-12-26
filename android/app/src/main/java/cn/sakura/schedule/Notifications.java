package cn.sakura.schedule;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

/** 通知渠道：高优先级，允许锁屏与悬浮横幅；提供带震动与静音震动两个渠道以适配 Android 8+ */
public final class Notifications {
    static final String CHANNEL = "sakura_class";
    static final String CHANNEL_NO_VIB = "sakura_class_novib";

    private Notifications() {}

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL,
                    Lang.tr(ctx, "上课提醒", "Class reminders"), NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription(Lang.tr(ctx,
                    "到点提醒你上课；可以在系统设置里改成静音",
                    "Reminds you when class starts; change it in system settings"));
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 220, 120, 220});
            ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            ch.setShowBadge(true);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CHANNEL_NO_VIB) == null) {
            NotificationChannel chQuiet = new NotificationChannel(CHANNEL_NO_VIB,
                    Lang.tr(ctx, "上课提醒（不震动）", "Class reminders (no vibration)"), NotificationManager.IMPORTANCE_HIGH);
            chQuiet.setDescription(Lang.tr(ctx,
                    "关闭通知震动时使用的静音震动提醒渠道",
                    "Used when notification vibration is disabled"));
            chQuiet.enableVibration(false);
            chQuiet.setVibrationPattern(null);
            chQuiet.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            chQuiet.setShowBadge(true);
            nm.createNotificationChannel(chQuiet);
        }
    }
}
