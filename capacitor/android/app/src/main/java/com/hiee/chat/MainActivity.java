package com.hiee.chat;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int DEFAULT_BAR_COLOR = Color.parseColor("#FFFFFF");
    private static final String CALL_CHANNEL_ID = "hiee_calls";
    private static final String MSG_CHANNEL_ID = "hiee_messages";
    private static final int CALL_NOTIFICATION_ID = 7001;
    private static final int MSG_NOTIFICATION_ID = 7002;
    private static final int REQ_POST_NOTIFICATIONS = 4001;
    private static final int REQ_GALLERY_PERMISSIONS = 4002;

    private View topBarStrip;
    private View bottomBarStrip;
    private int currentTopColor = DEFAULT_BAR_COLOR;
    private int currentBottomColor = DEFAULT_BAR_COLOR;
    private volatile boolean isOngoingCall = false;
    private volatile boolean callSpeakerOn = false;
    private AudioFocusRequest callAudioFocusRequest = null;
    private final Handler audioHandler = new Handler(Looper.getMainLooper());
    private String pendingCallActionJson = null;
    private static WeakReference<MainActivity> activeInstanceRef = new WeakReference<>(null);

    static void notifyEndActiveCallFromService() {
        MainActivity act = activeInstanceRef.get();
        if (act == null) return;
        act.isOngoingCall = false;
        act.runOnUiThread(() -> {
            act.pendingCallActionJson = "{\"action\":\"end\"}";
            act.dispatchPendingCallActionToWebView();
        });
    }

    private static final String COLOR_SYNC_JS =
        "(function(){" +
        "if(window.__hieeBarSyncInstalled){if(window.__hieePushBarColors)window.__hieePushBarColors();return;}" +
        "window.__hieeBarSyncInstalled=true;" +
        "function parseRgb(str){" +
        "  if(!str)return null;" +
        "  var m=str.match(/rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/i);" +
        "  if(!m)return null;" +
        "  return {r:+m[1],g:+m[2],b:+m[3],a:m[4]!==undefined?+m[4]:1};" +
        "}" +
        "function blend(fg,bg){" +
        "  var a=fg.a;" +
        "  return {r:Math.round(fg.r*a+bg.r*(1-a)),g:Math.round(fg.g*a+bg.g*(1-a)),b:Math.round(fg.b*a+bg.b*(1-a)),a:1};" +
        "}" +
        "function sampleAt(x,y,preferLastStop){" +
        "  var el=document.elementFromPoint(x,y);" +
        "  var overlays=[];" +
        "  var base=null;" +
        "  while(el&&el.nodeType===1){" +
        "    var cs=getComputedStyle(el);" +
        "    var bg=parseRgb(cs.backgroundColor);" +
        "    if(bg&&bg.a>0){" +
        "      if(bg.a>=0.98){base=bg;break;}" +
        "      overlays.push(bg);" +
        "    }" +
        "    if(cs.backgroundImage&&cs.backgroundImage!=='none'&&cs.backgroundImage.indexOf('gradient')!==-1){" +
        "      var stops=cs.backgroundImage.match(/rgba?\\([^)]+\\)/gi);" +
        "      if(stops&&stops.length>0){" +
        "        var picked=parseRgb(preferLastStop?stops[stops.length-1]:stops[0]);" +
        "        if(picked&&picked.a>0){" +
        "          if(picked.a>=0.98){base=picked;break;}" +
        "          overlays.push(picked);" +
        "        }" +
        "      }" +
        "    }" +
        "    el=el.parentElement;" +
        "  }" +
        "  if(!base){base={r:255,g:255,b:255,a:1};}" +
        "  for(var i=overlays.length-1;i>=0;i--){base=blend(overlays[i],base);}" +
        "  return 'rgb('+base.r+','+base.g+','+base.b+')';" +
        "}" +
        "window.__hieePushBarColors=function(){" +
        "  try{" +
        "    if(!window.HieeNativeBar)return;" +
        "    var w=Math.max(1,window.innerWidth);" +
        "    var h=Math.max(1,window.innerHeight);" +
        "    var topC=sampleAt(Math.floor(w/2),8,false);" +
        "    var botC=sampleAt(Math.floor(w/2),Math.max(8,h-8),true);" +
        "    window.HieeNativeBar.updateColors(topC,botC);" +
        "  }catch(e){}" +
        "};" +
        "var timer=null;" +
        "function schedule(){" +
        "  if(timer)clearTimeout(timer);" +
        "  timer=setTimeout(function(){timer=null;window.__hieePushBarColors();},60);" +
        "}" +
        "if(document.documentElement){" +
        "  new MutationObserver(schedule).observe(document.documentElement,{attributes:true,childList:true,subtree:true});" +
        "}" +
        "window.addEventListener('click',schedule,true);" +
        "window.addEventListener('resize',schedule);" +
        "window.__hieePushBarColors();" +
        "setTimeout(window.__hieePushBarColors,300);" +
        "setTimeout(window.__hieePushBarColors,900);" +
        "})();";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstanceRef = new WeakReference<>(this);

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        FrameLayout contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null && contentRoot.getChildCount() > 0) {
            View bridgeContainer = contentRoot.getChildAt(0);

            topBarStrip = new View(this);
            topBarStrip.setBackgroundColor(currentTopColor);
            FrameLayout.LayoutParams topLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                Gravity.TOP
            );
            contentRoot.addView(topBarStrip, topLp);

            bottomBarStrip = new View(this);
            bottomBarStrip.setBackgroundColor(currentBottomColor);
            FrameLayout.LayoutParams bottomLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                Gravity.BOTTOM
            );
            contentRoot.addView(bottomBarStrip, bottomLp);

            contentRoot.setBackgroundColor(currentBottomColor);
            applyBarColors(DEFAULT_BAR_COLOR, DEFAULT_BAR_COLOR);

            int extraTopPx = dpToPx(2);
            int extraBottomPx = dpToPx(2);

            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());

                int topHeight = bars.top + extraTopPx;
                int navHeight = bars.bottom + extraBottomPx;
                int bottomMargin = ime.bottom > 0 ? ime.bottom : navHeight;

                ViewGroup.MarginLayoutParams lp =
                    (ViewGroup.MarginLayoutParams) bridgeContainer.getLayoutParams();
                lp.leftMargin = bars.left;
                lp.topMargin = topHeight;
                lp.rightMargin = bars.right;
                lp.bottomMargin = bottomMargin;
                bridgeContainer.setLayoutParams(lp);

                ViewGroup.LayoutParams tLp = topBarStrip.getLayoutParams();
                if (tLp.height != topHeight) {
                    tLp.height = topHeight;
                    topBarStrip.setLayoutParams(tLp);
                }

                int visibleBottomStrip = ime.bottom > 0 ? 0 : navHeight;
                ViewGroup.LayoutParams bLp = bottomBarStrip.getLayoutParams();
                if (bLp.height != visibleBottomStrip) {
                    bLp.height = visibleBottomStrip;
                    bottomBarStrip.setLayoutParams(bLp);
                }

                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentRoot);
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
            this.bridge.getWebView().addJavascriptInterface(new NativeBarBridge(), "HieeNativeBar");
            this.bridge.getWebView().addJavascriptInterface(new NativeNotifyBridge(), "HieeNativeNotify");
            this.bridge.getWebView().addJavascriptInterface(new NativeCallBridge(), "HieeNativeCall");
            this.bridge.getWebView().addJavascriptInterface(new NativeGalleryBridge(), "HieeNativeGallery");
            this.bridge.getWebView().addJavascriptInterface(new NativeDocumentBridge(), "HieeNativeDocument");
            this.bridge.addWebViewListener(new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    webView.post(() -> {
                        webView.evaluateJavascript(COLOR_SYNC_JS, null);
                        dispatchPendingCallActionToWebView();
                    });
                }
            });
        }

        handleCallActionIntent(getIntent());
        CallNotificationHelper.ensureChannels(this);
        requestNotificationPermissionIfNeeded();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = bridge != null ? bridge.getWebView() : null;
                if (webView == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                    return;
                }

                webView.evaluateJavascript(
                    "(function(){ if (typeof window.__hieeHandleBack === 'function') { return window.__hieeHandleBack() ? 'handled' : 'root'; } return 'none'; })()",
                    result -> {
                        if ("\"handled\"".equals(result)) {
                            return;
                        }
                        if ("\"none\"".equals(result) && webView.canGoBack()) {
                            webView.goBack();
                            return;
                        }
                        if (isOngoingCall) {
                            moveTaskToBack(true);
                            return;
                        }
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    }
                );
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallActionIntent(intent);
    }

    private void handleCallActionIntent(Intent intent) {
        if (intent == null) return;
        String callAction = intent.getStringExtra(CallNotificationHelper.EXTRA_CALL_ACTION);
        if ("show".equals(callAction)) {
            CallNotificationHelper.cancelCallNotification(this);
            return;
        }
        if ("open_call".equals(callAction)) {
            pendingCallActionJson = "{\"action\":\"open_call\"}";
            dispatchPendingCallActionToWebView();
            return;
        }
        if ("end".equals(callAction)) {
            isOngoingCall = false;
            stopService(new Intent(this, CallForegroundService.class));
            pendingCallActionJson = "{\"action\":\"end\"}";
            dispatchPendingCallActionToWebView();
            return;
        }
        if (!"accept".equals(callAction)) {
            return;
        }
        String callerId = intent.getStringExtra(CallNotificationHelper.EXTRA_CALLER_ID);
        CallNotificationHelper.markCallHandled(callerId);
        CallNotificationHelper.cancelCallNotification(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        try {
            JSONObject obj = new JSONObject();
            obj.put("action", "accept");
            String convId = intent.getStringExtra(CallNotificationHelper.EXTRA_CONVERSATION_ID);
            String callType = intent.getStringExtra(CallNotificationHelper.EXTRA_CALL_TYPE);
            obj.put("callerId", callerId != null ? callerId : "");
            obj.put("conversationId", convId != null ? convId : "");
            obj.put("callType", callType != null ? callType : "audio");
            pendingCallActionJson = obj.toString();
            dispatchPendingCallActionToWebView();
        } catch (Exception ignored) {
        }
    }

    private void dispatchPendingCallActionToWebView() {
        if (pendingCallActionJson == null) return;
        WebView webView = this.bridge != null ? this.bridge.getWebView() : null;
        if (webView == null) return;
        String payload = pendingCallActionJson;
        String js =
            "(function(){try{" +
            "var d=" + payload + ";" +
            "window.__hieePendingCallAction=d;" +
            "window.dispatchEvent(new CustomEvent('hiee-call-action',{detail:d}));" +
            "}catch(e){}})();";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    @Override
    public void onResume() {
        super.onResume();
        CallNotificationHelper.isAppForeground = true;
        CallNotificationHelper.cancelCallNotification(this);
        dispatchPendingCallActionToWebView();
        if (isOngoingCall) {
            applyCallAudioRoute(callSpeakerOn);
            WebView webView = this.bridge != null ? this.bridge.getWebView() : null;
            if (webView != null) {
                webView.post(() ->
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('hiee-app-resumed'));",
                        null
                    )
                );
            }
        }
    }

    @Override
    public void onPause() {
        CallNotificationHelper.isAppForeground = false;
        if (isOngoingCall && this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.post(() ->
                webView.evaluateJavascript(
                    "window.dispatchEvent(new Event('hiee-app-paused'));",
                    null
                )
            );
        }
        super.onPause();
        CookieManager.getInstance().flush();
        if (isOngoingCall && this.bridge != null && this.bridge.getWebView() != null) {
            // Keep WebView JS/WebRTC audio alive while an active call runs in the background
            this.bridge.getWebView().onResume();
            this.bridge.getWebView().resumeTimers();
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (isOngoingCall && this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().onResume();
            this.bridge.getWebView().resumeTimers();
        }
    }

    @Override
    public void onDestroy() {
        if (activeInstanceRef.get() == this) {
            activeInstanceRef = new WeakReference<>(null);
        }
        isOngoingCall = false;
        resetCallAudioRoute();
        stopService(new Intent(this, CallForegroundService.class));
        super.onDestroy();
    }

    private void applyCallAudioRoute(boolean speakerOn) {
        callSpeakerOn = speakerOn;
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (callAudioFocusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                    callAudioFocusRequest = new AudioFocusRequest.Builder(
                        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                    )
                        .setAudioAttributes(attrs)
                        .build();
                }
                am.requestAudioFocus(callAudioFocusRequest);
            } else {
                am.requestAudioFocus(
                    null,
                    AudioManager.STREAM_VOICE_CALL,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }

            am.setMode(AudioManager.MODE_IN_COMMUNICATION);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AudioDeviceInfo chosen = null;
                AudioDeviceInfo fallbackEarpiece = null;
                AudioDeviceInfo speakerDevice = null;
                for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                    int type = dev.getType();
                    if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                        speakerDevice = dev;
                    } else if (type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                        fallbackEarpiece = dev;
                    } else if (
                        !speakerOn &&
                        (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                            type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                            type == AudioDeviceInfo.TYPE_USB_HEADSET)
                    ) {
                        chosen = dev;
                    }
                }
                AudioDeviceInfo target = speakerOn
                    ? speakerDevice
                    : (chosen != null ? chosen : fallbackEarpiece);
                if (target != null) {
                    am.setCommunicationDevice(target);
                }
            }

            am.setSpeakerphoneOn(speakerOn);
        } catch (Exception ignored) {
            // Ignore device audio routing failures on unsupported hardware.
        }
    }

    private void scheduleCallAudioRouteEnforcement() {
        audioHandler.removeCallbacksAndMessages(null);
        applyCallAudioRoute(callSpeakerOn);
        audioHandler.postDelayed(() -> {
            if (isOngoingCall) applyCallAudioRoute(callSpeakerOn);
        }, 450);
        audioHandler.postDelayed(() -> {
            if (isOngoingCall) applyCallAudioRoute(callSpeakerOn);
        }, 1200);
    }

    private void resetCallAudioRoute() {
        audioHandler.removeCallbacksAndMessages(null);
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.clearCommunicationDevice();
            }
            am.setSpeakerphoneOn(false);
            am.setMode(AudioManager.MODE_NORMAL);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && callAudioFocusRequest != null) {
                am.abandonAudioFocusRequest(callAudioFocusRequest);
                callAudioFocusRequest = null;
            } else {
                am.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {
            // Ignore audio cleanup errors.
        }
    }

    private void applyBarColors(int topColor, int bottomColor) {
        currentTopColor = topColor;
        currentBottomColor = bottomColor;

        Window window = getWindow();
        window.setStatusBarColor(topColor);
        window.setNavigationBarColor(bottomColor);

        if (topBarStrip != null) {
            topBarStrip.setBackgroundColor(topColor);
        }
        if (bottomBarStrip != null) {
            bottomBarStrip.setBackgroundColor(bottomColor);
        }
        FrameLayout contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(bottomColor);
        }

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(isLightColor(topColor));
            controller.setAppearanceLightNavigationBars(isLightColor(bottomColor));
        }
    }

    private static boolean isLightColor(int color) {
        double r = Color.red(color) / 255.0;
        double g = Color.green(color) / 255.0;
        double b = Color.blue(color) / 255.0;
        double luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return luminance > 0.55;
    }

    private static Integer parseCssRgb(String cssColor) {
        if (cssColor == null) return null;
        String trimmed = cssColor.trim();
        if (trimmed.startsWith("rgb(") && trimmed.endsWith(")")) {
            String inner = trimmed.substring(4, trimmed.length() - 1);
            String[] parts = inner.split(",");
            if (parts.length == 3) {
                try {
                    int r = clampByte(Integer.parseInt(parts[0].trim()));
                    int g = clampByte(Integer.parseInt(parts[1].trim()));
                    int b = clampByte(Integer.parseInt(parts[2].trim()));
                    return Color.rgb(r, g, b);
                } catch (NumberFormatException ignored) {
                    return null;
                }
            }
        }
        if (trimmed.startsWith("#")) {
            try {
                return Color.parseColor(trimmed);
            } catch (IllegalArgumentException ignored) {
                return null;
            }
        }
        return null;
    }

    private static int clampByte(int val) {
        return Math.max(0, Math.min(255, val));
    }

    private int dpToPx(int dp) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round(dp * density);
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            }
        }
    }

    private class NativeNotifyBridge {
        @JavascriptInterface
        public void showCallNotification(
            String callerName,
            String callTypeLabel,
            String conversationId,
            String callerId
        ) {
            String callType =
                (callTypeLabel != null && callTypeLabel.toLowerCase().contains("video"))
                    ? "video"
                    : "audio";
            runOnUiThread(() ->
                CallNotificationHelper.showIncomingCallNotification(
                    MainActivity.this,
                    callerName,
                    callType,
                    conversationId,
                    callerId
                )
            );
        }

        @JavascriptInterface
        public void showCallNotification(String callerName, String callTypeLabel) {
            showCallNotification(callerName, callTypeLabel, "", "");
        }

        @JavascriptInterface
        public void cancelCallNotification() {
            runOnUiThread(() ->
                CallNotificationHelper.cancelCallNotification(MainActivity.this)
            );
        }

        @JavascriptInterface
        public void showMessageNotification(String senderName, String messageText) {
            runOnUiThread(() -> {
                if (!CallNotificationHelper.hasNotificationPermission(MainActivity.this)) {
                    return;
                }
                CallNotificationHelper.ensureChannels(MainActivity.this);
                NotificationCompat.Builder builder = new NotificationCompat.Builder(
                    MainActivity.this,
                    CallNotificationHelper.MSG_CHANNEL_ID
                )
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(senderName != null ? senderName : "New message")
                    .setContentText(messageText != null ? messageText : "Sent you a message")
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                    .setAutoCancel(true)
                    .setContentIntent(CallNotificationHelper.createOpenAppIntent(MainActivity.this));

                NotificationManagerCompat.from(MainActivity.this).notify(
                    CallNotificationHelper.MSG_NOTIFICATION_ID,
                    builder.build()
                );
            });
        }
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_GALLERY_PERMISSIONS && this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().post(() ->
                this.bridge.getWebView().evaluateJavascript(
                    "window.dispatchEvent(new Event('hiee-gallery-permission'));",
                    null
                )
            );
        }
    }

    private boolean hasGalleryReadPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) == PackageManager.PERMISSION_GRANTED;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private class NativeGalleryBridge {
        @JavascriptInterface
        public boolean hasPermission() {
            return hasGalleryReadPermission();
        }

        @JavascriptInterface
        public void requestPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{
                            Manifest.permission.READ_MEDIA_IMAGES,
                            Manifest.permission.READ_MEDIA_VIDEO,
                            Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
                        },
                        REQ_GALLERY_PERMISSIONS
                    );
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{
                            Manifest.permission.READ_MEDIA_IMAGES,
                            Manifest.permission.READ_MEDIA_VIDEO
                        },
                        REQ_GALLERY_PERMISSIONS
                    );
                } else {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{Manifest.permission.READ_EXTERNAL_STORAGE},
                        REQ_GALLERY_PERMISSIONS
                    );
                }
            });
        }

        @JavascriptInterface
        public String getRecentMedia(int limit) {
            JSONArray results = new JSONArray();
            if (!hasGalleryReadPermission()) {
                return results.toString();
            }

            int safeLimit = Math.max(1, Math.min(limit, 36));
            ContentResolver resolver = getContentResolver();
            Uri filesUri = MediaStore.Files.getContentUri("external");
            String[] projection = new String[]{
                MediaStore.Files.FileColumns._ID,
                MediaStore.Files.FileColumns.MEDIA_TYPE,
                MediaStore.Files.FileColumns.MIME_TYPE,
                MediaStore.Files.FileColumns.DISPLAY_NAME,
                MediaStore.Video.Media.DURATION
            };
            String selection = MediaStore.Files.FileColumns.MEDIA_TYPE + "=? OR " + MediaStore.Files.FileColumns.MEDIA_TYPE + "=?";
            String[] selectionArgs = new String[]{
                String.valueOf(MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE),
                String.valueOf(MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO)
            };
            String sortOrder = MediaStore.Files.FileColumns.DATE_ADDED + " DESC";

            try (Cursor cursor = resolver.query(filesUri, projection, selection, selectionArgs, sortOrder)) {
                if (cursor == null) {
                    return results.toString();
                }

                int idCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns._ID);
                int typeCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.MEDIA_TYPE);
                int mimeCol = cursor.getColumnIndex(MediaStore.Files.FileColumns.MIME_TYPE);
                int nameCol = cursor.getColumnIndex(MediaStore.Files.FileColumns.DISPLAY_NAME);
                int durCol = cursor.getColumnIndex(MediaStore.Video.Media.DURATION);

                while (cursor.moveToNext() && results.length() < safeLimit) {
                    long id = cursor.getLong(idCol);
                    int mediaTypeInt = cursor.getInt(typeCol);
                    boolean isVideo = mediaTypeInt == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                    String mediaType = isVideo ? "video" : "image";
                    String mimeType = mimeCol >= 0 ? cursor.getString(mimeCol) : null;
                    if (mimeType == null || mimeType.isEmpty()) {
                        mimeType = isVideo ? "video/mp4" : "image/jpeg";
                    }
                    String displayName = nameCol >= 0 ? cursor.getString(nameCol) : null;
                    long durationMs = (isVideo && durCol >= 0) ? cursor.getLong(durCol) : 0L;

                    Uri itemUri = ContentUris.withAppendedId(
                        isVideo ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                        id
                    );

                    Bitmap thumb = null;
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            thumb = resolver.loadThumbnail(itemUri, new Size(220, 220), null);
                        } else if (isVideo) {
                            thumb = MediaStore.Video.Thumbnails.getThumbnail(
                                resolver, id, MediaStore.Video.Thumbnails.MINI_KIND, null
                            );
                        } else {
                            thumb = MediaStore.Images.Thumbnails.getThumbnail(
                                resolver, id, MediaStore.Images.Thumbnails.MINI_KIND, null
                            );
                        }
                    } catch (Exception ignored) {
                    }

                    if (thumb == null) {
                        continue;
                    }

                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    thumb.compress(Bitmap.CompressFormat.JPEG, 72, baos);
                    String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);

                    JSONObject obj = new JSONObject();
                    obj.put("id", String.valueOf(id));
                    obj.put("mediaType", mediaType);
                    obj.put("mimeType", mimeType);
                    obj.put("displayName", displayName != null ? displayName : (isVideo ? "video.mp4" : "photo.jpg"));
                    obj.put("durationMs", durationMs);
                    obj.put("thumbnail", "data:image/jpeg;base64," + b64);
                    results.put(obj);
                }
            } catch (Exception ignored) {
            }

            return results.toString();
        }

        @JavascriptInterface
        public String readMediaFile(String idStr, String mediaType) {
            JSONObject out = new JSONObject();
            if (!hasGalleryReadPermission()) {
                try {
                    out.put("error", "Gallery permission required.");
                } catch (Exception ignored) {
                }
                return out.toString();
            }

            try {
                long id = Long.parseLong(idStr);
                boolean isVideo = "video".equals(mediaType);
                Uri baseUri = isVideo
                    ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                Uri itemUri = ContentUris.withAppendedId(baseUri, id);
                ContentResolver resolver = getContentResolver();

                String mimeType = resolver.getType(itemUri);
                if (mimeType == null || mimeType.isEmpty()) {
                    mimeType = isVideo ? "video/mp4" : "image/jpeg";
                }

                String fileName = isVideo ? "status-video.mp4" : "status-photo.jpg";
                try (Cursor c = resolver.query(itemUri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        String n = c.getString(0);
                        if (n != null && !n.isEmpty()) {
                            fileName = n;
                        }
                    }
                } catch (Exception ignored) {
                }

                final int maxBytes = 25 * 1024 * 1024;
                try (InputStream is = resolver.openInputStream(itemUri)) {
                    if (is == null) {
                        out.put("error", "Could not open media file.");
                        return out.toString();
                    }
                    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                    byte[] chunk = new byte[16384];
                    int total = 0;
                    int read;
                    while ((read = is.read(chunk)) != -1) {
                        total += read;
                        if (total > maxBytes) {
                            out.put("error", "Selected file exceeds 25 MB limit.");
                            return out.toString();
                        }
                        buffer.write(chunk, 0, read);
                    }
                    String b64 = Base64.encodeToString(buffer.toByteArray(), Base64.NO_WRAP);
                    out.put("base64", b64);
                    out.put("mimeType", mimeType);
                    out.put("fileName", fileName);
                }
            } catch (Exception e) {
                try {
                    out.put("error", "Could not read selected media.");
                } catch (Exception ignored) {
                }
            }
            return out.toString();
        }
    }

    private class NativeCallBridge {
        @JavascriptInterface
        public String getAppVersion() {
            try {
                return getPackageManager()
                    .getPackageInfo(getPackageName(), 0)
                    .versionName;
            } catch (Exception e) {
                return "1.0.0";
            }
        }

        @JavascriptInterface
        public void clearPendingCallAction() {
            pendingCallActionJson = null;
        }

        @JavascriptInterface
        public void startCallService(String peerName, String callType) {
            isOngoingCall = true;
            callSpeakerOn = "video".equals(callType);
            runOnUiThread(() -> {
                CallNotificationHelper.cancelCallNotification(MainActivity.this);
                scheduleCallAudioRouteEnforcement();
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                    return;
                }
                Intent intent = new Intent(MainActivity.this, CallForegroundService.class);
                intent.putExtra(CallForegroundService.EXTRA_PEER_NAME, peerName);
                intent.putExtra(CallForegroundService.EXTRA_CALL_TYPE, callType);
                ContextCompat.startForegroundService(MainActivity.this, intent);
            });
        }

        @JavascriptInterface
        public void setSpeakerphoneOn(boolean enabled) {
            runOnUiThread(() -> {
                if (!isOngoingCall) return;
                applyCallAudioRoute(enabled);
            });
        }

        @JavascriptInterface
        public void stopCallService() {
            isOngoingCall = false;
            runOnUiThread(() -> {
                resetCallAudioRoute();
                stopService(new Intent(MainActivity.this, CallForegroundService.class));
            });
        }
    }

    private class NativeBarBridge {
        @JavascriptInterface
        public void updateColors(String topRgb, String bottomRgb) {
            Integer top = parseCssRgb(topRgb);
            Integer bottom = parseCssRgb(bottomRgb);
            if (top == null && bottom == null) return;

            int resolvedTop = top != null ? top : currentTopColor;
            int resolvedBottom = bottom != null ? bottom : currentBottomColor;
            if (resolvedTop == currentTopColor && resolvedBottom == currentBottomColor) return;

            runOnUiThread(() -> applyBarColors(resolvedTop, resolvedBottom));
        }
    }

    private class NativeDocumentBridge {
        private final ConcurrentHashMap<String, File> pendingDocs = new ConcurrentHashMap<>();

        @JavascriptInterface
        public String beginDocumentWrite(String fileName) {
            try {
                File dir = new File(getCacheDir(), "shared_docs");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                long cutoff = System.currentTimeMillis() - 24L * 60L * 60L * 1000L;
                File[] oldFiles = dir.listFiles();
                if (oldFiles != null) {
                    for (File f : oldFiles) {
                        if (f.isFile() && f.lastModified() < cutoff) {
                            f.delete();
                        }
                    }
                }
                String safeName = (fileName != null ? fileName : "document")
                    .replaceAll("[^a-zA-Z0-9._-]", "_");
                if (safeName.isEmpty()) {
                    safeName = "document";
                }
                File outFile = new File(dir, System.currentTimeMillis() + "_" + safeName);
                String token = UUID.randomUUID().toString();
                pendingDocs.put(token, outFile);
                return token;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean appendDocumentChunk(String token, String base64Chunk) {
            if (token == null || base64Chunk == null) return false;
            File outFile = pendingDocs.get(token);
            if (outFile == null) return false;
            try (FileOutputStream fos = new FileOutputStream(outFile, true)) {
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                fos.write(bytes);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean finishDocumentOpen(String token, String mimeType) {
            if (token == null) return false;
            File outFile = pendingDocs.remove(token);
            if (outFile == null || !outFile.exists()) return false;
            try {
                Uri contentUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );
                String resolvedMime =
                    (mimeType != null && !mimeType.trim().isEmpty())
                        ? mimeType.trim()
                        : "*/*";
                runOnUiThread(() -> {
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                    viewIntent.setDataAndType(contentUri, resolvedMime);
                    viewIntent.addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_ACTIVITY_NEW_TASK
                    );
                    try {
                        startActivity(viewIntent);
                    } catch (ActivityNotFoundException ex) {
                        Intent fallback = new Intent(Intent.ACTION_VIEW);
                        fallback.setDataAndType(contentUri, "*/*");
                        fallback.addFlags(
                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                                | Intent.FLAG_ACTIVITY_NEW_TASK
                        );
                        try {
                            startActivity(Intent.createChooser(fallback, "Open with"));
                        } catch (ActivityNotFoundException ignored) {
                            // No document viewer installed
                        }
                    }
                });
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }
}
