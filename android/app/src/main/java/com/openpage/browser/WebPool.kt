package com.openpage.browser

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Environment
import android.os.Message
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val DESKTOP_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36"
private const val PRIVATE_PROFILE = "open-page-private"

/** One live page: its WebView plus the state the toolbar shows. */
@SuppressLint("SetJavaScriptEnabled")
class WebTab(val id: String, val isPrivate: Boolean, private val pool: WebPool, ctx: Context) {
    val webView = WebView(ctx)

    var url by mutableStateOf<String?>(null)
    var title by mutableStateOf("")
    var progress by mutableIntStateOf(0)
    var isLoading by mutableStateOf(false)
    var canGoBack by mutableStateOf(false)
    var canGoForward by mutableStateOf(false)
    var translatedTo by mutableStateOf<String?>(null)
    var translating by mutableStateOf(false)
    var desktopSite by mutableStateOf(false)
    var snapshot by mutableStateOf<ImageBitmap?>(null)
    var findMatches by mutableIntStateOf(0)
    var findIndex by mutableIntStateOf(0)

    @Volatile private var pageHost: String? = null
    @Volatile private var shieldActive = true
    private var translateJob: Job? = null

    init {
        if (isPrivate && WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            ProfileStore.getInstance().getOrCreateProfile(PRIVATE_PROFILE)
            WebViewCompat.setProfile(webView, PRIVATE_PROFILE)
        }
        webView.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = true
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = false
            builtInZoomControls = true
            displayZoomControls = false
            loadWithOverviewMode = true
            useWideViewPort = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            if (isPrivate) cacheMode = WebSettings.LOAD_NO_CACHE
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)
        webView.webViewClient = Client()
        webView.webChromeClient = Chrome()
        webView.setFindListener { active, matches, done -> if (done) { findIndex = if (matches == 0) 0 else active + 1; findMatches = matches } }
        webView.setDownloadListener { u, ua, cd, mime, _ -> pool.download(u, ua, cd, mime, isPrivate) }
        webView.setOnLongClickListener {
            val r = webView.hitTestResult
            val link = when (r.type) {
                WebView.HitTestResult.SRC_ANCHOR_TYPE, WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE -> r.extra
                else -> null
            }
            if (r.type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) {
                // the hit test gives the image; ask the page for the link around it
                val h = android.os.Handler(android.os.Looper.getMainLooper()) { m ->
                    val href = m.data.getString("url") ?: link
                    if (href != null && URLUtil.isNetworkUrl(href)) pool.linkMenu = LinkMenu(href, isPrivate)
                    true
                }
                webView.requestFocusNodeHref(h.obtainMessage())
                return@setOnLongClickListener true
            }
            if (link != null && URLUtil.isNetworkUrl(link)) { pool.linkMenu = LinkMenu(link, isPrivate); true } else false
        }
    }

    private fun sync() {
        url = webView.url?.takeUnless { it.startsWith("data:") }
        title = webView.title ?: ""
        canGoBack = webView.canGoBack(); canGoForward = webView.canGoForward()
        pool.store.update(id, url, webView.title)
    }

    fun load(u: String) {
        val h = hostOf(u)
        pageHost = h; shieldActive = PageShield.activeFor(h)
        webView.loadUrl(u)
    }

    fun reload() { shieldActive = PageShield.activeFor(pageHost); webView.reload() }

    fun takeSnapshot() {
        val w = webView.width; val h = webView.height
        if (w <= 0 || h <= 0 || !webView.isAttachedToWindow) return
        val scale = 360f / w
        val bmp = Bitmap.createBitmap(360, (h * scale).toInt().coerceAtLeast(1), Bitmap.Config.RGB_565)
        val c = Canvas(bmp); c.scale(scale, scale); c.translate(-webView.scrollX.toFloat(), -webView.scrollY.toFloat())
        runCatching { webView.draw(c) }.onSuccess { snapshot = bmp.asImageBitmap() }
    }

    // region Translate
    fun translate(lang: String) {
        translatedTo = lang; translating = true
        translateJob?.cancel()
        translateJob = pool.scope.launch {
            val ok = Translator.translateNew(webView, lang)
            translating = false
            if (!ok) { translatedTo = null; return@launch }
            // keep translating text that appears later
            while (true) {
                delay(1500)
                val l = translatedTo ?: return@launch
                Translator.translateNew(webView, l)
            }
        }
    }
    fun showOriginal() {
        translateJob?.cancel(); translatedTo = null
        pool.scope.launch { Translator.showOriginal(webView) }
    }
    // endregion

    fun setDesktop(on: Boolean) {
        desktopSite = on
        webView.settings.userAgentString = if (on) DESKTOP_UA else null
        webView.reload()
    }

    fun find(q: String) { if (q.isEmpty()) { webView.clearMatches(); findMatches = 0; findIndex = 0 } else webView.findAllAsync(q) }
    fun findNext(forward: Boolean) = webView.findNext(forward)
    fun endFind() { webView.clearMatches(); findMatches = 0; findIndex = 0 }

    fun destroy() {
        translateJob?.cancel()
        webView.stopLoading()
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.destroy()
    }

    private fun injectShieldCss(view: WebView) {
        if (shieldActive) PageShield.hideScript()?.let { view.evaluateJavascript(it, null) }
    }

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val host = request.url.host
            if (request.isForMainFrame) {
                pageHost = host; shieldActive = PageShield.activeFor(host)
                return null
            }
            if (shieldActive && PageShield.shouldBlock(host, pageHost)) return PageShield.blockedResponse()
            return null
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val u = request.url
            val scheme = u.scheme?.lowercase() ?: return false
            if (scheme in setOf("http", "https", "about", "data", "blob", "file", "javascript")) return false
            return pool.openOutside(u)
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            isLoading = true
            if (translatedTo != null) translateJob?.cancel()
            sync()
        }

        override fun onPageCommitVisible(view: WebView, url: String?) { injectShieldCss(view) }

        override fun onPageFinished(view: WebView, url: String?) {
            isLoading = false
            injectShieldCss(view)
            sync()
            val u = view.url
            if (u != null && !isPrivate && !u.startsWith("data:")) pool.store.addHistory(u, view.title ?: "")
            translatedTo?.let { translate(it) }
            view.postDelayed({ takeSnapshot() }, 800)   // for the tab switcher's preview
        }

        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) { sync() }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            if (error.errorCode == ERROR_UNKNOWN && error.description.contains("ERR_ABORTED")) return
            val failing = request.url.toString()
            view.loadDataWithBaseURL(failing, pool.errorPage(error.description.toString(), failing), "text/html", "utf-8", failing)
        }

        override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
            pool.rendererGone(this@WebTab)
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onProgressChanged(view: WebView, newProgress: Int) { progress = newProgress; isLoading = newProgress < 100 }
        override fun onReceivedTitle(view: WebView, t: String?) { sync() }

        /** Links that open a new window open in a new tab; pop-ups the user didn't tap for are blocked. */
        override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
            if (!isUserGesture) return false
            val t = pool.store.newTab(null, privately = isPrivate)
            val wt = pool.tab(t.id)
            (resultMsg.obj as WebView.WebViewTransport).webView = wt.webView
            resultMsg.sendToTarget()
            return true
        }
        override fun onCloseWindow(window: WebView) { pool.store.close(id) }

        override fun onShowCustomView(view: View, callback: CustomViewCallback) { pool.fullscreen = FullscreenView(view, callback) }
        override fun onHideCustomView() { pool.fullscreen = null }

        override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean =
            pool.chooseFiles(params.createIntent(), cb)
    }
}

