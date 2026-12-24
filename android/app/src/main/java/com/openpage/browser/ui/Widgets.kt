package com.openpage.browser.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.AcUnit
import androidx.compose.material.icons.outlined.Cloud
import androidx.compose.material.icons.outlined.Dehaze
import androidx.compose.material.icons.outlined.Grain
import androidx.compose.material.icons.outlined.NightsStay
import androidx.compose.material.icons.outlined.Thunderstorm
import androidx.compose.material.icons.outlined.WbCloudy
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.openpage.browser.BrowserStore
import com.openpage.browser.CalendarStyle
import com.openpage.browser.ClockStyle
import com.openpage.browser.NotesStyle
import com.openpage.browser.Weather
import com.openpage.browser.WeatherStyle
import com.openpage.browser.Widget
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.time.format.TextStyle as JTextStyle
import java.time.temporal.WeekFields
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** Clock, weather, calendar and notes on the start page, in the styles picked in Settings. */
@Composable
fun StartWidgets(store: BrowserStore, onSettings: () -> Unit) {
    val s = store.settings
    if (s.widgets.isEmpty()) return
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        for (w in Widget.entries.filter { it in s.widgets }) when (w) {
            Widget.CLOCK -> ClockWidget(s.clockStyle)
            Widget.WEATHER -> WeatherWidget(store, onSettings)
            Widget.CALENDAR -> CalendarWidget(s.calendarStyle)
            Widget.NOTES -> NotesWidget(store)
        }
    }
}

@Composable
private fun Card(modifier: Modifier = Modifier, bg: Color? = null, content: @Composable () -> Unit) {
    val c = MaterialTheme.colorScheme
    Box(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
        .background(bg?.let { SolidColor(it) } ?: Brush.verticalGradient(listOf(c.surfaceContainerLowest.copy(alpha = .95f), c.surfaceContainerHigh)))
        .border(1.dp, c.outlineVariant.copy(alpha = .5f), RoundedCornerShape(16.dp)).padding(14.dp)) { content() }
}

@Composable
private fun now(everySecond: Boolean): Date {
    val t by produceState(Date(), everySecond) {
        while (true) { delay(if (everySecond) 1000L - System.currentTimeMillis() % 1000 else 60_000L - System.currentTimeMillis() % 60_000); value = Date() }
    }
    return t
}

private fun timeParts(d: Date): Triple<String, String, String> {
    val is24 = (DateFormat.getTimeInstance(DateFormat.SHORT) as? SimpleDateFormat)?.toPattern()?.let { 'H' in it || 'k' in it } ?: false
    val c = Calendar.getInstance().apply { time = d }
    val h = if (is24) c.get(Calendar.HOUR_OF_DAY) else (c.get(Calendar.HOUR).let { if (it == 0) 12 else it })
    val ampm = if (is24) "" else SimpleDateFormat("a", Locale.getDefault()).format(d)
    return Triple(h.toString(), "%02d".format(c.get(Calendar.MINUTE)), ampm)
}

