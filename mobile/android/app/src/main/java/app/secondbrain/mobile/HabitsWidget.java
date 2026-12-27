package app.secondbrain.mobile;

import android.app.AlarmManager;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/** Home-screen widget with today's habits: how many are done and which are left. */
public class HabitsWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        m.updateAppWidget(ids, build(c));
        wakeAtMidnight(c);
    }

    /** names: the habits that are left today. */
    static void set(Context c, int done, int total, JSONArray names) {
        synchronized (Store.LOCK) {
            Store.save(c, Store.HABITS, Store.of("day", LocalDate.now().toString(), "done", done, "total", total, "names", names));
        }
        refresh(c);
    }

    static void refresh(Context c) {
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, HabitsWidget.class), build(c));
        wakeAtMidnight(c);
    }

    /** Yesterday's numbers must not stay up. This does not need to be on the second. */
    private static void wakeAtMidnight(Context c) {
        long midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        c.getSystemService(AlarmManager.class).set(AlarmManager.RTC, midnight + 1000, Notices.press(c, Notices.uri("new-day")));
    }

    private static RemoteViews build(Context c) {
        JSONObject h = Store.map(c, Store.HABITS);
        int total = h.optInt("total");
        int done = Math.min(h.optInt("done"), total);
        boolean today = LocalDate.now().toString().equals(h.optString("day"));
        String title;
        String text;
        int growth;
        if (total == 0) {
            title = c.getString(R.string.widget_habits_empty);
            text = c.getString(R.string.widget_open);
            growth = 0;
        } else if (!today) {
            title = "New day, " + total + (total == 1 ? " habit" : " habits");
            text = c.getString(R.string.widget_open);
            growth = 0;
        } else if (done == total) {
            title = "All " + total + " done today";
            text = "Potto is in bloom.";
            growth = 2;
        } else {
            title = done + " of " + total + " habits done";
            text = join(h.optJSONArray("names"));
            growth = done == 0 ? 0 : 1;
        }
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_habits);
        v.setImageViewBitmap(R.id.widget_mon, Sprite.potto(growth, 10));
        v.setTextViewText(R.id.widget_title, title);
        v.setTextViewText(R.id.widget_next, text);
        v.setOnClickPendingIntent(R.id.widget_root, Notices.open(c, Notices.uri("open", "habits")));
        return v;
    }

    private static String join(JSONArray names) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; names != null && i < names.length() && i < 8; i++) {
            if (out.length() > 0) out.append(", ");
            out.append(names.optString(i));
        }
        return out.toString();
    }
}
