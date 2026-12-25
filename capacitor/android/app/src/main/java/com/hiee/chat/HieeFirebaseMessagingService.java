package com.hiee.chat;

import android.webkit.CookieManager;
import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.json.JSONObject;

public class HieeFirebaseMessagingService extends MessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        String kind = data.get("kind");

        if ("call".equals(kind)) {
            String callerName = data.get("title");
            if (callerName == null || callerName.isEmpty()) {
                callerName = "Hiee! Call";
            }
            String callType = data.get("callType");
            String conversationId = data.get("conversationId");
            String callerId = data.get("callerId");
            CallNotificationHelper.showIncomingCallNotification(
                this,
                callerName,
                callType,
                conversationId,
                callerId
            );
            return;
        }

        if ("call_cancel".equals(kind)) {
            CallNotificationHelper.cancelCallNotification(this);
            return;
        }

        if ("message".equals(kind) || kind == null) {
            String conversationId = data.get("conversationId");
            acknowledgeMessageDelivered(conversationId);
            String title = data.get("title");
            String body = data.get("body");
            if (remoteMessage.getNotification() == null) {
                CallNotificationHelper.showMessageNotification(
                    this,
                    title,
                    body,
                    conversationId
                );
                return;
            }
        }

        super.onMessageReceived(remoteMessage);
    }

    private void acknowledgeMessageDelivered(String conversationId) {
        final String convId = conversationId != null ? conversationId.trim() : "";
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String cookies = CookieManager.getInstance()
                    .getCookie(CallNotificationHelper.APP_BASE_URL);
                if (cookies == null || cookies.isEmpty()) {
                    return;
                }
                URL url = new URL(CallNotificationHelper.APP_BASE_URL + "/api/chat/delivered");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Cookie", cookies);

                JSONObject body = new JSONObject();
                if (!convId.isEmpty()) {
                    body.put("conversationId", convId);
                }
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
                conn.getResponseCode();
            } catch (Exception ignored) {
                // Best-effort delivery acknowledgment.
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
    }
}
