package com.openpage.browser.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.openpage.browser.AiClient
import com.openpage.browser.AiProvider
import com.openpage.browser.BrowserStore
import com.openpage.browser.KeyVault
import com.openpage.browser.Translator
import com.openpage.browser.WebTab
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

private data class Chat(val role: String, val content: String, val label: String = content, val error: Boolean = false)
private val chatLog = mutableStateListOf<Chat>()   // kept while the app is open
private val ACTIONS = listOf("summarize" to "Summarize page", "keypoints" to "Key points", "simplify" to "Explain simply", "explain" to "Explain selection", "translate" to "Translate")

/** Light markdown: **bold**, `code`, "- " bullets. */
fun mdText(t: String): AnnotatedString = buildAnnotatedString {
    t.trim().lines().forEachIndexed { i, raw ->
        if (i > 0) append("\n")
        var line = raw.replace(Regex("^#{1,6} "), "")
        val bullet = Regex("^\\s*([-*•]|\\d+[.)])\\s+").find(line)
        if (bullet != null) { append("  •  "); line = line.substring(bullet.range.last + 1) }
        var rest = line
        val re = Regex("\\*\\*([^*]+)\\*\\*|`([^`]+)`")
        while (true) {
            val m = re.find(rest) ?: break
            append(rest.substring(0, m.range.first))
            if (m.groupValues[1].isNotEmpty()) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(m.groupValues[1]) }
            else withStyle(SpanStyle(fontFamily = FontFamily.Monospace)) { append(m.groupValues[2]) }
            rest = rest.substring(m.range.last + 1)
        }
        append(rest.replace("```", ""))
    }
}

private fun ready(store: BrowserStore, ctx: Context): Boolean {
    val s = store.settings
    return s.aiProvider != AiProvider.NONE && s.aiModel.isNotBlank() && (KeyVault.has(ctx) || s.aiProvider == AiProvider.CUSTOM) &&
        (s.aiProvider != AiProvider.CUSTOM || s.aiBaseUrl.startsWith("https://"))
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AiSheet(store: BrowserStore, tab: WebTab?, startSetup: Boolean = false, onClose: () -> Unit) {
    val ctx = LocalContext.current
    var setup by remember { mutableStateOf(startSetup || !ready(store, ctx)) }
    ModalBottomSheet(onDismissRequest = onClose, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.fillMaxWidth().fillMaxHeight(.92f).navigationBarsPadding().imePadding()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.AutoAwesome, null, tint = MaterialTheme.colorScheme.primary); Spacer(Modifier.width(8.dp))
                Text("AI assistant", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                if (!setup) TextButton(onClick = { chatLog.clear() }) { Text("New chat") }
                TextButton(onClick = { setup = !setup || !ready(store, ctx) }) { Text(if (setup) "Done" else "Setup") }
            }
            if (setup) AiSetup(store) { setup = false } else AiChat(store, tab)
        }
    }
}

