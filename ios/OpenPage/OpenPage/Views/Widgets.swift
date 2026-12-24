import SwiftUI

/// Clock, weather, calendar and notes on the start page, in the styles picked in Settings.
struct StartWidgets: View {
    @Environment(BrowserStore.self) private var store
    var body: some View {
        let s = store.settings
        VStack(spacing: 10) {
            ForEach(StartWidget.allCases.filter { s.widgets.contains($0) }) { w in
                switch w {
                case .clock: ClockWidget(style: s.clockStyle)
                case .weather: WeatherWidget()
                case .calendar: CalendarWidget(style: s.calendarStyle)
                case .notes: NotesWidget()
                }
            }
        }
        .padding(.horizontal, 20)
    }
}

private struct WCard<C: View>: View {
    var fill: AnyShapeStyle? = nil
    @ViewBuilder var content: C
    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(RoundedRectangle(cornerRadius: 16).fill(fill ?? AnyShapeStyle(.regularMaterial)))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.primary.opacity(0.08)))
    }
}

private struct TimeParts { let h: String; let m: String; let ampm: String; let sec: Int
    init(_ d: Date) {
        let c = Calendar.current.dateComponents([.hour, .minute, .second], from: d)
        let fmt = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: .current) ?? "h a"
        let is24 = !fmt.contains("a")
        let hr = c.hour ?? 0
        h = is24 ? String(hr) : String(hr % 12 == 0 ? 12 : hr % 12)
        m = String(format: "%02d", c.minute ?? 0); sec = c.second ?? 0
        ampm = is24 ? "" : (hr < 12 ? Calendar.current.amSymbol : Calendar.current.pmSymbol)
    }
}

struct ClockWidget: View {
    let style: ClockStyle
    var body: some View {
        TimelineView(.periodic(from: .now, by: style == .analog || style == .lcd ? 1 : 15)) { ctx in
            let d = ctx.date, t = TimeParts(d)
            switch style {
            case .digital:
                WCard { VStack(alignment: .leading, spacing: 2) {
                    Text(d, style: .time).font(.system(size: 30, weight: .bold))
                    Text(d.formatted(.dateTime.weekday(.wide).month(.wide).day())).font(.subheadline).foregroundStyle(.secondary)
                } }
            case .analog:
                WCard { VStack(spacing: 6) { AnalogFace(date: d).frame(width: 150, height: 150)
                    Text(d.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())).font(.subheadline).foregroundStyle(.secondary) }.frame(maxWidth: .infinity) }
            case .minimal:
                WCard { VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) { Text(t.h); Text(t.m).foregroundStyle(.tint) }.font(.system(size: 56, weight: .ultraLight)).monospacedDigit()
                    Text((d.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day()) + (t.ampm.isEmpty ? "" : " · " + t.ampm)).uppercased())
                        .font(.caption.weight(.medium)).tracking(1).foregroundStyle(.secondary)
                } }
            case .flip:
                WCard { VStack(spacing: 8) {
                    HStack(spacing: 4) {
                        FlipPair(v: t.h.count < 2 ? "0" + t.h : t.h); Text(":").font(.system(size: 26, weight: .bold)).foregroundStyle(.secondary); FlipPair(v: t.m)
                        if !t.ampm.isEmpty { Text(t.ampm).font(.caption.weight(.semibold)).foregroundStyle(.secondary) }
                    }
                    Text(d.formatted(.dateTime.weekday(.wide).month(.wide).day())).font(.subheadline).foregroundStyle(.secondary)
                }.frame(maxWidth: .infinity) }
            case .lcd:
                WCard { VStack(alignment: .leading, spacing: 6) {
                    let ink = Color(red: 0.11, green: 0.16, blue: 0.08)
                    HStack(alignment: .lastTextBaseline, spacing: 6) {
                        Text("\(t.h.count < 2 ? " " + t.h : t.h)\(t.sec % 2 == 0 ? ":" : " ")\(t.m)").font(.system(size: 40, weight: .bold, design: .monospaced))
                        Text(String(format: "%02d", t.sec)).font(.system(size: 16, weight: .bold, design: .monospaced))
                        Spacer(); Text(t.ampm).font(.system(size: 13, weight: .bold, design: .monospaced))
                    }
                    .foregroundStyle(ink).padding(.horizontal, 14).padding(.vertical, 10)
                    .background(RoundedRectangle(cornerRadius: 10).fill(LinearGradient(colors: [Color(red: 0.78, green: 0.84, blue: 0.69), Color(red: 0.71, green: 0.77, blue: 0.60)], startPoint: .top, endPoint: .bottom)))
                    Text(d.formatted(.dateTime.weekday(.abbreviated).month(.twoDigits).day(.twoDigits)).uppercased()).font(.caption.monospaced()).tracking(2).foregroundStyle(.secondary)
                } }
            }
        }
    }
}

