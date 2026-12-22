# Logic Computer

Website for Logic Computer, a laptop and computer repair shop at Jl. Hayam Wuruk No. 29, Yogyakarta.

The home page is one long scroll. A 3D laptop and mouse on a repair mat follow the scroll: the screen gets repaired, the keyboard can be tested, the laptop is flipped and opened, the RAM, SSD, thermal paste and mainboard each get a step, and the mouse gets a new switch. A link in the page (menu, chapter list) moves the model straight to that step. Each service also has its own page with a Before / After view.

Each language has its own pages: Indonesian in the root folder, English in `en/`, Chinese in `zh/`.

## Files

- `index.html`, the 8 service pages, `en/`, `zh/` and `sitemap.xml` are generated. Do not edit them by hand.
- `content/site.json` holds all text in Indonesian (`id`, the default), English (`en`) and Chinese (`zh`), plus the address, phone number, opening hours and the list of TikTok videos.
- `tools/build.py` writes the HTML pages and `sitemap.xml` from `content/site.json`. It also puts a version mark behind the addresses of `css/site.css` and `js/site.js` (`?v=...`), so that a browser does not use old copies of them with a new page. After a change to the text, the stylesheet or a script, run:

  ```
  python -X utf8 tools/build.py
  ```

- `tools/boot_art.py`: the drawings of the loading screen. `tools/build.py` reads them.
- `js/site.js`: language links, open/closed status (Asia/Jakarta time), chapter list, light version, loading screen, loading of the 3D view, the strip of TikTok videos and its player.
- `js/laptop.js`: the 3D scene (three.js 0.170 from the jsDelivr CDN, no build step).
- `css/site.css`: all styles.
- `assets/fonts/`: Unbounded (SIL Open Font License, see `OFL.txt`).
- `assets/tiktok/`: one cover picture for each TikTok video on the home page (WebP, 432 x 768), named after the video id.

## Hosting

GitHub Pages serves the site from the `main` branch, root folder. All links are relative, so the site also works under `/logic-computer/`.

## Search engines

- Every page has a title, description, canonical link, links to its other languages (hreflang) and schema.org data: LocalBusiness with the services and opening hours, an FAQ on the home page, Service and breadcrumb data on each service page.
- `assets/og.png` is the preview image for search results and chat apps.
- Submit `sitemap.xml` in Google Search Console. A `robots.txt` only works at the root of a domain, so this site has none while it lives under `/logic-computer/`.

## TikTok videos

