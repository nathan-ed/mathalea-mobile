package fr.coopmaths.mathalea

import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    bordABord()
    super.onCreate(savedInstanceState)
    // Affichage bord à bord : Android ne réduit plus la page quand le clavier
    // s'ouvre, il la recouvre. Les barres d'actions du bas (Valider,
    // Enregistrer…) passaient dessous : un premier toucher pour fermer le
    // clavier, un second pour le bouton. La page s'arrête donc au-dessus du
    // clavier. La barre de navigation reste comptée par la page (--marge-bas,
    // marges.ts) : on retire sa hauteur pour ne pas la compter deux fois.
    val contenu = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(contenu) { vue, insets ->
      val clavier = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      val navigation = insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom
      vue.setPadding(0, 0, 0, if (clavier > 0) maxOf(0, clavier - navigation) else 0)
      insets
    }
  }

  /**
   * Affichage bord à bord. Android 15 et plus l'imposent (targetSdk ≥ 35) :
   * rien à faire. Avant, la page passe sous les barres du système ; leurs
   * couleurs (transparente, voile de lisibilité) viennent du thème
   * (themes.xml et colors.xml des dossiers values). Pas d'enableEdgeToEdge()
   * d'androidx : même dans sa dernière version (activity 1.13.0), il appelle
   * Window.setStatusBarColor et setNavigationBarColor, obsolètes depuis
   * Android 15, que la Play Console signale (ticket #5 de la forge).
   */
  private fun bordABord() {
    if (Build.VERSION.SDK_INT >= 35) return
    WindowCompat.setDecorFitsSystemWindows(window, false)
    // En paysage, la page passe aussi le long de l'encoche (marges.ts la compte)
    if (Build.VERSION.SDK_INT >= 30) {
      window.attributes = window.attributes.apply {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      }
    }
  }
}