private struct AnalogFace: View {
    let date: Date
    var body: some View {
        Canvas { g, size in
            let r = min(size.width, size.height) / 2, c = CGPoint(x: size.width / 2, y: size.height / 2)
            let comps = Calendar.current.dateComponents([.hour, .minute, .second], from: date)
            let s = Double(comps.second ?? 0), m = Double(comps.minute ?? 0) + s / 60, h = Double((comps.hour ?? 0) % 12) + m / 60
            g.fill(Path(ellipseIn: CGRect(x: c.x - r * 0.96, y: c.y - r * 0.96, width: r * 1.92, height: r * 1.92)), with: .color(Color(.systemBackground)))
            g.stroke(Path(ellipseIn: CGRect(x: c.x - r * 0.96, y: c.y - r * 0.96, width: r * 1.92, height: r * 1.92)), with: .color(.secondary.opacity(0.4)), lineWidth: 1.5)
            func hand(_ angle: Double, _ from: Double, _ to: Double) -> Path {
                let a = (angle - 90) * .pi / 180
                var p = Path(); p.move(to: CGPoint(x: c.x + cos(a) * r * from, y: c.y + sin(a) * r * from)); p.addLine(to: CGPoint(x: c.x + cos(a) * r * to, y: c.y + sin(a) * r * to)); return p
            }
            for i in 0..<12 { let big = i % 3 == 0
                g.stroke(hand(Double(i) * 30, big ? 0.70 : 0.76, 0.86), with: .color(big ? .primary : .secondary), style: StrokeStyle(lineWidth: big ? 2.5 : 1.2, lineCap: .round)) }
            g.stroke(hand(h * 30, 0, 0.46), with: .color(.primary), style: StrokeStyle(lineWidth: 4.5, lineCap: .round))
            g.stroke(hand(m * 6, 0, 0.70), with: .color(.primary), style: StrokeStyle(lineWidth: 3, lineCap: .round))
            g.stroke(hand(s * 6, -0.16, 0.76), with: .color(.accentColor), style: StrokeStyle(lineWidth: 1.3, lineCap: .round))
            g.fill(Path(ellipseIn: CGRect(x: c.x - 3, y: c.y - 3, width: 6, height: 6)), with: .color(.accentColor))
        }
    }
}

private struct FlipPair: View {
    let v: String
    var body: some View {
        HStack(spacing: 4) {
            ForEach(Array(v.enumerated()), id: \.offset) { _, ch in
                Text(String(ch)).font(.system(size: 36, weight: .bold)).foregroundStyle(Color(white: 0.96))
                    .frame(width: 42, height: 58)
                    .background(RoundedRectangle(cornerRadius: 8).fill(LinearGradient(stops: [.init(color: Color(white: 0.21), location: 0), .init(color: Color(white: 0.17), location: 0.5),
                        .init(color: Color(white: 0.13), location: 0.5), .init(color: Color(white: 0.16), location: 1)], startPoint: .top, endPoint: .bottom)))
                    .overlay(Rectangle().fill(.black.opacity(0.55)).frame(height: 1))
            }
        }
    }
}

struct WeatherWidget: View {
    @Environment(BrowserStore.self) private var store
    @State private var now: Weather.Now?
    @State private var failed = false
    var body: some View {
        let s = store.settings
        Group {
            if let p = s.weatherPlace {
                if let n = now { content(n, style: s.weatherStyle) }
                else { WCard { Label(failed ? "Weather unavailable" : "Loading weather…", systemImage: "cloud").foregroundStyle(.secondary) } }
            } else {
                Button { store.requestedSheet = .settings } label: { WCard { Label("Set your city for weather in Settings", systemImage: "cloud.sun").foregroundStyle(.secondary) } }.buttonStyle(.plain)
            }
        }
        .task(id: "\(s.weatherPlace?.lat ?? 0),\(s.weatherPlace?.lon ?? 0),\(s.tempUnit.rawValue)") {
            guard let p = s.weatherPlace else { return }
            while !Task.isCancelled {
                let r = await Weather.now(p, s.tempUnit); now = r; failed = r == nil
                try? await Task.sleep(for: .seconds(20 * 60))
            }
        }
    }

