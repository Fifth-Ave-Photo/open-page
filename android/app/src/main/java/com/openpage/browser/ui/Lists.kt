package com.openpage.browser.ui

import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.text.format.DateFormat
import android.text.format.DateUtils
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.openpage.browser.AppTheme
import com.openpage.browser.AiProvider
import com.openpage.browser.CalendarStyle
import com.openpage.browser.ClockStyle
import com.openpage.browser.NotesStyle
import com.openpage.browser.Screen
import com.openpage.browser.Skin
import com.openpage.browser.TempUnit
import com.openpage.browser.Weather
import com.openpage.browser.WeatherStyle
import com.openpage.browser.Widget
import android.widget.Toast
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import com.openpage.browser.Block
import com.openpage.browser.BlockColor
import com.openpage.browser.BrowserStore
import com.openpage.browser.BuildConfig
import com.openpage.browser.PageShield
import com.openpage.browser.R
import com.openpage.browser.SearchEngine
import com.openpage.browser.Translator
import com.openpage.browser.WebPool
import com.openpage.browser.WebTab
import com.openpage.browser.shortHost
import java.util.Calendar
import java.util.Date

@Composable
private fun SearchBox(query: String, onChange: (String) -> Unit) {
    TextField(
        value = query, onValueChange = onChange,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
        placeholder = { Text(stringResource(R.string.search)) },
        leadingIcon = { Icon(Icons.Filled.Search, null) },
        trailingIcon = { if (query.isNotEmpty()) IconButton(onClick = { onChange("") }) { Icon(Icons.Filled.Close, stringResource(R.string.clear)) } },
        singleLine = true, shape = RoundedCornerShape(14.dp),
        colors = TextFieldDefaults.colors(focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent),
    )
}

