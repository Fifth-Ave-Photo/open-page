package com.openpage.browser.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.openpage.browser.BrowserStore
import com.openpage.browser.PrivatePurple
import com.openpage.browser.R

/** What a new tab shows: the logo, a search box and your favorite sites. */
@Composable
fun StartPage(store: BrowserStore, onSearch: () -> Unit) {
    val favorites: List<Pair<String, String>> = if (store.bookmarks.isNotEmpty()) store.bookmarks.take(8).map { it.title to it.url } else listOf(
        "Wikipedia" to "https://www.wikipedia.org", "DuckDuckGo" to "https://duckduckgo.com",
        stringResource(R.string.maps) to "https://www.openstreetmap.org", stringResource(R.string.archive) to "https://archive.org",
        stringResource(R.string.books) to "https://www.gutenberg.org", "NASA" to "https://www.nasa.gov",
        stringResource(R.string.weather) to "https://www.weather.gov", "Open Page" to "https://openpagebrowser.com",
    )
    Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().padding(top = 56.dp, bottom = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            if (store.isPrivate) {
                Icon(Icons.Outlined.VisibilityOff, null, Modifier.size(44.dp), tint = PrivatePurple)
                Spacer(Modifier.height(10.dp))
                Text(stringResource(R.string.private_tab), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.private_explainer), style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center,
                    color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 32.dp))
            } else {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Image(painterResource(R.drawable.logo), null, Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)))
                    Spacer(Modifier.size(12.dp))
                    Text("Open Page", fontSize = 34.sp, fontWeight = FontWeight.Bold)
                }
            }
            Spacer(Modifier.height(28.dp))
            Row(
                Modifier.padding(horizontal = 20.dp).fillMaxWidth().height(52.dp).clip(RoundedCornerShape(16.dp))
                    .background(MaterialTheme.colorScheme.surfaceContainerHigh).clickable(onClick = onSearch).padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Filled.Search, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.size(10.dp))
                Text(stringResource(R.string.search_or_enter_address), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (!store.isPrivate && store.settings.widgets.isNotEmpty()) {
                Spacer(Modifier.height(20.dp))
                StartWidgets(store, onSettings = { store.screen = com.openpage.browser.Screen.SETTINGS })
            }
            if (!store.isPrivate) {
                Spacer(Modifier.height(28.dp))
                Text(stringResource(if (store.bookmarks.isEmpty()) R.string.suggested else R.string.favorites),
                    style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp))
                Spacer(Modifier.height(14.dp))
                favorites.chunked(4).forEach { row ->
                    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
                        row.forEach { (name, url) ->
                            Column(
                                Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).clickable { store.open(url) }.padding(vertical = 4.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                SiteIcon(url, 56.dp)
                                Spacer(Modifier.height(6.dp))
                                Text(name, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                        repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
                if (store.settings.shield) {
                    Spacer(Modifier.height(24.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Outlined.Shield, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.size(6.dp))
                        Text(stringResource(R.string.shield_blocking), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}
