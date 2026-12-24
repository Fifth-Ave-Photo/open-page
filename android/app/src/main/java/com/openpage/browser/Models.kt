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

/** Slick skins: a light, glassy look in seven colors (Night is the dark one). Same names as the desktop app. */
enum class Skin(val label: String, val accent: Color, val tint: Color, val dark: Boolean = false) {
    NONE("Default", OpAccent, Color.White),
    SLICK("Slick", Color(0xFF2F7BF5), Color(0xFFE8F1FD)),
    SLICK_ROSE("Slick Rose", Color(0xFFE5487A), Color(0xFFFCEAF1)),
    SLICK_MINT("Slick Mint", Color(0xFF14A88A), Color(0xFFE5F7F2)),
    SLICK_LILAC("Slick Lilac", Color(0xFF8B5CF6), Color(0xFFF0EBFE)),
    SLICK_GOLD("Slick Gold", Color(0xFFD08A12), Color(0xFFFBF2E1)),
    SLICK_SILVER("Slick Silver", Color(0xFF5B6B80), Color(0xFFEEF1F5)),
    SLICK_NIGHT("Slick Night", Color(0xFF5AA2FF), Color(0xFF14233A), dark = true);
}

enum class Widget { CLOCK, WEATHER, CALENDAR, NOTES }
enum class ClockStyle(val label: String) { DIGITAL("Digital"), ANALOG("Analog"), MINIMAL("Minimal"), FLIP("Flip"), LCD("LCD") }
enum class WeatherStyle(val label: String) { CARD("Card"), BIG("Big"), COMPACT("Compact"), FORECAST("5-day") }
enum class CalendarStyle(val label: String) { MONTH("Month"), DAY("Today"), WEEK("Week") }
enum class NotesStyle(val label: String) { PLAIN("Plain"), STICKY("Sticky note"), LINED("Lined paper"), CHECKLIST("Checklist") }
enum class TempUnit { AUTO, C, F }
enum class AiProvider(val label: String, val baseUrl: String, val keyLink: String) {
    NONE("Off", "", ""),
    OPENAI("OpenAI", "https://api.openai.com/v1", "https://platform.openai.com/api-keys"),
    ANTHROPIC("Anthropic (Claude)", "https://api.anthropic.com/v1", "https://console.anthropic.com/settings/keys"),
    GEMINI("Google Gemini", "https://generativelanguage.googleapis.com/v1beta", "https://aistudio.google.com/apikey"),
    CUSTOM("Other (OpenAI-compatible)", "", "");
}

data class Place(val name: String, val lat: Double, val lon: Double) {
    fun toJson() = JSONObject().put("name", name).put("lat", lat).put("lon", lon)
    companion object { fun from(o: JSONObject?) = o?.let { runCatching { Place(it.getString("name"), it.getDouble("lat"), it.getDouble("lon")) }.getOrNull() } }
}

inline fun <reified T : Enum<T>> enumOr(name: String?, d: T): T = runCatching { enumValueOf<T>(name ?: "") }.getOrDefault(d)

data class AppSettings(
    val searchEngine: SearchEngine = SearchEngine.DUCKDUCKGO,
    val shield: Boolean = true,
    val blocksEnabled: Boolean = true,
    val theme: AppTheme = AppTheme.SYSTEM,
    val allowedSites: List<String> = emptyList(),     // sites where Page Shield is off
    val translateTo: String = Locale.getDefault().language.ifEmpty { "en" },
    val skin: Skin = Skin.NONE,
    val widgets: List<Widget> = emptyList(),          // shown on the start page (new tab)
    val clockStyle: ClockStyle = ClockStyle.DIGITAL,
    val weatherStyle: WeatherStyle = WeatherStyle.CARD,
    val calendarStyle: CalendarStyle = CalendarStyle.MONTH,
    val notesStyle: NotesStyle = NotesStyle.PLAIN,
    val weatherPlace: Place? = null,
    val tempUnit: TempUnit = TempUnit.AUTO,
    val note: String = "",                            // checklist items are lines; done ones start with "[x] "
    val aiProvider: AiProvider = AiProvider.NONE,     // the API key itself is kept encrypted outside these settings
    val aiModel: String = "",
    val aiBaseUrl: String = "",
    val webInspector: Boolean = false,                // lets Chrome on a computer inspect pages (chrome://inspect)
) {
    fun toJson() = JSONObject().put("searchEngine", searchEngine.name).put("shield", shield).put("blocksEnabled", blocksEnabled)
        .put("theme", theme.name).put("allowedSites", JSONArray(allowedSites)).put("translateTo", translateTo)
        .put("skin", skin.name).put("widgets", JSONArray(widgets.map { it.name })).put("clockStyle", clockStyle.name)
        .put("weatherStyle", weatherStyle.name).put("calendarStyle", calendarStyle.name).put("notesStyle", notesStyle.name)
        .put("weatherPlace", weatherPlace?.toJson() ?: JSONObject.NULL).put("tempUnit", tempUnit.name).put("note", note)
        .put("aiProvider", aiProvider.name).put("aiModel", aiModel).put("aiBaseUrl", aiBaseUrl).put("webInspector", webInspector)
    companion object {
        fun from(o: JSONObject): AppSettings {
            val d = AppSettings()
            val a = o.optJSONArray("allowedSites")
            val w = o.optJSONArray("widgets")
            return AppSettings(
                searchEngine = enumOr(o.optString("searchEngine"), d.searchEngine),
                shield = o.optBoolean("shield", true), blocksEnabled = o.optBoolean("blocksEnabled", true),
                theme = enumOr(o.optString("theme"), d.theme),
                allowedSites = if (a == null) emptyList() else List(a.length()) { a.getString(it) },
                translateTo = o.optString("translateTo", d.translateTo),
                skin = enumOr(o.optString("skin"), d.skin),
                widgets = if (w == null) emptyList() else List(w.length()) { w.getString(it) }.mapNotNull { n -> Widget.entries.firstOrNull { it.name == n } },
                clockStyle = enumOr(o.optString("clockStyle"), d.clockStyle),
                weatherStyle = enumOr(o.optString("weatherStyle"), d.weatherStyle),
                calendarStyle = enumOr(o.optString("calendarStyle"), d.calendarStyle),
                notesStyle = enumOr(o.optString("notesStyle"), d.notesStyle),
                weatherPlace = Place.from(o.optJSONObject("weatherPlace")),
                tempUnit = enumOr(o.optString("tempUnit"), d.tempUnit),
                note = o.optString("note", ""),
                aiProvider = enumOr(o.optString("aiProvider"), d.aiProvider),
                aiModel = o.optString("aiModel", ""), aiBaseUrl = o.optString("aiBaseUrl", ""),
                webInspector = o.optBoolean("webInspector", false),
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
