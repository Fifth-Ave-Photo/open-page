import re, json, sys, os
keys = {}
for l in open('/home/claude/i18nwork/keys_num.txt', encoding='utf8'):
    n, k = l.rstrip('\n').split('\t', 1); keys[int(n)] = k
ph = lambda s: sorted(re.findall(r'\{\w+\}', s))
tags = lambda s: sorted(re.findall(r'<[^>]+>', s))
ok = True
for lang in sys.argv[1:]:
    tr = {}
    for i, l in enumerate(open(f'/home/claude/i18nwork/tr/{lang}.txt', encoding='utf8'), 1):
        l = l.rstrip('\n')
        if not l.strip() or l.startswith('#'): continue
        try: n, v = l.split('|', 1)
        except ValueError: print(lang, 'bad line', i, l[:60]); ok = False; continue
        n = int(n)
        if n in tr: print(lang, 'dup', n); ok = False
        tr[n] = v
    missing = [n for n in keys if n not in tr]
    extra = [n for n in tr if n not in keys]
    if missing: print(lang, 'missing', missing); ok = False
    if extra: print(lang, 'extra', extra); ok = False
    for n, v in tr.items():
        if n not in keys: continue
        if ph(keys[n]) != ph(v): print(lang, n, 'placeholders', keys[n][:50], '|', v[:60]); ok = False
        if tags(keys[n]) != tags(v): print(lang, n, 'tags', v[:80]); ok = False
    out = {keys[n].strip(): tr[n].strip() for n in sorted(tr) if n in keys}
    json.dump(out, open(f'/home/claude/lumen/src/i18n/locales/{lang}.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    print(lang, len(out), 'entries')
sys.exit(0 if ok else 1)
