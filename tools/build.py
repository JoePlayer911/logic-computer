"""Build every page of the site from content/site.json.

Run from the repository root:  python -X utf8 tools/build.py

Each language gets its own static pages, so search engines can read all three:
  Indonesian (default) in the root folder, English in en/, Chinese in zh/.
The pages read fine without JavaScript. Also writes sitemap.xml.
"""
import hashlib
import json
from datetime import date
from html import escape
from urllib.parse import quote
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = json.loads((ROOT / 'content' / 'site.json').read_text(encoding='utf8'))
SERVICES = SITE['services']
STRINGS = SITE['strings']
CONTACT = SITE['contact']
BASE = CONTACT['baseUrl']
BY_KEY = {s['key']: s for s in SERVICES}

LANGS = ['id', 'en', 'zh']
DIRS = {'id': '', 'en': 'en/', 'zh': 'zh/'}
HTML_LANG = {'id': 'id', 'en': 'en', 'zh': 'zh-Hans'}
OG_LOCALE = {'id': 'id_ID', 'en': 'en_US', 'zh': 'zh_CN'}
LANG_NAMES = {'id': 'Bahasa Indonesia', 'en': 'English', 'zh': '中文'}
STORY = ['lcd', 'keyboard', 'hinge', 'ram', 'ssd', 'thermal', 'mainboard', 'mouse']
CALLOUTS = ['hinge', 'screws', 'battery', 'ram', 'ssd', 'cpu', 'fan', 'paste', 'switch']
# Steps of the home page whose text sits in a card at the part it is about. That is so on a wide screen
# while the 3D view runs (js/laptop.js and css/site.css, "text cards"); elsewhere the text stays in the
# page flow. Value: the string with the name of the part, shown as the first line of the card.
CARDS = {'lcd': 'callout.screen', 'keyboard': 'callout.keyboard', 'hinge': 'callout.hinge', 'ram': 'callout.ram',
         'ssd': 'callout.ssd', 'thermal': 'callout.cpu', 'paste': 'callout.paste', 'board': 'callout.board',
         'mouse': 'callout.switch', 'mousefix': 'callout.switch'}
# strings that js/site.js and js/laptop.js need at run time
RUNTIME = ['kb.count', 'status.open', 'status.closed', 'day.today', 'day.tomorrow', 'stage.error', 'lite.slow', 'lite.ready']
# strings that only the loading screen of the home page needs
RUNTIME_BOOT = ['boot.count', 'boot.done', 'boot.ready']

THREE = '0.170.0'
IMPORTMAP = json.dumps({'imports': {
    'three': f'https://cdn.jsdelivr.net/npm/three@{THREE}/build/three.module.min.js',
    'three/addons/': f'https://cdn.jsdelivr.net/npm/three@{THREE}/examples/jsm/',
}})



def asset_version():
    """A short mark that changes whenever the stylesheet or a script changes.

    Every page puts it behind the addresses of those files (css/site.css?v=...). A browser that still
    holds the old files then fetches the new ones together with the new page, so a new page never runs
    with an old stylesheet or an old script. Run the build again after a change to one of the files.
    """
    h = hashlib.sha1()
    for rel in ('css/site.css', 'js/site.js', 'js/laptop.js'):
        h.update((ROOT / rel).read_bytes().replace(b'\r\n', b'\n'))
    return h.hexdigest()[:8]


VERSION = asset_version()

L = 'id'   # language of the page being built
A = ''     # path from the page to the site root ('' or '../')


def raw(key):
    v = STRINGS[key]
    return v[L] if isinstance(v, dict) else v


def t(key):
    return escape(raw(key))


def svc(k, field):
    return escape(BY_KEY[k][field][L])


def page_path(lang, name):
    """Path of a page from the site root, as used in URLs."""
    return DIRS[lang] + ('' if name == 'index.html' else name)


def link(lang, name, hash_=''):
    """Relative link from the current page to a page in any language."""
    target = A + page_path(lang, name)
    return (target or './') + hash_


def home(hash_=''):
    return link(L, 'index.html', hash_)


def absolute(lang, name):
    return BASE + page_path(lang, name)


# ---------------- structured data (schema.org JSON-LD) ----------------
def ld(data):
    text = json.dumps(data, ensure_ascii=False).replace('</', '<\\/')
    return f'<script type="application/ld+json">{text}</script>\n'