    @ViewBuilder private func content(_ n: Weather.Now, style: WeatherStyle) -> some View {
        let deg = "°" + n.unit.uppercased(), icon = Weather.symbol(n.code, day: n.day)
        switch style {
        case .card:
            WCard { HStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 34)).foregroundStyle(.tint).frame(width: 44)
                VStack(alignment: .leading, spacing: 1) {
                    Text("\(n.temp)\(deg)").font(.system(size: 26, weight: .semibold))
                    Text(Weather.label(n.code)).foregroundStyle(.secondary)
                    Text("H \(n.hi)° · L \(n.lo)°").font(.caption).foregroundStyle(.secondary)
                    Text(n.place).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
            } }
        case .big:
            WCard { VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 12) { Image(systemName: icon).font(.system(size: 44)).foregroundStyle(.tint); Text("\(n.temp)°").font(.system(size: 64, weight: .light)) }
                Text(Weather.label(n.code)).font(.headline)
                Text("H \(n.hi)° · L \(n.lo)°  ·  \(n.place)").font(.caption).foregroundStyle(.secondary).lineLimit(1)
            } }
        case .compact:
            WCard { HStack(spacing: 8) { Image(systemName: icon).foregroundStyle(.tint); Text("\(n.temp)\(deg)").bold(); Text(Weather.label(n.code)).foregroundStyle(.secondary).lineLimit(1) } }
        case .forecast:
            WCard { VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 10) {
                    Image(systemName: icon).font(.system(size: 28)).foregroundStyle(.tint)
                    Text("\(n.temp)\(deg)").font(.system(size: 26, weight: .semibold))
                    VStack(alignment: .leading) { Text(Weather.label(n.code)).font(.caption); Text(n.place).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
                }
                Divider()
                ForEach(Array(n.days.enumerated()), id: \.offset) { i, d in
                    HStack {
                        Text(i == 0 ? "Today" : dayName(d.date)).foregroundStyle(.secondary)
                        Spacer()
                        Image(systemName: Weather.symbol(d.code, day: true)).foregroundStyle(.tint).frame(width: 28)
                        Text("\(d.hi)°").bold().frame(width: 44, alignment: .trailing)
                        Text("\(d.lo)°").foregroundStyle(.secondary).frame(width: 40, alignment: .trailing)
                    }.font(.subheadline)
                }
            } }
        }
    }
    private func dayName(_ s: String) -> String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.timeZone = .current
        guard let d = f.date(from: s) else { return "" }
        return d.formatted(.dateTime.weekday(.abbreviated))
    }
}

struct CalendarWidget: View {
    let style: CalendarStyle
    var body: some View {
        TimelineView(.everyMinute) { ctx in
            let d = ctx.date, cal = Calendar.current
            switch style {
            case .day:
                VStack(spacing: 0) {
                    Text(d.formatted(.dateTime.month(.wide)).uppercased()).font(.subheadline.bold()).tracking(2).foregroundStyle(.white)
                        .frame(maxWidth: .infinity).padding(.vertical, 7).background(Color(red: 0.90, green: 0.28, blue: 0.30))
                    Text("\(cal.component(.day, from: d))").font(.system(size: 64, weight: .light))
                    Text(d.formatted(.dateTime.weekday(.wide))).foregroundStyle(.secondary).padding(.bottom, 12)
                }
                .background(RoundedRectangle(cornerRadius: 16).fill(.regularMaterial))
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.primary.opacity(0.08)))
            case .week:
                WCard { VStack(alignment: .leading, spacing: 8) {
                    Text(d.formatted(.dateTime.weekday(.wide).month(.wide).day())).font(.headline)
                    let start = cal.dateInterval(of: .weekOfYear, for: d)?.start ?? d
                    HStack(spacing: 0) {
                        ForEach(0..<7, id: \.self) { i in
                            let day = cal.date(byAdding: .day, value: i, to: start)!, on = cal.isDate(day, inSameDayAs: d)
                            VStack(spacing: 2) {
                                Text(day.formatted(.dateTime.weekday(.narrow))).font(.caption2).foregroundStyle(on ? .white : .secondary)
                                Text("\(cal.component(.day, from: day))").font(.subheadline.bold()).foregroundStyle(on ? .white : .primary)
                            }
                            .frame(maxWidth: .infinity).padding(.vertical, 6)
                            .background(RoundedRectangle(cornerRadius: 10).fill(on ? AnyShapeStyle(.tint) : AnyShapeStyle(.clear)))
                        }
                    }
                } }
            case .month:
                WCard { VStack(alignment: .leading, spacing: 6) {
                    Text(d.formatted(.dateTime.month(.wide).year())).font(.headline)
                    let first = cal.date(from: cal.dateComponents([.year, .month], from: d))!
                    let lead = (cal.component(.weekday, from: first) - cal.firstWeekday + 7) % 7
                    let count = cal.range(of: .day, in: .month, for: d)?.count ?? 30
                    let today = cal.component(.day, from: d)
                    let names = (0..<7).map { cal.veryShortStandaloneWeekdaySymbols[(cal.firstWeekday - 1 + $0) % 7] }
                    let cells = Array(repeating: 0, count: lead) + Array(1...count)
                    Grid(horizontalSpacing: 0, verticalSpacing: 2) {
                        GridRow { ForEach(0..<7, id: \.self) { Text(names[$0]).font(.caption2).foregroundStyle(.secondary).frame(maxWidth: .infinity) } }
                        ForEach(0..<((cells.count + 6) / 7), id: \.self) { r in
                            GridRow {
                                ForEach(0..<7, id: \.self) { c in
                                    let i = r * 7 + c, n = i < cells.count ? cells[i] : 0
                                    Text(n > 0 ? "\(n)" : "").font(.caption.weight(n == today ? .bold : .regular)).foregroundStyle(n == today ? .white : .primary)
                                        .frame(width: 28, height: 28).background(Circle().fill(n == today ? AnyShapeStyle(.tint) : AnyShapeStyle(.clear)))
                                        .frame(maxWidth: .infinity)
                                }
                            }
                        }
                    }
                } }
            }
        }
    }
}

