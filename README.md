# Logic Computer

Website for Logic Computer, a laptop and computer repair shop at Jl. Hayam Wuruk No. 29, Yogyakarta.

The home page is one long scroll. A 3D laptop on a repair mat follows the scroll: the screen gets repaired, the keyboard can be tested, the laptop is flipped and opened, and the RAM, SSD, thermal paste and mainboard each get a step. Each service also has its own page with a Before / After view.

## Files

- `index.html` and the 7 service pages are generated. Do not edit them by hand.
- `content/site.json` holds all text in Indonesian (`id`, the default), English (`en`) and Chinese (`zh`), plus the address, phone number and opening hours.
- `tools/build.py` writes the HTML pages from `content/site.json`. After a text change, run:

  ```
  python -X utf8 tools/build.py
  ```

- `js/site.js`: language switch, open/closed status (Asia/Jakarta time), chapter list, loading of the 3D view.
- `js/laptop.js`: the 3D scene (three.js 0.170 from the jsDelivr CDN, no build step).
- `css/site.css`: all styles.
- `assets/fonts/`: Unbounded (SIL Open Font License, see `OFL.txt`).

## Hosting

GitHub Pages serves the site from the `main` branch, root folder. All links are relative, so the site also works under `/logic-computer/`.

## Notes

- The 3D view needs WebGL 2. Without it, the text, the service list and the contact details still work.
- With "reduce motion" switched on in the system settings, the 3D view jumps between steps instead of animating.
- The heat colours in the thermal step are an illustration, not a measurement.
