const { withMainActivity } = require('expo/config-plugins');

// Android only, in a foreground native build. Expo Go cannot install activity overrides.
// Observe the first key-down only. Leave system volume and accessibility handling intact.
const handler = `
  override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
    val volumeKey = event.keyCode == android.view.KeyEvent.KEYCODE_VOLUME_DOWN ||
        event.keyCode == android.view.KeyEvent.KEYCODE_VOLUME_UP
    if (volumeKey && event.action == android.view.KeyEvent.ACTION_DOWN &&
        event.repeatCount == 0 && hasWindowFocus()) {
      (application as? com.facebook.react.ReactApplication)?.reactHost?.currentReactContext
        ?.emitDeviceEvent("NavidoorVolumePress", null)
    }
    return super.dispatchKeyEvent(event)
  }
`;

function addShortcut(source) {
  if (source.includes('NavidoorVolumePress')) return source;
  // Upgrade previously generated Expo projects without requiring a clean prebuild.
  if (source.includes('NavidoorVolumeDown')) {
    return source.replace(/  private var lastVolumeDownAt[\s\S]*?return super\.dispatchKeyEvent\(event\)\r?\n  }/, handler.trimEnd().slice(1));
  }
  const anchor = /class MainActivity\s*:\s*ReactActivity\(\)\s*\{/;
  if (!anchor.test(source)) throw new Error('Expected the Expo Kotlin MainActivity');
  return source.replace(anchor, match => match + handler);
}

module.exports = config => withMainActivity(config, mod => {
  mod.modResults.contents = addShortcut(mod.modResults.contents);
  return mod;
});
module.exports.addShortcut = addShortcut;
