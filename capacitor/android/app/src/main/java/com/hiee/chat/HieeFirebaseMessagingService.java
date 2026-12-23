package com.hiee.chat;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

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

        super.onMessageReceived(remoteMessage);
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
    }
}
