# Builds Open Page's iOS content blocker rules (WebKit content rule list JSON) from EasyList,
# EasyPrivacy and the desktop app's own domain list.
import json, re, sys
dom = set()
def add(d):
    d = d.strip().lower().strip('.')
    if re.fullmatch(r'[a-z0-9-]+(\.[a-z0-9-]+)+', d): dom.add(d)
for f in ['easylist_adservers.txt', 'easyprivacy_trackingservers_thirdparty.txt', 'easyprivacy_trackingservers.txt']:
    for line in open('lists/' + f, encoding='utf-8'):
        m = re.match(r'^\|\|([a-z0-9.-]+)\^(\$([a-z,-]+))?\s*$', line.strip())
        if m:
            opts = (m.group(3) or '').split(',')
            if any(o in ('document', 'popup') for o in opts) and 'third-party' not in opts and len([o for o in opts if o]) == 1 and opts[0] in ('document', 'popup'):
                continue
            add(m.group(1))
src = open('/home/claude/lumen/src/blocklist.js').read()
for d in re.findall(r"'([a-z0-9.-]+\.[a-z]{2,})'", src): add(d)
# drop subdomains whose parent is already listed
def covered(d):
    p = d.split('.')
    return any('.'.join(p[i:]) in dom for i in range(1, len(p) - 1))
doms = sorted(d for d in dom if not covered(d))
rules = []
for d in doms:
    rules.append({"trigger": {"url-filter": "^[htpsw]+:\\/\\/([a-z0-9-]+\\.)*" + re.escape(d).replace('\\-', '-') + "[\\/:?#]", "load-type": ["third-party"]}, "action": {"type": "block"}})
# generic element hiding: plain class and id selectors only (an invalid selector would break the whole list)
sels = []
for line in open('lists/easylist_general_hide.txt', encoding='utf-8'):
    m = re.match(r'^##([.#][A-Za-z_][A-Za-z0-9_-]*)\s*$', line.strip())
    if m: sels.append(m.group(1))
for i in range(0, len(sels), 120):
    rules.append({"trigger": {"url-filter": ".*"}, "action": {"type": "css-display-none", "selector": ", ".join(sels[i:i+120])}})
json.dump(rules, open(sys.argv[1], 'w'), separators=(',', ':'))
print(len(doms), 'domains', len(sels), 'selectors', len(rules), 'rules')
