package com.callitcards.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.util.Base64;
import android.util.DisplayMetrics;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/* Bulle CallIt! : une pastille flottante par-dessus les autres applis (ex. un live eBay).
   La toucher ouvre un petit panneau qui affiche la page https://callitcards.com/#/bulle :
   on tape un numéro ou un nom de carte et la cote s'affiche. Tout le contenu du panneau est du code web,
   donc il se règle et s'améliore sans nouvelle version de l'appli.
   Rien n'est lu à l'écran sans l'utilisateur : « Mesurer la carte à l'écran » (04/12/2026) demande l'accord d'Android
   (« Partager l'écran », une seule appli ou tout l'écran), puis UNE image par toucher, envoyée à la page de la bulle
   qui mesure le centrage sur le téléphone. Aucune image n'est gardée ni envoyée ailleurs.
   Le panneau parle à l'appli par l'objet JavaScript « CallItBulleNatif » (réduire, fermer, taille, transparence). */
public class BulleService extends Service {
    static final String FERMER = "com.callitcards.app.BULLE_FERMER";
    static final String CAPTURE_REPONSE = "com.callitcards.app.BULLE_CAPTURE";
    private static final String CANAL = "bulle-ecran";
    static final String PAGE = "https://callitcards.com/#/bulle";
    static volatile boolean active = false;

