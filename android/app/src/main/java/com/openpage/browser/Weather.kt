package com.openpage.browser

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale

/** Weather from Open-Meteo (no account, no key). Only the chosen city's location is sent. */
object Weather {
    data class Day(val date: String, val code: Int, val hi: Int, val lo: Int)
    data class Now(val place: String, val unit: String, val temp: Int, val code: Int, val day: Boolean, val hi: Int, val lo: Int, val days: List<Day>)

    private var cache: Pair<String, Pair<Long, Now>>? = null

    fun unitFor(u: TempUnit): String = when (u) {
        TempUnit.C -> "c"; TempUnit.F -> "f"
        TempUnit.AUTO -> if (Locale.getDefault().country.uppercase() in setOf("US", "LR", "MM", "BS", "BZ", "KY", "PW")) "f" else "c"
    }

    private fun get(url: String): JSONObject {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 10_000; c.readTimeout = 10_000
        c.setRequestProperty("User-Agent", "OpenPage-Android")
        try {
            if (c.responseCode !in 200..299) throw Exception("HTTP ${c.responseCode}")
            return JSONObject(c.inputStream.bufferedReader().readText())
        } finally { c.disconnect() }
    }

    suspend fun now(p: Place, unitSetting: TempUnit): Now? = withContext(Dispatchers.IO) {
        val unit = unitFor(unitSetting)
        val key = "${p.lat},${p.lon},$unit"
        cache?.let { (k, v) -> if (k == key && System.currentTimeMillis() - v.first < 20 * 60_000) return@withContext v.second }
        runCatching {
            val j = get("https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}" +
                "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,weather_code" +
                "&forecast_days=5&timezone=auto&temperature_unit=" + (if (unit == "f") "fahrenheit" else "celsius"))
            val cur = j.getJSONObject("current"); val d = j.getJSONObject("daily")
            val times = d.getJSONArray("time"); val hi = d.getJSONArray("temperature_2m_max"); val lo = d.getJSONArray("temperature_2m_min"); val codes = d.optJSONArray("weather_code")
            val days = List(minOf(5, times.length())) { i -> Day(times.getString(i), codes?.optInt(i, 3) ?: 3, Math.round(hi.getDouble(i)).toInt(), Math.round(lo.getDouble(i)).toInt()) }
            Now(p.name, unit, Math.round(cur.getDouble("temperature_2m")).toInt(), cur.getInt("weather_code"), cur.optInt("is_day", 1) == 1,
                days.firstOrNull()?.hi ?: 0, days.firstOrNull()?.lo ?: 0, days)
        }.getOrNull()?.also { cache = key to (System.currentTimeMillis() to it) } ?: cache?.takeIf { it.first == key }?.second?.second
    }

    /** Looks up a city by name. Null if nothing matched; throws if offline. */
    suspend fun findCity(name: String): Place? = withContext(Dispatchers.IO) {
        val j = get("https://geocoding-api.open-meteo.com/v1/search?count=1&language=${Locale.getDefault().language}&name=" + URLEncoder.encode(name, "UTF-8"))
        val r = j.optJSONArray("results")?.optJSONObject(0) ?: return@withContext null
        val admin = r.optString("admin1").takeIf { it.isNotEmpty() && it != r.optString("name") }
        Place(listOfNotNull(r.optString("name"), admin, r.optString("country_code").ifEmpty { null }).joinToString(", "), r.getDouble("latitude"), r.getDouble("longitude"))
    }

    fun label(code: Int) = when {
        code == 0 -> "Clear"; code <= 2 -> "Partly cloudy"; code == 3 -> "Cloudy"; code <= 48 -> "Fog"; code <= 57 -> "Drizzle"
        code <= 67 -> "Rain"; code <= 77 -> "Snow"; code <= 82 -> "Showers"; code <= 86 -> "Snow showers"; else -> "Thunderstorm"
    }
}
