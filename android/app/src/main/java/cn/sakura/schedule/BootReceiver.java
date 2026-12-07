package cn.sakura.schedule;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 开机 / 更新后，把 SharedPreferences 里的未来提醒重新排上 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) ||
                Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            AlarmScheduler.sync(ctx, AlarmScheduler.saved(ctx));
        }
    }
}
