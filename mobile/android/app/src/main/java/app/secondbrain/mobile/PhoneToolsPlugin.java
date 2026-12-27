package app.secondbrain.mobile;

import android.Manifest;
import android.app.NotificationManager;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.webkit.CookieManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** The phone features the web screens can ask for. The typed other half is src/lib/native/. */
@CapacitorPlugin(
    name = "PhoneTools",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
    }
)
public class PhoneToolsPlugin extends Plugin {

    private static final int MAX_SHARED_TEXT = 5_000;
    /** Coming back without an answer counts as "cancelled", once the answer had a moment to arrive. */
    private static final long CANCELLED_AFTER_MS = 1_500;

    private static volatile PhoneToolsPlugin open;

    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean visible;
    private Speech speech;

    /** What the app was opened for, until the web screens ask. */
    private JSObject launch;
    /** The address the browser came back with, until the web screens ask. */
    private String signInAnswer;
    private PluginCall signInCall;
    private boolean browserShown;

    @Override
    public void load() {
        open = this;
        speech = new Speech(getContext());
        // Fills up the alarms and puts the line back, should Android have dropped them.
        execute(() -> {
            Reminders.restore(getContext());
            NowLine.render(getContext());
        });
    }

    /** A button was pressed. An open app hears it at once, a closed one asks when it opens. */
    static void tellActions() {
        PhoneToolsPlugin p = open;
        if (p != null && p.visible) p.notifyListeners("actions", new JSObject());
    }

    @Override
    protected void handleOnStart() {
        visible = true;
        if (Store.list(getContext(), Store.ACTIONS).length() > 0) tellActions();
    }

    @Override
    protected void handleOnStop() {
        visible = false;
        speech.cancelListening();
    }

    @Override
    protected void handleOnPause() {
        // Android may end the app at any time from here, and the sign-in lives in the cookies.
        CookieManager.getInstance().flush();
        if (signInCall != null) browserShown = true;
    }

    @Override
    protected void handleOnResume() {
        if (signInCall == null || !browserShown) return;
        main.postDelayed(() -> answerSignIn(null), CANCELLED_AFTER_MS);
    }

    @Override
    protected void handleOnDestroy() {
        if (open == this) open = null;
        main.removeCallbacksAndMessages(null);
        speech.close();
    }

    // What the app was opened for

    @Override
    protected void handleOnNewIntent(Intent intent) {
        Uri uri = intent.getData();
        String action = String.valueOf(intent.getAction());
        switch (action) {
            case MainActivity.OPEN -> {
                if (uri != null && "sb".equals(uri.getScheme())) openedFrom(uri);
            }
            case Intent.ACTION_SEND -> {
                String text = intent.getStringExtra(Intent.EXTRA_TEXT);
                String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                if (text == null) text = subject;
                else if (subject != null && !text.contains(subject)) text = subject + "\n" + text;
                if (text == null || text.trim().isEmpty()) return;
                text = text.trim();
                setLaunch("/share", text.substring(0, Math.min(text.length(), MAX_SHARED_TEXT)));
            }
            case Intent.ACTION_VIEW -> {
                if (uri != null && getContext().getPackageName().equals(uri.getScheme())) answerSignIn(uri.toString());
            }
            default -> { }
        }
    }

    private void openedFrom(Uri uri) {
        List<String> parts = uri.getPathSegments();
        String first = parts.isEmpty() ? "" : parts.get(0);
        String id = parts.size() < 2 ? "" : parts.get(1);
        String key = first + "/" + id;
        if ("start".equals(uri.getAuthority())) Reminders.start(getContext(), key);
        else if (!id.isEmpty()) Reminders.seen(getContext(), key);
        switch (first) {
            case "add" -> setLaunch("/?capture=1", null);
            case "habits", "habit" -> setLaunch("/habits", null);
            case "task" -> setLaunch("/?task=" + Uri.encode(id), null);
            default -> setLaunch("/", null);
        }
    }

    private void setLaunch(String path, String text) {
        synchronized (this) {
            launch = new JSObject().put("path", path);
            if (text != null) launch.put("text", text);
        }
        notifyListeners("launch", new JSObject());
    }

    @PluginMethod
    public void takeLaunch(PluginCall call) {
        JSObject o = new JSObject();
        synchronized (this) {
            if (launch != null) o.put("launch", launch);
            launch = null;
        }
        call.resolve(o);
    }

    // Signing in. Google refuses to show its sign-in page inside an app's own web view.

