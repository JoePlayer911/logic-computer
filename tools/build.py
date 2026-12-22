"""Build every page of the site from content/site.json.

Run from the repository root:  python -X utf8 tools/build.py

Each language gets its own static pages, so search engines can read all three:
  Indonesian (default) in the root folder, English in en/, Chinese in zh/.
The pages read fine without JavaScript. Also writes sitemap.xml.
"""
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
# strings that js/site.js and js/laptop.js need at run time
RUNTIME = ['kb.count', 'status.open', 'status.closed', 'day.today', 'day.tomorrow', 'stage.error', 'lite.slow', 'lite.ready']

THREE = '0.170.0'
IMPORTMAP = json.dumps({'imports': {
    'three': f'https://cdn.jsdelivr.net/npm/three@{THREE}/build/three.module.min.js',
    'three/addons/': f'https://cdn.jsdelivr.net/npm/three@{THREE}/examples/jsm/',
}})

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


def head(name, title, description, structured):
    alternates = '\n'.join(
        f'<link rel="alternate" hreflang="{HTML_LANG[x]}" href="{absolute(x, name)}">' for x in LANGS)
    runtime = {k: raw(k) for k in RUNTIME}
    runtime['days'] = STRINGS['days'][L]
    runtime_json = json.dumps(runtime, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    return f'''<!DOCTYPE html>
<html lang="{HTML_LANG[L]}" data-lang="{L}" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>document.documentElement.className = 'js';</script>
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
<link rel="stylesheet" href="{A}css/site.css">
<script type="importmap">{IMPORTMAP}</script>
<script type="speculationrules">{SPECULATION}</script>
{structured}<script type="application/json" id="i18n">{runtime_json}</script>
<script src="{A}js/site.js" defer></script>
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


def tiktok_section():
    url, handle = CONTACT['tiktok'], CONTACT['tiktokHandle']
    # TikTok's own creator embed. js/site.js loads TikTok's script only when this part is
    # close to the screen and the full version is shown; without it the link still works.
    return f'''  <section class="social" id="tiktok">
    <h2>{t('tiktok.title')}</h2>
    <blockquote class="tiktok-embed" cite="{url}" data-unique-id="{handle}" data-embed-type="creator" style="max-width: 780px; min-width: 288px;">
      <section><a href="{url}?refer=creator_embed" rel="noopener">@{handle}</a></section>
    </blockquote>
    <p><a class="btn btn--quiet" href="{url}" rel="noopener">{t('tiktok.link')}</a></p>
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


def more(k):
    return f'<p><a class="more" href="{link(L, BY_KEY[k]["slug"] + ".html")}">{t("details")}</a></p>'


def beat(step, inner):
    return f'''    <div class="beat" data-step="{step}">
      <div class="panel">
{inner}
      </div>
    </div>
'''


def chapter(num, k):
    head_ = f'''        <p class="panel__num">{num:02d}</p>
        <h2>{svc(k, 'name')}</h2>
        <p>{svc(k, 'line')}</p>'''
    if k == 'thermal':
        return f'''  <section class="chapter chapter--double" id="thermal">
{beat('thermal', head_ + chr(10) + f'        <p class="panel__note">{t("thermal.note")}</p>')}{beat('paste', f'        <p>{t("thermal.after")}</p>' + chr(10) + '        ' + more(k))}  </section>
'''
    if k == 'mouse':
        return f'''  <section class="chapter chapter--double" id="mouse">
{beat('mouse', head_)}{beat('mousefix', f'        <p>{t("mouse.after")}</p>' + chr(10) + '        ' + more(k))}  </section>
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
    parts = [head(name, raw('title.home'), raw('desc.home'), ld(business()) + ld(faq_ld())),
             '<body class="page-home">\n', header(name), stage('story')]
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