data class LinkMenu(val url: String, val fromPrivate: Boolean)
data class FullscreenView(val view: View, val callback: WebChromeClient.CustomViewCallback)

/** Holds the live pages, one per tab, created when a tab is first shown. */
class WebPool(private val ctx: Context, val store: BrowserStore, val scope: CoroutineScope) {
    private val tabs = HashMap<String, WebTab>()
    var linkMenu by mutableStateOf<LinkMenu?>(null)
    var fullscreen by mutableStateOf<FullscreenView?>(null)
    /** Set by the activity: opens the system file picker for <input type=file>. */
    var filePicker: ((Intent, ValueCallback<Array<Uri>>) -> Boolean)? = null

    fun tab(id: String): WebTab {
        tabs[id]?.let { return it }
        val priv = store.isPrivateTab(id)
        val t = WebTab(id, priv, this, ctx)
        tabs[id] = t
        store.tabState(id)?.url?.let { if (t.webView.url == null) t.load(it) }
        return t
    }

    fun existing(id: String) = tabs[id]

    fun load(url: String, id: String) { tab(id).load(url) }

    fun discard(id: String) { tabs.remove(id)?.destroy() }

    fun rendererGone(t: WebTab) {
        val u = t.url
        discard(t.id)
        if (u != null) store.update(t.id, u, null)
        // the next time the tab is shown it gets a fresh page and reloads
    }

