// Android: hızlı ayarlar kutucuğu ve uygulama kısayolu. İkisi de uygulamayı izsiz://clip ile açar;
// uygulama panoyu temizleyip hemen geri çekilir. (Android 10'dan beri arka plandaki uygulamalar panoyu okuyamaz.)
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KOTLIN = (pkg) => `package ${pkg}

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

class ClipTileService : TileService() {
  override fun onStartListening() {
    qsTile?.apply { state = Tile.STATE_INACTIVE; updateTile() }
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  override fun onClick() {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("izsiz://clip"), this, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (Build.VERSION.SDK_INT >= 34) {
      startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}
`;

const ICON = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF" android:pathData="M19,3h-4.18C14.4,1.84 13.3,1 12,1s-2.4,0.84 -2.82,2H5C3.9,3 3,3.9 3,5v15c0,1.1 0.9,2 2,2h14c1.1,0 2,-0.9 2,-2V5C21,3.9 20.1,3 19,3zM12,3c0.55,0 1,0.45 1,1s-0.45,1 -1,1 -1,-0.45 -1,-1S11.45,3 12,3zM10,18l-4,-4 1.41,-1.41L10,15.17l6.59,-6.59L18,10 10,18z"/>
</vector>
`;

const STRINGS = (label) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="clip_tile">${label}</string>
</resources>
`;

const SHORTCUTS = (pkg) => `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut android:shortcutId="clip" android:enabled="true" android:icon="@mipmap/ic_launcher" android:shortcutShortLabel="@string/clip_tile">
    <intent android:action="android.intent.action.VIEW" android:data="izsiz://clip" android:targetPackage="${pkg}" android:targetClass="${pkg}.MainActivity"/>
  </shortcut>
</shortcuts>
`;

module.exports = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== '.ClipTileService');
    app.service.push({
      $: {
        'android:name': '.ClipTileService', 'android:exported': 'true', 'android:icon': '@drawable/ic_clip_tile',
        'android:label': '@string/clip_tile', 'android:permission': 'android.permission.BIND_QUICK_SETTINGS_TILE',
      },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.service.quicksettings.action.QS_TILE' } }] }],
    });
    const main = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    main['meta-data'] = (main['meta-data'] || []).filter((m) => m.$['android:name'] !== 'android.app.shortcuts');
    main['meta-data'].push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } });
    return cfg;
  });
  return withDangerousMod(config, ['android', (cfg) => {
    const pkg = cfg.android.package;
    const main = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main');
    const write = (p, data) => {
      fs.mkdirSync(path.dirname(path.join(main, p)), { recursive: true });
      fs.writeFileSync(path.join(main, p), data);
    };
    write(`java/${pkg.replace(/\./g, '/')}/ClipTileService.kt`, KOTLIN(pkg));
    write('res/drawable/ic_clip_tile.xml', ICON);
    write('res/values/clip_strings.xml', STRINGS('Clean clipboard'));
    write('res/values-tr/clip_strings.xml', STRINGS('Panoyu temizle'));
    write('res/xml/shortcuts.xml', SHORTCUTS(pkg));
    return cfg;
  }]);
};
