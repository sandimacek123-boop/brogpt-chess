package scream.alarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

public class ScreamService extends Service {
    private static final String STOP = "stop";
    private MediaPlayer player;
    private int oldVolume;

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (STOP.equals(i.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        startForeground(1, notification());
        if (player != null) return START_REDELIVER_INTENT;

        // Alarm usage keeps sound and vibration going in silent mode and default Do Not Disturb.
        AudioAttributes alarm = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
        getSystemService(Vibrator.class).vibrate(
                VibrationEffect.createWaveform(new long[] {0, 800, 200}, 0), alarm);

        AudioManager audio = getSystemService(AudioManager.class);
        oldVolume = audio.getStreamVolume(AudioManager.STREAM_ALARM);
        audio.setStreamVolume(AudioManager.STREAM_ALARM, audio.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
        player = MediaPlayer.create(this, R.raw.scream, alarm, audio.generateAudioSessionId());
        player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        player.setLooping(true);
        player.start();
        return START_REDELIVER_INTENT;
    }

    private Notification notification() {
        getSystemService(NotificationManager.class).createNotificationChannel(channel());
        PendingIntent stop = PendingIntent.getService(this, 0,
                new Intent(this, ScreamService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, "alarm")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("HELP! WAKE UP!")
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(open)
                .addAction(new Notification.Action.Builder(null, "STOP", stop).build())
                .build();
    }

    private static NotificationChannel channel() {
        NotificationChannel ch = new NotificationChannel("alarm", "Alarm", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null);
        return ch;
    }

    @Override
    public void onDestroy() {
        if (player == null) return;
        player.release();
        getSystemService(Vibrator.class).cancel();
        getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_ALARM, oldVolume, 0);
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }
}
