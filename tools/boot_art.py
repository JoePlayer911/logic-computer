"""The drawings of the loading screen (home page): a laptop base on the repair mat, seen from above.

tools/build.py puts them into the page. The mat and the cover are 640 x 420 units; one screw part is
100 x 100 units. All colours and gradients that the parts share sit in DEFS, which goes into the page once.
"""
import math
import re
from pathlib import Path

# the middle of each screw on the cover, in the 640 x 420 drawing
SCREWS = [(84, 74), (320, 66), (556, 74), (80, 210), (560, 210), (84, 346), (320, 354), (556, 346)]


def _stops(*stops):
    out = []
    for stop in stops:
        offset, colour = stop[0], stop[1]
        opacity = f' stop-opacity="{stop[2]}"' if len(stop) > 2 else ''
        out.append(f'<stop offset="{offset}" stop-color="{colour}"{opacity}/>')
    return ''.join(out)


def _linear(name, x1, y1, x2, y2, *stops, units=''):
    extra = ' gradientUnits="userSpaceOnUse"' if units else ''
    return f'<linearGradient id="{name}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}"{extra}>{_stops(*stops)}</linearGradient>'


def _radial(name, cx, cy, r, *stops, fx=None, fy=None):
    focus = f' fx="{fx}" fy="{fy}"' if fx is not None else ''
    return f'<radialGradient id="{name}" cx="{cx}" cy="{cy}" r="{r}"{focus}>{_stops(*stops)}</radialGradient>'


def _n(value):
    return f'{value:.2f}'.rstrip('0').rstrip('.')


# ---------------- the mat ----------------
def _mat():
    fine = ''.join(f'M{x} 8V412' for x in range(20, 640, 20) if x % 100) + ''.join(f'M8 {y}H632' for y in range(10, 420, 20) if (y - 10) % 100)
    bold = ''.join(f'M{x} 8V412' for x in range(100, 640, 100)) + ''.join(f'M8 {y}H632' for y in range(10, 420, 100))
    ticks = ''.join(f'M{x} 8v{9 if x % 50 == 0 else 5}M{x} 412v-{9 if x % 50 == 0 else 5}' for x in range(30, 620, 10))
    ticks += ''.join(f'M8 {y}h{9 if (y - 10) % 50 == 0 else 5}M632 {y}h-{9 if (y - 10) % 50 == 0 else 5}' for y in range(30, 400, 10))
    return ('<rect width="640" height="420" rx="20" fill="url(#bt-mat)"/>'
            f'<path d="{fine}" stroke="#fff" stroke-opacity=".045"/>'
            f'<path d="{bold}" stroke="#fff" stroke-opacity=".1"/>'
            f'<path d="{ticks}" stroke="#c9d6ff" stroke-opacity=".34"/>'
            '<rect x="8" y="8" width="624" height="404" rx="13" fill="none" stroke="#c9d6ff" stroke-opacity=".3" stroke-width="1.2"/>'
            '<rect x=".75" y=".75" width="638.5" height="418.5" rx="19.25" fill="none" stroke="url(#bt-matedge)" stroke-width="1.5"/>')


# ---------------- the cover (the bottom plate of the laptop) ----------------
def _logo():
    """The shop's mark, read from assets/logic-mark.svg, as one group that fits a 64 x 66 box."""
    text = (Path(__file__).resolve().parent.parent / 'assets' / 'logic-mark.svg').read_text(encoding='utf8')
    body = text[text.index('<g id="Layer_1-2"'):]
    out = []
    for tag, attrs in re.findall(r'<(rect|path)\b([^>]*?)/?>', body):
        if 'cls-2' in attrs:
            continue
        # the black parts of the mark are printed in silver here: the plate under them is dark
        colour = '#4a6fe8' if 'cls-1' in attrs else '#f48c1b' if 'cls-3' in attrs else '#c3c9d4'
        attrs = re.sub(r'\s*class="[^"]*"', '', attrs).strip()
        out.append(f'<{tag} {attrs} fill="{colour}"/>')
    return '<g transform="translate(254 196) scale(.0562)">' + ''.join(out) + '</g>'


def _slots(x0, n):
    light = ''.join(f'<rect x="{x0 + i * 11 + .9}" y="122.9" width="5" height="26" rx="2.5"/>' for i in range(n))
    dark = ''.join(f'<rect x="{x0 + i * 11}" y="122" width="5" height="26" rx="2.5"/>' for i in range(n))
    return f'<g fill="#fff" fill-opacity=".1">{light}</g><g fill="url(#bt-slot)">{dark}</g>'