@Composable
private fun ClockWidget(style: ClockStyle) {
    val d = now(style == ClockStyle.ANALOG || style == ClockStyle.LCD)
    val c = MaterialTheme.colorScheme
    val (h, m, ap) = timeParts(d)
    val longDate = SimpleDateFormat("EEEE, MMMM d", Locale.getDefault()).format(d)
    val shortDate = SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(d)
    when (style) {
        ClockStyle.DIGITAL -> Card { Column {
            Text(DateFormat.getTimeInstance(DateFormat.SHORT).format(d), fontSize = 30.sp, fontWeight = FontWeight.Bold)
            Text(longDate, style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
        } }
        ClockStyle.ANALOG -> Card { Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            val cal = Calendar.getInstance().apply { time = d }
            val sec = cal.get(Calendar.SECOND); val min = cal.get(Calendar.MINUTE) + sec / 60f; val hr = cal.get(Calendar.HOUR) + min / 60f
            val face = c.surfaceContainerLowest; val line = c.outlineVariant; val ink = c.onSurface; val muted = c.onSurfaceVariant; val acc = c.primary
            Canvas(Modifier.size(150.dp)) {
                val r = size.minDimension / 2; val ctr = center
                drawCircle(face, r * .96f); drawCircle(line, r * .96f, style = androidx.compose.ui.graphics.drawscope.Stroke(2f))
                for (i in 0 until 12) rotate(i * 30f, ctr) {
                    val big = i % 3 == 0
                    drawLine(if (big) ink else muted, Offset(ctr.x, ctr.y - r * (if (big) .70f else .76f)), Offset(ctr.x, ctr.y - r * .86f), if (big) 5f else 2.5f, StrokeCap.Round)
                }
                rotate(hr * 30f, ctr) { drawLine(ink, ctr, Offset(ctr.x, ctr.y - r * .46f), 9f, StrokeCap.Round) }
                rotate(min * 6f, ctr) { drawLine(ink, ctr, Offset(ctr.x, ctr.y - r * .70f), 6f, StrokeCap.Round) }
                rotate(sec * 6f, ctr) { drawLine(acc, Offset(ctr.x, ctr.y + r * .16f), Offset(ctr.x, ctr.y - r * .76f), 2.5f, StrokeCap.Round) }
                drawCircle(acc, 6f, ctr)
            }
            Spacer(Modifier.height(6.dp))
            Text(shortDate, style = MaterialTheme.typography.bodyMedium, color = muted)
        } }
        ClockStyle.MINIMAL -> Card { Column {
            Row { Text(h, fontSize = 56.sp, fontWeight = FontWeight.ExtraLight); Spacer(Modifier.width(6.dp)); Text(m, fontSize = 56.sp, fontWeight = FontWeight.ExtraLight, color = c.primary) }
            Text((shortDate + if (ap.isNotEmpty()) " · $ap" else "").uppercase(), style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant, letterSpacing = 1.sp)
        } }
        ClockStyle.FLIP -> Card { Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                FlipPair(h.padStart(2, '0')); Text(" : ", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = c.onSurfaceVariant); FlipPair(m)
                if (ap.isNotEmpty()) { Spacer(Modifier.width(6.dp)); Text(ap, style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant) }
            }
            Spacer(Modifier.height(8.dp)); Text(longDate, style = MaterialTheme.typography.bodyMedium, color = c.onSurfaceVariant)
        } }
        ClockStyle.LCD -> Card { Column {
            val sec = "%02d".format(Calendar.getInstance().apply { time = d }.get(Calendar.SECOND))
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Brush.verticalGradient(listOf(Color(0xFFC8D6B0), Color(0xFFB4C49A))))
                .padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.Bottom) {
                val lcd = Color(0xFF1D2A14)
                Text("${h.padStart(2, ' ')}${if (sec.last().code % 2 == 0) ":" else " "}$m", fontFamily = FontFamily.Monospace, fontSize = 40.sp, fontWeight = FontWeight.Bold, color = lcd)
                Spacer(Modifier.width(6.dp)); Text(sec, fontFamily = FontFamily.Monospace, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = lcd, modifier = Modifier.padding(bottom = 6.dp))
                Spacer(Modifier.weight(1f)); Text(ap, fontFamily = FontFamily.Monospace, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = lcd, modifier = Modifier.padding(bottom = 6.dp))
            }
            Spacer(Modifier.height(6.dp))
            Text(SimpleDateFormat("EEE MM/dd", Locale.getDefault()).format(d).uppercase(), fontFamily = FontFamily.Monospace, letterSpacing = 2.sp,
                style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
        } }
    }
}

@Composable
private fun FlipPair(v: String) = Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
    v.forEach { ch ->
        Box(Modifier.size(42.dp, 58.dp).clip(RoundedCornerShape(8.dp))
            .background(Brush.verticalGradient(0f to Color(0xFF34373E), .5f to Color(0xFF2A2D33), .5f to Color(0xFF202227), 1f to Color(0xFF26292E)))
            .drawBehind { drawLine(Color.Black.copy(alpha = .55f), Offset(0f, size.height / 2), Offset(size.width, size.height / 2), 2f) },
            contentAlignment = Alignment.Center) { Text(ch.toString(), fontSize = 36.sp, fontWeight = FontWeight.Bold, color = Color(0xFFF4F5F7)) }
    }
}

