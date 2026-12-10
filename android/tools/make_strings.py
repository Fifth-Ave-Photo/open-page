"""Builds Android strings.xml in 11 languages, reusing the iPhone app's translations."""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XC = json.load(open('/home/claude/ios/OpenPage/OpenPage/Localizable.xcstrings'))['strings']
RES = os.path.join(ROOT, 'app/src/main/res')
LANGS = {'es': 'es', 'fr': 'fr', 'de': 'de', 'pt': 'pt', 'it': 'it', 'ja': 'ja', 'zh-Hans': 'zh-rCN', 'ko': 'ko', 'ru': 'ru', 'ar': 'ar'}

# name -> English text (keys shared with the iPhone app reuse its translations)
EN = {
 'about': 'About', 'add': 'Add', 'add_bookmark': 'Add Bookmark', 'appearance': 'Appearance', 'archive': 'Archive',
 'blocks': 'Blocks', 'blocks_explainer': 'Blocks keep separate sets of tabs, like Work and Personal. Turn them off to see all your tabs together.',
 'bookmarks': 'Bookmarks', 'books': 'Books', 'cancel': 'Cancel', 'cant_open_page': "Open Page can't open this page",
 'clear': 'Clear', 'clear_all_history_q': 'Clear all history?', 'clear_cookies_data': 'Clear Cookies and Website Data',
 'clear_history': 'Clear History', 'clear_website_data': 'Clear Website Data', 'close_all_in_block_q': 'Close all tabs in this Block?',
 'close_all_tabs': 'Close All Tabs', 'close_tab': 'Close Tab', 'copy_link': 'Copy Link', 'dark': 'Dark',
 'deleting_block_explainer': 'Deleting a Block moves its tabs into another Block. Nothing is closed.', 'done': 'Done',
 'duplicate_tab': 'Duplicate Tab', 'edit_blocks': 'Edit Blocks', 'edit_blocks_ellipsis': 'Edit Blocks…', 'favorites': 'Favorites',
 'find_on_page': 'Find on Page', 'history': 'History', 'light': 'Light', 'maps': 'Maps', 'match_system': 'Match System',
 'n_tabs': '%lld tabs', 'name': 'Name', 'new_block': 'New Block', 'new_private_tab': 'New Private Tab', 'new_tab': 'New Tab',
 'no_bookmarks': 'No Bookmarks', 'no_history': 'No History', 'no_tabs_match': 'No open tabs match “%@”', 'open_in_new_tab': 'Open in New Tab',
 'page_shield': 'Page Shield', 'page_shield_off': 'Page Shield Off', 'personal': 'Personal', 'pin_tab': 'Pin Tab',
 'pinned_stay_open': 'Pinned tabs stay open.', 'privacy': 'Privacy',
 'private_explainer': "Pages you open here aren't saved to your history, and their cookies are deleted when you close your private tabs.",
 'private_label': 'Private', 'private_tab': 'Private Tab', 'remove_bookmark': 'Remove Bookmark', 'request_desktop_site': 'Request Desktop Site',
 'request_mobile_site': 'Request Mobile Site', 'search': 'Search', 'search_engine': 'Search Engine', 'search_or_enter_address': 'Search or enter address',
 'search_tabs': 'Search tabs', 'set_default_browser': 'Set Open Page as Default Browser', 'settings': 'Settings',
 'shield_blocking': 'Page Shield is blocking ads and trackers', 'shield_failed': "Page Shield couldn't load its rules.",
 'shield_getting_ready': 'Getting Page Shield ready…', 'shield_off_for_site': 'Turn Off Page Shield for This Site',
 'shield_on_for_site': 'Turn On Page Shield for This Site', 'shield_status_on': 'On: over 50,000 ad and tracker rules from EasyList and EasyPrivacy.',
 'show_original': 'Show Original', 'signs_you_out': 'This signs you out of websites.', 'sites_shield_off_count': 'Sites with Page Shield off (%lld)',
 'suggested': 'Suggested', 'tabs': 'Tabs', 'theme': 'Theme', 'today': 'Today', 'translate_notice': "The page's text is sent to Google Translate.",
 'translate_page': 'Translate Page', 'translate_pages_to': 'Translate Pages To', 'translate_to': 'Translate to', 'translation': 'Translation',
 'try_again': 'Try Again', 'unpin_all_tabs': 'Unpin All Tabs', 'unpin_tab': 'Unpin Tab', 'use_blocks': 'Use Blocks', 'version': 'Version',
 'weather': 'Weather', 'work': 'Work', 'yesterday': 'Yesterday',
}
# Android-only strings, translated here
EXTRA = {
 'back':        {'en':'Back','es':'Atrás','fr':'Retour','de':'Zurück','pt':'Voltar','it':'Indietro','ja':'戻る','zh-Hans':'后退','ko':'뒤로','ru':'Назад','ar':'رجوع'},
 'forward':     {'en':'Forward','es':'Adelante','fr':'Suivant','de':'Vorwärts','pt':'Avançar','it':'Avanti','ja':'進む','zh-Hans':'前进','ko':'앞으로','ru':'Вперёд','ar':'تقدم'},
 'share':       {'en':'Share','es':'Compartir','fr':'Partager','de':'Teilen','pt':'Compartilhar','it':'Condividi','ja':'共有','zh-Hans':'分享','ko':'공유','ru':'Поделиться','ar':'مشاركة'},
 'more':        {'en':'More','es':'Más','fr':'Plus','de':'Mehr','pt':'Mais','it':'Altro','ja':'その他','zh-Hans':'更多','ko':'더 보기','ru':'Ещё','ar':'المزيد'},
 'reload':      {'en':'Reload','es':'Recargar','fr':'Actualiser','de':'Neu laden','pt':'Recarregar','it':'Ricarica','ja':'再読み込み','zh-Hans':'重新加载','ko':'새로고침','ru':'Обновить','ar':'إعادة التحميل'},
 'stop':        {'en':'Stop','es':'Detener','fr':'Arrêter','de':'Stoppen','pt':'Parar','it':'Interrompi','ja':'中止','zh-Hans':'停止','ko':'중지','ru':'Остановить','ar':'إيقاف'},
 'next':        {'en':'Next','es':'Siguiente','fr':'Suivant','de':'Weiter','pt':'Próximo','it':'Successivo','ja':'次へ','zh-Hans':'下一个','ko':'다음','ru':'Далее','ar':'التالي'},
 'previous':    {'en':'Previous','es':'Anterior','fr':'Précédent','de':'Zurück','pt':'Anterior','it':'Precedente','ja':'前へ','zh-Hans':'上一个','ko':'이전','ru':'Назад','ar':'السابق'},
 'cant_download': {'en':"This file can't be downloaded.",'es':'No se puede descargar este archivo.','fr':'Impossible de télécharger ce fichier.','de':'Diese Datei kann nicht geladen werden.','pt':'Não é possível baixar este arquivo.','it':'Impossibile scaricare questo file.','ja':'このファイルはダウンロードできません。','zh-Hans':'无法下载此文件。','ko':'이 파일을 다운로드할 수 없습니다.','ru':'Не удаётся скачать этот файл.','ar':'لا يمكن تنزيل هذا الملف.'},
 'no_app_for_link': {'en':'No app can open this link.','es':'Ninguna app puede abrir este enlace.','fr':'Aucune app ne peut ouvrir ce lien.','de':'Keine App kann diesen Link öffnen.','pt':'Nenhum app pode abrir este link.','it':"Nessuna app può aprire questo link.",'ja':'このリンクを開けるアプリがありません。','zh-Hans':'没有应用可以打开此链接。','ko':'이 링크를 열 수 있는 앱이 없습니다.','ru':'Нет приложения, чтобы открыть эту ссылку.','ar':'لا يوجد تطبيق يمكنه فتح هذا الرابط.'},
 'downloading': {'en':'Downloading %1$s','es':'Descargando %1$s','fr':'Téléchargement de %1$s','de':'%1$s wird geladen','pt':'Baixando %1$s','it':'Download di %1$s','ja':'%1$s をダウンロード中','zh-Hans':'正在下载 %1$s','ko':'%1$s 다운로드 중','ru':'Загрузка %1$s','ar':'جارٍ تنزيل %1$s'},
 'open_in_private_tab': {'en':'Open in Private Tab','es':'Abrir en pestaña privada','fr':'Ouvrir dans un onglet privé','de':'In privatem Tab öffnen','pt':'Abrir em aba privada','it':'Apri in scheda privata','ja':'プライベートタブで開く','zh-Hans':'在私密标签页中打开','ko':'비공개 탭에서 열기','ru':'Открыть в приватной вкладке','ar':'فتح في علامة تبويب خاصة'},
 'move_to_block_named': {'en':'Move to %1$s','es':'Mover a %1$s','fr':'Déplacer vers %1$s','de':'Nach %1$s verschieben','pt':'Mover para %1$s','it':'Sposta in %1$s','ja':'%1$s に移動','zh-Hans':'移到 %1$s','ko':'%1$s(으)로 이동','ru':'Переместить в «%1$s»','ar':'نقل إلى %1$s'},
 'privacy_policy': {'en':'Privacy Policy','es':'Política de privacidad','fr':'Politique de confidentialité','de':'Datenschutzerklärung','pt':'Política de privacidade','it':'Informativa sulla privacy','ja':'プライバシーポリシー','zh-Hans':'隐私政策','ko':'개인정보 처리방침','ru':'Политика конфиденциальности','ar':'سياسة الخصوصية'},
 'bookmarks_hint': {'en':'Tap ⋮ → Add Bookmark on any page.','es':'Toca ⋮ → Añadir marcador en cualquier página.','fr':'Touchez ⋮ → Ajouter un signet sur n’importe quelle page.','de':'Tippe auf einer Seite auf ⋮ → Lesezeichen hinzufügen.','pt':'Toque em ⋮ → Adicionar favorito em qualquer página.','it':'Tocca ⋮ → Aggiungi segnalibro su qualsiasi pagina.','ja':'ページで ⋮ → ブックマークを追加 をタップします。','zh-Hans':'在任意页面轻点 ⋮ → 添加书签。','ko':'아무 페이지에서나 ⋮ → 북마크 추가를 탭하세요.','ru':'Нажмите ⋮ → Добавить закладку на любой странице.','ar':'اضغط ⋮ ← إضافة إشارة مرجعية في أي صفحة.'},
}

