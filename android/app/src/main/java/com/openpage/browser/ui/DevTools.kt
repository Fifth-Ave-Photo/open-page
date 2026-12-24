package com.openpage.browser.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.openpage.browser.WebTab
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONTokener
import kotlin.coroutines.resume

/** The page's current HTML (as the page has built it), selectable and copyable. */
@Composable
fun PageSourceScreen(tab: WebTab, onClose: () -> Unit) {
    val ctx = LocalContext.current
    var html by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(tab.id) {
        html = suspendCancellableCoroutine { c ->
            tab.webView.evaluateJavascript("'<!DOCTYPE ' + (document.doctype ? document.doctype.name : 'html') + '>\\n' + document.documentElement.outerHTML") { r ->
                val t = runCatching { JSONTokener(r).nextValue() as String }.getOrDefault(r ?: "")
                if (c.isActive) c.resume(t.take(500_000))
            }
        }
    }
    FullScreen("Page source", onClose, actions = {
        IconButton(onClick = {
            (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("HTML", html ?: ""))
            Toast.makeText(ctx, "Copied", Toast.LENGTH_SHORT).show()
        }, enabled = html != null) { Icon(Icons.Outlined.ContentCopy, "Copy") }
    }) {
        val h = html
        if (h == null) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        else SelectionContainer {
            Text(h, Modifier.fillMaxSize().verticalScroll(rememberScrollState()).horizontalScroll(rememberScrollState()).padding(12.dp),
                fontFamily = FontFamily.Monospace, fontSize = 11.sp, lineHeight = 15.sp, softWrap = false)
        }
    }
}
