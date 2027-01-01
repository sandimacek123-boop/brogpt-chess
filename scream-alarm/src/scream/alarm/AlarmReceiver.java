package scream.alarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.ZonedDateTime;

public class AlarmReceiver extends BroadcastReceiver {
    private static final String RING = "scream.alarm.RING";

    @Override
    public void onReceive(Context c, Intent i) {
        schedule(c);
        if (RING.equals(i.getAction())) c.startForegroundService(new Intent(c, ScreamService.class));
    }

    static void schedule(Context c) {
        PendingIntent ring = PendingIntent.getBroadcast(c, 0,
                new Intent(c, AlarmReceiver.class).setAction(RING), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open = PendingIntent.getActivity(c, 0,
                new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        long at = NextAlarm.after(ZonedDateTime.now()).toInstant().toEpochMilli();
        c.getSystemService(AlarmManager.class).setAlarmClock(new AlarmManager.AlarmClockInfo(at, open), ring);
    }
}
