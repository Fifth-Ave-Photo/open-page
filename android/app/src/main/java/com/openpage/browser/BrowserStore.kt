package com.openpage.browser

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

enum class Screen { TABS, BOOKMARKS, HISTORY, SETTINGS, BLOCKS, TRANSLATE, AI, SOURCE }

/**
 * Everything the browser remembers: Blocks, tabs, bookmarks, history and settings.
 * Private tabs live only in memory and are never saved.
 */
class BrowserStore(private val ctx: Context) {
    val blocks = mutableStateListOf<Block>()
    val tabs = mutableStateListOf<TabState>()
    val privateTabs = mutableStateListOf<TabState>()
    var activeBlockId by mutableStateOf("")
    var activeTabId by mutableStateOf<String?>(null)
    var activePrivateTabId by mutableStateOf<String?>(null)
    var isPrivate by mutableStateOf(false)
    val bookmarks = mutableStateListOf<Bookmark>()
    val history = mutableStateListOf<HistoryEntry>()
    var settings by mutableStateOf(AppSettings()); private set
    var screen by mutableStateOf<Screen?>(null)
    var closeOverlays by mutableIntStateOf(0)
    /** Debug builds only: lets the screenshot script type into tab search. */
    var debugTabQuery by mutableStateOf<String?>(null)

    /** The live pages; set by the activity while it is open. */
    var web: WebPool? = null

    private val file = File(ctx.filesDir, "open-page-state.json")
    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private val saveRunnable = Runnable { saveNow() }

    init {
        load()
        if (blocks.isEmpty()) {
            val personal = Block(name = ctx.getString(R.string.personal), color = BlockColor.MINT)
            blocks += personal; blocks += Block(name = ctx.getString(R.string.work), color = BlockColor.BLUE)
            activeBlockId = personal.id
        }
        if (blocks.none { it.id == activeBlockId }) activeBlockId = blocks[0].id
        PageShield.setSettings(settings)
        android.webkit.WebView.setWebContentsDebuggingEnabled(settings.webInspector || BuildConfig.DEBUG)
        if (visibleTabs.isEmpty()) newTab()
        if (activeTab == null) activeTabId = visibleTabs.firstOrNull()?.id
    }

    // region Saving
    private fun load() {
        val o = runCatching { JSONObject(file.readText()) }.getOrNull() ?: return
        runCatching {
            o.optJSONArray("blocks")?.let { a -> for (i in 0 until a.length()) blocks += Block.from(a.getJSONObject(i)) }
            o.optJSONArray("tabs")?.let { a -> for (i in 0 until a.length()) tabs += TabState.from(a.getJSONObject(i)) }
            o.optJSONArray("bookmarks")?.let { a -> for (i in 0 until a.length()) bookmarks += Bookmark.from(a.getJSONObject(i)) }
            o.optJSONArray("history")?.let { a -> for (i in 0 until a.length()) history += HistoryEntry.from(a.getJSONObject(i)) }
            o.optJSONObject("settings")?.let { settings = AppSettings.from(it) }
            activeBlockId = o.optString("activeBlockId")
            activeTabId = o.optString("activeTabId").ifEmpty { null }
        }
    }

    fun scheduleSave() {
        main.removeCallbacks(saveRunnable)
        main.postDelayed(saveRunnable, 800)
    }

    fun saveNow() {
        main.removeCallbacks(saveRunnable)
        val o = JSONObject()
            .put("blocks", JSONArray(blocks.map { it.toJson() }))
            .put("tabs", JSONArray(tabs.map { it.toJson() }))
            .put("bookmarks", JSONArray(bookmarks.map { it.toJson() }))
            .put("history", JSONArray(history.map { it.toJson() }))
            .put("settings", settings.toJson())
            .put("activeBlockId", activeBlockId)
            .put("activeTabId", activeTabId ?: "")
        val text = o.toString()
        io.execute {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(text); tmp.renameTo(file)
        }
    }
    // endregion

    fun updateSettings(f: (AppSettings) -> AppSettings) {
        val n = f(settings)
        if (n == settings) return
        settings = n
        PageShield.setSettings(n)
        android.webkit.WebView.setWebContentsDebuggingEnabled(n.webInspector || BuildConfig.DEBUG)
        scheduleSave()
    }

    // region Tabs
    /** The tabs the switcher shows: the current Block's (or all of them when Blocks are off), pinned first. */
    val visibleTabs: List<TabState>
        get() {
            if (isPrivate) return privateTabs.toList()
            val list = if (settings.blocksEnabled) tabs.filter { it.blockId == activeBlockId } else tabs.toList()
            return list.filter { it.pinned } + list.filter { !it.pinned }
        }
    val activeTab: TabState?
        get() = if (isPrivate) privateTabs.firstOrNull { it.id == activePrivateTabId } else tabs.firstOrNull { it.id == activeTabId }
    val activeBlock: Block? get() = blocks.firstOrNull { it.id == activeBlockId }
    fun isPrivateTab(id: String) = privateTabs.any { it.id == id }
    fun tabState(id: String) = tabs.firstOrNull { it.id == id } ?: privateTabs.firstOrNull { it.id == id }

