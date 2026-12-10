package com.openpage.browser.ui

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.activity.compose.BackHandler
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.openpage.browser.BrowserStore
import com.openpage.browser.OpAccent
import com.openpage.browser.PrivatePurple
import com.openpage.browser.R
import com.openpage.browser.Screen
import com.openpage.browser.TabState
import com.openpage.browser.WebPool
import com.openpage.browser.shortHost

/** All tabs in the current Block as cards, Block chips along the top, and tab search. */
@Composable
fun TabSwitcher(store: BrowserStore, pool: WebPool, onClose: () -> Unit) {
    var query by remember { mutableStateOf("") }
    var confirmCloseAll by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    BackHandler { if (query.isNotEmpty()) query = "" else onClose() }
    androidx.compose.runtime.LaunchedEffect(store.debugTabQuery) { store.debugTabQuery?.let { query = it } }
    val title = when {
        store.isPrivate -> stringResource(R.string.private_label)
        store.settings.blocksEnabled -> store.activeBlock?.name ?: ""
        else -> stringResource(R.string.tabs)
    }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surfaceContainerLow) {
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            // title row
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Box {
                    IconButton(onClick = { menu = true }) { Icon(Icons.Filled.MoreVert, stringResource(R.string.more)) }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        if (store.visibleTabs.any { it.pinned }) MenuItem(Icons.Outlined.PushPin, stringResource(R.string.unpin_all_tabs)) { menu = false; store.unpinAll() }
                        MenuItem(Icons.Filled.Close, stringResource(R.string.close_all_tabs)) { menu = false; confirmCloseAll = true }
                    }
                }
                Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                TextButton(onClick = onClose) { Text(stringResource(R.string.done), fontWeight = FontWeight.Bold) }
            }
            TextField(
                value = query, onValueChange = { query = it },
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                placeholder = { Text(stringResource(R.string.search_tabs)) },
                leadingIcon = { Icon(Icons.Filled.Search, null) },
                trailingIcon = { if (query.isNotEmpty()) IconButton(onClick = { query = "" }) { Icon(Icons.Filled.Close, stringResource(R.string.clear)) } },
                singleLine = true, shape = RoundedCornerShape(14.dp),
                colors = TextFieldDefaults.colors(focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent),
            )
            if (query.isEmpty()) {
                if (store.settings.blocksEnabled) BlockChips(store)
                val activeId = if (store.isPrivate) store.activePrivateTabId else store.activeTabId
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(160.dp),
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    items(store.visibleTabs, key = { it.id }) { t ->
                        TabCard(store, pool, t, active = t.id == activeId) { store.select(t.id); onClose() }
                    }
                }
            } else {
                SearchResults(store, query, Modifier.weight(1f)) { id -> store.select(id); onClose() }
            }
            // bottom bar
            Row(
                Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainer).navigationBarsPadding().height(60.dp).padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                FilledTonalButton(onClick = {
                    if (store.isPrivate) store.isPrivate = false
                    else { store.isPrivate = true; if (store.privateTabs.isEmpty()) store.newTab(privately = true) }
                }, colors = if (store.isPrivate) androidx.compose.material3.ButtonDefaults.filledTonalButtonColors(containerColor = PrivatePurple.copy(alpha = 0.25f)) else androidx.compose.material3.ButtonDefaults.filledTonalButtonColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHighest, contentColor = MaterialTheme.colorScheme.onSurface)) {
                    Icon(Icons.Outlined.VisibilityOff, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text(stringResource(R.string.private_label))
                }
                Spacer(Modifier.weight(1f))
                IconButton(onClick = { store.newTab(); onClose() }) { Icon(Icons.Filled.Add, stringResource(R.string.new_tab), Modifier.size(28.dp)) }
                Spacer(Modifier.weight(1f))
                Spacer(Modifier.width(90.dp))
            }
        }
    }

    if (confirmCloseAll) AlertDialog(
        onDismissRequest = { confirmCloseAll = false },
        title = { Text(stringResource(R.string.close_all_in_block_q)) },
        text = { Text(stringResource(R.string.pinned_stay_open)) },
        confirmButton = { TextButton(onClick = { confirmCloseAll = false; store.closeAll() }) { Text(stringResource(R.string.close_all_tabs), color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = { confirmCloseAll = false }) { Text(stringResource(R.string.cancel)) } },
    )
}