def _dots(x0, y0, cols, rows):
    """A speaker grille: rows of holes, drawn with the pattern bt-dots (8 units from hole to hole)."""
    return f'<rect x="{x0 - 4}" y="{y0 - 4}" width="{cols * 8}" height="{rows * 8}" fill="url(#bt-dots)"/>'


def _foot(x):
    return (f'<rect x="{x + 1.5}" y="317" width="104" height="13" rx="6.5" fill="#000" fill-opacity=".45"/>'
            f'<rect x="{x}" y="314" width="104" height="13" rx="6.5" fill="url(#bt-rubber)"/>'
            f'<rect x="{x + 5}" y="315.6" width="94" height="2.2" rx="1.1" fill="#fff" fill-opacity=".09"/>')


def _cover():
    fins = ''.join(f'M{x} 97.5v10' for x in range(158, 486, 7))
    bars = ''.join(f'<rect x="{x}" y="186" width="{w}" height="26" fill="#1b1e25"/>' for x, w in
                   ((124, 2), (128, 1), (131, 3), (136, 1), (139, 2), (143, 1), (146, 3), (151, 2), (155, 1), (158, 2), (162, 3), (167, 1), (170, 2)))
    return (
        # the front wall of the base, seen under the bottom edge of the cover
        '<rect x="44" y="46" width="552" height="352" rx="26" fill="url(#bt-side)"/>'
        '<rect x="44" y="34" width="552" height="352" rx="26" fill="url(#bt-body)"/>'
        '<rect x="44" y="34" width="552" height="352" rx="26" fill="url(#bt-brush)"/>'
        '<rect x="44" y="34" width="552" height="352" rx="26" fill="url(#bt-key)"/>'
        '<rect x="44" y="34" width="552" height="352" rx="26" fill="none" stroke="url(#bt-edge)" stroke-width="2"/>'
        '<rect x="45.5" y="35.5" width="549" height="349" rx="24.5" fill="none" stroke="url(#bt-rim)" stroke-width="3"/>'
        '<rect x="55" y="45" width="530" height="330" rx="17" fill="none" stroke="#fff" stroke-opacity=".05" stroke-width="1.5"/>'
        # two cut-outs for the hinges at the back edge
        '<path d="M96 34h56v6a5 5 0 0 1-5 5h-46a5 5 0 0 1-5-5zM488 34h56v6a5 5 0 0 1-5 5h-46a5 5 0 0 1-5-5z" fill="#06070a"/>'
        '<path d="M97 45.6h54M489 45.6h54" stroke="#fff" stroke-opacity=".12"/>'
        # the long air outlet at the back, with its fins
        '<rect x="150.8" y="96.9" width="340" height="12" rx="6" fill="#fff" fill-opacity=".1"/>'
        '<rect x="150" y="96" width="340" height="12" rx="6" fill="url(#bt-slot)"/>'
        f'<path d="{fins}" stroke="#2b303b" stroke-width="1.6"/>'
        # two rows of air inlets
        f'{_slots(134, 14)}{_slots(352, 14)}'
        # a paper label with a bar code at the left
        '<rect x="116" y="176" width="92" height="58" rx="3" fill="#b9bfcb"/>'
        '<rect x="116" y="176" width="92" height="58" rx="3" fill="url(#bt-paper)"/>'
        f'{bars}'
        '<path d="M124 220h60M124 226h38" stroke="#3b404b" stroke-width="2.2"/>'
        '<rect x="180" y="186" width="20" height="20" rx="2" fill="none" stroke="#3b404b" stroke-width="1.6"/><path d="M185 196l4 4 7-8" fill="none" stroke="#3b404b" stroke-width="1.8"/>'
        # the plate in the middle with the shop's mark
        '<rect x="236.9" y="173.1" width="168" height="112" rx="10" fill="#fff" fill-opacity=".08"/>'
        '<rect x="236" y="172" width="168" height="112" rx="10" fill="url(#bt-plate)"/>'
        '<rect x="236" y="172" width="168" height="112" rx="10" fill="none" stroke="#06070a" stroke-opacity=".8" stroke-width="1.4"/>'
        f'{_logo()}'
        '<g stroke="#4a5162" stroke-width="2.6" stroke-linecap="round"><path d="M332 204h54"/><path d="M332 215h40"/><path d="M332 226h48"/></g>'
        '<rect x="332" y="242" width="16" height="16" rx="3" fill="#3f63d6"/><rect x="353" y="242" width="16" height="16" rx="3" fill="#f48c1b"/>'
        '<rect x="374" y="242" width="16" height="16" rx="3" fill="none" stroke="#4a5162" stroke-width="1.6"/>'
        # a small door at the right (memory), with its finger notch
        '<rect x="424.8" y="176.8" width="104" height="58" rx="7" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="1.3"/>'
        '<rect x="424" y="176" width="104" height="58" rx="7" fill="none" stroke="#06070a" stroke-width="1.5"/>'
        '<path d="M466 234a10 6 0 0 1 20 0z" fill="#06070a"/>'
        '<g stroke="#3b404b" stroke-width="2" stroke-linecap="round"><path d="M438 192h30"/><path d="M438 200h18"/></g>'
        # the two speaker grilles
        f'{_dots(120, 254, 9, 5)}{_dots(456, 254, 9, 5)}'
        # two rubber feet at the front
        f'{_foot(110)}{_foot(426)}'
        # the three small light windows at the front (the lit one is an element of its own in the page)
        '<g fill="#06070a"><rect x="466" y="363" width="11" height="4.4" rx="2.2"/><rect x="483" y="363" width="11" height="4.4" rx="2.2"/><rect x="500" y="363" width="11" height="4.4" rx="2.2"/></g>'
    )