fun weatherIcon(code: Int, day: Boolean): ImageVector = when {
    code == 0 -> if (day) Icons.Outlined.WbSunny else Icons.Outlined.NightsStay
    code <= 2 -> Icons.Outlined.WbCloudy; code == 3 -> Icons.Outlined.Cloud; code <= 48 -> Icons.Outlined.Dehaze
    code <= 67 || code in 80..82 -> Icons.Outlined.Grain; code <= 77 || code == 85 || code == 86 -> Icons.Outlined.AcUnit
    else -> Icons.Outlined.Thunderstorm
}

@Composable
private fun WeatherWidget(store: BrowserStore, onSettings: () -> Unit) {
    val s = store.settings; val c = MaterialTheme.colorScheme
    val place = s.weatherPlace
    if (place == null) { Card(Modifier.clickable(onClick = onSettings)) { Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Outlined.WbCloudy, null, tint = c.primary); Spacer(Modifier.width(10.dp)); Text("Set your city for weather in Settings", color = c.onSurfaceVariant) } }; return }
    var w by remember(place, s.tempUnit) { mutableStateOf<Weather.Now?>(null) }
    var failed by remember(place, s.tempUnit) { mutableStateOf(false) }
    LaunchedEffect(place, s.tempUnit) { while (true) { val r = Weather.now(place, s.tempUnit); w = r; failed = r == null; delay(20 * 60_000L) } }
    val n = w
    if (n == null) { Card { Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Outlined.Cloud, null, tint = c.primary); Spacer(Modifier.width(10.dp))
        Text(if (failed) "Weather unavailable" else "Loading weather…", color = c.onSurfaceVariant) } }; return }
    val deg = "°" + n.unit.uppercase()
    when (s.weatherStyle) {
        WeatherStyle.CARD -> Card { Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(weatherIcon(n.code, n.day), null, Modifier.size(40.dp), tint = c.primary); Spacer(Modifier.width(12.dp))
            Column { Text("${n.temp}$deg", fontSize = 26.sp, fontWeight = FontWeight.SemiBold); Text(Weather.label(n.code), color = c.onSurfaceVariant)
                Text("H ${n.hi}° · L ${n.lo}°", color = c.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                Text(n.place, color = c.onSurfaceVariant, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        } }
        WeatherStyle.BIG -> Card { Column {
            Row(verticalAlignment = Alignment.CenterVertically) { Icon(weatherIcon(n.code, n.day), null, Modifier.size(52.dp), tint = c.primary); Spacer(Modifier.width(12.dp))
                Text("${n.temp}°", fontSize = 64.sp, fontWeight = FontWeight.Light) }
            Text(Weather.label(n.code), fontWeight = FontWeight.SemiBold)
            Text("H ${n.hi}° · L ${n.lo}°  ·  ${n.place}", color = c.onSurfaceVariant, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        } }
        WeatherStyle.COMPACT -> Card { Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(weatherIcon(n.code, n.day), null, Modifier.size(24.dp), tint = c.primary); Spacer(Modifier.width(8.dp))
            Text("${n.temp}$deg", fontWeight = FontWeight.Bold); Spacer(Modifier.width(8.dp))
            Text(Weather.label(n.code), color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        } }
        WeatherStyle.FORECAST -> Card { Column {
            Row(verticalAlignment = Alignment.CenterVertically) { Icon(weatherIcon(n.code, n.day), null, Modifier.size(34.dp), tint = c.primary); Spacer(Modifier.width(10.dp))
                Text("${n.temp}$deg", fontSize = 26.sp, fontWeight = FontWeight.SemiBold); Spacer(Modifier.width(10.dp))
                Column { Text(Weather.label(n.code), style = MaterialTheme.typography.bodySmall); Text(n.place, color = c.onSurfaceVariant, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis) } }
            Spacer(Modifier.height(8.dp))
            Box(Modifier.fillMaxWidth().height(1.dp).background(c.outlineVariant))
            n.days.forEachIndexed { i, day ->
                Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    val name = if (i == 0) "Today" else runCatching { LocalDate.parse(day.date).dayOfWeek.getDisplayName(JTextStyle.SHORT, Locale.getDefault()) }.getOrDefault("")
                    Text(name, Modifier.weight(1f), color = c.onSurfaceVariant)
                    Icon(weatherIcon(day.code, true), null, Modifier.size(20.dp), tint = c.primary)
                    Text("${day.hi}°", Modifier.width(44.dp), textAlign = TextAlign.End, fontWeight = FontWeight.SemiBold)
                    Text("${day.lo}°", Modifier.width(40.dp), textAlign = TextAlign.End, color = c.onSurfaceVariant)
                }
            }
        } }
    }
}

@Composable
private fun CalendarWidget(style: CalendarStyle) {
    val d = now(false); val c = MaterialTheme.colorScheme
    val today = LocalDate.now(); val loc = Locale.getDefault()
    val first = WeekFields.of(loc).firstDayOfWeek
    when (style) {
        CalendarStyle.DAY -> Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.surfaceContainerLowest).border(1.dp, c.outlineVariant.copy(alpha = .5f), RoundedCornerShape(16.dp))) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(today.month.getDisplayName(JTextStyle.FULL, loc).uppercase(), Modifier.fillMaxWidth().background(Color(0xFFE5484D)).padding(vertical = 7.dp),
                    color = Color.White, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, letterSpacing = 2.sp)
                Text(today.dayOfMonth.toString(), fontSize = 64.sp, fontWeight = FontWeight.Light)
                Text(today.dayOfWeek.getDisplayName(JTextStyle.FULL, loc), color = c.onSurfaceVariant, modifier = Modifier.padding(bottom = 12.dp))
            }
        }
        CalendarStyle.WEEK -> Card { Column {
            Text(SimpleDateFormat("EEEE, MMMM d", loc).format(d), fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(8.dp))
            val start = today.minusDays(((today.dayOfWeek.value - first.value + 7) % 7).toLong())
            Row(Modifier.fillMaxWidth()) { for (i in 0 until 7) { val day = start.plusDays(i.toLong()); val on = day == today
                Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(if (on) c.primary else Color.Transparent).padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(day.dayOfWeek.getDisplayName(JTextStyle.NARROW, loc), style = MaterialTheme.typography.labelSmall, color = if (on) c.onPrimary else c.onSurfaceVariant)
                    Text(day.dayOfMonth.toString(), fontWeight = FontWeight.SemiBold, color = if (on) c.onPrimary else c.onSurface)
                } } }
        } }
        CalendarStyle.MONTH -> Card { Column {
            Text(SimpleDateFormat("LLLL yyyy", loc).format(d), fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(6.dp))
            val firstOfMonth = today.withDayOfMonth(1); val lead = (firstOfMonth.dayOfWeek.value - first.value + 7) % 7
            val cells = List(lead) { 0 } + (1..today.lengthOfMonth()).toList()
            Row(Modifier.fillMaxWidth()) { for (i in 0 until 7) Text(first.plus(i.toLong()).getDisplayName(JTextStyle.NARROW, loc), Modifier.weight(1f),
                textAlign = TextAlign.Center, style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant) }
            cells.chunked(7).forEach { wk -> Row(Modifier.fillMaxWidth().padding(top = 2.dp)) {
                wk.forEach { n -> Box(Modifier.weight(1f).height(28.dp), contentAlignment = Alignment.Center) {
                    if (n > 0) { val on = n == today.dayOfMonth
                        Box(Modifier.size(28.dp).clip(CircleShape).background(if (on) c.primary else Color.Transparent), contentAlignment = Alignment.Center) {
                            Text(n.toString(), style = MaterialTheme.typography.bodySmall, color = if (on) c.onPrimary else c.onSurface, fontWeight = if (on) FontWeight.Bold else null) } }
                } }
                repeat(7 - wk.size) { Spacer(Modifier.weight(1f)) }
            } }
        } }
    }
}

