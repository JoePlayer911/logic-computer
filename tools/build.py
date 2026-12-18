"""Build index.html and the 7 service pages from content/site.json.

Run from the repository root:  python -X utf8 tools/build.py
The HTML holds the Indonesian text, so the pages read fine without JavaScript.
js/site.js swaps the text to English or Chinese from the dictionary in each page.
"""
import json
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = json.loads((ROOT / 'content' / 'site.json').read_text(encoding='utf8'))
SERVICES = SITE['services']
STRINGS = dict(SITE['strings'])
CONTACT = SITE['contact']
BY_KEY = {s['key']: s for s in SERVICES}

THREE = '0.170.0'
IMPORTMAP = json.dumps({'imports': {
    'three': f'https://cdn.jsdelivr.net/npm/three@{THREE}/build/three.module.min.js',
    'three/addons/': f'https://cdn.jsdelivr.net/npm/three@{THREE}/examples/jsm/',
}})

# page titles live in the dictionary too, so the tab title follows the language
STRINGS['title.home'] = {'id': 'Logic Computer, servis laptop di Yogyakarta',
                         'en': 'Logic Computer, laptop repair in Yogyakarta',
                         'zh': 'Logic Computer，日惹笔记本维修'}
for s in SERVICES:
    k = s['key']
    STRINGS[f'title.{k}'] = {l: f"{s['name'][l]}, Logic Computer Yogyakarta" for l in ('id', 'en', 'zh')}
    for field in ('name', 'short', 'line', 'intro', 'body', 'listTitle'):
        STRINGS[f'svc.{k}.{field}'] = s[field]
    for i in range(len(s['list']['id'])):
        STRINGS[f'svc.{k}.list.{i}'] = {l: s['list'][l][i] for l in ('id', 'en', 'zh')}
for i in range(len(CONTACT['address']['id'])):
    STRINGS[f'addr.{i}'] = {l: CONTACT['address'][l][i] for l in ('id', 'en', 'zh')}


def t(key):
    """Indonesian text for the static HTML."""
    return escape(STRINGS[key]['id'])


def tag(name, key, attrs='', extra=''):
    return f'<{name} data-i18n="{key}"{attrs}>{t(key)}{extra}</{name}>'


def dictionary_script():
    data = json.dumps(STRINGS, ensure_ascii=False, separators=(',', ':'))
    data = data.replace('</', '<\\/')
    return f'<script type="application/json" id="i18n">{data}</script>'


def json_ld():
    addr = CONTACT['address']['id']
    data = {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        'name': 'Logic Computer',
        'telephone': '+62 851-0364-1188',
        'address': {
            '@type': 'PostalAddress',
            'streetAddress': 'Jl. Hayam Wuruk No. 29, Tegal Panggung',
            'addressLocality': 'Yogyakarta',
            'addressRegion': 'Daerah Istimewa Yogyakarta',
            'postalCode': '55212',
            'addressCountry': 'ID',
        },
        'hasMap': CONTACT['mapsLink'],
        'openingHoursSpecification': [
            {'@type': 'OpeningHoursSpecification',
             'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
             'opens': '08:00', 'closes': '20:00'},
            {'@type': 'OpeningHoursSpecification', 'dayOfWeek': 'Saturday', 'opens': '08:00', 'closes': '18:00'},
        ],
    }
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False) + '</script>'


def head(title_key, description, extra=''):
    return f'''<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title data-i18n="{title_key}">{t(title_key)}</title>
<meta name="description" content="{escape(description)}">
<meta property="og:title" content="{t(title_key)}">
<meta property="og:description" content="{escape(description)}">
<meta name="theme-color" content="#07080b">
<link rel="icon" href="favicon.ico">
<link rel="preload" href="assets/fonts/unbounded-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="css/site.css">
<script type="importmap">{IMPORTMAP}</script>
{extra}{dictionary_script()}
<script src="js/site.js" defer></script>
</head>
'''