struct NotesWidget: View {
    @Environment(BrowserStore.self) private var store
    @State private var text = ""
    @State private var add = ""
    private struct Item { var done: Bool; var text: String }
    private func items(_ note: String) -> [Item] {
        note.split(separator: "\n").map(String.init).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }.map { l in
            let lower = l.lowercased()
            if lower.hasPrefix("[x] ") { return Item(done: true, text: String(l.dropFirst(4))) }
            if l.hasPrefix("[ ] ") { return Item(done: false, text: String(l.dropFirst(4))) }
            return Item(done: false, text: l)
        }
    }
    private func save(_ list: [Item]) { store.settings.note = String(list.map { ($0.done ? "[x] " : "") + $0.text }.joined(separator: "\n").prefix(2000)) }

    var body: some View {
        let style = store.settings.notesStyle
        switch style {
        case .checklist:
            let list = items(store.settings.note)
            WCard { VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(list.enumerated()), id: \.offset) { i, it in
                    HStack(spacing: 10) {
                        Button { var l = list; l[i].done.toggle(); save(l) } label: {
                            Image(systemName: it.done ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(it.done ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary))
                        }.buttonStyle(.plain)
                        Text(it.text).strikethrough(it.done).foregroundStyle(it.done ? .secondary : .primary)
                        Spacer()
                        Button { var l = list; l.remove(at: i); save(l) } label: { Image(systemName: "xmark").font(.caption).foregroundStyle(.secondary) }
                            .buttonStyle(.plain).accessibilityLabel("Remove")
                    }.padding(.vertical, 4)
                }
                TextField("Add a to-do", text: $add).textFieldStyle(.roundedBorder).submitLabel(.done)
                    .onSubmit { let t = add.split(whereSeparator: \.isWhitespace).joined(separator: " "); if !t.isEmpty { save(list + [Item(done: false, text: t)]); add = "" } }
            } }
        default:
            let sticky = style == .sticky, lined = style == .lined
            let ink = sticky ? Color(red: 0.29, green: 0.23, blue: 0) : lined ? Color(red: 0.17, green: 0.16, blue: 0.15) : Color.primary
            TextEditor(text: $text)
                .font(sticky ? .custom("Noteworthy-Light", size: 17) : .body)
                .foregroundStyle(ink)
                .scrollContentBackground(.hidden)
                .frame(minHeight: 120)
                .padding(.leading, lined ? 30 : 10).padding([.trailing, .vertical], 10)
                .background {
                    if lined {
                        Canvas { g, size in
                            var y: CGFloat = 36
                            while y < size.height { g.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 1)), with: .color(Color(red: 0.35, green: 0.51, blue: 0.78).opacity(0.3))); y += 22 }
                            g.fill(Path(CGRect(x: 24, y: 0, width: 1, height: size.height)), with: .color(Color(red: 0.9, green: 0.28, blue: 0.3).opacity(0.45)))
                        }.background(Color(red: 1, green: 0.99, blue: 0.97))
                    } else if sticky {
                        LinearGradient(colors: [Color(red: 1, green: 0.95, blue: 0.65), Color(red: 0.99, green: 0.91, blue: 0.54)], startPoint: .top, endPoint: .bottom)
                    } else { Rectangle().fill(.regularMaterial) }
                }
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(sticky ? Color(red: 0.91, green: 0.81, blue: 0.36) : Color.primary.opacity(0.08)))
                .rotationEffect(.degrees(sticky ? -0.6 : 0))
                .overlay(alignment: .topLeading) { if text.isEmpty { Text("Notes").foregroundStyle(ink.opacity(0.45)).padding(.leading, lined ? 35 : 15).padding(.top, 18).allowsHitTesting(false) } }
                .onAppear { text = store.settings.note.replacingOccurrences(of: "(?im)^\\[x\\] ", with: "✓ ", options: .regularExpression) }
                .onChange(of: text) { _, t in store.settings.note = String(t.replacingOccurrences(of: "(?m)^✓ ", with: "[x] ", options: .regularExpression).prefix(2000)) }
        }
    }
}
