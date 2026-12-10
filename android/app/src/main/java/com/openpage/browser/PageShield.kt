package com.openpage.browser

import android.content.Context
import android.util.Log
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.util.concurrent.Executors

/**
 * Page Shield on Android: EasyList, EasyPrivacy and Open Page's own lists. Requests from a page to a
 * listed ad or tracker server on another site are stopped before they leave the phone, and known ad
 * boxes are hidden. Runs on WebView's network threads, so lookups are a few hash-set checks.
 */
object PageShield {
    private const val TAG = "OpenPage"
    @Volatile private var domains: HashSet<String>? = null
    @Volatile var hideCss: String = ""; private set
    @Volatile private var enabled = true
    @Volatile private var allowed: List<String> = emptyList()
    @Volatile var ruleCount = 0; private set
    @Volatile var failed = false; private set
    private val waiting = ArrayList<() -> Unit>()

    val ready get() = domains != null

    fun prepare(ctx: Context) {
        if (domains != null) return
        val app = ctx.applicationContext
        Executors.newSingleThreadExecutor().execute {
            val t0 = System.currentTimeMillis()
            try {
                val set = HashSet<String>(70_000)
                app.resources.openRawResource(R.raw.shield_domains).bufferedReader().useLines { lines ->
                    lines.forEach { l -> if (l.isNotBlank()) set.add(l.trim()) }
                }
                val css = app.resources.openRawResource(R.raw.shield_css).bufferedReader().readText().trim()
                hideCss = if (css.isEmpty()) "" else "$css{display:none!important}"
                ruleCount = set.size
                domains = set
                Log.i(TAG, "Page Shield ready: ${set.size} servers in ${System.currentTimeMillis() - t0} ms")
            } catch (e: Exception) {
                failed = true
                Log.e(TAG, "Page Shield couldn't load", e)
            }
            val w = synchronized(waiting) { waiting.toList().also { waiting.clear() } }
            w.forEach { it() }
        }
    }

    fun setSettings(s: AppSettings) { enabled = s.shield; allowed = s.allowedSites }

    /** Is Page Shield on for a page on this site? */
    fun activeFor(host: String?): Boolean {
        if (!enabled) return false
        val h = host?.lowercase() ?: return true
        return allowed.none { h == it || h.endsWith(".$it") }
    }

    /** Should a request to [host], made by a page on [pageHost], be stopped? */
    fun shouldBlock(host: String?, pageHost: String?): Boolean {
        val set = domains ?: return false
        val h = host?.lowercase() ?: return false
        if (pageHost != null && siteOf(h) == siteOf(pageHost.lowercase())) return false   // first-party
        var d = h
        while (true) {
            if (set.contains(d)) return true
            val dot = d.indexOf('.')
            if (dot < 0 || dot == d.length - 1) return false
            d = d.substring(dot + 1)
        }
    }

    /** The empty, failed answer a blocked request gets. */
    fun blockedResponse() = WebResourceResponse("text/plain", "utf-8", 403, "Blocked by Page Shield",
        mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(ByteArray(0)))

    /** The registrable part of a host name (news.example.co.uk → example.co.uk), close enough for first-party checks. */
    fun siteOf(host: String): String {
        val p = host.split('.')
        if (p.size <= 2) return host
        val tld = p[p.size - 1]; val sld = p[p.size - 2]
        val two = tld.length == 2 && (sld.length <= 3 || sld in setOf("gov", "com", "net", "org", "edu", "ac", "co", "ne", "or"))
        return p.takeLast(if (two) 3 else 2).joinToString(".")
    }

    /** Script that hides known ad boxes on the page. */
    fun hideScript(): String? {
        val css = hideCss.ifEmpty { return null }
        val q = org.json.JSONObject.quote(css)
        return "(function(){if(document.getElementById('__opShield'))return;var s=document.createElement('style');s.id='__opShield';s.textContent=$q;(document.head||document.documentElement).appendChild(s);})()"
    }
}
