import SwiftUI
import WebKit

/// The AI assistant: quick actions and a chat about the current page, using the person's own API key.
struct AiSheet: View {
    @Environment(BrowserStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let tab: WebTab?
    @State private var setup = false
    var body: some View {
        NavigationStack {
            Group { if setup || !AiChatModel.ready(store.settings) { AiSetupView { setup = false } } else { AiChatView(tab: tab) } }
                .navigationTitle("AI Assistant")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
                    ToolbarItem(placement: .topBarLeading) {
                        if AiChatModel.ready(store.settings) { Button(setup ? "Chat" : "Setup") { setup.toggle() } }
                    }
                }
        }
    }
}

@MainActor @Observable
final class AiChatModel {
    static let shared = AiChatModel()
    struct Line: Identifiable { let id = UUID(); let role: String; let content: String; let label: String; let error: Bool }
    var log: [Line] = []
    var busy = false
    var task: Task<Void, Never>?
    static func ready(_ s: AppSettings) -> Bool {
        s.aiProvider != .none && !s.aiModel.isEmpty && (KeyVault.has || s.aiProvider == .custom) && (s.aiProvider != .custom || s.aiBaseURL.hasPrefix("https://"))
    }
}

private let aiActions: [(String, String)] = [("summarize", "Summarize page"), ("keypoints", "Key points"), ("simplify", "Explain simply"), ("explain", "Explain selection"), ("translate", "Translate")]

private func md(_ t: String) -> AttributedString {
    let cleaned = t.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: "\n", omittingEmptySubsequences: false).map { line -> String in
        var l = String(line)
        if let r = l.range(of: "^#{1,6} ", options: .regularExpression) { l.removeSubrange(r) }
        if let r = l.range(of: "^\\s*([-*•]|\\d+[.)])\\s+", options: .regularExpression) { l.replaceSubrange(r, with: "  •  ") }
        return l
    }.joined(separator: "\n").replacingOccurrences(of: "```", with: "")
    return (try? AttributedString(markdown: cleaned, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(cleaned)
}

struct AiChatView: View {
    @Environment(BrowserStore.self) private var store
    let tab: WebTab?
    @State private var chat = AiChatModel.shared
    @State private var q = ""
    @State private var usePage = true

    var body: some View {
        VStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack { ForEach(aiActions, id: \.0) { a in Button(a.1) { send(action: a.0, question: a.1) }.buttonStyle(.bordered).disabled(chat.busy) } }.padding(.horizontal)
            }.padding(.vertical, 8)
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 10) {
                        if chat.log.isEmpty {
                            Text("Ask anything about this page, or pick an action above. Select text on the page first to explain or translate just that part.")
                                .foregroundStyle(.secondary).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(24)
                        }
                        ForEach(chat.log) { m in
                            if m.role == "user" {
                                HStack { Spacer(); Text(m.label).padding(12).foregroundStyle(.white).background(RoundedRectangle(cornerRadius: 14).fill(.tint)).frame(maxWidth: 300, alignment: .trailing) }
                            } else {
                                VStack(alignment: .trailing, spacing: 4) {
                                    Text(m.error ? AttributedString(m.content) : md(m.content)).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
                                    if !m.error { Button { UIPasteboard.general.string = m.content } label: { Image(systemName: "doc.on.doc").font(.caption) }.buttonStyle(.plain).foregroundStyle(.secondary) }
                                }
                                .padding(12).background(RoundedRectangle(cornerRadius: 14).fill(m.error ? Color.red.opacity(0.15) : Color(.secondarySystemBackground)))
                            }
                        }
                        if chat.busy { HStack { ProgressView(); Button("Stop") { chat.task?.cancel() } }.id("busy") }
                        Color.clear.frame(height: 1).id("end")
                    }.padding(.horizontal)
                }
                .onChange(of: chat.log.count) { _, _ in withAnimation { proxy.scrollTo("end") } }
            }
            Divider()
            HStack {
                TextField("Ask about this page…", text: $q, axis: .vertical).lineLimit(1...4).textFieldStyle(.roundedBorder).disabled(chat.busy).onSubmit(submit)
                Button(action: submit) { Image(systemName: "arrow.up.circle.fill").font(.title2) }.disabled(chat.busy || q.trimmingCharacters(in: .whitespaces).isEmpty)
            }.padding(.horizontal).padding(.top, 8)
            HStack {
                Toggle("Include this page", isOn: $usePage).toggleStyle(.switch).font(.caption).fixedSize()
                Spacer()
                Text("\(store.settings.aiProvider.name) · \(store.settings.aiModel)").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                Button("New chat") { chat.log = [] }.font(.caption)
            }.padding(.horizontal).padding(.vertical, 6)
        }
    }

    private func submit() { let t = q.trimmingCharacters(in: .whitespacesAndNewlines); guard !t.isEmpty else { return }; q = ""; send(action: nil, question: t) }

    private func send(action: String?, question: String) {
        guard !chat.busy else { return }
        let history = chat.log.filter { !$0.error }.suffix(12).map { AiClient.Msg(role: $0.role, content: String($0.content.prefix(8000))) }
        chat.log.append(.init(role: "user", content: question, label: question, error: false))
        chat.busy = true
        let s = store.settings, web = tab?.webView, include = usePage
        let lang = Translator.languages.first { $0.code == s.translateTo }?.name ?? "English"
        chat.task = Task { @MainActor in
            defer { chat.busy = false; chat.task = nil }
            do {
                let page: AiClient.Page? = include && (web?.url?.scheme?.hasPrefix("http") ?? false) ? await AiClient.page(web!) : nil
                let ask = action.flatMap { AiClient.prompts[$0]?.replacingOccurrences(of: "LANG", with: lang) } ?? question
                let text = try await AiClient.chat(s, system: AiClient.system(lang), messages: Array(history) + [AiClient.Msg(role: "user", content: AiClient.build(ask, action: action, page: page))])
                if Task.isCancelled { chat.log.append(.init(role: "assistant", content: "Stopped.", label: "", error: true)); return }
                chat.log.append(.init(role: "assistant", content: text.isEmpty ? "(No answer)" : text, label: "", error: false))
            } catch {
                let st = (error as? AiClient.AiError)?.status ?? 0
                let msg: String
                switch st {
                case 401, 403: msg = "Your API key was refused. Check it in Setup."
                case 404: msg = "Model not found. Pick another in Setup."
                case 429: msg = "Rate limit or quota reached at your provider. Try again later."
                default: msg = (error as? URLError)?.code == .cancelled || Task.isCancelled ? "Stopped." : "Couldn't reach your AI provider. " + String(error.localizedDescription.prefix(180))
                }
                chat.log.append(.init(role: "assistant", content: msg, label: "", error: true))
            }
        }
    }
}