    fun newTab(url: String? = null, select: Boolean = true, privately: Boolean? = null): TabState {
        val priv = privately ?: isPrivate
        val t = TabState(url = url, blockId = activeBlockId)
        if (priv) {
            privateTabs += t
            if (select) { isPrivate = true; activePrivateTabId = t.id }
        } else {
            tabs += t
            if (select) { isPrivate = false; activeTabId = t.id }
            scheduleSave()
        }
        if (url != null) web?.load(url, t.id)
        return t
    }

    fun select(id: String) {
        val p = privateTabs.indexOfFirst { it.id == id }
        if (p >= 0) {
            isPrivate = true; activePrivateTabId = id
            privateTabs[p] = privateTabs[p].copy(lastActive = System.currentTimeMillis())
            return
        }
        val i = tabs.indexOfFirst { it.id == id }
        if (i < 0) return
        isPrivate = false; activeTabId = id
        tabs[i] = tabs[i].copy(lastActive = System.currentTimeMillis())
        if (settings.blocksEnabled) activeBlockId = tabs[i].blockId
        scheduleSave()
    }

    fun close(id: String) {
        web?.discard(id)
        val p = privateTabs.indexOfFirst { it.id == id }
        if (p >= 0) {
            privateTabs.removeAt(p)
            if (activePrivateTabId == id) activePrivateTabId = privateTabs.maxByOrNull { it.lastActive }?.id
            if (privateTabs.isEmpty()) { web?.clearPrivateData(); if (isPrivate) { isPrivate = false } }
            return
        }
        val i = tabs.indexOfFirst { it.id == id }
        if (i < 0) return
        tabs.removeAt(i)
        if (activeTabId == id) activeTabId = visibleTabs.maxByOrNull { it.lastActive }?.id
        if (visibleTabs.isEmpty()) newTab(select = activeTabId == null)
        scheduleSave()
    }

    fun closeAll() {
        if (isPrivate) {
            privateTabs.forEach { web?.discard(it.id) }
            privateTabs.clear(); activePrivateTabId = null; web?.clearPrivateData(); isPrivate = false
            return
        }
        visibleTabs.filter { !it.pinned }.forEach { close(it.id) }
    }

    fun setPinned(id: String, pinned: Boolean) {
        val i = tabs.indexOfFirst { it.id == id }; if (i < 0) return
        tabs[i] = tabs[i].copy(pinned = pinned); scheduleSave()
    }
    fun unpinAll() { visibleTabs.filter { it.pinned }.forEach { setPinned(it.id, false) } }

    fun duplicate(id: String) {
        val t = tabState(id) ?: return
        newTab(t.url, privately = isPrivateTab(id))
    }

    fun move(id: String, block: String) {
        val i = tabs.indexOfFirst { it.id == id }; if (i < 0) return
        tabs[i] = tabs[i].copy(blockId = block)
        if (activeTabId == id) activeTabId = visibleTabs.firstOrNull()?.id
        if (visibleTabs.isEmpty()) newTab(select = activeTabId == null)
        scheduleSave()
    }

    /** Called by the web view as pages load. */
    fun update(id: String, url: String?, title: String?) {
        val i = tabs.indexOfFirst { it.id == id }
        if (i >= 0) {
            val t = tabs[i]
            val n = t.copy(url = url ?: t.url, title = if (!title.isNullOrEmpty()) title else t.title)
            if (n != t) { tabs[i] = n; scheduleSave() }
            return
        }
        val p = privateTabs.indexOfFirst { it.id == id }
        if (p >= 0) {
            val t = privateTabs[p]
            privateTabs[p] = t.copy(url = url ?: t.url, title = if (!title.isNullOrEmpty()) title else t.title)
        }
    }

    /** Opens a page in the current tab. */
    fun open(url: String) {
        val t = activeTab ?: newTab()
        update(t.id, url, null)
        web?.load(url, t.id)
    }

    /** Links from other apps, searches, shares and openpage://open?url=…[&private=1]. */
    fun openExternal(data: Uri?, searchText: String?) {
        if (!searchText.isNullOrBlank()) {
            newTab(AddressParser.url(searchText, settings.searchEngine), privately = false); return
        }
        data ?: return
        when (data.scheme?.lowercase()) {
            "http", "https" -> newTab(data.toString(), privately = false)
            "openpage" -> when (data.host) {
                "open" -> data.getQueryParameter("url")?.let { newTab(it, privately = data.getQueryParameter("private") == "1") }
                "search" -> data.getQueryParameter("q")?.let { newTab(settings.searchEngine.url(it), privately = false) }
                "test" -> if (BuildConfig.DEBUG) runTest(data)
            }
        }
    }
    // endregion