@Composable
private fun BlockChips(store: BrowserStore) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        store.blocks.forEach { b ->
            val on = !store.isPrivate && b.id == store.activeBlockId
            Row(
                Modifier.height(36.dp).clip(CircleShape)
                    .background(if (on) b.color.color.copy(alpha = 0.22f) else MaterialTheme.colorScheme.surfaceContainerHighest)
                    .then(if (on) Modifier.border(1.5.dp, b.color.color, CircleShape) else Modifier)
                    .clickable { store.switchBlock(b.id) }.padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                BlockDot(b.color.color); Spacer(Modifier.width(6.dp))
                Text(b.name, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold); Spacer(Modifier.width(6.dp))
                Text("${store.tabs.count { it.blockId == b.id }}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Box(Modifier.size(36.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceContainerHighest).clickable { store.screen = Screen.BLOCKS },
            contentAlignment = Alignment.Center) { Icon(Icons.Filled.Add, stringResource(R.string.edit_blocks), Modifier.size(18.dp)) }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TabCard(store: BrowserStore, pool: WebPool, t: TabState, active: Boolean, open: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    val ctx = LocalContext.current
    val newTab = stringResource(R.string.new_tab)
    val isPriv = store.isPrivateTab(t.id)
    Box {
        Column(
            Modifier.clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.background)
                .border(if (active) 2.5.dp else 1.dp, if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp))
                .combinedClickable(onClick = open, onLongClick = { menu = true }),
        ) {
            Row(Modifier.fillMaxWidth().height(36.dp).padding(start = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                if (t.pinned) { Icon(Icons.Filled.PushPin, null, Modifier.size(12.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant); Spacer(Modifier.width(4.dp)) }
                SiteIcon(t.url, 16.dp); Spacer(Modifier.width(6.dp))
                Text(t.displayTitle(newTab), Modifier.weight(1f), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                IconButton(onClick = { store.close(t.id) }, Modifier.size(34.dp)) {
                    Icon(Icons.Filled.Close, stringResource(R.string.close_tab), Modifier.size(15.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Box(Modifier.fillMaxWidth().height(190.dp).background(MaterialTheme.colorScheme.surfaceContainerHigh), contentAlignment = Alignment.Center) {
                val snap = pool.existing(t.id)?.snapshot
                when {
                    snap != null && t.url != null -> Image(snap, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
                    t.url == null -> Image(painterResource(R.drawable.logo), null, Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)), alpha = 0.5f)
                    else -> SiteIcon(t.url, 44.dp)
                }
            }
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            fun go(f: () -> Unit) { menu = false; f() }
            if (!isPriv) {
                MenuItem(Icons.Outlined.PushPin, stringResource(if (t.pinned) R.string.unpin_tab else R.string.pin_tab)) { go { store.setPinned(t.id, !t.pinned) } }
                if (store.visibleTabs.count { it.pinned } > 1) MenuItem(Icons.Outlined.PushPin, stringResource(R.string.unpin_all_tabs)) { go { store.unpinAll() } }
                if (store.settings.blocksEnabled && store.blocks.size > 1) {
                    HorizontalDivider()
                    store.blocks.filter { it.id != t.blockId }.forEach { b ->
                        DropdownMenuItem(
                            text = { Text(stringResource(R.string.move_to_block_named, b.name)) },
                            leadingIcon = { Icon(Icons.Outlined.Layers, null, tint = b.color.color) },
                            onClick = { go { store.move(t.id, b.id) } },
                        )
                    }
                    HorizontalDivider()
                }
            }
            MenuItem(Icons.Outlined.ContentCopy, stringResource(R.string.duplicate_tab)) { go { store.duplicate(t.id) } }
            t.url?.let { u -> MenuItem(Icons.Outlined.Link, stringResource(R.string.copy_link)) { go { copyLink(ctx, u) } } }
            MenuItem(Icons.Filled.Close, stringResource(R.string.close_tab)) { go { store.close(t.id) } }
        }
    }
}

/** Tab search: every open tab, in every Block, that matches. */
@Composable
private fun SearchResults(store: BrowserStore, query: String, modifier: Modifier, open: (String) -> Unit) {
    val q = query.lowercase()
    val newTab = stringResource(R.string.new_tab)
    fun match(t: TabState) = t.displayTitle(newTab).lowercase().contains(q) || (t.url?.lowercase()?.contains(q) ?: false)
    val groups = (if (store.settings.blocksEnabled) store.blocks.map { b -> Triple(b.name, b.color.color, store.tabs.filter { it.blockId == b.id && match(it) }) }
        else listOf(Triple(stringResource(R.string.tabs), OpAccent, store.tabs.filter(::match)))) +
        Triple(stringResource(R.string.private_label), PrivatePurple, store.privateTabs.filter(::match))
    LazyColumn(modifier) {
        groups.filter { it.third.isNotEmpty() }.forEach { (name, color, list) ->
            item(key = "h-$name") {
                Row(Modifier.padding(start = 20.dp, top = 18.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    BlockDot(color, 7.dp); Spacer(Modifier.width(6.dp))
                    Text(name.uppercase(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            items(list, key = { it.id }) { t ->
                ListItem(
                    headlineContent = { Text(t.displayTitle(newTab), maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    supportingContent = { Text(shortHost(t.url), maxLines = 1) },
                    leadingContent = { SiteIcon(t.url, 28.dp) },
                    modifier = Modifier.clickable { open(t.id) },
                )
            }
        }
        if (groups.all { it.third.isEmpty() }) item {
            Text(stringResource(R.string.no_tabs_match, query), color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.fillMaxWidth().padding(top = 60.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        }
    }
}