@Composable
private fun Empty(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, detail: String? = null) {
    Column(Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Icon(icon, null, Modifier.size(44.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.size(12.dp))
        Text(title, style = MaterialTheme.typography.titleMedium)
        detail?.let { Spacer(Modifier.size(6.dp)); Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center) }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun BookmarksScreen(store: BrowserStore, onClose: () -> Unit) {
    var query by remember { mutableStateOf("") }
    val ctx = LocalContext.current
    FullScreen(stringResource(R.string.bookmarks), onClose) {
        if (store.bookmarks.isEmpty()) { Empty(Icons.Outlined.Bookmark, stringResource(R.string.no_bookmarks), stringResource(R.string.bookmarks_hint)); return@FullScreen }
        SearchBox(query) { query = it }
        val items = store.bookmarks.filter { query.isEmpty() || it.title.contains(query, true) || it.url.contains(query, true) }
        LazyColumn(Modifier.weight(1f)) {
            items(items, key = { it.id }) { b ->
                var menu by remember { mutableStateOf(false) }
                Box {
                    ListItem(
                        headlineContent = { Text(b.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        supportingContent = { Text(shortHost(b.url), maxLines = 1) },
                        leadingContent = { SiteIcon(b.url, 28.dp) },
                        trailingContent = { IconButton(onClick = { store.removeBookmark(b.id) }) { Icon(Icons.Outlined.Delete, stringResource(R.string.remove_bookmark)) } },
                        modifier = Modifier.combinedClickable(onClick = { store.open(b.url); onClose() }, onLongClick = { menu = true }),
                    )
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(text = { Text(stringResource(R.string.open_in_new_tab)) }, onClick = { menu = false; store.newTab(b.url); onClose() })
                        DropdownMenuItem(text = { Text(stringResource(R.string.copy_link)) }, onClick = { menu = false; copyLink(ctx, b.url) })
                    }
                }
            }
        }
    }
}

private fun dayTitle(ctx: Context, d: Long): String = when {
    DateUtils.isToday(d) -> ctx.getString(R.string.today)
    DateUtils.isToday(d + DateUtils.DAY_IN_MILLIS) -> ctx.getString(R.string.yesterday)
    else -> DateUtils.formatDateTime(ctx, d, DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_SHOW_WEEKDAY or DateUtils.FORMAT_SHOW_YEAR)
}

private fun startOfDay(t: Long): Long = Calendar.getInstance().apply {
    timeInMillis = t; set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
}.timeInMillis

@Composable
fun HistoryScreen(store: BrowserStore, onClose: () -> Unit) {
    var query by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf(false) }
    val ctx = LocalContext.current
    val timeFmt = remember { DateFormat.getTimeFormat(ctx) }
    FullScreen(stringResource(R.string.history), onClose, actions = {
        TextButton(onClick = { confirm = true }, enabled = store.history.isNotEmpty()) { Text(stringResource(R.string.clear)) }
    }) {
        if (store.history.isEmpty()) { Empty(Icons.Outlined.History, stringResource(R.string.no_history)); return@FullScreen }
        SearchBox(query) { query = it }
        val items = store.history.asSequence().filter { query.isEmpty() || it.title.contains(query, true) || it.url.contains(query, true) }.take(1500).toList()
        val days = items.groupBy { startOfDay(it.date) }.toSortedMap(compareByDescending { it })
        LazyColumn(Modifier.weight(1f)) {
            days.forEach { (day, list) ->
                item(key = "d$day") { SectionLabel(dayTitle(ctx, day)) }
                items(list, key = { it.id }) { h ->
                    ListItem(
                        headlineContent = { Text(h.title.ifEmpty { h.url }, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        supportingContent = { Text("${shortHost(h.url)} · ${timeFmt.format(Date(h.date))}", maxLines = 1) },
                        leadingContent = { SiteIcon(h.url, 28.dp) },
                        modifier = Modifier.clickable { store.open(h.url); onClose() },
                    )
                }
            }
        }
    }
    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false },
        title = { Text(stringResource(R.string.clear_all_history_q)) },
        confirmButton = { TextButton(onClick = { confirm = false; store.clearHistory() }) { Text(stringResource(R.string.clear_history), color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text(stringResource(R.string.cancel)) } },
    )
}

@Composable
private fun <T> ChoiceDialog(title: String, options: List<Pair<T, String>>, selected: T, onPick: (T) -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                options.forEach { (v, label) ->
                    Row(Modifier.fillMaxWidth().selectable(v == selected) { onPick(v); onDismiss() }.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = v == selected, onClick = null); Spacer(Modifier.width(12.dp)); Text(label)
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
}

@Composable
private fun SettingRow(title: String, value: String? = null, onClick: () -> Unit) {
    ListItem(
        headlineContent = { Text(title) },
        supportingContent = if (value != null) { { Text(value) } } else null,
        modifier = Modifier.clickable(onClick = onClick),
    )
}

@Composable
private fun SwitchRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    ListItem(
        headlineContent = { Text(title) },
        trailingContent = { Switch(checked = checked, onCheckedChange = onChange) },
        modifier = Modifier.clickable { onChange(!checked) },
    )
}

@Composable
private fun Footnote(text: String) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
}

@Composable
fun SettingsScreen(store: BrowserStore, pool: WebPool, onClose: () -> Unit) {
    var page by remember { mutableStateOf("") }   // "", "blocks", "allowed"
    var pick by remember { mutableStateOf("") }   // "engine", "theme", "lang"
    var confirmData by remember { mutableStateOf(false) }
    val ctx = LocalContext.current
    val s = store.settings
    val roleLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {}

    when (page) {
        "blocks" -> { BlocksScreen(store, onClose = { page = "" }); return }
        "allowed" -> { AllowedSitesScreen(store, onClose = { page = "" }); return }
    }
    val themeNames = mapOf(AppTheme.SYSTEM to stringResource(R.string.match_system), AppTheme.LIGHT to stringResource(R.string.light), AppTheme.DARK to stringResource(R.string.dark))

    FullScreen(stringResource(R.string.settings), onClose) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            SectionLabel(stringResource(R.string.search))
            SettingRow(stringResource(R.string.search_engine), s.searchEngine.label) { pick = "engine" }
            SectionLabel(stringResource(R.string.appearance))
            SettingRow(stringResource(R.string.theme), if (s.skin != Skin.NONE) s.skin.label else themeNames[s.theme]) { pick = "theme" }
            SettingRow("Skin", s.skin.label) { pick = "skin" }

            SectionLabel("Start page widgets")
            Widget.entries.forEach { w ->
                SwitchRow(w.name.lowercase().replaceFirstChar { it.uppercase() }, w in s.widgets) { on ->
                    store.updateSettings { st -> st.copy(widgets = Widget.entries.filter { x -> if (x == w) on else x in st.widgets }) } }
            }
            if (Widget.CLOCK in s.widgets) SettingRow("Clock style", s.clockStyle.label) { pick = "clock" }
            if (Widget.WEATHER in s.widgets) {
                SettingRow("Weather style", s.weatherStyle.label) { pick = "weather" }
                SettingRow("Weather city", s.weatherPlace?.name ?: "Not set") { pick = "city" }
                SettingRow("Temperature", mapOf(TempUnit.AUTO to "Automatic", TempUnit.C to "°C", TempUnit.F to "°F")[s.tempUnit]) { pick = "unit" }
            }
            if (Widget.CALENDAR in s.widgets) SettingRow("Calendar style", s.calendarStyle.label) { pick = "calendar" }
            if (Widget.NOTES in s.widgets) SettingRow("Notes style", s.notesStyle.label) { pick = "notes" }
            Footnote("Shown on new tabs. Weather uses Open-Meteo: only your city's location is sent, and only while Weather is on.")

            SectionLabel("AI assistant")
            SettingRow("AI assistant", if (s.aiProvider == AiProvider.NONE) "Set up with your own OpenAI, Anthropic, Gemini or compatible API key" else s.aiProvider.label + " · " + s.aiModel) {
                onClose(); store.screen = Screen.AI }

            SectionLabel("Developer")
            SwitchRow("Web inspector", s.webInspector) { v -> store.updateSettings { it.copy(webInspector = v) } }
            Footnote("Lets Chrome on a computer inspect pages in Open Page: connect with USB, turn on USB debugging, then open chrome://inspect. View page source is in the ⋮ menu.")

            SectionLabel(stringResource(R.string.blocks))
            SwitchRow(stringResource(R.string.use_blocks), s.blocksEnabled) { v -> store.updateSettings { it.copy(blocksEnabled = v) } }
            if (s.blocksEnabled) SettingRow(stringResource(R.string.edit_blocks)) { page = "blocks" }
            Footnote(stringResource(R.string.blocks_explainer))

            SectionLabel(stringResource(R.string.privacy))
            SwitchRow(stringResource(R.string.page_shield), s.shield) { v -> store.updateSettings { it.copy(shield = v) } }
            if (s.allowedSites.isNotEmpty()) SettingRow(stringResource(R.string.sites_shield_off_count, s.allowedSites.size)) { page = "allowed" }
            Footnote(when {
                PageShield.ready -> stringResource(R.string.shield_status_on)
                PageShield.failed -> stringResource(R.string.shield_failed)
                else -> stringResource(R.string.shield_getting_ready)
            })

            SectionLabel(stringResource(R.string.translate_page))
            SettingRow(stringResource(R.string.translate_pages_to), Translator.languages.firstOrNull { it.first == s.translateTo }?.second ?: s.translateTo) { pick = "lang" }

            HorizontalDivider(Modifier.padding(vertical = 8.dp))
            ListItem(headlineContent = { Text(stringResource(R.string.clear_history), color = MaterialTheme.colorScheme.error) },
                modifier = Modifier.clickable { store.clearHistory() })
            ListItem(headlineContent = { Text(stringResource(R.string.clear_cookies_data), color = MaterialTheme.colorScheme.error) },
                modifier = Modifier.clickable { confirmData = true })

            SectionLabel(stringResource(R.string.about))
            ListItem(headlineContent = { Text(stringResource(R.string.version)) }, trailingContent = { Text(BuildConfig.VERSION_NAME) })
            SettingRow("openpagebrowser.com") { store.newTab("https://openpagebrowser.com", privately = false); onClose() }
            SettingRow(stringResource(R.string.set_default_browser)) {
                val rm = ctx.getSystemService(RoleManager::class.java)
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_BROWSER) && !rm.isRoleHeld(RoleManager.ROLE_BROWSER)) {
                    roleLauncher.launch(rm.createRequestRoleIntent(RoleManager.ROLE_BROWSER))
                } else {
                    runCatching { ctx.startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)) }
                }
            }
            SettingRow(stringResource(R.string.privacy_policy)) { store.newTab("https://openpagebrowser.com/privacy-policy/", privately = false); onClose() }
        }
    }

    when (pick) {
        "engine" -> ChoiceDialog(stringResource(R.string.search_engine), SearchEngine.entries.map { it to it.label }, s.searchEngine,
            { v -> store.updateSettings { it.copy(searchEngine = v) } }, { pick = "" })
        "theme" -> ChoiceDialog(stringResource(R.string.theme), AppTheme.entries.map { it to themeNames.getValue(it) }, s.theme,
            { v -> store.updateSettings { it.copy(theme = v) } }, { pick = "" })
        "skin" -> ChoiceDialog("Skin", Skin.entries.map { it to it.label }, s.skin, { v -> store.updateSettings { it.copy(skin = v) } }, { pick = "" })
        "clock" -> ChoiceDialog("Clock style", ClockStyle.entries.map { it to it.label }, s.clockStyle, { v -> store.updateSettings { it.copy(clockStyle = v) } }, { pick = "" })
        "weather" -> ChoiceDialog("Weather style", WeatherStyle.entries.map { it to it.label }, s.weatherStyle, { v -> store.updateSettings { it.copy(weatherStyle = v) } }, { pick = "" })
        "calendar" -> ChoiceDialog("Calendar style", CalendarStyle.entries.map { it to it.label }, s.calendarStyle, { v -> store.updateSettings { it.copy(calendarStyle = v) } }, { pick = "" })
        "notes" -> ChoiceDialog("Notes style", NotesStyle.entries.map { it to it.label }, s.notesStyle, { v -> store.updateSettings { it.copy(notesStyle = v) } }, { pick = "" })
        "unit" -> ChoiceDialog("Temperature", listOf(TempUnit.AUTO to "Automatic", TempUnit.C to "°C", TempUnit.F to "°F"), s.tempUnit, { v -> store.updateSettings { it.copy(tempUnit = v) } }, { pick = "" })
        "city" -> CityDialog(store) { pick = "" }
        "lang" -> ChoiceDialog(stringResource(R.string.translate_pages_to), Translator.languages, s.translateTo,
            { v -> store.updateSettings { it.copy(translateTo = v) } }, { pick = "" })
    }
    if (confirmData) AlertDialog(
        onDismissRequest = { confirmData = false },
        title = { Text(stringResource(R.string.clear_cookies_data)) },
        text = { Text(stringResource(R.string.signs_you_out)) },
        confirmButton = { TextButton(onClick = { confirmData = false; pool.clearAllWebsiteData() }) { Text(stringResource(R.string.clear_website_data), color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = { confirmData = false }) { Text(stringResource(R.string.cancel)) } },
    )
}

