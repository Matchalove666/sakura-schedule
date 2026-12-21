package cn.sakura.schedule;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.os.Build;

/** 到点弹通知（高优先级渠道，会以横幅出现在锁屏/其他应用之上） */
public class ReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (Build.VERSION.SDK_INT >= 33 &&
                ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        Notifications.ensureChannel(ctx);

        String course = intent.getStringExtra("course");
        String body = intent.getStringExtra("body");
        int lead = intent.getIntExtra("lead", 0);
        String head = intent.getStringExtra("head");
        if (head == null || head.length() == 0) {
            head = lead > 0
                    ? (Lang.isEn(ctx) ? "In " + lead + " min" : "还有 " + lead + " 分钟上课")
                    : Lang.tr(ctx, "上课了", "Class time");
        }
        boolean vibrate = intent.getBooleanExtra("vibrate", true);
        boolean persistent = intent.getBooleanExtra("persistent", false);
        long end = intent.getLongExtra("end", 0);
        String line = (course == null ? Lang.tr(ctx, "上课", "Class") : course) +
                (body == null || body.length() == 0 ? "" : " · " + body);

        String alarmId = intent.getStringExtra("id");
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        /* 点通知直达「今日」页，并告诉页面是哪天、哪节课（「详情」按钮共用同一个 PendingIntent） */
        open.putExtra("sakura_open", "today");
        open.putExtra("sakura_date", safe(intent.getStringExtra("date")));
        open.putExtra("sakura_session", safe(intent.getStringExtra("session")));
        open.putExtra("sakura_course", safe(intent.getStringExtra("courseId")));
        open.putExtra("sakura_alarm", safe(alarmId));
        /* 每条通知用各自的 requestCode：否则 FLAG_UPDATE_CURRENT 会把旧通知的 extras 覆盖成最新一条 */
        int reqCode = alarmId == null || alarmId.length() == 0 ? 0 : alarmId.hashCode();
        PendingIntent pi = PendingIntent.getActivity(ctx, reqCode, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = new Notification.Builder(ctx, Notifications.CHANNEL);
        } else {
            b = new Notification.Builder(ctx);
        }

        b.setSmallIcon(R.drawable.ic_stat_sakura)
                .setContentTitle(head)
                .setContentText(line)
                .setStyle(new Notification.BigTextStyle().bigText(
                        (course == null ? Lang.tr(ctx, "上课", "Class") : course) + "\n" + (body == null ? "" : body)))
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true)
                .setAutoCancel(!persistent)
                .setOngoing(persistent)
                .setCategory(Notification.CATEGORY_ALARM)
                .setPriority(Notification.PRIORITY_MAX)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(pi);

        /* 常驻提醒：到下课时间自动消失 */
        if (persistent && end > System.currentTimeMillis() && Build.VERSION.SDK_INT >= 26) {
            b.setTimeoutAfter(end - System.currentTimeMillis());
        }

        /* 注意：不再携带 vivo 原子通知（notification.superx.*）extras。
         * 该能力需要应用上架 vivo 商店并通过原子通知白名单准入，本应用未接入；
         * 之前硬塞 superx 字段（缺 infos / scene 未注册）在部分 OriginOS 版本上会被系统当成
         * 原子通知处理而不回落成普通通知，导致「测试通知能弹、上课提醒却看不到」。
         * 这里保持与「发送测试通知」完全一致的标准通知路径，最稳妥。 */

        /* 「详情」按钮：点击直接打开本应用（与点击通知本体一致） */
        if (Build.VERSION.SDK_INT >= 23) {
            b.addAction(new Notification.Action.Builder(
                    Icon.createWithResource(ctx, R.drawable.ic_stat_sakura), Lang.tr(ctx, "详情", "Details"), pi).build());
        } else {
            b.addAction(R.drawable.ic_stat_sakura, "详情", pi);
        }

        if (Build.VERSION.SDK_INT < 26) {
            b.setDefaults(vibrate ? Notification.DEFAULT_ALL : Notification.DEFAULT_SOUND);
            if (!vibrate) b.setVibrate(new long[]{0});
        } else if (!vibrate) {
            b.setVibrate(new long[]{0});
        }

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), b.build());
    }

    private static String safe(String s) {
        return s == null ? "" : s;
    }
}