struct AiSetupView: View {
    @Environment(BrowserStore.self) private var store
    let onReady: () -> Void
    @State private var prov: AiProvider = .openai
    @State private var url = ""
    @State private var key = ""
    @State private var model = ""
    @State private var models: [String] = []
    @State private var hasKey = KeyVault.has
    @State private var note: String?
    @State private var loading = false

    var body: some View {
        Form {
            Section { Text("Use your own API key. Open Page sends page text to your provider only when you ask about a page.").font(.footnote).foregroundStyle(.secondary) }
            Section {
                Picker("Provider", selection: $prov) { ForEach(AiProvider.allCases.filter { $0 != .none }) { Text($0.name).tag($0) } }
                if prov == .custom { TextField("Server address (https://…)", text: $url).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled() }
                SecureField(hasKey ? "•••••••• saved" : (prov == .custom ? "API key (optional)" : "API key"), text: $key)
                if let l = prov.keyLink { Link("Get an API key ↗", destination: l) }
            }
            Section {
                TextField("Model", text: $model).textInputAutocapitalization(.never).autocorrectionDisabled()
                Button(loading ? "Loading…" : "Load models") { Task { await load() } }.disabled(loading)
                if !models.isEmpty { Picker("Models", selection: $model) { ForEach(models, id: \.self) { Text($0).tag($0) } }.pickerStyle(.navigationLink) }
            }
            Section {
                Button("Save") { save(final: true) }
                if hasKey { Button("Remove Key", role: .destructive) { KeyVault.clear(); hasKey = false; note = "API key removed" } }
                if store.settings.aiProvider != .none { Button("Turn Off AI Assistant", role: .destructive) { KeyVault.clear(); hasKey = false; AiChatModel.shared.log = []
                    store.settings.aiProvider = .none; store.settings.aiModel = ""; note = "AI assistant turned off" } }
            } footer: { Text(note ?? "Your key is kept in this iPhone's Keychain and is never shown to websites.") }
        }
        .onAppear { let s = store.settings; prov = s.aiProvider == .none ? .openai : s.aiProvider; url = s.aiBaseURL; model = s.aiModel }
    }

    @discardableResult private func save(final: Bool) -> Bool {
        let u = url.trimmingCharacters(in: .whitespaces)
        if prov == .custom, !u.isEmpty, !u.hasPrefix("https://") { note = "The server address must start with https://"; return false }
        let k = key.trimmingCharacters(in: .whitespacesAndNewlines)
        if !k.isEmpty { guard k.count <= 400, !k.contains(" ") else { note = "That key doesn't look right"; return false }
            guard KeyVault.save(k) else { note = "Couldn't store the key safely"; return false }; key = ""; hasKey = true }
        store.settings.aiProvider = prov; store.settings.aiBaseURL = u; store.settings.aiModel = model.trimmingCharacters(in: .whitespaces)
        guard final else { return true }
        if prov != .custom && !hasKey { note = "Add your API key"; return false }
        if prov == .custom && u.isEmpty { note = "Add your server address"; return false }
        if store.settings.aiModel.isEmpty { note = "Choose a model (Load models lists them)"; return false }
        onReady(); return true
    }

    private func load() async {
        guard save(final: false) else { return }
        loading = true; defer { loading = false }
        do { models = try await AiClient.models(store.settings); if model.isEmpty { model = models.first ?? "" }; note = "\(models.count) models found" }
        catch { note = [401, 403].contains((error as? AiClient.AiError)?.status ?? 0) ? "Your API key was refused" : "Couldn't load models" }
    }
}

/// The page's current HTML (as the page has built it), selectable and copyable.
struct PageSourceView: View {
    @Environment(\.dismiss) private var dismiss
    let tab: WebTab
    @State private var html: String?
    var body: some View {
        NavigationStack {
            Group {
                if let h = html {
                    ScrollView([.vertical, .horizontal]) { Text(h).font(.system(size: 11, design: .monospaced)).textSelection(.enabled).padding(12).fixedSize(horizontal: true, vertical: false) }
                } else { ProgressView() }
            }
            .navigationTitle("Page Source").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
                ToolbarItem(placement: .topBarLeading) { Button { UIPasteboard.general.string = html } label: { Image(systemName: "doc.on.doc") }.disabled(html == nil) }
            }
        }
        .task {
            let js = "'<!DOCTYPE ' + (document.doctype ? document.doctype.name : 'html') + '>\\n' + document.documentElement.outerHTML"
            html = String(((try? await tab.webView.evaluateJavaScript(js)) as? String ?? "").prefix(500_000))
        }
    }
}
