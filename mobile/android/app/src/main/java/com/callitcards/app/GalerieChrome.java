package com.callitcards.app;

import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia;
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/* « Choisir une photo » ouvre la galerie du téléphone (30/12/2026, Jérémie : « il me donne que accès à mes fichiers »).
   Par défaut, Capacitor demande un fichier quelconque de type image, et Android répond par son explorateur de fichiers.
   Ici, les champs qui n'acceptent que des images passent par le sélecteur de photos d'Android, sans autorisation à donner.
   Le reste ne change pas : appareil photo (capture), sauvegarde .json, import .csv… et les téléphones sans ce sélecteur. */
public class GalerieChrome extends BridgeWebChromeClient {
    private final Bridge pont;
    private final ActivityResultLauncher<PickVisualMediaRequest> une, plusieurs;
    private ValueCallback<Uri[]> attente = null;

    // À créer dans onCreate : Android refuse d'enregistrer ces retours une fois l'écran affiché
    public GalerieChrome(Bridge bridge) {
        super(bridge);
        pont = bridge;
        une = bridge.registerForActivityResult(new PickVisualMedia(), uri -> rendre(uri == null ? null : new Uri[] { uri }));
        plusieurs = bridge.registerForActivityResult(new PickMultipleVisualMedia(),
            uris -> rendre(uris == null || uris.isEmpty() ? null : uris.toArray(new Uri[0])));
    }

    @Override
    public boolean onShowFileChooser(WebView vue, ValueCallback<Uri[]> retour, FileChooserParams demande) {
        if (demande.isCaptureEnabled() || !seulementImages(demande.getAcceptTypes()) || !PickVisualMedia.isPhotoPickerAvailable(pont.getContext()))
            return super.onShowFileChooser(vue, retour, demande);
        rendre(null); // une demande restée sans réponse bloquerait les suivantes
        attente = retour;
        PickVisualMediaRequest images = new PickVisualMediaRequest.Builder().setMediaType(PickVisualMedia.ImageOnly.INSTANCE).build();
        try {
            (demande.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE ? plusieurs : une).launch(images);
            return true;
        } catch (RuntimeException e) { // sélecteur annoncé mais impossible à ouvrir : l'explorateur de fichiers, comme avant
            attente = null;
            return super.onShowFileChooser(vue, retour, demande);
        }
    }

    // Toujours répondre à la page, même sans photo : sinon le bouton ne réagit plus
    private void rendre(Uri[] photos) {
        ValueCallback<Uri[]> r = attente;
        attente = null;
        if (r != null) r.onReceiveValue(photos);
    }

    private static boolean seulementImages(String[] types) {
        if (types == null || types.length == 0) return false;
        for (String t : types) if (t == null || !t.trim().startsWith("image/")) return false;
        return true;
    }
}
