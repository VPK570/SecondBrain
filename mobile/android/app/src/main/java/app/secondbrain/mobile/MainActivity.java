package app.secondbrain.mobile;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.Map;

/** The web screens. PhoneToolsPlugin gives them the phone's features. */
public class MainActivity extends BridgeActivity {

    /** Sent by our notifications and widgets, with an address that says what to open. */
    static final String OPEN = "app.secondbrain.mobile.OPEN";

    @Override
    protected void onCreate(Bundle state) {
        registerPlugin(PhoneToolsPlugin.class);
        // Android hands the same intent over again when it rebuilds the app or it is opened from
        // Recents. The shared text or the pressed button was dealt with the first time.
        boolean again = state != null || (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (again) setIntent(new Intent(Intent.ACTION_MAIN));
        super.onCreate(state);
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        if (getBridge() != null) getBridge().setWebViewClient(new Pages(getBridge()));

        // Back goes one step back in the page's history. An open sheet is a step of its own there (see
        // src/components/retro/sheetHistory.ts), so it closes first. The first page leaves the app, and
        // so does the sign-in page: the pages before it would only send you back to it.
        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    WebView web = getBridge() == null ? null : getBridge().getWebView();
                    String url = web == null ? null : web.getUrl();
                    boolean signIn = url != null && "/login".equals(Uri.parse(url).getPath());
                    if (web != null && web.canGoBack() && !signIn) web.goBack();
                    else moveTaskToBack(true);
                }
            }
        );
    }

    /**
     * Next.js exports the page /tasks as the file tasks.html. Capacitor answers every address without
     * a dot with index.html, which would show Today at every address after a full page load.
     */
    private static final class Pages extends BridgeWebViewClient {

        private final Bridge bridge;

        Pages(Bridge bridge) {
            super(bridge);
            this.bridge = bridge;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            String last = url.getLastPathSegment();
            boolean page = bridge.getHost().equalsIgnoreCase(url.getHost())
                && last != null
                && !last.contains(".")
                && !path.startsWith("/_");
            if (!page) return super.shouldInterceptRequest(view, request);
            String file = path.replaceAll("/+$", "") + ".html";
            WebResourceResponse found = super.shouldInterceptRequest(view, new Moved(request, url.buildUpon().path(file).build()));
            if (found != null && found.getStatusCode() != 404) return found;
            return super.shouldInterceptRequest(view, new Moved(request, url.buildUpon().path("/404.html").build()));
        }
    }

    /** The same request for another file. */
    private static final class Moved implements WebResourceRequest {

        private final WebResourceRequest original;
        private final Uri url;

        Moved(WebResourceRequest original, Uri url) {
            this.original = original;
            this.url = url;
        }

        @Override
        public Uri getUrl() {
            return url;
        }

        @Override
        public boolean isForMainFrame() {
            return original.isForMainFrame();
        }

        @Override
        public boolean isRedirect() {
            return original.isRedirect();
        }

        @Override
        public boolean hasGesture() {
            return original.hasGesture();
        }

        @Override
        public String getMethod() {
            return original.getMethod();
        }

        @Override
        public Map<String, String> getRequestHeaders() {
            return original.getRequestHeaders();
        }
    }
}
