package com.callitcards.app;

import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Bundle;

/* Fenêtre invisible qui demande à Android l'accord « Partager l'écran » pour la bulle (mesurer la carte affichée
   dans une autre appli, ex. une annonce eBay). Android montre son propre écran de choix : « Une seule appli »
   ou « Tout l'écran ». La réponse est passée à la bulle, puis cette fenêtre se ferme. */
public class CaptureActivity extends Activity {
    static final int DEMANDE = 7;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        try { startActivityForResult(mpm.createScreenCaptureIntent(), DEMANDE); }
        catch (Exception e) { renvoyer(RESULT_CANCELED, null); }
    }

    @Override
    protected void onActivityResult(int demande, int code, Intent donnees) {
        super.onActivityResult(demande, code, donnees);
        if (demande == DEMANDE) renvoyer(code, donnees);
    }

    private void renvoyer(int code, Intent donnees) {
        Intent i = new Intent(this, BulleService.class).setAction(BulleService.CAPTURE_REPONSE)
            .putExtra("code", code);
        if (donnees != null) i.putExtra("donnees", donnees);
        startService(i);
        finish();
        overridePendingTransition(0, 0);
    }
}
