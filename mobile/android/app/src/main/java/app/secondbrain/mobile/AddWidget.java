package app.secondbrain.mobile;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

/** A one-tap button that opens the app ready to write something down. */
public class AddWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_add);
        v.setOnClickPendingIntent(R.id.widget_root, Notices.open(c, Notices.uri("open", "add")));
        m.updateAppWidget(ids, v);
    }
}