private data class Item(val done: Boolean, val text: String)
private fun items(note: String) = note.split('\n').filter { it.isNotBlank() }.map { l -> Item(l.startsWith("[x] ", true), l.removePrefix("[x] ").removePrefix("[X] ").removePrefix("[ ] ")) }
private fun join(list: List<Item>) = list.joinToString("\n") { (if (it.done) "[x] " else "") + it.text }.take(2000)

@Composable
private fun NotesWidget(store: BrowserStore) {
    val s = store.settings; val c = MaterialTheme.colorScheme
    fun save(t: String) = store.updateSettings { it.copy(note = t.take(2000)) }
    when (s.notesStyle) {
        NotesStyle.CHECKLIST -> Card { Column {
            val list = items(s.note)
            list.forEachIndexed { i, it ->
                Row(Modifier.fillMaxWidth().clickable { save(join(list.toMutableList().also { l -> l[i] = it.copy(done = !it.done) })) }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(22.dp).clip(CircleShape).background(if (it.done) c.primary else Color.Transparent).border(1.5.dp, if (it.done) c.primary else c.onSurfaceVariant, CircleShape),
                        contentAlignment = Alignment.Center) { if (it.done) Icon(Icons.Filled.Check, null, Modifier.size(15.dp), tint = c.onPrimary) }
                    Spacer(Modifier.width(10.dp))
                    Text(it.text, Modifier.weight(1f), color = if (it.done) c.onSurfaceVariant else c.onSurface, textDecoration = if (it.done) TextDecoration.LineThrough else null)
                    Icon(Icons.Filled.Close, "Remove", Modifier.size(18.dp).clickable { save(join(list.toMutableList().also { l -> l.removeAt(i) })) }, tint = c.onSurfaceVariant)
                }
            }
            var add by remember { mutableStateOf("") }
            BasicTextField(add, { add = it }, Modifier.fillMaxWidth().padding(top = 6.dp).clip(RoundedCornerShape(10.dp)).border(1.dp, c.outlineVariant, RoundedCornerShape(10.dp)).padding(10.dp),
                singleLine = true, textStyle = TextStyle(color = c.onSurface, fontSize = 15.sp), cursorBrush = SolidColor(c.primary),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { val t = add.replace(Regex("\\s+"), " ").trim(); if (t.isNotEmpty()) { save(join(list + Item(false, t))); add = "" } }),
                decorationBox = { inner -> if (add.isEmpty()) Text("Add a to-do", color = c.onSurfaceVariant, fontSize = 15.sp); inner() })
        } }
        else -> {
            val sticky = s.notesStyle == NotesStyle.STICKY; val lined = s.notesStyle == NotesStyle.LINED
            var text by remember { mutableStateOf(s.note.replace(Regex("(?im)^\\[x] "), "✓ ")) }
            val ink = when { sticky -> Color(0xFF4A3B00); lined -> Color(0xFF2C2A26); else -> c.onSurface }
            val lineH = 26.sp
            Box(Modifier.fillMaxWidth().then(if (sticky) Modifier.rotate(-.6f) else Modifier).clip(RoundedCornerShape(14.dp))
                .background(when { sticky -> Brush.verticalGradient(listOf(Color(0xFFFFF3A6), Color(0xFFFDE88A))); lined -> SolidColor(Color(0xFFFFFDF7)); else -> SolidColor(c.surfaceContainerLowest) })
                .border(1.dp, when { sticky -> Color(0xFFE9CF5B); lined -> Color(0xFFE4DCCB); else -> c.outlineVariant.copy(alpha = .5f) }, RoundedCornerShape(14.dp))
                .then(if (lined) Modifier.drawBehind {
                    val step = lineH.toPx(); var y = 12.dp.toPx() + step
                    while (y < size.height) { drawLine(Color(0x4D5A82C8), Offset(0f, y), Offset(size.width, y), 1.5f); y += step }
                    drawLine(Color(0x73E5484D), Offset(28.dp.toPx(), 0f), Offset(28.dp.toPx(), size.height), 1.5f)
                } else Modifier)) {
                BasicTextField(text, { text = it; save(it.replace(Regex("(?m)^✓ "), "[x] ")) },
                    Modifier.fillMaxWidth().heightIn(min = 120.dp).padding(start = if (lined) 38.dp else 14.dp, end = 14.dp, top = 12.dp, bottom = 12.dp),
                    textStyle = TextStyle(color = ink, fontSize = 16.sp, lineHeight = if (lined) lineH else 22.sp, fontFamily = if (sticky) FontFamily.Cursive else FontFamily.Default),
                    cursorBrush = SolidColor(c.primary),
                    decorationBox = { inner -> if (text.isEmpty()) Text("Notes", color = ink.copy(alpha = .5f), fontSize = 16.sp); inner() })
            }
        }
    }
}
