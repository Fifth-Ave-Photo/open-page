import SwiftUI

/// All tabs in the current Block as cards, Block chips along the top, and tab search.
struct TabSwitcher: View {
    @Environment(BrowserStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var editBlocks = false
    @State private var confirmCloseAll = false

    private let cols = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]

    var body: some View {
        NavigationStack {
            ScrollView {
                if query.isEmpty {
                    LazyVGrid(columns: cols, spacing: 16) {
                        ForEach(store.visibleTabs) { t in
                            TabCard(state: t, active: t.id == (store.isPrivate ? store.activePrivateTabId : store.activeTabId)) {
                                store.select(t.id); dismiss()
                            }
                        }
                    }
                    .padding(16)
                } else {
                    searchResults
                }
            }
            .background(Color(.systemGroupedBackground))
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search tabs")
            .safeAreaInset(edge: .top) { if query.isEmpty { blockChips } }
            .navigationTitle(store.isPrivate ? String(localized: "Private") : (store.settings.blocksEnabled ? (store.activeBlock?.name ?? "") : String(localized: "Tabs")))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Menu {
                        if store.visibleTabs.contains(where: \.pinned) { Button("Unpin All Tabs", systemImage: "pin.slash") { store.unpinAll() } }
                        Button("Close All Tabs", systemImage: "xmark", role: .destructive) { confirmCloseAll = true }
                    } label: { Image(systemName: "ellipsis.circle") }
                }
                ToolbarItemGroup(placement: .bottomBar) {
                    Button { store.isPrivate.toggle(); if store.isPrivate && store.privateTabs.isEmpty { store.newTab(privately: true) } } label: {
                        Label("Private", systemImage: store.isPrivate ? "eyeglasses.slash" : "eyeglasses")
                    }
                    .tint(store.isPrivate ? .purple : nil)
                    Spacer()
                    Button { store.newTab(); dismiss() } label: { Image(systemName: "plus").font(.title3.weight(.semibold)) }
                    Spacer()
                    Button("Done") { dismiss() }.bold()
                }
            }
            .confirmationDialog("Close all tabs in this Block?", isPresented: $confirmCloseAll, titleVisibility: .visible) {
                Button("Close All Tabs", role: .destructive) { store.closeAll() }
            } message: { Text("Pinned tabs stay open.") }
            .sheet(isPresented: $editBlocks) { BlocksEditor() }
            .onChange(of: store.debugTabQuery) { _, q in if let q { query = q } }
        }
    }

    @ViewBuilder private var blockChips: some View {
        if store.settings.blocksEnabled {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(store.blocks) { b in
                        let on = !store.isPrivate && b.id == store.activeBlockId
                        Button { store.switchBlock(b.id) } label: {
                            HStack(spacing: 6) {
                                BlockDot(color: b.color.color)
                                Text(b.name).font(.subheadline.weight(.semibold))
                                Text("\(store.tabs.filter { $0.blockId == b.id }.count)").font(.caption).foregroundStyle(.secondary)
                            }
                            .padding(.horizontal, 14).frame(height: 34)
                            .background(Capsule().fill(on ? b.color.color.opacity(0.22) : Color(.secondarySystemGroupedBackground)))
                            .overlay(Capsule().stroke(on ? b.color.color : .clear, lineWidth: 1.5))
                        }
                        .buttonStyle(.plain)
                    }
                    Button { editBlocks = true } label: {
                        Image(systemName: "plus").font(.subheadline.weight(.semibold)).frame(width: 34, height: 34)
                            .background(Circle().fill(Color(.secondarySystemGroupedBackground)))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Edit Blocks")
                }
                .padding(.horizontal, 16).padding(.vertical, 6)
            }
            .background(.bar)
        }
    }

    /// Tab search: every open tab, in every Block, that matches.
    private var searchResults: some View {
        let q = query.lowercased()
        let match = { (t: TabState) in t.displayTitle.lowercased().contains(q) || (t.url?.absoluteString.lowercased().contains(q) ?? false) }
        return LazyVStack(alignment: .leading, spacing: 0) {
            let groups: [(String, Color, [TabState])] = (store.settings.blocksEnabled
                ? store.blocks.map { b in (b.name, b.color.color, store.tabs.filter { $0.blockId == b.id && match($0) }) }
                : [(String(localized: "Tabs"), Color.opAccent, store.tabs.filter(match))])
                + [(String(localized: "Private"), Color.purple, store.privateTabs.filter(match))]
            ForEach(groups.filter { !$0.2.isEmpty }, id: \.0) { g in
                HStack(spacing: 6) { BlockDot(color: g.1, size: 7); Text(g.0.uppercased()).font(.caption.weight(.bold)).foregroundStyle(.secondary) }
                    .padding(.horizontal, 20).padding(.top, 18).padding(.bottom, 6)
                ForEach(g.2) { t in
                    Button { store.select(t.id); dismiss() } label: {
                        HStack(spacing: 12) {
                            SiteIcon(url: t.url, size: 28)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(t.displayTitle).lineLimit(1)
                                Text(t.url?.host() ?? "").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            }
                            Spacer()
                        }
                        .padding(.horizontal, 20).padding(.vertical, 8)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            if groups.allSatisfy({ $0.2.isEmpty }) {
                Text("No open tabs match “\(query)”").foregroundStyle(.secondary).frame(maxWidth: .infinity).padding(.top, 60)
            }
        }
    }
}

struct TabCard: View {
    @Environment(BrowserStore.self) private var store
    let state: TabState
    let active: Bool
    let open: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 6) {
                if state.pinned { Image(systemName: "pin.fill").font(.caption2).foregroundStyle(.secondary) }
                SiteIcon(url: state.url, size: 16)
                Text(state.displayTitle).font(.caption.weight(.semibold)).lineLimit(1)
                Spacer(minLength: 0)
                Button { withAnimation { store.close(state.id) } } label: {
                    Image(systemName: "xmark").font(.system(size: 11, weight: .bold)).foregroundStyle(.secondary).frame(width: 24, height: 24)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Close Tab")
            }
            .padding(.leading, 10).padding(.trailing, 4).frame(height: 34)
            ZStack {
                Color(.secondarySystemBackground)
                if let wt = store.web.existing(state.id) { Snapshot(tab: wt) }
                else if state.url == nil { Image("Logo").resizable().scaledToFit().frame(width: 44).opacity(0.5) }
                else { SiteIcon(url: state.url, size: 44) }
            }
            .frame(height: 190)
            .clipped()
        }
        .background(RoundedRectangle(cornerRadius: 14).fill(Color(.systemBackground)))
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(active ? Color.accentColor : Color.secondary.opacity(0.2), lineWidth: active ? 2.5 : 1))
        .contentShape(RoundedRectangle(cornerRadius: 14))
        .onTapGesture(perform: open)
        .contextMenu {
            if !store.privateTabs.contains(where: { $0.id == state.id }) {
                Button(state.pinned ? LocalizedStringKey("Unpin Tab") : LocalizedStringKey("Pin Tab"), systemImage: state.pinned ? "pin.slash" : "pin") { store.setPinned(state.id, !state.pinned) }
                if store.visibleTabs.filter(\.pinned).count > 1 || (state.pinned && store.visibleTabs.contains { $0.pinned && $0.id != state.id }) {
                    Button("Unpin All Tabs", systemImage: "pin.slash") { store.unpinAll() }
                }
                if store.settings.blocksEnabled && store.blocks.count > 1 {
                    Menu("Move to Block", systemImage: "square.stack.3d.up") {
                        ForEach(store.blocks.filter { $0.id != state.blockId }) { b in Button(b.name) { store.move(state.id, to: b.id) } }
                    }
                }
            }
            Button("Duplicate Tab", systemImage: "plus.square.on.square") { store.duplicate(state.id) }
            if let u = state.url { Button("Copy Link", systemImage: "link") { UIPasteboard.general.url = u } }
            Button("Close Tab", systemImage: "xmark", role: .destructive) { store.close(state.id) }
        }
    }
}

private struct Snapshot: View {
    @ObservedObject var tab: WebTab
    var body: some View {
        if let img = tab.snapshot {
            Image(uiImage: img).resizable().scaledToFill().frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        } else {
            SiteIcon(url: tab.url, size: 44)
        }
    }
}
