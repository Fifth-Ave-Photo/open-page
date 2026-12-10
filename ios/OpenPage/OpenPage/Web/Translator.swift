import WebKit

/// Translates a page in place, like the desktop app: the page's text goes to Google Translate and
/// the translations are swapped in. Runs in its own JavaScript world, out of the page's reach.
@MainActor
final class Translator {
    static let world = WKContentWorld.world(name: "openpage-translate")
    private static let endpoint = "https://translate.googleapis.com/translate_a/t?client=gtx&sl=auto&tl="
    private static var cache: [String: String] = [:]

    static let collect = """
    const S = window.__opTr || (window.__opTr = { nodes: [], orig: [], seen: new WeakSet(), queue: [], obs: null, on: false });
    const SKIP = 'script,style,noscript,code,pre,kbd,samp,textarea,svg,math,[translate="no"],.notranslate,[contenteditable=""],[contenteditable="true"]';
    const out = [];
    const add = (n) => {
      if (S.seen.has(n)) return;
      const v = n.nodeValue;
      if (!v || !/\\p{L}/u.test(v)) return;
      const p = n.parentElement;
      if (!p || p.closest(SKIP)) return;
      S.seen.add(n); S.nodes.push(n); S.orig.push(v);
      out.push([S.nodes.length - 1, v.trim()]);
    };
    const walk = (root) => { if (root.nodeType === 3) return add(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) add(n); };
    const body = document.body || document.documentElement;
    if (!S.on) {
      S.on = true; walk(body);
      if (document.title && !S.title) { S.title = document.title; out.push([-1, document.title]); }
      S.obs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) S.queue.push(n); });
      S.obs.observe(body, { childList: true, subtree: true });
    } else { for (const n of S.queue.splice(0)) if (n.isConnected) walk(n); }
    return JSON.stringify(out.slice(0, 4000));
    """

    static let apply = """
    const S = window.__opTr; if (!S) return;
    for (const [id, t] of JSON.parse(list)) {
      if (id === -1) { document.title = t; continue; }
      const n = S.nodes[id], o = S.orig[id];
      if (n && n.isConnected) n.nodeValue = o.match(/^\\s*/)[0] + t + o.match(/\\s*$/)[0];
    }
    if (S.lang0 === undefined) S.lang0 = document.documentElement.getAttribute('lang') || '';
    document.documentElement.setAttribute('lang', lang);
    """

    static let restore = """
    const S = window.__opTr; if (!S) return;
    if (S.obs) S.obs.disconnect();
    S.nodes.forEach((n, i) => { if (n.isConnected) n.nodeValue = S.orig[i]; });
    if (S.title) document.title = S.title;
    if (S.lang0 !== undefined) { if (S.lang0) document.documentElement.setAttribute('lang', S.lang0); else document.documentElement.removeAttribute('lang'); }
    delete window.__opTr;
    """

    /// Translates whatever text on the page hasn't been translated yet. Returns false if nothing worked.
    @discardableResult
    static func translateNew(in webView: WKWebView, to lang: String) async -> Bool {
        guard let raw = try? await webView.callAsyncJavaScript(collect, contentWorld: world) as? String,
              let data = raw.data(using: .utf8),
              let items = try? JSONSerialization.jsonObject(with: data) as? [[Any]] else { return false }
        let pairs: [(Int, String)] = items.compactMap { a in
            guard a.count == 2, let id = (a[0] as? NSNumber)?.intValue, let t = a[1] as? String else { return nil }
            return (id, t)
        }
        if pairs.isEmpty { return true }
        var out: [[Any]] = []
        var need: [(Int, String)] = []
        for (id, t) in pairs { if let c = cache[lang + "\u{0}" + t] { out.append([id, c]) } else { need.append((id, t)) } }
        // batches of up to 80 pieces / 4000 characters
        var batches: [[(Int, String)]] = [], cur: [(Int, String)] = [], chars = 0
        for it in need {
            if !cur.isEmpty && (cur.count >= 80 || chars + it.1.count > 4000) { batches.append(cur); cur = []; chars = 0 }
            cur.append(it); chars += it.1.count
        }
        if !cur.isEmpty { batches.append(cur) }
        var anyOK = need.isEmpty
        await withTaskGroup(of: [(Int, String, String)].self) { g in
            for b in batches {
                g.addTask { await fetch(b, lang) }
            }
            for await res in g {
                if !res.isEmpty { anyOK = true }
                for (id, src, tr) in res { cache[lang + "\u{0}" + src] = tr; out.append([id, tr]) }
            }
        }
        if cache.count > 20000 { cache.removeAll() }
        guard let json = try? JSONSerialization.data(withJSONObject: out), let s = String(data: json, encoding: .utf8) else { return anyOK }
        _ = try? await webView.callAsyncJavaScript(apply, arguments: ["list": s, "lang": lang], contentWorld: world)
        return anyOK
    }

    nonisolated private static func fetch(_ batch: [(Int, String)], _ lang: String) async -> [(Int, String, String)] {
        guard let url = URL(string: endpoint + lang) else { return [] }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded;charset=UTF-8", forHTTPHeaderField: "Content-Type")
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-._~"))
        req.httpBody = batch.map { "q=" + ($0.1.addingPercentEncoding(withAllowedCharacters: allowed) ?? "") }.joined(separator: "&").data(using: .utf8)
        guard let (data, resp) = try? await URLSession.shared.data(for: req), (resp as? HTTPURLResponse)?.statusCode == 200,
              var j = try? JSONSerialization.jsonObject(with: data) as? [Any] else { return [] }
        if batch.count == 1, j.first is String { j = [j] }
        var res: [(Int, String, String)] = []
        for (k, item) in batch.enumerated() where k < j.count {
            let x = j[k]
            let text = (x as? [Any])?.first as? String ?? (x as? String) ?? ""
            if !text.isEmpty { res.append((item.0, item.1, text)) }
        }
        return res
    }

    static func showOriginal(in webView: WKWebView) async {
        _ = try? await webView.callAsyncJavaScript(restore, contentWorld: world)
    }

    static let languages: [(code: String, name: String)] = [
        ("en", "English"), ("es", "Español"), ("fr", "Français"), ("de", "Deutsch"), ("pt", "Português"),
        ("it", "Italiano"), ("ja", "日本語"), ("zh-CN", "中文"), ("ko", "한국어"), ("ru", "Русский"), ("ar", "العربية")
    ]
}