def header(home_prefix):
    return f'''<a class="skip" href="#main" data-i18n="skip">{t('skip')}</a>
<header class="bar">
  <a class="bar__brand" href="{home_prefix or './'}">
    <img src="assets/logic-mark.svg" alt="" width="30" height="31">
    <span>Logic Computer</span>
  </a>
  <nav class="bar__nav">
    <a href="{home_prefix}#lcd" data-i18n="nav.services">{t('nav.services')}</a>
    <a href="{home_prefix}#kunjungi" data-i18n="nav.visit">{t('nav.visit')}</a>
    <a class="bar__call" href="tel:{CONTACT['phoneTel']}">{CONTACT['phoneDisplay']}</a>
  </nav>
  <label class="bar__lang">
    <span class="sr-only" data-i18n="lang.label">{t('lang.label')}</span>
    <select data-lang-select>
      <option value="id">Bahasa Indonesia</option>
      <option value="en">English</option>
      <option value="zh">中文</option>
    </select>
  </label>
</header>
'''


CALLOUTS = ['hinge', 'screws', 'battery', 'ram', 'ssd', 'cpu', 'fan', 'paste']


def stage(mode, service=None):
    callouts = '\n'.join(
        f'    <span class="callout" data-anchor="{a}" data-i18n="callout.{a}">{t("callout." + a)}</span>' for a in CALLOUTS)
    attrs = f' data-service="{service}"' if service else ''
    toggle = ''
    if mode == 'single':
        toggle = f'''
  <div class="stage__toggle" role="group" aria-label="{t('svc.view')}" data-i18n-attr="aria-label:svc.view">
    <button type="button" data-view="0" aria-pressed="true" data-i18n="svc.before">{t('svc.before')}</button>
    <button type="button" data-view="1" aria-pressed="false" data-i18n="svc.after">{t('svc.after')}</button>
  </div>
  <p class="stage__drag" data-i18n="stage.drag">{t('stage.drag')}</p>'''
    return f'''<div class="stage stage--{mode}" data-stage data-mode="{mode}"{attrs}>
  <canvas class="stage__canvas" aria-hidden="true"></canvas>
  <div class="stage__lens" aria-hidden="true" hidden></div>
  <div class="stage__wipe" aria-hidden="true" hidden></div>
  <div class="stage__callouts" aria-hidden="true">
{callouts}
  </div>
  <p class="stage__status" role="status" data-i18n="stage.loading">{t('stage.loading')}</p>{toggle}
</div>
'''


def hours_table():
    rows = [('1-5', 'hours.weekdays', 'hours.weekdaysTime'),
            ('6', 'hours.sat', 'hours.satTime'),
            ('0', 'hours.sun', 'hours.closed')]
    body = '\n'.join(
        f'      <tr data-days="{d}"><th scope="row" data-i18n="{a}">{t(a)}</th><td data-i18n="{b}">{t(b)}</td></tr>'
        for d, a, b in rows)
    return f'''<table class="hours">
      <caption class="sr-only" data-i18n="visit.hours">{t('visit.hours')}</caption>
{body}
    </table>'''


def address_block():
    lines = '<br>'.join(f'<span data-i18n="addr.{i}">{t(f"addr.{i}")}</span>' for i in range(len(CONTACT['address']['id'])))
    return f'<address>{lines}</address>'


def call_button(cls='btn btn--call'):
    return f'<a class="{cls}" href="tel:{CONTACT["phoneTel"]}" data-i18n="call">{t("call")}</a>'


def footer(home_prefix):
    return f'''<footer class="foot">
  <p>{address_block()}</p>
  <p><a href="tel:{CONTACT['phoneTel']}">{CONTACT['phoneDisplay']}</a></p>
  <p data-i18n="footer">{t('footer')}</p>
</footer>
</body>
</html>
'''


def chapter_service(num, s, extra=''):
    k = s['key']
    return f'''  <section class="chapter" id="{k}">
    <div class="beat" data-step="{'board' if k == 'mainboard' else k}">
      <div class="panel">
        <p class="panel__num">{num:02d}</p>
        <h2 data-i18n="svc.{k}.name">{t(f'svc.{k}.name')}</h2>
        <p data-i18n="svc.{k}.line">{t(f'svc.{k}.line')}</p>{extra}
        <p><a class="more" href="{s['slug']}.html" data-i18n="details">{t('details')}</a></p>
      </div>
    </div>
  </section>
'''


