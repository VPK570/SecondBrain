package app.secondbrain.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import java.util.List;

/** Our own alarms and the notification buttons that work without opening the app. */
public class PhoneReceiver extends BroadcastReceiver {

    static final String PRESS = "app.secondbrain.mobile.PRESS";

    @Override
    public void onReceive(Context c, Intent intent) {
        Uri uri = intent.getData();
        if (uri == null || uri.getAuthority() == null) return;
        List<String> parts = uri.getPathSegments();
        String first = parts.isEmpty() ? "" : parts.get(0);
        String key = parts.size() < 2 ? "" : first + "/" + parts.get(1);
        switch (uri.getAuthority()) {
            case "ring" -> Reminders.ring(c, uri);
            case "again" -> Reminders.ringAgain(c, key);
            case "done" -> Reminders.done(c, key);
            case "snooze" -> Reminders.snooze(c, key);
            case "seen" -> Reminders.seen(c, key);
            case "swiped" -> Reminders.swiped(c, key);
            case "now-turn" -> NowLine.render(c);
            case "now-done" -> NowLine.press(c, "done", first);
            case "now-start" -> NowLine.press(c, "start", first);
            case "now-stop" -> NowLine.press(c, "stop", first);
            case "now-hide" -> NowLine.hide(c);
            case "new-day" -> HabitsWidget.refresh(c);
            default -> { }
        }
    }
}