def business():
    addr = CONTACT['address']
    return {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        '@id': BASE + '#business',
        'name': 'Logic Computer',
        'url': absolute(L, 'index.html'),
        'image': BASE + 'assets/og.png',
        'logo': BASE + 'assets/logic-mark.svg',
        'description': raw('hero.lead'),
        'telephone': '+62 851-0364-1188',
        'sameAs': [CONTACT['tiktok']],
        'contactPoint': {'@type': 'ContactPoint', 'telephone': '+62 851-0364-1188', 'contactType': 'customer service',
                         'url': 'https://wa.me/' + CONTACT['whatsapp']},
        'address': {
            '@type': 'PostalAddress',
            'streetAddress': 'Jl. Hayam Wuruk No. 29, Tegal Panggung, Danurejan',
            'addressLocality': 'Yogyakarta',
            'addressRegion': 'Daerah Istimewa Yogyakarta',
            'postalCode': '55212',
            'addressCountry': 'ID',
        },
        'geo': {'@type': 'GeoCoordinates', 'latitude': CONTACT['geo'][0], 'longitude': CONTACT['geo'][1]},
        'hasMap': CONTACT['mapsLink'],
        'areaServed': {'@type': 'City', 'name': 'Yogyakarta'},
        'openingHoursSpecification': [
            {'@type': 'OpeningHoursSpecification',
             'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], 'opens': '08:00', 'closes': '20:00'},
            {'@type': 'OpeningHoursSpecification', 'dayOfWeek': 'Saturday', 'opens': '08:00', 'closes': '18:00'},
        ],
        'hasOfferCatalog': {
            '@type': 'OfferCatalog',
            'name': raw('nav.services'),
            'itemListElement': [
                {'@type': 'Offer', 'itemOffered': {
                    '@type': 'Service', 'name': s['name'][L], 'description': s['line'][L],
                    'url': absolute(L, s['slug'] + '.html')}}
                for s in SERVICES],
        },
    }


def faq_ld():
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        'inLanguage': HTML_LANG[L],
        'mainEntity': [
            {'@type': 'Question', 'name': raw(f'faq.q{i}'),
             'acceptedAnswer': {'@type': 'Answer', 'text': raw(f'faq.a{i}')}}
            for i in range(1, 5)],
    }


def service_ld(s):
    return [
        {
            '@context': 'https://schema.org',
            '@type': 'Service',
            'name': s['name'][L],
            'serviceType': s['name']['en'],
            'description': s['line'][L] + ' ' + s['intro'][L],
            'url': absolute(L, s['slug'] + '.html'),
            'inLanguage': HTML_LANG[L],
            'areaServed': {'@type': 'City', 'name': 'Yogyakarta'},
            'provider': {'@id': BASE + '#business', '@type': 'LocalBusiness', 'name': 'Logic Computer',
                         'telephone': '+62 851-0364-1188', 'url': absolute(L, 'index.html')},
        },
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            'itemListElement': [
                {'@type': 'ListItem', 'position': 1, 'name': 'Logic Computer', 'item': absolute(L, 'index.html')},
                {'@type': 'ListItem', 'position': 2, 'name': s['name'][L], 'item': absolute(L, s['slug'] + '.html')},
            ],
        },
    ]


# ---------------- page parts ----------------
# Speculation rules: the browser fetches a page of this site when the pointer rests on its link,
# so the page opens faster. Browsers without the feature skip this block.
SPECULATION = json.dumps({'prefetch': [{
    'where': {'and': [{'href_matches': '/*'}, {'not': {'selector_matches': '[href^="#"]'}}]},
    'eagerness': 'moderate'}]}, separators=(',', ':'))


def intro_script():
    """Runs before the first paint of the home page and decides whether the loading screen shows.

    The loading screen shows on a fresh visit. It does not show on a slow connection (there the light
    version comes at once), for a link to one chapter (#...), for a visitor who comes from another
    page of this site, or for search engine robots. Adding ?intro to the address always shows it.
    """
    return ("(function(d){var c='js';try{var n=navigator.connection,"
            "s=n&&(n.saveData||/(^|-)2g$/.test(n.effectiveType||'')),"
            "f=/[?&]intro\\b/.test(location.search),"
            "b=/bot|crawl|spider|slurp|lighthouse|headless/i.test(navigator.userAgent);"
            "if(f||(!s&&!b&&!location.hash&&document.referrer.indexOf(" + json.dumps(BASE) + ")!==0))c+=' intro'}"
            "catch(e){}d.className=c})(document.documentElement);")


