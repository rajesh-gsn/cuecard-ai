package ai.cuecard.app;

import android.content.Intent;
import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Launches the CueCard web app. When a link is shared to the app (YouTube app -> Share ->
 * CueCard AI) it opens the web app with ?url=<link>, which the web UI already understands.
 */
public class MainActivity extends LauncherActivity {
    private static final String BASE = "https://cuecard-api-948023159186.asia-south1.run.app/";
    private static final Pattern LINK = Pattern.compile("https?://\\S+");

    @Override
    protected Uri getLaunchingUrl() {
        Intent intent = getIntent();
        if (intent != null && Intent.ACTION_SEND.equals(intent.getAction())) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null) {
                Matcher m = LINK.matcher(text);
                String link = m.find() ? m.group() : null;
                Uri.Builder b = Uri.parse(BASE).buildUpon();
                if (link != null) b.appendQueryParameter("url", link);
                else b.appendQueryParameter("text", text);
                return b.build();
            }
        }
        return super.getLaunchingUrl();
    }
}