    fun destroyAll() { tabs.values.forEach { it.destroy() }; tabs.clear() }

    /** Re-checks Page Shield for every open page after a settings change. */
    fun reloadForShield(id: String) { tabs[id]?.reload() }

    fun clearPrivateData() {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            scope.launch {
                delay(300)   // let the private pages finish shutting down
                runCatching {
                    val p = ProfileStore.getInstance().getProfile(PRIVATE_PROFILE)
                    p?.cookieManager?.removeAllCookies(null)
                    p?.webStorage?.deleteAllData()
                    ProfileStore.getInstance().deleteProfile(PRIVATE_PROFILE)
                }
            }
        }
    }

    fun clearAllWebsiteData() {
        CookieManager.getInstance().removeAllCookies(null)
        CookieManager.getInstance().flush()
        WebStorage.getInstance().deleteAllData()
        tabs.values.firstOrNull()?.webView?.clearCache(true)
    }

    /** tel:, mailto:, maps, intent: and other app links. */
    fun openOutside(u: Uri): Boolean {
        try {
            if (u.scheme == "intent") {
                val i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME)
                i.addCategory(Intent.CATEGORY_BROWSABLE); i.component = null; i.selector = null
                try { ctx.startActivity(i) } catch (e: ActivityNotFoundException) {
                    i.getStringExtra("browser_fallback_url")?.let { store.open(it) }
                }
            } else {
                ctx.startActivity(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE))
            }
        } catch (e: Exception) {
            Toast.makeText(ctx, ctx.getString(R.string.no_app_for_link), Toast.LENGTH_SHORT).show()
        }
        return true
    }

    fun chooseFiles(intent: Intent, cb: ValueCallback<Array<Uri>>): Boolean =
        filePicker?.invoke(intent, cb) ?: run { cb.onReceiveValue(null); false }

    fun download(url: String, ua: String?, cd: String?, mime: String?, isPriv: Boolean) {
        if (!URLUtil.isNetworkUrl(url)) {
            Toast.makeText(ctx, ctx.getString(R.string.cant_download), Toast.LENGTH_SHORT).show(); return
        }
        try {
            val name = URLUtil.guessFileName(url, cd, mime)
            val r = DownloadManager.Request(Uri.parse(url))
                .setMimeType(mime)
                .setTitle(name)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            if (!isPriv) CookieManager.getInstance().getCookie(url)?.let { r.addRequestHeader("Cookie", it) }
            ua?.let { r.addRequestHeader("User-Agent", it) }
            (ctx.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(r)
            Toast.makeText(ctx, ctx.getString(R.string.downloading, name), Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(ctx, ctx.getString(R.string.cant_download), Toast.LENGTH_SHORT).show()
        }
    }

    fun errorPage(message: String, url: String): String {
        fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace("\"", "&quot;")
        return """<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(ctx.getString(R.string.cant_open_page))}</title>
<style>body{font:17px system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:90vh;color:#1f2328;background:#f6f8fa;text-align:center;padding:24px}
@media(prefers-color-scheme:dark){body{background:#0d1117;color:#e6edf3}} h1{font-size:22px;margin:16px 0 8px} p{opacity:.7;margin:0 0 20px;word-break:break-word}
a{display:inline-block;background:#34d399;color:#0d1117;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:600}</style>
<div><div style="font-size:44px">🌐</div><h1>${esc(ctx.getString(R.string.cant_open_page))}</h1><p>${esc(message)}</p><a href="${esc(url)}">${esc(ctx.getString(R.string.try_again))}</a></div>"""
    }
}
