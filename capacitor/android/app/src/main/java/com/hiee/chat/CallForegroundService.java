package com.hiee.chat;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

public class CallForegroundService extends Service {
    public static final String EXTRA_PEER_NAME = "peer_name";
    public static final String EXTRA_CALL_TYPE = "call_type";
    public static final String ACTION_END_CALL = "com.hiee.chat.ACTION_END_ACTIVE_CALL";
    private static final String CHANNEL_ID = "hiee_ongoing_call_v2";
    private static final int NOTIFICATION_ID = 7003;

    private PowerManager.WakeLock wakeLock;
    private long callStartedAtMs = 0L;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_END_CALL.equals(intent.getAction())) {
            MainActivity.notifyEndActiveCallFromService();
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (callStartedAtMs == 0L) {
            callStartedAtMs = System.currentTimeMillis();
        }

        String peerName = intent != null ? intent.getStringExtra(EXTRA_PEER_NAME) : null;
        String callType = intent != null ? intent.getStringExtra(EXTRA_CALL_TYPE) : null;
        String title = (peerName != null && !peerName.isEmpty()) ? peerName : "Hiee! Call";
        String body = "video".equals(callType)
            ? "Ongoing video call · Tap to return"
            : "Ongoing voice call · Tap to return";

        ensureChannel();
        Notification notification = buildNotification(title, body);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            boolean hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
            if (!hasMic) {
                stopSelf();
                return START_NOT_STICKY;
            }
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        acquireWakeLock();
        return START_STICKY;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Ongoing Calls",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Keeps active voice and video calls running in the background");
        channel.setShowBadge(false);
        channel.setSound(null, null);
        channel.enableVibration(false);
        manager.createNotificationChannel(channel);
    }

    private Notification buildNotification(String title, String body) {
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setAction("com.hiee.chat.ACTION_OPEN_ACTIVE_CALL");
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra(CallNotificationHelper.EXTRA_CALL_ACTION, "open_call");
        PendingIntent contentIntent = PendingIntent.getActivity(this, 7004, openIntent, piFlags);

        Intent endIntent = new Intent(this, CallForegroundService.class);
        endIntent.setAction(ACTION_END_CALL);
        PendingIntent endCallPi = PendingIntent.getService(this, 7005, endIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setUsesChronometer(true)
            .setShowWhen(true)
            .setWhen(callStartedAtMs)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(contentIntent)
            .addAction(0, "Hang up", endCallPi)
            .build();
    }

    private void acquireWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HieeChat::OngoingCall");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(4 * 60 * 60 * 1000L);
        }
    }

    @Override
    public void onDestroy() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
        wakeLock = null;
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
