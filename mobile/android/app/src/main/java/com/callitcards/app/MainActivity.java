package com.callitcards.app;

import android.os.Bundle;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PartagePlugin.class); // photo reçue depuis « Partager » de la Galerie
        registerPlugin(BullePlugin.class); // bulle flottante du Mode Live
        registerPlugin(ThemePlugin.class); // thème des Réglages, pour l'écran d'ouverture
        super.onCreate(savedInstanceState);
        getBridge().getWebView().setWebChromeClient(new GalerieChrome(getBridge())); // « Choisir une photo » : la galerie, pas les fichiers
        getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.ouverture_fond)); // pas d'éclair clair en sombre avant la page
    }
}
