package app.secondbrain.mobile;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Notification;
import android.content.Context;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Notices when a chosen app opens and puts the pause screen in front of it.
 *
 * Android tells it only that a window opened, and only for the chosen apps. It has no access to what
 * is on the screen.
 */
public class PauseService extends AccessibilityService {

    /** Apps that are not paused until this moment, on the "since the phone started" clock. */
    private static final Map<String, Long> QUIET_UNTIL = new ConcurrentHashMap<>();
    /** After "Go back" the app still sends its last window events. They must not bring the pause back. */
    private static final long LEAVING_MS = 1_500;
    private static volatile String leaving;

    private static final int NOTICE = 3;
    private static final long LOOK_EVERY_MS = 60_000;
    /** The time check goes away by itself if nobody reacts. */
    private static final long NUDGE_SHOWN_MS = 3 * 60_000L;

    private static volatile PauseService running;

    private final Handler main = new Handler(Looper.getMainLooper());
    private PauseRules rules;

    // The time check: which app is being used, since when, and how often we said so.
    private String watched;
    private long watchedSince;
    private long watchedSinceUptime;
    private int nudges;
    private boolean missing;

    static void rulesChanged() {
        PauseService s = running;
        if (s != null) s.main.post(s::applyRules);
    }

    /** The user chose to open the app: no pause for this long. */
    static void opened(String pkg, long ms) {
        leaving = null;
        QUIET_UNTIL.put(pkg, SystemClock.elapsedRealtime() + ms);
        PauseService s = running;
        if (s != null) s.main.post(() -> s.watch(pkg));
    }

    /** The user went back instead. */
    static void left(String pkg) {
        leaving = pkg;
        QUIET_UNTIL.put(pkg, SystemClock.elapsedRealtime() + LEAVING_MS);
        PauseService s = running;
        if (s != null) s.main.post(() -> {
            if (pkg.equals(s.watched)) s.stopWatching();
        });
    }

    @Override
    protected void onServiceConnected() {
        running = this;
        applyRules();
    }

    private void applyRules() {
        rules = PauseRules.load(this);
        AccessibilityServiceInfo info = getServiceInfo();
        if (info == null) return;
        info.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED;
        // An empty list would mean "every app", so with nothing chosen it listens to this app only.
        info.packageNames = rules.apps.isEmpty()
            ? new String[] { getPackageName() }
            : rules.apps.keySet().toArray(new String[0]);
        setServiceInfo(info);
        if (watched != null && (rules.nudgeMinutes == 0 || !rules.apps.containsKey(watched))) stopWatching();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || e.getPackageName() == null || rules == null) return;
        String pkg = e.getPackageName().toString();
        if (!rules.apps.containsKey(pkg) || pkg.equals(getPackageName())) return;
        if (onCall()) return;
        Long until = QUIET_UNTIL.get(pkg);
        if (until != null && SystemClock.elapsedRealtime() < until) {
            if (!pkg.equals(leaving)) watch(pkg);
            return;
        }
        // Sent for every window the app opens: if a second one covers the pause, this brings it back.
        startActivity(PauseActivity.intent(this, pkg));
    }

    /** Ringing, on the phone, or on a video call. */
    private boolean onCall() {
        return getSystemService(AudioManager.class).getMode() != AudioManager.MODE_NORMAL;
    }

    private void watch(String pkg) {
        if (rules == null || rules.nudgeMinutes == 0 || pkg.equals(watched)) return;
        stopWatching();
        watched = pkg;
        watchedSince = System.currentTimeMillis();
        watchedSinceUptime = SystemClock.uptimeMillis();
        nudges = 0;
        missing = false;
        lookAgain();
    }

    private void stopWatching() {
        main.removeCallbacks(look);
        if (watched != null) Notices.manager(this).cancel(NOTICE);
        watched = null;
    }

    private void lookAgain() {
        long wait = Usage.granted(this) ? LOOK_EVERY_MS : rules.nudgeMinutes * 60_000L;
        main.removeCallbacks(look);
        main.postDelayed(look, wait);
    }

    private final Runnable look = this::look;

    private void look() {
        if (watched == null) return;
        long target = (nudges + 1) * rules.nudgeMinutes * 60_000L;
        if (Usage.granted(this)) {
            Usage u = Usage.read(this, watchedSince, System.currentTimeMillis());
            boolean wasMissing = missing;
            missing = !u.onScreen.contains(watched);
            if (missing) {
                Notices.manager(this).cancel(NOTICE);
                // Gone twice in a row means gone. Once can be our own pause screen on top of it.
                if (wasMissing) {
                    stopWatching();
                    return;
                }
            } else {
                Long spent = u.spent.get(watched);
                if (spent != null && spent >= target) nudge(spent);
            }
            lookAgain();
            return;
        }
        // Without screen-time access we can't see whether the app is still open. So this is one
        // plain timer, and it stays silent when the screen is off.
        boolean screenOn = getSystemService(PowerManager.class).isInteractive();
        if (screenOn && !onCall()) nudge(SystemClock.uptimeMillis() - watchedSinceUptime);
        watched = null;
    }

    private void nudge(long spentMs) {
        long minutes = Math.max(1, spentMs / 60_000);
        nudges = (int) (minutes / rules.nudgeMinutes);
        String hint = NowLine.hint(this);
        Notification n = Notices.builder(this, Notices.CH_TIME)
            .setLargeIcon(Sprite.tikk(12))
            .setContentTitle(minutes + (minutes == 1 ? " minute" : " minutes") + " gone in " + rules.apps.get(watched))
            .setContentText(hint == null ? "Still what you came for?" : hint)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setTimeoutAfter(NUDGE_SHOWN_MS)
            .setContentIntent(Notices.open(this, Notices.uri("open", "now")))
            .build();
        Notices.manager(this).notify(NOTICE, n);
    }

    @Override
    public void onInterrupt() {}

    @Override
    public void onDestroy() {
        stopWatching();
        running = null;
        super.onDestroy();
    }

    static boolean isOn(Context c) {
        String on = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return on != null && on.contains(c.getPackageName() + "/");
    }
}
