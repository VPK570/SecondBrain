package app.secondbrain.mobile;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Home-screen widget with the current task, a live countdown and what comes next. */
public class NowWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        m.updateAppWidget(ids, build(c));
    }

    static void refresh(Context c) {
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, NowWidget.class), build(c));
    }

    private static RemoteViews build(Context c) {
        JSONObject now = NowLine.current(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_now);
        v.setImageViewBitmap(R.id.widget_mon, Sprite.tikk(10));
        v.setOnClickPendingIntent(R.id.widget_root, Notices.open(c, Notices.uri("open", "now")));
        long clock = now == null ? 0 : NowLine.clock(now);
        boolean ticking = clock > 0;
        v.setViewVisibility(R.id.widget_clock, ticking ? View.VISIBLE : View.GONE);
        if (now == null) {
            v.setTextViewText(R.id.widget_title, c.getString(R.string.widget_now_empty));
            v.setTextViewText(R.id.widget_next, c.getString(R.string.widget_open));
        } else {
            boolean upcoming = NowLine.upcoming(now);
            boolean timer = now.optBoolean("timer");
            String second = NowLine.second(c, now);
            v.setTextViewText(R.id.widget_title, (upcoming ? "Next: " : "") + now.optString("title"));
            v.setTextViewText(R.id.widget_next, second == null ? c.getString(R.string.widget_open) : second);
            v.setChronometerCountDown(R.id.widget_clock, !timer);
            // The widget's clock runs on "time since the phone started", not on the time of day.
            long base = SystemClock.elapsedRealtime() + clock - System.currentTimeMillis();
            v.setChronometer(R.id.widget_clock, base, timer ? "%s so far" : upcoming ? "in %s" : "%s left", ticking);
        }
        return v;
    }
}
