package com.openpage.browser

import android.util.Log
import android.webkit.WebSettings
import android.webkit.WebView
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlin.coroutines.resume

/**
 * Translates a page in place, like the desktop app: the page's text goes to Google Translate and the
 * translations are swapped in. Text that appears later (infinite scroll, live pages) is picked up too.
 */
object Translator {
    private const val TAG = "OpenPage"
    private const val ENDPOINT = "https://translate.googleapis.com/translate_a/t?client=gtx&sl=auto&tl="
    private val cache = HashMap<String, String>()

    val languages = listOf(
        "en" to "English", "es" to "Español", "fr" to "Français", "de" to "Deutsch", "pt" to "Português",
        "it" to "Italiano", "ja" to "日本語", "zh-CN" to "中文", "ko" to "한국어", "ru" to "Русский", "ar" to "العربية",
    )

    private val COLLECT = """
(function(){
const S = window.__opTr || (window.__opTr = { nodes: [], orig: [], seen: new WeakSet(), queue: [], obs: null, on: false });
const SKIP = 'script,style,noscript,code,pre,kbd,samp,textarea,svg,math,[translate="no"],.notranslate,[contenteditable=""],[contenteditable="true"]';
const out = [];
const add = (n) => {
  if (S.seen.has(n)) return;
  const v = n.nodeValue;
  if (!v || !/\p{L}/u.test(v)) return;
  const p = n.parentElement;
  if (!p || p.closest(SKIP)) return;
  S.seen.add(n); S.nodes.push(n); S.orig.push(v);
  out.push([S.nodes.length - 1, v.trim()]);
};
const walk = (root) => { if (root.nodeType === 3) return add(root); if (root.nodeType !== 1) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) add(n); };
const body = document.body || document.documentElement;
if (!S.on) {
  S.on = true; walk(body);
  if (document.title && !S.title) { S.title = document.title; out.push([-1, document.title]); }
  S.obs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) S.queue.push(n); });
  S.obs.observe(body, { childList: true, subtree: true });
} else { for (const n of S.queue.splice(0)) if (n.isConnected) walk(n); }
return JSON.stringify(out.slice(0, 4000));
})()
""".trimIndent()

    private fun applyScript(list: String, lang: String) = """
(function(list, lang){
const S = window.__opTr; if (!S) return;
for (const [id, t] of list) {
  if (id === -1) { document.title = t; continue; }
  const n = S.nodes[id], o = S.orig[id];
  if (n && n.isConnected) n.nodeValue = o.match(/^\s*/)[0] + t + o.match(/\s*$/)[0];
}
if (S.lang0 === undefined) S.lang0 = document.documentElement.getAttribute('lang') || '';
document.documentElement.setAttribute('lang', lang);
})($list, ${JSONObject.quote(lang)})
""".trimIndent()

    private val RESTORE = """
(function(){
const S = window.__opTr; if (!S) return;
if (S.obs) S.obs.disconnect();
S.nodes.forEach((n, i) => { if (n.isConnected) n.nodeValue = S.orig[i]; });
if (S.title) document.title = S.title;
if (S.lang0 !== undefined) { if (S.lang0) document.documentElement.setAttribute('lang', S.lang0); else document.documentElement.removeAttribute('lang'); }
delete window.__opTr;
})()
""".trimIndent()

    private suspend fun eval(w: WebView, js: String): String? = suspendCancellableCoroutine { c ->
        w.evaluateJavascript(js) { r -> if (c.isActive) c.resume(r) }
    }

