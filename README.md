# Logic Computer

Website for Logic Computer, a laptop and computer repair shop at Jl. Hayam Wuruk No. 29, Yogyakarta.

The home page is one long scroll. A 3D laptop and mouse on a repair mat follow the scroll: the screen gets repaired, the keyboard can be tested, the laptop is flipped and opened, the RAM, SSD, thermal paste and mainboard each get a step, and the mouse gets a new switch. A link in the page (menu, chapter list) moves the model straight to that step. Each service also has its own page with a Before / After view.

Each language has its own pages: Indonesian in the root folder, English in `en/`, Chinese in `zh/`.

## Files

- `index.html`, the 8 service pages, `en/`, `zh/` and `sitemap.xml` are generated. Do not edit them by hand.
- `content/site.json` holds all text in Indonesian (`id`, the default), English (`en`) and Chinese (`zh`), plus the address, phone number and opening hours.
- `tools/build.py` writes the HTML pages and `sitemap.xml` from `content/site.json`. After a text change, run:

  ```
  python -X utf8 tools/build.py
  ```

- `js/site.js`: language links, open/closed status (Asia/Jakarta time), chapter list, light version, loading of the 3D view.
- `js/laptop.js`: the 3D scene (three.js 0.170 from the jsDelivr CDN, no build step).
- `css/site.css`: all styles.
- `assets/fonts/`: Unbounded (SIL Open Font License, see `OFL.txt`).

## Hosting

GitHub Pages serves the site from the `main` branch, root folder. All links are relative, so the site also works under `/logic-computer/`.

## Search engines

- Every page has a title, description, canonical link, links to its other languages (hreflang) and schema.org data: LocalBusiness with the services and opening hours, an FAQ on the home page, Service and breadcrumb data on each service page.
- `assets/og.png` is the preview image for search results and chat apps.
- Submit `sitemap.xml` in Google Search Console. A `robots.txt` only works at the root of a domain, so this site has none while it lives under `/logic-computer/`.

## Notes

- Light version: if the 3D view is not ready after 5 seconds (or the browser asks to save data), the page switches to a plain layout. The 3D view keeps loading, and a bar offers "Ganti ke website lengkap" when it is ready.

- Look of the 3D view: reflections come from a small studio scene in the brand colours (built in code, no image file). On PC the picture also gets two coloured rim lights, a light beam with dust, light from the laptop screen, bloom, a vignette and fine grain (three.js add-ons, loaded from the CDN after the first picture). Phones and tablets skip those and keep the fast path.
- Open a page with `?fps` in the address to see the drawing speed and which quality steps are active.
- The 3D view needs WebGL 2. Without it, the text, the service list and the contact details still work.
- With "reduce motion" switched on in the system settings, the 3D view jumps between steps instead of animating.
- The heat colours in the thermal step are an illustration, not a measurement.
