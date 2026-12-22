package com.hiee.chat;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final int DEFAULT_BAR_COLOR = Color.parseColor("#FFFFFF");
    private static final String CALL_CHANNEL_ID = "hiee_calls";
    private static final String MSG_CHANNEL_ID = "hiee_messages";
    private static final int CALL_NOTIFICATION_ID = 7001;
    private static final int MSG_NOTIFICATION_ID = 7002;
    private static final int REQ_POST_NOTIFICATIONS = 4001;

    private View topBarStrip;
    private View bottomBarStrip;
    private int currentTopColor = DEFAULT_BAR_COLOR;
    private int currentBottomColor = DEFAULT_BAR_COLOR;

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
            this.bridge.getWebView().addJavascriptInterface(new NativeBarBridge(), "HieeNativeBar");
            this.bridge.getWebView().addJavascriptInterface(new NativeNotifyBridge(), "HieeNativeNotify");
            this.bridge.addWebViewListener(new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    webView.post(() -> webView.evaluateJavascript(COLOR_SYNC_JS, null));
                }
            });
        }

        ensureNotificationChannels();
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
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    }
                );
            }
        });
    }

    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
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

    private void ensureNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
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

    private PendingIntent createOpenAppPendingIntent() {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(this, 0, intent, flags);
    }

    private class NativeNotifyBridge {
        @JavascriptInterface
        public void showCallNotification(String callerName, String callTypeLabel) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    return;
                }
                ensureNotificationChannels();
                NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, CALL_CHANNEL_ID)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(callerName != null ? callerName : "Hiee! Call")
                    .setContentText(callTypeLabel != null ? callTypeLabel : "Incoming call")
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setAutoCancel(true)
                    .setOngoing(true)
                    .setContentIntent(createOpenAppPendingIntent())
                    .setFullScreenIntent(createOpenAppPendingIntent(), true);

                NotificationManagerCompat.from(MainActivity.this).notify(CALL_NOTIFICATION_ID, builder.build());
            });
        }

        @JavascriptInterface
        public void cancelCallNotification() {
            runOnUiThread(() ->
                NotificationManagerCompat.from(MainActivity.this).cancel(CALL_NOTIFICATION_ID)
            );
        }

        @JavascriptInterface
        public void showMessageNotification(String senderName, String messageText) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    return;
                }
                ensureNotificationChannels();
                NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, MSG_CHANNEL_ID)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(senderName != null ? senderName : "New message")
                    .setContentText(messageText != null ? messageText : "Sent you a message")
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                    .setAutoCancel(true)
                    .setContentIntent(createOpenAppPendingIntent());

                NotificationManagerCompat.from(MainActivity.this).notify(MSG_NOTIFICATION_ID, builder.build());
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
}
