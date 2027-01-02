package com.callitcards.app;

import android.app.UiModeManager;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/* Thème choisi dans les Réglages (Auto, Clair, Sombre), donné au téléphone par natif.js : Android le garde et l'utilise
   dès l'écran d'ouverture suivant, avant que la page soit lue. Avant Android 12, l'ouverture suit le thème du téléphone. */
@CapacitorPlugin(name = "Theme")
public class ThemePlugin extends Plugin {
    @PluginMethod
    public void choisir(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            String t = call.getString("theme", "auto");
            int mode = "sombre".equals(t) ? UiModeManager.MODE_NIGHT_YES
                : "clair".equals(t) ? UiModeManager.MODE_NIGHT_NO
                : UiModeManager.MODE_NIGHT_AUTO; // pour une appli : suit de nouveau le téléphone
            UiModeManager m = (UiModeManager) getContext().getSystemService(Context.UI_MODE_SERVICE);
            if (m != null) m.setApplicationNightMode(mode);
        }
        call.resolve();
    }
}