def keyboard_tester():
    return f'''
        <div class="tester" data-kb>
          <button type="button" class="btn btn--quiet" data-kb-start data-i18n="kb.start">{t('kb.start')}</button>
          <div class="tester__live" data-kb-live hidden>
            <p data-i18n="kb.help">{t('kb.help')}</p>
            <p class="tester__count" data-kb-count aria-live="polite"></p>
            <button type="button" class="btn btn--quiet" data-kb-stop data-i18n="kb.stop">{t('kb.stop')}</button>
          </div>
        </div>'''


def build_home():
    order = ['lcd', 'keyboard', 'hinge', 'ram', 'ssd', 'thermal', 'mainboard']
    desc = ('Servis laptop dan komputer di Jl. Hayam Wuruk 29, Yogyakarta: ganti layar, keyboard, dan engsel, '
            'tambah RAM dan SSD, servis mainboard, ganti thermal paste. Telepon 0851-0364-1188.')
    parts = [head('title.home', desc, json_ld() + '\n'), '<body class="page-home">\n', header(''), stage('story')]

    rail = '\n'.join(
        f'    <li><a href="#{k}" data-rail="{k}" data-i18n="svc.{k}.short">{t(f"svc.{k}.short")}</a></li>' for k in order)
    parts.append(f'''<nav class="rail" aria-label="{t('nav.services')}" data-i18n-attr="aria-label:nav.services">
  <ol>
{rail}
    <li><a href="#kunjungi" data-rail="kunjungi" data-i18n="nav.visit">{t('nav.visit')}</a></li>
  </ol>
</nav>
''')
    parts.append(f'''<main id="main">
  <section class="chapter chapter--hero" id="top">
    <div class="beat" data-step="hero">
      <div class="panel">
        <p class="panel__eyebrow" data-i18n="hero.eyebrow">{t('hero.eyebrow')}</p>
        <h1 data-i18n="hero.title">{t('hero.title')}</h1>
        <p class="panel__lead" data-i18n="hero.lead">{t('hero.lead')}</p>
        <p class="actions">{call_button()} <a class="btn btn--quiet" href="#kunjungi" data-i18n="hero.hours">{t('hero.hours')}</a></p>
        <p class="panel__hint" data-hint data-i18n="hint.pointer">{t('hint.pointer')}</p>
      </div>
    </div>
  </section>
''')
    num = 0
    for k in order:
        s = BY_KEY[k]
        num += 1
        if k == 'ram':
            parts.append(f'''  <section class="chapter" id="buka">
    <div class="beat" data-step="open">
      <div class="panel">
        <h2 data-i18n="open.title">{t('open.title')}</h2>
        <p data-i18n="open.text">{t('open.text')}</p>
      </div>
    </div>
  </section>
''')
        if k == 'keyboard':
            parts.append(chapter_service(num, s, keyboard_tester()))
        elif k == 'thermal':
            parts.append(f'''  <section class="chapter chapter--double" id="thermal">
    <div class="beat" data-step="thermal">
      <div class="panel">
        <p class="panel__num">{num:02d}</p>
        <h2 data-i18n="svc.thermal.name">{t('svc.thermal.name')}</h2>
        <p data-i18n="svc.thermal.line">{t('svc.thermal.line')}</p>
        <p class="panel__note" data-i18n="thermal.note">{t('thermal.note')}</p>
      </div>
    </div>
    <div class="beat" data-step="paste">
      <div class="panel">
        <p data-i18n="thermal.after">{t('thermal.after')}</p>
        <p><a class="more" href="{s['slug']}.html" data-i18n="details">{t('details')}</a></p>
      </div>
    </div>
  </section>
''')
        else:
            parts.append(chapter_service(num, s))

    parts.append(f'''  <section class="chapter chapter--visit" id="kunjungi">
    <div class="beat" data-step="visit">
      <div class="panel panel--wide">
        <h2 data-i18n="visit.title">{t('visit.title')}</h2>
        <p class="status" data-status></p>
        <div class="visit">
          <div>
            <h3 data-i18n="visit.address">{t('visit.address')}</h3>
            {address_block()}
            <p class="actions">{call_button()} <a class="btn btn--quiet" href="{CONTACT['mapsLink']}" rel="noopener" data-i18n="visit.maps">{t('visit.maps')}</a></p>
          </div>
          <div>
            <h3 data-i18n="visit.hours">{t('visit.hours')}</h3>
    {hours_table()}
          </div>
        </div>
        <iframe class="map" src="{CONTACT['mapsEmbed']}" title="{t('visit.mapTitle')}" data-i18n-attr="title:visit.mapTitle" loading="lazy" referrerpolicy="no-referrer-when-downgrade" width="600" height="360"></iframe>
      </div>
    </div>
  </section>
</main>
''')
    parts.append(footer(''))
    return ''.join(parts)


