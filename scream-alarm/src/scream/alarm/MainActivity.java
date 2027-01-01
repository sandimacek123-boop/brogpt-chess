package scream.alarm;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
        AlarmReceiver.schedule(this);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        TextView text = new TextView(this);
        text.setText("Screams every day at 7:00");
        text.setTextSize(24);
        text.setGravity(Gravity.CENTER);
        root.addView(text);

        Intent scream = new Intent(this, ScreamService.class);
        root.addView(button("STOP", () -> stopService(scream)));
        root.addView(button("Test now", () -> startForegroundService(scream)));
        setContentView(root);
    }

    private Button button(String label, Runnable action) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(24);
        b.setOnClickListener(v -> action.run());
        return b;
    }
}