# ---------------- one screw ----------------
def _sheen():
    """The turned metal of a screw head: bright and dark wedges around the middle."""
    out = []
    count = 40
    for i in range(count):
        a0 = (i * 360 / count - 0.7) * math.pi / 180
        a1 = ((i + 1) * 360 / count + 0.7) * math.pi / 180
        mid = (i + 0.5) * 360 / count
        level = 0.5 + 0.5 * math.cos(2 * (mid - 38) * math.pi / 180)   # 1 = brightest, 0 = darkest
        if abs(level - 0.5) < 0.04:
            continue
        colour, strength = ('#fff', (level - 0.5) * 1.25) if level > 0.5 else ('#20252f', (0.5 - level) * 1.0)
        x0, y0, x1, y1 = 50 + 18.2 * math.cos(a0), 50 + 18.2 * math.sin(a0), 50 + 18.2 * math.cos(a1), 50 + 18.2 * math.sin(a1)
        out.append(f'<path d="M50 50L{_n(x0)} {_n(y0)}A18.2 18.2 0 0 1 {_n(x1)} {_n(y1)}z" fill="{colour}" fill-opacity="{_n(strength)}"/>')
    return ''.join(out)


SEAT = ('<circle cx="50" cy="50" r="25" fill="url(#bt-seat)"/>'
        '<circle cx="50" cy="50" r="19.5" fill="url(#bt-hole)"/>'
        '<circle cx="50" cy="50" r="24.4" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="1.2"/>')
RING = ('<circle cx="50" cy="50" r="31" fill="none" stroke="#f48c1b" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4.6 5.14"/>')
HEAD = ('<circle cx="50" cy="50" r="19" fill="url(#bt-head)"/>'
        f'{_sheen()}'
        '<circle cx="50" cy="50" r="18.4" fill="none" stroke="#3d4452" stroke-width="1.6"/>'
        '<circle cx="50" cy="50" r="15.2" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".9"/>'
        '<circle cx="50" cy="50" r="12.6" fill="url(#bt-dish)"/>')
SLOT = ('<path d="M50.8 39.9v22M39.8 50.9h22" stroke="#fff" stroke-opacity=".7" stroke-width="5.6" stroke-linecap="round"/>'
        '<path d="M50 39v22M39 50h22" stroke="#0c0e13" stroke-width="5.6" stroke-linecap="round"/>'
        '<path d="M50 40.4v19.2M40.4 50h19.2" stroke="#272c37" stroke-width="2.6" stroke-linecap="round"/>')
# the handle of a screwdriver, seen from above
def _driver():
    grooves = ''.join(f'<path d="M50 13.5v13" transform="rotate({i * 45} 50 50)"/>' for i in range(8))
    return ('<circle cx="50" cy="50" r="38" fill="url(#bt-grip)"/>'
            f'<g stroke="#9a4f06" stroke-width="6.5" stroke-linecap="round">{grooves}</g>'
            f'<g stroke="#ffc46b" stroke-opacity=".55" stroke-width="1.4" stroke-linecap="round" transform="rotate(5 50 50)">{grooves}</g>'
            '<circle cx="50" cy="50" r="37.2" fill="none" stroke="#7d3f03" stroke-width="1.8"/>'
            '<circle cx="50" cy="50" r="21" fill="#2b47a6"/><circle cx="50" cy="50" r="21" fill="none" stroke="#16255e" stroke-width="1.6"/>'
            '<circle cx="50" cy="50" r="15.5" fill="url(#bt-cap)"/>'
            '<circle cx="50" cy="50" r="15.5" fill="none" stroke="#9a4f06" stroke-width="1.2"/>'
            '<path d="M41 44a11 11 0 0 1 12-5" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.2" stroke-linecap="round"/>')


