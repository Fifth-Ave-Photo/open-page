import SwiftUI
import WebKit

/// Shows a page's alert()/confirm()/prompt() as a native alert.
@MainActor
enum Alerts {
    private static var top: UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
            ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var vc = scene?.keyWindow?.rootViewController
        while let p = vc?.presentedViewController { vc = p }
        return vc
    }
    static func show(message: String, host: String?, confirm: Bool) async -> Bool {
        await withCheckedContinuation { c in
            guard let vc = top else { c.resume(returning: false); return }
            let a = UIAlertController(title: host, message: message, preferredStyle: .alert)
            if confirm { a.addAction(UIAlertAction(title: String(localized: "Cancel"), style: .cancel) { _ in c.resume(returning: false) }) }
            a.addAction(UIAlertAction(title: String(localized: "OK"), style: .default) { _ in c.resume(returning: true) })
            vc.present(a, animated: true)
        }
    }
    static func prompt(message: String, defaultText: String) async -> String? {
        await withCheckedContinuation { c in
            guard let vc = top else { c.resume(returning: nil); return }
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: String(localized: "Cancel"), style: .cancel) { _ in c.resume(returning: nil) })
            a.addAction(UIAlertAction(title: String(localized: "OK"), style: .default) { _ in c.resume(returning: a.textFields?.first?.text ?? "") })
            vc.present(a, animated: true)
        }
    }
}

/// Puts a tab's WKWebView on screen; swapping tabs swaps the web view inside the same container.
struct WebViewContainer: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> UIView {
        let v = UIView(); v.backgroundColor = .systemBackground; attach(webView, to: v); return v
    }
    func updateUIView(_ v: UIView, context: Context) {
        if webView.superview !== v { v.subviews.forEach { $0.removeFromSuperview() }; attach(webView, to: v) }
    }
    private func attach(_ w: WKWebView, to v: UIView) {
        w.removeFromSuperview()
        w.translatesAutoresizingMaskIntoConstraints = false
        v.addSubview(w)
        NSLayoutConstraint.activate([w.leadingAnchor.constraint(equalTo: v.leadingAnchor), w.trailingAnchor.constraint(equalTo: v.trailingAnchor),
                                     w.topAnchor.constraint(equalTo: v.topAnchor), w.bottomAnchor.constraint(equalTo: v.bottomAnchor)])
    }
}

/// A site's icon, or its first letter while it loads.
struct SiteIcon: View {
    let url: URL?
    var size: CGFloat = 20
    var body: some View {
        let host = url?.host() ?? ""
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.25).fill(Color.secondary.opacity(0.15))
            Text(String(host.replacingOccurrences(of: "www.", with: "").prefix(1)).uppercased())
                .font(.system(size: size * 0.55, weight: .semibold)).foregroundStyle(.secondary)
            if !host.isEmpty {
                FaviconImage(host: host).frame(width: size * 0.8, height: size * 0.8)
            }
        }
        .frame(width: size, height: size)
    }
}

struct BlockDot: View {
    let color: Color
    var size: CGFloat = 9
    var body: some View { Circle().fill(color).frame(width: size, height: size) }
}

/// Loads a site's icon from the site itself (apple-touch-icon, then favicon.ico), so no
/// third-party service learns which sites you use. Icons are cached in memory.
struct FaviconImage: View {
    let host: String
    @State private var image: UIImage?
    var body: some View {
        Group { if let image { Image(uiImage: image).resizable().scaledToFit() } else { Color.clear } }
            .task(id: host) { image = await FaviconCache.shared.icon(for: host) }
    }
}

actor FaviconCache {
    static let shared = FaviconCache()
    private var cache: [String: UIImage] = [:]
    private var misses: Set<String> = []
    func icon(for host: String) async -> UIImage? {
        if let i = cache[host] { return i }
        if misses.contains(host) { return nil }
        for path in ["/apple-touch-icon.png", "/favicon.ico"] {
            guard let u = URL(string: "https://\(host)\(path)") else { continue }
            var req = URLRequest(url: u, timeoutInterval: 8)
            req.setValue("image/*", forHTTPHeaderField: "Accept")
            if let (d, r) = try? await URLSession.shared.data(for: req), (r as? HTTPURLResponse)?.statusCode == 200, let img = UIImage(data: d) {
                cache[host] = img; return img
            }
        }
        misses.insert(host)
        return nil
    }
}