    @PluginMethod
    public void signIn(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://")) {
            call.reject("Not a web address.", "url");
            return;
        }
        CookieManager.getInstance().flush();
        main.post(() -> {
            answerSignIn(null);
            // A Custom Tab: the user's own browser on top of the app. "Session" being there is what
            // asks for one, even when it is empty.
            Bundle session = new Bundle();
            session.putBinder("android.support.customtabs.extra.SESSION", null);
            Intent tab = new Intent(Intent.ACTION_VIEW, Uri.parse(url))
                .putExtras(session)
                .putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xFF121212)
                .putExtra("androidx.browser.customtabs.extra.COLOR_SCHEME", 2);
            try {
                browserShown = false;
                signInCall = call;
                getActivity().startActivity(tab);
            } catch (ActivityNotFoundException e) {
                signInCall = null;
                call.reject("There is no browser on this phone to sign in with.", "missing");
            }
        });
    }

    /** url is null when the user came back without signing in. Runs on the main thread. */
    private void answerSignIn(String url) {
        main.removeCallbacksAndMessages(null);
        PluginCall call = signInCall;
        signInCall = null;
        if (call != null) {
            call.resolve(url == null ? new JSObject() : new JSObject().put("url", url));
        } else if (url != null) {
            // From an emailed link, or Android closed the app while the browser was open.
            synchronized (this) {
                signInAnswer = url;
            }
            notifyListeners("signIn", new JSObject());
        }
    }

    @PluginMethod
    public void takeSignIn(PluginCall call) {
        JSObject o = new JSObject();
        synchronized (this) {
            if (signInAnswer != null) o.put("url", signInAnswer);
            signInAnswer = null;
        }
        call.resolve(o);
    }

    // Reminders, the Now line and the widgets

    @PluginMethod
    public void syncReminders(PluginCall call) {
        Reminders.sync(getContext(), array(call, "list"));
        call.resolve();
    }

    @PluginMethod
    public void takeActions(PluginCall call) {
        call.resolve(new JSObject().put("actions", Actions.take(getContext())));
    }

    @PluginMethod
    public void setNow(PluginCall call) {
        NowLine.set(getContext(), array(call, "blocks"));
        call.resolve();
    }

    @PluginMethod
    public void setHabits(PluginCall call) {
        HabitsWidget.set(getContext(), call.getInt("done", 0), call.getInt("total", 0), array(call, "names"));
        call.resolve();
    }

    /** Signing out: nothing about the person stays on the phone. The pause settings do. */
    @PluginMethod
    public void clear(PluginCall call) {
        Context c = getContext();
        Reminders.clear(c);
        NowLine.set(c, new JSONArray());
        HabitsWidget.set(c, 0, 0, new JSONArray());
        Actions.take(c);
        CookieManager.getInstance().flush();
        call.resolve();
    }

    @PluginMethod
    public void addWidget(PluginCall call) {
        Class<? extends AppWidgetProvider> widget = switch (call.getString("kind", "")) {
            case "habits" -> HabitsWidget.class;
            case "add" -> AddWidget.class;
            default -> NowWidget.class;
        };
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        boolean asked = m.isRequestPinAppWidgetSupported()
            && m.requestPinAppWidget(new ComponentName(getContext(), widget), null, null);
        call.resolve(new JSObject().put("asked", asked));
    }

    // Permissions and settings

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject o = new JSObject();
        o.put("notifications", notificationsOn());
        o.put("exactAlarms", Notices.canBeExact(c));
        o.put("pauseService", PauseService.isOn(c));
        o.put("usageAccess", Usage.granted(c));
        o.put("batteryUnrestricted", c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()));
        o.put("speech", Speech.canListen(c));
        o.put("androidVersion", Build.VERSION.RELEASE);
        o.put("manufacturer", Build.MANUFACTURER);
        call.resolve(o);
    }

    private boolean notificationsOn() {
        return getContext().getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    @PluginMethod
    public void askNotifications(PluginCall call) {
        PermissionState state = Build.VERSION.SDK_INT >= 33 ? getPermissionState("notifications") : PermissionState.DENIED;
        if (notificationsOn()) {
            call.resolve(new JSObject().put("granted", true));
        } else if (state == PermissionState.PROMPT || state == PermissionState.PROMPT_WITH_RATIONALE) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered");
        } else {
            // Android does not show its question a third time, so open the setting instead.
            show(call, new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        }
    }

    @PermissionCallback
    private void notificationsAnswered(PluginCall call) {
        if (notificationsOn()) NowLine.render(getContext());
        call.resolve(new JSObject().put("granted", notificationsOn()));
    }

    @PluginMethod
    public void openAccessibility(PluginCall call) {
        show(call, new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
    }

    @PluginMethod
    public void openAppInfo(PluginCall call) {
        show(call, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, us()));
    }

    @PluginMethod
    public void openUsageAccess(PluginCall call) {
        // Some phones can open the switch of one app directly. The others only have the list.
        if (!started(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, us()))) show(call, new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
        else call.resolve();
    }

    private Uri us() {
        return Uri.fromParts("package", getContext().getPackageName(), null);
    }

    private void show(PluginCall call, Intent settings) {
        if (started(settings)) call.resolve(new JSObject().put("granted", false));
        else call.reject("Your phone doesn't have this settings screen.", "missing");
    }

    private boolean started(Intent i) {
        try {
            getContext().startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    // Scroll pause and screen time

    @PluginMethod
    public void getPauseConfig(PluginCall call) throws Exception {
        call.resolve(JSObject.fromJSONObject(PauseRules.load(getContext()).toJson()));
    }

    @PluginMethod
    public void setPauseConfig(PluginCall call) {
        PauseRules.save(getContext(), call.getData());
        call.resolve();
    }

    @PluginMethod
    public void listApps(PluginCall call) {
        List<JSObject> apps = new ArrayList<>();
        for (Map.Entry<String, String> a : launchable().entrySet()) {
            if (a.getKey().equals(getContext().getPackageName())) continue;
            apps.add(new JSObject().put("pkg", a.getKey()).put("label", a.getValue()));
        }
        Collections.sort(apps, (a, b) -> a.getString("label", "").compareToIgnoreCase(b.getString("label", "")));
        call.resolve(new JSObject().put("apps", new JSArray(apps)));
    }

    @PluginMethod
    public void getUsage(PluginCall call) {
        JSObject o = new JSObject();
        List<JSObject> out = new ArrayList<>();
        if (Usage.granted(getContext())) {
            Usage usage = Usage.read(getContext(), call.getData().optLong("from"), call.getData().optLong("to"));
            Map<String, String> names = launchable();
            for (Map.Entry<String, Long> e : usage.spent.entrySet()) {
                String label = names.get(e.getKey());
                double minutes = Math.round(e.getValue() / 6_000.0) / 10.0;
                // Without an icon it is a part of Android, such as the home screen.
                if (label != null && minutes > 0) out.add(new JSObject().put("pkg", e.getKey()).put("label", label).put("minutes", minutes));
            }
            Collections.sort(out, (a, b) -> Double.compare(b.optDouble("minutes"), a.optDouble("minutes")));
        }
        call.resolve(o.put("apps", new JSArray(out)));
    }

    /** Package name to name, for every app with an icon in the app drawer. */
    private Map<String, String> launchable() {
        PackageManager pm = getContext().getPackageManager();
        Map<String, String> names = new HashMap<>();
        Intent icons = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        for (ResolveInfo r : pm.queryIntentActivities(icons, 0)) {
            names.computeIfAbsent(r.activityInfo.packageName, pkg -> String.valueOf(r.activityInfo.applicationInfo.loadLabel(pm)));
        }
        return names;
    }

    // Saving a file. A web view can't download something the page itself made.

    @PluginMethod
    public void saveFile(PluginCall call) {
        try {
            Files.write(waitingFile().toPath(), call.getString("text", "").getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            call.reject("There is no room on the phone for this file.", "storage");
            return;
        }
        // Android keeps the call while the user picks a place, and refuses a big one.
        call.getData().remove("text");
        Intent pick = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "text/plain"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "second-brain.txt"));
        try {
            startActivityForResult(call, pick, "placePicked");
        } catch (ActivityNotFoundException e) {
            waitingFile().delete();
            call.reject("This phone has no app to save files with.", "missing");
        }
    }

    @ActivityCallback
    private void placePicked(PluginCall call, ActivityResult result) {
        Uri place = result.getData() == null ? null : result.getData().getData();
        execute(() -> {
            String problem = null;
            if (place != null) {
                try (OutputStream out = getContext().getContentResolver().openOutputStream(place, "wt")) {
                    Files.copy(waitingFile().toPath(), out);
                } catch (IOException | RuntimeException e) {
                    problem = "The file couldn't be saved there. Try another folder.";
                }
            }
            waitingFile().delete();
            // Null if Android closed the app while the user was choosing. The file is saved all the same.
            if (call == null) return;
            if (problem != null) call.reject(problem, "failed");
            else call.resolve(new JSObject().put("saved", place != null));
        });
    }

    private File waitingFile() {
        return new File(getContext().getCacheDir(), "saving");
    }

    // Voice and touch

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) speech.listen(call);
        else requestPermissionForAlias("microphone", call, "microphoneAnswered");
    }

    @PermissionCallback
    private void microphoneAnswered(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) speech.listen(call);
        else call.reject("Second Brain needs the microphone to hear you. Allow it in the app's settings.", "microphone");
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        speech.stopListening();
        call.resolve();
    }

    @PluginMethod
    public void speak(PluginCall call) {
        speech.speak(call, call.getString("text", "").trim());
    }

    @PluginMethod
    public void buzz(PluginCall call) {
        Vibrator v = getContext().getSystemService(Vibrator.class);
        if (v != null && v.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= 29) v.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
            else v.vibrate(VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE));
        }
        call.resolve();
    }

    private static JSONArray array(PluginCall call, String name) {
        JSONArray a = call.getData().optJSONArray(name);
        return a == null ? new JSONArray() : a;
    }
}