def build_service(s):
    k = s['key']
    items = '\n'.join(f'        <li data-i18n="svc.{k}.list.{i}">{t(f"svc.{k}.list.{i}")}</li>' for i in range(len(s['list']['id'])))
    photo = ''
    if k == 'thermal':
        photo = f'''
      <figure class="photo">
        <img src="assets/photos/thermal-paste.jpg" alt="{t('photo.paste')}" data-i18n-attr="alt:photo.paste" loading="lazy">
        <figcaption data-i18n="photo.paste">{t('photo.paste')}</figcaption>
      </figure>'''
    others = '\n'.join(
        f'      <li><a href="{o["slug"]}.html" data-i18n="svc.{o["key"]}.name">{t("svc." + o["key"] + ".name")}</a></li>'
        for o in SERVICES if o['key'] != k)
    anchor = 'board' if k == 'mainboard' else k
    desc = f"{s['line']['id']} Logic Computer, Jl. Hayam Wuruk 29, Yogyakarta. Telepon 0851-0364-1188."
    tester = keyboard_tester() if k == 'keyboard' else ''
    return ''.join([
        head(f'title.{k}', desc), f'<body class="page-service" data-service="{k}">\n', header('./'),
        f'''<main id="main" class="svc">
  <article class="svc__text">
    <p><a class="back" href="./#{k}" data-i18n="svc.back">{t('svc.back')}</a></p>
    <h1 data-i18n="svc.{k}.name">{t(f'svc.{k}.name')}</h1>
    <p class="panel__lead" data-i18n="svc.{k}.line">{t(f'svc.{k}.line')}</p>
    <p data-i18n="svc.{k}.intro">{t(f'svc.{k}.intro')}</p>
    <p data-i18n="svc.{k}.body">{t(f'svc.{k}.body')}</p>
    <h2 data-i18n="svc.{k}.listTitle">{t(f'svc.{k}.listTitle')}</h2>
    <ul>
{items}
    </ul>{photo}{tester}
    <div class="svc__visit">
      <p data-i18n="svc.bring">{t('svc.bring')}</p>
      <p class="status" data-status></p>
      <p class="actions">{call_button()} <a class="btn btn--quiet" href="./#kunjungi" data-i18n="hero.hours">{t('hero.hours')}</a></p>
    </div>
    <nav class="others" aria-label="{t('svc.other')}" data-i18n-attr="aria-label:svc.other">
      <h2 data-i18n="svc.other">{t('svc.other')}</h2>
      <ul>
{others}
      </ul>
    </nav>
  </article>
  {stage('single', anchor)}</main>
''',
        footer('./'),
    ])


def main():
    out = {'index.html': build_home()}
    for s in SERVICES:
        out[s['slug'] + '.html'] = build_service(s)
    for name, html in out.items():
        (ROOT / name).write_text(html, encoding='utf8', newline='\n')
        print(f'{name}: {len(html)} bytes')


if __name__ == '__main__':
    main()