@Composable
private fun CityDialog(store: BrowserStore, onDismiss: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf(store.settings.weatherPlace?.name?.substringBefore(',') ?: "") }
    var busy by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Weather city") },
        text = { OutlinedTextField(name, { name = it }, singleLine = true, placeholder = { Text("City") }) },
        confirmButton = { TextButton(enabled = !busy, onClick = {
            if (name.isBlank()) { store.updateSettings { it.copy(weatherPlace = null) }; onDismiss(); return@TextButton }
            busy = true
            scope.launch {
                val r = runCatching { Weather.findCity(name.trim()) }
                busy = false
                r.onSuccess { p -> if (p == null) Toast.makeText(ctx, "City not found", Toast.LENGTH_SHORT).show() else { store.updateSettings { it.copy(weatherPlace = p) }; onDismiss() } }
                    .onFailure { Toast.makeText(ctx, "Couldn't reach the weather service", Toast.LENGTH_SHORT).show() }
            }
        }) { Text(if (busy) "…" else "Save") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel)) } },
    )
}

@Composable
private fun AllowedSitesScreen(store: BrowserStore, onClose: () -> Unit) {
    FullScreen(stringResource(R.string.page_shield_off), onClose) {
        LazyColumn(Modifier.weight(1f)) {
            items(store.settings.allowedSites, key = { it }) { site ->
                ListItem(
                    headlineContent = { Text(site) },
                    trailingContent = {
                        IconButton(onClick = { store.updateSettings { s -> s.copy(allowedSites = s.allowedSites - site) } }) {
                            Icon(Icons.Outlined.Delete, stringResource(R.string.shield_on_for_site))
                        }
                    },
                )
            }
        }
    }
}