    /** Debug builds only: openpage://test/<step> hooks the screenshot script uses. */
    private fun runTest(u: Uri) {
        when (u.lastPathSegment) {
            "tabs" -> { debugTabQuery = null; activeTab?.let { web?.existing(it.id)?.takeSnapshot() }; screen = Screen.TABS }
            "tabsearch" -> { screen = Screen.TABS; debugTabQuery = u.getQueryParameter("q") }
            "settings" -> screen = Screen.SETTINGS
            "ai" -> screen = Screen.AI
            "widgets" -> updateSettings { it.copy(widgets = Widget.entries.toList(), weatherPlace = it.weatherPlace ?: Place("St. Petersburg, Florida, US", 27.77, -82.64)) }
            "skin" -> updateSettings { it.copy(skin = enumOr(u.getQueryParameter("s"), Skin.SLICK)) }
            "closeblank" -> tabs.filter { it.url == null }.map { it.id }.forEach { if (tabs.size > 1) close(it) }
            "close" -> { debugTabQuery = null; closeOverlays++ }
            "private" -> { closeOverlays++; newTab(privately = true) }
            "public", "first" -> { closeOverlays++; (tabs.firstOrNull { it.url != null } ?: tabs.firstOrNull())?.let { select(it.id) } }
            "translate" -> activeTab?.let { web?.existing(it.id)?.translate(u.getQueryParameter("to") ?: "en") }
            "hidebanners" -> activeTab?.let { web?.existing(it.id)?.webView?.evaluateJavascript(
                "(()=>{const s=document.createElement('style');s.textContent='#siteNotice,#centralNotice,.cn-banner,.frb,.frb-main,[class*=banner-container],.mw-dismissable-notice{display:none!important}';document.head.appendChild(s);})()", null) }
        }
    }

    // region Blocks
    fun switchBlock(id: String) {
        isPrivate = false
        activeBlockId = id
        if (activeTab?.blockId != id || !settings.blocksEnabled) {
            activeTabId = tabs.filter { it.blockId == id }.maxByOrNull { it.lastActive }?.id
        }
        if (visibleTabs.isEmpty()) newTab()
        scheduleSave()
    }
    fun addBlock(name: String, color: BlockColor) {
        val b = Block(name = name, color = color)
        blocks += b; switchBlock(b.id)
    }
    fun updateBlock(b: Block) {
        val i = blocks.indexOfFirst { it.id == b.id }; if (i < 0) return
        blocks[i] = b; scheduleSave()
    }
    /** Deleting a Block moves its tabs into the first remaining Block; nothing is closed. */
    fun deleteBlock(id: String) {
        if (blocks.size < 2) return
        blocks.removeAll { it.id == id }
        val target = blocks[0].id
        for (j in tabs.indices) if (tabs[j].blockId == id) tabs[j] = tabs[j].copy(blockId = target)
        if (activeBlockId == id) switchBlock(target)
        scheduleSave()
    }
    // endregion

    // region Bookmarks & history
    fun isBookmarked(url: String?) = url != null && bookmarks.any { it.url == url }
    fun toggleBookmark(url: String?, title: String) {
        url ?: return
        val i = bookmarks.indexOfFirst { it.url == url }
        if (i >= 0) bookmarks.removeAt(i) else bookmarks.add(0, Bookmark(title = title.ifEmpty { hostOf(url) ?: url }, url = url))
        scheduleSave()
    }
    fun removeBookmark(id: String) { bookmarks.removeAll { it.id == id }; scheduleSave() }

    fun addHistory(url: String, title: String) {
        if (!url.startsWith("http")) return
        val first = history.firstOrNull()
        if (first != null && first.url == url) { history[0] = first.copy(title = title, date = System.currentTimeMillis()); scheduleSave(); return }
        history.add(0, HistoryEntry(title = title, url = url))
        while (history.size > HISTORY_LIMIT) history.removeAt(history.lastIndex)
        scheduleSave()
    }
    fun clearHistory() { history.clear(); scheduleSave() }

    data class Suggestion(val title: String, val url: String, val bookmark: Boolean)
    /** Address bar suggestions from bookmarks and history. */
    fun suggestions(text: String): List<Suggestion> {
        val q = text.trim().lowercase()
        if (q.isEmpty()) return emptyList()
        val seen = HashSet<String>(); val out = ArrayList<Suggestion>()
        for (b in bookmarks) if (b.title.lowercase().contains(q) || b.url.lowercase().contains(q)) { if (seen.add(b.url)) out += Suggestion(b.title, b.url, true) }
        for (h in history) {
            if (out.size >= 8) break
            if (h.title.lowercase().contains(q) || h.url.lowercase().contains(q)) { if (seen.add(h.url)) out += Suggestion(h.title, h.url, false) }
        }
        return out.take(8)
    }
    // endregion

    // region Page Shield
    fun shieldOn(url: String?): Boolean = PageShield.activeFor(hostOf(url))
    fun setShield(on: Boolean, url: String?) {
        val full = hostOf(url)?.lowercase() ?: return
        val h = full.removePrefix("www.")
        updateSettings { s ->
            if (on) s.copy(allowedSites = s.allowedSites.filterNot { it == h || full.endsWith(".$it") || full == it })
            else if (h in s.allowedSites) s else s.copy(allowedSites = s.allowedSites + h)
        }
    }
    // endregion

    companion object { const val HISTORY_LIMIT = 5000 }
}