    /** Translates whatever text on the page hasn't been translated yet. Returns false if nothing worked. */
    suspend fun translateNew(w: WebView, lang: String): Boolean {
        val raw = eval(w, COLLECT) ?: return false.also { Log.w(TAG, "translate: page returned nothing") }
        val json = runCatching { JSONTokener(raw).nextValue() as? String }.getOrNull()
            ?: return false.also { Log.w(TAG, "translate: unexpected page result ${raw.take(200)}") }
        val items = runCatching { JSONArray(json) }.getOrNull() ?: return false
        if (items.length() == 0) return true
        val out = JSONArray()
        val need = ArrayList<Pair<Int, String>>()
        for (i in 0 until items.length()) {
            val a = items.getJSONArray(i)
            val id = a.getInt(0); val t = a.getString(1)
            val c = synchronized(cache) { cache[lang + "\u0000" + t] }
            if (c != null) out.put(JSONArray().put(id).put(c)) else need += id to t
        }
        // batches of up to 80 pieces / 4000 characters
        val batches = ArrayList<List<Pair<Int, String>>>()
        var cur = ArrayList<Pair<Int, String>>(); var chars = 0
        for (it in need) {
            if (cur.isNotEmpty() && (cur.size >= 80 || chars + it.second.length > 4000)) { batches += cur; cur = ArrayList(); chars = 0 }
            cur += it; chars += it.second.length
        }
        if (cur.isNotEmpty()) batches += cur
        var anyOk = need.isEmpty()
        val ua = runCatching { WebSettings.getDefaultUserAgent(w.context) }.getOrNull()
        val results = coroutineScope { batches.map { b -> async(Dispatchers.IO) { gate.withPermit { fetch(b, lang, ua) } } }.awaitAll() }
        for (res in results) {
            if (res.isNotEmpty()) anyOk = true
            for ((id, src, tr) in res) {
                synchronized(cache) { cache[lang + "\u0000" + src] = tr }
                out.put(JSONArray().put(id).put(tr))
            }
        }
        Log.i(TAG, "translate: ${items.length()} pieces, ${need.size} sent in ${batches.size} batches, ok=$anyOk")
        synchronized(cache) { if (cache.size > 20000) cache.clear() }
        if (out.length() > 0) eval(w, applyScript(out.toString(), lang))
        return anyOk
    }

    /** At most three requests to Google at a time; more at once gets "too many requests". */
    private val gate = Semaphore(3)

    private suspend fun fetch(batch: List<Pair<Int, String>>, lang: String, ua: String?): List<Triple<Int, String, String>> {
        repeat(3) { attempt ->
            val r = fetchOnce(batch, lang, ua)
            if (r != null) return r
            delay(1200L * (attempt + 1))   // Google asked us to slow down
        }
        return emptyList()
    }

    /** null means "try again later" (HTTP 429). */
    private fun fetchOnce(batch: List<Pair<Int, String>>, lang: String, ua: String?): List<Triple<Int, String, String>>? = try {
        val c = URL(ENDPOINT + URLEncoder.encode(lang, "UTF-8")).openConnection() as HttpURLConnection
        c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 10_000; c.readTimeout = 15_000
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8")
        if (ua != null) c.setRequestProperty("User-Agent", ua)
        val body = batch.joinToString("&") { "q=" + URLEncoder.encode(it.second, "UTF-8").replace("+", "%20") }
        c.outputStream.use { it.write(body.toByteArray()) }
        if (c.responseCode == 429) null.also { Log.w(TAG, "translate: HTTP 429, retrying") }
        else if (c.responseCode != 200) emptyList<Triple<Int, String, String>>().also { Log.w(TAG, "translate: HTTP ${c.responseCode}") } else {
            val text = c.inputStream.bufferedReader().readText()
            var j = JSONArray(text)
            if (batch.size == 1 && j.opt(0) is String) j = JSONArray().put(j)
            batch.mapIndexedNotNull { k, item ->
                if (k >= j.length()) return@mapIndexedNotNull null
                val x = j.get(k)
                val tr = when (x) { is JSONArray -> x.optString(0); is String -> x; else -> "" }
                if (tr.isEmpty()) null else Triple(item.first, item.second, tr)
            }
        }
    } catch (e: Exception) { Log.w(TAG, "translate failed", e); emptyList() }

    suspend fun showOriginal(w: WebView) { withContext(Dispatchers.Main) { eval(w, RESTORE) } }
}
