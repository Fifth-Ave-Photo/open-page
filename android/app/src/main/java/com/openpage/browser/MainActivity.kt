package com.openpage.browser

import android.app.UiModeManager
import android.content.Intent
import android.os.Build
import androidx.compose.runtime.LaunchedEffect
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import com.openpage.browser.ui.BrowserScreen
import com.openpage.browser.ui.OpenPageTheme

class MainActivity : ComponentActivity() {
    private lateinit var store: BrowserStore
    private lateinit var pool: WebPool
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        fileCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        store = (application as OpenPageApp).store
        pool = WebPool(this, store, lifecycleScope)
        store.web = pool
        pool.filePicker = { intent, cb ->
            fileCallback?.onReceiveValue(null)
            fileCallback = cb
            try { pickFiles.launch(intent); true } catch (e: Exception) { fileCallback = null; cb.onReceiveValue(null); false }
        }
        if (savedInstanceState == null) handle(intent)
        setContent {
            val theme = store.settings.theme
            val skin = store.settings.skin
            LaunchedEffect(theme, skin) { applyNightMode(if (skin != Skin.NONE) (if (skin.dark) AppTheme.DARK else AppTheme.LIGHT) else theme) }
            OpenPageTheme(theme, store.settings.skin) { BrowserScreen(store, pool) }
        }
    }

    /** Lets pages see the app's Light/Dark choice (prefers-color-scheme) on Android 12 and later. */
    private fun applyNightMode(t: AppTheme) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        val mode = when (t) { AppTheme.SYSTEM -> UiModeManager.MODE_NIGHT_AUTO; AppTheme.LIGHT -> UiModeManager.MODE_NIGHT_NO; AppTheme.DARK -> UiModeManager.MODE_NIGHT_YES }
        getSystemService(UiModeManager::class.java)?.setApplicationNightMode(mode)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    private fun handle(i: Intent?) {
        i ?: return
        when (i.action) {
            Intent.ACTION_VIEW -> { store.openExternal(i.data, null); if (i.data?.scheme == "openpage" && i.data?.host == "test") return }
            Intent.ACTION_WEB_SEARCH -> store.openExternal(null, i.getStringExtra("query"))
            Intent.ACTION_SEND -> store.openExternal(null, i.getStringExtra(Intent.EXTRA_TEXT))
            else -> return
        }
        store.closeOverlays++
    }

    override fun onPause() {
        super.onPause()
        store.saveNow()
        android.webkit.CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        if (store.web === pool) store.web = null
        pool.destroyAll()
        super.onDestroy()
    }
}
