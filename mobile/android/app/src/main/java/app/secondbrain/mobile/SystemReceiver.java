package app.secondbrain.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Android forgets alarms and the Now line when the phone restarts, so both are set again. */
public class SystemReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent intent) {
        Reminders.restore(c);
        NowLine.render(c);
        HabitsWidget.refresh(c);
    }
}
