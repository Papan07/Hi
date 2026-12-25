package com.hiee.chat;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;

final class CallNotificationHelper {
    static final String CALL_CHANNEL_ID = "hiee_calls";
    static final String MSG_CHANNEL_ID = "hiee_messages";
    static final int CALL_NOTIFICATION_ID = 7001;
    static final int MSG_NOTIFICATION_ID = 7002;
    static final String ACTION_ANSWER_CALL = "com.hiee.chat.ACTION_ANSWER_CALL";
    static final String ACTION_DECLINE_CALL = "com.hiee.chat.ACTION_DECLINE_CALL";
    static final String EXTRA_CALL_ACTION = "callAction";
    static final String EXTRA_CALLER_ID = "callerId";
    static final String EXTRA_CONVERSATION_ID = "conversationId";
    static final String EXTRA_CALL_TYPE = "callType";
    static final String APP_BASE_URL = "https://hi-delta-blond.vercel.app";
    static volatile boolean isAppForeground = false;
    private static volatile String lastHandledCallerId = null;
    private static volatile long lastHandledAtMs = 0L;

    private CallNotificationHelper() {}

    static void markCallHandled(String callerId) {
        lastHandledCallerId = (callerId != null && !callerId.trim().isEmpty()) ? callerId.trim() : "";
        lastHandledAtMs = System.currentTimeMillis();
    }

    static boolean shouldSuppressCallNotification(String callerId) {
        if (isAppForeground) {
            return true;
        }
        long elapsed = System.currentTimeMillis() - lastHandledAtMs;
        if (elapsed >= 0 && elapsed < 10_000L) {
            String safeCaller = callerId != null ? callerId.trim() : "";
            if (safeCaller.isEmpty() || safeCaller.equals(lastHandledCallerId) || "".equals(lastHandledCallerId)) {
                return true;
            }
        }
        return false;
    }

    static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = ctx.getSystemService(NotificationManager.class);
        if (manager == null) return;

        AudioAttributes ringAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        NotificationChannel callChannel = new NotificationChannel(
            CALL_CHANNEL_ID,
            "Incoming Calls",
            NotificationManager.IMPORTANCE_HIGH
        );
        callChannel.setDescription("Incoming voice and video calls on Hiee!");
        callChannel.enableVibration(true);
        callChannel.setVibrationPattern(new long[]{0, 350, 200, 350});
        callChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        callChannel.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
            ringAttrs
        );
        manager.createNotificationChannel(callChannel);

        NotificationChannel msgChannel = new NotificationChannel(
            MSG_CHANNEL_ID,
            "Messages",
            NotificationManager.IMPORTANCE_HIGH
        );
        msgChannel.setDescription("New message notifications on Hiee!");
        msgChannel.enableVibration(true);
        msgChannel.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        );
        manager.createNotificationChannel(msgChannel);
    }

    static boolean hasNotificationPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    static PendingIntent createOpenAppIntent(Context ctx) {
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, 7000, intent, flags);
    }

    static void showIncomingCallNotification(
        Context ctx,
        String callerName,
        String callType,
        String conversationId,
        String callerId
    ) {
        if (shouldSuppressCallNotification(callerId)) return;
        if (!hasNotificationPermission(ctx)) return;
        ensureChannels(ctx);

        String displayCaller =
            (callerName != null && !callerName.trim().isEmpty())
                ? callerName.trim()
                : "Hiee! Call";
        String safeCallType = "video".equals(callType) ? "video" : "audio";
        String callLabel =
            "video".equals(safeCallType) ? "Incoming video call" : "Incoming voice call";

        int immutableFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            immutableFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra(EXTRA_CALL_ACTION, "show");
        openIntent.putExtra(EXTRA_CALLER_ID, callerId != null ? callerId : "");
        openIntent.putExtra(EXTRA_CONVERSATION_ID, conversationId != null ? conversationId : "");
        openIntent.putExtra(EXTRA_CALL_TYPE, safeCallType);
        PendingIntent fullScreenPi = PendingIntent.getActivity(ctx, 7100, openIntent, immutableFlags);

        Intent answerIntent = new Intent(ctx, MainActivity.class);
        answerIntent.setAction(ACTION_ANSWER_CALL);
        answerIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        answerIntent.putExtra(EXTRA_CALL_ACTION, "accept");
        answerIntent.putExtra(EXTRA_CALLER_ID, callerId != null ? callerId : "");
        answerIntent.putExtra(EXTRA_CONVERSATION_ID, conversationId != null ? conversationId : "");
        answerIntent.putExtra(EXTRA_CALL_TYPE, safeCallType);
        PendingIntent answerPi = PendingIntent.getActivity(ctx, 7101, answerIntent, immutableFlags);

        Intent declineIntent = new Intent(ctx, CallActionReceiver.class);
        declineIntent.setAction(ACTION_DECLINE_CALL);
        declineIntent.putExtra(EXTRA_CALLER_ID, callerId != null ? callerId : "");
        declineIntent.putExtra(EXTRA_CONVERSATION_ID, conversationId != null ? conversationId : "");
        PendingIntent declinePi = PendingIntent.getBroadcast(ctx, 7102, declineIntent, immutableFlags);

        Person callerPerson = new Person.Builder()
            .setName(displayCaller)
            .setImportant(true)
            .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CALL_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(displayCaller)
            .setContentText(callLabel)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(true)
            .setContentIntent(fullScreenPi)
            .setFullScreenIntent(fullScreenPi, true)
            .setStyle(
                NotificationCompat.CallStyle.forIncomingCall(
                    callerPerson,
                    declinePi,
                    answerPi
                )
            );

        Notification notification = builder.build();
        notification.flags |= Notification.FLAG_INSISTENT;
        NotificationManagerCompat.from(ctx).notify(CALL_NOTIFICATION_ID, notification);
    }

    static void cancelCallNotification(Context ctx) {
        NotificationManagerCompat.from(ctx).cancel(CALL_NOTIFICATION_ID);
    }

    static void showMessageNotification(
        Context ctx,
        String title,
        String body,
        String conversationId
    ) {
        if (isAppForeground) return;
        if (!hasNotificationPermission(ctx)) return;
        ensureChannels(ctx);

        String displayTitle =
            (title != null && !title.trim().isEmpty()) ? title.trim() : "Hiee!";
        String displayBody =
            (body != null && !body.trim().isEmpty()) ? body.trim() : "New message";
        String tag =
            (conversationId != null && !conversationId.trim().isEmpty())
                ? "hiee-msg-" + conversationId.trim()
                : "hiee-msg-chat";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, MSG_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(displayTitle)
            .setContentText(displayBody)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(createOpenAppIntent(ctx));

        NotificationManagerCompat.from(ctx).notify(tag, MSG_NOTIFICATION_ID, builder.build());
    }
}
