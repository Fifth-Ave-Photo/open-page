package com.openpage.browser

import android.net.Uri
import androidx.compose.ui.graphics.Color
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.Locale
import java.util.UUID

fun newId(): String = UUID.randomUUID().toString()

val OpAccent = Color(0xFF34D399)
val PrivatePurple = Color(0xFFA855F7)

enum class BlockColor(val color: Color, val label: String) {
    MINT(OpAccent, "Mint"),
    BLUE(Color(0xFF3B82F5), "Blue"),
    AMBER(Color(0xFFF59E0A), "Amber"),
    ROSE(Color(0xFFF5405E), "Rose"),
    VIOLET(Color(0xFF8C5CF5), "Violet"),
    GRAY(Color(0xFF6B7380), "Gray");
}

data class Block(val id: String = newId(), val name: String, val color: BlockColor) {
    fun toJson() = JSONObject().put("id", id).put("name", name).put("color", color.name)
    companion object {
        fun from(o: JSONObject) = Block(o.getString("id"), o.getString("name"),
            runCatching { BlockColor.valueOf(o.getString("color")) }.getOrDefault(BlockColor.GRAY))
    }
}

data class TabState(
    val id: String = newId(),
    val url: String? = null,
    val title: String = "",
    val blockId: String,
    val pinned: Boolean = false,
    val lastActive: Long = System.currentTimeMillis(),
) {
    val host: String? get() = url?.let { Uri.parse(it).host }
    fun displayTitle(newTab: String) = title.ifEmpty { host ?: newTab }
    fun toJson() = JSONObject().put("id", id).put("url", url ?: JSONObject.NULL).put("title", title)
        .put("blockId", blockId).put("pinned", pinned).put("lastActive", lastActive)
    companion object {
        fun from(o: JSONObject) = TabState(o.getString("id"), o.optString("url").takeIf { !o.isNull("url") && it.isNotEmpty() },
            o.optString("title"), o.getString("blockId"), o.optBoolean("pinned"), o.optLong("lastActive"))
    }
}

data class Bookmark(val id: String = newId(), val title: String, val url: String, val added: Long = System.currentTimeMillis()) {
    fun toJson() = JSONObject().put("id", id).put("title", title).put("url", url).put("added", added)
    companion object { fun from(o: JSONObject) = Bookmark(o.getString("id"), o.optString("title"), o.getString("url"), o.optLong("added")) }
}

data class HistoryEntry(val id: String = newId(), val title: String, val url: String, val date: Long = System.currentTimeMillis()) {
    fun toJson() = JSONObject().put("id", id).put("title", title).put("url", url).put("date", date)
    companion object { fun from(o: JSONObject) = HistoryEntry(o.getString("id"), o.optString("title"), o.getString("url"), o.optLong("date")) }
}

enum class SearchEngine(val label: String, private val base: String) {
    DUCKDUCKGO("DuckDuckGo", "https://duckduckgo.com/?q="),
    GOOGLE("Google", "https://www.google.com/search?q="),
    BING("Bing", "https://www.bing.com/search?q="),
    BRAVE("Brave Search", "https://search.brave.com/search?q="),
    STARTPAGE("Startpage", "https://www.startpage.com/do/search?q="),
    ECOSIA("Ecosia", "https://www.ecosia.org/search?q=");

    fun url(query: String): String = base + URLEncoder.encode(query, "UTF-8")
}

enum class AppTheme { SYSTEM, LIGHT, DARK }

data class AppSettings(
    val searchEngine: SearchEngine = SearchEngine.DUCKDUCKGO,
    val shield: Boolean = true,
    val blocksEnabled: Boolean = true,
    val theme: AppTheme = AppTheme.SYSTEM,
    val allowedSites: List<String> = emptyList(),     // sites where Page Shield is off
    val translateTo: String = Locale.getDefault().language.ifEmpty { "en" },
) {
    fun toJson() = JSONObject().put("searchEngine", searchEngine.name).put("shield", shield).put("blocksEnabled", blocksEnabled)
        .put("theme", theme.name).put("allowedSites", JSONArray(allowedSites)).put("translateTo", translateTo)
    companion object {
        fun from(o: JSONObject): AppSettings {
            val d = AppSettings()
            val a = o.optJSONArray("allowedSites")
            return AppSettings(
                runCatching { SearchEngine.valueOf(o.getString("searchEngine")) }.getOrDefault(d.searchEngine),
                o.optBoolean("shield", true), o.optBoolean("blocksEnabled", true),
                runCatching { AppTheme.valueOf(o.getString("theme")) }.getOrDefault(d.theme),
                if (a == null) emptyList() else List(a.length()) { a.getString(it) },
                o.optString("translateTo", d.translateTo),
            )
        }
    }
}

/** Turns what was typed in the address bar into a web address, or a search. */
object AddressParser {
    private val schemeRe = Regex("^([a-zA-Z][a-zA-Z0-9+.-]*):")
    fun url(text: String, engine: SearchEngine): String {
        val t = text.trim()
        val scheme = schemeRe.find(t)?.groupValues?.get(1)?.lowercase()
        if (!t.contains(' ') && scheme in setOf("http", "https", "about", "data", "file")) return t
        val looksLikeHost = !t.contains(' ') && (t.contains('.') || t.startsWith("localhost")) && !t.endsWith(".")
        if (looksLikeHost && Uri.parse("https://$t").host != null) return "https://$t"
        return engine.url(t)
    }
}

fun hostOf(url: String?): String? = url?.let { runCatching { Uri.parse(it).host }.getOrNull() }
fun shortHost(url: String?): String = hostOf(url)?.removePrefix("www.") ?: ""
