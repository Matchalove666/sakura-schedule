package cn.sakura.schedule;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 开机 / 更新 / 校时 / 时区变化 / 精确闹钟权限恢复后，把 SharedPreferences 里的未来提醒重新排上 */
public class BootReceiver extends BroadcastReceiver {

    private static final String ACTION_EXACT_ALARM_CHANGED =
            "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                || ACTION_EXACT_ALARM_CHANGED.equals(action)) {
            AlarmScheduler.sync(ctx, AlarmScheduler.saved(ctx));
        }
    }
}
