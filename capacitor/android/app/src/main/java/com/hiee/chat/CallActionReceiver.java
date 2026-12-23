package com.hiee.chat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.webkit.CookieManager;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class CallActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        if (!CallNotificationHelper.ACTION_DECLINE_CALL.equals(intent.getAction())) {
            return;
        }

        String callerId = intent.getStringExtra(CallNotificationHelper.EXTRA_CALLER_ID);
        CallNotificationHelper.markCallHandled(callerId);
        CallNotificationHelper.cancelCallNotification(context);
        context.stopService(new Intent(context, CallForegroundService.class));

        if (callerId == null || callerId.trim().isEmpty()) {
            return;
        }

        final PendingResult pendingResult = goAsync();
        final String peerId = callerId.trim();
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String cookies = CookieManager.getInstance()
                    .getCookie(CallNotificationHelper.APP_BASE_URL);
                URL url = new URL(CallNotificationHelper.APP_BASE_URL + "/api/chat/calls/notify");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("DELETE");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                if (cookies != null && !cookies.isEmpty()) {
                    conn.setRequestProperty("Cookie", cookies);
                }
                JSONObject body = new JSONObject();
                body.put("peerId", peerId);
                body.put("action", "decline");
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
                conn.getResponseCode();
            } catch (Exception ignored) {
                // Best-effort remote decline notification.
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                pendingResult.finish();
            }
        }).start();
    }
}