def head(name, title, description, structured, intro=False):
    alternates = '\n'.join(
        f'<link rel="alternate" hreflang="{HTML_LANG[x]}" href="{absolute(x, name)}">' for x in LANGS)
    runtime = {k: raw(k) for k in RUNTIME + (RUNTIME_BOOT if intro else [])}
    runtime['days'] = STRINGS['days'][L]
    runtime_json = json.dumps(runtime, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    first_script = intro_script() if intro else "document.documentElement.className = 'js';"
    return f'''<!DOCTYPE html>
<html lang="{HTML_LANG[L]}" data-lang="{L}" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>{first_script}</script>
<title>{escape(title)}</title>
<meta name="description" content="{escape(description)}">
<link rel="canonical" href="{absolute(L, name)}">
{alternates}
<link rel="alternate" hreflang="x-default" href="{absolute('id', name)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Logic Computer">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(description)}">
<meta property="og:url" content="{absolute(L, name)}">
<meta property="og:image" content="{BASE}assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="{OG_LOCALE[L]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#07080b">
<link rel="icon" href="{A}favicon.ico">
<link rel="preload" href="{A}assets/fonts/unbounded-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{A}css/site.css?v={VERSION}">
<script type="importmap">{IMPORTMAP}</script>
<script type="speculationrules">{SPECULATION}</script>
{structured}<script type="application/json" id="i18n">{runtime_json}</script>
<script src="{A}js/site.js?v={VERSION}" defer></script>
</head>
'''


def header(name):
    options = '\n'.join(
        f'      <option value="{link(x, name)}"{" selected" if x == L else ""} lang="{HTML_LANG[x]}">{LANG_NAMES[x]}</option>'
        for x in LANGS)
    return f'''<a class="skip" href="#main">{t('skip')}</a>
<header class="bar">
  <a class="bar__brand" href="{home()}">
    <img src="{A}assets/logic-mark.svg" alt="" width="30" height="31">
    <span>Logic Computer</span>
  </a>
  <nav class="bar__nav" aria-label="{t('nav.services')}">
    <a href="{home('#lcd')}">{t('nav.services')}</a>
    <a href="{home('#kunjungi')}">{t('nav.visit')}</a>
    <a class="bar__call" href="tel:{CONTACT['phoneTel']}">{CONTACT['phoneDisplay']}</a>
  </nav>
  <label class="bar__lang">
    <span class="sr-only">{t('lang.label')}</span>
    <select data-lang-select>
{options}
    </select>
  </label>
</header>
'''


def lite_bar():
    return f'''<div class="litebar" data-litebar hidden>
  <p data-litebar-text></p>
  <button type="button" class="btn btn--call" data-lite-full hidden>{t('lite.switch')}</button>
  <button type="button" class="btn btn--quiet" data-lite-stay hidden>{t('lite.stay')}</button>
</div>
'''


def stage(mode, service=None):
    callouts = '\n'.join(f'    <span class="callout" data-anchor="{a}">{t("callout." + a)}</span>' for a in CALLOUTS)
    attrs = f' data-service="{service}"' if service else ''
    extra = ''
    if mode == 'single':
        extra = f'''
  <div class="stage__toggle" role="group" aria-label="{t('svc.view')}">
    <button type="button" data-view="0" aria-pressed="true">{t('svc.before')}</button>
    <button type="button" data-view="1" aria-pressed="false">{t('svc.after')}</button>
  </div>
  <p class="stage__drag">{t('stage.drag')}</p>'''
    return f'''<div class="stage stage--{mode}" data-stage data-mode="{mode}"{attrs}>
  <canvas class="stage__canvas" aria-hidden="true"></canvas>
  <div class="stage__lens" aria-hidden="true" hidden></div>
  <div class="stage__wipe" aria-hidden="true" hidden></div>
  <div class="stage__callouts" aria-hidden="true">
{callouts}
  </div>
  <p class="stage__status" role="status">{t('stage.loading')}</p>{extra}
</div>
'''


def address_block():
    return '<address>' + '<br>'.join(escape(x) for x in CONTACT['address'][L]) + '</address>'


def call_button():
    return f'<a class="btn btn--quiet" href="tel:{CONTACT["phoneTel"]}">{t("call")}</a>'


def wa_url():
    return f'https://wa.me/{CONTACT["whatsapp"]}?text={quote(raw("wa.text"))}'


def contact_buttons():
    """WhatsApp first (the main channel in Indonesia), then a normal phone call."""
    return f'<a class="btn btn--call" href="{escape(wa_url())}" rel="noopener">{t("wa")}</a> {call_button()}'


# ---------------- loading screen (home page) ----------------
# A laptop cover seen from above, on the blue repair mat. The drawing is 640 x 420 units.
# The visitor tightens the 8 screws while the 3D view loads (see "loading screen" in js/site.js).
SCREWS = [(84, 74), (320, 66), (556, 74), (80, 210), (560, 210), (84, 346), (320, 354), (556, 346)]


def _slots(x0, n):
    return ''.join(f'<rect x="{x0 + i * 11}" y="120" width="5" height="26" rx="2.5"/>' for i in range(n))


def _dots(x0, y0, cols, rows):
    return ''.join(f'<circle cx="{x0 + col * 8}" cy="{y0 + row * 8}" r="1.9"/>' for row in range(rows) for col in range(cols))


def _grid():
    return (''.join(f'<path d="M{x} 0V420"/>' for x in range(40, 640, 40))
            + ''.join(f'<path d="M0 {y}H640"/>' for y in range(30, 420, 40)))


def _grooves():
    return ''.join(f'<path d="M50 14v15" transform="rotate({i * 60} 50 50)"/>' for i in range(6))


BOOT_MAT = ('<rect width="640" height="420" rx="20" fill="#1c3373"/>'
            f'<g stroke="#fff" stroke-opacity=".07">{_grid()}</g>'
            '<rect x="1" y="1" width="638" height="418" rx="19" fill="none" stroke="#6f8ae0" stroke-opacity=".45" stroke-width="2"/>'
            '<rect class="boot__shade" x="52" y="46" width="552" height="352" rx="28" fill="#050916"/>')
BOOT_COVER = ('<rect x="44" y="34" width="552" height="352" rx="26" fill="#171a21" stroke="#3d4352" stroke-width="2"/>'
              '<rect x="53" y="43" width="534" height="334" rx="19" fill="none" stroke="#fff" stroke-opacity=".05" stroke-width="1.5"/>'
              '<rect x="150" y="97" width="340" height="9" rx="4.5" fill="#0b0d12"/>'
              f'<g fill="#090b0f">{_slots(134, 14)}{_slots(352, 14)}</g>'
              '<rect x="236" y="174" width="168" height="112" rx="10" fill="#1c2029" stroke="#2e3340" stroke-width="1.5"/>'
              '<path d="M306 286h28" stroke="#0b0d12" stroke-width="5" stroke-linecap="round"/>'
              '<g stroke="#363c4a" stroke-width="3" stroke-linecap="round"><path d="M258 204h72"/><path d="M258 218h124"/><path d="M258 232h96"/></g>'
              '<rect x="258" y="248" width="22" height="22" rx="4" fill="#3559c9"/><rect x="286" y="248" width="22" height="22" rx="4" fill="#f48c1b"/>'
              f'<g fill="#090b0f">{_dots(120, 252, 9, 5)}{_dots(456, 252, 9, 5)}</g>'
              '<rect x="110" y="316" width="104" height="10" rx="5" fill="#0b0d12"/><rect x="426" y="316" width="104" height="10" rx="5" fill="#0b0d12"/>')
# the hole of one screw with its orange "still loose" ring, and the screw head; each drawing is 100 x 100 units
BOOT_SEAT = ('<circle class="screw__ring" cx="50" cy="50" r="28" fill="none" stroke="#f48c1b" stroke-width="2.6" stroke-dasharray="5.2 5.2"/>'
             '<circle cx="50" cy="50" r="22" fill="#06070a"/><circle cx="50" cy="50" r="22" fill="none" stroke="#2e3340" stroke-width="2"/>'
             '<circle cx="47" cy="55" r="19" opacity=".5"/>')
BOOT_HEAD = ('<circle cx="50" cy="50" r="19" fill="#c5cbd8"/><circle cx="50" cy="50" r="19" fill="none" stroke="#687083" stroke-width="2.6"/>'
             '<circle cx="50" cy="50" r="13.5" fill="none" stroke="#eef1f6" stroke-width="1.4" opacity=".75"/>'
             '<path d="M50 38.5v23M38.5 50h23" stroke="#272c37" stroke-width="5.6" stroke-linecap="round"/>')
# the handle of a screwdriver, seen from above
BOOT_DRIVER = ('<circle cx="50" cy="50" r="38" fill="#f48c1b"/><circle cx="50" cy="50" r="38" fill="none" stroke="#b9630c" stroke-width="3"/>'
               f'<g stroke="#b9630c" stroke-width="7" stroke-linecap="round">{_grooves()}</g>'
               '<circle cx="50" cy="50" r="15" fill="#ffd08a"/><circle cx="50" cy="50" r="15" fill="none" stroke="#b9630c" stroke-width="2"/>'
               '<circle cx="50" cy="42" r="3.4" fill="#3559c9"/>')


def boot():
    screws = '\n'.join(
        f'''        <button type="button" class="screw" data-screw aria-pressed="false" aria-label="{escape(raw('boot.screw').replace('{n}', str(i)))}" style="--x:{x / 6.4:.2f}%;--y:{y / 4.2:.2f}%">
          <svg viewBox="0 0 100 100" aria-hidden="true">{BOOT_SEAT}</svg>
          <svg class="screw__head" viewBox="0 0 100 100" aria-hidden="true">{BOOT_HEAD}</svg>
        </button>''' for i, (x, y) in enumerate(SCREWS, 1))
    return f'''<div class="boot" data-boot data-nosnippet role="dialog" aria-modal="true" aria-label="{t('boot.label')}" tabindex="-1">
  <div class="boot__inner">
    <p class="boot__brand"><img src="{A}assets/logic-mark.svg" alt="" width="30" height="31"><span>Logic Computer</span></p>
    <p class="boot__title">{t('boot.title')}</p>
    <div class="boot__bench">
      <svg class="boot__mat" viewBox="0 0 640 420" aria-hidden="true">{BOOT_MAT}</svg>
      <div class="boot__lid">
        <svg class="boot__cover" viewBox="0 0 640 420" aria-hidden="true">{BOOT_COVER}</svg>
        <span class="boot__shine" aria-hidden="true"></span>
{screws}
        <span class="boot__driver" data-boot-driver aria-hidden="true"><svg viewBox="0 0 100 100">{BOOT_DRIVER}</svg></span>
      </div>
    </div>
    <p class="boot__count" data-boot-count aria-live="polite"></p>
    <p class="boot__status"><span data-boot-status>{t('stage.loading')}</span><span class="boot__bar" aria-hidden="true"></span></p>
    <p class="boot__actions">
      <button type="button" class="btn btn--quiet" data-boot-again hidden>{t('boot.again')}</button>
      <button type="button" class="btn btn--quiet" data-boot-skip>{t('boot.skip')}</button>
    </p>
  </div>
</div>
'''


# ---------------- TikTok videos ----------------
MONTHS = {
    'id': ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
    'en': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}


def long_date(iso):
    y, m, d = (int(x) for x in iso.split('-'))
    return f'{y}年{m}月{d}日' if L == 'zh' else f'{d} {MONTHS[L][m - 1]} {y}'


def views_text(n):
    """A view count in short form, rounded down: 300600 -> 300,6 rb (id), 300.6K (en), 30万 (zh)."""
    def short(unit):
        whole, tenth = divmod(n // (unit // 10), 10)
        return f'{whole}.{tenth}' if tenth else str(whole)
    if L == 'zh':
        return short(10000) + '万' if n >= 10000 else str(n)
    if n < 1000:
        return str(n)
    big = n >= 1_000_000
    text = short(1_000_000 if big else 1000)
    if L == 'id':
        return text.replace('.', ',') + (' jt' if big else ' rb')
    return text + ('M' if big else 'K')


def _icon(d, cls=''):
    return (f'<svg{cls} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="{d}" fill="none" '
            'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>')


VIEWS_ICON = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>'
ICON_PREV = _icon('M14.5 5.5 8 12l6.5 6.5')
ICON_NEXT = _icon('M9.5 5.5 16 12l-6.5 6.5')
ICON_STOP = _icon('M9 6v12M15 6v12', ' class="i-stop"')
ICON_GO = _icon('M8.5 6v12l9.5-6z', ' class="i-go"')


def tiktok_section():
    url = CONTACT['tiktok']
    data = SITE['tiktok']
    # One card per video, most watched first (content/site.json "tiktok"; the pictures are in assets/tiktok/).
    # The number after "#" is the place of the video in that order; the strip has no end, so the number shows where the list starts.
    # Without JavaScript the list scrolls sideways and a card opens the video on TikTok.
    # js/site.js turns the list into a strip without an end and plays a video in a dialog on the page.
    cards = '\n'.join(f'''        <li class="reel__item">
          <a class="clip" href="{url}/video/{v['id']}" rel="noopener" data-clip="{v['id']}" draggable="false">
            <img src="{A}assets/tiktok/{v['id']}.webp" alt="" width="432" height="768" loading="lazy" decoding="async" draggable="false">
            <span class="clip__text">
              <span class="clip__title" lang="id">{escape(v['title'])}</span>
              <span class="clip__meta">
                <span class="clip__views">{VIEWS_ICON}{views_text(v['views'])}<span class="sr-only"> {t('tiktok.views')}</span></span>
                <span class="clip__rank" aria-hidden="true">#{n}</span>
              </span>
            </span>
          </a>
        </li>''' for n, v in enumerate(data['videos'], 1))
    return f'''  <section class="social" id="tiktok">
    <h2>{t('tiktok.title')}</h2>
    <p class="social__lead">{t('tiktok.lead').replace('{n}', str(len(data['videos'])))}</p>
    <div class="reel" data-reel>
      <ul class="reel__track" data-reel-track aria-label="{t('tiktok.list')}">
{cards}
      </ul>
      <div class="reel__nav" data-reel-nav hidden>
        <button type="button" class="reel__btn" data-reel-prev aria-label="{t('tiktok.prev')}">{ICON_PREV}</button>
        <button type="button" class="reel__btn" data-reel-stop aria-pressed="false" aria-label="{t('tiktok.stop')}">{ICON_STOP}{ICON_GO}</button>
        <button type="button" class="reel__btn" data-reel-next aria-label="{t('tiktok.next')}">{ICON_NEXT}</button>
      </div>
    </div>
    <p class="social__note">{t('tiktok.asof').replace('{date}', long_date(data['asOf']))}</p>
    <p><a class="btn btn--quiet" href="{url}" rel="noopener">{t('tiktok.link')}</a></p>
    <dialog class="player" data-player aria-labelledby="player-title" data-frame-title="{t('tiktok.player')}">
      <div class="player__inner">
        <div class="player__box" data-player-box></div>
        <p class="player__title" id="player-title" data-player-title lang="id"></p>
        <p class="player__actions">
          <a class="btn btn--quiet" data-player-link href="{url}" rel="noopener" target="_blank">{t('tiktok.open')}</a>
          <button type="button" class="btn btn--call" data-player-close>{t('tiktok.close')}</button>
        </p>
      </div>
    </dialog>
  </section>
'''


def hours_table():
    rows = [('1-5', 'hours.weekdays', 'hours.weekdaysTime'), ('6', 'hours.sat', 'hours.satTime'), ('0', 'hours.sun', 'hours.closed')]
    body = '\n'.join(f'      <tr data-days="{d}"><th scope="row">{t(a)}</th><td>{t(b)}</td></tr>' for d, a, b in rows)
    return f'''<table class="hours">
      <caption class="sr-only">{t('visit.hours')}</caption>
{body}
    </table>'''


def footer():
    return f'''<footer class="foot">
  <p>{address_block()}</p>
  <p><a href="tel:{CONTACT['phoneTel']}">{CONTACT['phoneDisplay']}</a></p>
  <p><a href="{escape(wa_url())}" rel="noopener">WhatsApp</a></p>
  <p><a href="{CONTACT['tiktok']}" rel="noopener">TikTok @{CONTACT['tiktokHandle']}</a></p>
  <p>{t('footer')}</p>
</footer>
{lite_bar()}</body>
</html>
'''


def keyboard_tester():
    return f'''
        <div class="tester" data-kb>
          <button type="button" class="btn btn--quiet" data-kb-start>{t('kb.start')}</button>
          <div class="tester__live" data-kb-live hidden>
            <p>{t('kb.help')}</p>
            <p class="tester__count" data-kb-count aria-live="polite"></p>
            <button type="button" class="btn btn--quiet" data-kb-stop>{t('kb.stop')}</button>
          </div>
        </div>'''


def more(k, card_only=False):
    """Link to the page of a service. card_only: the link shows only where the text is a card."""
    cls = ' class="only-card"' if card_only else ''
    return f'<p{cls}><a class="more" href="{link(L, BY_KEY[k]["slug"] + ".html")}">{t("details")}</a></p>'


def beat(step, inner):
    card = CARDS.get(step)
    attr = ' data-card' if card else ''
    # the name of the part: the first line of the card. A screen reader gets the heading of the step instead.
    part = f'        <p class="panel__part" aria-hidden="true">{t(card)}</p>\n' if card else ''
    return f'''    <div class="beat" data-step="{step}"{attr}>
      <div class="panel">
{part}{inner}
      </div>
    </div>
'''


def chapter(num, k):
    s = BY_KEY[k]
    # the sentence of the home page: "card" where a service has one, else its "line"
    sentence = escape(s.get('card', s['line'])[L])
    head_ = f'''        <p class="panel__num">{num:02d}</p>
        <h2>{svc(k, 'name')}</h2>
        <p>{sentence}</p>'''
    # A chapter with two steps has its link in the second step. As cards the two steps show one at a
    # time, so the first card gets the link too (only-card).
    first_link = chr(10) + '        ' + more(k, card_only=True)
    if k == 'thermal':
        return f'''  <section class="chapter chapter--double" id="thermal">
{beat('thermal', head_ + chr(10) + f'        <p class="panel__note">{t("thermal.note")}</p>' + first_link)}{beat('paste', f'        <p>{t("thermal.after")}</p>' + chr(10) + '        ' + more(k))}  </section>
'''
    if k == 'mouse':
        return f'''  <section class="chapter chapter--double" id="mouse">
{beat('mouse', head_ + first_link)}{beat('mousefix', f'        <p>{t("mouse.after")}</p>' + chr(10) + '        ' + more(k))}  </section>
'''
    step = 'board' if k == 'mainboard' else k
    extra = keyboard_tester() if k == 'keyboard' else ''
    return f'''  <section class="chapter" id="{k}">
{beat(step, head_ + extra + chr(10) + '        ' + more(k))}  </section>
'''


def faq_section():
    items = '\n'.join(f'''    <div class="faq__item">
      <h3>{t(f'faq.q{i}')}</h3>
      <p>{t(f'faq.a{i}')}</p>
    </div>''' for i in range(1, 5))
    return f'''  <section class="faq" id="faq">
    <h2>{t('faq.title')}</h2>
{items}
  </section>
'''


def build_home():
    name = 'index.html'
    parts = [head(name, raw('title.home'), raw('desc.home'), ld(business()) + ld(faq_ld()), intro=True),
             '<body class="page-home">\n', boot(), header(name), stage('story')]
    rail = '\n'.join(f'    <li><a href="#{k}" data-rail="{k}">{svc(k, "short")}</a></li>' for k in STORY)
    parts.append(f'''<nav class="rail" aria-label="{t('nav.services')}">
  <ol>
{rail}
    <li><a href="#kunjungi" data-rail="kunjungi">{t('nav.visit')}</a></li>
  </ol>
</nav>
<main id="main">
  <section class="chapter chapter--hero" id="top">
    <div class="beat" data-step="hero">
      <div class="panel">
        <p class="panel__eyebrow">{t('hero.eyebrow')}</p>
        <h1>{t('hero.title.pre')}<a class="hero__link" href="#kunjungi">{t('hero.title.link')}</a>{t('hero.title.post')}</h1>
        <p class="panel__lead">{t('hero.lead')}</p>
        <p class="actions">{contact_buttons()} <a class="btn btn--quiet" href="#kunjungi">{t('hero.hours')}</a></p>
        <p class="panel__hint" data-hint data-touch="{t('hint.touch')}">{t('hint.pointer')}</p>
      </div>
    </div>
    <a class="scroll-cue" href="#lcd">
      <span>{t('scroll.cue')}</span>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 16.5 4.5 9l1.4-1.4 6.1 6.1 6.1-6.1L19.5 9z" fill="currentColor"/></svg>
    </a>
  </section>
''')
    for num, k in enumerate(STORY, 1):
        if k == 'ram':
            parts.append(f'''  <section class="chapter" id="buka">
{beat('open', f'        <h2>{t("open.title")}</h2>' + chr(10) + f'        <p>{t("open.text")}</p>')}  </section>
''')
        parts.append(chapter(num, k))
    parts.append(f'''  <section class="chapter chapter--visit" id="kunjungi">
    <div class="beat" data-step="visit">
      <div class="panel panel--wide">
        <h2>{t('visit.title')}</h2>
        <p class="status" data-status></p>
        <div class="visit">
          <div>
            <h3>{t('visit.address')}</h3>
            {address_block()}
            <p class="actions">{contact_buttons()} <a class="btn btn--quiet" href="{CONTACT['mapsLink']}" rel="noopener">{t('visit.maps')}</a></p>
          </div>
          <div>
            <h3>{t('visit.hours')}</h3>
    {hours_table()}
          </div>
        </div>
        <iframe class="map" src="{CONTACT['mapsEmbed']}" title="{t('visit.mapTitle')}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" width="600" height="360"></iframe>
      </div>
    </div>
  </section>
{tiktok_section()}{faq_section()}</main>
''')
    parts.append(footer())
    return ''.join(parts)


def build_service(s):
    k = s['key']
    name = s['slug'] + '.html'
    items = '\n'.join(f'        <li>{escape(x)}</li>' for x in s['list'][L])
    photo = ''
    if k == 'thermal':
        photo = f'''
      <figure class="photo">
        <img src="{A}assets/photos/thermal-paste.jpg" alt="{t('photo.paste')}" width="1600" height="1201" loading="lazy">
        <figcaption>{t('photo.paste')}</figcaption>
      </figure>'''
    others = '\n'.join(f'        <li><a href="{link(L, o["slug"] + ".html")}">{escape(o["name"][L])}</a></li>'
                       for o in SERVICES if o['key'] != k)
    anchor = 'board' if k == 'mainboard' else k
    title = f"{s['name'][L]}, Logic Computer Yogyakarta"
    desc = s['line'][L] + ' ' + raw('desc.service')
    tester = keyboard_tester() if k == 'keyboard' else ''
    structured = ''.join(ld(x) for x in service_ld(s))
    return ''.join([
        head(name, title, desc, structured), f'<body class="page-service" data-service="{k}">\n', header(name),
        f'''<main id="main" class="svc">
  <article class="svc__text">
    <nav aria-label="breadcrumb"><p><a class="back" href="{home('#' + k)}">{t('svc.back')}</a></p></nav>
    <h1>{svc(k, 'name')}</h1>
    <p class="panel__lead">{svc(k, 'line')}</p>
    <p>{svc(k, 'intro')}</p>
    <p>{svc(k, 'body')}</p>
    <h2>{svc(k, 'listTitle')}</h2>
    <ul>
{items}
    </ul>{photo}{tester}
    <div class="svc__visit">
      <p>{t('svc.bring')}</p>
      <p class="status" data-status></p>
      <p class="actions">{contact_buttons()} <a class="btn btn--quiet" href="{home('#kunjungi')}">{t('hero.hours')}</a></p>
    </div>
    <nav class="others" aria-label="{t('svc.other')}">
      <h2>{t('svc.other')}</h2>
      <ul>
{others}
      </ul>
    </nav>
  </article>
  {stage('single', anchor)}</main>
''',
        footer(),
    ])


def sitemap(names):
    today = date.today().isoformat()
    urls = []
    for name in names:
        alts = ''.join(f'\n    <xhtml:link rel="alternate" hreflang="{HTML_LANG[x]}" href="{absolute(x, name)}"/>' for x in LANGS)
        for x in LANGS:
            urls.append(f'''  <url>
    <loc>{absolute(x, name)}</loc>
    <lastmod>{today}</lastmod>{alts}
  </url>''')
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
            + '\n'.join(urls) + '\n</urlset>\n')


def main():
    global L, A
    names = ['index.html'] + [s['slug'] + '.html' for s in SERVICES]
    for lang in LANGS:
        L, A = lang, ('' if lang == 'id' else '../')
        folder = ROOT / DIRS[lang]
        folder.mkdir(exist_ok=True)
        pages = {'index.html': build_home()}
        for s in SERVICES:
            pages[s['slug'] + '.html'] = build_service(s)
        for name, html in pages.items():
            (folder / name).write_text(html, encoding='utf8', newline='\n')
        print(f'{lang}: {len(pages)} pages')
    (ROOT / 'sitemap.xml').write_text(sitemap(names), encoding='utf8', newline='\n')
    print('sitemap.xml:', len(names) * len(LANGS), 'urls')


if __name__ == '__main__':
    main()