    private WindowManager wm;
    private SharedPreferences prefs;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private ImageView pastille;
    private LinearLayout panneau;
    private WebView web;
    private WindowManager.LayoutParams lpPastille, lpPanneau;
    private boolean ouvert = false;
    // Partage d'écran (une fois accordé, il dure tant que la bulle est ouverte ou que l'utilisateur ne l'arrête pas)
    private MediaProjection projection;
    private VirtualDisplay ecran;
    private ImageReader lecteur;
    private boolean enCapture = false;
    /* « Lire le live » (10/12/2026) : tant qu'il est allumé, une image réduite de l'écran part vers la page de la bulle
       environ chaque seconde, seulement quand l'écran a changé et que la page a fini la précédente. La bulle reste visible :
       sa place est envoyée avec l'image pour que la page ne la prenne pas pour une carte. Rien n'est gardé ni envoyé ailleurs. */
    private boolean suivi = false, suiviDemande = false, pageOccupee = false;
    private long derniereEnvoi = 0;
    private int[] signature = null;
    private static final int SUIVI_MS = 900, SUIVI_LARGEUR = 720;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && FERMER.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        if (intent != null && CAPTURE_REPONSE.equals(intent.getAction())) { accord(intent); return START_NOT_STICKY; }
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY; }
        if (pastille == null) creer();
        else if (!ouvert) ouvrir();
        active = true;
        return START_NOT_STICKY;
    }

    private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics())); }
    private int typeFenetre() { return Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE; }

    @SuppressLint({"ClickableViewAccessibility", "SetJavaScriptEnabled", "JavascriptInterface"})
    private void creer() {
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        prefs = getSharedPreferences("bulle", MODE_PRIVATE);

        // Pastille ronde, déplaçable du doigt ; un simple toucher ouvre le panneau
        pastille = new ImageView(this);
        pastille.setImageResource(R.mipmap.ic_launcher_round);
        int t = dp(prefs.getBoolean("petite", false) ? 44 : 58);
        lpPastille = new WindowManager.LayoutParams(t, t, typeFenetre(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
        lpPastille.gravity = Gravity.TOP | Gravity.START;
        lpPastille.x = prefs.getInt("x", dp(8));
        lpPastille.y = prefs.getInt("y", dp(160));
        pastille.setOnTouchListener(new Glisser(lpPastille, true));
        wm.addView(pastille, lpPastille);

        // Panneau : une barre (pour le déplacer, réduire, fermer) + la page web de la bulle
        // La bulle ne prend le clavier que quand on la touche : un toucher ailleurs (ex. le champ
        // « Commenter » du live) le lui rend, sinon on ne pouvait plus écrire dans le live.
        panneau = new LinearLayout(this) {
            @Override public boolean dispatchTouchEvent(MotionEvent ev) {
                if (ev.getActionMasked() == MotionEvent.ACTION_OUTSIDE) { clavier(false); return false; }
                if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) clavier(true);
                return super.dispatchTouchEvent(ev);
            }
        };
        panneau.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable fond = new GradientDrawable();
        fond.setColor(Color.parseColor("#18181b")); fond.setCornerRadius(dp(16));
        panneau.setBackground(fond);
        panneau.setClipToOutline(true);
        LinearLayout barre = new LinearLayout(this);
        barre.setGravity(Gravity.CENTER_VERTICAL);
        barre.setPadding(dp(12), 0, dp(4), 0);
        TextView titre = new TextView(this);
        // Marque : « Call » blanc gras, « It! » vert CallIt! (vert du mode sombre, la barre est sombre)
        android.text.SpannableString nom = new android.text.SpannableString("⠿  CallIt!");
        nom.setSpan(new android.text.style.ForegroundColorSpan(Color.parseColor("#a3a39b")), 0, 1, 0);
        nom.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), 3, 10, 0);
        nom.setSpan(new android.text.style.ForegroundColorSpan(Color.parseColor("#4cc98a")), 7, 10, 0);
        titre.setText(nom);
        titre.setTextColor(Color.WHITE);
        titre.setTextSize(13);
        barre.addView(titre, new LinearLayout.LayoutParams(0, dp(36), 1f));
        titre.setGravity(Gravity.CENTER_VERTICAL);
        barre.addView(bouton("–", v -> reduire()), new LinearLayout.LayoutParams(dp(40), dp(36)));
        barre.addView(bouton("✕", v -> stopSelf()), new LinearLayout.LayoutParams(dp(40), dp(36)));
        panneau.addView(barre, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(36)));
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("callitcards.com".equals(u.getHost()) || "www.callitcards.com".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { }
                return true;
            }
        });
        web.addJavascriptInterface(new Pont(), "CallItBulleNatif");
        web.loadUrl(PAGE);
        panneau.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        int[] d = dimensions(prefs.getString("taille", "m"));
        lpPanneau = new WindowManager.LayoutParams(d[0], d[1], typeFenetre(),
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
        lpPanneau.gravity = Gravity.TOP | Gravity.START;
        lpPanneau.x = prefs.getInt("px", dp(12));
        lpPanneau.y = prefs.getInt("py", dp(90));
        lpPanneau.alpha = prefs.getFloat("alpha", 1f);
        lpPanneau.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
        titre.setOnTouchListener(new Glisser(lpPanneau, false));
        ouvrir();
    }

    private void clavier(boolean oui) {
        if (lpPanneau == null || panneau == null || panneau.getParent() == null) return;
        boolean a = (lpPanneau.flags & WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) == 0;
        if (a == oui) return;
        if (oui) lpPanneau.flags &= ~WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        else lpPanneau.flags |= WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        try { wm.updateViewLayout(panneau, lpPanneau); } catch (Exception e) { }
    }

    private TextView bouton(String t, View.OnClickListener l) {
        TextView b = new TextView(this);
        b.setText(t); b.setTextColor(Color.WHITE); b.setTextSize(18); b.setGravity(Gravity.CENTER);
        b.setOnClickListener(l);
        return b;
    }

    private int[] dimensions(String taille) {
        int w = getResources().getDisplayMetrics().widthPixels - dp(24);
        if ("s".equals(taille)) return new int[]{Math.min(w, dp(250)), dp(300)};
        if ("l".equals(taille)) return new int[]{Math.min(w, dp(340)), dp(520)};
        if ("live".equals(taille)) return new int[]{Math.min(w, dp(330)), dp(168)}; // « Lire le live » : bandeau compact
        if ("xl".equals(taille)) return new int[]{w, Math.round(getResources().getDisplayMetrics().heightPixels * 0.72f)}; // mesure du centrage
        return new int[]{Math.min(w, dp(300)), dp(400)};
    }

    private void ouvrir() {
        if (ouvert || panneau == null) return;
        if (panneau.getParent() == null) wm.addView(panneau, lpPanneau);
        panneau.setVisibility(View.VISIBLE);
        pastille.setVisibility(View.GONE);
        ouvert = true;
        web.evaluateJavascript("window.CallItBulle && window.CallItBulle.ouverte && window.CallItBulle.ouverte()", null);
    }
    private void reduire() {
        if (!ouvert) return;
        panneau.setVisibility(View.GONE);
        pastille.setVisibility(View.VISIBLE);
        ouvert = false;
    }

    /* Déplacer une fenêtre du doigt ; pour la pastille, un toucher sans déplacement l'ouvre */
    private class Glisser implements View.OnTouchListener {
        final WindowManager.LayoutParams lp; final boolean estPastille;
        int x0, y0; float tx, ty; boolean bouge;
        Glisser(WindowManager.LayoutParams lp, boolean estPastille) { this.lp = lp; this.estPastille = estPastille; }
        @Override public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: x0 = lp.x; y0 = lp.y; tx = e.getRawX(); ty = e.getRawY(); bouge = false; return true;
                case MotionEvent.ACTION_MOVE:
                    int dx = (int) (e.getRawX() - tx), dy = (int) (e.getRawY() - ty);
                    if (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6)) bouge = true;
                    if (bouge) { lp.x = Math.max(0, x0 + dx); lp.y = Math.max(0, y0 + dy); wm.updateViewLayout(estPastille ? pastille : panneau, lp); }
                    return true;
                case MotionEvent.ACTION_UP:
                    if (estPastille) { if (!bouge) ouvrir(); else prefs.edit().putInt("x", lp.x).putInt("y", lp.y).apply(); }
                    else prefs.edit().putInt("px", lp.x).putInt("py", lp.y).apply();
                    return true;
            }
            return false;
        }
    }

    /* Appelé par la page de la bulle (callitcards.com/#/bulle). Ne donne accès à rien d'autre que la fenêtre. */
    private class Pont {
        @JavascriptInterface public void reduire() { ui.post(BulleService.this::reduire); }
        @JavascriptInterface public void fermer() { ui.post(BulleService.this::stopSelf); }
        @JavascriptInterface public void taille(String t) {
            ui.post(() -> {
                String v = "s".equals(t) || "l".equals(t) || "xl".equals(t) || "live".equals(t) ? t : "m";
                if (!"xl".equals(v) && !"live".equals(v)) prefs.edit().putString("taille", v).apply(); // « xl » ne dure que le temps d'une mesure
                int[] d = dimensions(v); lpPanneau.width = d[0]; lpPanneau.height = d[1];
                if (panneau.getParent() != null) wm.updateViewLayout(panneau, lpPanneau);
            });
        }
        // « Lire le live » : hauteur du contenu de la page (px CSS = dp), + la barre du titre
        @JavascriptInterface public void hauteur(int h) {
            ui.post(() -> {
                if (lpPanneau == null) return;
                int v = Math.max(dp(80), Math.min(dp(420), dp(h) + dp(36)));
                if (Math.abs(lpPanneau.height - v) < dp(2)) return;
                lpPanneau.height = v;
                if (panneau.getParent() != null) wm.updateViewLayout(panneau, lpPanneau);
            });
        }
        @JavascriptInterface public void transparence(float a) {
            ui.post(() -> {
                float v = Math.max(0.5f, Math.min(1f, a));
                prefs.edit().putFloat("alpha", v).apply();
                lpPanneau.alpha = v; if (panneau.getParent() != null) wm.updateViewLayout(panneau, lpPanneau);
            });
        }
        @JavascriptInterface public void pastille(boolean petite) {
            ui.post(() -> {
                prefs.edit().putBoolean("petite", petite).apply();
                int t = dp(petite ? 44 : 58); lpPastille.width = t; lpPastille.height = t;
                wm.updateViewLayout(pastille, lpPastille);
            });
        }
        // Ouvre un écran de l'appli (ex. « #/carte/… ») par le lien callit://
        @JavascriptInterface public void ouvrirAppli(String hash) {
            ui.post(() -> {
                if (hash == null || !hash.startsWith("#/")) return;
                reduire();
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("callit://app" + hash), BulleService.this, MainActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            });
        }
        @JavascriptInterface public boolean estNatif() { return true; }
        // « Mesurer la carte à l'écran » : une image de l'écran, sans la bulle, renvoyée à la page (CallItBulle.capture)
        @JavascriptInterface public void capturer() { ui.post(BulleService.this::capturer); }
        @JavascriptInterface public boolean peutCapturer() { return lectureEcran(); }
        // « Lire le live » : images de l'écran en continu vers CallItBulle.image(…) ; la page répond pret() après chacune
        @JavascriptInterface public void suivre(boolean on) { ui.post(() -> suivreLive(on)); }
        @JavascriptInterface public void pret() { ui.post(() -> pageOccupee = false); }
        // « Nouvelle carte » : la prochaine image part même si l'écran n'a pas bougé (vendeur immobile)
        @JavascriptInterface public void encore() { ui.post(() -> signature = null); }
        @JavascriptInterface public boolean peutSuivre() { return lectureEcran(); }
    }

    // Faux dans la version construite sans partage d'écran (LECTURE_ECRAN=non dans build.gradle) : la page cache les boutons
    private boolean lectureEcran() {
        return Build.VERSION.SDK_INT >= 26
            && new Intent(this, CaptureActivity.class).resolveActivityInfo(getPackageManager(), 0) != null;
    }

    /* ---------- Mesurer la carte à l'écran ---------- */
    private void capturer() {
        if (enCapture) return;
        if (projection == null) {
            // Première fois (ou partage arrêté) : Android demande l'accord à l'utilisateur
            Intent i = new Intent(this, CaptureActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
            try { startActivity(i); } catch (Exception e) { renvoyer(null, "accord"); }
            return;
        }
        prendre();
    }

    private void accord(Intent intent) {
        int code = intent.getIntExtra("code", 0);
        Intent donnees = intent.getParcelableExtra("donnees");
        if (code != android.app.Activity.RESULT_OK || donnees == null) {
            if (suiviDemande) { suiviDemande = false; etatSuivi("refus"); } else renvoyer(null, "refus");
            return;
        }
        try {
            premierPlan();
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            projection = mpm.getMediaProjection(code, donnees);
            if (projection == null) { arreterPartage(); renvoyer(null, "refus"); return; }
            projection.registerCallback(new MediaProjection.Callback() {
                @Override public void onStop() { ui.post(() -> { boolean etait = suivi; arreterPartage(); if (etait) etatSuivi("arret"); }); }
            }, ui);
            DisplayMetrics m = getResources().getDisplayMetrics();
            lecteur = ImageReader.newInstance(m.widthPixels, m.heightPixels, PixelFormat.RGBA_8888, 2);
            ecran = projection.createVirtualDisplay("callit-bulle", m.widthPixels, m.heightPixels, m.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, lecteur.getSurface(), null, ui);
            // L'accord vient d'être donné : on prend l'image tout de suite (l'utilisateur a touché « Mesurer »),
            // ou on commence à lire le live (« Lire le live »)
            if (suiviDemande) { suiviDemande = false; demarrerSuivi(); }
            else ui.postDelayed(this::prendre, 500);
        } catch (Exception e) { arreterPartage(); renvoyer(null, "erreur"); }
    }

    private void premierPlan() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null)
            nm.createNotificationChannel(new NotificationChannel(CANAL, "Bulle CallIt!", NotificationManager.IMPORTANCE_LOW));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
        Notification n = suiviDemande
            ? b.setSmallIcon(R.drawable.ic_stat_callit).setContentTitle("CallIt! lit la carte du live")
                .setContentText("Les images restent sur ton téléphone. Touche ⏸ dans la bulle pour arrêter.").setOngoing(true).build()
            : b.setSmallIcon(R.drawable.ic_stat_callit).setContentTitle("CallIt! mesure la carte à l'écran")
                .setContentText("Une image seulement quand tu touches « Mesurer ». Rien n'est gardé.").setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        else startForeground(42, n);
    }

    // Une image : la bulle se cache le temps de la prise, pour ne pas se voir elle-même
    private void prendre() {
        if (lecteur == null) { renvoyer(null, "erreur"); return; }
        enCapture = true;
        if (pastille != null) pastille.setVisibility(View.INVISIBLE);
        if (panneau != null) panneau.setVisibility(View.INVISIBLE);
        try { Image vieille = lecteur.acquireLatestImage(); if (vieille != null) vieille.close(); } catch (Exception e) { }
        ui.postDelayed(() -> lire(0), 350);
    }

    private void lire(int essai) {
        Image im = null;
        try { im = lecteur != null ? lecteur.acquireLatestImage() : null; } catch (Exception e) { }
        if (im == null && essai < 6) { ui.postDelayed(() -> lire(essai + 1), 150); return; }
        String data = null;
        if (im != null) {
            try {
                Image.Plane p = im.getPlanes()[0];
                ByteBuffer buf = p.getBuffer();
                int w = im.getWidth(), h = im.getHeight(), px = p.getPixelStride(), ligne = p.getRowStride();
                Bitmap large = Bitmap.createBitmap(ligne / px, h, Bitmap.Config.ARGB_8888);
                large.copyPixelsFromBuffer(buf);
                Bitmap bmp = Bitmap.createBitmap(large, 0, 0, w, h);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, 92, out);
                data = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                if (bmp != large) bmp.recycle();
                large.recycle();
            } catch (Exception e) { data = null; }
            finally { im.close(); }
        }
        enCapture = false;
        if (panneau != null) panneau.setVisibility(View.VISIBLE);
        if (!ouvert) ouvrir(); else if (pastille != null) pastille.setVisibility(View.GONE);
        renvoyer(data, data == null ? "erreur" : null);
    }

    private void renvoyer(String data, String erreur) {
        if (web == null) return;
        if (!ouvert) ouvrir();
        String js = "window.CallItBulle && window.CallItBulle.capture && window.CallItBulle.capture("
            + (data == null ? "null" : "'" + data + "'") + "," + (erreur == null ? "null" : "'" + erreur + "'") + ")";
        web.evaluateJavascript(js, null);
    }

    /* ---------- Lire le live ---------- */
    private void suivreLive(boolean on) {
        if (!on) { suivi = false; suiviDemande = false; arreterPartage(); etatSuivi("arret"); return; }
        if (suivi) return;
        if (projection == null) {
            suiviDemande = true;
            Intent i = new Intent(this, CaptureActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
            try { startActivity(i); } catch (Exception e) { suiviDemande = false; etatSuivi("erreur"); }
            return;
        }
        demarrerSuivi();
    }

    private void demarrerSuivi() {
        suivi = true; pageOccupee = false; signature = null; derniereEnvoi = 0;
        etatSuivi("marche");
        ui.postDelayed(this::tour, 400);
    }

    private final Runnable tourR = this::tour;
    private void tour() {
        if (!suivi || lecteur == null) return;
        long now = System.currentTimeMillis();
        // La page lit encore l'image précédente : on attend (au plus 8 s, au cas où elle n'aurait pas répondu)
        if (pageOccupee && now - derniereEnvoi < 8000) { ui.postDelayed(tourR, 250); return; }
        Image im = null;
        try { im = lecteur.acquireLatestImage(); } catch (Exception e) { }
        if (im != null) {
            try { envoyerImage(im); } catch (Exception e) { } finally { im.close(); }
        }
        ui.postDelayed(tourR, SUIVI_MS);
    }

    private void envoyerImage(Image im) {
        Image.Plane p = im.getPlanes()[0];
        int w = im.getWidth(), h = im.getHeight(), px = p.getPixelStride(), ligne = p.getRowStride();
        Bitmap large = Bitmap.createBitmap(ligne / px, h, Bitmap.Config.ARGB_8888);
        large.copyPixelsFromBuffer(p.getBuffer());
        Bitmap net = Bitmap.createBitmap(large, 0, 0, w, h);
        float k = Math.min(1f, SUIVI_LARGEUR / (float) w);
        Bitmap bmp = k < 1f ? Bitmap.createScaledBitmap(net, Math.round(w * k), Math.round(h * k), true) : net;
        // Écran presque pareil qu'à l'image précédente (même carte, rien ne bouge) : inutile de relire
        int[] sig = signatureDe(bmp);
        boolean pareil = signature != null && ecart(sig, signature) < 6;
        if (!pareil) {
            signature = sig;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 85, out);
            String data = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
            pageOccupee = true; derniereEnvoi = System.currentTimeMillis();
            // Place de la bulle sur l'écran (en parts de l'écran), pour que la page l'ignore
            String zone = zoneBulle(w, h);
            web.evaluateJavascript("window.CallItBulle && window.CallItBulle.image && window.CallItBulle.image('" + data + "'," + zone + ")", null);
        }
        if (bmp != net) bmp.recycle();
        if (net != large) net.recycle();
        large.recycle();
    }

    // 8 × 16 gris moyens de l'image
    private int[] signatureDe(Bitmap b) {
        Bitmap t = Bitmap.createScaledBitmap(b, 8, 16, true);
        int[] px = new int[128], g = new int[128];
        t.getPixels(px, 0, 8, 0, 0, 8, 16);
        for (int i = 0; i < 128; i++) { int c = px[i]; g[i] = (((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255)) / 3; }
        t.recycle();
        return g;
    }
    private int ecart(int[] a, int[] b) { long s = 0; for (int i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return (int) (s / a.length); }

    private String zoneBulle(int w, int h) {
        View v = ouvert ? panneau : pastille;
        if (v == null || v.getVisibility() != View.VISIBLE) return "null";
        int[] o = new int[2]; v.getLocationOnScreen(o);
        return String.format(java.util.Locale.ROOT, "[%.4f,%.4f,%.4f,%.4f]",
            o[0] / (float) w, o[1] / (float) h, (o[0] + v.getWidth()) / (float) w, (o[1] + v.getHeight()) / (float) h);
    }

    private void etatSuivi(String etat) {
        if (web == null) return;
        if (!ouvert) ouvrir();
        web.evaluateJavascript("window.CallItBulle && window.CallItBulle.suivi && window.CallItBulle.suivi('" + etat + "')", null);
    }

    private void arreterPartage() {
        suivi = false; ui.removeCallbacks(tourR);
        try { if (ecran != null) ecran.release(); } catch (Exception e) { }
        try { if (lecteur != null) lecteur.close(); } catch (Exception e) { }
        try { if (projection != null) projection.stop(); } catch (Exception e) { }
        ecran = null; lecteur = null; projection = null; enCapture = false;
        try { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true); } catch (Exception e) { }
        if (pastille != null && !ouvert) pastille.setVisibility(View.VISIBLE);
    }

    @Override
    public void onDestroy() {
        arreterPartage();
        active = false;
        try { if (pastille != null && pastille.getParent() != null) wm.removeView(pastille); } catch (Exception e) { }
        try { if (panneau != null && panneau.getParent() != null) wm.removeView(panneau); } catch (Exception e) { }
        if (web != null) { web.removeJavascriptInterface("CallItBulleNatif"); web.destroy(); }
        super.onDestroy();
    }
}