@Composable
private fun AiSetup(store: BrowserStore, onReady: () -> Unit) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    val s = store.settings
    var prov by remember { mutableStateOf(if (s.aiProvider == AiProvider.NONE) AiProvider.OPENAI else s.aiProvider) }
    var url by remember { mutableStateOf(s.aiBaseUrl) }
    var key by remember { mutableStateOf("") }
    var model by remember { mutableStateOf(s.aiModel) }
    var models by remember { mutableStateOf<List<String>>(emptyList()) }
    var pickOpen by remember { mutableStateOf(false) }
    var provOpen by remember { mutableStateOf(false) }
    var hasKey by remember { mutableStateOf(KeyVault.has(ctx)) }
    var loading by remember { mutableStateOf(false) }
    fun toast(t: String) = Toast.makeText(ctx, t, Toast.LENGTH_SHORT).show()
    fun persist(): Boolean {
        if (prov == AiProvider.CUSTOM && url.isNotBlank() && !url.trim().startsWith("https://")) { toast("The server address must start with https://"); return false }
        if (key.isNotBlank()) { if (key.trim().length > 400 || key.trim().contains(' ')) { toast("That key doesn't look right"); return false }
            runCatching { KeyVault.save(ctx, key.trim()) }.onFailure { toast("Couldn't store the key safely"); return false }; key = ""; hasKey = true }
        store.updateSettings { it.copy(aiProvider = prov, aiBaseUrl = url.trim().trimEnd('/'), aiModel = model.trim()) }
        return true
    }
    Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Use your own API key. Open Page sends page text to your provider only when you ask about a page.",
            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Box {
            OutlinedButton(onClick = { provOpen = true }, Modifier.fillMaxWidth()) { Text("Provider: " + prov.label) }
            DropdownMenu(provOpen, { provOpen = false }) { AiProvider.entries.filter { it != AiProvider.NONE }.forEach { p ->
                DropdownMenuItem(text = { Text(p.label) }, onClick = { prov = p; provOpen = false; models = emptyList() }) } }
        }
        if (prov == AiProvider.CUSTOM) OutlinedTextField(url, { url = it }, Modifier.fillMaxWidth(), label = { Text("Server address") },
            placeholder = { Text("https://openrouter.ai/api/v1") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
        OutlinedTextField(key, { key = it }, Modifier.fillMaxWidth(), singleLine = true, visualTransformation = PasswordVisualTransformation(),
            label = { Text(if (prov == AiProvider.CUSTOM) "API key (optional)" else "API key") },
            placeholder = { Text(if (hasKey) "•••••••• saved" else "Paste your key") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
        if (prov.keyLink.isNotEmpty()) Text("Get an API key ↗", color = MaterialTheme.colorScheme.primary, modifier = Modifier.clickable { store.newTab(prov.keyLink, privately = false) })
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) {
                OutlinedTextField(model, { model = it }, Modifier.fillMaxWidth(), label = { Text("Model") }, singleLine = true)
                DropdownMenu(pickOpen, { pickOpen = false }) { models.forEach { m -> DropdownMenuItem(text = { Text(m) }, onClick = { model = m; pickOpen = false }) } }
            }
            Spacer(Modifier.width(8.dp))
            OutlinedButton(enabled = !loading, onClick = { if (persist()) { loading = true; scope.launch {
                runCatching { AiClient.models(ctx, store.settings) }.onSuccess { models = it; if (model.isBlank()) model = it.firstOrNull() ?: ""; pickOpen = it.isNotEmpty(); toast("${it.size} models found") }
                    .onFailure { toast(if ((it as? AiClient.AiError)?.status in listOf(401, 403)) "Your API key was refused" else "Couldn't load models") }
                loading = false } } }) { Text(if (loading) "Loading…" else "Load models") }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = {
                if (!persist()) return@Button
                when {
                    prov != AiProvider.CUSTOM && !hasKey -> toast("Add your API key")
                    prov == AiProvider.CUSTOM && url.isBlank() -> toast("Add your server address")
                    model.isBlank() -> toast("Choose a model (Load models lists them)")
                    else -> { toast("AI assistant is ready"); onReady() }
                }
            }) { Text("Save") }
            if (hasKey) TextButton(onClick = { KeyVault.clear(ctx); hasKey = false; toast("API key removed") }) { Text("Remove key", color = MaterialTheme.colorScheme.error) }
            if (s.aiProvider != AiProvider.NONE) TextButton(onClick = { KeyVault.clear(ctx); hasKey = false; chatLog.clear()
                store.updateSettings { it.copy(aiProvider = AiProvider.NONE, aiModel = "") }; toast("AI assistant turned off") }) { Text("Turn off") }
        }
        Text("Your key is encrypted with Android's keystore and is never shown to websites.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun androidx.compose.foundation.layout.ColumnScope.AiChat(store: BrowserStore, tab: WebTab?) {
    val ctx = LocalContext.current; val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var job by remember { mutableStateOf<Job?>(null) }
    var q by remember { mutableStateOf("") }
    var usePage by remember { mutableStateOf(true) }
    val list = rememberLazyListState()
    LaunchedEffect(chatLog.size, busy) { if (chatLog.isNotEmpty()) list.animateScrollToItem(chatLog.size - 1 + if (busy) 1 else 0) }
    fun send(action: String?, question: String, label: String) {
        if (busy) return
        val history = chatLog.filter { !it.error }.takeLast(12).map { AiClient.Msg(it.role, it.content.take(8000)) }
        chatLog += Chat("user", question, label); busy = true
        job = scope.launch {
            try {
                val page = if (usePage && tab?.webView?.url?.startsWith("http") == true) AiClient.page(tab.webView) else null
                val lang = Translator.languages.firstOrNull { it.first == store.settings.translateTo }?.second ?: "English"
                val ask = action?.let { AiClient.prompts[it]!!.replace("LANG", lang) } ?: question
                val text = AiClient.chat(ctx, store.settings, AiClient.system(lang), history + AiClient.Msg("user", AiClient.build(ask, action, page)))
                chatLog += Chat("assistant", text.ifBlank { "(No answer)" })
            } catch (e: kotlinx.coroutines.CancellationException) { chatLog += Chat("assistant", "Stopped.", error = true)
            } catch (e: Exception) {
                val st = (e as? AiClient.AiError)?.status
                chatLog += Chat("assistant", when (st) { 401, 403 -> "Your API key was refused. Check it in Setup."; 404 -> "Model not found. Pick another in Setup."
                    429 -> "Rate limit or quota reached at your provider. Try again later."; else -> "Couldn't reach your AI provider. " + (e.message ?: "").take(180) }, error = true)
            } finally { busy = false; job = null }
        }
    }
    FlowRow(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        ACTIONS.forEach { (a, l) -> AssistChip(onClick = { send(a, l, l) }, label = { Text(l) }, enabled = !busy) }
    }
    LazyColumn(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 16.dp), state = list, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (chatLog.isEmpty()) item { Text("Ask anything about this page, or pick an action above. Select text on the page first to explain or translate just that part.",
            Modifier.fillMaxWidth().padding(24.dp), textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        itemsIndexed(chatLog) { _, m ->
            val me = m.role == "user"
            Row(Modifier.fillMaxWidth(), horizontalArrangement = if (me) Arrangement.End else Arrangement.Start) {
                Box(Modifier.widthIn(max = if (me) 300.dp else 2000.dp).clip(RoundedCornerShape(14.dp))
                    .background(when { me -> MaterialTheme.colorScheme.primary; m.error -> MaterialTheme.colorScheme.errorContainer; else -> MaterialTheme.colorScheme.surfaceContainerHigh })
                    .padding(12.dp)) {
                    if (me) Text(m.label, color = MaterialTheme.colorScheme.onPrimary)
                    else Column {
                        Text(if (m.error) AnnotatedString(m.content) else mdText(m.content))
                        if (!m.error) IconButton(onClick = {
                            (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("AI", m.content))
                            Toast.makeText(ctx, "Copied", Toast.LENGTH_SHORT).show()
                        }, Modifier.size(32.dp).align(Alignment.End)) { Icon(Icons.Outlined.ContentCopy, "Copy", Modifier.size(16.dp)) }
                    }
                }
            }
        }
        if (busy) item { Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            Spacer(Modifier.width(10.dp)); TextButton(onClick = { job?.cancel() }) { Text("Stop") } } }
    }
    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(q, { q = it }, Modifier.weight(1f), placeholder = { Text("Ask about this page…") }, maxLines = 4, enabled = !busy)
        IconButton(enabled = !busy && q.isNotBlank(), onClick = { val t = q.trim(); q = ""; send(null, t, t) }) { Icon(Icons.AutoMirrored.Filled.Send, "Send") }
    }
    Row(Modifier.padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Checkbox(usePage, { usePage = it }); Text("Include this page", style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.weight(1f))
        Text("${store.settings.aiProvider.label} · ${store.settings.aiModel}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1, modifier = Modifier.padding(end = 12.dp).widthIn(max = 200.dp))
    }
    Spacer(Modifier.height(4.dp))
}