def fmt(s):
    return s.replace('%lld', '%1$d').replace('%@', '%1$s')

def esc(s):
    s = s.replace('\\', '\\\\').replace('&', '&amp;').replace('<', '&lt;').replace("'", "\\'").replace('"', '\\"')
    if s[:1] in '@?': s = '\\' + s
    return s

def tr(text, lang):
    e = XC.get(text, {}).get('localizations', {}).get(lang, {}).get('stringUnit', {})
    return e.get('value')

def write(folder, items):
    os.makedirs(os.path.join(RES, folder), exist_ok=True)
    lines = ['<?xml version="1.0" encoding="utf-8"?>', '<resources>']
    if folder == 'values': lines.append('    <string name="app_name" translatable="false">Open Page</string>')
    for k in sorted(items):
        lines.append(f'    <string name="{k}">{esc(fmt(items[k]))}</string>')
    lines.append('</resources>')
    open(os.path.join(RES, folder, 'strings.xml'), 'w').write('\n'.join(lines) + '\n')

base = dict(EN); base.update({k: v['en'] for k, v in EXTRA.items()})
write('values', base)
missing = {}
for lang, folder in LANGS.items():
    items = {}
    for k, en in EN.items():
        t = tr(en, lang)
        if t: items[k] = t
        else: missing.setdefault(lang, []).append(k)
    for k, v in EXTRA.items(): items[k] = v[lang]
    write('values-' + folder, items)
print('keys', len(base), 'missing', {k: len(v) for k, v in missing.items()}, missing.get('es'))
