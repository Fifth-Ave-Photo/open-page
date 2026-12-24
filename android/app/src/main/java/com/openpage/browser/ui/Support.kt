package com.openpage.browser.ui

import android.app.Activity
import android.graphics.BitmapFactory
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import com.openpage.browser.AppTheme
import com.openpage.browser.OpAccent
import com.openpage.browser.Skin
import androidx.compose.material3.ColorScheme
import androidx.compose.ui.graphics.lerp
import com.openpage.browser.hostOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

@Composable
fun OpenPageTheme(theme: AppTheme, skin: Skin = Skin.NONE, content: @Composable () -> Unit) {
    val dark = if (skin != Skin.NONE) skin.dark else when (theme) { AppTheme.SYSTEM -> isSystemInDarkTheme(); AppTheme.LIGHT -> false; AppTheme.DARK -> true }
    val scheme = if (skin != Skin.NONE) slickScheme(skin) else if (dark) darkColorScheme(
        primary = OpAccent, onPrimary = Color(0xFF06281C), primaryContainer = Color(0xFF0F3D2E), onPrimaryContainer = Color(0xFFB7F5DA),
        background = Color(0xFF121212), surface = Color(0xFF121212),
        surfaceContainerLowest = Color(0xFF0E0E0E), surfaceContainerLow = Color(0xFF1A1A1A), surfaceContainer = Color(0xFF1E1E1E),
        surfaceContainerHigh = Color(0xFF262626), surfaceContainerHighest = Color(0xFF303030),
    ) else lightColorScheme(
        primary = Color(0xFF059669), onPrimary = Color.White, primaryContainer = Color(0xFFD1FAE5), onPrimaryContainer = Color(0xFF064E3B),
        background = Color.White, surface = Color.White,
        surfaceContainerLowest = Color.White, surfaceContainerLow = Color(0xFFF7F7F8), surfaceContainer = Color(0xFFF2F2F4),
        surfaceContainerHigh = Color(0xFFEBEBEE), surfaceContainerHighest = Color(0xFFE3E3E7),
    )
    val view = LocalView.current
    if (!view.isInEditMode) SideEffect {
        val w = (view.context as Activity).window
        WindowCompat.getInsetsController(w, view).apply { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
    }
    MaterialTheme(colorScheme = scheme, content = content)
}

@Composable
fun BlockDot(color: Color, size: Dp = 9.dp) {
    Box(Modifier.size(size).clip(CircleShape).background(color))
}

/** A site's icon, or its first letter while it loads. */
@Composable
fun SiteIcon(url: String?, size: Dp = 20.dp) {
    val host = hostOf(url) ?: ""
    var img by remember(host) { mutableStateOf(FaviconCache.cached(host)) }
    LaunchedEffect(host) { if (img == null && host.isNotEmpty()) img = FaviconCache.icon(host) }
    Box(
        Modifier.size(size).clip(RoundedCornerShape(size * 0.25f)).background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)),
        contentAlignment = Alignment.Center,
    ) {
        val i = img
        if (i != null) Image(i, null, Modifier.size(size * 0.8f), contentScale = ContentScale.Fit)
        else Text(host.removePrefix("www.").take(1).uppercase(), fontSize = (size.value * 0.5f).sp, fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.55f))
    }
}

/**
 * Loads a site's icon from the site itself (apple-touch-icon, then favicon.ico), so no third-party
 * service learns which sites you use. Icons are cached in memory.
 */
object FaviconCache {
    private val cache = ConcurrentHashMap<String, ImageBitmap>()
    private val misses = ConcurrentHashMap.newKeySet<String>()
    fun cached(host: String) = cache[host]
    suspend fun icon(host: String): ImageBitmap? {
        cache[host]?.let { return it }
        if (host in misses) return null
        return withContext(Dispatchers.IO) {
            for (path in listOf("/apple-touch-icon.png", "/favicon.ico")) {
                try {
                    val c = URL("https://$host$path").openConnection() as HttpURLConnection
                    c.connectTimeout = 8000; c.readTimeout = 8000; c.setRequestProperty("Accept", "image/*")
                    if (c.responseCode == 200) {
                        val bmp = c.inputStream.use { BitmapFactory.decodeStream(it) }
                        if (bmp != null) { val b = bmp.asImageBitmap(); cache[host] = b; return@withContext b }
                    }
                } catch (_: Exception) {}
            }
            misses.add(host); null
        }
    }
}

/** A full-screen page over the browser with a back arrow, like a sheet on iPhone. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FullScreen(
    title: String,
    onClose: () -> Unit,
    actions: @Composable RowScope.() -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    content: @Composable ColumnScope.() -> Unit,
) {
    BackHandler(onBack = onClose)
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text(title) },
                    navigationIcon = { IconButton(onClick = onClose) { Icon(Icons.AutoMirrored.Filled.ArrowBack, null) } },
                    actions = actions,
                )
            },
            bottomBar = bottomBar,
        ) { pad ->
            Column(Modifier.fillMaxSize().padding(pad), content = content)
        }
    }
}


/** Slick: glassy light surfaces washed with the skin's color (Night is the dark version). */
fun slickScheme(k: Skin): ColorScheme {
    val a = k.accent; val t = k.tint
    return if (k.dark) darkColorScheme(
        primary = a, onPrimary = Color(0xFF06142A), primaryContainer = lerp(t, a, .35f), onPrimaryContainer = Color(0xFFDCE9FF),
        background = t, surface = t,
        surfaceContainerLowest = lerp(t, Color.Black, .25f), surfaceContainerLow = lerp(t, Color.White, .04f), surfaceContainer = lerp(t, Color.White, .07f),
        surfaceContainerHigh = lerp(t, Color.White, .11f), surfaceContainerHighest = lerp(t, Color.White, .15f),
    ) else lightColorScheme(
        primary = a, onPrimary = Color.White, primaryContainer = lerp(t, a, .22f), onPrimaryContainer = lerp(a, Color.Black, .55f),
        background = lerp(t, Color.White, .35f), surface = lerp(t, Color.White, .35f),
        surfaceContainerLowest = Color.White, surfaceContainerLow = lerp(t, Color.White, .55f), surfaceContainer = lerp(t, Color.White, .2f),
        surfaceContainerHigh = t, surfaceContainerHighest = lerp(t, a, .08f),
    )
}