- The home page shows the videos listed under `tiktok.videos` in `content/site.json`, in that order. A card shows the cover, the title, the view count and the place of the video in the list (#1 to #10). Each entry has the video `id` (the number at the end of the video's address on TikTok), its view count `views` and a `title`. `tiktok.asOf` is the date of the view counts; the page prints that date.
- The view counts do not update by themselves. To change the list: edit `content/site.json`, save the cover of each new video as `assets/tiktok/<id>.webp` (upright, 432 x 768), and run the build.
- The list of 22 December 2026 holds the 10 most viewed of the account's 430 public videos (posted from 12 October 2025 to 22 December 2026). The video list of the account was read with yt-dlp on that day. In that list TikTok gives a count of 10,000 or more in whole hundreds.
- A cover is the picture that the video shows on the TikTok profile, with the caption label of the video on it. A title is the caption of the video without hashtags, shortened where needed so that it fits in 3 lines on the narrowest card (about 48 characters).
- Look at a new cover at full size before it goes into the repository. A cover taken from a screen recording can show private file names.
- The cards sit on a strip without an end that moves slowly by itself. It can be dragged, moved with the two arrow buttons, and stopped with the button between them. It stands still under the mouse pointer, while a card has keyboard focus, while a video plays, and on a phone whose system asks for less motion.
- The card under the mouse pointer, or the card with keyboard focus, stands out: it comes nearer (7% larger) and gets an orange edge, and the other cards go back (10% smaller) and go dim.
- A click on a card plays the video in a dialog on the page, in TikTok's embed player (`https://www.tiktok.com/player/v1/<id>`). Nothing is loaded from TikTok before that click. Without JavaScript the cards are plain links to TikTok.

## Loading screen

- A fresh visit to a home page starts with a loading screen: the underside of a laptop on the repair mat, with 8 screws that the visitor can tighten while the 3D view loads. When the 3D view is ready, the screws that are still loose turn tight by themselves, the light of the laptop comes on, and the loading screen opens to the page. That takes about 1.2 seconds with 8 loose screws.
- Look: the mat, the laptop, the screw and the screwdriver handle are drawings in `tools/boot_art.py`; the build puts them into the three home pages. The stylesheet tips the picture back in perspective. A screw that the visitor tightens gets the screwdriver handle, a ring and sparks. When all 8 screws are tight, a light at the front edge of the laptop and a glow in the two brand colours under the laptop come on. On a PC the picture leans a little toward the mouse. The styles are under "loading screen" in `css/site.css`, the behaviour under "loading screen" in `js/site.js`.
- The loading screen is not shown for a link to a chapter (`#...`), for a visitor who comes from another page of this site, with data saver or a 2G connection (the light version comes at once), for search engine robots, and on the service pages.
- A visitor who does not touch the loading screen gets the light version after 5 seconds on a phone or tablet, and after 15 seconds on a PC. While the visitor tightens screws, the loading screen stays, and the light version comes 5 seconds after the last tap at the earliest. "Lewati ke versi ringan" goes to the light version at once.
- To see it again, add `?intro` to the address. `?intro=stay` also keeps it open until all 8 screws are tight, which helps to try the screws on a fast connection.

## Text cards

- On a screen at least 900 px wide, while the 3D view runs, the text of a service step on the home page sits in a card that hangs on the part that the text is about. The card shows the name of the part, the sentence of the step and the link "Detail layanan". The card takes the place of the name bubble of that part. For each of these steps the picture is moved sideways, so that the part and its card sit in the middle of the window.
- The top of the page, the step "Bagian dalam" and "Lokasi dan jam buka" keep their text at the left.
- On a narrower screen, in the light version and without JavaScript the text stays in the page, with the step number and the heading.
- `CARDS` in `tools/build.py` says which steps have a card and which name the card shows (a `callout.*` string in `content/site.json`). A service in `content/site.json` can have a `card` sentence; the home page then shows that sentence instead of `line`. The service page, the page description and the schema.org data keep `line`.
- `ctx.cards` in `js/laptop.js` says where each card hangs (`pin`), which parts must stay in view (`focus`) and which name bubble the card replaces (`hides`). `solveCards` works out the sideways move of the picture for each step and stores it as the value `vx` of the step. `layoutCards` puts each card at its part on every drawing. The styles are under "text cards" in `css/site.css`.
- A card shows only while the model stands at its step, so two cards never show together. When the Tab key puts the focus on a link in a card that is not on screen, the page goes to the step of that card.

## Notes

- Light version: if the 3D view is not ready after 5 seconds (or the browser asks to save data), the page switches to a plain layout. The 3D view keeps loading, and a bar offers "Ganti ke website lengkap" when it is ready. That change fades the layout over (where the browser has view transitions) and the 3D view plays its opening.

- Look of the 3D view: reflections come from a small studio scene in the brand colours (built in code, no image file). On PC the picture also gets two coloured rim lights, a light beam with dust, light from the laptop screen, bloom, a vignette and fine grain (three.js add-ons, loaded from the CDN after the first picture). Phones and tablets skip those and keep the fast path.
- Open a page with `?fps` in the address to see the drawing speed and which quality steps are active.
- The 3D view needs WebGL 2. Without it, the text, the service list and the contact details still work.
- Less motion: when the system of a phone or tablet asks for less motion, the 3D view jumps between steps instead of animating, the strip of videos does not move by itself, and the loading screen and the dialogs have no animations. A PC (main pointer: mouse or touchpad) keeps all animations. Reason: Windows also reports "less motion" when its own animation effects are switched off to make the PC feel faster, and the page then lost its opening. The rule is in `js/site.js` (`reduceMotion`) and in the `@media` lines of `css/site.css` that name `prefers-reduced-motion`.
- SSD: the card tips up at its slot and then slides out along its own length, the way an M.2 card comes out. Before, the card slid flat across the board and went through the port block next to it. `SSD_SLOT`, `SSD_TIP` and `SSD_OUT` near the top of `js/laptop.js` hold the edge of the slot, the angle and the distance. When a link moves the model over several steps at once, the card comes out last, after the bottom cover has left.
- The heat colours in the thermal step are an illustration, not a measurement.
