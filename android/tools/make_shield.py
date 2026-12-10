"""Turns the iPhone app's WebKit rules (EasyList, EasyPrivacy, Open Page lists) into Page Shield's Android lists."""
import json, re, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rules = json.load(open('/home/claude/ios/OpenPage/OpenPage/Resources/blocker.json'))
pat = re.compile(r'^\^\[htpsw\]\+:\\/\\/\(\[a-z0-9-\]\+\\\.\)\*(.+)\[\\/:\?#\]$')
domains, css, other = set(), [], 0
for r in rules:
    a, t = r['action'], r['trigger']
    if a['type'] == 'block':
        m = pat.match(t['url-filter'])
        if m: domains.add(m.group(1).replace('\\.', '.').replace('\\-', '-'))
        else: other += 1
    elif a['type'] == 'css-display-none' and t.get('url-filter') == '.*' and not t.get('if-domain') and not t.get('unless-domain'):
        css.append(a['selector'])
    else: other += 1
bad = [d for d in domains if not re.fullmatch(r'[a-z0-9.-]+', d)]
raw = os.path.join(ROOT, 'app/src/main/res/raw'); os.makedirs(raw, exist_ok=True)
open(os.path.join(raw, 'shield_domains.txt'), 'w').write('\n'.join(sorted(domains)) + '\n')
open(os.path.join(raw, 'shield_css.txt'), 'w').write(','.join(css))
print('domains', len(domains), 'css groups', len(css), 'other', other, 'bad', bad[:5])