DEFS = ''.join([
    _radial('bt-mat', '38%', '28%', '85%', (0, '#2c50b8'), (.45, '#1d3684'), (1, '#111f4d')),
    _linear('bt-matedge', 0, 0, 0, 1, (0, '#9db4ff', .7), (1, '#3559c9', .35)),
    _linear('bt-body', 0, 0, 1, 1, (0, '#363c49'), (.42, '#222630'), (1, '#13161c')),
    _linear('bt-side', 0, 0, 0, 1, (0, '#1a1d24'), (.9, '#2c313c'), (1, '#07080b')),
    _linear('bt-edge', 0, 0, 0, 1, (0, '#8b93a6'), (.5, '#343a47'), (1, '#050608')),
    _linear('bt-rim', 44, 0, 596, 0, (0, '#7d9dff', .95), (.13, '#7d9dff', 0), (.87, '#f48c1b', 0), (1, '#ffab4d', .95), units=True),
    _radial('bt-key', '24%', '12%', '75%', (0, '#fff', .13), (1, '#fff', 0)),
    _linear('bt-slot', 0, 0, 0, 1, (0, '#010102'), (1, '#161920')),
    _linear('bt-rubber', 0, 0, 0, 1, (0, '#23262e'), (1, '#0b0c10')),
    _linear('bt-plate', 0, 0, 1, 1, (0, '#14171d'), (1, '#242832')),
    _linear('bt-paper', 0, 0, 1, 1, (0, '#fff', .35), (1, '#000', .18)),
    '<pattern id="bt-brush" width="640" height="5" patternUnits="userSpaceOnUse">'
    '<rect width="640" height=".7" fill="#fff" fill-opacity=".035"/><rect y="1.8" width="640" height=".7" fill="#000" fill-opacity=".14"/>'
    '<rect y="3.4" width="640" height=".5" fill="#fff" fill-opacity=".02"/></pattern>',
    '<pattern id="bt-dots" x="116" y="250" width="8" height="8" patternUnits="userSpaceOnUse">'
    '<circle cx="4.7" cy="4.7" r="1.9" fill="#fff" fill-opacity=".09"/><circle cx="4" cy="4" r="1.9" fill="#040507"/></pattern>',
    # screw
    _linear('bt-seat', 0, 0, 1, 1, (0, '#020203'), (.45, '#1a1d24'), (1, '#6c7485')),
    _radial('bt-hole', '50%', '50%', '50%', (0, '#000'), (.7, '#030405'), (1, '#14161c')),
    _radial('bt-head', '50%', '50%', '50%', (0, '#f4f6fa'), (.55, '#c3c9d4'), (1, '#8a92a3'), fx='36%', fy='30%'),
    _radial('bt-dish', '50%', '50%', '50%', (0, '#aab1bf'), (.8, '#c9cfd9'), (1, '#eef1f6')),
    # screwdriver
    _radial('bt-grip', '50%', '50%', '50%', (0, '#ffb347'), (.62, '#f48c1b'), (1, '#b9630c'), fx='38%', fy='32%'),
    _radial('bt-cap', '50%', '50%', '50%', (0, '#fff0cf'), (.7, '#ffcd80'), (1, '#f0a23a'), fx='38%', fy='32%'),
    f'<symbol id="bt-s-seat" viewBox="0 0 100 100">{SEAT}</symbol>',
    f'<symbol id="bt-s-ring" viewBox="0 0 100 100">{RING}</symbol>',
    f'<symbol id="bt-s-head" viewBox="0 0 100 100">{HEAD}</symbol>',
    f'<symbol id="bt-s-slot" viewBox="0 0 100 100">{SLOT}</symbol>',
])
MAT = _mat()
COVER = _cover()
DRIVER = _driver()


def use(name):
    """One screw part, drawn from its symbol in DEFS."""
    return f'<use href="#bt-s-{name}"/>'
