package com.truelytech.habitency;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;
import android.os.Build;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.core.view.WindowCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.graphics.Insets;
import android.view.View;

import com.truelytech.habitency.plugins.UpdateInstallerPlugin;
import com.truelytech.habitency.plugins.PomodoroForegroundPlugin;

public class MainActivity extends BridgeActivity {
	@Override
	public void onCreate(Bundle savedInstanceState) {
		// Edge-to-edge is enforced on Android 15+ (targetSdk 36), so
		// setDecorFitsSystemWindows(true) no longer keeps content below the
		// status bar/notch, and the WebView reports env(safe-area-inset-*)
		// as 0. We therefore pad the WebView by the real system-bar +
		// display-cutout insets after super.onCreate (see below).
		WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
			WindowManager.LayoutParams lp = getWindow().getAttributes();
			lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
			getWindow().setAttributes(lp);
		}

		super.onCreate(savedInstanceState);

		registerPlugin(UpdateInstallerPlugin.class);
		registerPlugin(PomodoroForegroundPlugin.class);

		// Keep WebView in memory and prevent it from being destroyed
		if (this.bridge != null && this.bridge.getWebView() != null) {
			WebView webView = this.bridge.getWebView();
			webView.getSettings().setDomStorageEnabled(true);
			webView.getSettings().setDatabaseEnabled(true);
			webView.setWebContentsDebuggingEnabled(true);

			// Pad the WebView container by status-bar / notch / nav-bar
			// insets so the top UI never hides under the cutout.
			View container = (View) webView.getParent();
			View target = container != null ? container : webView;
			ViewCompat.setOnApplyWindowInsetsListener(target, (v, windowInsets) -> {
				Insets bars = windowInsets.getInsets(
					WindowInsetsCompat.Type.systemBars()
						| WindowInsetsCompat.Type.displayCutout());
				v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
				return WindowInsetsCompat.CONSUMED;
			});
			ViewCompat.requestApplyInsets(target);
		}
	}

	@Override
	public void onSaveInstanceState(Bundle outState) {
		super.onSaveInstanceState(outState);
		// Save WebView state to prevent refresh
		if (this.bridge != null && this.bridge.getWebView() != null) {
			this.bridge.getWebView().saveState(outState);
		}
	}

	@Override
	public void onRestoreInstanceState(Bundle savedInstanceState) {
		super.onRestoreInstanceState(savedInstanceState);
		// Restore WebView state
		if (this.bridge != null && this.bridge.getWebView() != null && savedInstanceState != null) {
			this.bridge.getWebView().restoreState(savedInstanceState);
		}
	}

	@Override
	public void onPause() {
		super.onPause();
		// Don't pause WebView timers to keep Pomodoro running
		if (this.bridge != null && this.bridge.getWebView() != null) {
			this.bridge.getWebView().onResume();
		}
	}
}
