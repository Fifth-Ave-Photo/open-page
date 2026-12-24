package com.openpage.browser.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.BookmarkAdd
import androidx.compose.material.icons.outlined.BookmarkRemove
import androidx.compose.material.icons.outlined.Computer
import androidx.compose.material.icons.outlined.FindInPage
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Smartphone
import androidx.compose.material.icons.outlined.Translate
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.RemoveModerator
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Code
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.openpage.browser.AddressParser
import com.openpage.browser.BrowserStore
import com.openpage.browser.OpAccent
import com.openpage.browser.PrivatePurple
import com.openpage.browser.R
import com.openpage.browser.Screen
import com.openpage.browser.WebPool
import com.openpage.browser.WebTab
import com.openpage.browser.shortHost

@Composable
fun BrowserScreen(store: BrowserStore, pool: WebPool) {
    var editing by remember { mutableStateOf(false) }
    var finding by remember { mutableStateOf(false) }
    val active = store.activeTab
    val wt = active?.let { pool.tab(it.id) }

    LaunchedEffect(store.closeOverlays) {
        if (store.closeOverlays > 0) { editing = false; finding = false; store.screen = null }
    }
    LaunchedEffect(active?.id) { finding = false }

    BackHandler(enabled = wt?.canGoBack == true && store.screen == null && !editing && pool.fullscreen == null) { wt?.webView?.goBack() }

    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal))) {
            Box(Modifier.weight(1f).fillMaxWidth()) {
                if (active != null && wt != null) {
                    if (active.url != null) PageView(wt) else StartPage(store, onSearch = { editing = true })
                }
            }
            if (finding && wt != null) FindBar(wt, onClose = { finding = false; wt.endFind() })
            if (active != null && wt != null && !finding) {
                BottomBar(store, pool, wt, onEdit = { editing = true }, onFind = { finding = true })
            }
        }

        if (editing && active != null) {
            AddressEditor(store, initial = active.url ?: "", onDone = { editing = false }) { url ->
                store.update(active.id, url, null)
                pool.load(url, active.id)
                editing = false
            }
        }

        when (store.screen) {
            Screen.TABS -> TabSwitcher(store, pool, onClose = { store.screen = null })
            Screen.BOOKMARKS -> BookmarksScreen(store, onClose = { store.screen = null })
            Screen.HISTORY -> HistoryScreen(store, onClose = { store.screen = null })
            Screen.SETTINGS -> SettingsScreen(store, pool, onClose = { store.screen = null })
            Screen.BLOCKS -> BlocksScreen(store, onClose = { store.screen = null })
            Screen.TRANSLATE -> if (wt != null) TranslateSheet(store, wt, onClose = { store.screen = null })
            Screen.AI -> AiSheet(store, wt, onClose = { store.screen = null })
            Screen.SOURCE -> if (wt != null) PageSourceScreen(wt, onClose = { store.screen = null })
            null -> {}
        }

        pool.linkMenu?.let { m -> LinkMenuDialog(store, pool, m.url, m.fromPrivate) }

        pool.fullscreen?.let { fs ->
            BackHandler { fs.callback.onCustomViewHidden(); pool.fullscreen = null }
            AndroidView(
                factory = { ctx -> FrameLayout(ctx).apply { setBackgroundColor(android.graphics.Color.BLACK) } },
                update = { fl -> if (fs.view.parent !== fl) { (fs.view.parent as? ViewGroup)?.removeView(fs.view); fl.removeAllViews(); fl.addView(fs.view) } },
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

/** The page itself: the tab's WebView, swapped into one container as tabs change. */
@Composable
private fun PageView(tab: WebTab) = key(tab.id) {
    AndroidView(
        factory = { ctx -> FrameLayout(ctx) },
        update = { fl ->
            val w = tab.webView
            if (w.parent !== fl) {
                (w.parent as? ViewGroup)?.removeView(w)
                fl.removeAllViews()
                fl.addView(w, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            }
        },
        modifier = Modifier.fillMaxSize(),
    )
}

/** Address capsule on top, buttons below, like the iPhone app. */
@Composable
private fun BottomBar(store: BrowserStore, pool: WebPool, tab: WebTab, onEdit: () -> Unit, onFind: () -> Unit) {
    val state = store.activeTab ?: return
    val ctx = LocalContext.current
    val accent = when {
        store.isPrivate -> PrivatePurple
        store.settings.blocksEnabled -> store.activeBlock?.color?.color ?: OpAccent
        else -> OpAccent
    }
    Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, tonalElevation = 2.dp) {
        Column(Modifier.navigationBarsPadding().padding(top = 8.dp, bottom = 2.dp)) {
            // address capsule
            Box(Modifier.padding(horizontal = 12.dp)) {
                Row(
                    Modifier.fillMaxWidth().height(46.dp).background(MaterialTheme.colorScheme.surfaceContainerHighest, RoundedCornerShape(14.dp))
                        .clickable(onClick = onEdit).padding(start = 14.dp, end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (store.isPrivate) Icon(Icons.Outlined.VisibilityOff, null, tint = PrivatePurple, modifier = Modifier.size(18.dp))
                    else if (store.settings.blocksEnabled) store.activeBlock?.let { BlockDot(it.color.color) }
                    Spacer(Modifier.width(8.dp))
                    Row(Modifier.weight(1f), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                        if (state.url?.startsWith("https://") == true) {
                            Icon(Icons.Filled.Lock, null, Modifier.size(12.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant); Spacer(Modifier.width(5.dp))
                        }
                        Text(
                            if (state.url == null) stringResource(R.string.search_or_enter_address) else shortHost(state.url).ifEmpty { state.url },
                            maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 16.sp, fontWeight = FontWeight.Medium,
                            color = if (state.url == null) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                        )
                        if (tab.translatedTo != null) { Spacer(Modifier.width(6.dp)); Icon(Icons.Outlined.Translate, null, Modifier.size(15.dp), tint = accent) }
                    }
                    if (state.url != null) {
                        IconButton(onClick = { if (tab.isLoading) tab.webView.stopLoading() else tab.reload() }) {
                            Icon(if (tab.isLoading) Icons.Filled.Close else Icons.Filled.Refresh,
                                stringResource(if (tab.isLoading) R.string.stop else R.string.reload), Modifier.size(20.dp))
                        }
                    } else Spacer(Modifier.width(40.dp))
                }
                if (tab.isLoading && tab.progress in 1..99) {
                    LinearProgressIndicator(
                        progress = { tab.progress / 100f },
                        modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(horizontal = 10.dp).height(3.dp),
                        color = accent, trackColor = Color.Transparent,
                    )
                }
            }
            // buttons
            Row(Modifier.fillMaxWidth().height(48.dp).padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                BarButton(Icons.AutoMirrored.Filled.ArrowBack, stringResource(R.string.back), tab.canGoBack) { tab.webView.goBack() }
                BarButton(Icons.AutoMirrored.Filled.ArrowForward, stringResource(R.string.forward), tab.canGoForward) { tab.webView.goForward() }
                BarButton(Icons.Outlined.Share, stringResource(R.string.share), state.url != null) { share(ctx, state.url!!) }
                BarButton(Icons.AutoMirrored.Outlined.MenuBook, stringResource(R.string.bookmarks), true) { store.screen = Screen.BOOKMARKS }
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    IconButton(onClick = { pool.existing(state.id)?.takeSnapshot(); store.screen = Screen.TABS }) {
                        Box(
                            Modifier.size(23.dp).border(BorderStroke(1.8.dp, MaterialTheme.colorScheme.onSurface), RoundedCornerShape(5.dp)),
                            contentAlignment = Alignment.Center,
                        ) { Text("${store.visibleTabs.size}", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                    }
                }
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { BrowserMenu(store, pool, tab, onFind) }
            }
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.BarButton(icon: ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) {
    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
        IconButton(onClick = onClick, enabled = enabled) { Icon(icon, label) }
    }
}

@Composable
private fun BrowserMenu(store: BrowserStore, pool: WebPool, tab: WebTab, onFind: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    val state = store.activeTab ?: return
    val shieldOn = store.shieldOn(state.url)
    IconButton(onClick = { open = true }) { Icon(Icons.Filled.MoreVert, stringResource(R.string.more)) }
    DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
        fun go(f: () -> Unit) { open = false; f() }
        MenuItem(Icons.Outlined.Add, stringResource(R.string.new_tab)) { go { store.newTab(privately = false) } }
        MenuItem(Icons.Outlined.VisibilityOff, stringResource(R.string.new_private_tab)) { go { store.newTab(privately = true) } }
        HorizontalDivider()
        if (state.url != null) {
            val marked = store.isBookmarked(state.url)
            MenuItem(if (marked) Icons.Outlined.BookmarkRemove else Icons.Outlined.BookmarkAdd,
                stringResource(if (marked) R.string.remove_bookmark else R.string.add_bookmark)) {
                go { store.toggleBookmark(state.url, state.title) }
            }
            MenuItem(Icons.Outlined.Translate, stringResource(if (tab.translatedTo == null) R.string.translate_page else R.string.translation)) {
                go { store.screen = Screen.TRANSLATE }
            }
            MenuItem(Icons.Outlined.FindInPage, stringResource(R.string.find_on_page)) { go(onFind) }
            MenuItem(if (tab.desktopSite) Icons.Outlined.Smartphone else Icons.Outlined.Computer,
                stringResource(if (tab.desktopSite) R.string.request_mobile_site else R.string.request_desktop_site)) {
                go { tab.setDesktop(!tab.desktopSite) }
            }
            if (store.settings.shield) {
                MenuItem(if (shieldOn) Icons.Outlined.RemoveModerator else Icons.Outlined.Shield,
                    stringResource(if (shieldOn) R.string.shield_off_for_site else R.string.shield_on_for_site)) {
                    go { store.setShield(!shieldOn, state.url); tab.reload() }
                }
            }
            HorizontalDivider()
        }
        MenuItem(Icons.Outlined.AutoAwesome, "AI assistant") { go { store.screen = Screen.AI } }
        if (state.url != null) MenuItem(Icons.Outlined.Code, "View page source") { go { store.screen = Screen.SOURCE } }
        MenuItem(Icons.Outlined.History, stringResource(R.string.history)) { go { store.screen = Screen.HISTORY } }
        if (store.settings.blocksEnabled && !store.isPrivate) {
            HorizontalDivider()
            store.blocks.forEach { b ->
                DropdownMenuItem(
                    text = { Text(b.name) },
                    leadingIcon = { BlockDot(b.color.color, 12.dp) },
                    trailingIcon = { if (b.id == store.activeBlockId) Icon(Icons.Filled.Check, null) },
                    onClick = { go { store.switchBlock(b.id) } },
                )
            }
            MenuItem(Icons.Outlined.Layers, stringResource(R.string.edit_blocks_ellipsis)) { go { store.screen = Screen.BLOCKS } }
            HorizontalDivider()
        }
        MenuItem(Icons.Outlined.Settings, stringResource(R.string.settings)) { go { store.screen = Screen.SETTINGS } }
    }
}

@Composable
fun MenuItem(icon: ImageVector, text: String, onClick: () -> Unit) {
    DropdownMenuItem(text = { Text(text) }, leadingIcon = { Icon(icon, null) }, onClick = onClick)
}

fun share(ctx: Context, url: String) {
    val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url)
    ctx.startActivity(Intent.createChooser(i, null))
}

fun copyLink(ctx: Context, url: String) {
    (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("URL", url))
}

@Composable
private fun FindBar(tab: WebTab, onClose: () -> Unit) {
    var q by remember { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    BackHandler(onBack = onClose)
    Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, tonalElevation = 2.dp) {
        Row(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            TextField(
                value = q, onValueChange = { q = it; tab.find(it) },
                modifier = Modifier.weight(1f).focusRequester(focus),
                placeholder = { Text(stringResource(R.string.find_on_page)) },
                singleLine = true,
                trailingIcon = { if (q.isNotEmpty()) Text(if (tab.findMatches == 0) "0" else "${tab.findIndex}/${tab.findMatches}", color = MaterialTheme.colorScheme.onSurfaceVariant) },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { tab.findNext(true) }),
                shape = RoundedCornerShape(14.dp),
                colors = TextFieldDefaults.colors(focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent),
            )
            IconButton(onClick = { tab.findNext(false) }, enabled = tab.findMatches > 0) { Icon(Icons.Filled.KeyboardArrowUp, stringResource(R.string.previous)) }
            IconButton(onClick = { tab.findNext(true) }, enabled = tab.findMatches > 0) { Icon(Icons.Filled.KeyboardArrowDown, stringResource(R.string.next)) }
            TextButton(onClick = onClose) { Text(stringResource(R.string.done)) }
        }
    }
}

/** Full-screen address entry with suggestions from bookmarks and history. */
@Composable
private fun AddressEditor(store: BrowserStore, initial: String, onDone: () -> Unit, onGo: (String) -> Unit) {
    var text by remember { mutableStateOf(TextFieldValue(initial, TextRange(0, initial.length))) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    BackHandler(onBack = onDone)
    fun go(s: String) { val t = s.trim(); if (t.isNotEmpty()) onGo(AddressParser.url(t, store.settings.searchEngine)) }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().statusBarsPadding().imePadding()) {
            Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                TextField(
                    value = text, onValueChange = { text = it },
                    modifier = Modifier.weight(1f).focusRequester(focus),
                    placeholder = { Text(stringResource(R.string.search_or_enter_address)) },
                    leadingIcon = { Icon(Icons.Filled.Search, null) },
                    trailingIcon = { if (text.text.isNotEmpty()) IconButton(onClick = { text = TextFieldValue("") }) { Icon(Icons.Filled.Close, stringResource(R.string.clear)) } },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go, autoCorrectEnabled = false),
                    keyboardActions = KeyboardActions(onGo = { go(text.text) }),
                    shape = RoundedCornerShape(14.dp),
                    colors = TextFieldDefaults.colors(focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent),
                )
                TextButton(onClick = onDone) { Text(stringResource(R.string.cancel)) }
            }
            val q = text.text
            LazyColumn(Modifier.weight(1f)) {
                if (q.isNotEmpty() && q != initial) {
                    item {
                        ListItem(
                            headlineContent = { Text(q, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            leadingContent = { Icon(Icons.Filled.Search, null) },
                            modifier = Modifier.clickable { go(q) },
                        )
                    }
                    items(store.suggestions(q), key = { it.url }) { s ->
                        ListItem(
                            headlineContent = { Text(s.title.ifEmpty { s.url }, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            supportingContent = { Text(shortHost(s.url), maxLines = 1) },
                            leadingContent = { SiteIcon(s.url, 28.dp) },
                            trailingContent = { if (s.bookmark) Icon(Icons.Filled.Bookmark, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                            modifier = Modifier.clickable { onGo(s.url) },
                        )
                    }
                } else if (store.bookmarks.isNotEmpty()) {
                    item { SectionLabel(stringResource(R.string.bookmarks)) }
                    items(store.bookmarks.take(8), key = { it.id }) { b ->
                        ListItem(
                            headlineContent = { Text(b.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            leadingContent = { SiteIcon(b.url, 28.dp) },
                            modifier = Modifier.clickable { onGo(b.url) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SectionLabel(text: String) {
    Text(text, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary,
        modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 6.dp))
}

/** Long-press on a link in a page. */
@Composable
private fun LinkMenuDialog(store: BrowserStore, pool: WebPool, url: String, fromPrivate: Boolean) {
    val ctx = LocalContext.current
    fun done() { pool.linkMenu = null }
    AlertDialog(
        onDismissRequest = ::done,
        title = { Text(url, maxLines = 3, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium) },
        text = {
            Column {
                ListItem(headlineContent = { Text(stringResource(R.string.open_in_new_tab)) },
                    modifier = Modifier.clickable { done(); store.newTab(url, select = false, privately = fromPrivate) })
                if (!fromPrivate) ListItem(headlineContent = { Text(stringResource(R.string.open_in_private_tab)) },
                    modifier = Modifier.clickable { done(); store.newTab(url, privately = true) })
                ListItem(headlineContent = { Text(stringResource(R.string.copy_link)) }, modifier = Modifier.clickable { done(); copyLink(ctx, url) })
                ListItem(headlineContent = { Text(stringResource(R.string.share)) }, modifier = Modifier.clickable { done(); share(ctx, url) })
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = ::done) { Text(stringResource(R.string.cancel)) } },
    )
}
