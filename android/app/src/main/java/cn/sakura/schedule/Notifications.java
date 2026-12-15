package cn.sakura.schedule;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

/** 通知渠道：高优先级，允许锁屏与悬浮横幅 */
public final class Notifications {
    static final String CHANNEL = "sakura_class";

    private Notifications() {}

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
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
}