@Composable
fun BlocksScreen(store: BrowserStore, onClose: () -> Unit) {
    var newName by remember { mutableStateOf("") }
    FullScreen(stringResource(R.string.blocks), onClose) {
        LazyColumn(Modifier.weight(1f)) {
            items(store.blocks, key = { it.id }) { b -> BlockRow(store, b) }
            item { Footnote(stringResource(R.string.deleting_block_explainer)) }
            item { SectionLabel(stringResource(R.string.new_block)) }
            item {
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(newName, { newName = it }, Modifier.weight(1f), placeholder = { Text(stringResource(R.string.name)) }, singleLine = true)
                    Spacer(Modifier.width(8.dp))
                    TextButton(enabled = newName.isNotBlank(), onClick = {
                        val used = store.blocks.map { it.color }.toSet()
                        store.addBlock(newName.trim(), BlockColor.entries.firstOrNull { it !in used } ?: BlockColor.GRAY)
                        newName = ""
                    }) { Text(stringResource(R.string.add)) }
                }
            }
        }
    }
}

@Composable
private fun BlockRow(store: BrowserStore, block: Block) {
    var name by remember(block.id) { mutableStateOf(block.name) }
    var colors by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Box {
            IconButton(onClick = { colors = true }) { BlockDot(block.color.color, 18.dp) }
            DropdownMenu(expanded = colors, onDismissRequest = { colors = false }) {
                BlockColor.entries.forEach { c ->
                    DropdownMenuItem(
                        text = { Text(c.label) },
                        leadingIcon = { BlockDot(c.color, 14.dp) },
                        trailingIcon = { if (c == block.color) Icon(Icons.Filled.Check, null) },
                        onClick = { colors = false; store.updateBlock(block.copy(color = c)) },
                    )
                }
            }
        }
        OutlinedTextField(name, { n -> name = n; if (n.isNotBlank()) store.updateBlock(block.copy(name = n.trim())) }, Modifier.weight(1f), singleLine = true)
        Spacer(Modifier.width(8.dp))
        Text(stringResource(R.string.n_tabs, store.tabs.count { it.blockId == block.id }), style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        IconButton(onClick = { store.deleteBlock(block.id) }, enabled = store.blocks.size > 1) { Icon(Icons.Outlined.Delete, null) }
    }
}

/** Pick a language and translate the page; or put it back. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TranslateSheet(store: BrowserStore, tab: WebTab, onClose: () -> Unit) {
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            Text(stringResource(R.string.translate_page), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
            if (tab.translatedTo != null) {
                ListItem(headlineContent = { Text(stringResource(R.string.show_original)) }, leadingContent = { Icon(Icons.AutoMirrored.Outlined.Undo, null) },
                    modifier = Modifier.clickable { tab.showOriginal(); onClose() })
                HorizontalDivider()
            }
            SectionLabel(stringResource(R.string.translate_to))
            Translator.languages.forEach { (code, name) ->
                ListItem(
                    headlineContent = { Text(name) },
                    trailingContent = { if (tab.translatedTo == code) Icon(Icons.Filled.Check, null, tint = MaterialTheme.colorScheme.primary) },
                    modifier = Modifier.clickable { store.updateSettings { it.copy(translateTo = code) }; tab.translate(code); onClose() },
                )
            }
            Footnote(stringResource(R.string.translate_notice))
        }
    }
}
